#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod usage;

use serde::{Deserialize, Serialize};
use std::{
    fs,
    path::PathBuf,
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};
use tauri::{
    menu::{CheckMenuItem, ContextMenu, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::TrayIconBuilder,
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, PhysicalPosition, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent, Wry,
};

/// Width of the character herself, in points.
const SIZES: [(&str, f64); 3] = [("s", 90.0), ("m", 120.0), ("l", 180.0)];
const TRACKS: [&str; 3] = ["auto", "Claude", "Codex"];
const CHARACTERS: [&str; 3] = ["memo", "luna", "koko"];
const LANGS: [(&str, &str); 3] = [("en", "English"), ("th", "ไทย"), ("ja", "日本語")];

/// Menu text in one language. Array order matches the constants above.
struct Text {
    character: &'static str,
    names: [&'static str; 3],
    language: &'static str,
    track: &'static str,
    fullest: &'static str,
    size: &'static str,
    sizes: [&'static str; 3],
    bubble: &'static str,
    voice: &'static str,
    toggle: &'static str,
    quit: &'static str,
}

fn text(lang: &str) -> Text {
    match lang {
        "th" => Text {
            character: "ตัวละคร", names: ["เมโม (แมว)", "ลูน่า (กระต่ายจันทรา)", "โคโค่ (หมีน้ำผึ้ง)"], language: "ภาษา",
            track: "ติดตาม", fullest: "ตัวที่ใกล้เต็มที่สุด", size: "ขนาด", sizes: ["เล็ก", "กลาง", "ใหญ่"],
            bubble: "แสดงคำพูด", voice: "เสียงพูด", toggle: "ซ่อน / แสดง", quit: "ออก",
        },
        "ja" => Text {
            character: "キャラクター", names: ["メモ（ネコ）", "ルナ（月ウサギ）", "ココ（はちみつクマ）"], language: "言語",
            track: "表示するエージェント", fullest: "いちばん満杯に近いもの", size: "サイズ", sizes: ["小", "中", "大"],
            bubble: "ふきだし", voice: "ボイス", toggle: "隠す / 表示", quit: "終了",
        },
        _ => Text {
            character: "Character", names: ["Memo (cat)", "Luna (moon bunny)", "Koko (honey bear)"], language: "Language",
            track: "Track", fullest: "Whichever is fullest", size: "Size", sizes: ["Small", "Medium", "Large"],
            bubble: "Speech bubble", voice: "Voice", toggle: "Hide / Show", quit: "Quit",
        },
    }
}

/// Fixed room for the speech bubble above her and the label below, and her height for a given width.
/// The page lays itself out from the same numbers (`app.js`, `size`).
const BUBBLE: f64 = 58.0;
const LABEL: f64 = 22.0;
const TALL: f64 = 1.16;

#[derive(Clone, Serialize, Deserialize)]
#[serde(default)]
struct Config {
    character: String,
    lang: String,
    track: String,
    size: String,
    bubble: bool,
    voice: bool,
    position: Option<(f64, f64)>,
}

impl Config {
    /// Falls back to the default for anything hand-edited or written by a newer version.
    fn checked(mut self) -> Self {
        let d = Self::default();
        if !CHARACTERS.contains(&self.character.as_str()) { self.character = d.character }
        if !LANGS.iter().any(|l| l.0 == self.lang) { self.lang = d.lang }
        if !TRACKS.contains(&self.track.as_str()) { self.track = d.track }
        if !SIZES.iter().any(|s| s.0 == self.size) { self.size = d.size }
        self
    }
}

impl Default for Config {
    fn default() -> Self {
        Self { character: "memo".into(), lang: "en".into(), track: "auto".into(), size: "m".into(), bubble: true, voice: true, position: None }
    }
}

#[derive(Clone, PartialEq, Serialize)]
struct Usage {
    main: Option<usage::Agent>,
    agents: Vec<usage::Agent>,
    compacted: bool,
    alert: bool,
}

struct App {
    config: Mutex<Config>,
    file: PathBuf,
    last: Mutex<Option<Usage>>,
    menu: Mutex<Option<Menu<Wry>>>,
}

impl App {
    fn update(&self, change: impl FnOnce(&mut Config)) -> Config {
        let mut c = self.config.lock().unwrap();
        change(&mut c);
        if let Some(dir) = self.file.parent() {
            let _ = fs::create_dir_all(dir);
        }
        if let Err(e) = fs::write(&self.file, serde_json::to_vec_pretty(&*c).unwrap()) {
            eprintln!("could not save settings: {e}");
        }
        c.clone()
    }
}

/// Window size in points. It stays wide enough for readable text however small she is.
fn window_size(size: &str) -> (f64, f64) {
    let w = SIZES.iter().find(|s| s.0 == size).unwrap_or(&SIZES[1]).1;
    ((w * 1.25).max(210.0), BUBBLE + w * TALL + LABEL)
}

fn memo(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("memo")
}

#[tauri::command]
fn drag(window: WebviewWindow) {
    let _ = window.start_dragging();
}

#[tauri::command]
fn menu(window: WebviewWindow, app: State<App>) {
    let menu = app.menu.lock().unwrap().clone();
    if let Some(menu) = menu {
        let _ = menu.popup(window.as_ref().window());
    }
}

/// The page asks for the current state once it has loaded.
#[tauri::command]
fn ready(window: WebviewWindow, app: State<App>) {
    let _ = window.emit("config", app.config.lock().unwrap().clone());
    if let Some(u) = &*app.last.lock().unwrap() {
        let _ = window.emit("usage", u);
    }
}

fn snapshot(app: &AppHandle, reader: &mut usage::Reader) -> Option<Usage> {
    let home = app.path().home_dir().ok()?;
    let (agents, compacted) = reader.read(&home);
    let state = app.state::<App>();
    let track = state.config.lock().unwrap().track.clone();
    // Only the agent on show gets the squeeze.
    let compacted = state.last.lock().unwrap().as_ref().and_then(|l| l.main.as_ref()).is_some_and(|m| compacted.contains(&m.name));
    let main = agents
        .iter()
        .filter(|a| a.limit > 0 && (track == "auto" || track == a.name))
        .max_by(|a, b| a.pct.total_cmp(&b.pct))
        .cloned();
    // Optional: a shared-notes sync script leaves this file behind when it fails.
    let alert = home.join("llm-wiki/.git/wiki-sync-error").exists();
    Some(Usage { main, agents, compacted, alert })
}

fn refresh(app: &AppHandle, reader: &mut usage::Reader) {
    let Some(now) = snapshot(app, reader) else { return };
    let state = app.state::<App>();
    let mut last = state.last.lock().unwrap();
    if now.compacted || last.as_ref() != Some(&now) {
        let _ = app.emit("usage", &now);
    }
    *last = Some(Usage { compacted: false, ..now });
}

/// macOS lays screens out in points, but reports each position multiplied by a different screen's scale.
/// Dividing by this gives coordinates that agree across screens. Windows uses real pixels throughout.
fn unit(scale: f64) -> f64 {
    if cfg!(target_os = "macos") { scale } else { 1.0 }
}

/// Whether a point, in points from the window's top-left, is on Memo rather than empty space.
fn on_memo(x: f64, y: f64, w: f64, h: f64) -> bool {
    let tall = h - BUBBLE - LABEL;
    // Her own frame: x from -0.5 to 0.5, y from 0 at the ears to 1 at the feet.
    let (u, v) = ((x - w / 2.0) / (tall / TALL), (y - BUBBLE) / tall);
    let oval = |cy: f64, rx: f64, ry: f64| (u / rx).powi(2) + ((v - cy) / ry).powi(2) < 1.0;
    oval(0.36, 0.42, 0.34) || oval(0.76, 0.3, 0.26) || ((x - w / 2.0).abs() < 55.0 && y > h - LABEL && y < h)
}

/// Lets clicks through the empty corners, and tells the page where to look.
fn follow_cursor(app: AppHandle) {
    let (mut through, mut sent) = (None, (9.0, 9.0));
    loop {
        thread::sleep(Duration::from_millis(100));
        let Some(w) = memo(&app) else { continue };
        if !w.is_visible().unwrap_or(false) {
            continue;
        }
        let (Ok(c), Ok(p), Ok(s), Ok(k), Ok(Some(main))) = (app.cursor_position(), w.outer_position(), w.outer_size(), w.scale_factor(), app.primary_monitor()) else { continue };
        let (cursor, window) = (unit(main.scale_factor()), unit(k));
        let (x, y) = (c.x / cursor - p.x as f64 / window, c.y / cursor - p.y as f64 / window);
        let (width, height) = (s.width as f64 / window, s.height as f64 / window);
        let points = k / window; // on Windows these are still pixels
        let ignore = !on_memo(x / points, y / points, width / points, height / points);
        if through != Some(ignore) && w.set_ignore_cursor_events(ignore).is_ok() {
            through = Some(ignore);
        }
        let look = (((x - width / 2.0) / 400.0).clamp(-1.0, 1.0), (-(y - height / 2.0) / 400.0).clamp(-1.0, 1.0));
        if (look.0 - sent.0).abs() + (look.1 - sent.1).abs() > 0.03 {
            sent = look;
            let _ = w.emit("cursor", serde_json::json!({ "x": look.0, "y": look.1 }));
        }
    }
}

fn build_menu(app: &AppHandle, c: &Config) -> tauri::Result<Menu<Wry>> {
    let t = text(&c.lang);
    let check = |id: String, label: &str, on: bool| CheckMenuItem::with_id(app, id, label, true, on, None::<&str>);
    let choice = |key: &str, title: &str, options: Vec<(&str, &str)>, chosen: &str| {
        let sub = Submenu::new(app, title, true)?;
        for (id, label) in options {
            sub.append(&check(format!("{key}:{id}"), label, chosen == id)?)?;
        }
        tauri::Result::Ok(sub)
    };
    Menu::with_items(app, &[
        &choice("character", t.character, CHARACTERS.into_iter().zip(t.names).collect(), &c.character)?,
        &choice("lang", t.language, LANGS.to_vec(), &c.lang)?,
        &choice("track", t.track, TRACKS.into_iter().zip([t.fullest, "Claude", "Codex"]).collect(), &c.track)?,
        &choice("size", t.size, SIZES.into_iter().map(|s| s.0).zip(t.sizes).collect(), &c.size)?,
        &check("bubble".into(), t.bubble, c.bubble)?,
        &check("voice".into(), t.voice, c.voice)?,
        &PredefinedMenuItem::separator(app)?,
        &MenuItem::with_id(app, "toggle", t.toggle, true, None::<&str>)?,
        &MenuItem::with_id(app, "quit", t.quit, true, None::<&str>)?,
    ])
}

fn on_menu(app: &AppHandle, id: &str) {
    let state = app.state::<App>();
    let config = match id.split_once(':').unwrap_or((id, "")) {
        ("quit", _) => return app.exit(0),
        ("toggle", _) => {
            if let Some(w) = memo(app) {
                let _ = if w.is_visible().unwrap_or(true) { w.hide() } else { w.show() };
            }
            return;
        }
        ("character", v) => state.update(|c| c.character = v.into()),
        ("lang", v) => state.update(|c| c.lang = v.into()),
        ("track", v) => state.update(|c| c.track = v.into()),
        ("size", v) => {
            if let Some(w) = memo(app) {
                let _ = resize(&w, window_size(v));
            }
            state.update(|c| c.size = v.into())
        }
        ("bubble", _) => state.update(|c| c.bubble = !c.bubble),
        ("voice", _) => state.update(|c| c.voice = !c.voice),
        _ => return,
    };
    // Rebuild so the check marks match the new settings in both menus.
    if let Ok(menu) = build_menu(app, &config) {
        if let Some(tray) = app.tray_by_id("memo") {
            let _ = tray.set_menu(Some(menu.clone()));
        }
        *state.menu.lock().unwrap() = Some(menu);
    }
    let _ = app.emit("config", &config);
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![drag, menu, ready])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let file = app.path().app_config_dir()?.join("config.json");
            let config: Config = fs::read(&file).ok().and_then(|b| serde_json::from_slice::<Config>(&b).ok()).unwrap_or_default().checked();
            let handle = app.handle().clone();
            let menu = build_menu(&handle, &config)?;
            app.manage(App { config: Mutex::new(config.clone()), file, last: Mutex::new(None), menu: Mutex::new(Some(menu.clone())) });

            let (w, h) = window_size(&config.size);
            let window = WebviewWindowBuilder::new(app, "memo", WebviewUrl::default())
                .title("Memo")
                .inner_size(w, h)
                .transparent(true)
                .decorations(false)
                .shadow(false)
                .resizable(false)
                .always_on_top(true)
                .visible_on_all_workspaces(true)
                .skip_taskbar(true)
                .accept_first_mouse(true)
                .focused(false)
                .visible(false)
                .build()?;
            let points = window.scale_factor().map_or(1.0, |k| k / unit(k));
            place(&window, config.position, w * points, h * points)?;
            window.show()?;

            // Dragging: hair and tail trail behind, and the spot is remembered.
            let (last, app2) = (Mutex::new((Instant::now(), PhysicalPosition::new(0, 0))), handle.clone());
            window.on_window_event(move |e| {
                if let WindowEvent::Moved(p) = e {
                    let mut last = last.lock().unwrap();
                    let dt = last.0.elapsed().as_secs_f64();
                    if dt < 0.2 {
                        let v = |a: i32, b: i32| (a - b) as f64 / dt.max(0.008);
                        let _ = app2.emit("kick", serde_json::json!({ "x": v(p.x, last.1.x), "y": v(p.y, last.1.y) }));
                    }
                    *last = (Instant::now(), *p);
                    let k = memo(&app2).and_then(|w| w.scale_factor().ok()).map_or(1.0, unit);
                    app2.state::<App>().config.lock().unwrap().position = Some((p.x as f64 / k, p.y as f64 / k));
                }
            });

            TrayIconBuilder::with_id("memo")
                .icon_templated(tauri::include_image!("icons/tray.png"))
                .tooltip("Memo")
                .menu(&menu)
                .build(app)?;

            let app3 = handle.clone();
            thread::spawn(move || {
                let mut reader = usage::Reader::default();
                let mut saved = config.position;
                loop {
                    refresh(&app3, &mut reader);
                    // Save the position here rather than on every pixel of a drag.
                    let state = app3.state::<App>();
                    let position = state.config.lock().unwrap().position;
                    if position != saved {
                        state.update(|_| ());
                        saved = position;
                    }
                    thread::sleep(Duration::from_secs(2));
                }
            });
            thread::spawn(move || follow_cursor(handle));
            Ok(())
        })
        .on_menu_event(|app, e| on_menu(app, e.id.as_ref()))
        .run(tauri::generate_context!())
        .expect("Memo could not start");
}

type Area = (f64, f64, f64, f64);

/// Every screen as (x, y, width, height), with the main one first.
fn screens(window: &WebviewWindow) -> Vec<Area> {
    let area = |m: &tauri::Monitor| {
        let k = unit(m.scale_factor());
        (m.position().x as f64 / k, m.position().y as f64 / k, m.size().width as f64 / k, m.size().height as f64 / k)
    };
    let main = window.primary_monitor().ok().flatten();
    main.iter().chain(&window.available_monitors().unwrap_or_default()).map(area).collect()
}

/// Keeps a window of size `w` x `h` fully on the screen that holds its center, or in the main screen's corner.
fn fit(screens: &[Area], at: Option<(f64, f64)>, w: f64, h: f64) -> Option<(f64, f64)> {
    let home = at.and_then(|(x, y)| {
        let (cx, cy) = (x + w / 2.0, y + h / 2.0);
        screens.iter().find(|s| cx >= s.0 && cy >= s.1 && cx < s.0 + s.2 && cy < s.1 + s.3)
    });
    let s = home.or(screens.first())?;
    let (right, bottom) = (s.0 + s.2 - w, s.1 + s.3 - h);
    // The corner sits above a Dock or taskbar.
    let (x, y) = at.filter(|_| home.is_some()).unwrap_or((right, bottom - 90.0));
    Some((x.min(right).max(s.0), y.min(bottom).max(s.1)))
}

fn place(window: &WebviewWindow, at: Option<(f64, f64)>, w: f64, h: f64) -> tauri::Result<()> {
    match fit(&screens(window), at, w, h) {
        Some((x, y)) if cfg!(target_os = "macos") => window.set_position(LogicalPosition::new(x, y)),
        Some((x, y)) => window.set_position(PhysicalPosition::new(x, y)),
        None => Ok(()),
    }
}

/// Resizes around her feet, so she grows or shrinks where she stands.
fn resize(window: &WebviewWindow, (w, h): (f64, f64)) -> tauri::Result<()> {
    let (p, s, scale) = (window.outer_position()?, window.outer_size()?, window.scale_factor()?);
    let (k, points) = (unit(scale), scale / unit(scale));
    let (nw, nh) = (w * points, h * points);
    let at = (p.x as f64 / k + (s.width as f64 / k - nw) / 2.0, p.y as f64 / k + s.height as f64 / k - nh);
    window.set_size(LogicalSize::new(w, h))?;
    place(window, Some(at), nw, nh)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stays_on_a_screen() {
        let screens = [(0.0, 0.0, 1440.0, 900.0), (1440.0, 0.0, 1920.0, 1080.0)];
        assert_eq!(fit(&screens, None, 210.0, 220.0), Some((1230.0, 590.0)));
        assert_eq!(fit(&screens, Some((300.0, 200.0)), 210.0, 220.0), Some((300.0, 200.0)));
        assert_eq!(fit(&screens, Some((-50.0, 750.0)), 210.0, 220.0), Some((0.0, 680.0)));
        assert_eq!(fit(&screens, Some((3200.0, 100.0)), 210.0, 220.0), Some((3150.0, 100.0)));
        // Its screen was unplugged.
        assert_eq!(fit(&screens[..1], Some((2000.0, 100.0)), 210.0, 220.0), Some((1230.0, 590.0)));
        assert_eq!(fit(&[], None, 210.0, 220.0), None);
    }

    #[test]
    fn only_she_catches_clicks() {
        let (w, h) = window_size("m");
        assert!(on_memo(w / 2.0, BUBBLE + 50.0, w, h) && on_memo(w / 2.0, h - 10.0, w, h));
        assert!(!on_memo(5.0, 5.0, w, h) && !on_memo(5.0, h - 5.0, w, h) && !on_memo(w / 2.0, 10.0, w, h));
    }

    #[test]
    fn repairs_unknown_settings() {
        let c: Config = serde_json::from_str(r#"{"character":"nova","lang":"xx","size":"l","voice":false}"#).unwrap();
        let c = c.checked();
        assert_eq!((c.character.as_str(), c.lang.as_str(), c.size.as_str(), c.voice), ("memo", "en", "l", false));
    }
}
