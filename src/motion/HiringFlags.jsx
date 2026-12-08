// Who Vora is hiring, said without words: small round flags after "Hiring globally."
//
// Two at most (2026-12-08, James: "instead of showing a bunch of flags, it should just show the USA flag and the flag
// of whatever the login comes from … we more often resonate with the person who taps, and there's less clutter"):
// the United States, and the visitor's own country (`country`, the two letters the page already resolves for the pay
// tiers). A visitor in the United States, or one whose country is not known, sees the one flag.
//
// Five flags are drawn here as plain shapes, composed for a round crop (the row used to be these five: Philippines,
// United States, South Africa, Mexico, Argentina; `all` still draws it). Every other country's flag comes from
// country-flag-icons (MIT), its square cut: the build copies those files to /flags/XX.svg (vite.config.js,
// `flagFiles`), and only the one a visitor needs is ever fetched. Flag emoji are not used: on Windows they show as
// two letters.
//
// `wait` holds the row back while the hero's own entrance is held. The row also holds itself, for a moment, while a
// fetched flag is on its way, so the two arrive together.
import React, { useEffect, useState } from 'react';

const fileFor = (cc) => `/flags/${cc}.svg`;
const nameOf = (cc) => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(cc) || cc; } catch { return cc; } };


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
.vflag svg, .vflag img { display: block; width: 100%; height: 100%; }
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

const DRAWN = Object.fromEntries(FLAGS.map((f) => [f.id.toUpperCase(), f]));

export default function HiringFlags({ wait = false, country = null, all = false }) {
  const cc = !all && typeof country === 'string' && /^[A-Za-z]{2}$/.test(country) && country.toUpperCase() !== 'US' ? country.toUpperCase() : null;
  const drawn = cc ? DRAWN[cc] : null;
  const file = cc && !drawn ? fileFor(cc) : null;
  const [got, setGot] = useState(null);          // { cc, ok } once the fetched flag has loaded, or failed to
  const [late, setLate] = useState(false);       // it did not come in time: the row goes ahead without waiting
  useEffect(() => {
    if (!file) return undefined;
    let gone = false;
    setLate(false);
    const giveUp = setTimeout(() => { if (!gone) setLate(true); }, 900);
    const img = new Image();
    img.onload = () => { if (!gone) setGot({ cc, ok: true }); };
    img.onerror = () => { if (!gone) setGot({ cc, ok: false }); };      // no such flag: the United States alone
    img.src = file;
    return () => { gone = true; clearTimeout(giveUp); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cc]);

  const known = got && got.cc === cc ? got : null;
  const fetched = file && !(known && !known.ok) ? { id: cc.toLowerCase(), name: nameOf(cc), url: known ? file : null } : null;
  const row = all ? FLAGS : [DRAWN.US, ...(drawn ? [drawn] : fetched ? [fetched] : [])].map((f) => ({ ...f, lead: true }));
  const holding = wait || (!!file && !known && !late);
  const label = all
    ? `Hiring in ${FLAGS.map((f) => f.name).join(', ')} and worldwide`
    : `Hiring worldwide, including ${row.map((f) => (f.id === 'us' ? 'the United States' : f.name)).join(' and ')}`;
  return (
    <span className={`vflags${holding ? ' is-wait' : ''}`} role="img" aria-label={label}>
      <style>{CSS}</style>
      {row.map((f, i) => (
        <span key={f.id} className={`vflag${f.lead ? ' is-lead' : ''}`} title={f.name} style={{ '--i': i }}>
          {f.art
            ? <svg viewBox="0 0 30 20" preserveAspectRatio={`${f.side} slice`} aria-hidden="true">{f.art}</svg>
            : f.url ? <img src={f.url} alt="" draggable={false} /> : null}
        </span>
      ))}
    </span>
  );
}
