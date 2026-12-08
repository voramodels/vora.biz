// What moves in the hero's dot field (HeroField.jsx lays the dots themselves in CSS; this canvas sits on the same grid):
//
//   trickle   now and then the four letters of the logo, v ✱ r a, run down a column of dots one after another: each dot
//             on the way becomes a small letter for a moment and fades back. A few at a time, faint, and fainter still
//             behind the words of the page ([data-fx-quiet]).
//   ripple    a click anywhere on the hero is answered a beat later, and not quite where it landed: a small ripple
//             opens beside the click, then a second and a third skip on from it, each a little smaller. A ripple is
//             a soft ring moving out through a few dots; some of the dots it passes turn into a letter of the logo,
//             landing with a small bounce, and no two ripples take the same dots. Slow, and gone in three seconds.
//             All of it is white, like the dots: a click brings up no colour (James, 2026-12-08: "the Vora lettering
//             that pops up is fine, but the colors, not"; for a day each ripple had a glow and letters in the
//             logo's colours).
//             (Before 2026-12-08 a click sent one wide ring through the dots, then for a day a cross of letters from
//             the clicked dot; ring() below is the first, kept, not wired.)
//
// On a phone both are turned far down (James, 2026-12-08: "there are these logos everywhere, and the animation for
// tapping around is a little bit much on the mobile interface … more sleek and less obstructive"). The field there is
// thirteen dots wide, so a run of letters is always beside the words and a ripple covers half the screen. So: one
// short faint run at a time with a long rest between, none for the first seconds, and a tap is answered by a single
// small ripple. On a phone no letter ever lands on the logo, the words or the button.
//
// Loaded only on a device that takes motion; nothing runs while the hero is off screen.
import { MARK_LETTERS } from './wordmark.js';

const CELL = 30;            // the dot grid, the same numbers as HeroField's CSS
const TOP = 15;
const SIZE = 0.1;           // wordmark units -> px: letters about 11 px tall
const LIFE = 1.15;          // seconds a letter takes to fade
const MAX_PIXELS = 4.2e6;
const WAVE = 0.17;          // seconds a click's ripple takes to cross one dot of the grid
const SPARK_LIFE = 1.95;    // seconds each of its letters stays
const BLOOM_LIFE = 2.7;     // seconds one ripple lasts, glow and all
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lighten = (c, f) => c.map((v) => Math.round(v + (255 - v) * f));

export function createHeroFx(canvas, root, { phone = false } = {}) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { ripple() {}, destroy() {} };
  const glyphs = MARK_LETTERS.map((l) => ({ path: new Path2D(l.d), centre: l.centre, rgb: lighten(l.rgb, 0.38).join(',') }));
  const maxDrops = phone ? 1 : 6;
  const hops = phone ? 1 : 3;    // ripples a click sets off
  const sparkLife = phone ? 1.35 : SPARK_LIFE;
  const trickleGain = phone ? 0.55 : 1;

  let W = 0, H = 0, dpr = 1, x0 = 0, cols = 0, rows = 0, zones = [];
  function measureZones() {
    const r = root.getBoundingClientRect();
    zones = [...(root.parentElement?.querySelectorAll('[data-fx-quiet]') || [])].map((el) => {
      const b = el.getBoundingClientRect();
      return [b.left - r.left - 16, b.top - r.top - 16, b.right - r.left + 16, b.bottom - r.top + 16];
    });
  }
  function layout() {
    const r = root.getBoundingClientRect();
    W = r.width; H = r.height;
    if (!W || !H) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (W * H * dpr * dpr > MAX_PIXELS) dpr = Math.sqrt(MAX_PIXELS / (W * H));
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    x0 = (W / 2) % CELL;
    cols = Math.floor((W - x0) / CELL) + 1; rows = Math.floor((H - TOP) / CELL) + 1;
    measureZones();
    dirty = true;
  }
  // how much of the dot field is there at this point (HeroField's mask: an ellipse 66% x 62% at 50% 44%)
  function field(x, y) {
    const d = Math.hypot((x - W * 0.5) / (W * 0.66), (y - H * 0.44) / (H * 0.62));
    if (d < 0.45) return 1 - 0.5 * (d / 0.45);
    if (d < 0.82) return 0.5 * (1 - (d - 0.45) / 0.37);
    return 0;
  }
  const quietAt = (x, y) => zones.some((z) => x > z[0] && x < z[2] && y > z[1] && y < z[3]);

  // ── state ────────────────────────────────────────────────────────────────────────────────────────────────────────
  let t = 0, nextDrop = phone ? 6 : 1.8, nextZones = 2, dirty = false;
  const drops = [];        // { col, row, left, every, due, li }
  const cells = [];        // { x, y, born, li, gain }
  const rings = [];        // { x, y, born, reach, takes }
  let sparks = [];         // the letters of a click's ripples: { x, y, born, li, gain }
  let blooms = [];         // the ripples themselves: { x, y, c, r, born, R, gain, li }

  function spawn() {
    if (!cols || drops.length >= maxDrops) return;
    for (let tries = 0; tries < 6; tries += 1) {
      const col = Math.floor(Math.random() * cols);
      if (drops.some((d) => Math.abs(d.col - col) < 3)) continue;
      const row = Math.floor(Math.random() * rows * 0.62);
      if (field(x0 + col * CELL, TOP + row * CELL) < 0.12) continue;
      const left = phone ? 4 + Math.floor(Math.random() * 3) : 6 + Math.floor(Math.random() * 8);
      drops.push({ col, row, left, every: 0.085 + Math.random() * 0.05, due: t, li: Math.floor(Math.random() * 4) });
      return;
    }
  }
  function ripple(x, y) {
    if (!W || !cols) return;
    if (sparks.length > 220) sparks = sparks.slice(-150);
    if (blooms.length > 9) blooms = blooms.slice(-6);
    let c = (x - x0) / CELL, r = (y - TOP) / CELL;
    let at = t + 0.14, dir = Math.random() * TAU;
    for (let h = 0; h < hops; h += 1) {
      // the first opens beside the click, never on it; each of the others skips on from the one before
      const far = h === 0 ? (phone ? 0.7 + Math.random() * 0.7 : 0.9 + Math.random() * 1.1) : 2.7 + Math.random() * 2.1;
      if (h > 0) dir += (Math.random() - 0.5) * 1.9;
      let nc = c + Math.cos(dir) * far, nr = r + Math.sin(dir) * far;
      if (nc < 1 || nc > cols - 2) { dir = Math.PI - dir; nc = c + Math.cos(dir) * far; }
      if (nr < 1 || nr > rows - 2) { dir = -dir; nr = r + Math.sin(dir) * far; }
      c = clamp(nc, 0, cols - 1); r = clamp(nr, 0, rows - 1);
      if (phone) bloom(Math.round(c), Math.round(r), at, 1.5, 0.62, Math.floor(Math.random() * 4));
      else bloom(Math.round(c), Math.round(r), at, h === 0 ? 2.7 : 2.2 - 0.3 * (h - 1), 1 - 0.2 * h, (h + 1) % 4);
      at += 0.36 + Math.random() * 0.24;
    }
    wake();
  }
  function bloom(c0, r0, at, R, gain, li0) {
    const px0 = x0 + c0 * CELL, py0 = TOP + r0 * CELL;
    blooms.push({ x: px0, y: py0, c: c0, r: r0, born: at, R, gain: gain * (quietAt(px0, py0) ? 0.5 : 1), li: li0 });
    const n = Math.ceil(R);
    for (let dc = -n; dc <= n; dc += 1) {
      for (let dr = -n; dr <= n; dr += 1) {
        const d = Math.hypot(dc, dr);
        if (d > R + 0.25) continue;
        const c = c0 + dc, r = r0 + dr;
        if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
        // not every dot answers, and fewer the further out: each ripple is its own shape
        if (d > 0 && Math.random() < 0.22 + 0.5 * (d / R)) continue;
        const px = x0 + c * CELL, py = TOP + r * CELL;
        if (phone && quietAt(px, py)) continue;
        sparks.push({ x: px, y: py, born: at + d * WAVE + Math.random() * 0.07, li: (((li0 + dc + 2 * dr) % 4) + 4) % 4,
          gain: gain * (1 - d / (R + 1.7)) ** 0.85 * (quietAt(px, py) ? 0.42 : 1) });
      }
    }
  }
  function ring(x, y) {
    if (!W) return;
    const reach = Math.min(1300, Math.max(Math.hypot(x, y), Math.hypot(W - x, y), Math.hypot(x, H - y), Math.hypot(W - x, H - y)));
    if (rings.length > 3) rings.shift();
    rings.push({ x, y, born: t, reach, takes: 1.25 + reach / 1300 * 0.6 });
    wake();
  }

  function advance(dt) {
    t += dt;
    if (t >= nextZones) { nextZones = t + 2; measureZones(); }
    if (t >= nextDrop) { nextDrop = t + (phone ? 3 + Math.random() * 2.5 : 0.45 + Math.random() * 0.6); spawn(); }
    for (let i = drops.length - 1; i >= 0; i -= 1) {
      const d = drops[i];
      while (t >= d.due && d.left > 0) {
        const x = x0 + d.col * CELL, y = TOP + d.row * CELL;
        const f = field(x, y);
        const quiet = quietAt(x, y);
        if (d.row < rows && f > 0.06 && !(phone && quiet)) cells.push({ x, y, born: d.due, li: d.li, gain: clamp(f * 1.5, 0, 1) * (quiet ? 0.16 : 1) * trickleGain });
        d.row += 1; d.li = (d.li + 1) % 4; d.left -= 1; d.due += d.every;
      }
      if (d.left <= 0 || d.row >= rows) drops.splice(i, 1);
    }
    while (cells.length && t - cells[0].born > LIFE) cells.shift();
    for (let i = rings.length - 1; i >= 0; i -= 1) if (t - rings[i].born > rings[i].takes) rings.splice(i, 1);
    if (sparks.length) sparks = sparks.filter((sp) => t - sp.born < sparkLife);
    if (blooms.length) blooms = blooms.filter((b) => t - b.born < BLOOM_LIFE);
  }

  const BUCKETS = 7;
  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    dirty = cells.length > 0 || rings.length > 0 || sparks.length > 0 || blooms.length > 0;
    // the ring: every dot it is passing swells and brightens, most at the crest
    if (rings.length) {
      const paths = Array.from({ length: BUCKETS }, () => null);
      for (let c = 0; c < cols; c += 1) {
        const x = x0 + c * CELL;
        for (let r = 0; r < rows; r += 1) {
          const y = TOP + r * CELL;
          let amp = 0;
          for (const g of rings) {
            const p = (t - g.born) / g.takes;
            const rad = g.reach * (1 - (1 - p) ** 2.2);
            const q = (Math.hypot(x - g.x, y - g.y) - rad) / (78 + 80 * p);
            if (q > -1 && q < 1) amp = Math.max(amp, (Math.cos(q * Math.PI) + 1) / 2 * (1 - p) ** 1.1);
          }
          if (amp < 0.04) continue;
          amp *= 0.5 + 0.5 * field(x, y);
          const b = Math.min(BUCKETS - 1, Math.floor(amp * BUCKETS));
          const path = paths[b] || (paths[b] = new Path2D());
          const rr = 1 + (b + 1) / BUCKETS * 2.1;
          path.moveTo(x + rr, y); path.arc(x, y, rr, 0, Math.PI * 2);
        }
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (let b = 0; b < BUCKETS; b += 1) {
        if (!paths[b]) continue;
        ctx.fillStyle = `rgba(255,255,255,${(0.1 + (b + 1) / BUCKETS * 0.8).toFixed(3)})`;
        ctx.fill(paths[b]);
      }
    }
    // the letters: the newest in a run is the brightest, and near white
    for (const cell of cells) {
      const age = t - cell.born;
      const k = 1 - age / LIFE;
      if (k <= 0) continue;
      const a = cell.gain * 0.62 * k ** 1.7;
      const g = glyphs[cell.li];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = `rgba(0,0,0,${clamp(a * 5, 0, 1).toFixed(3)})`;       // the dot underneath steps aside
      ctx.beginPath(); ctx.arc(cell.x, cell.y, 3, 0, Math.PI * 2); ctx.fill();
      const s = SIZE * dpr;
      ctx.setTransform(s, 0, 0, s, cell.x * dpr - g.centre[0] * s, cell.y * dpr - g.centre[1] * s);
      ctx.fillStyle = `rgba(${g.rgb},${a.toFixed(3)})`;
      ctx.fill(g.path);
      if (age < 0.16) { ctx.fillStyle = `rgba(255,255,255,${(cell.gain * 0.5 * (1 - age / 0.16)).toFixed(3)})`; ctx.fill(g.path); }
    }
    // a click's ripples. First the ripple itself: the dots swelling as the ring passes
    for (const b of blooms) {
      const age = t - b.born;
      if (age < 0) continue;
      const reach = (b.R + 0.9) * CELL;
      const rad = reach * (1 - (1 - Math.min(1, age / (b.R * WAVE + 0.5))) ** 1.6);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.ceil(b.R) + 1, fade = (1 - Math.min(1, age / (b.R * WAVE + 0.9))) ** 1.2;
      if (fade > 0.02) {
        for (let dc = -n; dc <= n; dc += 1) {
          for (let dr = -n; dr <= n; dr += 1) {
            const c = b.c + dc, r = b.r + dr;
            if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
            const q = (Math.hypot(dc, dr) * CELL - rad) / 30;
            if (q <= -1 || q >= 1) continue;
            const amp = (Math.cos(q * Math.PI) + 1) / 2 * fade * b.gain;
            if (amp < 0.05) continue;
            ctx.fillStyle = `rgba(255,255,255,${(0.16 + amp * 0.74).toFixed(3)})`;
            ctx.beginPath(); ctx.arc(x0 + c * CELL, TOP + r * CELL, 1 + amp * 1.9, 0, TAU); ctx.fill();
          }
        }
      }
    }
    // then its letters: each lands small, springs past its size and settles, bright for a moment, then a soft white
    for (const sp of sparks) {
      const age = t - sp.born;
      if (age < 0) continue;
      const k = 1 - age / sparkLife;
      if (k <= 0) continue;
      // it stays lit for the first part of its life, then goes
      const u = clamp((age / sparkLife - 0.38) / 0.62, 0, 1);
      const a = sp.gain * Math.min(1, age / 0.09) * (1 - u * u * (3 - 2 * u));
      const g = glyphs[sp.li];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = `rgba(0,0,0,${clamp(a * 5, 0, 1).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(sp.x, sp.y, 3.4, 0, TAU); ctx.fill();
      const s = SIZE * dpr * (1 - Math.exp(-age * 9) * Math.cos(age * 15) * 0.95);
      ctx.setTransform(s, 0, 0, s, sp.x * dpr - g.centre[0] * s, sp.y * dpr - g.centre[1] * s);
      ctx.fillStyle = `rgba(255,255,255,${(a * (0.66 + 0.34 * Math.max(0, 1 - age / 0.35))).toFixed(3)})`;
      ctx.fill(g.path);
    }
  }

  // ── the clock: 30 frames a second for the letters, every frame while a ring is out ───────────────────────────────
  let raf = 0, last = 0, drawnAt = 0, visible = false, alive = true;
  function tick(now) {
    raf = 0;
    if (!alive) return;
    if (!visible || document.hidden) { last = 0; return; }
    raf = requestAnimationFrame(tick);
    if (!last) { last = now; return; }
    if (!rings.length && !sparks.length && !blooms.length && now - drawnAt < 31) return;
    const dt = Math.min(0.06, (now - last) / 1000);
    last = now; drawnAt = now;
    advance(dt);
    if (dirty || cells.length || rings.length || sparks.length || blooms.length) draw();
  }
  function wake() { if (alive && !raf && visible && !document.hidden) raf = requestAnimationFrame(tick); }

  const io = new IntersectionObserver((entries) => { for (const e of entries) visible = e.isIntersecting; wake(); });
  io.observe(root);
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : null;
  ro?.observe(root);
  const onVis = () => { if (!document.hidden) wake(); };
  document.addEventListener('visibilitychange', onVis);
  layout();

  return {
    ripple,
    ring,
    // for looking at it frame by frame (?markdebug)
    debug: {
      freeze() { alive = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      step(dt, n = 1) { for (let i = 0; i < n; i += 1) advance(dt); draw(); },
      get state() { return { t, drops: drops.length, cells: cells.length, rings: rings.length, sparks: sparks.length, blooms: blooms.length, W, H, dpr, cols, rows, zones }; },
    },
    destroy() {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      io.disconnect(); ro?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    },
  };
}
