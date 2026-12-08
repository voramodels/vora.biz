// A tile that says one thing and keeps the rest until asked: an icon and a title at rest; under the pointer (or after
// a tap, or with keyboard focus) the icon gives its place to the sentence that explains the title. Both states share
// one grid cell, so the tile is always as tall as its sentence and nothing around it moves. The benefits and the
// Operations pillars are made of these (2026-12-08, James: less explanatory text on the page). Whoever lays tiles out
// renders <style>{MORE_TILE_CSS}</style> once beside them.
import React, { useEffect, useRef, useState } from 'react';

export const MORE_TILE_CSS = `
.vtile { position: relative; display: flex; flex-direction: column; gap: 14px; padding: 16px 16px 15px; border-radius: 16px; text-align: left;
  border: 1px solid rgba(255,255,255,0.08); outline: none; cursor: default; -webkit-tap-highlight-color: transparent;
  background: linear-gradient(180deg, rgba(255,255,255,0.045), rgba(255,255,255,0.012));
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.06);
  transition: border-color 0.35s ease, background 0.35s ease, box-shadow 0.35s ease, transform 0.45s cubic-bezier(0.22,1,0.36,1); }
.vtile-top { display: grid; flex: 1; min-height: 38px; }
.vtile-ico, .vtile-text { grid-area: 1 / 1; }
.vtile-ico { align-self: start; justify-self: start; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 11px;
  background: rgba(var(--c),0.1); border: 1px solid rgba(var(--c),0.28);
  transition: opacity 0.3s ease, transform 0.45s cubic-bezier(0.22,1,0.36,1); }
.vtile-text { margin: 0; padding-right: 26px; font-family: 'Switzer', 'Inter', system-ui, sans-serif; font-size: 14px; line-height: 1.5;
  letter-spacing: -0.004em; color: rgba(255,255,255,0.8); opacity: 0; transform: translateY(8px); filter: blur(4px);
  transition: opacity 0.3s ease, transform 0.45s cubic-bezier(0.22,1,0.36,1), filter 0.35s ease; }
.vtile-title { font-family: 'Switzer', 'Inter', system-ui, sans-serif; font-weight: 600; font-size: 16.5px; line-height: 1.2;
  letter-spacing: -0.02em; color: #fff; }
.vtile-plus { position: absolute; right: 15px; top: 17px; width: 12px; height: 12px; opacity: 0.38;
  transition: opacity 0.3s ease, transform 0.5s cubic-bezier(0.22,1,0.36,1); }
.vtile-plus::before, .vtile-plus::after { content: ''; position: absolute; left: 0; top: 50%; width: 12px; height: 1.5px; margin-top: -0.75px;
  border-radius: 2px; background: #fff; transition: transform 0.5s cubic-bezier(0.22,1,0.36,1); }
.vtile-plus::after { transform: rotate(90deg); }
.vtile.is-open { border-color: rgba(var(--c),0.5); transform: translateY(-2px);
  background: linear-gradient(180deg, rgba(var(--c),0.13), rgba(var(--c),0.03));
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.1), 0 18px 40px -24px rgba(var(--c),0.75); }
.vtile.is-open .vtile-ico { opacity: 0; transform: scale(0.8); }
.vtile.is-open .vtile-text { opacity: 1; transform: none; filter: blur(0); transition-delay: 0.06s; }
.vtile.is-open .vtile-plus { opacity: 0.9; transform: rotate(180deg); }
.vtile.is-open .vtile-plus::after { transform: rotate(0deg); }
.vtile:focus-visible { border-color: rgba(var(--c),0.7); }
.vtile.is-tint { border-color: rgba(var(--c),0.3); background: linear-gradient(180deg, rgba(var(--c),0.08), rgba(var(--c),0.01)); }
.vtile.is-big { padding: 20px 20px 19px; gap: 18px; }
.vtile.is-big .vtile-ico { width: 48px; height: 48px; border-radius: 14px; }
.vtile.is-big .vtile-title { font-size: clamp(20px, 2.1vw, 25px); letter-spacing: -0.03em; }
.vtile.is-big .vtile-text { font-size: 15px; line-height: 1.55; }
/* On a phone the sentence would make every tile tall and mostly empty, so there a tile is one line (icon, title) and
   a tap opens the sentence underneath, pushing what follows down as a list does. */
@media (max-width: 760px) {
  .vtile, .vtile.is-big { display: grid; grid-template-columns: auto 1fr; grid-template-rows: auto 0fr; column-gap: 12px; row-gap: 0; align-items: center;
    padding: 13px 14px; transition: grid-template-rows 0.45s cubic-bezier(0.22,1,0.36,1), border-color 0.35s ease, background 0.35s ease; }
  .vtile-top { display: contents; }
  .vtile-ico, .vtile.is-big .vtile-ico { grid-area: 1 / 1; width: 36px; height: 36px; border-radius: 10px; }
  .vtile-title, .vtile.is-big .vtile-title { grid-area: 1 / 2; padding-right: 26px; font-size: 16px; letter-spacing: -0.02em; }
  .vtile-text, .vtile.is-big .vtile-text { grid-area: 2 / 1 / 3 / 3; min-height: 0; overflow: hidden; padding: 0; transform: none; filter: none;
    font-size: 14px; line-height: 1.5; transition: opacity 0.35s ease; }
  .vtile-text span { display: block; padding-top: 11px; }
  .vtile-plus { top: 25px; right: 16px; }
  .vtile.is-open { grid-template-rows: auto 1fr; transform: none; }
  .vtile.is-open .vtile-ico { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .vtile, .vtile-ico, .vtile-text, .vtile-plus, .vtile-plus::before, .vtile-plus::after { transition: none; }
  .vtile.is-open { transform: none; }
  .vtile-text { filter: none; }
}
`;
export default function MoreTile({ icon, title, text, rgb, tint = false, big = false, style }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const touched = useRef(false);
  // after a tap opened it, a tap anywhere else closes it
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  return (
    <div
      ref={ref}
      className={`vtile${open ? ' is-open' : ''}${tint ? ' is-tint' : ''}${big ? ' is-big' : ''}`}
      style={{ '--c': rgb, ...style }}
      role="button"
      tabIndex={0}
      aria-expanded={open}
      onPointerDown={(e) => { touched.current = e.pointerType !== 'mouse'; }}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(true); }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') setOpen(false); }}
      onClick={() => { if (touched.current) setOpen((v) => !v); }}
      onFocus={(e) => { try { if (e.currentTarget.matches(':focus-visible')) setOpen(true); } catch { /* old browser */ } }}
      onBlur={() => { if (!touched.current) setOpen(false); }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen((v) => !v); } if (e.key === 'Escape') setOpen(false); }}
    >
      <span className="vtile-plus" aria-hidden="true" />
      <div className="vtile-top">
        <span className="vtile-ico" aria-hidden="true">{icon}</span>
        <p className="vtile-text"><span>{text}</span></p>
      </div>
      <div className="vtile-title">{title}</div>
    </div>
  );
}
