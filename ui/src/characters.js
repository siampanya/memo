import { V, clamp, smooth, strand, ball, torus, star, moon, heart, flower, merge, at } from './geo.js';

// Everything that makes a character herself. `figure.js` owns the shared body, jar, face, and motion.
const mirror = f => [-1, 1].forEach(f);
const spear = t => (.6 + .4 * smooth(0, .3, t)) * Math.pow(1 - Math.pow(t, 5), .8);

/** Swept or blunt fringe: [start azimuth, tip azimuth, tip angle, width, lift, sweep]. */
const fringe = (h, rows, prof) => rows.forEach(([a0, a, th, w, k, sw = 0]) => h.lock([h.on(a0, 7, 1.02), h.on(a * .8 + a0 * .2 - sw, 30, k + .02), h.on(a - sw * .6, 54, k + .045), h.on(a, th - 10, k + .03), h.on(a + sw, th, k)], w, .085, h.hair, { prof }));
const cap = h => h.add(h.head, ball(1.06, 1, .98), h.capMat, [0, .06, -.17]);

const memo = {
  name: { th: 'เมโม', en: 'Memo', ja: 'メモ' }, token: 'star', energy: 1,
  hair: { root: '#ffd2a1', tip: '#ff9c9c', shade: '#e39a95' }, deep: { root: '#f2b88c', tip: '#ee8793' },
  eyes: { iris: ['#123a52', '#1c8a96', '#5fe0cd', '#d8fff0'], rim: '#0f2f45', pupil: '#0b2234', brow: '#c9785a', fang: true },
  wear: { dress: ['#62d6c6', '#2f9fae'], dressShade: '#7fa3bd', cape: '#fff8ee', band: '#62d6c6', trim: '#ffc646', bow: '#ff7d7d', bowShade: '#cf4f6d', sleeve: '#4cc0b8', boot: '#a86a5b', sock: ['#fff4e3', '#ffb0a6'] },
  candy: [['#ffcf4d', '#ff9d4a'], ['#ffe9a6', '#ffb86b'], ['#ffcf4d', '#ff9d4a'], ['#ff9fa3', '#ef6b86'], ['#9ff0dc', '#4cb9bd']], gem: ['#8fecff', '#3f9fe0'], glow: '255,214,110',
  mouths: { work: 'cat' }, inner: '#ffb5b8',
  build(h) {
    const { on, lock, hair, deep } = h; cap(h);
    for (let i = 0; i < 11; i++) { const az = 92 + i * 17.6, e = Math.sin((az - 180) * Math.PI / 180); lock([on(az, 20, 1.02), on(az, 55, 1.1), on(az, 92, 1.13), on(az, 118, 1.08), on(az + e * 6, 134, 1.2)], .27, .13, deep); }
    mirror(s => { lock([on(s * 20, 10, 1), on(s * 60, 36, 1.1), on(s * 77, 70, 1.13), on(s * 76, 100, 1.1), on(s * 68, 126, 1.13)], .22, .12, hair); lock([on(s * 14, 8, 1), on(s * 68, 42, 1.12), on(s * 90, 76, 1.15), on(s * 90, 104, 1.12), on(s * 97, 122, 1.24)], .24, .12, hair); });
    fringe(h, [[26, 56, 92, .24, 1.05, 5], [-26, -55, 94, .25, 1.05, -5], [22, 33, 80, .22, 1.075, 7], [-14, -34, 82, .25, 1.075, -7], [16, 12, 74, .2, 1.095, -5], [10, -11, 84, .24, 1.115, -9], [20, 46, 72, .1, 1.115, 6], [4, -25, 73, .09, 1.125, -6]]);
    h.crown.push(h.swing(h.head, .02, 1.02, .02, g => lock([V(0, 0, 0), V(.06, .2, .02), V(.22, .34, .03), V(.4, .27, .05)], .075, .045, hair, { center: V(.2, 0, 0) }, g)));
    h.add(h.head, star(.17), h.gold, [.68, .52, .86], [-.28, .62, .3]); h.add(h.head, star(.085), h.cream, [.87, .28, .76], [-.1, .8, -.2]);
    // cat ears with fluff
    mirror(s => { const e = h.ear(s, .56, .76, -.02, .36), prof = t => Math.pow(1 - t, .78) * (1 + .25 * t), center = V(0, .3, -9);
      h.add(e, strand([V(0, -.12, 0), V(0, .2, .02), V(s * .01, .5, 0), V(s * .03, .8, -.04)], .4, .14, { ...hair, center, prof }), h.fur);
      h.add(e, strand([V(0, -.05, .11), V(0, .18, .14), V(s * .01, .4, .11), V(s * .02, .6, .05)], .26, .06, { center, prof }), h.innerMat, undefined, undefined, false);
      h.add(e, merge([[-.13, .28, .3], [.0, .36, 0], [.13, .27, -.3]].map(([x, l, r]) => strand([V(x, -.08, .14), V(x * .9 - r * .1, l * .5, .21), V(x * .7 - r * .25, l, .2)], .085, .05, { center }))), h.fluff); });
    // round fluffy pigtails with a flick at the end
    mirror(s => h.tails.push(h.swing(h.head, s * .95, -.36, -.18, g => {
      const c = V(s * .1, -.3, -.1), puff = t => Math.pow(Math.sin(Math.pow(clamp(t * .94 + .06), .72) * Math.PI), .85);
      lock([V(-s * .02, .02, -.08), V(s * .2, -.24, -.2), V(s * .3, -.58, -.16), V(s * .46, -.86, -.08)], .32, .24, deep, { center: c, prof: puff }, g);
      lock([V(0, .02, .04), V(s * .16, -.24, .1), V(s * .2, -.6, .1), V(s * .36, -.98, .04)], .3, .24, hair, { center: c, prof: puff }, g);
      lock([V(-s * .02, .0, .1), V(s * .0, -.24, .2), V(-s * .02, -.52, .2), V(s * .1, -.76, .16)], .15, .1, hair, { center: c }, g);
      h.add(g, torus(.13, .06), h.bow, [s * .02, -.02, .02], [0, 0, s * .7]); h.add(g, star(.11), h.gold, [s * .06, 0, .2], [0, s * .3, .2]); })));
    h.add(h.tail, strand([V(0, 0, 0), V(.42, -.12, -.22), V(.86, .08, -.2), V(.92, .5, -.1), V(.72, .78, 0)], .125, .125, { ...hair, center: V(.4, .5, 0), seg: 36, prof: t => .72 + .5 * t - (t > .9 ? ((t - .9) * 10) ** 2.4 * 1.2 : 0) }), h.fur);
    h.brooch(star(.1));
  },
  buddy(h, g) { h.add(g, star(.15, .6), h.gold); h.dots(g, .085, .045, 0); },
};

const luna = {
  name: { th: 'ลูน่า', en: 'Luna', ja: 'ルナ' }, token: 'moon', energy: .45,
  hair: { root: '#f1edff', tip: '#a9b4fb', shade: '#9c93d4' }, deep: { root: '#cfcbf5', tip: '#8f9bee' },
  eyes: { iris: ['#3b1c5e', '#8a4fc4', '#ee9be0', '#ffe6fb'], rim: '#2d1449', pupil: '#24103d', brow: '#9d93c9', lid: .13 },
  wear: { dress: ['#6b80dc', '#2f3b8c'], dressShade: '#6d6fb4', cape: '#fdfcff', band: '#7f92ea', trim: '#ffe08a', bow: '#e9a0d8', bowShade: '#a663b0', sleeve: '#5a6fd0', boot: '#4a4a86', sock: ['#ffffff', '#c9d0ff'] },
  candy: [['#ffe88f', '#ffb866'], ['#fff6cf', '#ffcf8c'], ['#cfd6ff', '#8f9bee'], ['#ffe88f', '#ffb866'], ['#ffc9ee', '#d987cf']], gem: ['#dcd2ff', '#8a78e6'], glow: '255,232,160',
  mouths: { work: 'smile', fresh: 'smile', done: 'smile' }, inner: '#ffc4dc',
  build(h) {
    const { on, lock, hair, deep } = h; cap(h);
    // long hair falling behind the body in soft waves
    for (let i = 0; i < 13; i++) { const az = 84 + i * 16, r = az * Math.PI / 180, x = Math.sin(r), z = Math.min(Math.cos(r), .1), w = i % 2 ? .1 : -.06; lock([on(az, 18, 1.02), on(az, 55, 1.1), on(az, 92, 1.14), V(x * 1.04, -.75, z * .72 - .14), V(x * (1.14 + w), -1.35, z * .66 - .18), V(x * (1.1 - w * .6), -1.9, z * .6 - .16), V(x * (1 + w), -2.36 + Math.abs(x) * .18, z * .56 - .14)], .32, .13, i % 2 ? hair : deep, { seg: 44, prof: spear }); }
    // hime side locks
    mirror(s => { lock([on(s * 18, 9, 1), on(s * 60, 38, 1.1), on(s * 74, 72, 1.14), V(s * .96, -.42, .46), V(s * .9, -.98, .46)], .2, .12, hair, { prof: spear, seg: 34 }); lock([on(s * 14, 8, 1), on(s * 70, 42, 1.12), on(s * 88, 76, 1.16), V(s * 1.08, -.36, .16), V(s * 1.05, -.8, .18)], .22, .12, hair, { prof: spear, seg: 34 }); });
    fringe(h, [[34, 57, 91, .2, 1.05], [-34, -57, 91, .2, 1.05], [22, 38, 80, .2, 1.07], [-22, -38, 80, .2, 1.07], [11, 20, 77, .19, 1.09], [-11, -20, 77, .19, 1.09], [0, 0, 78, .2, 1.11, 3]], spear);
    // one tall ear, one folded
    const prof = t => (.62 + .38 * Math.sin(clamp(t * 1.15) * Math.PI * .8)) * Math.pow(1 - Math.pow(t, 6), .7), center = V(0, 0, -9);
    for (const [s, pts, ins] of [[-1, [V(0, -.15, 0), V(-.03, .24, .02), V(-.08, .56, 0), V(-.02, .88, -.02)], [V(0, .02, .11), V(-.03, .28, .14), V(-.07, .54, .11), V(-.03, .76, .06)]],
      [1, [V(0, -.15, 0), V(.05, .22, .02), V(.17, .5, .06), V(.42, .56, .14), V(.62, .32, .2), V(.68, .04, .22)], [V(0, .02, .11), V(.05, .22, .14), V(.13, .4, .16)]]]) {
      const e = h.ear(s, .46, .86, -.04, .22); h.add(e, strand(pts, .23, .11, { ...hair, center, prof, seg: 34 }), h.fur); h.add(e, strand(ins, .13, .05, { center, prof }), h.innerMat, undefined, undefined, false);
    }
    h.add(h.head, moon(.24), h.gold, [-.68, .56, .86], [-.28, -.62, -.35]); h.add(h.head, star(.07), h.gold, [-.56, .56, .98], [-.2, -.5, .2]); h.add(h.head, merge([[.0, 0, .05], [.09, -.1, .038], [.15, -.22, .03]].map(([x, y, r]) => at(ball(r), x, y, 0))), h.cream, [-.9, .32, .74]);
    h.add(h.tail, merge([[0, 0, 0, .2], [.12, .08, -.02, .13], [-.12, .06, 0, .13], [.02, .15, .02, .12], [.04, -.12, .02, .13]].map(([x, y, z, r]) => at(ball(r), x + .55, y - .02, z + .08))), h.fluff);
    h.brooch(moon(.15, .4)); h.speckle(star, .042, 16);
  },
  buddy(h, g) { h.add(g, moon(.24, .42), h.gold, [0, 0, 0], [0, 0, -.35]); h.add(g, star(.05), h.cream, [.1, .06, .04]); },
};

const koko = {
  name: { th: 'โคโค่', en: 'Koko', ja: 'ココ' }, token: 'heart', energy: 1.35,
  hair: { root: '#a56b4c', tip: '#e2a162', shade: '#9a5350' }, deep: { root: '#8a553f', tip: '#c98a58' },
  eyes: { iris: ['#5a2410', '#c4691c', '#ffc65a', '#fff0b8'], rim: '#4a1c0c', pupil: '#331208', brow: '#8a553f' },
  wear: { dress: ['#ffd666', '#f3a03f'], dressShade: '#d98a62', cape: '#fffaf0', band: '#f0654f', trim: '#fff0cf', bow: '#f0654f', bowShade: '#b8394a', sleeve: '#ffc24d', boot: '#8f4f3c', sock: ['#fff4e3', '#f58a70'], check: true },
  candy: [['#ffbe3d', '#f08a2c'], ['#ffd97a', '#f5a04a'], ['#ff8a78', '#e2506a'], ['#ffbe3d', '#f08a2c'], ['#fff0c4', '#f2b27a']], gem: ['#ff9d7a', '#dd4a63'], glow: '255,196,84',
  mouths: { work: 'smile' }, inner: '#ffd9b8',
  build(h) {
    const { on, lock, hair, deep } = h; cap(h);
    // short bob, ends flicking out
    for (let i = 0; i < 13; i++) { const az = 84 + i * 16, k = i % 2 ? 1.34 : 1.24; lock([on(az, 20, 1.02), on(az, 55, 1.11), on(az, 90, 1.15), on(az, 112, 1.1), on(az + (i % 2 ? 5 : -4), 124, k)], .27, .14, i % 2 ? hair : deep); }
    mirror(s => { lock([on(s * 20, 10, 1), on(s * 62, 38, 1.1), on(s * 76, 72, 1.14), on(s * 77, 98, 1.09), on(s * 86, 116, 1.26)], .24, .12, hair); lock([on(s * 22, 10, 1), on(s * 56, 36, 1.09), on(s * 66, 70, 1.12), on(s * 66, 94, 1.08), on(s * 58, 110, 1.13)], .14, .1, hair); });
    fringe(h, [[16, 31, 74, .22, 1.045, 2], [24, 44, 74, .24, 1.04, 4], [28, 54, 88, .23, 1.05, 8], [-28, -52, 86, .23, 1.05, 6], [18, 36, 77, .22, 1.075, -8], [-20, -33, 80, .23, 1.08, -9], [-6, -10, 74, .22, 1.1, 8], [10, 14, 82, .22, 1.115, 10], [-10, -44, 71, .09, 1.12, -6], [6, 2, 68, .09, 1.13, -8]]);
    h.crown.push(h.swing(h.head, -.02, 1.02, .04, g => { lock([V(0, 0, 0), V(-.04, .16, .02), V(-.16, .27, .03), V(-.3, .22, .05)], .07, .045, hair, { center: V(-.15, 0, 0) }, g); lock([V(.03, 0, 0), V(.07, .15, .02), V(.17, .22, .03), V(.27, .17, .05)], .06, .04, hair, { center: V(.15, 0, 0) }, g); }));
    mirror(s => { const e = h.ear(s, .66, .74, -.04, .5); h.add(e, ball(.33, .31, .16), h.capMat, [0, .14, 0]); h.add(e, ball(.21, .19, .07), h.innerMat, [0, .13, .125], undefined, false); });
    h.add(h.head, flower(.18), h.cream, [.68, .52, .86], [-.28, .62, .3]); h.add(h.head, ball(.065, .065, .05), h.gold, [.72, .54, .95], [-.28, .62, 0]); h.add(h.head, heart(.075), h.bow, [.87, .28, .77], [-.1, .8, -.2]);
    h.add(h.tail, ball(.21, .2, .18), h.capMat, [.52, .02, .08]);
    h.brooch(flower(.105)); h.speckle(heart, .05, 13, h.bow);
  },
  buddy(h, g) { // a round little bee
    h.add(g, ball(.15, .12, .12), h.gold); h.add(g, merge([-.05, .045].map(x => at(torus(.108, .022), x, 0, 0, 0, 0, Math.PI / 2))), h.dark, undefined, undefined, false);
    h.add(g, merge([-.4, .35].map(r => at(ball(.07, .12, .02), r * .12, .16, -.02, 0, 0, -r))), h.fluff); h.dots(g, .1, .035, -.09);
  },
};

export const CHARACTERS = { memo, luna, koko };
