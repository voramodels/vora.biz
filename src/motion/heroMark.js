// The hero's wordmark as a solid object: v*ra in its own colours, with thickness, a lit edge and a glow.
//
// It is drawn over the logo picture, on exactly the same outlines, so the page paints the picture first and this takes
// its place without anything moving. One light decides everything: the faces turn a little towards it, the thickness
// trails away from it, the edge nearest to it is the bright one. At rest the light drifts slowly overhead; with a
// pointer on the page, the pointer is the light.
//
//   arrival   the picture is flat; the thickness grows out of it and one pass of light crosses the faces
//   at rest   the light drifts, the glow breathes, the asterisk turns a notch now and then
//   pointer   the light follows it; passing over the asterisk turns it
//
// One 2D canvas, drawn only while it is on screen and the tab is in front, 30 frames a second at rest.

import { MARK_H, MARK_LETTERS, MARK_LIT, MARK_W } from './wordmark.js';

const TAU = Math.PI * 2;
const NOTCH = TAU / 5;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1).toFixed(3)})`;
const toward = (c, w) => [0, 1, 2].map((i) => Math.round(c[i] + (255 - c[i]) * w));
const dim = (c, w) => [0, 1, 2].map((i) => Math.round(c[i] * w));

// where the outlines sit in the logo picture (public/vora-logo.png, 700 px square, shown 2.6 : 1, cropped to its width)
const PICTURE = { size: 700, x: 30.321, y: 256.524, scale: 1.52002, aspect: 2.6 };
const CX = MARK_W / 2, CY = MARK_H / 2;

const DEPTH = 13;             // thickness, in wordmark units
const RISE = 1.5;             // s, the thickness growing out
const PASS_EVERY = 11, PASS_TAKES = 2.6;
const NOTCH_EVERY = 8;
const REST_FPS = 30;
const GLOW = 8;               // the glow canvas is this many times smaller

function spring(x) { return { x, v: 0, target: x }; }
function step(s, dt, k) {
  const a = -k * k * (s.x - s.target) - 2 * k * s.v;
  s.v += a * dt; s.x += s.v * dt;
}

// The canvas for a logo `h` px tall: the picture's box, plus room all round for the glow and the thickness.
export function heroLayout(h) {
  const k = (PICTURE.aspect * h) / PICTURE.size;
  const pad = Math.round(h * 0.55);
  return {
    h, pad,
    width: Math.round(PICTURE.aspect * h + pad * 2), height: Math.round(h + pad * 2),
    s: PICTURE.scale * k,
    ox: pad + PICTURE.x * k,
    oy: pad + PICTURE.y * k - (PICTURE.aspect * h - h) / 2,
  };
}

export function createHeroMark(canvas, { height, onLive = () => {} } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { resize() {}, destroy() {} };
  // the blue is the dark one of the four: its edge and glow are given a little more
  const GAIN = { v: 1.3, star: 0.9, r: 0.95, a: 1 };
  const letters = MARK_LIT.map((l, i) => ({ ...l, i, path: new Path2D(l.d), ph: i * 1.9, gain: GAIN[l.id] || 1 }));
  const star = letters.find((l) => l.id === 'star');

  const glowA = document.createElement('canvas'), glowB = document.createElement('canvas');
  const ga = glowA.getContext('2d'), gb = glowB.getContext('2d');
  const canBlur = 'filter' in gb;

  let L = heroLayout(height), dpr = 1;
  function resize(h) {
    if (h) L = heroLayout(h);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(L.width * dpr); canvas.height = Math.round(L.height * dpr);
    canvas.style.width = `${L.width}px`; canvas.style.height = `${L.height}px`;
    canvas.style.left = `${-L.pad}px`; canvas.style.top = `${-L.pad}px`;
    glowA.width = glowB.width = Math.ceil(L.width / GLOW); glowA.height = glowB.height = Math.ceil(L.height / GLOW);
  }

  // ── state ────────────────────────────────────────────────────────────────────────────────────────────────────────
  let t = 0, age = 0;
  const turn = spring(0);                    // the asterisk, radians
  const ptr = spring(0);                     // how much the pointer is the light, 0..1
  const px = spring(CX), py = spring(-80);
  let pointerOn = false, overStar = false, lastNotch = 0, nextNotch = 5, nextPass = 0.5, pass = -1;
  let tilt = '';

  function notch(n = 1) { turn.target += NOTCH * n; lastNotch = t; nextNotch = t + NOTCH_EVERY; wake(); }
  // a click on the page: one full turn (never more than two queued, however fast the clicks come)
  function spin() {
    if (turn.target - turn.x > TAU * 1.2) return;
    turn.target += TAU; lastNotch = t; nextNotch = t + NOTCH_EVERY; wake();
  }

  // wordmark units -> canvas pixels, moved by (mx, my) units; the asterisk also turns about its centre
  function place(c, k, l, mx = 0, my = 0) {
    c.setTransform(L.s * k, 0, 0, L.s * k, (L.ox + mx * L.s) * k, (L.oy + my * L.s) * k);
    if (l === star && turn.x) { const [cx, cy] = l.centre; c.translate(cx, cy); c.rotate(turn.x); c.translate(-cx, -cy); }
  }

  function draw() {
    const k = dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // the light: overhead and drifting, or the pointer
    const rx = CX + Math.cos(t * 0.3) * 170, ry = -95 + Math.sin(t * 0.41) * 30;
    const lx = rx + (px.x - rx) * ptr.x, ly = ry + (py.x - ry) * ptr.x;
    let nx = (lx - CX) / 300, ny = (ly - CY) / 190;
    const nl = Math.hypot(nx, ny);
    if (nl > 1) { nx /= nl; ny /= nl; }
    const rise = 1 - Math.pow(1 - clamp((age - 0.15) / RISE, 0, 1), 3);
    const D = DEPTH * rise;
    // the thickness trails away from the light; there is always some of it underneath
    const dx = (-nx * 0.9 + 0.06) * D, dy = (-ny * 0.34 + 0.6) * D;
    const passX = pass >= 0 ? -90 + (MARK_W + 180) * (pass / PASS_TAKES) : null;

    const lit = letters.map((l) => {
      const breath = 0.5 + 0.5 * Math.sin(t * 0.6 + l.ph);
      const near = ptr.x * (1 - smooth(20, 210, Math.hypot(px.x - l.centre[0], (py.x - l.centre[1]) * 0.85)));
      const crossed = passX == null ? 0 : 1 - smooth(0, 80, Math.abs(passX - l.centre[0]));
      return { breath, near, crossed };
    });

    // 1 · the glow, under everything
    ga.setTransform(1, 0, 0, 1, 0, 0); ga.clearRect(0, 0, glowA.width, glowA.height);
    letters.forEach((l, i) => {
      place(ga, 1 / GLOW, l, dx * 0.5, dy * 0.5);
      ga.fillStyle = rgba(toward(l.rgb, 0.1), rise * l.gain * (0.42 + 0.1 * lit[i].breath + 0.3 * lit[i].near + 0.25 * lit[i].crossed));
      ga.fill(l.path);
    });
    gb.setTransform(1, 0, 0, 1, 0, 0); gb.clearRect(0, 0, glowB.width, glowB.height);
    if (canBlur) gb.filter = `blur(${Math.max(2, L.s * 2.1).toFixed(1)}px)`;
    gb.drawImage(glowA, 0, 0);
    ctx.globalAlpha = canBlur ? 0.9 : 0.4;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(glowB, 0, 0, glowB.width, glowB.height, 0, 0, glowB.width * GLOW * k, glowB.height * GLOW * k);
    ctx.globalAlpha = 1;

    // 2 · the thickness, back to front
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) * L.s * k / 1.1));
    if (D > 0.05) {
      letters.forEach((l) => {
        for (let i = steps; i >= 1; i -= 1) {
          const f = i / steps;
          place(ctx, k, l, dx * f, dy * f);
          // the sides: its own colour in shade, darker the further back
          ctx.fillStyle = rgba(dim(l.rgb, 0.3 + 0.38 * (1 - f)), 1);
          ctx.fill(l.path);
        }
      });
    }

    // 3 · the faces
    letters.forEach((l, i) => {
      const [x0, y0, x1, y1] = l.box;
      const [cx, cy] = l.centre;
      const pad = 16;
      const bx = x0 - pad, by = y0 - pad, bw = x1 - x0 + pad * 2, bh = y1 - y0 + pad * 2;
      ctx.save();
      place(ctx, k, l);
      ctx.fillStyle = rgba(l.rgb, 1);
      ctx.fill(l.path);
      ctx.clip(l.path);
      ctx.setTransform(L.s * k, 0, 0, L.s * k, L.ox * k, L.oy * k);
      // lighter towards the top, a touch darker at the foot
      let g = ctx.createLinearGradient(0, y0, 0, y1);
      g.addColorStop(0, `rgba(255,255,255,${(0.16 * rise).toFixed(3)})`);
      g.addColorStop(0.5, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(0,0,0,0)');
      g.addColorStop(1, `rgba(0,0,0,${(0.2 * rise).toFixed(3)})`);
      ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh);
      // the light itself, on the face
      g = ctx.createRadialGradient(lx, ly, 0, lx, ly, 210);
      const sheen = rise * (0.07 + 0.15 * ptr.x);
      g.addColorStop(0, `rgba(255,255,255,${sheen.toFixed(3)})`);
      g.addColorStop(0.45, `rgba(255,255,255,${(sheen * 0.35).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh);
      // the pass of light
      if (passX != null) {
        g = ctx.createLinearGradient(passX - 46, 0, passX + 46, 30);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, 'rgba(255,255,255,0.5)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(bx, by, bw, bh);
      }

      // the edge: the inside half of a line on the outline, bright on the side the light is on
      place(ctx, k, l);
      let ux = lx - cx, uy = ly - cy;
      const ul = Math.hypot(ux, uy) || 1;
      const sure = smooth(8, 60, ul);                  // right over the letter there is no "side": light it from above
      ux = (ux / ul) * sure; uy = (uy / ul) * sure - (1 - sure);
      if (l === star && turn.x) {
        const c = Math.cos(-turn.x), s = Math.sin(-turn.x);
        [ux, uy] = [ux * c - uy * s, ux * s + uy * c];
      }
      const R = Math.hypot(x1 - x0, y1 - y0) * 0.5;
      ctx.lineWidth = 3.4 / L.s + 1.6; ctx.lineJoin = 'round';
      g = ctx.createLinearGradient(cx + ux * R, cy + uy * R, cx - ux * R, cy - uy * R);
      const e = rise * l.gain * (0.8 + 0.2 * lit[i].breath);
      g.addColorStop(0, rgba(toward(l.rgb, 0.92), 0.95 * e));
      g.addColorStop(0.38, rgba(toward(l.rgb, 0.6), 0.5 * e));
      g.addColorStop(0.7, rgba(toward(l.rgb, 0.3), 0.14 * e));
      g.addColorStop(1, rgba(dim(l.rgb, 0.4), 0.3 * rise));
      ctx.strokeStyle = g; ctx.stroke(l.path);
      if (ptr.x > 0.01) {
        let qx = px.x, qy = py.x;
        if (l === star && turn.x) {
          const ex = px.x - cx, ey = py.x - cy, c = Math.cos(-turn.x), s = Math.sin(-turn.x);
          qx = cx + ex * c - ey * s; qy = cy + ex * s + ey * c;
        }
        g = ctx.createRadialGradient(qx, qy, 0, qx, qy, 70);
        g.addColorStop(0, `rgba(255,255,255,${(0.9 * ptr.x * rise).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = g; ctx.stroke(l.path);
      }
      ctx.restore();
    });

    // the whole thing leans towards the light, a few degrees
    const next = `perspective(1100px) rotateX(${(-ny * 5 * rise).toFixed(2)}deg) rotateY(${(nx * 7 * rise).toFixed(2)}deg)`;
    if (next !== tilt) { tilt = next; canvas.style.transform = next; }
  }

  // ── the clock ────────────────────────────────────────────────────────────────────────────────────────────────────
  function advance(dt) {
    t += dt; age += dt;
    ptr.target = pointerOn ? 1 : 0;
    step(ptr, dt, 4.5); step(px, dt, 7); step(py, dt, 7); step(turn, dt, 5);
    if (age > 0.3) {
      if (pass < 0 && t >= nextPass) pass = 0;
      if (pass >= 0) { pass += dt; if (pass > PASS_TAKES) { pass = -1; nextPass = t + PASS_EVERY; } }
      if (t >= nextNotch && !overStar) notch();
    }
  }
  const busy = () => age < RISE + 0.4 || pointerOn || ptr.x > 0.01 || pass >= 0
    || Math.abs(turn.target - turn.x) > 0.002 || Math.abs(turn.v) > 0.002;

  let raf = 0, last = 0, drawnAt = 0, visible = false, alive = true, live = false;
  function tick(now) {
    raf = 0;
    if (!alive) return;
    if (!visible || document.hidden) { last = 0; return; }
    raf = requestAnimationFrame(tick);
    if (!last) { last = now; return; }
    if (!busy() && now - drawnAt < 1000 / REST_FPS - 2) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now; drawnAt = now;
    advance(dt);
    draw();
    if (!live) { live = true; onLive(); }
  }
  function wake() { if (alive && !raf && visible && !document.hidden) raf = requestAnimationFrame(tick); }

  // ── input ────────────────────────────────────────────────────────────────────────────────────────────────────────
  function onMove(e) {
    if (!visible || e.pointerType === 'touch') return;
    const r = canvas.getBoundingClientRect();
    const ux = (e.clientX - r.left - L.ox) / L.s, uy = (e.clientY - r.top - L.oy) / L.s;
    if (!pointerOn && ptr.x < 0.05) { px.x = ux; py.x = uy; px.v = py.v = 0; }
    pointerOn = true;
    px.target = ux; py.target = uy;
    const on = Math.hypot(ux - star.centre[0], uy - star.centre[1]) < 50;
    if (on && !overStar && t - lastNotch > 0.7 && age > RISE) notch();
    overStar = on;
    wake();
  }
  function onLeave() { pointerOn = false; overStar = false; wake(); }
  window.addEventListener('pointermove', onMove, { passive: true });
  document.documentElement.addEventListener('pointerleave', onLeave);
  const onVis = () => { if (!document.hidden) wake(); };
  document.addEventListener('visibilitychange', onVis);
  const io = new IntersectionObserver((entries) => { for (const e of entries) visible = e.isIntersecting; wake(); });
  io.observe(canvas);
  resize();

  return {
    resize(h) { if (Math.abs(h - L.h) < 0.5) return; resize(h); draw(); wake(); },
    spin,
    // for looking at it frame by frame (?markdebug): stop the clock, step it by hand
    debug: {
      freeze() { alive = false; if (raf) cancelAnimationFrame(raf); raf = 0; if (!live) { live = true; onLive(); } },
      step(dt, n = 1) { for (let i = 0; i < n; i += 1) advance(dt); draw(); },
      point(ux, uy) { pointerOn = true; px.x = px.target = ux; py.x = py.target = uy; },
      away() { pointerOn = false; },
      restart() { age = 0; t = 0; pass = -1; nextPass = 0.5; nextNotch = 5; },
      get state() { return { t, age, turn: turn.x, ptr: ptr.x, pass, L }; },
    },
    destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      io.disconnect();
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVis);
    },
  };
}

// One loose asterisk, drawn once as a small solid object (same shading as the wordmark's) for the hero's background.
// `soft` is how far out of focus it is, in px. Returns a canvas `size` px square (CSS), with room for its glow.
export function starSprite(size, rgb, soft = 0) {
  const star = MARK_LETTERS.find((l) => l.id === 'star');
  const [x0, y0, x1, y1] = star.box;
  const [cx, cy] = star.centre;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.round(size * dpr);
  canvas.style.width = canvas.style.height = `${size}px`;
  const c = canvas.getContext('2d');
  if (!c) return canvas;
  const span = Math.max(x1 - x0, y1 - y0);
  const s = (size * 0.56 * dpr) / span;                // the rest of the square is glow and thickness
  const path = new Path2D(star.d);
  const at = (mx, my) => c.setTransform(s, 0, 0, s, canvas.width / 2 - (cx - mx) * s, canvas.height / 2 - (cy - my) * s);
  const depth = span * 0.1, dx = depth * 0.3, dy = depth * 0.95;
  if (soft && 'filter' in c) c.filter = `blur(${(soft * dpr).toFixed(1)}px)`;
  // glow
  c.save();
  c.shadowColor = rgba(toward(rgb, 0.1), 0.55); c.shadowBlur = size * 0.16 * dpr;
  at(dx * 0.5, dy * 0.5); c.fillStyle = rgba(dim(rgb, 0.5), 1); c.fill(path);
  c.restore();
  if (soft && 'filter' in c) c.filter = `blur(${(soft * dpr).toFixed(1)}px)`;
  // thickness
  const steps = Math.max(2, Math.ceil(depth * s / 1.1));
  for (let i = steps; i >= 1; i -= 1) {
    const f = i / steps;
    at(dx * f, dy * f);
    c.fillStyle = rgba(dim(rgb, 0.3 + 0.38 * (1 - f)), 1);
    c.fill(path);
  }
  // face and its lit edge
  at(0, 0);
  c.fillStyle = rgba(rgb, 1); c.fill(path);
  c.save();
  c.clip(path);
  let g = c.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, 'rgba(255,255,255,0.2)'); g.addColorStop(0.5, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.22)');
  c.fillStyle = g; c.fillRect(x0 - 20, y0 - 20, x1 - x0 + 40, y1 - y0 + 40);
  c.lineWidth = 3.4 / (s / dpr) / dpr + 2; c.lineJoin = 'round';
  g = c.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, rgba(toward(rgb, 0.92), 0.95));
  g.addColorStop(0.45, rgba(toward(rgb, 0.55), 0.4));
  g.addColorStop(1, rgba(dim(rgb, 0.4), 0.3));
  c.strokeStyle = g; c.stroke(path);
  c.restore();
  return canvas;
}

export const STAR_COLOURS = Object.fromEntries(MARK_LETTERS.map((l) => [l.id, l.rgb]));
