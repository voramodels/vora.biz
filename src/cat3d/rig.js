// The cat's behaviour (docs/hubcat/VORA-CAT-ARCADE-PLAN.md §5): the boot, idle life, attention, touch, the nap, its
// part in Asterisk Catch (§5.6: the game moves it; the rig jumps, leans and reacts), and its moods as a toy (§16:
// toy.js flies it and throws yarn at it; the rig wobbles, winces, gets dizzy, dodges, dangles and lands).
// Every change goes through a spring from motion.js (fixed 1/240 s substeps), so states never snap and a frame-stepped
// capture repeats exactly. The engine feeds it input in "look space": x and y run -1..1 across the stage, beyond it
// outside; it emits events for the DOM effects (bubbles, hearts, z's).

import { Attention, Blinker, clamp, smoothstep, Spring } from './motion.js';
import { BOOT, CONE_REST, PRINT_TOP, REDUCED_FADE, RETURN_FADE } from './timeline.js';

const DEG = Math.PI / 180;
const HAPPY_ARC = [-0.5, 0.95, 0.17];    // the eye arcs (§4.1): happy ^ ^
const ASLEEP_ARC = [0.05, -0.32, 0.05];  // asleep: a soft sagging line
const NAP_AFTER = 45;                    // seconds with no pointer over the stage
const EASE_OUT = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const EAR_BACK = 0.32;                   // radians: ears laid back (held up, or fed up); +L / -R, the wince's way
const GRUMP_HITS = 3;                    // this many hits within GRUMP_WINDOW s and it has had enough, for GRUMP_FOR s
const GRUMP_WINDOW = 6;
const GRUMP_FOR = 7;

export function createRig(cat, world, { rnd, reduced = false, emit = () => {} }) {
  const { lights, materials: M, meta, head, body, headAura } = cat;
  const root = cat.cat;
  const headRest = head.position.clone();

  const yaw = new Spring(0, reduced ? 4 : 7.5, 0.92), pitch = new Spring(0, reduced ? 4 : 7.5, 0.92);
  const roll = new Spring(0, 6, 0.9);
  const bodyYaw = new Spring(0, 3, 1);
  const auraYaw = new Spring(0, 4, 0.85), auraPitch = new Spring(0, 4, 0.85);
  const px = new Spring(0, 26, 1), py = new Spring(0, 26, 1);
  const earL = new Spring(0, 15, 0.3), earR = new Spring(0, 15, 0.3);
  const hop = new Spring(0, 13, 0.36);
  const nap = new Spring(0, 2.4, 1);
  const happy = new Spring(0, 9, 1);
  const chin = new Spring(0, 6, 0.9);
  const tailAmp = new Spring(reduced ? 0 : 12 * DEG, 3, 1), tailCurl = new Spring(0, 3, 1), excite = new Spring(0, 2.5, 1);
  const blinker = new Blinker(rnd);
  const attention = new Attention(rnd);
  attention.hold = 6;   // the look holds 6 s after the pointer stops, then wanders (§5.2)

  // the toy's moods (§16)
  const wob = new Spring(0, 9, reduced ? 1 : 0.16);       // a weeble's rock on its round base: a tap, a hit, a landing
  const duck = new Spring(0, 14, 0.75);                   // a dodge: a quick lean out of a ball's way
  const long = new Spring(1, 10, reduced ? 1 : 0.5);      // held up by the scruff, a cat gets long
  const pupilK = new Spring(1, 12, 0.8);                  // pupil size: small when startled or held, big when yarn is about
  const wiggle = new Spring(0, 6, 1);                     // the pre-pounce wiggle while a ball is in someone's hand
  let squint = 0, dizzy = 0, startled = 0, grumpy = 0, smug = 0, held = false, hunting = false, wiggling = false, wigglePh = 0;
  let hits = [];

  const eyes = ['l', 'r'].map((s) => {
    const e = meta.eyes[s], u = M.eyes[s].uniforms;
    const half = u.uEyeHalf.value.clone(), pr = u.uPupilR.value.clone();
    // where the pupil's centre may go: inside the lemon less the pupil and a 0.02 HW margin (an ellipse is close enough)
    return { u, rest: u.uPupilC.value.clone(), centre: u.uEyeC.value.clone(), half, pr, room: [Math.max(0.01, half.x - pr.x - 0.02), Math.max(0.006, half.y - pr.y - 0.02)] };
  });

  let phase = 'hidden', bootKind = 'full', bootT = 0;
  let mode = 'idle', modeT = 0;
  let t = 0, tailPhase = 0, nextTwitch = 4 + rnd() * 6, nextZ = 0, nextHeart = 0, flash = 0, burst = -1, stretchT = -1;
  let slowBlinkT = -1, lastStage = 0, hover = null;
  let playing = false, lift = 0, lean = 0, cheer = 0, wince = 0;
  const keys = { L: tween(lights.uKeyL.value), R: tween(lights.uKeyR.value) };
  const keyBase = { L: lights.uKeyL.value.clone(), R: lights.uKeyR.value.clone() };

  // ── entrances ────────────────────────────────────────────────────────────────────────────────────────────────────
  function boot(kind) {
    bootKind = kind;
    bootT = 0;
    phase = 'boot';
  }

  function applyBoot(dt) {
    bootT += dt;
    const b = bootT;
    const on = (a, z) => smoothstep(a, z, b);
    const F = world.floor.material.uniforms;
    if (bootKind === 'full') {
      F.uOn.value = on(...BOOT.world);
      world.pillars && (world.pillars.material.uniforms.uOn.value = on(...BOOT.world));
      world.motes.material.uniforms.uOn.value = on(...BOOT.world);
      F.uDraw.value = EASE_OUT(b / BOOT.pad[1]);
      const swell = b < BOOT.pad[1] ? EASE_OUT(b / BOOT.pad[1]) : 1 - smoothstep(BOOT.pad[1], BOOT.life, b);
      F.uCore.value = 0.03 + 0.09 * swell;
      // the cone rises, then settles to its rest glow
      const rise = EASE_OUT((b - BOOT.cone[0]) / (BOOT.cone[1] - BOOT.cone[0]));
      setCone(rise, b < BOOT.coneOut[0] ? (b < BOOT.cone[0] ? 0 : 1) : 1 - (1 - CONE_REST) * smoothstep(...BOOT.coneOut, b));
      // the print
      const u = clamp((b - BOOT.print[0]) / (BOOT.print[1] - BOOT.print[0]), 0, 1);
      // ease-out (quadratic): quick off the pad, slowing so the scan passes the ears between 1.3 and 1.6 s
      lights.uPrint.value.set(b < BOOT.print[0] ? -1 : PRINT_TOP * (1 - (1 - u) * (1 - u)), 0.045, b < BOOT.print[1] + 0.05 ? 1 : 0);
      if (b - dt < BOOT.ears && b >= BOOT.ears) { earL.v += 7 * DEG * 15; earR.v -= 7 * DEG * 15; }
      // lids lift, the left eye first
      eyes[0].bootLid = 1 - EASE_OUT((b - BOOT.eyes) / BOOT.eyeOpen);
      eyes[1].bootLid = 1 - EASE_OUT((b - BOOT.eyes - BOOT.eyeLag) / BOOT.eyeOpen);
      const L = M.led.uniforms.uLetters.value;
      L.set(...[0, 1, 2, 3].map((i) => smoothstep(0, BOOT.markOn, b - BOOT.mark - i * BOOT.markStagger)));
      if (b >= BOOT.life) live();
    } else {
      // a fade (the engine fades the frame); the eyes open with it, unless motion is reduced
      const len = bootKind === 'reduced' ? REDUCED_FADE : RETURN_FADE;
      restWorld();
      const open = bootKind === 'reduced' ? 0 : 1 - EASE_OUT(b / len);
      eyes[0].bootLid = eyes[1].bootLid = open;
      if (b >= len) live();
    }
  }

  function restWorld() {
    const F = world.floor.material.uniforms;
    F.uOn.value = 1; F.uDraw.value = 1; F.uCore.value = 0.03;
    if (world.pillars) world.pillars.material.uniforms.uOn.value = 1;
    world.motes.material.uniforms.uOn.value = 1;
    setCone(1, CONE_REST);
    lights.uPrint.value.z = 0;
    M.led.uniforms.uLetters.value.set(1, 1, 1, 1);
  }

  function setCone(rise, level) {
    const h = 2.05 * Math.max(0.001, rise);
    world.cone.scale.set(1, h, 1);
    world.cone.position.y = h / 2;
    world.cone.material.uniforms.uLevel.value = level;
  }

  function live() {
    phase = 'live';
    eyes[0].bootLid = eyes[1].bootLid = 0;
    restWorld();
    emit('live');
  }

  // before the boot: nothing on stage
  function hide() {
    phase = 'hidden';
    const F = world.floor.material.uniforms;
    F.uOn.value = 0; F.uDraw.value = 0; F.uCore.value = 0;
    if (world.pillars) world.pillars.material.uniforms.uOn.value = 0;
    world.motes.material.uniforms.uOn.value = 0;
    setCone(0, 0);
    lights.uPrint.value.set(-1, 0.045, 1);
    eyes[0].bootLid = eyes[1].bootLid = 1;
    M.led.uniforms.uLetters.value.set(0, 0, 0, 0);
  }

  // ── touch (§5.4) ─────────────────────────────────────────────────────────────────────────────────────────────────
  function boop() {
    if (phase !== 'live') return;
    wake();
    blinker.trigger();
    earL.v -= 8 * DEG * 15; earR.v += 8 * DEG * 15;
    hop.v += reduced ? 1 : 4;     // a little startled bounce
    emit('mrrp');
  }

  function petStart(kind) {
    if (phase !== 'live') return;
    wake();
    mode = kind === 'chin' ? 'chin' : 'pet';
    modeT = 0;
    nextHeart = 0.15;
    emit('petstart', { kind: mode });
  }

  function petEnd() {
    if (mode !== 'pet' && mode !== 'chin') return;
    mode = 'idle';
    hop.x = -1; hop.v = 0;
    slowBlinkT = 0.18;
    excite.x = Math.max(excite.x, 0.6);
    emit('petend');
    emit('love');
  }

  // something to look at besides the pointer: a hovered card, or a glance ({ x, y, soft }); null lets go
  function look(p) { attention.force(p ? { x: p.x, y: p.y, soft: !!p.soft } : null); }

  function coin() { flash = 1; excite.x = Math.max(excite.x, 0.8); }
  function levelUp() { burst = 0; }

  // ── Asterisk Catch (§5.6) ────────────────────────────────────────────────────────────────────────────────────────
  // While playing it never naps or wanders; the engine places it (x, the jump's lift, a lean into its run) and points
  // its look at what is falling.
  function play(on) {
    playing = on;
    if (on) { wake(); if (mode !== 'idle') mode = 'idle'; } else { lift = 0; lean = 0; }
  }
  function pose(p) { lift = p.lift; lean = p.lean; }
  function jump(k = 1) { hop.v += (reduced ? 2 : 5) * k; }                       // a stretch on take-off
  function land(k = 1) { hop.x = Math.min(hop.x, (reduced ? -0.25 : -0.55) * k); hop.v = 0; }   // a squash on landing
  function react(kind) {
    if (kind === 'bug') { wince = 0.45; earL.v += 10 * DEG * 15; earR.v -= 10 * DEG * 15; return; }
    flash = 1;
    if (kind === 'star') { cheer = 0.7; earL.v -= 6 * DEG * 15; earR.v += 6 * DEG * 15; }
  }

  // ── the toy (§16) ───────────────────────────────────────────────────────────────────────────────────────────────
  // push: which way it is shoved on screen (+1 to the right). It rocks on its round base and comes back upright.
  function rock(push, k = 1) {
    if (phase !== 'live') return;
    wake();
    wob.v -= push * (reduced ? 0.5 : 2.4) * k;
  }
  // a quick tap on the body (side: where, +1 its right as you look at it): a poke rocks it away
  function tap(side) {
    rock(-side, 1);
    earL.v -= 6 * DEG * 15; earR.v += 6 * DEG * 15;
    emit('boing');
  }

  // A ball of yarn landed. part: 'head' | 'body'; dir: the ball's travel (x right, y up, z towards the viewer, unit);
  // k: how hard, 0..1. The head winces and turns with the blow (hard: dizzy); the body rocks. Hits in a row make it
  // grumpy. Returns { dizzy, grumpy } for the effects that go with them.
  function hit(part, dir, k) {
    if (phase !== 'live') return { dizzy: false, grumpy: false };
    const napped = mode === 'nap' || nap.x > 0.2;
    wake();
    if (mode === 'pet' || mode === 'chin') mode = 'idle';
    const s = clamp(k, 0.2, 1), m = reduced ? 0.35 : 1;
    if (part === 'body') {
      rock(Math.sign(dir.x) || 1, 0.5 + s);
      squint = Math.max(squint, 0.14);
    } else {
      yaw.v += dir.x * 7 * s * m;
      pitch.v += (dir.y + Math.max(0, -dir.z) * 0.6) * 5 * s * m;
      roll.v -= dir.x * 4 * s * m;
      rock(dir.x, 0.35 * s);
      hop.x = Math.min(hop.x, -0.4 * s); hop.v = 0;
      squint = Math.max(squint, 0.2 + 0.12 * s);
      if (s > 0.5 && !reduced) dizzy = 1.25;
    }
    earL.v += 10 * DEG * 15 * s; earR.v -= 10 * DEG * 15 * s;
    if (napped) startled = 0.7;
    hits = hits.filter((h) => t - h < GRUMP_WINDOW);
    hits.push(t);
    const was = grumpy > 0;
    if (hits.length >= GRUMP_HITS) grumpy = GRUMP_FOR;
    return { dizzy: dizzy > 1.2, grumpy: !was && grumpy > 0 };
  }

  // A ball on its way to the head, in a good mood: it bumps it back with a nod
  function header() { wake(); pitch.v -= reduced ? 1.5 : 6; cheer = Math.max(cheer, 0.6); earL.v -= 6 * DEG * 15; earR.v += 6 * DEG * 15; }
  const headerMood = () => phase === 'live' && grumpy <= 0 && mode !== 'nap' && !held;

  // Would it get out of the way of a ball? Now and then; nearly always once it has had enough.
  function wantsDodge() {
    if (phase !== 'live' || mode === 'nap' || nap.x > 0.2 || held || reduced) return false;
    return rnd() < (grumpy > 0 ? 0.8 : 0.15);
  }
  let duckT = 0;
  // side: which way to lean, +1 to its left as you look at it (the head goes -x); lean: how far, in radians
  function dodge(side, lean = 0.52) { wake(); duck.target = side * lean; duckT = 0.5; earL.v += 6 * DEG * 15; earR.v -= 6 * DEG * 15; }
  // the ball went by: a pleased blink
  function dodged() { smug = 0.8; }

  // Picked up by the scruff: pupils small, ears back, and long, the way a held cat gets. Let go: back to itself.
  function hold(on) {
    if (on === held) return;
    held = on;
    if (on) { wake(); if (mode === 'pet' || mode === 'chin') mode = 'idle'; startled = 0.5; blinker.trigger(); }
  }
  // Down on its base after a flight: a squash that grows with the speed, the flight's leftover tilt and spin handed to
  // the wobble, and a pleased blink after a big one (cats land on their feet).
  function landed({ speed = 0, tilt = 0, spin = 0 } = {}) {
    if (phase !== 'live') return;
    hop.x = Math.min(hop.x, -clamp(speed / 9, 0.2, reduced ? 0.3 : 0.85)); hop.v = 0;
    wob.x += tilt; wob.v += reduced ? 0 : spin;
    earL.v -= 7 * DEG * 15; earR.v += 7 * DEG * 15;
    if (speed > 4) smug = Math.max(smug, 0.6);
  }
  // a ball in play: big pupils; one in someone's hand, held a moment: the wiggle before a pounce
  function hunt(on) { hunting = on; }
  function wiggleFor(on) { wiggling = on; }

  function wake() {
    lastStage = t;
    if (mode === 'nap' || nap.x > 0.2) {
      mode = 'idle';
      earL.v -= 9 * DEG * 15; earR.v += 9 * DEG * 15;
      stretchT = 0;
      emit('wake');
    }
  }

  // a channel card under the pointer: the nearer key takes its colour (250 ms, ease-out).
  // h: { side: 'L' | 'R', colorVec: linear Vector3 } or null
  function setHover(h) {
    const prev = hover;
    hover = h;
    if (prev && (!h || prev.side !== h.side)) keys[prev.side].to(keyBase[prev.side], t);
    if (h) keys[h.side].to(h.colorVec, t);
  }

  // ── per frame ────────────────────────────────────────────────────────────────────────────────────────────────────
  // input: { look: {x, y} | null, moved (pointer moved this frame), overStage, hand: {x, y} | null }
  function update(dt, input = {}) {
    t += dt;
    modeT += dt;
    if (phase === 'boot') applyBoot(dt);
    // a pointer resting over the stage keeps the cat up; one moving over it wakes a nap
    if (input.overStage) { if (input.moved) wake(); else if (mode !== 'nap') lastStage = t; }
    if (playing) lastStage = t;
    if (phase === 'live' && mode === 'idle' && t - lastStage > NAP_AFTER) { mode = 'nap'; modeT = 0; nextZ = 1.2; emit('nap'); }

    // where to look
    if (input.look && input.moved) attention.setPointer(input.look.x, input.look.y);
    const target = attention.step(dt, phase === 'live' && !reduced && mode !== 'nap' && !playing);
    let lx = target.x, ly = target.y;
    if (input.hand && (mode === 'pet' || mode === 'chin')) { lx = input.hand.x * 0.6; ly = input.hand.y * 0.6; }
    const range = reduced ? 0.5 : 1;
    yaw.target = clamp(lx, -1, 1) * 28 * DEG * range;
    pitch.target = clamp(ly, -1, 1.25) * 14 * DEG * range + chin.x * 12 * DEG - nap.x * 7 * DEG;
    roll.target = mode === 'pet' && input.hand ? -clamp(input.hand.x, -1, 1) * 9 * DEG : 0;
    bodyYaw.target = yaw.target * 0.18;
    px.target = clamp(lx, -1, 1) * 0.034; py.target = clamp(ly, -1, 1) * 0.02;
    for (const s of [yaw, pitch, roll, bodyYaw, px, py]) s.step(dt);
    auraYaw.target = yaw.x; auraPitch.target = pitch.x;
    auraYaw.step(dt); auraPitch.step(dt);

    // moods
    cheer = Math.max(0, cheer - dt);
    wince = Math.max(0, wince - dt);
    squint = Math.max(0, squint - dt); dizzy = Math.max(0, dizzy - dt); startled = Math.max(0, startled - dt);
    grumpy = Math.max(0, grumpy - dt); smug = Math.max(0, smug - dt);
    if (duckT > 0) { duckT -= dt; if (duckT <= 0) duck.target = 0; }
    happy.target = mode === 'pet' || cheer > 0 || smug > 0 ? 1 : 0;
    chin.target = mode === 'chin' ? 1 : 0;
    nap.target = mode === 'nap' ? 1 : 0;
    excite.target = mode === 'pet' ? 0.7 : held || grumpy > 0 ? 0.95 : wiggling ? 0.6 : playing ? 0.45 : 0;
    tailCurl.target = mode === 'pet' ? 0.45 : 0;
    long.target = held ? 1.1 : 1;
    pupilK.target = held || startled > 0 ? 0.62 : hunting ? 1.3 : 1;
    wiggle.target = wiggling && !reduced ? 1 : 0;
    for (const s of [happy, chin, nap, excite, tailCurl, tailAmp, hop, wob, duck, long, pupilK, wiggle]) s.step(dt);

    // ears: an idle twitch every 4 to 10 s; laid back while it is held up or fed up
    if (phase === 'live' && t >= nextTwitch && mode !== 'nap') {
      const a = (6 + rnd() * 3) * DEG * 15 * (rnd() < 0.5 ? 1 : -1);
      if (rnd() < 0.5) earL.v += a; else earR.v -= a;
      nextTwitch = t + 4 + rnd() * 6;
    }
    const back = held || grumpy > 0 ? EAR_BACK : 0;
    earL.target = back; earR.target = -back;
    earL.step(dt); earR.step(dt);

    // pose
    const breath = Math.sin(t * Math.PI * 0.5);
    lights.uBreath.value = 0.012 * breath * (1 - 0.4 * nap.x);
    let stretch = 0;
    if (stretchT >= 0) { stretchT += dt; stretch = stretchT < 0.6 ? Math.sin((stretchT / 0.6) * Math.PI) : 0; if (stretchT >= 0.6) stretchT = -1; }
    head.rotation.order = 'YXZ';
    head.rotation.set(-(pitch.x + stretch * 8 * DEG), yaw.x, roll.x);
    head.position.set(headRest.x, headRest.y + 0.004 * Math.sin(t * Math.PI * 0.5 + 0.6) - 0.05 * nap.x + 0.02 * stretch, headRest.z);
    headAura.rotation.order = 'YXZ';
    headAura.rotation.set(-auraPitch.x, auraYaw.x, 0);
    headAura.position.copy(head.position);
    body.rotation.y = bodyYaw.x;
    const s = hop.x;
    // the lean (the game), the weeble's rock, a dodge, and the pre-pounce wiggle (about 4 Hz, a degree and a half);
    // rocked, it rides up on the rim of its base instead of sinking into the floor
    wigglePh += dt * Math.PI * 2 * 4.2;
    const tip = wob.x + duck.x + wiggle.x * 0.026 * Math.sin(wigglePh);
    root.rotation.z = lean + tip;
    root.position.y = (s > 0 ? 0.09 * s : 0) + lift + 0.5 * Math.abs(Math.sin(tip));
    const sy = (s < 0 ? 1 + 0.06 * s : 1 + 0.03 * s) * (1 + 0.035 * stretch), sxz = s < 0 ? 1 - 0.03 * s : 1;
    const thin = 1 / Math.sqrt(long.x);
    root.scale.set(sxz * thin, sy * long.x, sxz * thin);
    M.headVinyl.uniforms.uEar.value.set(earL.x, earR.x);

    // tail: a slow S swish (3.2 s), quicker and bigger when excited, curled while petted; none with reduced motion
    const rate = 1 + excite.x * 1.3;
    tailPhase += dt * (Math.PI * 2 / 3.2) * rate;
    M.tailVinyl.uniforms.uTail.value.set(reduced ? 0 : tailAmp.x * (1 + excite.x * 0.5), tailPhase, tailCurl.x, 0);

    // eyes
    let blink = phase === 'live' && mode !== 'nap' ? blinker.step(dt) : 0;
    if (slowBlinkT >= 0) {
      slowBlinkT += dt;
      const c = 0.15, o = 0.3, p2 = slowBlinkT - 0.18;
      if (p2 >= 0) blink = Math.max(blink, p2 < c ? p2 / c : 1 - (p2 - c) / o);
      if (p2 > c + o) slowBlinkT = -1;
    }
    const arcMix = Math.max(happy.x, nap.x);
    const arc = happy.x >= nap.x ? HAPPY_ARC : ASLEEP_ARC;
    eyes.forEach((e) => {
      // a bonk squeezes them shut; fed up, they sit half closed
      const upper = Math.max(e.bootLid ?? 0, blink * (1 - arcMix), chin.x * 0.55, wince > 0 ? 0.5 : 0, squint > 0 ? 0.86 : 0, grumpy > 0 ? 0.4 : 0);
      const lower = Math.max(chin.x * 0.12, squint > 0 ? 0.3 : 0, grumpy > 0 ? 0.08 : 0);
      e.u.uLids.value.set(clamp(upper, 0, 1), lower, clamp(arcMix, 0, 1), 0);
      e.u.uArc.value.set(...arc);
      // the pupil's size (startled small, hunting big), and the room it leaves to move in
      const pk = pupilK.x;
      e.u.uPupilR.value.set(e.pr.x * pk, e.pr.y * pk);
      const room = [Math.max(0.01, e.half.x - e.pr.x * pk - 0.02), Math.max(0.006, e.half.y - e.pr.y * pk - 0.02)];
      // the pupil leads the look, inside the eye; dizzy, it goes round the rim instead
      let dx = e.rest.x + px.x - e.centre.x, dy = e.rest.y + py.x - e.centre.y;
      if (dizzy > 0) {
        const w = Math.min(1, dizzy / 0.35), a = t * 14;
        dx = dx * (1 - w) + Math.cos(a) * room[0] * w;
        dy = dy * (1 - w) + Math.sin(a) * room[1] * w;
      }
      const k = Math.min(1, 1 / Math.hypot(dx / room[0], dy / room[1]));
      e.u.uPupilC.value.set(e.centre.x + dx * k, e.centre.y + dy * k);
    });

    // the chest mark: a purr pulse while petted, a flash when a coin lands
    flash = Math.max(0, flash - dt / 0.3);
    const purr = mode === 'pet' ? Math.pow(Math.max(0, Math.sin(t * Math.PI * 2 * 2.2)), 2) : 0;
    M.led.uniforms.uGain.value = 1.2 * (1 + 0.25 * purr * happy.x) + 1.6 * flash;

    // the pad breathes with the cat, and bursts on a level up
    const F = world.floor.material.uniforms;
    F.uGlow.value = 0.85 + 0.15 * breath;
    F.uSpinIn.value = t * 8 * DEG;
    F.uSpinOut.value = -t * 4 * DEG;
    if (burst >= 0) { burst += dt / 0.9; F.uBurst.value = burst; if (burst >= 1) { burst = -1; F.uBurst.value = 0; } }

    // the key colours (hover)
    keys.L.step(t); keys.R.step(t);

    // effects the DOM draws
    if (mode === 'nap' && phase === 'live') { if (modeT >= nextZ) { emit('z'); nextZ = modeT + 2.5; } }
    if (mode === 'pet' && modeT >= nextHeart) { emit('heart'); nextHeart = modeT + 0.42; }
  }

  return {
    boot, hide, boop, petStart, petEnd, coin, levelUp, setHover, look, update, wake, play, pose, jump, land, react,
    tap, hit, header, headerMood, wantsDodge, dodge, dodged, hold, landed, hunt, wiggleFor,
    get phase() { return phase; },
    get mode() { return mode; },
    get napping() { return mode === 'nap' && nap.x > 0.6; },
    get time() { return t; },
    get grumpy() { return grumpy > 0; },
    get held() { return held; },
    get tilt() { return wob.x + duck.x; },
  };
}

// A colour tween: 250 ms, ease-out (cubic-bezier(0.23, 1, 0.32, 1) is close to a strong cubic ease-out).
function tween(v) {
  const from = v.clone(), to = v.clone();
  let at = -1;
  return {
    to(c, now) { from.copy(v); to.copy(c); at = now; },
    step(now) {
      if (at < 0) return;
      const u = Math.min(1, (now - at) / 0.25);
      const e = 1 - Math.pow(1 - u, 4);
      v.copy(from).lerp(to, e);
      if (u >= 1) at = -1;
    },
  };
}
