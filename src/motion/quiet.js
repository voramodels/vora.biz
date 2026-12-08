// A visitor who gets the page without its moving parts: reduced motion asked for, Data Saver, a 2G or 3G connection,
// 2 GB of memory or less, or two cores or fewer (the same test the portal's cat uses, src/cat3d/tier.js). The footer's
// wordmark is drawn once, the roll of platforms stands still, and the cat is never fetched.
import { skipCat } from '../cat3d/tier.js';

export const reducedMotion = () => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

export function quietDevice() {
  if (typeof window === 'undefined') return true;
  try {
    const forced = new URLSearchParams(window.location.search).get('motion');
    if (forced === 'off') return true;
    if (forced === 'on') return false;
  } catch { /* no query: decide by the device */ }
  return reducedMotion() || skipCat();
}
