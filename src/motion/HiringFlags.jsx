// Where Vora hires most, said without words: small round flags after "Hiring globally." (Philippines, United States,
// South Africa, Mexico, Argentina; James, 2026-12-08). The first two are the ones he wants seen first, so they are
// larger and stand in front (`lead`). Drawn here as plain shapes, because flag emoji show as two letters on Windows.
// They arrive one after another and stand a little over each other, like a row of coins. On a phone they come in
// close together, right behind their line (one by one they read as things popping up late, 2026-12-08). `wait` holds
// them back while the hero's own entrance is held (the page waits for its typeface).
import React from 'react';

const FLAGS = [
  { id: 'ph', name: 'Philippines', lead: true, side: 'xMinYMid', art: (
    <>
      <rect width="30" height="10" fill="#0038A8" /><rect y="10" width="30" height="10" fill="#CE1126" />
      {/* the triangle is drawn shorter than on the real flag, so the blue and red still show in a round crop */}
      <path d="M0 0 11.5 10 0 20z" fill="#fff" />
      <circle cx="4.1" cy="10" r="2.1" fill="#FCD116" />
    </>
  ) },
  { id: 'us', name: 'United States', lead: true, side: 'xMinYMid', art: (
    <>
      <rect width="30" height="20" fill="#fff" />
      {[0, 2, 4, 6].map((i) => <rect key={i} y={i * 20 / 7} width="30" height={20 / 7} fill="#B22234" />)}
      <rect width="13" height={20 / 7 * 4} fill="#3C3B6E" />
      {[[2.6, 2.4], [6.5, 2.4], [10.4, 2.4], [4.5, 5.7], [8.5, 5.7], [2.6, 9], [6.5, 9], [10.4, 9]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="0.75" fill="#fff" />)}
    </>
  ) },
  { id: 'za', name: 'South Africa', side: 'xMinYMid', art: (
    <g transform="scale(0.33333)">
      <clipPath id="vflag-za-t"><path d="m0 0 45 30L0 60z" /></clipPath>
      <clipPath id="vflag-za-f"><path d="m0 0h90v60H0z" /></clipPath>
      <path fill="#E03C31" d="m0 0h90v30H45z" /><path fill="#001489" d="m0 60h90V30H45z" />
      <path d="m90 30H45L0 0v60l45-30" fill="#000" stroke="#fff" strokeWidth="20" clipPath="url(#vflag-za-f)" />
      <path fill="#000" stroke="#FFB81C" strokeWidth="20" clipPath="url(#vflag-za-t)" d="m0 0 45 30L0 60z" />
      <path d="m0 0 45 30h45M0 60l45-30" fill="none" stroke="#007749" strokeWidth="12" clipPath="url(#vflag-za-f)" />
    </g>
  ) },
  { id: 'mx', name: 'Mexico', side: 'xMidYMid', art: (
    <>
      <rect width="10" height="20" fill="#006847" /><rect x="10" width="10" height="20" fill="#fff" /><rect x="20" width="10" height="20" fill="#CE1126" />
      <circle cx="15" cy="10" r="2.3" fill="#8C6A3B" /><path d="M12.4 11.2a2.9 2.9 0 0 0 5.2 0" fill="none" stroke="#3E7B3A" strokeWidth="0.9" strokeLinecap="round" />
    </>
  ) },
  { id: 'ar', name: 'Argentina', side: 'xMidYMid', art: (
    <>
      <rect width="30" height="20" fill="#74ACDF" /><rect y="6.67" width="30" height="6.67" fill="#fff" />
      <circle cx="15" cy="10" r="2.2" fill="#F6B40E" /><circle cx="15" cy="10" r="2.2" fill="none" stroke="#85340A" strokeWidth="0.25" />
    </>
  ) },
];

const CSS = `
.vflags { display: inline-flex; align-items: center; margin-left: 0.5em; vertical-align: -0.34em; }
.vflag { position: relative; width: 1.12em; height: 1.12em; border-radius: 50%; overflow: hidden; flex: none; margin-left: -0.16em;
  box-shadow: 0 0 0 2px #000, 0 0 0 3px rgba(255,255,255,0.16), 0 6px 14px rgba(0,0,0,0.6);
  animation: vflagIn 0.7s cubic-bezier(0.22,1,0.36,1) both; animation-delay: calc(var(--i) * 90ms + 900ms);
  transition: margin 0.35s cubic-bezier(0.22,1,0.36,1); }
.vflag:first-child { margin-left: 0; }
.vflag.is-lead { width: 1.42em; height: 1.42em; z-index: 1; margin-left: -0.26em;
  box-shadow: 0 0 0 2px #000, 0 0 0 3px rgba(255,255,255,0.3), 0 0 16px rgba(255,255,255,0.12), 0 6px 14px rgba(0,0,0,0.6); }
.vflag.is-lead:first-child { margin-left: 0; }
.vflag.is-lead + .vflag:not(.is-lead) { margin-left: -0.16em; }
.vflag svg { display: block; width: 100%; height: 100%; }
.vflag::after { content: ''; position: absolute; inset: 0; border-radius: 50%; pointer-events: none;
  background: linear-gradient(160deg, rgba(255,255,255,0.34), rgba(255,255,255,0) 45%, rgba(0,0,0,0.22)); }
/* Under a mouse the row opens out a little. Never under a finger: a tap is a hover that stays, the wider row no
   longer fitted beside "Hiring globally." on a phone, and the words dropped to the next line (2026-12-08). */
@media (hover: hover) and (pointer: fine) and (min-width: 700px) {
  .vflags:hover .vflag { margin-left: 0.12em; }
  .vflags:hover .vflag:first-child { margin-left: 0; }
}
.vflags.is-wait .vflag { animation: none; opacity: 0; }
@keyframes vflagIn { from { opacity: 0; transform: translateY(0.35em) scale(0.6); } to { opacity: 1; transform: none; } }
@keyframes vflagInSoft { from { opacity: 0; transform: translateY(0.2em) scale(0.9); } to { opacity: 1; transform: none; } }
@media (max-width: 640px) { .vflag { animation-name: vflagInSoft; animation-duration: 0.6s; animation-delay: calc(var(--i) * 35ms + 420ms); } }
@media (prefers-reduced-motion: reduce) { .vflag { animation: none; transition: none; } }
`;

export default function HiringFlags({ wait = false }) {
  return (
    <span className={`vflags${wait ? ' is-wait' : ''}`} role="img" aria-label={`Hiring in ${FLAGS.map((f) => f.name).join(', ')} and worldwide`}>
      <style>{CSS}</style>
      {FLAGS.map((f, i) => (
        <span key={f.id} className={`vflag${f.lead ? ' is-lead' : ''}`} title={f.name} style={{ '--i': i }}>
          <svg viewBox="0 0 30 20" preserveAspectRatio={`${f.side} slice`} aria-hidden="true">{f.art}</svg>
        </span>
      ))}
    </span>
  );
}
