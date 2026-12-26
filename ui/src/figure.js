import * as THREE from 'three';
import { makeFace } from './face.js';
import { soft, glass, U } from './shade.js';
import { V, clamp, smooth, rnd, prep, surf, ball, strand, star, moon, heart, torus, merge, at } from './geo.js';
import { MOODS } from './moods.js';
import { CHARACTERS } from './characters.js';

const materials = c => ({
  skin: soft('#ffe6d8', { shade: '#ffcfc4', rim: .25, gloss: .03, warm: .12 }), hair: soft('#ffffff', { shade: c.hair.shade, ring: .42, gloss: .06, wave: 1 }), capMat: soft(c.hair.root, { shade: c.hair.shade, gloss: .04 }),
  innerMat: soft(c.inner, { shade: '#f08c98', rim: .1 }), fluff: soft('#fffaf2', { shade: '#e6b9b4', rim: .2, wave: .4 }), fur: soft('#ffffff', { shade: c.hair.shade, gloss: .05 }), dark: soft('#5b3326', { rim: .1 }),
  dress: soft('#ffffff', { shade: c.wear.dressShade, rim: .4 }), cape: soft('#ffffff', { shade: '#c9a9bd', rim: .35, wave: .25 }), cream: soft('#fff7ea', { shade: '#e8b8a4', rim: .25 }),
  gold: soft('#ffcb4d', { shade: '#ee8a4e', gloss: .5, rim: .5 }), bow: soft(c.wear.bow, { shade: c.wear.bowShade, gloss: .1 }), boot: soft(c.wear.boot, { shade: '#8a5566', gloss: .3 }), sock: soft('#ffffff', { shade: '#e8b8b4', rim: .25 }),
});
function add(parent, geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], line = true) {
  const m = new THREE.Mesh(prep(geo), mat); m.position.set(...pos); m.rotation.set(...rot);
  if (line) m.add(new THREE.Mesh(geo, mat.userData.ink)); parent.add(m); return m;
}
const group = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

// Baby-round skull with full cheeks and a small chin.
function skull(p, k = 1) {
  const y = p.y, d = Math.max(0, -y), cheek = Math.exp(-(((y + .32) / .26) ** 2));
  return p.set(p.x * (1.02 - .13 * d ** 2.4 + .045 * cheek) * k, y * (y < 0 ? .88 : .93) * k, p.z * (.95 - .05 * d) * k);
}
const bend = (g, k) => { const p = g.attributes.position, v = V(); for (let i = 0; i < p.count; i++) { skull(v.fromBufferAttribute(p, i), k); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
const R = Math.PI / 180, on = (az, th, r) => V(Math.sin(th * R) * Math.sin(az * R) * r * 1.02, Math.cos(th * R) * r * .97, Math.sin(th * R) * Math.cos(az * R) * r * .98);

function sprites(root, glowRgb) {
  const draw = (f, s = 64) => { const c = document.createElement('canvas'); c.width = c.height = s; f(c.getContext('2d'), s / 2); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const twinkle = (g, m, r) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * .26 : r; g.lineTo(m + Math.sin(a) * q, m - Math.cos(a) * q); } g.closePath(); };
  const T = {
    glow: draw((g, m) => { const r = g.createRadialGradient(m, m, 0, m, m, m); r.addColorStop(0, `rgba(${glowRgb},.9)`); r.addColorStop(.35, `rgba(${glowRgb},.35)`); r.addColorStop(1, `rgba(${glowRgb},0)`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }),
    spark: draw((g, m) => { g.lineJoin = 'round'; twinkle(g, m, 26); g.lineWidth = 7; g.strokeStyle = '#ffae4a'; g.stroke(); g.fillStyle = '#fff6cf'; g.fill(); }),
    puff: draw((g, m) => { g.fillStyle = '#fff'; g.strokeStyle = '#d99aa0'; g.lineWidth = 3; g.beginPath(); g.arc(m, m, 22, 0, 7); g.fill(); g.stroke(); }),
    drop: draw((g, m) => { g.beginPath(); g.moveTo(m, 6); g.quadraticCurveTo(m + 24, 42, m, 56); g.quadraticCurveTo(m - 24, 42, m, 6); g.fillStyle = '#9fe4ff'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#3d93bd'; g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.ellipse(m - 6, 38, 4, 7, 0, 0, 7); g.fill(); }),
    zed: draw((g, m) => { g.font = '900 50px "Arial Rounded MT Bold",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 9; g.lineJoin = 'round'; g.strokeStyle = '#5d4a8a'; g.strokeText('z', m, m); g.fillStyle = '#fff'; g.fillText('z', m, m); }),
    bang: draw((g, m) => { g.font = '900 56px "Arial Rounded MT Bold",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = '#7c2038'; g.strokeText('!', m, m); g.fillStyle = '#ffd34d'; g.fillText('!', m, m); }),
  };
  const pool = Array.from({ length: 28 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); s.visible = false; s.renderOrder = 9; root.add(s); return { s, life: 0 }; });
  return {
    T, emit(kind, x, y, z, o = {}) { const q = pool.find(p => p.life <= 0); if (!q) return; Object.assign(q, { life: o.life || 1.4, max: o.life || 1.4, vx: o.vx || 0, vy: o.vy ?? .4, g: o.g || 0, size: o.size || .2, spin: o.spin || 0 }); q.s.material.map = T[kind]; q.s.material.needsUpdate = true; q.s.position.set(x, y, z); q.s.material.rotation = o.rot || 0; q.s.visible = true; },
    step(dt) { for (const q of pool) if (q.life > 0) { q.life -= dt; const a = 1 - q.life / q.max; q.vy -= q.g * dt; q.s.position.x += q.vx * dt; q.s.position.y += q.vy * dt; q.s.material.rotation += q.spin * dt; q.s.scale.setScalar(q.size * Math.min(1, a * 6)); q.s.material.opacity = Math.min(1, (1 - a) * 3); if (q.life <= 0) q.s.visible = false; } },
  };
}

const JY = -.84; // jar height
export function makeFigure(id) {
  const C = CHARACTERS[id], M = materials(C), W = C.wear, root = new THREE.Group(), body = group(root, 0, 0, 0), head = group(body, 0, .86, 0), fx = sprites(root, C.glow);

  // ---- head + face
  const sphere = (u, v) => V(Math.sin(u) * Math.sin(v * Math.PI), Math.cos(v * Math.PI), Math.cos(u) * Math.sin(v * Math.PI));
  add(head, surf((u, v) => skull(sphere(u, v)), 64, 48), M.skin);
  const face = makeFace(C.eyes), a = .95, b = .86, patch = bend(new THREE.SphereGeometry(1, 48, 48, Math.PI / 2 - a, a * 2, Math.PI / 2 - b, b * 2), 1.004);
  const fm = new THREE.Mesh(patch, new THREE.MeshBasicMaterial({ map: face.tex, transparent: true, depthWrite: false })); fm.renderOrder = 1; head.add(fm);

  // ---- hair, ears, tail, accessories: described by the character
  const ears = [], tails = [], crown = [], tail = group(body, .1, -.78, -.42), locks = new Map();
  const bow = group(body, 0, -.16, .56); bow.rotation.x = -.35;
  const h = { ...M, hair: C.hair, deep: C.deep, head, tail, tails, crown, on, add,
    lock(points, w, d, color, o = {}, parent = head) { if (!locks.has(parent)) locks.set(parent, []); locks.get(parent).push(strand(points, w, d, { ...color, ...o })); },
    swing(parent, x, y, z, fill) { const g = group(parent, x, y, z); fill(g); return g; },
    ear(s, x, y, z, tilt) { const e = group(head, s * x, y, z); e.rotation.set(0, s * .3, -s * tilt); e.userData = { s, tilt }; ears.push(e); return e; },
    brooch: geo => add(bow, geo, M.gold, [0, 0, .09]),
    dots(g, y, dx, x) { add(g, merge([-dx, dx].map(q => at(ball(.017, .024, .012), x + q, .01, y))), M.dark, undefined, undefined, false); },
    speckle(shape, r, n, mat = M.gold) { add(body, merge(Array.from({ length: n }, (_, i) => { const u = i * 2.399 + .3, v = .42 + .4 * ((i * .618) % 1), R = (.36 + .1 * v + .23 * smooth(.15, 1, v)) * 1.03; return at(shape(r, .3), Math.sin(u) * R, -.14 - v * .98, Math.cos(u) * R * .94, -.25, u, i); })), mat, undefined, undefined, false); } };
  C.build(h);
  for (const [parent, list] of locks) add(parent, merge(list), M.hair);
  const buddy = group(root, 0, 0, 0); C.buddy(h, buddy);

  // ---- dress: pleated, gold line, cream hem
  const pleat = (u, v) => 1 + .075 * v * v * Math.cos(u * 13);
  add(body, surf((u, v) => { const r = (.36 + .1 * v + .23 * smooth(.15, 1, v)) * pleat(u, v); return V(Math.sin(u) * r, -.14 - v * .98 + .02 * v * Math.cos(u * 13), Math.cos(u) * r * .94); }, 156, 40, (u, v) => v > .93 ? '#fff7ea' : v > .885 ? W.trim : new THREE.Color(W.dress[0]).lerp(new THREE.Color(W.dress[1]), v * .9)), M.dress);
  add(body, surf((u, v) => { const r = .66 * (1 - v) + .001; return V(Math.sin(u) * r, -1.04, Math.cos(u) * r * .94); }, 40, 2), soft(new THREE.Color(W.dress[1]).multiplyScalar(.6), { rim: 0 }), [0, 0, 0], [0, 0, 0], false).material.side = THREE.DoubleSide;
  // capelet with scalloped edge
  add(body, surf((u, v) => { const r = .22 + .44 * Math.pow(v, .62) * (1 + .04 * v * Math.cos(u * 9)); return V(Math.sin(u) * r * 1.06, .02 - v * .44 - .035 * v * Math.abs(Math.cos(u * 4.5)), Math.cos(u) * r * .92); }, 144, 24, (u, v) => v > .9 ? W.trim : v > .7 ? (W.check && (Math.floor(u / Math.PI * 24) % 2) ^ (v > .8) ? '#ffb39c' : W.band) : v > .65 ? W.trim : W.cape), M.cape);
  add(body, merge(Array.from({ length: 27 }, (_, i) => { const u = i / 27 * Math.PI * 2, r = .66 * (1 + .04 * Math.cos(u * 9)); return at(ball(.028), Math.sin(u) * r * 1.07, -.43 - .035 * Math.abs(Math.cos(u * 4.5)), Math.cos(u) * r * .93); })), M.cream, undefined, undefined, false);
  add(body, torus(.27, .075, 1.1, 1), M.cream, [0, .01, .0]);
  // bow + brooch
  for (const s of [-1, 1]) {
    add(bow, strand([V(0, 0, 0), V(s * .12, .045, .03), V(s * .26, .05, .02), V(s * .33, .0, 0)], .13, .06, { center: V(0, 0, -5), prof: t => .28 + .72 * Math.sin(Math.min(1, t * 1.15) * Math.PI * .78) }), M.bow);
    add(bow, strand([V(0, 0, -.01), V(s * .07, -.13, .02), V(s * .13, -.27, .0)], .06, .03, { center: V(0, 0, -5), prof: t => .6 + .5 * t }), M.bow);
  }

  // ---- legs, socks, boots
  const legs = [-1, 1].map(s => { const l = group(root, s * .23, -1.05, .02); add(l, surf((u, v) => V(Math.sin(u) * .135, .12 - v * .44, Math.cos(u) * .135), 32, 30, (u, v) => v < .4 ? '#ffe6d8' : W.sock[Math.floor(v * 15) % 2]), M.sock); add(l, torus(.155, .055), M.cream, [0, -.3, 0]);
    for (const q of [-1, 1]) add(l, ball(.075, .05, .035), M.bow, [q * .065, -.33, .19], [0, 0, q * .35]); add(l, ball(.03), M.gold, [0, -.33, .22], undefined, false);
    add(l, surf((u, v) => { const y = v * Math.PI, r = Math.sin(y); return V(Math.sin(u) * r * .19, Math.max(Math.cos(y) * .19, -.12), Math.cos(u) * r * (Math.cos(u) > 0 ? .3 : .19)); }, 40, 24), M.boot, [0, -.44, .02]); return l; });

  // ---- arms: bell sleeves reaching for a target hand position
  const sleeve = surf((u, w) => { const v = 1 - w, r = .1 + .085 * v * v; return V(Math.sin(u) * r, v, Math.cos(u) * r); }, 32, 20, (u, w) => w < .14 ? '#fff7ea' : w < .22 ? W.trim : W.sleeve);
  const arms = [-1, 1].map(s => { const hand = group(body, 0, 0, 0); add(hand, ball(.115, .13, .115), M.skin); add(hand, ball(.045, .07, .045), M.skin, [-s * .08, .07, .05], [0, 0, s * .7]);
    return { s, arm: add(body, sleeve, M.dress), hand, from: V(s * .36, -.3, .12), at: V(s * .37, -.8, .74) }; });

  // ---- jar
  const jar = group(body, 0, JY, .8);
  const jp = [[.001, -.35], [.2, -.35], [.31, -.33], [.365, -.25], [.38, -.05], [.36, .12], [.3, .22], [.265, .26], [.265, .31]].map(p => new THREE.Vector2(...p));
  add(jar, new THREE.LatheGeometry(new THREE.SplineCurve(jp).getPoints(60).map(p => new THREE.Vector2(Math.max(p.x, .001), p.y)), 56), glass(), [0, 0, 0], [0, 0, 0], false).renderOrder = 5;
  add(jar, torus(.275, .032), M.bow, [0, .25, 0]);
  const lid = group(jar, 0, .36, 0); add(lid, surf((u, v) => { const y = v * Math.PI, r = Math.pow(Math.sin(y), .45) * .29; return V(Math.sin(u) * r, Math.cos(y) * .07, Math.cos(u) * r); }, 40, 16), M.gold); add(lid, ball(.07, .055, .07), M.cream, [0, .09, 0]);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: fx.T.glow, transparent: true, depthWrite: false })); glow.position.set(0, -.05, .1); glow.renderOrder = 4; jar.add(glow);

  // settle the stars with a tiny packing simulation so they rest on each other
  const N = 62, sr = .094, P = Array.from({ length: N }, () => V((rnd() - .5) * .4, rnd() * 1.4 - .2, (rnd() - .5) * .4)), wall = y => (y > .1 ? .32 : .36) - sr;
  for (let k = 0; k < 380; k++) {
    for (const p of P) p.y -= .004;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const d = P[i].clone().sub(P[j]), l = d.length() || .001, o = sr * 1.6 - l; if (o > 0) { d.multiplyScalar(o / l * .5); P[i].add(d); P[j].sub(d); } }
    for (const p of P) { p.y = Math.max(p.y, -.33 + sr * .75); const q = Math.hypot(p.x, p.z), w = wall(p.y); if (q > w) { p.x *= w / q; p.z *= w / q; } }
  }
  P.sort((p, q) => p.y - q.y);
  const candy = C.candy.map(([c, d]) => soft(c, { shade: d, gloss: .22, light: .25, line: .009 })), sg = { star: () => star(sr, .56), moon: () => moon(sr * 1.25, .4), heart: () => heart(sr * 1.12) }[C.token]();
  const stars = P.map((home, i) => { const m = add(jar, sg, candy[i % candy.length]); m.userData.home = home; m.rotation.set(rnd() * .8 - .4, rnd() * .8 - .4, C.token === 'heart' ? rnd() - .5 : rnd() * 6); return m; });
  const gem = add(jar, prep(new THREE.OctahedronGeometry(.2, 0).scale(.85, 1.2, .85)), soft(C.gem[0], { shade: C.gem[1], gloss: .9, light: .25, rim: .8 })); gem.visible = false;
  const shadow = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, opacity: .3, map: (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32); r.addColorStop(0, 'rgba(40,16,36,1)'); r.addColorStop(1, 'rgba(40,16,36,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })() })); shadow.position.set(0, -1.67, -.3); shadow.renderOrder = -1; root.add(shadow);

  // ---- motion
  const L = THREE.MathUtils.lerp, look = V(0, 0, 0), sway = { x: 0, v: 0 }, hop = { y: 0, v: 0 }; let blinkAt = 2, level = 0, fxAt = 0, idleAt = 6, idle = null, gemmed = false;
  /** kick: window velocity in px/s, so hair and tail trail behind while she is dragged. */
  function update(t, dt, name, fill, squeeze, target, calm, kick, voice) {
    const mood = MOODS[name]; level = voice;
    const k = 1 - Math.exp(-dt * 9), amp = calm ? 0 : 1; look.lerp(target, k);
    sway.v += (clamp(-kick.x / 900, -1.1, 1.1) - sway.x) * 120 * dt - sway.v * 9 * dt; sway.x += sway.v * dt; hop.v += (clamp(kick.y / 900, -.8, .8) - hop.y) * 120 * dt - hop.v * 9 * dt; hop.y += hop.v * dt;
    U.uTime.value = calm ? 0 : t; U.uSway.value.set(sway.x * .5, hop.y * .4);

    if (t > idleAt) { idle = { at: t, kind: ['peek', 'tilt', 'ear'][Math.floor(Math.random() * 3)] }; idleAt = t + 7 + Math.random() * 7; }
    const it = idle && mood.idle && amp ? Math.sin(clamp((t - idle.at) / 2.2) * Math.PI) : 0, peek = idle?.kind === 'peek' ? it : 0, tilt = idle?.kind === 'tilt' ? it : 0, flick = idle?.kind === 'ear' ? it * Math.sin(t * 22) : 0;

    const E = C.energy, pressing = squeeze >= 0 && squeeze < .7, shake = (pressing ? .022 : mood.shake || 0) * amp, breath = Math.sin(t * (mood.pace || 2)) * amp, jump = mood.hop ? Math.abs(Math.sin(t * (3.6 + E))) * amp * Math.min(E, 1.2) : 0, land = mood.hop ? smooth(.35, 0, jump) : 0;
    root.rotation.z = sway.x * .22; root.position.x = 0;
    body.scale.set(1 - breath * .008 + land * .025, 1 + breath * .013 - land * .035, 1 - breath * .008 + land * .025); body.position.set(Math.sin(t * 47) * shake, jump * .17, 0);
    legs.forEach((l, i) => { l.position.y = -1.05 + body.position.y; l.rotation.set(jump * .35 * (i ? 1 : -.6), 0, -sway.x * .5); });
    shadow.scale.set(1.5 - jump * .35, .2 - jump * .05, 1); shadow.material.opacity = .3 - jump * .1;
    head.rotation.set(L(head.rotation.x, (mood.nod || 0) - look.y * .2 + peek * .3, k), L(head.rotation.y, look.x * .42, k), L(head.rotation.z, (mood.tilt || 0) + tilt * .16 + Math.sin(t * 1.1) * .025 * amp + sway.x * .2, k));
    ears.forEach((e, i) => { const { s, tilt: rest } = e.userData; e.rotation.z = L(e.rotation.z, -s * (rest + (mood.ears || 0)) + (i ? flick : -flick) * .2 + sway.x * .3, k); e.rotation.x = L(e.rotation.x, -(mood.ears || 0) * .35, k); });
    tails.forEach((e, i) => { e.rotation.z = Math.sin(t * 2 + i * .7) * .05 * amp + sway.x * .7 + (i ? 1 : -1) * jump * .18; e.rotation.x = hop.y * .4; });
    crown.forEach(e => { e.rotation.z = Math.sin(t * 2.6) * .06 * amp + sway.x * .3; }); buddy.position.set(-1.16 + Math.sin(t * .9) * .08 * amp, .2 + Math.sin(t * 1.7) * .12 * amp + jump * .1, .75 + Math.cos(t * .9) * .15 * amp); buddy.rotation.set(0, .3 + Math.sin(t * .9) * .3 * amp, Math.sin(t * 1.3) * .2 * amp + sway.x * .4);
    tail.rotation.set(0, Math.sin(t * 1.6) * .22 * amp, Math.sin(t * 2.1) * .1 * amp + sway.x * .4);

    const press = pressing ? .5 + .5 * Math.sin(t * 13) * amp : 0, lift = mood.lift || 0;
    arms.forEach(o => {
      o.at.lerp(mood.wave && o.s > 0 ? V(.98 + Math.sin(t * 9) * .1 * amp, .06, .34) : mood.cheer ? V(o.s * .86, .12 + Math.sin(t * 9) * .05 * amp, .3) : V(o.s * (.39 - press * .07), JY - .02 + lift, .8), k);
      o.hand.position.copy(o.at); o.hand.rotation.z = mood.wave && o.s > 0 ? -.35 + Math.sin(t * 9) * .3 * amp : 0; const d = o.at.clone().sub(o.from), len = d.length();
      o.arm.position.copy(o.from); o.arm.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); o.arm.scale.set(1, len * .93, 1);
    });
    jar.position.y = L(jar.position.y, JY + lift, k); jar.scale.set(.92 - press * .13, .92 + press * .07, .92 - press * .05); jar.rotation.z = Math.sin(t * 1.4) * .025 * amp + sway.x * .25;

    const n = Math.round(fill * N), pull = squeeze >= 0 ? Math.min(squeeze / .68, 1) : 0, e = pull * pull;
    stars.forEach((m, i) => { m.visible = i < n && pull < 1; if (!m.visible) return; const h = m.userData.home, s = 1 - e, c = Math.cos(e * 9), z = Math.sin(e * 9), j = pressing ? Math.sin(t * 30 + i * 2) * .012 : 0;
      m.position.set((h.x * c - h.z * z) * s + j, h.y * s + Math.sin(t * 1.7 + i) * .004 * amp, (h.x * z + h.z * c) * s); m.scale.setScalar(1 - e * .55); m.rotation.z += dt * e * 8; });
    lid.position.y = L(lid.position.y, .36 + (squeeze < 0 ? Math.max(0, fill - .8) * .42 : 0), k); lid.rotation.z = fill > .85 && squeeze < 0 ? Math.sin(t * 15) * .07 * amp : 0;
    const born = squeeze >= .66; gem.visible = born; if (born) { gem.rotation.y = t * 1.8; gem.scale.setScalar(Math.min(1, (squeeze - .66) * 10) * (1 + .05 * Math.sin(t * 5))); if (!gemmed) for (let i = 0; i < 12; i++) { const q = i / 12 * 6.28; fx.emit('spark', Math.cos(q) * .3, -.75 + Math.sin(q) * .3, 1.25, { vx: Math.cos(q) * 1.5, vy: Math.sin(q) * 1.5, size: .24, life: .9, spin: 3 }); } } gemmed = born;
    const bright = born ? 1 : clamp(fill * 1.15) * (1 + pull); U.uGlow.value = L(U.uGlow.value, .15 + bright * 1.05 + .06 * Math.sin(t * 3) * amp, k); glow.scale.setScalar(.7 + bright * .75); glow.material.opacity = .25 + bright * .4; jar.getWorldPosition(U.uJar.value);

    if (t > fxAt && amp) { fxAt = t + (mood.fxEvery || 1.1); const r = Math.random, s = r() < .5 ? -1 : 1;
      if (mood.fx === 'spark') fx.emit('spark', s * (.75 + r() * .5), r() * 2.2 - .9, .9, { vy: .22, size: .1 + r() * .12, life: 1.5, spin: 1 });
      if (mood.fx === 'zed') fx.emit('zed', .75, 1.55, .9, { vx: .28, vy: .34, size: .3, life: 2.2, rot: -.2 });
      if (mood.fx === 'sweat') fx.emit('drop', s * .98, 1.35, .95, { vx: s * .4, vy: .5, g: 2.2, size: .24, life: .9, rot: -s * .5 });
      if (mood.fx === 'puff') fx.emit('puff', s * 1.0, 1.0, .8, { vx: s * .9, vy: .25, size: .24, life: .6 });
      if (mood.fx === 'bang') fx.emit('bang', .95, 1.85, .9, { vy: .1, size: .5, life: .9, rot: -.2 }); }
    fx.step(dt);

    if (t > blinkAt) blinkAt = t + 2.2 + Math.random() * 3.5; const left = blinkAt - t, open = left < .06 ? .5 : left < .15 ? .05 : left < .2 ? .5 : 1;
    face.draw({ eyes: mood.eyes, open, lx: Math.round(look.x * 5) / 5, ly: Math.round((-look.y + peek) * 5) / 5, brow: mood.brow || 0, lift: mood.browLift || 0, blush: mood.blush ?? .55, mouth: level > .45 ? 'open' : level > .12 ? 'talk' : C.mouths[name] || mood.mouth });
  }
  return { root, update, dispose() { root.traverse(o => { o.geometry?.dispose(); const m = o.material; if (m) { m.map?.dispose(); m.dispose(); } }); } };
}
