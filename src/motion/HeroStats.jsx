// The hero's numbers, kept out of the way of its words: four quiet figures standing at the sides of the page, two a
// side and at different heights, in white only. On a phone they sit under the button, stepped left and right. They
// count up once as the page arrives; a device that asks for less motion gets them already standing.
// (2026-12-08: first built as one coloured strip of glass under the button. James: less noticeable, no colours, at
// the sides, so the eye stays on the headline and the button.)
import React, { useEffect, useState } from 'react';

// James's own figures, 2026-12-08. The record month is September 2026 (the belt and the Stats tab say the same).
export const HERO_NUMBERS = [
  { to: 15, unit: 'M', label: 'followers across our fleet', at: 'l1' },
  { to: 2.5, unit: 'B', label: 'views in our record month', at: 'r1' },
  { to: 1.6, unit: 'B', label: 'views a month, on average', at: 'l2' },
  { to: 80, unit: '+', label: 'people using AI to go viral', at: 'r2' },
];
export const HERO_LINE = 'Full organic social media specialization';

const CSS = `
.vnum { position: absolute; inset: 0; pointer-events: none; animation: vnumIn 1.1s cubic-bezier(0.22,1,0.36,1) 0.9s both; }
@keyframes vnumIn { from { opacity: 0; } to { opacity: 1; } }
.vnum-it { position: absolute; width: 168px; }
.vnum-it::before { content: ''; display: block; width: 22px; height: 1px; margin-bottom: 12px; background: rgba(255,255,255,0.28); }
.vnum-fig { font-family: 'Switzer', 'Inter', system-ui, sans-serif; font-weight: 500; font-size: clamp(24px, 2.1vw, 30px);
  line-height: 1; letter-spacing: -0.035em; color: rgba(255,255,255,0.86); font-variant-numeric: tabular-nums; white-space: nowrap; }
.vnum-unit { margin-left: 1px; color: rgba(255,255,255,0.5); }
.vnum-label { margin-top: 7px; font-family: 'Switzer', 'Inter', system-ui, sans-serif; font-weight: 400; font-size: 12.5px;
  line-height: 1.35; letter-spacing: -0.003em; color: rgba(255,255,255,0.42); }
.vnum-l1 { left: clamp(28px, 6.5vw, 128px); top: 30%; }
.vnum-l2 { left: clamp(56px, 10vw, 196px); top: 55%; }
.vnum-r1 { right: clamp(56px, 10vw, 196px); top: 38%; }
.vnum-r2 { right: clamp(28px, 6.5vw, 128px); top: 63%; }
.vnum-r1, .vnum-r2 { text-align: right; }
.vnum-r1::before, .vnum-r2::before { margin-left: auto; }
@media (max-width: 1020px) {
  .vnum { position: static; width: 100%; max-width: 360px; margin: 30px auto 0; padding-bottom: 20px; display: grid; grid-template-columns: 1fr 1fr; gap: 20px 12px; }
  .vnum-it { position: static; width: auto; }
  .vnum-it::before { width: 16px; margin-bottom: 9px; }
  .vnum-r1, .vnum-r2 { transform: translateY(20px); }
  .vnum-fig { font-size: 22px; }
  .vnum-label { font-size: 11.5px; margin-top: 5px; }
}
@media (prefers-reduced-motion: reduce) { .vnum { animation: none; } }
`;

const show = (n, to) => (Number.isInteger(to) ? Math.round(n).toString() : n.toFixed(1));

export default function HeroStats({ still = false }) {
  const [k, setK] = useState(still ? 1 : 0);
  useEffect(() => {
    if (still) return undefined;
    // ?markdebug: the count is set by hand (window.__stats(0..1)) so it can be recorded frame by frame
    try { if (new URLSearchParams(window.location.search).get('markdebug') !== null) window.__stats = setK; } catch { /* no query */ }
    let raf = 0, t0 = 0;
    const tick = (now) => {
      if (!t0) t0 = now;
      const p = Math.min(1, Math.max(0, (now - t0 - 1000) / 1500));
      setK(1 - (1 - p) ** 4);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [still]);
  return (
    <div className="vnum">
      <style>{CSS}</style>
      {HERO_NUMBERS.map((n) => (
        <div key={n.label} className={`vnum-it vnum-${n.at}`} data-fx-quiet>
          <div className="vnum-fig" aria-label={`${n.to}${n.unit}`}>
            {show(n.to * k, n.to)}<span className="vnum-unit">{n.unit}</span>
          </div>
          <div className="vnum-label">{n.label}</div>
        </div>
      ))}
    </div>
  );
}
