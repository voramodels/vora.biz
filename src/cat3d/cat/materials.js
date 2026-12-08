// The cat's materials (docs/hubcat/VORA-CAT-ARCADE-PLAN.md §4.1): black vinyl drawn by rim light, emissive eyes with
// pupils, catch-lights and lids, the v*ra LED panel, and the point aura. All colours are linear; post.js tone-maps and
// encodes. Every material reads one shared set of uniforms (the lights, time), so a hover can recolour them all.

import { AdditiveBlending, NoBlending, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';

export function linear(hex, k = 1) {
  const n = parseInt(hex.replace('#', ''), 16);
  const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return new Vector3(f((n >> 16) & 255) * k, f((n >> 8) & 255) * k, f(n & 255) * k);
}

const deg = (d) => (d * Math.PI) / 180;

export const COLOURS = {
  vinyl: '#050507', keyL: '#0677D0', keyR: '#E204CC', fill: '#f6c21c', text: '#f5f2ea',
  marks: ['#0677D0', '#EBB306', '#E204CC', '#CE3C11'],
};

// The shared uniforms. Light directions point from the cat toward the light, in view space: the rig travels with the
// camera, so the keys stay behind the cat from any side.
export function createLights() {
  return {
    uTime: { value: 0 },
    uBase: { value: linear(COLOURS.vinyl) },
    uKeyL: { value: linear(COLOURS.keyL) }, uKeyLDir: { value: new Vector3(-1, 0.18, -0.42).normalize() },
    uKeyR: { value: linear(COLOURS.keyR) }, uKeyRDir: { value: new Vector3(1, 0.18, -0.42).normalize() },
    uFill: { value: linear(COLOURS.fill, 0.4) }, uFillDir: { value: new Vector3(0, 0.62, -0.78).normalize() },
    uRimGain: { value: 0.85 },
    uHi: { value: linear(COLOURS.text, 0.35) },
    uHiBox: { value: new Vector4(deg(60), deg(16), deg(-26), deg(26)) },
    uEnv: { value: linear('#9aa0b4', 0.012) },
    uScan: { value: 0.05 }, uScanSpeed: { value: 0.15 }, uScanPeriod: { value: 0.3 },
    uFloorFade: { value: new Vector2(0.0, 0.42) },   // world y over which the body fades in from the floor
    // the boot prints the cat from the base up: nothing above the plane, a bright line at it (x: plane y in world
    // units, y: line width, z: 1 while printing)
    uPrint: { value: new Vector3(0, 0.05, 0) },
    uPrintCol: { value: linear(COLOURS.text, 1.8) },
    uBreath: { value: 0 },                            // the chest's breath: its radius grows by this share
  };
}

// The boot's print, shared by every surface of the cat.
const PRINT_FS = /* glsl */ `
  uniform vec3 uPrint, uPrintCol;
  vec3 printed(vec3 c, float y) {
    if (uPrint.z < 0.5) return c;
    if (y > uPrint.x) discard;
    return c + uPrintCol * (1.0 - smoothstep(0.0, uPrint.y, uPrint.x - y));
  }
`;

// Breathing: the chest swells and settles; the base and the neck stay put.
const BREATH_VS = /* glsl */ `
  uniform float uBreath;
  vec3 breathe(vec3 p) {
    float chest = smoothstep(0.3, 0.75, p.y) * (1.0 - smoothstep(0.95, 1.12, p.y));
    return vec3(p.x * (1.0 + uBreath * chest), p.y, p.z * (1.0 + uBreath * chest));
  }
`;

// The tail swishes in an S: a wave travelling up it, swinging each ring about the vertical through the tail's base,
// more toward the tip; curl bends the tip further round (when petted).
const TAIL_VS = /* glsl */ `
  attribute float aS;          // 0 at the base, 1 at the tip
  uniform vec4 uTail;          // amplitude (rad), phase, curl (rad), unused
  uniform vec3 uTailBase;
  vec3 tailTurn(vec3 p, vec3 pivot) {
    float a = uTail.x * sin(uTail.y - aS * 2.6) * pow(aS, 1.2) + uTail.z * aS * aS;
    float c = cos(a), s = sin(a);
    vec3 q = p - pivot;
    return pivot + vec3(c * q.x + s * q.z, q.y, -s * q.x + c * q.z);
  }
`;

const EAR_VS = /* glsl */ `
  attribute vec2 _ear;
  uniform vec2 uEar;          // ear angles (radians), left and right
  uniform vec3 uEarPivotL, uEarPivotR;
  vec3 earTurn(vec3 p, vec3 pivot, float a) {
    // the ear tips back about a horizontal axis through its base
    float c = cos(a), s = sin(a);
    vec3 q = p - pivot;
    return pivot + vec3(q.x, c * q.y - s * q.z, s * q.y + c * q.z);
  }
`;

const VINYL_VS = /* glsl */ `
  #ifdef EARS
  ${EAR_VS}
  #endif
  #ifdef BREATH
  ${BREATH_VS}
  #endif
  #ifdef TAIL
  ${TAIL_VS}
  #endif
  varying vec3 vW;    // world position: scan bands and the floor fade
  varying vec3 vN;    // view-space normal and position: the light rig travels with the camera
  varying vec3 vV;
  void main() {
    vec3 p = position, n = normal;
    #ifdef EARS
    if (_ear.x > 0.0) { p = earTurn(p, uEarPivotL, uEar.x * _ear.x); n = earTurn(n, vec3(0.0), uEar.x * _ear.x); }
    if (_ear.y > 0.0) { p = earTurn(p, uEarPivotR, uEar.y * _ear.y); n = earTurn(n, vec3(0.0), uEar.y * _ear.y); }
    #endif
    #ifdef BREATH
    p = breathe(p);
    #endif
    #ifdef TAIL
    p = tailTurn(p, uTailBase); n = tailTurn(n, vec3(0.0));
    #endif
    vec4 w = modelMatrix * vec4(p, 1.0);
    vW = w.xyz;
    vec4 v = viewMatrix * w;
    vV = v.xyz;
    vN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * n);
    gl_Position = projectionMatrix * v;
  }
`;

// The vinyl's light, shared by the body and the closed lids (so a blink closes into the same lit surface).
const VINYL_LIGHT = /* glsl */ `
  uniform float uTime, uRimGain, uScan, uScanSpeed, uScanPeriod;
  uniform vec3 uBase, uKeyL, uKeyLDir, uKeyR, uKeyRDir, uFill, uFillDir, uHi, uEnv;
  uniform vec4 uHiBox;   // the soft box, in radians: elevation, half-height, azimuth, half-width
  uniform vec2 uFloorFade;
  uniform float uHiGain;  // per part: the body takes half the gloss, so it never cuts through the chest mark

  // N, V: view-space normal and direction to the eye; W: world position
  vec3 vinylLight(vec3 N, vec3 V, vec3 W) {
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float F = pow(1.0 - ndv, 3.0);
    // rim: the fresnel term, coloured by whichever key the surface turns toward (the keys stand behind the cat)
    vec3 rim = uKeyL * smoothstep(0.0, 0.85, dot(N, uKeyLDir)) + uKeyR * smoothstep(0.0, 0.85, dot(N, uKeyRDir));
    // the top fill stands above and behind the cat, so it edges the top of the silhouette in gold instead of washing
    // the crown (dim yellow on black reads as brown)
    float F5 = pow(1.0 - ndv, 5.0);
    vec3 c = uBase + uRimGain * (F * rim + F5 * 2.4 * uFill * smoothstep(0.2, 0.8, dot(N, uFillDir)));
    vec3 R = reflect(-V, N);
    // the vinyl highlight: a broad soft box above and to the left, mirrored in the surface (one soft sheen on the
    // head and one on the shoulders, off centre so it reads as a lit solid and not as a painted stripe)
    float elev = asin(clamp(R.y, -1.0, 1.0)), azim = atan(R.x, R.z);
    float box = length(vec2((azim - uHiBox.z) / uHiBox.w, (elev - uHiBox.x) / uHiBox.y));
    c += uHi * uHiGain * (1.0 - smoothstep(0.55, 1.0, box));
    // a dim studio around it, lighter above than below, so the black keeps its shape
    c += uEnv * smoothstep(-0.25, 0.85, R.y) * (0.35 + 0.65 * F);
    // scan bands drifting up the body (uScan is display brightness; squared to get back to linear light)
    float s = fract((W.y - uTime * uScanSpeed) / uScanPeriod);
    float scan = smoothstep(0.0, 0.05, s) * (1.0 - smoothstep(0.08, 0.2, s));
    c += uScan * uScan * scan * mix(uKeyL, uKeyR, smoothstep(-0.7, 0.7, N.x)) / 0.63 * (0.4 + 0.6 * F);
    return c * smoothstep(uFloorFade.x, uFloorFade.y, W.y);
  }
`;

const VINYL_FS = /* glsl */ `
  ${VINYL_LIGHT}
  ${PRINT_FS}
  varying vec3 vW;
  varying vec3 vN;
  varying vec3 vV;
  void main() { gl_FragColor = vec4(printed(vinylLight(normalize(vN), normalize(-vV), vW), vW.y), 1.0); }
`;

// part: 'body' (breathes), 'head' (ears turn), 'tail' (swishes; tail = the bake's tail record)
export function vinylMaterial(lights, { part = 'body', ears = null, tail = null } = {}) {
  const uniforms = { ...lights, uHiGain: { value: part === 'head' ? 1 : 0.5 } };
  const defines = {};
  if (part === 'head' && ears) {
    defines.EARS = '';
    uniforms.uEar = { value: new Vector2() };
    uniforms.uEarPivotL = { value: new Vector3(...ears.l.pivot) };
    uniforms.uEarPivotR = { value: new Vector3(...ears.r.pivot) };
  }
  if (part === 'body') defines.BREATH = '';
  if (part === 'tail' && tail) {
    defines.TAIL = '';
    uniforms.uTail = { value: new Vector4() };
    uniforms.uTailBase = { value: new Vector3(...tail.points[0]) };
  }
  return new ShaderMaterial({ name: `vinyl-${part}`, uniforms, defines, vertexShader: VINYL_VS, fragmentShader: VINYL_FS });
}

// Eyes: emissive warm white with a cream falloff at the rim; the pupil is an upright ellipse that the gaze moves; the
// catch-light stays put (fixed to the light) so it slides across the pupil. Lids close along the eye's own top and
// bottom curves (blink, sleepy); happy and asleep are an arc band instead (a soft ^ or a thin sag), mixed in by
// uLids.z. Wherever a lid covers the eye it is lit as vinyl, so a closed eye is just more of the head.
const EYE_VS = /* glsl */ `
  varying vec2 vP;       // head-local front-view position
  varying vec2 vLid;     // x: 0 at the eye's lower edge, 1 at its upper edge, at this x; y: distance to the edge / 0.15
  varying vec3 vW;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vP = position.xy;
    vLid = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vec4 v = viewMatrix * w;
    vV = v.xyz;
    vN = normalize(mat3(viewMatrix) * mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * v;
  }
`;

const EYE_FS = /* glsl */ `
  ${VINYL_LIGHT}
  ${PRINT_FS}
  uniform vec3 uWhite, uCream;
  uniform vec2 uPupilC, uPupilR, uGlintC, uEyeC, uEyeHalf;
  uniform float uGlintR, uGlintGain, uPupilDeep;
  uniform vec4 uLids;   // upper, lower (how far each lid has closed, 0..1), arc mix (0 lids, 1 arc band), unused
  uniform vec3 uArc;    // arc band: centre line at the corners, its rise in the middle, half-thickness (eye half-heights)
  uniform float uId;
  varying vec2 vP;
  varying vec2 vLid;
  varying vec3 vW;
  varying vec3 vN;
  varying vec3 vV;

  float inside(float d) { float w = fwidth(d) * 0.75; return 1.0 - smoothstep(1.0 - w, 1.0 + w, d); }

  void main() {
    float pupil = inside(length((vP - uPupilC) / uPupilR));
    float glint = inside(length(vP - uGlintC) / uGlintR);
    if (uId > 0.5) {
      // overlay check: eye white (and the catch-light, white in the art) one class, the pupil another
      float p = pupil * (1.0 - step(0.5, glint));
      gl_FragColor = vec4(p > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), 1.0);
      return;
    }
    // lids along the eye's own curves; fully closed covers it all (no hairline at the far edge)
    float v = vLid.x, fw = fwidth(v) * 0.75 + 1e-4;
    float up = 1.0 - uLids.x, lo = uLids.y;
    float lids = max(uLids.x > 0.0 ? max(smoothstep(up - fw, up + fw, v), step(0.999, uLids.x)) : 0.0,
                     uLids.y > 0.0 ? max(1.0 - smoothstep(lo - fw, lo + fw, v), step(0.999, uLids.y)) : 0.0);
    // the arc band, in the eye's own frame
    vec2 e = (vP - uEyeC) / uEyeHalf;
    float across = clamp(1.0 - e.x * e.x, 0.0, 1.0);
    float off = abs(e.y - (uArc.x + uArc.y * across)) - uArc.z * sqrt(across);
    float arc = smoothstep(-fwidth(off), fwidth(off), off);
    float cover = mix(lids, arc, uLids.z);
    pupil *= 1.0 - uLids.z;    // a closed-eye arc shows only the white
    vec3 white = mix(uCream, uWhite, smoothstep(0.0, 0.035, vLid.y * 0.15));
    // the pupil gives off a little negative light, which cancels the bloom the eye white throws over it: black, as
    // in the art, instead of grey (the finish clamps at zero)
    vec3 c = mix(white, vec3(-uPupilDeep), pupil);
    c = mix(c, uWhite * uGlintGain, glint * pupil);
    c = mix(c, vinylLight(normalize(vN), normalize(-vV), vW), cover);
    gl_FragColor = vec4(printed(c, vW.y), 1.0);
  }
`;

export function eyeMaterial(lights, eye) {
  return new ShaderMaterial({
    name: 'eye',
    uniforms: {
      ...lights,
      uHiGain: { value: 1 },
      uWhite: { value: linear(COLOURS.text, 1.4) },
      uCream: { value: linear('#d9c9a8', 1.05) },
      uPupilC: { value: new Vector2(...eye.pupil.c) }, uPupilR: { value: new Vector2(...eye.pupil.r) },
      uGlintC: { value: new Vector2(...eye.glint.c) }, uGlintR: { value: eye.glint.r }, uGlintGain: { value: 1.25 }, uPupilDeep: { value: 0.2 },
      uEyeC: { value: new Vector2(...eye.centre) }, uEyeHalf: { value: new Vector2(...eye.half) },
      uLids: { value: new Vector4() }, uArc: { value: new Vector3() },
      uId: { value: 0 },
    },
    vertexShader: EYE_VS,
    fragmentShader: EYE_FS,
  });
}

// The v*ra mark as an LED panel: one round dot per lit cell of the baked 64 x 68 grid. Added on top of the vinyl, so
// the body shows between the dots. When a cell is under ~2 px on screen the dots melt into the letter's even glow
// instead of shimmering.
const LED_VS = /* glsl */ `
  ${BREATH_VS}
  varying vec2 vUv;
  varying float vY;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(breathe(position), 1.0);
    vY = w.y;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;

const LED_FS = /* glsl */ `
  uniform vec3 uPrint, uPrintCol;
  varying float vY;
  uniform sampler2D uGrid;
  uniform vec2 uCells;
  uniform vec4 uLetters;      // brightness of v, *, r, a (for the boot's letter-by-letter light-up)
  uniform vec3 uCol0, uCol1, uCol2, uCol3;
  uniform float uGain, uDot, uId;
  varying vec2 vUv;
  void main() {
    vec2 g = vUv * uCells;
    vec2 cell = floor(g);
    if (cell.x < 0.0 || cell.y < 0.0 || cell.x >= uCells.x || cell.y >= uCells.y) discard;
    float a = texture2D(uGrid, (cell + 0.5) / uCells).a;
    if (a < 0.1 || (uPrint.z > 0.5 && vY > uPrint.x)) discard;
    int k = int(floor(a * 4.0 + 0.5)) - 1;   // alpha 64, 128, 192, 255 -> v, *, r, a
    vec3 col = k == 0 ? uCol0 : k == 1 ? uCol1 : k == 2 ? uCol2 : uCol3;
    float on = k == 0 ? uLetters.x : k == 1 ? uLetters.y : k == 2 ? uLetters.z : uLetters.w;
    if (uId > 0.5) {
      vec3 idc = k == 0 ? vec3(1.0, 1.0, 0.0) : k == 1 ? vec3(1.0, 0.0, 1.0) : k == 2 ? vec3(0.0, 1.0, 1.0) : vec3(1.0, 0.5, 0.0);
      gl_FragColor = vec4(idc, 1.0);
      return;
    }
    float px = max(fwidth(g.x), fwidth(g.y));              // cells per screen pixel
    float r = length(fract(g) - 0.5);
    float aa = px * 0.75;
    float dotMask = 1.0 - smoothstep(uDot - aa, uDot + aa, r);
    float even = 3.14159265 * uDot * uDot;                  // a dot's share of its cell
    float m = mix(dotMask, even, smoothstep(0.35, 0.6, px));
    gl_FragColor = vec4(col * uGain * on * m, 1.0);
  }
`;

export function ledMaterial(lights, texture, cells) {
  const c = COLOURS.marks.map((h) => linear(h));
  return new ShaderMaterial({
    name: 'led',
    uniforms: {
      uGrid: { value: texture }, uCells: { value: new Vector2(...cells) },
      uPrint: lights.uPrint, uPrintCol: lights.uPrintCol, uBreath: lights.uBreath,
      uLetters: { value: new Vector4(1, 1, 1, 1) },
      uCol0: { value: c[0] }, uCol1: { value: c[1] }, uCol2: { value: c[2] }, uCol3: { value: c[3] },
      uGain: { value: 1.2 }, uDot: { value: 0.36 }, uId: { value: 0 },
    },
    vertexShader: LED_VS,
    fragmentShader: LED_FS,
    transparent: true, blending: AdditiveBlending, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
}

// The point aura: points on the surface, pushed out a little along the normal with noise. Their brightness follows the
// fresnel term and their colour the rim, so they gather at the edges, where the rim light is.
const AURA_VS = /* glsl */ `
  attribute vec3 aSeed;            // three random numbers per point
  uniform float uTime, uSize, uPush, uDpr;
  uniform vec3 uKeyL, uKeyLDir, uKeyR, uKeyRDir, uFill, uFillDir, uPrint, uPrintCol;
  uniform vec2 uFloorFade;
  varying vec3 vC;
  void main() {
    vec3 n = normalize(normal);
    float wob = 0.5 + 0.5 * sin(uTime * (0.6 + aSeed.y * 1.4) + aSeed.x * 40.0);
    vec3 p = position + n * (0.002 + uPush * wob * aSeed.z);
    vec4 w = modelMatrix * vec4(p, 1.0);
    vec4 mv = viewMatrix * w;
    vec3 N = normalize(mat3(viewMatrix) * mat3(modelMatrix) * n);
    vec3 V = normalize(-mv.xyz);
    float F = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
    vec3 rim = uKeyL * smoothstep(0.0, 0.85, dot(N, uKeyLDir)) + uKeyR * smoothstep(0.0, 0.85, dot(N, uKeyRDir))
             + uFill * smoothstep(0.1, 0.9, dot(N, uFillDir));
    vC = rim * F * (0.55 + 0.45 * wob) * smoothstep(uFloorFade.x, uFloorFade.y, w.y);
    float size = uSize * uDpr * (0.6 + 0.8 * aSeed.y);
    if (uPrint.z > 0.5) {
      // while printing: nothing above the plane; the points at it are the pixel sparks
      float at = 1.0 - smoothstep(0.0, 0.04, abs(w.y - uPrint.x));
      vC = w.y > uPrint.x + 0.04 ? vec3(0.0) : vC + uPrintCol * at * step(0.5, aSeed.z);
      size *= 1.0 + at;
    }
    gl_Position = projectionMatrix * mv;
    gl_PointSize = size;
  }
`;

const AURA_FS = /* glsl */ `
  uniform float uGain;
  varying vec3 vC;
  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = 1.0 - smoothstep(0.15, 0.5, r);
    gl_FragColor = vec4(vC * uGain * a, 1.0);
  }
`;

export function auraMaterial(lights) {
  return new ShaderMaterial({
    name: 'aura',
    uniforms: { ...lights, uSize: { value: 1.4 }, uPush: { value: 0.009 }, uDpr: { value: 1 }, uGain: { value: 0.75 } },
    vertexShader: AURA_VS,
    fragmentShader: AURA_FS,
    transparent: true, blending: AdditiveBlending, depthWrite: false,
  });
}

// Overlay check: the body in one flat colour (eyes and LEDs switch their own uId).
export function idMaterial() {
  return new ShaderMaterial({
    name: 'id',
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); }',
    blending: NoBlending,
  });
}
