# Memo

A tiny 3D anime companion that lives on your desktop and shows how full your AI coding agent's context is.

![Memo the cat, Luna the moon bunny, and Koko the honey bear, each holding a jar](docs/characters.webp)

Claude Code and Codex compact a conversation when its context fills up. Memo makes that visible: she holds a jar, the jar fills as the context does, and she tells you before it overflows. When the agent compacts, she squeezes the whole jar into a single gem.

She is small, about 140 points tall by default, and floats on top of your other windows with no frame, no Dock icon, and no browser. Clicks on the empty space around her go straight through to whatever is behind.

## Characters

| | Character | Jar | Personality |
|---|---|---|---|
| **Memo** | Strawberry-blond cat with pigtails and a star buddy | Star candy | Cheerful, a little mischievous |
| **Luna** | Silver-lavender moon bunny with one folded ear | Little moons | Gentle, polite, sleepy |
| **Koko** | Honey bear with a fluffy bob and a bee buddy | Honey hearts | Loud, bouncy, always hungry |

They blink, breathe, follow your cursor, flick their ears, get startled when you poke them, and their hair trails behind when you drag them around.

## What the moods mean

| Context used | Mood |
|---|---|
| under 30% | Waving, the jar is nearly empty |
| 30–65% | Working happily |
| 65–85% | Getting worried, a good time to save important notes |
| over 85% | The lid will not close, compaction is near |
| compacting | Squeezing the jar into one gem |
| no session active in the last 20 minutes | Asleep |

## Languages and voice

Speech bubbles, menus, and voices come in **English, Thai, and Japanese**. Each character has her own lines in every language.

The voices are **AI-generated** with [VoxCPM2](https://github.com/OpenBMB/VoxCPM) (Apache-2.0). Each voice was designed from a text description, so no real person's voice was cloned. The clips are rendered ahead of time and shipped with the app, so nothing heavy runs on your machine. The mouth moves with the loudness of the clip.

> The first set of clips is still being rendered, so the current build is silent.

## Using it

- **Click** her to poke, **drag** to move. She remembers where you left her.
- **Right-click** her, or use the menu bar icon, to choose the character, language, size, which agent to track, and to turn speech bubbles or the voice on and off.
- **Hover** over the label at her feet to see every agent's token count.

## How it reads usage

Memo reads the session logs that the agents already write on your computer. It checks every two seconds and only reads.

| Agent | Source | Limit |
|---|---|---|
| Claude Code | `~/.claude/projects/*/*.jsonl` | `autoCompactWindow` from `~/.claude/settings.json`, including the per-model value that `/autocompact` saves. Without one, [Claude Code's documented defaults](https://code.claude.com/docs/en/model-config#context-window-and-auto-compaction): 400k for current 1M models, 200k for older ones |
| Codex | `~/.codex/sessions/**/rollout-*.jsonl` | `model_auto_compact_token_limit` if you set it, otherwise the window in the log scaled to where Codex should compact. That scaling is calculated, not measured |

Claude Code starts compacting a little before the limit, so expect the squeeze at around 90% rather than exactly 100%. Overrides that never reach the log or your user settings, such as `--autocompact`, are not visible to Memo.

**Privacy:** Memo makes no network requests. It never changes agent files, and its own settings are the only thing it writes.

If you sync shared notes in `~/llm-wiki` with a script, that script can create `~/llm-wiki/.git/wiki-sync-error` when it fails, and Memo will tell you about it.

## Build and run

You need [Rust](https://rustup.rs) and Node.js 20 or newer.

```sh
git clone https://github.com/siampanya/memo.git
cd memo
npm install
npm run build
open src-tauri/target/release/bundle/macos/Memo.app
```

`npm run dev` starts a development build, and `npm test` runs the log-reader tests.

Built and tested on macOS (Apple silicon). The code avoids macOS-only features where it can, but Windows has not been tested yet. Builds are not notarized, so a copy downloaded from elsewhere needs to be allowed in System Settings → Privacy & Security.

## Project layout

| Path | What is there |
|---|---|
| `ui/src/characters.js` | Everything that makes each character different: hair, ears, outfit, buddy, colors |
| `ui/src/figure.js` | The shared body, jar, and motion. Everything is generated in code, with no model files |
| `ui/src/lines.json` | What they say, per character, language, and mood |
| `ui/voices/` | Rendered voice clips |
| `src-tauri/src/usage.rs` | Reads usage from the agents' logs |
| `src-tauri/src/main.rs` | The floating window, menus, and settings |
| `voices/generate.py` | Renders the voice clips with VoxCPM2 |

To change what they say, edit `lines.json`, run the **voices** workflow on GitHub Actions, and unpack its artifacts into `ui/voices/`.

## License

[MIT](LICENSE)
