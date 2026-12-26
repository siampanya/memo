export const MOODS = {
  fresh: { eyes: 'happy', mouth: 'open', wave: true, hop: true, blush: .8, tilt: .06, fx: 'spark', fxEvery: .7 },
  work: { eyes: 'open', mouth: 'smile', idle: true, fx: 'spark', fxEvery: 2.6 },
  busy: { eyes: 'open', mouth: 'o', brow: .5, ears: .12, pace: 3, idle: true },
  full: { eyes: 'worried', mouth: 'wavy', brow: 1, shake: .01, ears: .5, pace: 5, blush: .85, fx: 'sweat', fxEvery: .8 },
  compact: { eyes: 'squeeze', mouth: 'wavy', brow: .8, ears: .6, blush: 1, nod: .1, fx: 'puff', fxEvery: .25 },
  done: { eyes: 'happy', mouth: 'open', blush: .95, lift: .1, hop: true, fx: 'spark', fxEvery: .15 },
  sleep: { eyes: 'closed', mouth: 'flat', nod: .16, tilt: .13, ears: .3, pace: 1.1, blush: .5, fx: 'zed', fxEvery: 1.3 },
  alert: { eyes: 'wide', mouth: 'o', brow: 1, ears: .5, blush: .3, fx: 'bang', fxEvery: 1 },
  poke: { eyes: 'squeeze', mouth: 'open', blush: 1, hop: true, fx: 'spark', fxEvery: .3 },
  drag: { eyes: 'wide', mouth: 'o', cheer: true, blush: .6, ears: .1 },
};
export const byPct = p => p < 30 ? 'fresh' : p < 65 ? 'work' : p < 85 ? 'busy' : 'full';
// A nearly full jar matters more than a failed sync.
export const moodFor = d => { const mood = d?.main ? byPct(d.main.pct) : 'sleep'; return d?.alert && mood !== 'full' ? 'alert' : mood; };
