// The hub cat's adaptive quality (docs/hubcat/VORA-CAT-ARCADE-PLAN.md §6.9), as a clock the engine feeds each drawn
// frame. A second with most frames late is a slow second; two in a row step quality down one level; the engine acts on
// the level (and past the last one hands the page back).
//
// What it must NOT read as a slow device (each of these once removed the cat from a fast one):
//   - the cat's own nap, which draws at 20 fps on purpose: the engine calls rest() for those frames instead of frame()
//   - a 120 Hz screen the browser has dropped to 60 (low power, a second display, an unfocused window): a frame is late
//     only if it is BOTH 40% longer than the screen's best AND slower than 40 fps
//   - the first frame after the loop was paused (hidden tab, off screen): rest() starts the window again
//   - a second with an unrelated long task in it (longTask(), from the engine's PerformanceObserver)

export const SLOW_FRAME_MS = 25;   // 40 fps: no frame faster than this is ever late
export const STRIKES = 2;          // slow seconds in a row before a step

export function createPacer(onStep = () => {}) {
  let windowStart = 0, frames = 0, late = 0, long = false, strikes = 0, best = 1e9, quality = 0;
  return {
    get quality() { return quality; },
    longTask() { long = true; },
    rest() { windowStart = 0; strikes = 0; },
    // now: the frame's timestamp (ms); interval: ms since the frame drawn before it
    frame(now, interval) {
      if (interval > 4 && interval < best) best = interval;
      if (!windowStart) { windowStart = now; frames = late = 0; long = false; return; }
      frames++;
      if (interval > Math.max(best * 1.4, SLOW_FRAME_MS)) late++;
      if (now - windowStart < 1000) return;
      const slow = !long && frames >= 4 && late / frames > 0.5;
      windowStart = now; frames = late = 0; long = false;
      if (!slow) { strikes = 0; return; }
      if (++strikes < STRIKES) return;
      strikes = 0;
      quality += 1;
      onStep(quality);
    },
  };
}
