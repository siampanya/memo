import * as THREE from 'three';
import { makeFigure } from './figure.js';
import { CHARACTERS } from './characters.js';
import { MOODS, moodFor } from './moods.js';
import LINES from './lines.json';
import * as voice from './voice.js';

const $ = s => document.querySelector(s), tauri = window.__TAURI__, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TEXT = { th: { idle: 'พักอยู่', none: 'ยังไม่มี session', sync: 'ซิงก์ไม่ผ่าน' }, en: { idle: 'resting', none: 'no open session', sync: 'Sync failed' }, ja: { idle: 'おやすみ中', none: 'セッションなし', sync: '同期エラー' } };

const renderer = new THREE.WebGLRenderer({ canvas: $('#memo'), alpha: true, antialias: true, powerPreference: 'low-power' });
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 50);
// The canvas fills the window so hair can swing freely. She stands between 58px of bubble and 22px of label
// (the same numbers as in main.rs), and 4.4 scene units fit her from ears to boots.
function size() {
  const h = innerHeight, unit = 4.4 / (h - 80), y = .42 + 18 * unit;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, h, false);
  cam.fov = 2 * Math.atan(h * unit / 2 / 11.6) * 180 / Math.PI; cam.aspect = innerWidth / h; cam.position.set(0, y, 11.6); cam.lookAt(0, y, 0); cam.updateProjectionMatrix();
}
addEventListener('resize', size); size();

const s = { data: null, demo: null, mood: '', squeeze: -1, poke: 0, drag: 0, mouthUntil: 0, hideAt: 0, cfg: { character: 'memo', lang: 'en', bubble: true, voice: false } };
const aim = new THREE.Vector3(), kick = { x: 0, y: 0 }; let kickAt = 0, fill = 0, figure, shown;

function dress(id) { if (shown === id) return; if (figure) { scene.remove(figure.root); figure.dispose(); } figure = makeFigure(id); scene.add(figure.root); shown = id; }

async function speak(mood) {
  const { character, lang } = s.cfg, lines = LINES[character][lang][mood]; if (!lines) return;
  const i = Math.floor(Math.random() * lines.length), b = $('#bubble');
  if (s.cfg.bubble) { b.textContent = lines[i]; b.hidden = false; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); s.hideAt = performance.now() + 5500; }
  const heard = s.cfg.voice && await voice.play(`voices/${character}/${lang}-${mood}-${i}.m4a`);
  if (!heard && s.cfg.bubble && mood !== 'sleep') s.mouthUntil = performance.now() + 1200;
}
function paint(d) {
  const t = TEXT[s.cfg.lang], a = d.main, p = a ? Math.min(100, Math.round(a.pct)) : 0, k = n => Math.round(n / 1000) + 'k';
  $('#name').textContent = a ? a.name : CHARACTERS[s.cfg.character].name[s.cfg.lang]; $('#pct').textContent = a ? p + '%' : t.idle; $('#bar').style.width = p + '%'; $('#pill').dataset.level = p >= 85 ? 'full' : p >= 65 ? 'busy' : 'ok';
  $('#more').replaceChildren(...[...d.agents.map(x => `${x.name}  ${x.limit ? `${k(x.used)} / ${k(x.limit)}` : t.none}`), d.alert && t.sync].filter(Boolean).map(x => Object.assign(document.createElement('div'), { textContent: x })));
}
function receive(d) { if (d.compacted && s.data) s.squeeze = 0; s.data = d; paint(d); }
function configure(cfg) {
  const before = s.cfg, first = !shown; s.cfg = cfg; document.documentElement.lang = cfg.lang; dress(cfg.character);
  if (!cfg.bubble) $('#bubble').hidden = true; if (!cfg.voice) voice.stop(); if (s.data) paint(s.data);
  if (!first && (before.character !== cfg.character || before.lang !== cfg.lang || (cfg.voice && !before.voice))) { s.poke = 2; s.mood = 'poke'; speak('hello'); }
}
function poke() { if (s.squeeze < 0) { s.poke = 1.6; speak('poke'); } }

if (tauri) {
  const { listen } = tauri.event, { invoke } = tauri.core;
  // `ready` makes Rust send the settings, so every listener has to be registered first.
  Promise.all([
    listen('config', e => configure(e.payload)), listen('usage', e => receive(e.payload)), listen('cursor', e => aim.set(e.payload.x, e.payload.y, 0)),
    listen('kick', e => { kick.x += (e.payload.x - kick.x) * .6; kick.y += (e.payload.y - kick.y) * .6; kickAt = performance.now(); s.drag = .3; }),
  ]).then(() => invoke('ready'));
  let down = null; addEventListener('pointerdown', e => { if (e.button === 0) down = { x: e.screenX, y: e.screenY }; });
  addEventListener('pointermove', e => { if (down && Math.hypot(e.screenX - down.x, e.screenY - down.y) > 4) { down = null; invoke('drag'); } });
  addEventListener('pointerup', () => { if (down) { down = null; poke(); } });
  addEventListener('contextmenu', e => { e.preventDefault(); invoke('menu'); });
} else {
  // Plain-browser harness, used to render previews and the app icon.
  window.show = o => { Object.assign(s, { squeeze: -1, poke: 0, drag: 0 }, o.state); s.demo = o.mood || null; aim.set(...(o.look || [0, 0]), 0); configure({ ...s.cfg, ...o.cfg }); const pct = o.pct ?? 50; receive({ main: { name: 'Claude', pct }, agents: [{ name: 'Claude', used: 4000 * pct, limit: 400000 }, { name: 'Codex', used: 12756, limit: 244800 }], compacted: false }); };
  window.poke = poke; show({});
}

let prev = performance.now();
// Timers instead of requestAnimationFrame, which keeps the 60 Hz display link awake even for skipped frames.
// She is on screen all day, so she only gets 30 fps while talking or being played with.
function loop() {
  const lively = s.drag > 0 || s.poke > 0 || s.squeeze >= 0 || !$('#bubble').hidden || voice.level() > 0;
  setTimeout(loop, lively ? 33 : s.mood === 'sleep' ? 120 : 66);
  if (figure && !document.hidden) frame(performance.now());
}
function frame(now) {
  const dt = Math.min((now - prev) / 1000, .1); prev = now;
  if (now - kickAt > 90) { kick.x *= .5; kick.y *= .5; } s.poke -= dt; s.drag -= dt; if (s.squeeze >= 0) { s.squeeze += dt / 4; if (s.squeeze > 1.6) s.squeeze = -1; }
  const d = s.data, name = s.squeeze >= .68 ? 'done' : s.squeeze >= 0 ? 'compact' : s.drag > 0 ? 'drag' : s.poke > 0 ? 'poke' : s.demo || moodFor(d);
  if (name !== s.mood) { s.mood = name; if (name === 'drag') speak(name); else if (name !== 'poke' && name !== s.said) { s.said = name; speak(name); } }
  if (now > s.hideAt) $('#bubble').hidden = true;
  const goal = s.squeeze >= 0 && s.squeeze < .68 ? 1 : d?.main ? d.main.pct / 100 : 0; fill += (Math.min(1, goal) - fill) * (1 - Math.exp(-dt * 5));
  const mouth = voice.level() || (now < s.mouthUntil ? Math.max(0, Math.sin(now / 55)) * .4 : 0);
  figure.update(now / 1000, dt, name, fill, s.squeeze, name === 'sleep' ? new THREE.Vector3() : aim, calm, kick, mouth); renderer.render(scene, cam);
}
loop();
