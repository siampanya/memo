import * as THREE from 'three';

// One soft anime shader for the whole figure: wrapped light, warm shadow, rim, hair ring, and glow from the star jar.
export const U = { uTime: { value: 0 }, uSway: { value: new THREE.Vector2() }, uJar: { value: new THREE.Vector3() }, uGlow: { value: 0 }, uTint: { value: new THREE.Color('#ffffff') } };
const move = `
  attribute vec3 aT; uniform float uTime, uWave; uniform vec2 uSway;
  vec4 place(vec3 p) {
    vec4 w = modelMatrix * vec4(p, 1.);
    float k = aT.x * aT.x * uWave;
    w.x += k * (uSway.x + sin(uTime * 1.7 + aT.z * 6.3) * .018); w.y += k * uSway.y; w.z += k * sin(uTime * 1.3 + aT.z * 9.) * .012;
    return w;
  }`;

export function soft(color, o = {}) {
  const c = new THREE.Color(color), uniforms = { ...U,
    uColor: { value: c }, uShade: { value: new THREE.Color(o.shade || '#d98a94') }, uRim: { value: o.rim ?? .35 },
    uGloss: { value: o.gloss ?? .12 }, uRing: { value: o.ring ?? 0 }, uWave: { value: o.wave ?? 0 }, uLight: { value: o.light ?? 0 }, uSoft: { value: o.soft ?? .3 }, uWarm: { value: o.warm ?? 1 } };
  const m = new THREE.ShaderMaterial({ uniforms, vertexColors: true, side: o.side ?? THREE.FrontSide,
    vertexShader: `${move}
      varying vec3 vN, vV, vW, vC, vT;
      void main() { vec4 w = place(position); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz; vC = color; vT = aT; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform vec3 uColor, uShade, uJar, uTint; uniform float uRim, uGloss, uRing, uGlow, uLight, uSoft, uWarm;
      varying vec3 vN, vV, vW, vC, vT;
      void main() {
        vec3 N = normalize(vN), V = normalize(vV), L = normalize(vec3(-.45, .75, .75)), H = normalize(L + V);
        vec3 base = uColor * vC;
        float ndl = dot(N, L);
        float lit = .35 * smoothstep(-.6, .9, ndl) + .65 * smoothstep(.08 - uSoft, .08 + uSoft, ndl);
        vec3 c = mix(base * uShade, base, lit);
        c += base * .12 * smoothstep(-.2, 1., N.y);
        float f = 1. - max(dot(N, V), 0.);
        c += (base * .5 + vec3(.5, .47, .5)) * uRim * smoothstep(.55, .95, f) * (.35 + .65 * smoothstep(-.4, .6, N.y + N.x * .4));
        c += uGloss * smoothstep(.0, 1., pow(max(dot(N, H), 0.), 38.));
        if (uRing > 0.) {
          float a = vT.y, b = .42 + .02 * sin(vT.z * 20.) + .035 * a * a, w = .06 * (1. - a * a) + .004;
          float r = 1. - smoothstep(w * .35, w, abs(vT.x - b));
          c += vec3(1., .95, .9) * uRing * r * smoothstep(.1, .8, dot(N, V)) * (.45 + .55 * lit);
        }
        vec3 J = uJar - vW; float d = length(J);
        c += base * vec3(1., .74, .32) * uGlow * uWarm * max(dot(N, J / d) * .65 + .35, 0.) / (1. + d * d * 2.6);
        c = mix(c, base * 1.12, uLight) * uTint;
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }` });
  // Outline tinted from the part's own color, so edges stay soft instead of black.
  m.userData.ink = new THREE.ShaderMaterial({ uniforms: { ...uniforms, uW: { value: o.line ?? .014 } }, vertexColors: true, side: THREE.BackSide,
    vertexShader: `${move} uniform float uW; varying vec3 vC;
      void main() { vC = color; vec4 w = place(position); w.xyz += normalize(mat3(modelMatrix) * normal) * uW; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform vec3 uColor; varying vec3 vC; void main() { gl_FragColor = vec4(uColor * vC * vec3(.30, .13, .17) + vec3(.012, .004, .01), 1.); 
      #include <colorspace_fragment>
    }` });
  return m;
}

// Clear jar glass: nearly invisible in front, bright at the rim, with window reflections.
export const glass = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U,
  vertexShader: 'varying vec3 n, v, p; void main() { vec4 q = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = -q.xyz; p = position; gl_Position = projectionMatrix * q; }',
  fragmentShader: `varying vec3 n, v, p; uniform float uGlow; void main() {
    vec3 N = normalize(n); float f = 1. - abs(dot(N, normalize(v)));
    float win = smoothstep(.02, .0, abs(N.x + .52) - .085) * smoothstep(.34, .24, abs(p.y + .02)) + smoothstep(.02, .0, abs(N.x - .62) - .03) * smoothstep(.22, .14, abs(p.y + .05)) * .7;
    float edge = smoothstep(.62, .8, f), ink = smoothstep(.86, .93, f);
    vec3 c = mix(vec3(.86, .97, 1.), vec3(.24, .42, .47), ink);
    c = mix(c, vec3(1., .9, .6), uGlow * .25 * (1. - ink));
    gl_FragColor = vec4(c, clamp(.07 + edge * .4 + ink * .55 + win * .75, 0., 1.));
    #include <colorspace_fragment>
  }` });
