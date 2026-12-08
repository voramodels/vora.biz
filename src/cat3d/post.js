// Light and finish (docs/hubcat/VORA-CAT-ARCADE-PLAN.md §4.3): bloom from a soft threshold through a dual-filter
// pyramid, the hue-preserving tone curve, then the CRT finish (scanlines on a 2 px pitch, chromatic aberration at the
// edges, grain that doubles as dither) in the same final pass.

import {
  BufferGeometry, Float32BufferAttribute, GLSL3, HalfFloatType, LinearFilter, Mesh, NoBlending, OrthographicCamera,
  RawShaderMaterial, Scene, Vector2, Vector3, Vector4, WebGLRenderTarget,
} from 'three';

const VS = /* glsl */ `
  in vec3 position;
  out vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const PRE = /* glsl */ `
  precision highp float;
  uniform sampler2D uSrc;
  uniform vec2 uTexel;
  uniform float uThreshold, uKnee;
  in vec2 vUv;
  out vec4 o;
  vec3 keep(vec3 c) {
    float m = max(c.r, max(c.g, c.b));
    float s = clamp(m - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    s = s * s / (4.0 * uKnee + 1e-5);
    return c * max(s, m - uThreshold) / max(m, 1e-5);
  }
  void main() {
    vec2 h = uTexel;
    vec3 c = keep(texture(uSrc, vUv + vec2(-h.x, -h.y)).rgb) + keep(texture(uSrc, vUv + vec2(h.x, -h.y)).rgb)
           + keep(texture(uSrc, vUv + vec2(-h.x, h.y)).rgb) + keep(texture(uSrc, vUv + vec2(h.x, h.y)).rgb);
    o = vec4(c * 0.25, 1.0);
  }
`;

const DOWN = /* glsl */ `
  precision highp float;
  uniform sampler2D uSrc;
  uniform vec2 uTexel;
  in vec2 vUv;
  out vec4 o;
  void main() {
    vec2 h = uTexel * 0.5;
    vec3 c = texture(uSrc, vUv).rgb * 4.0 + texture(uSrc, vUv - h).rgb + texture(uSrc, vUv + h).rgb
           + texture(uSrc, vUv + vec2(h.x, -h.y)).rgb + texture(uSrc, vUv - vec2(h.x, -h.y)).rgb;
    o = vec4(c / 8.0, 1.0);
  }
`;

const UP = /* glsl */ `
  precision highp float;
  uniform sampler2D uSrc, uSame;
  uniform vec2 uTexel;
  uniform float uMix;
  in vec2 vUv;
  out vec4 o;
  void main() {
    vec2 h = uTexel * 0.5;
    vec3 c = texture(uSrc, vUv + vec2(-h.x * 2.0, 0.0)).rgb + texture(uSrc, vUv + vec2(-h.x, h.y)).rgb * 2.0
           + texture(uSrc, vUv + vec2(0.0, h.y * 2.0)).rgb + texture(uSrc, vUv + vec2(h.x, h.y)).rgb * 2.0
           + texture(uSrc, vUv + vec2(h.x * 2.0, 0.0)).rgb + texture(uSrc, vUv + vec2(h.x, -h.y)).rgb * 2.0
           + texture(uSrc, vUv + vec2(0.0, -h.y * 2.0)).rgb + texture(uSrc, vUv + vec2(-h.x, -h.y)).rgb * 2.0;
    o = vec4(texture(uSame, vUv).rgb + c / 12.0 * uMix, 1.0);
  }
`;

const FINAL = /* glsl */ `
  precision highp float;
  uniform sampler2D uScene, uBloom;
  uniform vec2 uRes;
  uniform float uBloomGain, uTime, uDpr, uScan, uCA, uGrain, uEdgeFade, uExposure, uAlpha;
  uniform vec4 uGlitchY;      // three slices: centre (0..1 up the frame) and, in .w, their half-height
  uniform vec3 uGlitchX;      // each slice's sideways shift, in CSS px (0 when no glitch is running)
  in vec2 vUv;
  out vec4 o;
  vec3 tonemap(vec3 c) {
    float m = max(max(c.r, c.g), c.b);
    float k = m <= 0.8 ? m : 0.8 + 0.2 * (1.0 - exp(-(m - 0.8) / 0.2));
    return c * (k / max(m, 1e-5));
  }
  vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
  float hash(vec2 p) { p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
  void main() {
    vec2 uv = vUv;
    // the rare glitch: three thin slices of the frame slide sideways for a moment
    float shift = abs(uv.y - uGlitchY.x) < uGlitchY.w ? uGlitchX.x : abs(uv.y - uGlitchY.y) < uGlitchY.w ? uGlitchX.y : abs(uv.y - uGlitchY.z) < uGlitchY.w ? uGlitchX.z : 0.0;
    uv.x += shift * uDpr / uRes.x;
    vec2 d = uv - 0.5;
    float edge = smoothstep(0.2, 0.7, length(d * vec2(uRes.x / uRes.y, 1.0)));
    vec2 off = normalize(d + 1e-6) * uCA * uDpr * edge / uRes;
    vec3 c = vec3(texture(uScene, uv + off).r, texture(uScene, uv).g, texture(uScene, uv - off).b);
    c += texture(uBloom, uv).rgb * uBloomGain;
    c = tonemap(max(c * uExposure, 0.0));
    // the stage has no frame: its outer 15% fades to the page's black
    vec2 e = min(vUv, 1.0 - vUv);
    c *= mix(1.0, smoothstep(0.0, 0.15, e.x) * smoothstep(0.0, 0.15, e.y), uEdgeFade);
    // scanlines on a 2 px pitch (CSS px)
    float line = 0.5 + 0.5 * cos(3.14159265 * gl_FragCoord.y / uDpr);
    c *= 1.0 - uScan * line;
    vec3 s = srgb(clamp(c, 0.0, 1.0));
    float l = max(max(s.r, s.g), s.b);
    s += (hash(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * uGrain * (0.3 + 0.7 * smoothstep(0.0, 0.12, l));
    // on a see-through canvas (opts.alpha: the SMM header's cat stands on the page, channels/smm/src/mascot): the
    // scene's own coverage, and where only glow falls, as much as the glow is bright; s is then premultiplied colour
    float a = max(texture(uScene, uv).a * uExposure, max(max(s.r, s.g), s.b));
    o = vec4(s, mix(1.0, clamp(a, 0.0, 1.0), uAlpha));
  }
`;

export function createPost(renderer, opts = {}) {
  const o = { threshold: 0.7, knee: 0.2, strength: 0.6, levels: 5, scan: 0.04, ca: 0.6, grain: 0.02, edgeFade: 0, msaa: 4, alpha: false, ...opts };
  const tri = new BufferGeometry();
  tri.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const quad = new Mesh(tri);
  quad.frustumCulled = false;
  const quadScene = new Scene();
  quadScene.add(quad);
  const cam = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mat = (fs, uniforms) => new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: VS, fragmentShader: fs, uniforms, blending: NoBlending, depthTest: false, depthWrite: false });

  const pre = mat(PRE, { uSrc: { value: null }, uTexel: { value: new Vector2() }, uThreshold: { value: o.threshold }, uKnee: { value: o.knee } });
  const down = mat(DOWN, { uSrc: { value: null }, uTexel: { value: new Vector2() } });
  const up = mat(UP, { uSrc: { value: null }, uSame: { value: null }, uTexel: { value: new Vector2() }, uMix: { value: 1 } });
  const fin = mat(FINAL, {
    uScene: { value: null }, uBloom: { value: null }, uRes: { value: new Vector2() },
    uBloomGain: { value: o.strength }, uTime: { value: 0 }, uDpr: { value: 1 },
    uScan: { value: o.scan }, uCA: { value: o.ca }, uGrain: { value: o.grain }, uEdgeFade: { value: o.edgeFade },
    uGlitchY: { value: new Vector4(0, 0, 0, 0) }, uGlitchX: { value: new Vector3() }, uExposure: { value: 1 }, uAlpha: { value: o.alpha ? 1 : 0 },
  });

  // the scene's target needs depth (with or without MSAA); the bloom chain's don't
  const rt = (w, h, { samples = 0, depth = false } = {}) => new WebGLRenderTarget(w, h, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: depth, samples });
  let scene = null, levels = [], ups = [], size = [0, 0], dpr = 1;

  function setSize(w, h, pixelRatio, force = false) {
    dpr = pixelRatio;
    const W = Math.max(1, Math.round(w * pixelRatio)), H = Math.max(1, Math.round(h * pixelRatio));
    if (!force && W === size[0] && H === size[1]) return;
    size = [W, H];
    scene?.dispose(); levels.forEach((t) => t.dispose()); ups.forEach((t) => t.dispose());
    scene = rt(W, H, { samples: o.msaa, depth: true });
    levels = []; ups = [];
    for (let i = 0; i < o.levels; i++) {
      const s = 2 ** (i + 1);
      levels.push(rt(Math.max(1, Math.round(W / s)), Math.max(1, Math.round(H / s))));
      if (i < o.levels - 1) ups.push(rt(Math.max(1, Math.round(W / s)), Math.max(1, Math.round(H / s))));
    }
  }

  const pass = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(quadScene, cam); };

  // glitch: null, or { y: [three slice centres, 0..1], h: half-height (0..1), x: [three shifts in CSS px] }
  // from: the bloom's first level (0 = half resolution, 1 = quarter, for a slow device); exposure: 0..1 fade
  function render(world, camera, { time = 0, bloom = true, finish = true, glitch = null, from = 0, exposure = 1 } = {}) {
    renderer.setRenderTarget(scene);
    renderer.setClearColor(0x000000, o.alpha ? 0 : 1);
    renderer.clear();
    renderer.render(world, camera);
    let bloomTex = null;
    if (bloom) {
      pre.uniforms.uSrc.value = scene.texture; pre.uniforms.uTexel.value.set(1 / size[0], 1 / size[1]);
      pass(pre, levels[from]);
      for (let i = from + 1; i < levels.length; i++) {
        down.uniforms.uSrc.value = levels[i - 1].texture;
        down.uniforms.uTexel.value.set(1 / levels[i - 1].width, 1 / levels[i - 1].height);
        pass(down, levels[i]);
      }
      let src = levels[levels.length - 1];
      for (let i = levels.length - 2; i >= from; i--) {
        up.uniforms.uSrc.value = src.texture; up.uniforms.uSame.value = levels[i].texture;
        up.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        pass(up, ups[i]);
        src = ups[i];
      }
      bloomTex = src.texture;
    }
    fin.uniforms.uScene.value = scene.texture;
    fin.uniforms.uBloom.value = bloomTex || scene.texture;
    fin.uniforms.uBloomGain.value = bloom ? o.strength / (o.levels - from) : 0;
    fin.uniforms.uExposure.value = exposure;
    fin.uniforms.uRes.value.set(size[0], size[1]);
    fin.uniforms.uTime.value = time;
    fin.uniforms.uDpr.value = dpr;
    fin.uniforms.uScan.value = finish ? o.scan : 0;
    fin.uniforms.uCA.value = finish ? o.ca : 0;
    fin.uniforms.uGrain.value = finish ? o.grain : 0;
    fin.uniforms.uEdgeFade.value = o.edgeFade;
    if (glitch) { fin.uniforms.uGlitchY.value.set(...glitch.y, glitch.h); fin.uniforms.uGlitchX.value.set(...glitch.x); }
    else fin.uniforms.uGlitchX.value.set(0, 0, 0);
    pass(fin, null);
  }

  function dispose() {
    scene?.dispose(); levels.forEach((t) => t.dispose()); ups.forEach((t) => t.dispose());
    for (const m of [pre, down, up, fin]) m.dispose();
    tri.dispose();
  }

  function setMsaa(n) { if (o.msaa === n) return; o.msaa = n; if (size[0]) setSize(size[0] / dpr, size[1] / dpr, dpr, true); }

  return { setSize, setMsaa, render, dispose, options: o };
}
