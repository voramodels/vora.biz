// The footer's wordmark: v*ra drawn large as four pieces of dark glass, each lit from inside in its own colour.
//
//   arrival   the first time it comes into view each letter turns in, as an outlined slab with its echoes behind it,
//             and its light comes up as it lands
//   at rest   the light breathes, a pass of light crosses now and then, the asterisk turns one notch
//   pointer   a light follows the pointer inside the glass; passing over the asterisk turns it
//   poke()    the cat was pressed: a ring of light runs out from under it and the asterisk spins
//
// One 2D canvas. It draws only while it is on screen and the tab is in front: the screen's own rate while something is
// happening, 30 frames a second at rest. `still` (reduced motion, or a device that is saving data or short of memory)
// draws it once, lit, and never again until the box changes size.

import { MARK_H, MARK_LIT, MARK_PERCH, MARK_W } from './wordmark.js';

const TAU = Math.PI * 2;
const NOTCH = TAU / 5;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 4);
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1).toFixed(3)})`;
const toward = (c, w) => [0, 1, 2].map((i) => Math.round(c[i] + (255 - c[i]) * w));

// arrival
const TURN = 1.3;           // s, one letter
const STAGGER = 0.15;       // s, between letters
const DEPTH = 11;           // the slab's thickness, in wordmark units
const ECHOES = [[0.07, 0.3], [0.14, 0.17], [0.22, 0.08]];     // [how far behind, how bright]
// at rest
const PASS_EVERY = 9, PASS_TAKES = 3.4;
const NOTCH_EVERY = 7;
const REST_FPS = 30;

// A critically damped spring (the asterisk's turn, the pointer's light).
function spring(x) { return { x, v: 0, target: x }; }
function step(s, dt, k) {
  const a = -k * k * (s.x - s.target) - 2 * k * s.v;
  s.v += a * dt; s.x += s.v * dt;
}

// The box's layout, from its width: where the wordmark sits in it and where the cat stands on it.
export function markLayout(width) {
  const padX = Math.max(18, Math.round(width * 0.045));
  const s = (width - padX * 2) / MARK_W;
  const catH = Math.round(Math.max(86 * s, 124));
  const catW = Math.round(catH * 0.98);
  // the cat's base is 2.6% up from the bottom of its frame; it sinks a little into the top of the a
  const padTop = Math.round(Math.max(catH * 0.974 - (MARK_PERCH.y + 1.6) * s + 8, 34 * s));
  const height = Math.round(padTop + MARK_H * s + 10);
  return {
    width, height, s, padX, padTop,
    cat: { width: catW, height: catH, left: Math.round(padX + MARK_PERCH.x * s - catW / 2), top: Math.round(padTop + (MARK_PERCH.y + 1.6) * s - catH * 0.974) },
  };
}

export function createFooterMark(canvas, box, { still = false, onLayout = () => {} } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { poke() {}, setCat() {}, destroy() {} };
  // the blue is a dark colour and the magenta a loud one: each is given what makes the four read as equals
  const GAIN = { v: 1.35, star: 0.85, r: 0.8, a: 0.95 };
  const letters = MARK_LIT.map((l, i) => ({ ...l, i, path: new Path2D(l.d), ph: i * 1.7, gain: GAIN[l.id] || 1 }));
  const star = letters.find((l) => l.id === 'star');
  const perchLetter = letters.find((l) => l.id === 'a');

  // the glow behind the letters: drawn small, blurred, and laid back up large
  const glowA = document.createElement('canvas'), glowB = document.createElement('canvas');
  const ga = glowA.getContext('2d'), gb = glowB.getContext('2d');
  const canBlur = 'filter' in gb;
  const GLOW = 10;            // the glow canvas is this many times smaller

  let L = markLayout(Math.max(200, box.clientWidth)), dpr = 1;
  function resize() {
    const w = box.clientWidth;
    if (w < 40) return;
    L = markLayout(w);
    dpr = Math.min(window.devicePixelRatio || 1, still ? 1.5 : 2);
    canvas.width = Math.round(L.width * dpr); canvas.height = Math.round(L.height * dpr);
    canvas.style.width = `${L.width}px`; canvas.style.height = `${L.height}px`;
    glowA.width = glowB.width = Math.ceil(L.width / GLOW); glowA.height = glowB.height = Math.ceil(L.height / GLOW);
    onLayout(L);
  }

  // ── state ────────────────────────────────────────────────────────────────────────────────────────────────────────
  let t = 0, arrived = still ? 99 : -1;      // arrived: seconds since it first came into view (-1: not yet)
  const turn = spring(0);                    // the asterisk, radians
  const light = spring(0);                   // the pointer's light, 0..1
  const px = spring(MARK_W / 2), py = spring(MARK_H / 2);
  let pointerIn = false, overStar = false, lastNotch = 0, nextNotch = NOTCH_EVERY, nextPass = 2.2, pass = -1;
  let ring = -1, cat = 0, catWant = 0;
  let rect = canvas.getBoundingClientRect();

  function notch(n = 1) { turn.target += NOTCH * n; lastNotch = t; nextNotch = t + NOTCH_EVERY; wake(); }

  // ── drawing ──────────────────────────────────────────────────────────────────────────────────────────────────────
  // base: wordmark units -> canvas pixels. A letter adds its own turn about its centre line.
  function setBase(c, k) { c.setTransform(L.s * k, 0, 0, L.s * k, L.padX * k, L.padTop * k); }
  function setLetter(c, k, l, cos, shift, spin) {
    const [cx, cy] = l.centre;
    c.setTransform(L.s * k, 0, 0, L.s * k, L.padX * k, L.padTop * k);
    if (spin) { c.translate(cx, cy); c.rotate(spin); c.translate(-cx, -cy); }
    if (cos !== 1 || shift) c.transform(cos, 0, 0, 1, cx * (1 - cos) + shift, 0);
  }
  // how far a letter has turned in: 0 edge on, 1 facing
  const landed = (l, back = 0) => (arrived < 0 ? 0 : easeOut((arrived - l.i * STAGGER) / TURN - back));

  function draw() {
    const k = dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const ptr = light.x, pxu = px.x, pyu = py.x;
    const passX = pass >= 0 ? -70 + (MARK_W + 150) * (pass / PASS_TAKES) : null;
    const ringR = ring >= 0 ? 20 + ring * 420 : null, ringA = ring >= 0 ? 1 - smooth(0.35, 1.05, ring) : 0;

    // each letter's light, as one number the glow can use too
    const lit = letters.map((l) => {
      const p = landed(l), up = smooth(0.5, 1, p);
      const breath = 0.5 + 0.5 * Math.sin(t * 0.55 + l.ph);
      const near = ptr * (1 - smooth(30, 190, Math.hypot(pxu - l.centre[0], (pyu - l.centre[1]) * 0.8)));
      const crossed = passX == null ? 0 : 1 - smooth(0, 90, Math.abs(passX - l.centre[0]));
      const rung = ringR == null ? 0 : ringA * (1 - smooth(0, 80, Math.abs(Math.hypot(l.centre[0] - MARK_PERCH.x, l.centre[1] - MARK_PERCH.y) - ringR)));
      return { p, up, breath, glow: up * clamp(0.2 + 0.08 * breath + near * 0.5 + crossed * 0.25 + rung * 0.45, 0, 1) };
    });

    // 1 · the glow, under everything
    ga.setTransform(1, 0, 0, 1, 0, 0); ga.clearRect(0, 0, glowA.width, glowA.height);
    letters.forEach((l, i) => {
      if (lit[i].glow < 0.01) return;
      setLetter(ga, 1 / GLOW, l, 1, 0, l === star ? turn.x : 0);
      ga.fillStyle = rgba(toward(l.rgb, 0.12), lit[i].glow * l.gain);
      ga.fill(l.path);
    });
    gb.setTransform(1, 0, 0, 1, 0, 0); gb.clearRect(0, 0, glowB.width, glowB.height);
    if (canBlur) gb.filter = `blur(${Math.max(2, L.s * 1.5).toFixed(1)}px)`;
    gb.drawImage(glowA, 0, 0);
    ctx.globalAlpha = canBlur ? 0.55 : 0.3;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(glowB, 0, 0, glowB.width, glowB.height, 0, 0, glowB.width * GLOW * k, glowB.height * GLOW * k);
    ctx.globalAlpha = 1;

    // 2 · the letters
    letters.forEach((l, i) => {
      const { p, up, breath } = lit[i];
      if (arrived < 0) return;
      const angle = (1 - p) * 1.62;                    // radians from facing (just past edge on, so it sweeps through)
      const cos = Math.cos(angle), slab = Math.sin(angle) * DEPTH / 2;
      const spin = l === star ? turn.x : 0;
      const [x0, y0, x1, y1] = l.box;

      // echoes and the slab's back face, while it turns
      if (p < 0.999) {
        ctx.lineWidth = 1 / L.s; ctx.lineJoin = 'round';
        for (const [back, bright] of ECHOES) {
          const q = landed(l, back);
          if (q <= 0 || q >= 0.999) continue;
          const a2 = (1 - q) * 1.62;
          setLetter(ctx, k, l, Math.cos(a2), Math.sin(a2) * DEPTH / 2, spin);
          ctx.strokeStyle = rgba(toward(l.rgb, 0.45), bright * (1 - up));
          ctx.stroke(l.path);
        }
        if (p > 0) {
          setLetter(ctx, k, l, cos, -slab, spin);
          ctx.strokeStyle = rgba(toward(l.rgb, 0.3), 0.5 * (1 - up));
          ctx.stroke(l.path);
        }
      }
      if (p <= 0) return;

      // the glass: everything inside the letter's own outline
      ctx.save();
      setLetter(ctx, k, l, cos, slab, spin);
      ctx.clip(l.path);
      setBase(ctx, k);
      const pad = 14;                                  // the asterisk turns inside its box's corners
      const bx = x0 - pad, by = y0 - pad, bw = x1 - x0 + pad * 2, bh = y1 - y0 + pad * 2;
      // its body: barely there, a little more at the top
      let g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, `rgba(255,255,255,${(0.075 * (0.35 + 0.65 * up)).toFixed(3)})`);
      g.addColorStop(0.55, 'rgba(255,255,255,0.018)');
      g.addColorStop(1, 'rgba(255,255,255,0.012)');
      ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh);

      ctx.globalCompositeOperation = 'lighter';
      // its own colour, from the top down
      g = ctx.createLinearGradient(0, y0, 0, y1);
      const own = up * (0.26 + 0.09 * breath) * l.gain;
      g.addColorStop(0, rgba(l.rgb, own));
      g.addColorStop(0.7, rgba(l.rgb, own * 0.4));
      g.addColorStop(1, rgba(l.rgb, own * 0.2));
      ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh);
      // the pass of light
      if (passX != null && up > 0) {
        g = ctx.createLinearGradient(passX - 52, 0, passX + 52, 26);
        g.addColorStop(0, rgba(l.rgb, 0));
        g.addColorStop(0.5, rgba(toward(l.rgb, 0.4), 0.42 * up * l.gain));
        g.addColorStop(1, rgba(l.rgb, 0));
        ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh);
      }
      // the ring that runs out from under the cat
      if (ringR != null) {
        g = ctx.createRadialGradient(MARK_PERCH.x, MARK_PERCH.y, Math.max(0, ringR - 60), MARK_PERCH.x, MARK_PERCH.y, ringR + 16);
        g.addColorStop(0, rgba(l.rgb, 0));
        g.addColorStop(0.78, rgba(toward(l.rgb, 0.5), 0.62 * ringA * l.gain));
        g.addColorStop(1, rgba(l.rgb, 0));
        ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh);
      }
      // the pointer's light
      if (ptr > 0.01 && up > 0) {
        g = ctx.createRadialGradient(pxu, pyu, 0, pxu, pyu, 125);
        const pk = ptr * up * l.gain;
        g.addColorStop(0, rgba(toward(l.rgb, 0.55), 0.62 * pk));
        g.addColorStop(0.25, rgba(toward(l.rgb, 0.18), 0.42 * pk));
        g.addColorStop(0.62, rgba(l.rgb, 0.14 * pk));
        g.addColorStop(1, rgba(l.rgb, 0));
        ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh);
      }
      // where the cat stands, its own light lands on the glass
      if (l === perchLetter && cat > 0.01) {
        g = ctx.createRadialGradient(MARK_PERCH.x, MARK_PERCH.y - 4, 0, MARK_PERCH.x, MARK_PERCH.y - 4, 40);
        g.addColorStop(0, `rgba(255,236,214,${(0.2 * cat).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,236,214,0)');
        ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh);
      }
      ctx.globalCompositeOperation = 'source-over';

      // the rim: the inside half of a line on the outline, brightest at the top and under the pointer
      setLetter(ctx, k, l, cos, slab, spin);
      ctx.lineWidth = 2.2 / L.s; ctx.lineJoin = 'round';
      g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, rgba(toward(l.rgb, 0.7), 0.62));
      g.addColorStop(0.5, rgba(toward(l.rgb, 0.5), 0.26));
      g.addColorStop(1, rgba(toward(l.rgb, 0.4), 0.1));
      ctx.strokeStyle = g; ctx.stroke(l.path);
      if (ptr > 0.01 && cos > 0.98) {
        // the pointer, in the letter's own space (the asterisk has turned)
        let lx = pxu, ly = pyu;
        if (spin) {
          const dx = pxu - l.centre[0], dy = pyu - l.centre[1], c = Math.cos(-spin), s = Math.sin(-spin);
          lx = l.centre[0] + dx * c - dy * s; ly = l.centre[1] + dx * s + dy * c;
        }
        g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 80);
        g.addColorStop(0, `rgba(255,255,255,${(0.85 * ptr).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g; ctx.stroke(l.path);
      }
      ctx.restore();
    });
  }

  // ── the clock ────────────────────────────────────────────────────────────────────────────────────────────────────
  function advance(dt) {
    t += dt;
    if (arrived >= 0) arrived += dt;
    const settled = arrived > TURN + STAGGER * letters.length;
    light.target = pointerIn && settled ? 1 : 0;
    step(light, dt, 7); step(px, dt, 11); step(py, dt, 11); step(turn, dt, 5.2);
    cat += clamp(catWant - cat, -dt / 0.8, dt / 0.8);
    if (settled) {
      if (pass < 0 && t >= nextPass) pass = 0;
      if (pass >= 0) { pass += dt; if (pass > PASS_TAKES) { pass = -1; nextPass = t + PASS_EVERY; } }
      if (t >= nextNotch && !pointerIn) notch();
    }
    if (ring >= 0) { ring += dt / 1.25; if (ring > 1.1) ring = -1; }
  }
  const busy = () => (arrived >= 0 && arrived < TURN + STAGGER * letters.length + 0.2) || light.x > 0.01 || pointerIn || ring >= 0
    || Math.abs(turn.target - turn.x) > 0.002 || Math.abs(turn.v) > 0.002;

  let raf = 0, last = 0, drawnAt = 0, visible = false, alive = true;
  function tick(now) {
    raf = 0;
    if (!alive || still) return;
    if (!visible || document.hidden) { last = 0; return; }
    raf = requestAnimationFrame(tick);
    if (!last) { last = now; return; }
    if (!busy() && now - drawnAt < 1000 / REST_FPS - 2) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; drawnAt = now;
    advance(dt);
    draw();
  }
  function wake() { if (alive && !still && !raf && visible && !document.hidden) raf = requestAnimationFrame(tick); }

  // ── input ────────────────────────────────────────────────────────────────────────────────────────────────────────
  function onMove(e) {
    if (!visible || e.pointerType === 'touch') return;
    rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    const was = pointerIn;
    pointerIn = x > -120 && x < rect.width + 120 && y > -140 && y < rect.height + 60;
    if (!pointerIn) { if (was) wake(); overStar = false; return; }
    const ux = (x - L.padX) / L.s, uy = (y - L.padTop) / L.s;
    if (!was && light.x < 0.05) { px.x = ux; py.x = uy; px.v = py.v = 0; }      // it comes on where the pointer is
    px.target = ux; py.target = uy;
    const [sx, sy] = star.centre, on = Math.hypot(ux - sx, uy - sy) < 56;
    if (on && !overStar && t - lastNotch > 0.7 && arrived > TURN + STAGGER * 2) notch();
    overStar = on;
    wake();
  }
  function onLeave() { if (pointerIn) { pointerIn = false; overStar = false; wake(); } }
  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  const onVis = () => { if (!document.hidden) wake(); };
  document.addEventListener('visibilitychange', onVis);

  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      visible = e.isIntersecting;
      if (visible && arrived < 0 && e.intersectionRatio >= 0.3) arrived = 0;
    }
    wake();
  }, { threshold: [0, 0.3] });
  io.observe(canvas);
  const ro = new ResizeObserver(() => { const w = box.clientWidth; if (Math.abs(w - L.width) >= 1) { resize(); draw(); wake(); } });
  ro.observe(box);
  resize();
  draw();

  return {
    // the cat was pressed
    poke() { if (still || arrived < TURN) return; ring = 0; notch(2); wake(); },
    // the cat has arrived (or gone): its light on the glass
    setCat(on) { catWant = on ? 1 : 0; if (still) { cat = catWant; draw(); } else wake(); },
    // for looking at it frame by frame (?markdebug): stop the clock, step it by hand
    debug: {
      freeze() { alive = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      arrive(again = false) { if (arrived < 0 || again) arrived = 0; },
      step(dt, n = 1) { for (let i = 0; i < n; i += 1) advance(dt); draw(); },
      point(ux, uy) { pointerIn = true; px.x = px.target = ux; py.x = py.target = uy; },
      away() { pointerIn = false; },
      get state() { return { t, arrived, turn: turn.x, light: light.x, pass, ring, cat, L }; },
    },
    destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      io.disconnect(); ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVis);
    },
  };
}
