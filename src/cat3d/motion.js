// The hub cat's motion primitives, ported from ChatDog (~/Desktop/CHATDOG/chatdog-motion/engine/holo-motion.js,
// 25 Oct 2026). Everything is frame-rate independent: springs integrate in fixed 1/240 s substeps, so the same input
// moves the same way at 60, 120 or 144 Hz and in a frame-stepped capture. ChatDog's speech envelope is left out: the
// cat does not talk.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const SUB = 1 / 240;

/** Damped spring. omega = natural frequency (rad/s), zeta = damping ratio (1 = critical). */
export class Spring {
  constructor(x = 0, omega = 8, zeta = 1) { this.x = x; this.v = 0; this.target = x; this.omega = omega; this.zeta = zeta; }
  step(dt) {
    let t = dt;
    while (t > 1e-6) {
      const h = Math.min(SUB, t);
      const a = this.omega * this.omega * (this.target - this.x) - 2 * this.zeta * this.omega * this.v;
      this.v += a * h;      // semi-implicit Euler: velocity first, then position
      this.x += this.v * h;
      t -= h;
    }
    return this.x;
  }
  snap(x) { this.x = this.target = x; this.v = 0; }
}

/** Blink scheduler: random intervals (2.4 to 6.6 s), 18% doubles; closes in 60 ms, opens in 100 ms. */
export class Blinker {
  constructor(rnd) { this.rnd = rnd; this.t = 0; this.next = 1.2 + rnd() * 2; this.start = -1; this.pending = 0; }
  trigger() { if (this.start < 0) this.start = this.t; }
  step(dt) {
    this.t += dt;
    if (this.start < 0 && this.t >= this.next) {
      this.start = this.t;
      this.pending = this.rnd() < 0.18 ? 1 : 0;   // sometimes a double blink
      this.next = this.t + 2.4 + this.rnd() * 4.2;
    }
    if (this.start < 0) return 0;
    const ph = this.t - this.start, close = 0.06, open = 0.1;
    if (ph >= close + open) {
      if (this.pending) { this.pending = 0; this.start = this.t + 0.07; } else this.start = -1;
      return 0;
    }
    if (ph < 0) return 0;
    return ph < close ? ph / close : 1 - (ph - close) / open;
  }
}

/**
 * Attention: where the cat wants to look. The pointer wins while it is moving; otherwise it looks around on its own
 * (quick eye saccade first, head follows), and back at the viewer often.
 */
export class Attention {
  constructor(rnd) {
    this.rnd = rnd;
    this.mode = 'idle';
    this.pointer = null; this.pointerT = -1e9;
    this.forced = null;
    this.wander = { x: 0, y: 0 }; this.nextWander = 0.8;
    this.t = 0;
    this.hold = 2.6;   // how long a still pointer keeps the look before the wander takes over
  }
  setPointer(x, y) { this.pointer = { x, y }; this.pointerT = this.t; }
  clearPointer() { this.pointerT = -1e9; }
  force(p) { this.forced = p; }      // p.soft: give way to a pointer that is moving
  step(dt, idleAllowed) {
    this.t += dt;
    if (this.forced && (!this.forced.soft || this.t - this.pointerT > 1.2)) return { ...this.forced, source: 'forced' };
    if (this.pointer && this.t - this.pointerT < this.hold) return { ...this.pointer, source: 'pointer' };
    if (!idleAllowed) return { x: 0, y: 0, source: 'rest' };
    if (this.t >= this.nextWander) {
      const r = this.rnd();
      if (r < 0.38) this.wander = { x: 0, y: 0.02 };                       // the viewer
      else if (this.mode === 'thinking') this.wander = { x: -0.35 - this.rnd() * 0.2, y: 0.32 + this.rnd() * 0.15 };
      else this.wander = { x: (this.rnd() - 0.5) * 1.3, y: (this.rnd() - 0.45) * 0.7 };
      this.nextWander = this.t + 1.3 + this.rnd() * 2.6;
    }
    return { ...this.wander, source: 'wander' };
  }
}
