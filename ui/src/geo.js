import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
let seed = 11; export const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const col = c => new THREE.Color(c);

// Every geometry carries color + aT (t along, position across, random), which the shader needs.
export function prep(g) {
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  if (!g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  if (!g.attributes.aT) g.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  return g;
}
/** Surface from fn(u,v) wrapped around u; paint(u,v) returns an optional color. */
export function surf(fn, nu, nv, paint) {
  const pos = [], c = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
    const u = i / nu * Math.PI * 2, v = j / nv, p = fn(u, v), k = col(paint ? paint(u, v) : '#fff'); pos.push(p.x, p.y, p.z); c.push(k.r, k.g, k.b);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * nu + i, b = j * nu + (i + 1) % nu, d = a + nu, e = b + nu; idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(idx); g.computeVertexNormals(); return prep(g);
}
export const ball = (x, y = x, z = x) => prep(new THREE.SphereGeometry(1, 40, 32).scale(x, y, z));

/** A lock of hair: flat tapered sweep along points, bulging away from `center`. */
export function strand(points, W, D, o = {}) {
  const curve = new THREE.CatmullRomCurve3(points), S = o.seg || 26, R = 18, center = o.center || V(0, 0, 0), r = rnd();
  const prof = o.prof || (t => (.5 + .5 * smooth(0, .34, t)) * Math.pow(1 - Math.pow(t, 3), .9));
  const root = col(o.root || '#fff'), tip = col(o.tip || o.root || '#fff'), pos = [], c = [], at = [], idx = [];
  for (let i = 0; i <= S; i++) {
    const t = i / S, P = curve.getPoint(t), T = curve.getTangent(t), O = P.clone().sub(center).addScaledVector(T, -P.clone().sub(center).dot(T)).normalize(), B = T.clone().cross(O), w = Math.max(prof(t), .002), k = root.clone().lerp(tip, smooth(.3, 1, t));
    for (let j = 0; j < R; j++) {
      const a = j / R * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), q = P.clone().addScaledVector(B, W * w * x).addScaledVector(O, D * w * (y > 0 ? y : y * .5));
      const ao = 1 - .16 * Math.pow(Math.abs(x), 6); pos.push(q.x, q.y, q.z); c.push(k.r * ao, k.g * ao, k.b * ao); at.push(t, x, r);
    }
  }
  for (let i = 0; i < S; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R, d = a + R, e = b + R; idx.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const merge = list => mergeGeometries(list.map(g => { const h = prep(g.index ? g.toNonIndexed() : g); return h; }));
export const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));

/** Inflated candy shape from a closed outline given in polar steps. */
const puffy = (outline, r, depth) => surf((u, v) => { const [x, y] = outline(-u), th = v * Math.PI, m = Math.sin(th); return V(x * m * r, y * m * r, Math.cos(th) * r * depth); }, 60, 22);
export const star = (r, depth = .5) => puffy(u => { const k = .56 + .44 * Math.pow(.5 + .5 * Math.cos(u * 5), 1.3); return [Math.sin(u) * k, Math.cos(u) * k]; }, r, depth);
export const flower = (r, depth = .4) => puffy(u => { const k = .7 + .3 * Math.pow(Math.abs(Math.cos(u * 2.5)), .7); return [Math.sin(u) * k, Math.cos(u) * k]; }, r, depth);
export const heart = (r, depth = .55) => puffy(u => [16 * Math.sin(u) ** 3 / 16.5, (13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u) + 2.4) / 16.5], r, depth);
export const moon = (r, depth = .3) => strand(Array.from({ length: 9 }, (_, i) => { const a = -2.2 + i / 8 * 4.4; return V(-Math.cos(a) * r * .72 + r * .18, Math.sin(a) * r * .8, 0); }), r * .34, r * depth, { center: V(0, 0, -9), prof: t => Math.pow(Math.sin(clamp(t, .004, .996) * Math.PI), .7) });
export const tube = (pts, r, seg = 30) => prep(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 14));
export const torus = (R, r, sx = 1, sz = 1) => prep(new THREE.TorusGeometry(R, r, 14, 48).rotateX(Math.PI / 2).scale(sx, 1, sz));
