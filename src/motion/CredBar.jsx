// The belt along the bottom of the hero: the platforms our work runs on, our reach, and our own pages.
//
// It moves at one steady walking pace, and every entry does something. Resting the pointer on one (or tabbing to it,
// or tapping it on a phone) eases the belt down to a crawl (it never stops: 2026-12-08, James) and the entry itself
// comes forward:
//
//   an entry with `say`    grows a touch, turns white, and its line or two about that platform fades in under it
//   an entry with `href`   grows a touch, turns white, shows a small arrow, and is a link
//
// The entry never leaves its place and takes no colour, and no card opens (2026-12-08, James: the glass chip it used
// to open into "doesn't pop out right over where it was … too aggressive … maybe it should just have some text below,
// and it should slightly enlarge and slow down. Maybe it doesn't need to totally pop out into a chip with colors").
// That chip is kept: `?chip=glass` draws it (OPEN_AS), with the entry's mark and name rising to be its heading.
//
// It only answers a pointer that means it. One that crosses the belt on its way somewhere else, or a page scrolling
// under a pointer that is standing still, does nothing: the pointer has to stay on the belt for a moment and be
// moving slowly (LINGER, SLOW), and after a scroll it has to wait longer (AFTER_SCROLL). Once one entry is forward,
// moving along the belt goes from entry to entry at once.
//
// An open chip is solid: the pointer can read across all of it without falling through to the entries behind it.
// Because the belt keeps crawling, an entry can slide out from under a pointer that is standing still; that is not
// a visitor leaving, so the chip stays open and rides along until the pointer really moves off it, or it reaches
// the end of the belt. A click on a chip that has been open a moment closes it (until the pointer comes back).
//
// The belt can be taken in hand (2026-12-08, James: "scroll and spin the belt with my cursor to make it go a little
// quicker … have some fun with it without messing up the smoothness"). Press on it and pull sideways and it follows
// the pointer; let go while moving and it keeps the speed it was thrown with, then eases back to its walking pace
// (either direction). A sideways scroll over it (a trackpad's two fingers, or shift and the wheel) turns it too.
// An up-and-down scroll is the page's and is never taken. A pull is not a click: nothing opens and no link is
// followed, and afterwards the belt answers the pointer again only once it has really moved.
//
// To change what a chip says, edit `say`. To make an entry a link instead, give it `href` (and `handle`, for screen
// readers) and remove `say`.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BRAND_ICONS } from './brandIcons.js';
import { quietDevice } from './quiet.js';

const INSTAGRAM = 'https://www.instagram.com/vora.ai/';
const LINKEDIN = 'https://www.linkedin.com/company/vora-team/';
const REDDIT_STORY = 'https://www.reddit.com/user/jamexW/comments/1x0ytu7/vorabiz_owners_story/';

// our own pages, for the footer too
export const VORA_SOCIALS = [
  { id: 'instagram', label: 'Instagram', handle: '@vora.ai', href: INSTAGRAM, rgb: '255,92,138' },
  { id: 'linkedin', label: 'LinkedIn', handle: 'Vora', href: LINKEDIN, rgb: '74,158,255' },
];

const ITEMS = [
  { kind: 'stat', id: 'views', figure: '2.5B', line: 'views across platforms', when: 'September 2026', rgb: '255,255,255',
    say: 'Our record month to date was September 2026. We still average billions of views a month, and growing.' },
  { id: 'instagram', name: 'Instagram', rgb: '255,92,138', href: INSTAGRAM, handle: '@vora.ai' },
  { id: 'tiktok', name: 'TikTok', rgb: '64,230,222',
    say: 'Our largest account, at 3.7 million followers, is a client we grew from zero in 6 months. It reached 800 million+ views in June 2026.' },
  // the headline numbers ride the belt as chips of their own (2026-12-08; until then they stood at the hero's sides,
  // motion/HeroStats.jsx, kept and not mounted)
  { kind: 'stat', id: 'followers', figure: '15M', line: 'followers', when: 'across our fleet', rgb: '255,255,255',
    say: '15 million followers across the fleet of accounts our team runs.' },
  { id: 'meta', name: 'Meta', rgb: '72,150,255',
    say: 'Official partners with Meta. While our team focuses on organic, we have experts handling media buying and performance marketing.' },
  { id: 'x', name: 'X', bare: true, rgb: '255,255,255',
    say: 'We also offer complimentary X services for every client, typically influencers. Our best account reached 80+ million users in a month.' },
  { kind: 'stat', id: 'average', figure: '1.6B', line: 'views a month', when: 'on average', rgb: '255,255,255',
    say: 'Our record month is 2.5 billion. The average holds at 1.6 billion views a month.' },
  { id: 'reddit', name: 'Reddit', rgb: '255,98,40', href: REDDIT_STORY, handle: "The owner's story" },
  { id: 'linkedin', name: 'LinkedIn', rgb: '74,158,255', href: LINKEDIN, handle: 'Vora' },
  { kind: 'stat', id: 'team', figure: '80+', team: true, line: 'people', when: 'on the team', rgb: '255,255,255',
    say: '80+ people mastering AI, routinely going viral.' },
  { id: 'indeed', name: 'Indeed', rgb: '92,140,255',
    say: 'Indeed partner, sourcing much of our fantastic talent from the platform.' },
  // Higgsfield's own mark, cut to one colour from the app icon the portal already carries (public/higgsfield-mark.png).
  // The sentence is James's (2026-12-08).
  { id: 'higgsfield', name: 'Higgsfield', mark: '/higgsfield-mark.png', rgb: '209,254,23',
    say: 'Higgsfield partners, spending over $100,000 USD monthly on AI video.' },
  // JamexMedia rode the belt until 2026-12-08 (James took it off). An entry with `mark: '/file.png'` still works.
];

const PACE = 46;              // px a second
const CRAWL = 0.13;           // the share of that pace it keeps while an entry is forward
const EASE_DOWN = 4.2;        // how quickly it slows (1/s)
const EASE_UP = 2.1;          // and, more gently, picks up again
const CHIP = 340;             // a glass chip's width, where there is room for it
const NOTE = 470;             // the widest a line under an entry runs (two lines for the longest sentence)
const NOTE_PHONE = 300;
// how an entry with `say` opens: 'note' (its sentence under it) or, with ?chip=glass, the 'glass' chip it used to be
const OPEN_AS = (() => {
  try { return new URLSearchParams(window.location.search).get('chip') === 'glass' ? 'glass' : 'note'; } catch { return 'note'; }
})();
const LINGER = 190;           // ms the pointer has to stay on the belt before it answers
const SLOW = 0.42;            // px per ms: faster than this is a pointer passing through
const AFTER_SCROLL = 650;     // ms of no scrolling before a pointer the page scrolled under counts as resting
const PULL = 6;               // px sideways before a press on the belt is a pull, not a click
const THROW_EASE = 1.5;       // how quickly a thrown belt comes back to its pace (1/s): slower than EASE_DOWN, so it coasts
const THROW_MAX = 3400;       // px a second: the fastest a throw is allowed to be
const WHEEL_EASE = 15;        // a wheel's turn is paid out over a few frames (1/s), so a notched wheel is as smooth as a trackpad
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LAPS = 20;              // laps of headroom the belt keeps behind it

const CSS = `
/* --below: a chip's foot sits this far under the belt's centre line */
.vcred { position: relative; width: 100%; height: 96px; --fade: 9%; --below: 62px; }
/* the window the belt shows through: taller than the belt, so a chip has room to open upwards */
.vcred-view { position: absolute; left: 0; right: 0; top: -320px; bottom: -24px; overflow: hidden; pointer-events: none;
  -webkit-mask-image: linear-gradient(90deg, transparent 0, #000 var(--fade), #000 calc(100% - var(--fade)), transparent 100%);
  mask-image: linear-gradient(90deg, transparent 0, #000 var(--fade), #000 calc(100% - var(--fade)), transparent 100%); }
.vcred-track { position: absolute; left: 0; bottom: 24px; display: flex; width: max-content; height: 96px; will-change: transform; }
/* a line of text opens under an entry, so there the window reaches further down */
.vcred.is-note .vcred-view { top: -8px; bottom: -84px; }
.vcred.is-note .vcred-track { bottom: 84px; }
.vcred-set { display: flex; align-items: center; flex: none; }
/* each entry owns the space half way to its neighbours, so the pointer is always over one of them */
.vcred-item { position: relative; display: inline-flex; align-items: center; flex: none; height: 100%; padding: 0 34px; margin: 0; border: 0;
  background: none; appearance: none; -webkit-appearance: none; pointer-events: auto; color: rgba(255,255,255,0.52);
  font-family: 'Switzer', 'Inter', system-ui, sans-serif; font-size: 17px; font-weight: 600; letter-spacing: -0.02em;
  text-decoration: none; white-space: nowrap; user-select: none; -webkit-user-select: none; -webkit-user-drag: none; cursor: default;
  outline: none; transition: color 0.25s ease; }
/* a moving belt can be pulled along: sideways is the belt's, up and down stays the page's */
.vcred:not(.is-still) .vcred-item { touch-action: pan-y; }
.vcred:not(.is-still) button.vcred-item, .vcred:not(.is-still) button.vcred-item.has-say { cursor: grab; }
.vcred.is-drag .vcred-item, .vcred.is-drag button.vcred-item.has-say { cursor: grabbing; }
a.vcred-item { color: rgba(255,255,255,0.74); cursor: pointer; }
.vcred-in { position: relative; display: inline-flex; align-items: center; gap: 10px; transform-origin: 50% 55%; will-change: transform;
  transition: transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), filter 0.3s ease, opacity 0.25s ease; }
.vcred-in svg { width: 22px; height: 22px; flex: none; fill: currentColor; display: block; transition: fill 0.25s ease; }
.vcred-mark { width: 24px; height: 24px; flex: none; display: block; background: currentColor; transition: background 0.25s ease;
  -webkit-mask: var(--mark) center / contain no-repeat; mask: var(--mark) center / contain no-repeat; }
.vcred-go { width: 0; opacity: 0; margin-left: -10px; font-size: 14px; font-weight: 500; color: rgba(255,255,255,0.6); overflow: hidden;
  transition: width 0.3s cubic-bezier(0.22,1,0.36,1), opacity 0.2s ease, margin 0.3s cubic-bezier(0.22,1,0.36,1); }

/* forward */
.vcred-item.is-on { color: #fff; z-index: 2; }
.vcred.is-note .vcred-item.is-on .vcred-in { transform: scale(1.06); }
.vcred.is-glass .vcred-item.is-on .vcred-in { transform: scale(1.3); filter: drop-shadow(0 0 16px rgba(var(--c), 0.5)); }
.vcred.is-glass .vcred-item.is-on .vcred-in svg { fill: rgb(var(--c)); }
.vcred.is-glass .vcred-item.is-on .vcred-mark { background: rgb(var(--c)); }
.vcred-item.is-on .vcred-go { width: 14px; opacity: 1; margin-left: -3px; }
.vcred-item:focus-visible .vcred-in { outline: 2px solid rgba(255,255,255,0.7); outline-offset: 8px; border-radius: 6px; }
/* the rest step back a little while one is forward. By opacity, on the layer each entry already has: changing every
   entry's colour repainted the whole belt for a quarter of a second, which a phone felt as a late answer to a tap. */
.vcred.has-on .vcred-item:not(.is-on) .vcred-in { opacity: 0.56; }

/* an entry that has something to say: the sentence sits under it, plain text, and fades in where the entry stands.
   --drop: how far under the entry's centre line it starts. It is kept inside the belt's clear middle (--shift).
   No card: the black behind it is the page's own black, feathered, there only so the hero's dots do not show
   through the letters. */
.vcred-note { position: absolute; left: 50%; top: calc(50% + var(--drop, 23px)); width: max-content; max-width: var(--cw, ${NOTE}px); box-sizing: border-box; padding: 0 4px 10px;
  border-radius: 10px; background: #000; box-shadow: 0 0 10px 8px #000;
  white-space: normal; text-align: center; text-wrap: balance; font-size: 13.5px; font-weight: 500; line-height: 1.42; letter-spacing: -0.006em;
  color: rgba(255,255,255,0.64); pointer-events: none; opacity: 0; will-change: opacity, transform;
  transform: translateX(calc(-50% + var(--shift, 0px))) translateY(-4px);
  transition: opacity 0.3s ease, transform 0.45s cubic-bezier(0.22, 1, 0.36, 1); }
.vcred-item.is-on .vcred-note { opacity: 1; pointer-events: auto; transform: translateX(calc(-50% + var(--shift, 0px))); transition-delay: 0.04s; }
.vcred-stat .vcred-note { --drop: 29px; }

/* an entry that opens: the glass grows out of it, and its mark and name rise to be the heading */
.vcred-glass { position: absolute; left: 50%; bottom: calc(50% - var(--below)); width: var(--cw, ${CHIP}px); box-sizing: border-box;
  padding: var(--head, 56px) 22px 20px; border-radius: 22px; white-space: normal; text-align: center; pointer-events: none;
  background: linear-gradient(180deg, rgba(34,34,38,0.985), rgba(14,14,16,0.985));
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.1), inset 0 1px 0 rgba(255,255,255,0.2), inset 0 0 0 1px rgba(var(--c), 0.16),
    0 24px 60px rgba(0,0,0,0.6), 0 0 54px rgba(var(--c), 0.16);
  opacity: 0; transform: translateX(calc(-50% + var(--shift, 0px))) translateY(10px) scale(0.9); transform-origin: 50% calc(100% - var(--below));
  transition: transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease; will-change: transform, opacity; }
.vcred-glass::before { content: ''; position: absolute; left: 22%; right: 22%; top: 0; height: 1px;
  background: linear-gradient(90deg, rgba(var(--c), 0), rgba(var(--c), 0.9), rgba(var(--c), 0)); }
.vcred-say { display: block; font-size: 14px; font-weight: 500; line-height: 1.45; letter-spacing: -0.008em; color: rgba(255,255,255,0.8);
  text-wrap: pretty; opacity: 0; transform: translateY(6px); transition: opacity 0.2s ease, transform 0.4s cubic-bezier(0.22,1,0.36,1); }
.vcred-item.has-say { cursor: pointer; }
.vcred.is-glass .vcred-item.has-say.is-on .vcred-glass { opacity: 1; pointer-events: auto; transform: translateX(calc(-50% + var(--shift, 0px))) scale(1); }
/* An open chip is solid all over, and the strip above its entry belongs to it too, so the pointer can read it
   without falling through to the entries behind. */
.vcred-hold { position: absolute; left: 50%; bottom: 100%; width: var(--cw, ${CHIP}px); height: 150px; display: none;
  transform: translateX(calc(-50% + var(--shift, 0px))); }
.vcred.is-glass .vcred-item.has-say.is-on .vcred-hold { display: block; }
.vcred.is-glass .vcred-item.has-say.is-on .vcred-say { opacity: 1; transform: none; transition-delay: 0.1s; }
.vcred.is-glass .vcred-item.has-say.is-on .vcred-in { transform: translate(var(--shift, 0px), var(--ty, -40px)) scale(1.12); filter: none; }

.vcred-stat { --head: 74px; }
.vcred-stat .vcred-in { gap: 12px; text-align: left; }
.vcred-fig { font-family: 'Instrument Serif', 'Times New Roman', serif; font-style: italic; font-weight: 400; font-size: 34px;
  line-height: 1; letter-spacing: -0.01em; color: #fff; }
.vcred-item:not(.is-on) .vcred-fig { color: rgba(255,255,255,0.92); }
.vcred-cap { display: flex; flex-direction: column; gap: 5px; font-size: 13.5px; font-weight: 500; letter-spacing: -0.005em; line-height: 1;
  color: rgba(255,255,255,0.72); transition: color 0.25s ease; }
.vcred-when { font-size: 12px; font-weight: 500; letter-spacing: -0.005em; color: rgba(255,255,255,0.42); }
.vcred-in svg.vcred-team { width: 26px; height: 26px; margin-right: -2px; }

.vcred.is-still .vcred-view { overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
.vcred.is-still .vcred-view::-webkit-scrollbar { display: none; }
.vcred.is-still .vcred-track { will-change: auto; }
@media (max-width: 640px) {
  .vcred { height: 76px; --fade: 6%; --below: 42px; }
  .vcred-track { height: 76px; }
  .vcred-item { font-size: 15.5px; padding: 0 22px; }
  .vcred-in { gap: 9px; }
  .vcred-in svg { width: 20px; height: 20px; }
  .vcred-mark { width: 22px; height: 22px; }
  .vcred-fig { font-size: 29px; }
  .vcred-cap { font-size: 12.5px; }
  .vcred-say { font-size: 13.5px; }
  .vcred-glass { padding-left: 18px; padding-right: 18px; }
  .vcred-note { font-size: 12.5px; line-height: 1.4; --drop: 20px; transition-duration: 0.2s, 0.3s; }
  .vcred-item.is-on .vcred-note { transition-delay: 0s; }
  .vcred-in { transition-duration: 0.3s, 0.3s, 0.2s; }
  .vcred-stat .vcred-note { --drop: 25px; }
}
@media (prefers-reduced-motion: reduce) {
  .vcred-in, .vcred-glass, .vcred-say, .vcred-note { transition: none; }
}
`;

// Our own pages as round glass buttons (the footer). They come forward the way the roll's entries do.
const SOCIAL_CSS = `
.vsoc { display: flex; gap: 12px; }
.vsoc a { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 50%;
  color: rgba(255,255,255,0.72); background: linear-gradient(180deg, rgba(255,255,255,0.09), rgba(255,255,255,0.025));
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.12), inset 0 1px 0 rgba(255,255,255,0.14);
  -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); outline: none;
  transition: transform 0.42s cubic-bezier(0.3, 1.36, 0.5, 1), box-shadow 0.3s ease, color 0.25s ease; }
.vsoc svg { width: 19px; height: 19px; fill: currentColor; display: block; }
.vsoc a:hover, .vsoc a:focus-visible { transform: scale(1.16); color: rgb(var(--c));
  box-shadow: inset 0 0 0 1px rgba(var(--c), 0.55), inset 0 1px 0 rgba(255,255,255,0.2), 0 0 26px rgba(var(--c), 0.38); }
.vsoc a:active { transform: scale(1.06); }
@media (prefers-reduced-motion: reduce) { .vsoc a { transition: none; } }
`;
export function SocialIcons({ style }) {
  return (
    <div className="vsoc" style={style}>
      <style>{SOCIAL_CSS}</style>
      {VORA_SOCIALS.map((s) => (
        <a key={s.id} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`${s.handle} on ${s.label}`} title={s.label} style={{ '--c': s.rgb }}>
          <Glyph id={s.id} />
        </a>
      ))}
    </div>
  );
}

function Glyph({ id }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d={BRAND_ICONS[id]} /></svg>;
}

// the team chip's mark: three people, the middle one forward
function TeamGlyph() {
  return (
    <svg className="vcred-team" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <circle cx="12" cy="8.2" r="3.3" /><path d="M5.6 20v-.9c0-3.4 2.9-5.9 6.4-5.9s6.4 2.5 6.4 5.9v.9z" />
      <g opacity="0.55">
        <circle cx="4.4" cy="10.4" r="2.2" /><path d="M.6 20v-.7c0-2.3 1.5-4 3.7-4.3-.8 1.2-1.3 2.6-1.3 4.1v.9z" />
        <circle cx="19.6" cy="10.4" r="2.2" /><path d="M23.4 20v-.7c0-2.3-1.5-4-3.7-4.3.8 1.2 1.3 2.6 1.3 4.1v.9z" />
      </g>
    </svg>
  );
}

function Item({ item, k, live, on, onOn, onPoint, onOff, onBlur, onTap }) {
  const stat = item.kind === 'stat';
  const label = stat ? (
    <span className="vcred-in">
      {item.team && <TeamGlyph />}
      <span className="vcred-fig">{item.figure}</span>
      <span className="vcred-cap">
        <span>{item.line}</span>
        <span className="vcred-when">{item.when}</span>
      </span>
    </span>
  ) : (
    <span className="vcred-in">
      {item.mark ? <span className="vcred-mark" style={{ '--mark': `url(${item.mark})` }} aria-hidden="true" /> : <Glyph id={item.id} />}
      {item.bare ? <span style={SR}>{item.name}</span> : <span>{item.name}</span>}
      {item.href && <span className="vcred-go" aria-hidden="true">↗</span>}
    </span>
  );
  const shared = {
    className: `vcred-item${stat ? ' vcred-stat' : ''}${item.say ? ' has-say' : ''}${on ? ' is-on' : ''}`,
    style: { '--c': item.rgb },
    tabIndex: live ? 0 : -1,
    draggable: false,
    'data-k': k,
    onPointerEnter: (e) => { if (e.pointerType !== 'touch') onPoint(e.currentTarget, e); },
    onPointerMove: (e) => { if (e.pointerType !== 'touch') onPoint(e.currentTarget, e); },
    onPointerLeave: (e) => { if (e.pointerType !== 'touch') onOff(e); },
    onFocus: (e) => { if (e.currentTarget.matches(':focus-visible')) onOn(e.currentTarget); },
    onBlur: () => onBlur(),
  };
  if (item.href) {
    return (
      <a {...shared} href={item.href} target="_blank" rel="noopener noreferrer" aria-label={`${item.handle} on ${item.name}`}>
        {label}
      </a>
    );
  }
  return (
    <button {...shared} type="button" aria-expanded={on} onClick={(e) => onTap(e.currentTarget)}>
      {OPEN_AS === 'glass' ? (
        <>
          <span className="vcred-glass"><span className="vcred-say">{item.say}</span></span>
          <span className="vcred-hold" aria-hidden="true" />
        </>
      ) : null}
      {label}
      {OPEN_AS === 'note' ? <span className="vcred-note">{item.say}</span> : null}
    </button>
  );
}
const SR = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' };

export default function CredBar({ style }) {
  const rootRef = useRef(null);
  const trackRef = useRef(null);
  const setRef = useRef(null);
  const [copies, setCopies] = useState(2);
  const [still] = useState(() => quietDevice());
  const [on, setOn] = useState(null);             // 'set:id' of the entry that is forward
  const live = useRef({ anim: null, rate: 1, want: 1, raf: 0, last: 0, off: 0, touch: false, on: null, el: null,
    since: 0, wait: 0, cand: null, x: 0, y: 0, at: 0, speed: 0, scrolled: -1e9, gx: -1, gy: -1, movedAt: 0,
    px: -1, py: -1, kb: null, shut: null, openedAt: 0, openY: 0, follow: 0, going: false,
    dur: 0, press: null, drag: false, dragged: false, thrown: false, push: 0, lifted: 0 });

  // the belt: one set's width, as many copies as cover the bar twice, one animation the length of a set
  useLayoutEffect(() => {
    const root = rootRef.current, track = trackRef.current, set = setRef.current;
    if (!root || !track || !set || still) return undefined;
    const L = live.current;
    let width = 0;
    const build = () => {
      const w = set.getBoundingClientRect().width;
      if (!w) return;
      const need = Math.max(2, Math.ceil(root.clientWidth / w) + 1);
      setCopies((n) => (n === need ? n : need));
      if (Math.abs(w - width) < 0.5 && L.anim) return;
      const at = L.anim && width ? ((L.anim.currentTime || 0) % (width / PACE * 1000)) / (width / PACE * 1000) : 0;
      width = w;
      L.dur = (w / PACE) * 1000;
      L.anim?.cancel();
      if (!track.animate) return;
      L.anim = track.animate(
        [{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(${-w}px,0,0)` }],
        { duration: (w / PACE) * 1000, iterations: Infinity, easing: 'linear' },
      );
      // it starts some laps in, so it has room to be turned backwards (an animation running backwards ends at 0)
      L.anim.currentTime = (at + LAPS) * L.dur;
      L.anim.playbackRate = L.rate;
    };
    const ro = new ResizeObserver(build);
    ro.observe(set); ro.observe(root);
    build();
    document.fonts?.ready?.then(build).catch(() => {});
    return () => { ro.disconnect(); L.anim?.cancel(); L.anim = null; cancelAnimationFrame(L.raf); L.raf = 0; clearTimeout(L.off); clearInterval(L.follow); L.follow = 0; };
  }, [still]);

  // move the belt by hand: px to the left (negative: to the right)
  const shiftBy = (px) => {
    const L = live.current, a = L.anim;
    if (!a || !L.dur) return;
    let at = (Number(a.currentTime) || 0) + (px / PACE) * 1000;
    if (at < L.dur) at += L.dur * LAPS;
    a.currentTime = at;
  };
  // the belt's pace eases; it never snaps to a stop or a start
  const run = () => {
    const L = live.current;
    if (L.raf) return;
    const tick = (now) => {
      L.raf = 0;
      const dt = Math.min(0.05, (now - (L.last || now)) / 1000);
      L.last = now;
      if (!L.drag) {
        const ease = L.thrown ? THROW_EASE : L.want < L.rate ? EASE_DOWN : EASE_UP;
        L.rate += (L.want - L.rate) * (1 - Math.exp(-dt * ease));
        if (Math.abs(L.want - L.rate) < 0.004) L.rate = L.want;
        if (L.thrown && Math.abs(L.want - L.rate) < 0.3) L.thrown = false;
        if (L.anim) {
          L.anim.playbackRate = L.rate;
          if (L.rate < 0 && L.dur && (Number(L.anim.currentTime) || 0) < L.dur) L.anim.currentTime = (Number(L.anim.currentTime) || 0) + L.dur * LAPS;
        }
      }
      if (L.push) {
        const step = Math.abs(L.push) < 0.6 ? L.push : L.push * (1 - Math.exp(-dt * WHEEL_EASE));
        L.push -= step;
        shiftBy(step);
      }
      if (L.push || (!L.drag && L.rate !== L.want)) L.raf = requestAnimationFrame(tick); else L.last = 0;
    };
    L.raf = requestAnimationFrame(tick);
  };

  // An entry's sentence opens where the entry stands, but never into the faded ends of the belt: it is moved sideways
  // to fit. (A glass chip is also told how far its heading has to rise; the chip's own height decides.)
  const fit = (el) => {
    const root = rootRef.current, glass = el.querySelector('.vcred-glass'), note = el.querySelector('.vcred-note');
    if (!root || !(glass || note)) return;
    const r = root.getBoundingClientRect(), b = el.getBoundingClientRect();
    const look = getComputedStyle(root);
    const fade = parseFloat(look.getPropertyValue('--fade')) / 100 || 0.09;
    const below = parseFloat(look.getPropertyValue('--below')) || 62;
    const lo = r.left + r.width * fade + 6, hi = r.right - r.width * fade - 6;
    const cw = Math.min(glass ? CHIP : r.width <= 640 ? NOTE_PHONE : NOTE, hi - lo);
    const put = (name, value) => { if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value); };
    put('--cw', `${cw.toFixed(0)}px`);
    const cx = b.left + b.width / 2;
    // the sentence is as wide as its words, which can be less than the room it is allowed
    const half = (note ? Math.min(cw, note.offsetWidth || cw) : cw) / 2;
    const shift = Math.min(hi - half, Math.max(lo + half, cx)) - cx;
    put('--shift', `${shift.toFixed(1)}px`);
    if (!glass) return;
    const head = parseFloat(getComputedStyle(glass).paddingTop) || 56;
    el.style.setProperty('--ty', `${(below + head / 2 + 2 - glass.offsetHeight).toFixed(1)}px`);
  };
  // is this entry still on the belt, or has it ridden off an end?
  const onBelt = (el) => {
    const root = rootRef.current;
    if (!root || !el.isConnected) return false;
    const r = root.getBoundingClientRect(), b = el.getBoundingClientRect(), cx = b.left + b.width / 2;
    return cx > r.left + 10 && cx < r.right - 10;
  };
  const shut = () => {
    const L = live.current;
    clearTimeout(L.off); clearInterval(L.follow);
    L.follow = 0; L.on = null; L.el = null; L.kb = null; L.going = false; L.want = 1;
    setOn(null);
    run();
  };
  // While a chip is open the belt still crawls, so the chip is kept inside the belt's clear middle as it rides, and
  // let go when its entry reaches an end.
  const follow = () => {
    const L = live.current;
    if (!L.on || !L.el) return;
    if (!onBelt(L.el)) { shut(); return; }
    fit(L.el);
  };
  const open = (el, key) => {
    const L = live.current;
    clearTimeout(L.off);
    L.going = false;
    fit(el);
    if (L.on !== key) { L.openedAt = performance.now(); L.openY = window.scrollY; }
    L.want = still ? 1 : CRAWL; L.on = key; L.el = el;
    setOn(key);
    run();
    if (!L.follow) L.follow = setInterval(follow, 180);
  };
  const close = (wait = 0) => {
    const L = live.current;
    clearTimeout(L.off);
    const key = L.on;
    // a moment's grace, so crossing from one entry to the next never restarts the belt
    L.off = setTimeout(() => { if (L.on === key) shut(); }, wait);
  };
  // The pointer is on an entry. Is it resting there, or passing through?
  const point = (el, key, e) => {
    const L = live.current;
    if (L.touch || L.drag) return;
    const moved = e.clientX !== L.px || e.clientY !== L.py;
    L.px = e.clientX; L.py = e.clientY;
    if (L.shut === key) return;                                   // just closed with a click: wait for the pointer to go and come back
    if (L.on && L.on !== key && !moved) return;                   // the belt slid this entry under a still pointer
    const now = performance.now();
    if (L.at) {
      const dt = Math.max(1, now - L.at), v = Math.hypot(e.clientX - L.x, e.clientY - L.y) / dt;
      L.speed = dt > 120 ? v : L.speed * 0.5 + v * 0.5;
    }
    L.x = e.clientX; L.y = e.clientY; L.at = now;
    clearTimeout(L.off); L.going = false;
    if (L.on) { if (L.on !== key) open(el, key); return; }       // already answering: go from entry to entry at once
    if (!L.since) L.since = now;
    L.cand = { el, key };
    if (!L.wait) L.wait = setTimeout(judge, LINGER);
  };
  const judge = () => {
    const L = live.current;
    L.wait = 0;
    if (!L.cand || L.on) return;
    const now = performance.now();
    const speed = now - L.at > 80 ? 0 : L.speed;                 // no movement lately: it has stopped
    const need = Math.max(LINGER - (now - L.since), AFTER_SCROLL - (now - L.scrolled), speed > SLOW ? 90 : 0);
    if (need > 0) { L.wait = setTimeout(judge, Math.max(30, need)); return; }
    // The page scrolled the belt under a pointer that has not moved since: that is not a visitor pointing at it.
    // (The browser reports the pointer again after a scroll, at the very same place.) The next real move asks again.
    if (L.movedAt < L.scrolled) return;
    if (!L.cand.el.matches(':hover')) { leave(); return; }       // the page moved it away without telling us
    open(L.cand.el, L.cand.key);
  };
  const leave = () => {
    const L = live.current;
    clearTimeout(L.wait); L.wait = 0; L.cand = null; L.since = 0; L.at = 0; L.speed = 0;
  };
  const away = (e) => {
    const L = live.current;
    L.shut = null;
    // the belt carried the entry out from under a pointer that has not moved: nobody left
    if (e && L.on && e.clientX === L.gx && e.clientY === L.gy && performance.now() - L.movedAt > 60) return;
    if (L.on) { if (L.kb !== L.on) close(70); L.since = 0; return; }
    // a moment's grace here too: crossing from entry to entry is still "on the belt"
    clearTimeout(L.off);
    L.off = setTimeout(() => { if (!L.on) leave(); }, 70);
  };
  // on a phone a tap opens a chip and a second tap, or a tap anywhere else, closes it
  const tap = (el, key) => {
    const L = live.current;
    if (L.touch && performance.now() - L.lifted < 700) return;      // the lift already answered this tap (see drop)
    if (!L.touch) {
      // a click opens at once; a click on a chip that has been open a moment closes it, and it stays closed until
      // the pointer has gone and come back (or it would open again under the pointer)
      if (L.on !== key) open(el, key);
      else if (performance.now() - L.openedAt > 450) { L.shut = key; shut(); }
      return;
    }
    if (L.on === key) close(); else open(el, key);
  };
  // focus that leaves closes only what the keyboard opened, never a chip the pointer is holding
  const blur = (key) => {
    const L = live.current;
    if (L.kb === key && L.on === key) close(70);
    if (L.kb === key) L.kb = null;
  };
  useEffect(() => {
    const L = live.current;
    const root = rootRef.current;
    const onDown = (e) => {
      L.touch = e.pointerType === 'touch';
      if (L.touch && L.on && !e.target.closest?.('.vcred-item')) close();
      // a press on the moving belt may become a pull
      L.dragged = false; L.press = null;
      if (still || !L.anim || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (root && root.contains(e.target) && e.target.closest?.('.vcred-item')) {
        L.press = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.clientX, el: e.target.closest('.vcred-item'), down: performance.now(),
          trail: [[performance.now(), e.clientX]] };
      }
    };
    const pull = (e) => {
      const P = L.press;
      if (!P || e.pointerId !== P.id) return;
      if (!L.drag) {
        const dx = e.clientX - P.x, dy = e.clientY - P.y;
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { L.press = null; return; }     // going up or down: the page's
        if (Math.abs(dx) < PULL || Math.abs(dx) < Math.abs(dy)) return;
        L.drag = true; L.dragged = true; L.thrown = false; L.push = 0;
        if (L.on) shut();
        leave();
        L.rate = 0;
        if (L.anim) L.anim.playbackRate = 0;
        root?.classList.add('is-drag');
        P.at = e.clientX;
      }
      shiftBy(P.at - e.clientX);
      P.at = e.clientX;
      const now = performance.now();
      P.trail.push([now, e.clientX]);
      while (P.trail.length > 2 && now - P.trail[0][0] > 110) P.trail.shift();
    };
    const drop = (e, thrown) => {
      const P = L.press;
      if (!P || (e && e.pointerId !== P.id)) return;
      L.press = null;
      if (!L.drag) {
        // A finger that came down on an entry and lifted where it landed: that is the tap. It is answered now. The
        // click the browser sends afterwards can arrive late on a phone, and that wait read as lag (2026-12-08).
        if (thrown && L.touch && e && P.el?.tagName === 'BUTTON' && P.el.dataset.k && performance.now() - P.down < 600
          && Math.hypot(e.clientX - P.x, e.clientY - P.y) < 10) {
          const key = P.el.dataset.k;
          if (L.on === key) close(); else open(P.el, key);
          L.lifted = performance.now();
        }
        return;
      }
      L.drag = false;
      root?.classList.remove('is-drag');
      const now = performance.now(), a = P.trail[0], b = P.trail[P.trail.length - 1];
      // the speed it was moving at when let go; a pointer that had stopped first throws nothing
      const v = thrown && now - b[0] < 90 && b[0] - a[0] > 12 ? ((b[1] - a[1]) / (b[0] - a[0])) * 1000 : 0;
      L.rate = clamp(-v, -THROW_MAX, THROW_MAX) / PACE;
      L.thrown = Math.abs(L.rate - 1) > 1;
      L.want = 1;
      L.scrolled = now;                      // the belt answers a pointer again once it has really moved
      if (L.anim) L.anim.playbackRate = L.rate;
      run();
    };
    const onUp = (e) => drop(e, true);
    const onCancel = (e) => drop(e, false);
    // what ends a pull is not a click: nothing opens, no link is followed
    const onClickCapture = (e) => {
      if (!L.dragged) return;
      L.dragged = false;
      e.preventDefault(); e.stopPropagation();
    };
    const onDragStart = (e) => e.preventDefault();
    // a sideways scroll over the belt turns it; an up-and-down one is the page's and is left alone
    const onWheel = (e) => {
      if (still || !L.anim || L.drag) return;
      const unit = e.deltaMode === 1 ? 32 : 1;
      const dx = e.deltaX * unit, dy = e.deltaY * unit;
      if (Math.abs(dx) < 1 || Math.abs(dx) <= Math.abs(dy)) return;
      e.preventDefault();
      if (L.on) shut();
      leave();
      L.scrolled = performance.now();
      L.push = clamp(L.push + dx, -1800, 1800);
      run();
    };
    // a page that scrolls is a visitor going somewhere else: let go, and wait before answering again
    const onScroll = () => {
      L.scrolled = performance.now();
      // a nudge of the wheel while reading a chip is not "going somewhere else"
      if (L.on && !L.touch && L.kb !== L.on && Math.abs(window.scrollY - L.openY) > 40) { close(); leave(); }
    };
    const onMove = (e) => {
      pull(e);
      if (e.clientX === L.gx && e.clientY === L.gy) return;
      L.gx = e.clientX; L.gy = e.clientY; L.movedAt = performance.now();
      // a real move that is on no entry at all: the visitor has left the chip (its entry may have slid away
      // earlier without the belt hearing of it)
      if (L.on && !L.touch && L.kb !== L.on && !L.going && e.pointerType !== 'touch' && !e.target?.closest?.('.vcred-item')) {
        L.going = true;
        close(70);
      }
    };
    window.addEventListener('pointerdown', onDown, { passive: true, capture: true });
    window.addEventListener('pointermove', onMove, { passive: true, capture: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true, capture: true });
    window.addEventListener('pointercancel', onCancel, { passive: true, capture: true });
    root?.addEventListener('click', onClickCapture, true);
    root?.addEventListener('dragstart', onDragStart);
    root?.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      window.removeEventListener('pointerup', onUp, { capture: true });
      window.removeEventListener('pointercancel', onCancel, { capture: true });
      root?.removeEventListener('click', onClickCapture, true);
      root?.removeEventListener('dragstart', onDragStart);
      root?.removeEventListener('wheel', onWheel);
      window.removeEventListener('pointerdown', onDown, { capture: true });
      window.removeEventListener('pointermove', onMove, { capture: true });
      window.removeEventListener('scroll', onScroll);
      clearTimeout(L.wait); clearTimeout(L.off); clearInterval(L.follow); L.follow = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sets = still ? 1 : copies;
  return (
    <div ref={rootRef} className={`vcred is-${OPEN_AS}${still ? ' is-still' : ''}${on ? ' has-on' : ''}`} style={style} role="group" aria-label="Where our work runs">
      <style>{CSS}</style>
      <div className="vcred-view">
        <div ref={trackRef} className="vcred-track">
          {Array.from({ length: sets }, (_, n) => (
            <div key={n} ref={n === 0 ? setRef : undefined} className="vcred-set" aria-hidden={n > 0 || undefined}>
              {ITEMS.map((item) => {
                const key = `${n}:${item.id}`;
                return (
                  <Item
                    key={item.id}
                    item={item}
                    k={key}
                    live={n === 0}
                    on={on === key}
                    onOn={(el) => { if (!live.current.touch) { live.current.kb = key; open(el, key); } }}
                    onPoint={(el, e) => point(el, key, e)}
                    onOff={(e) => { if (!live.current.touch) away(e); }}
                    onBlur={() => blur(key)}
                    onTap={(el) => tap(el, key)}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
