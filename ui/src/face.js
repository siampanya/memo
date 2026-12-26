import * as THREE from 'three';
const INK = '#4b2433';

// Anime face painted on a canvas that wraps the front of the head.
export function makeFace(E) {
  const c = document.createElement('canvas'); c.width = c.height = 512; // drawn in 1024 units; she is small on screen
  const g = c.getContext('2d'), tex = new THREE.CanvasTexture(c); g.scale(.5, .5); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  let last = '';
  const path = f => { g.beginPath(); f(); };
  const line = (w, f, color = INK) => { g.strokeStyle = color; g.lineWidth = w; path(f); g.stroke(); };
  const fill = (color, f) => { g.fillStyle = color; path(f); g.fill(); };
  const oval = (x, y, a, b, r = 0) => g.ellipse(x, y, a, b, r, 0, Math.PI * 2);
  const twinkle = (x, y, r) => { for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * .34 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.sin(a) * q, y - Math.cos(a) * q); } g.closePath(); };

  function eye(s, f) {
    const x = 512 + s * 222, y = 606, w = 128, h = 160, m = f.eyes;
    g.lineCap = g.lineJoin = 'round';
    const lashes = (x0, y0, up) => { for (const [dx, dy, l] of [[0, 0, 40], [-16, -24, 34]]) line(13, () => { g.moveTo(x0 + s * dx, y0 + dy); g.quadraticCurveTo(x0 + s * (dx + l * .6), y0 + dy, x0 + s * (dx + l), y0 + dy - l * .55 * up); }); };
    if (m === 'happy') { line(26, () => { g.moveTo(x - 104, y + 44); g.quadraticCurveTo(x, y - 104, x + 104, y + 44); }); return lashes(x + s * 98, y + 28, .5); }
    if (m === 'closed' || f.open < .15) { line(24, () => { g.moveTo(x - 104, y + 26); g.quadraticCurveTo(x, y + 100, x + 104, y + 26); }); return lashes(x + s * 98, y + 40, -.6); }
    if (m === 'squeeze') return line(28, () => { g.moveTo(x + s * 86, y - 60); g.lineTo(x - s * 66, y + 6); g.lineTo(x + s * 86, y + 70); });

    const worried = m === 'worried', wide = m === 'wide', cut = m === 'open' ? E.lid || 0 : 0, top = y - h + 2 * h * Math.max(cut, 1 - f.open), k = worried ? .88 : wide ? .8 : 1;
    const shape = () => { g.moveTo(x - w, y - 6); g.bezierCurveTo(x - w * .96, y - h * 1.12, x + w * .96, y - h * 1.12, x + w, y - 6); g.bezierCurveTo(x + w * .92, y + h * .92, x + w * .42, y + h, x, y + h); g.bezierCurveTo(x - w * .42, y + h, x - w * .92, y + h * .92, x - w, y - 6); };
    g.save(); path(shape); g.clip(); path(() => g.rect(x - 200, top, 400, 500)); g.clip();
    const sc = g.createLinearGradient(0, y - h, 0, y + h); sc.addColorStop(0, '#e9cfd9'); sc.addColorStop(.34, '#fffaf8'); sc.addColorStop(1, '#ffffff'); g.fillStyle = sc; g.fillRect(x - 200, y - 200, 400, 420);
    const ix = x - s * 8 + f.lx * 26, iy = y + 6 + f.ly * 20, a = 108 * k, b = 141 * k;
    // iris: night-teal to sea-glass, darker rim, light pooled at the bottom
    const ir = g.createLinearGradient(0, iy - b, 0, iy + b); E.iris.forEach((c, i) => ir.addColorStop([0, .42, .78, 1][i], c));
    fill(E.rim, () => oval(ix, iy, a, b)); fill(ir, () => oval(ix, iy + 3, a - 9, b - 9));
    g.save(); path(() => oval(ix, iy, a - 9, b - 9)); g.clip();
    g.globalAlpha = .35; for (let i = 0; i < 22; i++) { const q = i / 22 * Math.PI * 2; line(4, () => { g.moveTo(ix + Math.cos(q) * a * .46, iy + Math.sin(q) * b * .46); g.lineTo(ix + Math.cos(q) * a * .86, iy + Math.sin(q) * b * .86); }, i % 2 ? E.iris[3] : E.rim); } g.globalAlpha = 1;
    const pool = g.createRadialGradient(ix, iy + b * .74, 4, ix, iy + b * .74, a * .85); pool.addColorStop(0, 'rgba(255,250,205,.95)'); pool.addColorStop(1, 'rgba(255,240,180,0)'); g.fillStyle = pool; g.fillRect(ix - a, iy, a * 2, b); g.restore();
    fill(E.pupil, () => oval(ix, iy - 4, a * .4, b * .42)); 
    const sh = g.createLinearGradient(0, y - h, 0, y - h * .25); sh.addColorStop(0, 'rgba(40,14,40,.6)'); sh.addColorStop(1, 'rgba(40,14,40,0)'); g.fillStyle = sh; g.fillRect(x - 200, y - h - 20, 400, h);
    fill('#ffffff', () => oval(ix - 36 * k, iy - 58 * k, 31 * k, 40 * k, -.35)); fill('#ffffff', () => oval(ix + 40 * k, iy + 48 * k, 14 * k, 18 * k)); fill('#fff6c9', () => twinkle(ix + 34 * k, iy - 34 * k, 24 * k));
    if (worried) { fill('rgba(255,255,255,.9)', () => oval(ix - 20, iy + 84, 34, 14)); }
    g.restore();
    // upper lid: thick in the middle, tapering, with an outer flick
    const ly = cut || f.open < .9 ? top - 6 : y - h * .9, dip = worried ? 26 : 0, X = q => x + s * q;
    fill(INK, () => {
      g.moveTo(X(-w - 2), ly + 74 - dip * 1.6); g.bezierCurveTo(X(-w * .62), ly - 26 - dip * .3, X(w * .5), ly - 42 + dip * .4, X(w + 8), ly + 72 + dip); g.quadraticCurveTo(X(w + 26), ly + 78 + dip, X(w + 44), ly + 54 + dip);
      g.quadraticCurveTo(X(w + 34), ly + 104 + dip, X(w - 2), ly + 104 + dip); g.bezierCurveTo(X(w * .52), ly + 6 + dip * .5, X(-w * .5), ly + 12 - dip * .4, X(-w - 2), ly + 74 - dip * 1.6);
    });
    line(9, () => { g.moveTo(X(w * .98), ly + 40 + dip); g.quadraticCurveTo(X(w * 1.2), ly + 32 + dip, X(w * 1.28), ly + 8 + dip); });
    line(5, () => { g.moveTo(X(-w * .55), ly - 24 - dip); g.quadraticCurveTo(X(w * .15), ly - 58, X(w * .8), ly + 2 + dip); }, 'rgba(168,84,88,.55)');
    line(7, () => { g.moveTo(X(-w * .3), y + h + 3); g.quadraticCurveTo(X(w * .3), y + h + 6, X(w * .72), y + h * .72); }, 'rgba(120,52,64,.75)');
  }
  function brow(s, f) {
    const x = 512 + s * 218, y = 392 - (f.lift || 0) * 20, q = f.brow || 0;
    fill(E.brow, () => { g.moveTo(x - s * 66, y + 10 - q * 34); g.quadraticCurveTo(x - s * 6, y - 26 - q * 4, x + s * 70, y + 8 + q * 22); g.quadraticCurveTo(x - s * 4, y - 6 - q * 4, x - s * 66, y + 24 - q * 34); });
  }
  function mouth(m) {
    const x = 512, y = 806; g.lineCap = g.lineJoin = 'round';
    if (m === 'cat') return line(12, () => { g.moveTo(x - 52, y); g.quadraticCurveTo(x - 27, y + 38, x, y + 4); g.quadraticCurveTo(x + 27, y + 38, x + 52, y); });
    if (m === 'smile') return line(12, () => { g.moveTo(x - 40, y); g.quadraticCurveTo(x, y + 34, x + 40, y); });
    if (m === 'wavy') return line(12, () => { g.moveTo(x - 60, y + 16); g.bezierCurveTo(x - 36, y - 24, x - 16, y + 44, x + 8, y + 10); g.bezierCurveTo(x + 26, y - 14, x + 40, y + 32, x + 60, y + 8); });
    if (m === 'flat') return line(12, () => { g.moveTo(x - 26, y + 12); g.quadraticCurveTo(x, y + 20, x + 26, y + 12); });
    if (m === 'o') { fill('#b23a50', () => oval(x, y + 14, 26, 34)); return line(10, () => oval(x, y + 14, 26, 34)); }
    const [w, h] = m === 'open' ? [80, 96] : [52, 58];
    const shape = () => { g.moveTo(x - w, y - 10); g.quadraticCurveTo(x, y + 12, x + w, y - 10); g.bezierCurveTo(x + w * .9, y + h * .75, x + w * .45, y + h, x, y + h); g.bezierCurveTo(x - w * .45, y + h, x - w * .9, y + h * .75, x - w, y - 10); };
    fill('#a92f4b', shape); g.save(); path(shape); g.clip(); fill('#ff8f94', () => oval(x, y + h * 1.02, w * .72, h * .46)); if (E.fang) fill('#fff', () => { g.moveTo(x + w * .34, y - 8); g.lineTo(x + w * .62, y - 8); g.lineTo(x + w * .46, y + 20); }); g.restore(); line(11, shape);
  }
  function draw(f) {
    const key = [f.eyes, f.open.toFixed(1), f.lx, f.ly, f.mouth, f.brow, f.lift, f.blush].join(); if (key === last) return; last = key;
    g.clearRect(0, 0, 1024, 1024);
    // soft shadow cast by the fringe
    const fr = g.createLinearGradient(0, 250, 0, 520); fr.addColorStop(0, 'rgba(226,120,110,.62)'); fr.addColorStop(1, 'rgba(226,120,110,0)'); g.fillStyle = fr; g.fillRect(0, 0, 1024, 520);
    g.globalCompositeOperation = 'destination-out'; for (const [x0, x1] of [[0, 210], [1024, 814]]) { const e = g.createLinearGradient(x0, 0, x1, 0); e.addColorStop(0, '#000'); e.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = e; g.fillRect(Math.min(x0, x1), 0, 210, 1024); } g.globalCompositeOperation = 'source-over';
    for (const s of [-1, 1]) {
      const bx = 512 + s * 336, by = 778; g.save(); g.translate(bx, by); g.scale(1.35, .8);
      const b = g.createRadialGradient(0, 0, 6, 0, 0, 92); b.addColorStop(0, `rgba(255,104,112,${.72 * f.blush})`); b.addColorStop(.5, `rgba(255,120,120,${.34 * f.blush})`); b.addColorStop(1, 'rgba(255,130,120,0)'); g.fillStyle = b; g.fillRect(-100, -100, 200, 200); g.restore();
      if (f.blush > .6) for (const d of [-24, 0, 24]) line(6, () => { g.moveTo(bx + d + 7, by - 15); g.lineTo(bx + d - 7, by + 13); }, 'rgba(226,70,90,.55)');
      eye(s, f); brow(s, f);
    }
    fill('rgba(214,104,96,.55)', () => oval(512, 716, 9, 6)); mouth(f.mouth); tex.needsUpdate = true;
  }
  return { tex, draw };
}
