"""Pre-renders every line of a character with VoxCPM2, so the app ships small clips instead of a 5 GB model.

Each character's voice is designed from a text description (no real person is cloned). That first
sample then anchors every other line, which keeps the voice the same across moods and languages.
Whisper transcribes each clip, and a clip that does not match its script is rendered again.
"""
import argparse, difflib, json, re, subprocess, time, unicodedata
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from faster_whisper import WhisperModel
from voxcpm import VoxCPM

ROOT = Path(__file__).resolve().parent.parent
VOICE = {
    "memo": "A cute, bright, cheerful young woman voicing an anime cat mascot, high pitch, playful and lively",
    "luna": "A soft, gentle, dreamy young woman voicing an anime moon rabbit, light airy tone, calm and slow",
    "koko": "An energetic, husky, funny young woman voicing an anime bear cub mascot, bouncy and warm",
}
ANCHOR = {
    "memo": "Hi there! I keep every little thing you tell me safe inside my jar of stars.",
    "luna": "Good evening. I will look after your memories, quietly, until the morning comes.",
    "koko": "Hey hey! Leave it all to me! I never drop a single thing, unless there's honey!",
}
STYLE = {
    "hello": "happy greeting", "fresh": "excited, cheerful", "work": "relaxed, friendly", "busy": "slightly worried",
    "full": "panicking, cute", "compact": "straining with effort", "done": "relieved, joyful", "sleep": "sleepy, quiet",
    "alert": "concerned", "poke": "giggling, surprised", "drag": "surprised, delighted",
}


def plain(text):
    text = unicodedata.normalize("NFKC", text).lower()
    return re.sub(r"[^\w\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]|_", "", text)


def trim(wav, rate):
    """Cuts silence, normalizes loudness, and fades the edges so clips never click."""
    wav = np.asarray(wav, dtype=np.float32).squeeze()
    loud = np.flatnonzero(np.abs(wav) > 0.02 * np.abs(wav).max())
    pad = int(rate * 0.06)
    wav = wav[max(0, loud[0] - pad): loud[-1] + pad]
    wav = wav * min(0.1 / (np.sqrt(np.mean(wav**2)) + 1e-9), 0.92 / np.abs(wav).max())
    ramp = np.linspace(0, 1, int(rate * 0.015), dtype=np.float32)
    wav[: len(ramp)] *= ramp
    wav[-len(ramp):] *= ramp[::-1]
    return wav


def main():
    args = argparse.ArgumentParser()
    args.add_argument("character", choices=VOICE)
    args.add_argument("--langs", default="th,en,ja")
    args.add_argument("--only", default="", help="clip names to render, such as th-poke-1,ja-work-0 (default: all)")
    args.add_argument("--tries", type=int, default=3)
    a = args.parse_args()
    who, out = a.character, ROOT / "voices/out" / a.character
    out.mkdir(parents=True, exist_ok=True)
    lines = json.loads((ROOT / "ui/src/lines.json").read_text())[who]
    only = set(filter(None, a.only.split(",")))
    jobs = [(f"{lang}-{mood}-{i}", lang, mood, text) for lang in a.langs.split(",") for mood, texts in lines[lang].items() for i, text in enumerate(texts)]
    jobs = [j for j in jobs if not only or j[0] in only]
    if not jobs:
        return print("nothing to render")

    tts = VoxCPM.from_pretrained("openbmb/VoxCPM2", load_denoiser=False, optimize=False)
    rate = tts.tts_model.sample_rate
    ears = WhisperModel("small", device="cpu", compute_type="int8")

    def score(path, text, lang):
        heard = "".join(s.text for s in ears.transcribe(str(path), language=lang, beam_size=5)[0])
        return difflib.SequenceMatcher(None, plain(text), plain(heard)).ratio(), heard.strip()

    def render(text, target, script, lang, tries, **kw):
        best = (-1.0, "", None)
        for seed in range(7, 7 + tries):
            torch.manual_seed(seed)
            wav = trim(tts.generate(text=text, cfg_value=2.0, inference_timesteps=10, **kw), rate)
            sf.write(target, wav, rate)
            match, heard = score(target, script, lang)
            # A clip far longer than its script means the model rambled on.
            if len(wav) / rate > 1.6 + 0.22 * len(plain(script)):
                match *= 0.5
            if match > best[0]:
                best = (match, heard, wav)
            if match >= 0.8:
                break
        sf.write(target, best[2], rate)
        return best

    # Kept in the repository, so lines added later still sound like the same character.
    anchor = ROOT / "voices/anchors" / f"{who}.wav"
    anchor.parent.mkdir(exist_ok=True)
    if not anchor.exists():
        match, heard, _ = render(f"({VOICE[who]}){ANCHOR[who]}", anchor, ANCHOR[who], "en", 4)
        print(f"anchor {match:.2f} {heard!r}", flush=True)

    report = []
    for name, lang, mood, text in jobs:
        began, wav = time.time(), out / f"{name}.wav"
        match, heard, clip = render(f"({STYLE[mood]}){text}", wav, text, lang, a.tries, reference_wav_path=str(anchor))
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-ac", "1", "-ar", "32000", "-c:a", "aac", "-b:a", "48k", "-movflags", "+faststart", out / f"{name}.m4a"], check=True)
        wav.unlink()
        report.append({"clip": name, "match": round(match, 2), "seconds": round(len(clip) / rate, 2), "script": text, "heard": heard})
        print(f"{name} {match:.2f} {time.time() - began:.0f}s {heard!r}", flush=True)
        (out / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))


main()
