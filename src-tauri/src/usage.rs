//! Reads how full each agent's context is from the session logs they already write.
//! Read-only: nothing is sent anywhere and no agent configuration is changed.

use serde::Serialize;
use serde_json::Value;
use std::{
    collections::HashMap,
    fs::{self, File},
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    time::{Duration, SystemTime},
};

/// A session counts as open while its log changed this recently.
const ACTIVE: Duration = Duration::from_secs(20 * 60);

#[derive(Clone, Debug, Default, PartialEq, Serialize)]
pub struct Agent {
    pub name: &'static str,
    pub used: u64,
    pub limit: u64,
    pub pct: f64,
}

#[derive(Clone, Debug, Default, PartialEq)]
struct Session {
    used: u64,
    window: u64,
    model: String,
    /// Timestamp of the latest compaction, used to notice a new one.
    compacted_at: Option<String>,
}

#[derive(Clone, Copy, PartialEq)]
enum Kind {
    Claude,
    Codex,
}

#[derive(Default)]
pub struct Reader {
    cache: HashMap<PathBuf, (SystemTime, u64, Option<Session>)>,
    /// The session each agent was represented by last time.
    shown: HashMap<&'static str, PathBuf>,
}

impl Reader {
    /// Returns every agent, plus the names of those whose shown session compacted since the last call.
    pub fn read(&mut self, home: &Path) -> (Vec<Agent>, Vec<&'static str>) {
        let mut compacted = Vec::new();
        let settings = read_json(&home.join(".claude/settings.json")).unwrap_or_default();
        let codex_cap = codex_limit(&fs::read_to_string(home.join(".codex/config.toml")).unwrap_or_default());
        let mut logs = Vec::new();
        find_logs(&home.join(".claude/projects"), 2, &mut logs);
        let claude = self.fullest("Claude", Kind::Claude, &logs, |s| claude_limit(&settings, &s.model, s.used), &mut compacted);
        logs.clear();
        find_logs(&home.join(".codex/sessions"), 4, &mut logs);
        let codex = self.fullest("Codex", Kind::Codex, &logs, |s| codex_cap.map_or(s.window, |c| c.min(s.window)), &mut compacted);
        (vec![claude, codex], compacted)
    }

    fn fullest(&mut self, name: &'static str, kind: Kind, logs: &[(PathBuf, SystemTime, u64)], limit: impl Fn(&Session) -> u64, compacted: &mut Vec<&'static str>) -> Agent {
        let mut best = Agent { name, ..Default::default() };
        let shown = self.shown.remove(name);
        for (path, modified, len) in logs {
            let previous = self.cache.get(path).cloned();
            let session = match &previous {
                Some((m, l, s)) if m == modified && l == len => s.clone(),
                _ => {
                    let s = read_session(path, kind);
                    if let (Some((_, _, Some(old))), Some(new)) = (&previous, &s) {
                        if new.compacted_at.is_some() && new.compacted_at != old.compacted_at && shown.as_ref() == Some(path) {
                            compacted.push(name);
                        }
                    }
                    self.cache.insert(path.clone(), (*modified, *len, s.clone()));
                    s
                }
            };
            let Some(s) = session else { continue };
            let limit = limit(&s).max(1);
            let pct = (s.used as f64 / limit as f64 * 100.0).min(100.0);
            // A limit of 0 means no session yet, so a freshly compacted one still counts as open.
            if best.limit == 0 || pct > best.pct {
                best = Agent { name, used: s.used, limit, pct };
                self.shown.insert(name, path.clone());
            }
        }
        best
    }
}

fn read_json(path: &Path) -> Option<Value> {
    serde_json::from_slice(&fs::read(path).ok()?).ok()
}

/// Recently written `.jsonl` files, at most `depth` levels down.
fn find_logs(dir: &Path, depth: u8, out: &mut Vec<(PathBuf, SystemTime, u64)>) {
    for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
        let (path, Ok(meta)) = (entry.path(), entry.metadata()) else { continue };
        if meta.is_dir() {
            if depth > 1 {
                find_logs(&path, depth - 1, out);
            }
        } else if path.extension().is_some_and(|e| e == "jsonl") {
            let Ok(modified) = meta.modified() else { continue };
            // A clock-skewed future timestamp still counts as recent.
            if modified.elapsed().map_or(true, |age| age < ACTIVE) {
                out.push((path, modified, meta.len()));
            }
        }
    }
}

/// Logs can be huge, so read from the end and widen only until usage turns up.
fn read_session(path: &Path, kind: Kind) -> Option<Session> {
    let mut file = File::open(path).ok()?;
    let len = file.metadata().ok()?.len();
    let mut span = 512 * 1024;
    loop {
        let start = len.saturating_sub(span);
        file.seek(SeekFrom::Start(start)).ok()?;
        let mut bytes = Vec::new();
        (&mut file).take(len - start).read_to_end(&mut bytes).ok()?;
        let found = parse(&String::from_utf8_lossy(&bytes), kind);
        if found.is_some() || start == 0 {
            return found;
        }
        span *= 8;
    }
}

fn parse(text: &str, kind: Kind) -> Option<Session> {
    let mut s = Session::default();
    let mut seen = false;
    for line in text.lines() {
        // Cheap filter first: most lines are messages and tool output.
        if !["\"usage\"", "compact", "token_count"].iter().any(|k| line.contains(k)) {
            continue;
        }
        // The first line is usually cut in half; it simply fails to parse.
        let Ok(v) = serde_json::from_str::<Value>(line) else { continue };
        let stamp = || v["timestamp"].as_str().map(str::to_owned);
        match kind {
            Kind::Claude if v["type"] == "assistant" && v["isSidechain"] != true => {
                let (m, u) = (&v["message"], &v["message"]["usage"]);
                let used: u64 = ["input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"]
                    .iter().filter_map(|k| u[k].as_u64()).sum();
                if used > 0 {
                    s.used = used;
                    s.model = m["model"].as_str().unwrap_or("").to_owned();
                    seen = true;
                }
            }
            Kind::Claude if v["subtype"] == "compact_boundary" => {
                s.compacted_at = stamp();
                s.used = v["compactMetadata"]["postTokens"].as_u64().unwrap_or(0);
            }
            Kind::Codex if v["payload"]["type"] == "token_count" => {
                let info = &v["payload"]["info"];
                if let (Some(used), Some(window)) = (info["last_token_usage"]["total_tokens"].as_u64(), info["model_context_window"].as_u64()) {
                    s.used = used;
                    // Codex reports 95% of the raw window and compacts at 90% of it.
                    s.window = window * 90 / 95;
                    seen = true;
                }
            }
            Kind::Codex if v["type"] == "compacted" => {
                s.compacted_at = stamp();
                s.used = 0;
            }
            _ => {}
        }
    }
    seen.then_some(s)
}

/// Where Claude Code compacts, per https://code.claude.com/docs/en/model-config#context-window-and-auto-compaction
/// ponytail: reads the user settings file only. Project settings, `--autocompact`, and
/// CLAUDE_CODE_AUTO_COMPACT_WINDOW can override it, but a log does not say so.
fn claude_limit(settings: &Value, model: &str, used: u64) -> u64 {
    // Models up to 4.6 have 200k unless the session opted into 1M, which only shows once it goes past 200k.
    let small = ["-3-", "-4-0", "-4-1", "-4-5", "-4-6", "-4-2025"].iter().any(|k| model.contains(k));
    let window = if small && used <= 200_000 { 200_000 } else { 1_000_000 };
    let own = settings["modelSettings"].as_object().into_iter().flatten()
        .find(|(name, _)| model.starts_with(name.as_str()))
        .and_then(|(_, v)| v["autoCompactWindow"].as_u64());
    let default = if small { window } else { 400_000 };
    let limit = own.or(settings["autoCompactWindow"].as_u64()).unwrap_or(default).min(window);
    // A session resumed past its limit runs on the full window until it compacts.
    if used > limit { window } else { limit }
}

/// `model_auto_compact_token_limit` from the top level of Codex's config.toml.
fn codex_limit(toml: &str) -> Option<u64> {
    toml.lines()
        .map(str::trim)
        .take_while(|l| !l.starts_with('['))
        .filter_map(|l| l.split_once('='))
        .find(|(k, _)| k.trim() == "model_auto_compact_token_limit")
        .and_then(|(_, v)| v.split('#').next()?.trim().replace('_', "").parse().ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    const CLAUDE: &str = r#"{"type":"assistant","isSidechain":false,"timestamp":"t1","message":{"model":"claude-opus-5-6","usage":{"input_tokens":4,"cache_creation_input_tokens":130,"cache_read_input_tokens":195652,"output_tokens":5}}}"#;
    const SIDE: &str = r#"{"type":"assistant","isSidechain":true,"message":{"model":"claude-haiku-4-5","usage":{"input_tokens":9}}}"#;
    const COMPACT: &str = r#"{"type":"system","subtype":"compact_boundary","timestamp":"t2","compactMetadata":{"trigger":"auto"}}"#;
    const CODEX: &str = r#"{"type":"event_msg","timestamp":"t1","payload":{"type":"token_count","info":{"last_token_usage":{"total_tokens":12756},"model_context_window":258400}}}"#;

    #[test]
    fn claude_counts_input_and_ignores_subagents() {
        let s = parse(&format!("half a line}}\n{CLAUDE}\n{SIDE}\n"), Kind::Claude).unwrap();
        assert_eq!((s.used, s.model.as_str()), (195_786, "claude-opus-5-6"));
    }

    #[test]
    fn claude_limit_follows_the_documented_rules() {
        let limit = |settings: &str, model, used| claude_limit(&serde_json::from_str(settings).unwrap(), model, used);
        assert_eq!(limit("{}", "claude-opus-5-6", 1), 400_000);
        assert_eq!(limit("{}", "claude-opus-5-6", 410_000), 1_000_000);
        assert_eq!(limit("{}", "claude-sonnet-4-6", 1), 200_000);
        assert_eq!(limit("{}", "claude-sonnet-4-6", 210_000), 1_000_000);
        assert_eq!(limit(r#"{"autoCompactWindow":400000}"#, "claude-haiku-4-5-20251001", 1), 200_000);
        assert_eq!(limit(r#"{"autoCompactWindow":300000,"modelSettings":{"claude-opus-5-6":{"autoCompactWindow":1000000}}}"#, "claude-opus-5-6", 1), 1_000_000);
    }

    #[test]
    fn compaction_empties_the_jar() {
        let s = parse(&format!("{CLAUDE}\n{COMPACT}\n"), Kind::Claude).unwrap();
        assert_eq!((s.used, s.compacted_at.as_deref()), (0, Some("t2")));
    }

    #[test]
    fn codex_limit_matches_its_compaction_point() {
        let s = parse(CODEX, Kind::Codex).unwrap();
        assert_eq!((s.used, s.window), (12_756, 244_800));
        assert!(parse(r#"{"payload":{"type":"token_count","info":null}}"#, Kind::Codex).is_none());
    }

    #[test]
    fn reads_only_the_top_level_codex_limit() {
        assert_eq!(codex_limit("model = \"x\"\nmodel_auto_compact_token_limit = 200_000 # mine\n"), Some(200_000));
        assert_eq!(codex_limit("[profiles.a]\nmodel_auto_compact_token_limit = 5\n"), None);
    }

    #[test]
    fn notices_a_new_compaction_and_picks_the_fullest_session() {
        let home = std::env::temp_dir().join(format!("memo-test-{}", std::process::id()));
        let dir = home.join(".claude/projects/p");
        fs::create_dir_all(&dir).unwrap();
        fs::write(home.join(".claude/settings.json"), r#"{"autoCompactWindow":400000}"#).unwrap();
        fs::write(dir.join("a.jsonl"), format!("{CLAUDE}\n")).unwrap();
        // Usage must be found even behind a very large trailing line.
        fs::write(dir.join("b.jsonl"), format!("{}\n{{\"x\":\"{}\"}}\n", CLAUDE.replace("195652", "95652"), "z".repeat(900_000))).unwrap();
        let mut r = Reader::default();
        let (agents, compacted) = r.read(&home);
        assert_eq!((agents[0].used, agents[0].limit, compacted.len()), (195_786, 400_000, 0));
        fs::write(dir.join("a.jsonl"), format!("{CLAUDE}\n{COMPACT}\n")).unwrap();
        let (agents, compacted) = r.read(&home);
        assert_eq!((agents[0].used, compacted), (95_786, vec!["Claude"]));
        assert!(r.read(&home).1.is_empty());
        // `b` is the one on show now, so `a` compacting again in the background is not news.
        fs::write(dir.join("a.jsonl"), format!("{CLAUDE}\n{}\n", COMPACT.replace("t2", "t3"))).unwrap();
        assert!(r.read(&home).1.is_empty());
        // Right after compacting, a lone session is empty but still open.
        fs::remove_file(dir.join("b.jsonl")).unwrap();
        assert_eq!((r.read(&home).0[0].used, r.read(&home).0[0].limit), (0, 400_000));
        fs::remove_dir_all(&home).unwrap();
    }
}
