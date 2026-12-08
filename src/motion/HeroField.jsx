// The hero's background: black, with a field of fine white dots that lights up around the pointer. Plain CSS, so it
// is there on the first paint; on a device that asks for less motion nothing follows the pointer. On the others a
// canvas on the same grid (heroFx.js, fetched after the page is up) trickles the logo's letters down the dots and sends
// a ring through them when the hero is clicked (the page's `vora:hero-click`).
import React, { useEffect, useRef } from 'react';

const CSS = `
.vfield { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
.vfield-dots, .vfield-lit { position: absolute; inset: 0; background-size: 30px 30px; background-position: 50% 0; }
.vfield-dots { background-image: radial-gradient(circle, rgba(255,255,255,0.16) 0, rgba(255,255,255,0.16) 0.9px, transparent 1.5px);
  -webkit-mask-image: radial-gradient(ellipse 66% 62% at 50% 44%, #000 0%, rgba(0,0,0,0.5) 45%, transparent 82%);
  mask-image: radial-gradient(ellipse 66% 62% at 50% 44%, #000 0%, rgba(0,0,0,0.5) 45%, transparent 82%); }
.vfield-lit { background-image: radial-gradient(circle, rgba(255,255,255,0.75) 0, rgba(255,255,255,0.75) 1px, transparent 1.7px);
  opacity: 0; transition: opacity 0.5s ease;
  -webkit-mask-image: radial-gradient(230px circle at var(--mx, 50%) var(--my, 50%), #000 0%, rgba(0,0,0,0.35) 45%, transparent 100%);
  mask-image: radial-gradient(230px circle at var(--mx, 50%) var(--my, 50%), #000 0%, rgba(0,0,0,0.35) 45%, transparent 100%); }
.vfield.is-lit .vfield-lit { opacity: 1; }
.vfield-fx { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; }
@media (prefers-reduced-motion: reduce) { .vfield-lit { transition: none; } }
`;

const query = (key) => { try { return new URLSearchParams(window.location.search).get(key); } catch { return null; } };

export default function HeroField({ still = false, phone = false }) {
  const ref = useRef(null);
  const fxRef = useRef(null);
  useEffect(() => {
    const el = ref.current, canvas = fxRef.current;
    if (!el || !canvas || still) return undefined;
    let fx = null, gone = false;
    import('./heroFx.js').then(({ createHeroFx }) => {
      if (gone) return;
      fx = createHeroFx(canvas, el, { phone });
      if (query('markdebug') !== null) window.__fx = fx;
    }).catch(() => {});
    const onClick = (e) => {
      const r = el.getBoundingClientRect();
      fx?.ripple(e.detail.x - r.left, e.detail.y - r.top);
    };
    window.addEventListener('vora:hero-click', onClick);
    return () => { gone = true; window.removeEventListener('vora:hero-click', onClick); fx?.destroy(); };
  }, [still, phone]);
  useEffect(() => {
    const el = ref.current;
    if (!el || still) return undefined;
    let raf = 0, x = 0, y = 0;
    const apply = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const on = y >= r.top && y <= r.bottom;
      el.classList.toggle('is-lit', on);
      if (on) { el.style.setProperty('--mx', `${(x - r.left).toFixed(0)}px`); el.style.setProperty('--my', `${(y - r.top).toFixed(0)}px`); }
    };
    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      x = e.clientX; y = e.clientY;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    const onLeave = () => el.classList.remove('is-lit');
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      cancelAnimationFrame(raf);
    };
  }, [still]);
  return (
    <div ref={ref} className="vfield" aria-hidden="true">
      <style>{CSS}</style>
      <div className="vfield-dots" />
      {!still && <div className="vfield-lit" />}
      {!still && <canvas ref={fxRef} className="vfield-fx" />}
    </div>
  );
}
