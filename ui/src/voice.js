// Plays the pre-rendered VoxCPM clips and reports loudness, which drives the mouth.
let ctx, meter, buf, source, turn = 0;
export async function play(url) {
  stop(); const mine = turn;
  try {
    if (!ctx) { ctx = new AudioContext(); meter = ctx.createAnalyser(); meter.fftSize = 512; buf = new Float32Array(512); const gain = ctx.createGain(); gain.gain.value = .7; meter.connect(gain).connect(ctx.destination); }
    if (ctx.state === 'suspended') await ctx.resume();
    const res = await fetch(url); if (!res.ok) return false;
    const node = ctx.createBufferSource(); node.buffer = await ctx.decodeAudioData(await res.arrayBuffer());
    if (mine !== turn) return true; // a newer line, or mute, came in while this one was loading
    node.connect(meter); node.onended = () => { if (source === node) source = null; }; node.start(); source = node; return true;
  } catch (e) { console.error('voice', e); return false; }
}
export function stop() { turn++; try { source?.stop(); } catch { /* already ended */ } source = null; }
export function level() { if (!source) return 0; meter.getFloatTimeDomainData(buf); let s = 0; for (const x of buf) s += x * x; return Math.min(1, Math.sqrt(s / buf.length) * 5); }
