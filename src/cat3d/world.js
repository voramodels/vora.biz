// The arcade around the cat (docs/hubcat/VORA-CAT-ARCADE-PLAN.md §4.2): the floor grid and the spawn pad, one light
// pillar per channel on an arc behind the cat, three asterisk coins orbiting the pad, a few drifting motes, and the
// boot's cone of light. The world stays quiet; colour comes only from the channels and the brand. Units are HW, the
// cat stands at the origin, +z faces the viewer.

import {
  AdditiveBlending, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, InstancedBufferAttribute,
  InstancedMesh, Matrix4, Mesh, PlaneGeometry, Points, ShaderMaterial, Vector3, Vector4,
} from 'three';
import { linear } from './cat/materials.js';

export const PILLARS = { radius: 4.5, arc: (70 * Math.PI) / 180, width: 0.05, heights: [1.4, 2.2], rest: 0.18, max: 32 };
export const COINS = { count: 3, orbit: 1.0, height: 0.42, bob: 0.02, spin: Math.PI / 2, lap: 26 };
const COIN_COLOURS = ['#EBB306', '#E204CC', '#0677D0', '#CE3C11'];

// ── floor and pad: one quad, all of it drawn in its shader ──────────────────────────────────────────────────────────
const FLOOR_VS = /* glsl */ `
  varying vec2 vP;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vP = w.xz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const FLOOR_FS = /* glsl */ `
  uniform float uOn, uDraw, uCore, uGlow, uBurst, uSpinIn, uSpinOut;
  uniform vec3 uGridNear, uGridFar, uInner, uOuter, uCoreCol, uSpot;
  uniform vec4 uRip;             // a landing's ripple (the toy, §16): where (x, z), its age in s, how strong
  varying vec2 vP;
  const float TAU = 6.2831853;

  float ring(float r, float r0, float w) { float fw = fwidth(r) * 0.8; return 1.0 - smoothstep(w - fw, w + fw, abs(r - r0)); }
  float dashes(float a, float n, float duty) {
    float f = fract(a / TAU * n), fw = fwidth(a / TAU * n) + 1e-4;
    return smoothstep(0.0, fw, f) * (1.0 - smoothstep(duty - fw, duty, f));
  }

  void main() {
    float r = length(vP);
    // the grid: 0.25 HW cells, brighter near the pad, gone by 6 HW; lines thinner than a pixel fade instead of crawling
    vec2 g = vP / 0.25, fw = fwidth(g);
    vec2 d = abs(fract(g - 0.5) - 0.5) / max(fw, vec2(1e-4));
    float line = (1.0 - min(min(d.x, d.y), 1.0)) * (1.0 - smoothstep(0.3, 0.8, max(fw.x, fw.y)));
    vec3 c = mix(uGridNear, uGridFar, smoothstep(0.75, 2.4, r)) * line * (1.0 - smoothstep(2.5, 6.0, r)) * uOn;
    // the pad's soft core glow, spilling out round the base
    c += uCoreCol * uCore * exp(-r * r / 0.26);
    // in a game, or away from its pad, a softer glow under the cat wherever it is on the floor (xy: where, z: how bright)
    vec2 s = vP - uSpot.xy;
    c += uCoreCol * uSpot.z * exp(-dot(s, s) / 0.2);
    // a hard landing: one ring running out from where it came down, gone in 0.7 s
    if (uRip.w > 0.0) {
      float fade = 1.0 - smoothstep(0.0, 0.7, uRip.z);
      c += uInner * ring(length(vP - uRip.xy), 0.35 + uRip.z * 2.4, 0.008 + uRip.z * 0.01) * fade * uRip.w * 2.2;
    }
    // three rings drawn clockwise from the front, turning slowly; dashes brighten with the breath
    float a = atan(vP.y, vP.x);
    float swept = fract((1.5707963 - a) / TAU);
    float drawn = 1.0 - smoothstep(uDraw - 0.01, uDraw, swept);
    float inner = ring(r, 0.585, 0.007) * dashes(a + uSpinIn, 28.0, 0.62);
    float outer = ring(r, 0.625, 0.004) * dashes(a + uSpinOut, 40.0, 0.5) + ring(r, 0.66, 0.004) * dashes(a - uSpinOut * 0.7, 18.0, 0.78);
    c += (uInner * inner + uOuter * outer) * drawn * uGlow;
    // level up: the rings burst outward and fade
    float b = uBurst;
    if (b > 0.0 && b < 1.0) {
      float rr = 0.6 + b * 1.6;
      c += (uInner * ring(r, rr, 0.01 + b * 0.02) + uOuter * 2.0 * ring(r, rr + 0.08, 0.006)) * (1.0 - b) * 1.8;
    }
    gl_FragColor = vec4(c, 1.0);
  }
`;

// ── pillars: camera-facing bars on the arc, instanced ──────────────────────────────────────────────────────────────
const PILLAR_VS = /* glsl */ `
  attribute vec4 aPillar;        // angle on the arc, height, index, unused
  attribute vec3 aColor;
  uniform float uRadius, uWidth, uOn;
  uniform float uLevel[${PILLARS.max}];
  varying vec2 vQ;
  varying vec3 vC;
  void main() {
    vec3 base = vec3(sin(aPillar.x) * uRadius, 0.0, -cos(aPillar.x) * uRadius);
    vec3 toCam = normalize(vec3(cameraPosition.x - base.x, 0.0, cameraPosition.z - base.z));
    vec3 right = vec3(toCam.z, 0.0, -toCam.x);
    vec3 p = base + right * position.x * uWidth * 4.0 + vec3(0.0, (position.y + 0.5) * aPillar.y, 0.0);
    vQ = vec2(position.x * 4.0, position.y + 0.5);
    vC = aColor * uLevel[int(aPillar.z)] * uOn;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const PILLAR_FS = /* glsl */ `
  varying vec2 vQ;
  varying vec3 vC;
  void main() {
    float across = exp(-vQ.x * vQ.x * 9.0) + 0.22 * exp(-vQ.x * vQ.x * 1.2);
    float along = smoothstep(0.0, 0.04, vQ.y) * (1.0 - smoothstep(0.72, 1.0, vQ.y));
    gl_FragColor = vec4(vC * across * along, 1.0);
  }
`;

// ── coins ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const COIN_VS = /* glsl */ `
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec4 v = modelViewMatrix * vec4(position, 1.0);
    vV = v.xyz;
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * v;
  }
`;

const COIN_FS = /* glsl */ `
  uniform vec3 uFace;
  uniform float uOn, uFlash;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vec3 N = normalize(vN), V = normalize(-vV);
    float F = pow(1.0 - abs(dot(N, V)), 3.0);
    // a brand-colour face and a bright edge
    vec3 c = uFace * (0.55 + 0.45 * abs(N.z)) + mix(uFace, vec3(1.0), 0.35) * F * 1.6;
    gl_FragColor = vec4((c + vec3(uFlash)) * uOn, 1.0);
  }
`;

// ── motes ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const SPECK_VS = /* glsl */ `
  attribute vec3 aSeed;
  uniform float uTime, uDpr, uOn;
  varying float vA;
  void main() {
    vec3 p = position + vec3(sin(uTime * 0.07 + aSeed.x * 40.0), sin(uTime * 0.05 + aSeed.y * 30.0) * 0.6, cos(uTime * 0.06 + aSeed.z * 20.0)) * 0.25;
    vA = (0.5 + 0.5 * sin(uTime * (0.3 + aSeed.y) + aSeed.z * 10.0)) * uOn;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
    gl_PointSize = uDpr;
  }
`;

const SPECK_FS = /* glsl */ `
  uniform vec3 uCol;
  varying float vA;
  void main() { gl_FragColor = vec4(uCol * vA, 1.0); }
`;

// ── the boot's cone of light ───────────────────────────────────────────────────────────────────────────────────────
const CONE_VS = /* glsl */ `
  varying float vY;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vY = position.y + 0.5;
    vec4 v = modelViewMatrix * vec4(position, 1.0);
    vV = v.xyz;
    vN = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * v;
  }
`;

const CONE_FS = /* glsl */ `
  uniform vec3 uCol;
  uniform float uLevel;
  varying float vY;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    // brightest at the pad and toward its own silhouette, gone at the top
    float edge = 1.0 - abs(dot(normalize(vN), normalize(-vV)));
    float fall = 1.0 - smoothstep(0.0, 0.9, vY);
    // mostly at its own silhouette, so the cat printing inside stays dark
    float a = fall * fall * (0.08 + 0.92 * edge * edge * edge);
    gl_FragColor = vec4(uCol * a * uLevel, 1.0);
  }
`;

const additive = { transparent: true, blending: AdditiveBlending, depthWrite: false };

export function createWorld({ channels = [], coinGeometry, rnd, dpr = 1, specks = 40 }) {
  const group = new Group();
  group.name = 'world';

  const floor = new Mesh(new PlaneGeometry(16, 16).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: {
      uOn: { value: 1 }, uDraw: { value: 1 }, uCore: { value: 0.03 }, uGlow: { value: 1 }, uBurst: { value: 0 },
      uSpinIn: { value: 0 }, uSpinOut: { value: 0 }, uSpot: { value: new Vector3() }, uRip: { value: new Vector4() },
      uGridNear: { value: linear('#383838') }, uGridFar: { value: linear('#1c1c1c') },
      uInner: { value: linear('#f6c21c', 0.6) }, uOuter: { value: linear('#383838', 1.6) }, uCoreCol: { value: linear('#f5f2ea') },
    },
    vertexShader: FLOOR_VS, fragmentShader: FLOOR_FS, ...additive,
  }));
  floor.renderOrder = 1;
  group.add(floor);

  // pillars, in the grid's order, left to right across the arc
  const pillarMat = new ShaderMaterial({
    uniforms: { uRadius: { value: PILLARS.radius }, uWidth: { value: PILLARS.width }, uOn: { value: 1 }, uLevel: { value: new Float32Array(PILLARS.max).fill(PILLARS.rest) } },
    vertexShader: PILLAR_VS, fragmentShader: PILLAR_FS, ...additive,
  });
  let pillars = null;
  function setChannels(list) {
    if (pillars) { group.remove(pillars); pillars.geometry.dispose(); }
    const n = Math.min(list.length, PILLARS.max);
    const g = new PlaneGeometry(1, 1);
    const at = new Float32Array(n * 4), col = new Float32Array(n * 3);
    list.slice(0, n).forEach((ch, i) => {
      const a = n === 1 ? 0 : -PILLARS.arc + (2 * PILLARS.arc * i) / (n - 1);
      at.set([a, PILLARS.heights[i % 2], i, 0], i * 4);
      col.set(linear(ch.color || '#383838').toArray(), i * 3);
    });
    g.setAttribute('aPillar', new InstancedBufferAttribute(at, 4));
    g.setAttribute('aColor', new InstancedBufferAttribute(col, 3));
    pillars = new InstancedMesh(g, pillarMat, n);
    const id = new Matrix4();
    for (let i = 0; i < n; i++) pillars.setMatrixAt(i, id);
    pillars.frustumCulled = false;
    pillars.renderOrder = 1;
    group.add(pillars);
    world.ids = list.slice(0, n).map((c) => c.id);
  }

  // coins
  const coins = [];
  for (let i = 0; i < COINS.count; i++) {
    const m = new Mesh(coinGeometry, coinMaterial(COIN_COLOURS[i % COIN_COLOURS.length]));
    m.material.uniforms.uOn.value = 0;
    m.frustumCulled = false;
    m.userData = { phase: (i / COINS.count) * Math.PI * 2, state: 'away', at: 0, colour: i };
    coins.push(m);
    group.add(m);
  }

  // motes
  const sp = [], seed = [];
  for (let i = 0; i < specks; i++) {
    sp.push((rnd() - 0.5) * 10, 0.15 + rnd() * 3.2, -5 + rnd() * 6.5);
    seed.push(rnd(), rnd(), rnd());
  }
  const speckGeo = new BufferGeometry();
  speckGeo.setAttribute('position', new Float32BufferAttribute(sp, 3));
  speckGeo.setAttribute('aSeed', new Float32BufferAttribute(seed, 3));
  const motes = new Points(speckGeo, new ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uDpr: { value: dpr }, uOn: { value: 1 }, uCol: { value: linear('#f5f2ea', 0.06) } },
    vertexShader: SPECK_VS, fragmentShader: SPECK_FS, ...additive,
  }));
  motes.frustumCulled = false;
  group.add(motes);

  // the cone: open, from the pad to head height
  const coneGeo = new CylinderGeometry(0.5, 0.68, 1, 48, 6, true);
  const cone = new Mesh(coneGeo, new ShaderMaterial({
    uniforms: { uCol: { value: linear('#f5f2ea', 0.16) }, uLevel: { value: 0 } },
    vertexShader: CONE_VS, fragmentShader: CONE_FS, ...additive,
  }));
  cone.position.y = 0;
  cone.renderOrder = 4;
  cone.frustumCulled = false;
  group.add(cone);

  const world = {
    group, floor, coins, motes, cone, ids: [],
    get pillars() { return pillars; },
    setChannels,
    // levels: one brightness per pillar, 0..1 (rest is 0.18)
    setPillarLevels(levels) { pillarMat.uniforms.uLevel.value.set(levels.slice(0, PILLARS.max)); },
    setDpr(v) { motes.material.uniforms.uDpr.value = v; },
    dispose() {
      for (const o of [floor, cone, motes, ...coins]) { o.material.dispose(); }
      floor.geometry.dispose(); coneGeo.dispose(); speckGeo.dispose(); pillarMat.dispose();
      if (pillars) pillars.geometry.dispose();
    },
  };
  setChannels(channels);
  return world;
}

// The coins' look, shared with the game's falling things: a brand-colour face and a bright edge. gain scales the face.
export function coinMaterial(hex, gain = 0.9) {
  return new ShaderMaterial({
    uniforms: { uFace: { value: linear(hex, gain) }, uOn: { value: 1 }, uFlash: { value: 0 } },
    vertexShader: COIN_VS, fragmentShader: COIN_FS,
  });
}

// where a coin sits on its orbit at time t (seconds)
export function coinPlace(coin, t, out = new Vector3()) {
  const a = coin.userData.phase + (t / COINS.lap) * Math.PI * 2;
  return out.set(Math.sin(a) * COINS.orbit, COINS.height + Math.sin(t * 1.7 + coin.userData.phase) * COINS.bob, Math.cos(a) * COINS.orbit);
}
