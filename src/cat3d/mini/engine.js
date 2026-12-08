// The small cat: the hub's cat (the same model, materials and behaviour: cat.glb, rig.js) standing on a page, on a
// see-through canvas, with Vora's four asterisks. Help Cat's composer and the Highlights header use it (MiniCat.jsx).
// (The SMM header's cat, channels/smm/src/mascot, is the same idea with a phone.)
//
// What it can be told:
//   setMood(m)   idle       it watches the pointer, and looks about
//                listening  someone is typing: it watches the box under it, pupils wide
//                thinking   the asterisks come out and go round over its head; it follows one (also 'searching')
//                talking    it has it: the asterisks go into the chest mark, a small jump
//                aside      it isn't sure: a tilt, a look up
//                happy      celebrate()
//   celebrate()  the asterisks go up into a crown and spin, it jumps, pleased; then back to what it was doing
// `ring`: true keeps the asterisks going round it at rest (Highlights); without it they come out only when they mean
// something.
//
// Loaded only by MiniCat.jsx, after the page is idle, on devices that can run it. It draws only while it is on screen
// and the tab is in front: 30 frames a second at rest, the screen's own rate while something is happening. Slow frames
// step it down, then hand the page back to its clip (pace.js, the hub's rule).

import { CustomBlending, Mesh, OneFactor, PerspectiveCamera, Scene, SrcAlphaFactor, Vector3, WebGLRenderer, ZeroFactor } from 'three';
import { loadCat } from '../cat/load.js';
import { clamp, mulberry32, Spring } from '../motion.js';
import { createPacer } from '../pace.js';
import { createPost } from '../post.js';
import { createRig } from '../rig.js';
import { REDUCED_FADE, RETURN_FADE } from '../timeline.js';
import { coinMaterial } from '../world.js';

const CAT_URL = '/hubcat/cat.glb';
const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const TIERS = { full: { maxDpr: 2, msaa: 4, aura: 2200, levels: 4 }, lite: { maxDpr: 1.25, msaa: 0, aura: 900, levels: 3 } };
const FOV = 30;
const LOOK_UP = 3 * DEG;
// the frame's height at the cat (HW; the cat is 2.07) and how far under its base the frame ends
const VIEW = { height: 2.72, under: 0.07 };
const HOLD = 0.2;             // a press this long is a pet; shorter is a boop
const REST_FPS = 30;
const CELEBRATE = 2.6;        // s
const COLOURS = [['#0677D0', 1.1], ['#EBB306', 0.9], ['#E204CC', 0.9], ['#CE3C11', 1.0]];
// Where the asterisks go. Low and tipped toward the viewer they pass under the chest mark; over the head they clear
// the ears. Never across the face.
const RINGS = {
  in: { r: 0.06, y: 0.66, tilt: 0, scale: 0, lap: 6 },          // in the chest mark
  orbit: { r: 1.06, y: 0.56, tilt: 15 * DEG, scale: 1.9, lap: 18 },
  think: { r: 0.72, y: 2.27, tilt: 20 * DEG, scale: 1.5, lap: 2.8 },
  crown: { r: 0.76, y: 2.27, tilt: 20 * DEG, scale: 1.7, lap: 1.7 },
};

// The hub's rig drives an arcade as well (floor, cone, motes). Here there is none: its writes land nowhere.
function noWorld() {
  const uniforms = () => new Proxy({}, { get: (t, k) => (t[k] || (t[k] = { value: 0 })) });
  return {
    floor: { material: { uniforms: uniforms() } }, motes: { material: { uniforms: uniforms() } }, pillars: null,
    cone: { scale: { set() {} }, position: { y: 0 }, material: { uniforms: uniforms() } },
  };
}

export async function createMiniCat(stage, opts) {
  const { canvas, gl, tier: startTier = 'full', seed = 17, ring: restRing = false, onEvent = () => {} } = opts;
  const reduced = opts.reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tierCfg = TIERS[startTier] || TIERS.full;
  const rnd = mulberry32(seed);
  const emit = (type, detail) => { try { onEvent({ type, detail }); } catch { /* the page's problem */ } };

  const renderer = new WebGLRenderer({ canvas, context: gl, antialias: false, alpha: true, premultipliedAlpha: true });
  renderer.autoClear = false;
  const cat = await loadCat(CAT_URL, { aura: tierCfg.aura, seed });
  cat.materials.aura.uniforms.uGain.value = 0.3;
  cat.materials.aura.uniforms.uSize.value = 1.0;
  // The canvas is see-through, and its alpha is the cat's own coverage (post.js). The glow materials add light, not
  // cover: they must leave alpha alone, or every aura point is an opaque dot on a light page.
  for (const m of [cat.materials.aura, cat.materials.led]) {
    m.blending = CustomBlending; m.blendSrc = SrcAlphaFactor; m.blendDst = OneFactor; m.blendSrcAlpha = ZeroFactor; m.blendDstAlpha = OneFactor;
    m.needsUpdate = true;
  }
  // no floor to fade into: the base keeps its light
  cat.lights.uFloorFade.value.set(-0.6, -0.2);
  const scene = new Scene();
  scene.add(cat.root);
  const camera = new PerspectiveCamera(FOV, 1, 0.1, 40);
  const post = createPost(renderer, { msaa: tierCfg.msaa, levels: tierCfg.levels, alpha: true, strength: 0.5 });
  const rig = createRig(cat, noWorld(), { rnd, reduced, emit: onRig });
  rig.hide();

  // ── the asterisks ────────────────────────────────────────────────────────────────────────────────────────────────
  const coins = COLOURS.map(([hex, gain]) => {
    const m = new Mesh(cat.coin, coinMaterial(hex, gain));
    m.visible = false;
    m.frustumCulled = false;
    scene.add(m);
    return m;
  });
  const R = Object.fromEntries(Object.entries(RINGS.in).map(([k, v]) => [k, new Spring(v, k === 'lap' ? 3 : 4.5, 1)]));
  let theta = 0;
  function setRing(name) { for (const k of Object.keys(R)) R[k].target = RINGS[name][k]; wakeLoop(); }
  function updateCoins(dt) {
    for (const k of Object.keys(R)) R[k].step(dt);
    theta += (dt * TAU * (reduced ? 0.35 : 1)) / Math.max(0.8, R.lap.x);
    const on = rig.phase === 'live' && R.scale.x > 0.04;
    coins.forEach((c, i) => {
      c.visible = on;
      if (!on) return;
      const a = theta + (i / coins.length) * TAU;
      const x = Math.cos(a) * R.r.x, z = Math.sin(a) * R.r.x;
      c.position.set(x, R.y.x - z * Math.sin(R.tilt.x), z * Math.cos(R.tilt.x));
      c.scale.setScalar(R.scale.x);
      // each keeps its face to the viewer: edge-on it stops reading as an asterisk
      c.rotation.set(0, Math.sin(clock * 0.9 + i * 1.7) * 0.45, clock * 0.6 + i * 1.3);
      c.material.uniforms.uFlash.value = Math.max(0, c.material.uniforms.uFlash.value - dt / 0.5);
    });
  }

  // ── sizing (the stage's own box: a page may scale it, which changes where it is drawn but not its pixels) ─────────
  let W = 1, H = 1, dpr = 1, dprScale = 1, rect = stage.getBoundingClientRect();
  function resize() {
    if (stage.clientWidth < 2 || stage.clientHeight < 2) return;      // hidden: keep the last size
    rect = stage.getBoundingClientRect();
    W = stage.clientWidth; H = stage.clientHeight;
    dpr = Math.min(window.devicePixelRatio || 1, tierCfg.maxDpr) * dprScale;
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
    post.setMsaa(dpr >= 1.5 ? 0 : tierCfg.msaa);
    post.setSize(W, H, dpr);
    cat.materials.aura.uniforms.uDpr.value = dpr;
  }
  const ro = new ResizeObserver(() => { resize(); wakeLoop(); });
  ro.observe(stage);
  resize();

  // ── camera: it turns a few degrees with the pointer, wherever on the page that is ────────────────────────────────
  const camYaw = new Spring(0, 2.2, 1), camPitch = new Spring(0, 2.2, 1);
  const T = new Vector3(0, VIEW.height / 2 - VIEW.under, 0);
  const DIST = VIEW.height / (2 * Math.tan((FOV * DEG) / 2));
  function placeCamera(dt) {
    camYaw.step(dt); camPitch.step(dt);
    const pitch = LOOK_UP + camPitch.x;
    camera.position.set(Math.sin(camYaw.x) * Math.cos(pitch) * DIST, T.y - Math.sin(pitch) * DIST, Math.cos(camYaw.x) * Math.cos(pitch) * DIST);
    camera.lookAt(T);
  }

  // ── input ────────────────────────────────────────────────────────────────────────────────────────────────────────
  const pointer = { x: 0, y: 0, seen: false, moved: false, over: false };
  let press = null;                // { id, t0, started }
  const headWorld = new Vector3(), headScreen = { x: 0, y: 0 }, v3 = new Vector3();
  // look space, as the rig wants it: 0 at the head, 1 a good reach away (the stage is small, so the page is the room)
  const REACH = 520;
  const toLook = (cx, cy) => ({ x: (cx - headScreen.x) / REACH, y: (headScreen.y - cy) / (REACH * 0.8) });
  function onMove(e) {
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.seen = true; pointer.moved = true;
    rect = stage.getBoundingClientRect();
    pointer.over = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
    wakeLoop();
  }
  function onDown(e) {
    if (e.button > 0 || rig.phase !== 'live' || press) return;
    // it answers a press at once
    rig.boop();
    if (restRing) celebrate();
    press = { id: e.pointerId, t0: clock, started: false };
    if (e.pointerType !== 'touch') { try { canvas.setPointerCapture(e.pointerId); } catch { /* fine */ } }
    busyUntil = clock + 2;
    wakeLoop();
  }
  function onUp(e) {
    if (!press || (e.pointerId != null && e.pointerId !== press.id)) return;
    const p = press;
    press = null;
    if (p.started) rig.petEnd();
  }
  function onCancel() { if (press?.started) rig.petEnd(); press = null; }
  window.addEventListener('pointermove', onMove, { passive: true });
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onCancel);

  function onRig(type) {
    if (type === 'live') { enter(mood); emit('live'); if (wantParty) celebrate(); }
    else if (type === 'heart' || type === 'love') busyUntil = clock + 1.5;
  }

  // ── moods ────────────────────────────────────────────────────────────────────────────────────────────────────────
  let mood = 'idle', party = null, wantParty = false, busyUntil = 0, landAt = 0;
  const thinking = () => mood === 'thinking' || mood === 'searching';
  function enter(m) {
    if (party) return;                     // it picks the mood up when the party is over
    rig.hunt(m === 'listening');
    setRing(m === 'thinking' || m === 'searching' ? 'think' : restRing ? 'orbit' : 'in');
    if (m === 'listening') rig.look({ x: 0, y: -0.7 });
    else if (m === 'aside') { rig.look({ x: -0.55, y: 0.55 }); if (!reduced) rig.dodge(1, 0.14); }
    else rig.look(null);                   // (thinking: followed frame by frame, in follow())
    busyUntil = clock + 2;
  }
  function setMood(next) {
    const m = next || 'idle';
    if (m === mood) return;
    const was = thinking();
    mood = m;
    wakeLoop();
    if (rig.phase !== 'live') return;
    if (m === 'happy') { celebrate(); return; }
    enter(m);
    // it has it: the asterisks reach the chest, the mark flashes, and it jumps
    if (m === 'talking') landAt = clock + (was ? 0.42 : 0.05);
  }
  function celebrate() {
    wantParty = false;
    if (rig.phase !== 'live') { wantParty = true; return; }
    if (party && party.t < 0.6) return;
    party = { t: 0, beat: 0 };
    rig.look({ x: 0, y: 0.05 });
    rig.hunt(false);
    setRing('crown');
    coins.forEach((c) => { c.material.uniforms.uFlash.value = 0.45; });
    busyUntil = clock + CELEBRATE + 1;
    wakeLoop();
  }
  function stepMood(dt) {
    if (landAt && clock >= landAt) { landAt = 0; rig.react('star'); rig.jump(0.7); }
    if (party) {
      party.t += dt;
      // three beats: the asterisks are up, it jumps, pleased each time
      if (party.beat < 3 && party.t >= 0.2 + party.beat * 0.62) { rig.react('star'); rig.jump(party.beat === 0 ? 1.1 : 0.7); party.beat += 1; }
      if (party.t >= CELEBRATE) { party = null; enter(mood === 'happy' ? 'idle' : mood); }
      return;
    }
    if (thinking() && rig.phase === 'live') {
      // it follows the blue one round
      rig.look({ x: Math.cos(theta) * 0.8, y: 0.75 });
      busyUntil = clock + 0.5;
    }
  }

  // ── the clock ────────────────────────────────────────────────────────────────────────────────────────────────────
  let clock = 0, fade = 1, fadeLen = 0, bootWanted = null;
  function advance(dt) {
    clock += dt;
    cat.root.updateMatrixWorld(true);
    headWorld.set(0, cat.meta.eyes.l.centre[1], 0.3).applyMatrix4(cat.head.matrixWorld);
    v3.copy(headWorld).project(camera);
    headScreen.x = rect.left + (v3.x * 0.5 + 0.5) * rect.width;
    headScreen.y = rect.top + (0.5 - v3.y * 0.5) * rect.height;
    if (press && !press.started && clock - press.t0 >= HOLD) { press.started = true; rig.petStart('pet'); }
    if (press?.started) busyUntil = clock + 1.5;
    stepMood(dt);
    rig.update(dt, {
      look: pointer.seen ? toLook(pointer.x, pointer.y) : null,
      moved: pointer.moved,
      overStage: true,       // it never naps: there is always someone at work on this page
      hand: press?.started ? { x: clamp((pointer.x - headScreen.x) / (rect.width * 0.4), -1, 1), y: clamp((headScreen.y - pointer.y) / (rect.height * 0.4), -1, 1) } : null,
    });
    if (pointer.moved) busyUntil = Math.max(busyUntil, clock + (pointer.over ? 1.5 : 0.6));
    pointer.moved = false;
    cat.lights.uTime.value = clock;
    if (!reduced && pointer.seen) {
      camYaw.target = clamp((pointer.x - (rect.left + rect.width / 2)) / 700, -1, 1) * 5 * DEG;
      camPitch.target = clamp(((rect.top + rect.height / 2) - pointer.y) / 700, -1, 1) * 2 * DEG;
    }
    placeCamera(dt);
    updateCoins(dt);
    if (fadeLen > 0) fade = Math.min(1, fade + dt / fadeLen);
  }
  function render() {
    post.render(scene, camera, { time: clock, finish: false, from: quality >= 2 ? 1 : 0, exposure: fade * fade });
  }
  function startBoot(kind) {
    if (rig.phase !== 'hidden') return;
    rig.boot(kind);
    if (kind === 'full') { fade = 1; fadeLen = 0; } else { fade = 0; fadeLen = kind === 'reduced' ? REDUCED_FADE : RETURN_FADE; }
    busyUntil = clock + 3;
  }

  // ── the loop ─────────────────────────────────────────────────────────────────────────────────────────────────────
  let raf = 0, last = 0, drawnAt = 0, visible = false, still = false, alive = true, drawn = 0, quality = 0;
  const busy = () => rig.phase !== 'live' || press || party || clock < busyUntil;
  function tick(now) {
    raf = 0;
    if (!alive) return;
    if (!visible || still || document.hidden) { last = 0; return; }
    raf = requestAnimationFrame(tick);
    if (!last) { last = now; pacer.rest(); return; }
    const cap = busy() && startTier === 'full' ? 0 : REST_FPS;
    if (cap && now - drawnAt < 1000 / cap - 2) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    advance(dt);
    render();
    drawn++;
    if (cap) pacer.rest(); else pacer.frame(now, now - drawnAt);
    drawnAt = now;
  }
  function wakeLoop() { if (alive && !raf && visible && !still && !document.hidden) raf = requestAnimationFrame(tick); }
  const pacer = createPacer((level) => {
    quality = level;
    if (quality === 1 && dpr > 1.25) { dprScale = 1.25 / Math.min(window.devicePixelRatio || 1, tierCfg.maxDpr); resize(); }
    else if (quality === 3) { cat.aura.forEach((p) => { p.visible = false; }); }
    else if (quality > 3) emit('tooslow');
  });
  let lto = null;
  try { lto = new window.PerformanceObserver(() => { pacer.longTask(); }); lto.observe({ type: 'longtask', buffered: false }); } catch { lto = null; }

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      visible = e.isIntersecting;
      if (visible && bootWanted) { const k = bootWanted; bootWanted = null; startBoot(k); }
    }
    if (visible) resize();
    wakeLoop();
  }, { threshold: [0, 0.4] });
  io.observe(stage);
  const onVis = () => { if (!document.hidden) wakeLoop(); else onCancel(); };
  document.addEventListener('visibilitychange', onVis);
  const onLost = (e) => { e.preventDefault(); alive = false; if (raf) cancelAnimationFrame(raf); raf = 0; emit('lost'); };
  canvas.addEventListener('webglcontextlost', onLost);
  wakeLoop();

  function destroy() {
    alive = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    ro.disconnect(); io.disconnect(); lto?.disconnect();
    window.removeEventListener('pointermove', onMove);
    canvas.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    document.removeEventListener('visibilitychange', onVis);
    canvas.removeEventListener('webglcontextlost', onLost);
    if (press?.started) rig.petEnd();
    coins.forEach((c) => { scene.remove(c); c.material.dispose(); });
    cat.dispose();
    post.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  return {
    boot(kind) { if (visible) startBoot(kind); else bootWanted = kind; wakeLoop(); },
    setStill(on) { still = on; wakeLoop(); },
    setMood, celebrate, advance, render, destroy,
    get phase() { return rig.phase; },
    get quality() { return quality; },
    debug: { rig, cat, coins, camera, R, get frames() { return drawn; }, get clock() { return clock; }, get mood() { return mood; } },
  };
}
