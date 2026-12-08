// Testimonials you can watch: a card in the "Why work here?" grid that opens the person's own video.
//
// The card shows a still from the video with a play button; the video itself is not fetched until the card is
// opened. Opened, it plays with sound in a player laid over the page (a tap outside it, the X or Escape closes it).
// The words on each card are what the person says in the video, as they say it.
//
// Files live in /public/testimonials/: <id>.mp4 (720 x 1280) and <id>-poster.jpg. To add one, add an entry here.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export const VIDEO_TESTIMONIALS = [
  {
    id: 'ralphe',
    name: 'Ralphe',
    role: { en: 'Creative Video Editor', es: 'Edición de Video Creativa' },
    length: '0:33',
    quote: {
      en: 'This job has been a huge game changer for me. I’ve leveled up my video strategy and my storytelling.',
      es: 'Este trabajo ha sido un cambio enorme para mí. He mejorado mi estrategia de video y mi forma de contar historias.',
    },
  },
  {
    id: 'david',
    name: 'David',
    role: { en: 'AI Research & Development', es: 'Investigación y Desarrollo de IA' },
    length: '0:32',
    quote: {
      en: 'It’s a real place, real job, real people. There’s really nothing to lose and everything to gain.',
      es: 'Es un lugar real, un trabajo real, gente real. No hay nada que perder y todo por ganar.',
    },
  },
];

const say = (value, lang) => (typeof value === 'string' ? value : value[lang] || value.en);

const CSS = `
.vtv-card { all: unset; box-sizing: border-box; display: flex; gap: 22px; align-items: stretch; padding: 18px 24px 18px 18px; border-radius: 16px; cursor: pointer;
  border: 1px solid rgba(255,255,255,0.08); background: linear-gradient(180deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0) 100%);
  transition: border-color 0.25s ease, transform 0.35s cubic-bezier(0.22,1,0.36,1), box-shadow 0.3s ease; -webkit-tap-highlight-color: transparent; }
.vtv-card:hover, .vtv-card:focus-visible { border-color: rgba(var(--c), 0.5); transform: translateY(-2px); box-shadow: 0 18px 44px rgba(0,0,0,0.5), 0 0 36px rgba(var(--c), 0.12); }
.vtv-card:focus-visible { outline: 2px solid rgba(255,255,255,0.7); outline-offset: 3px; }
.vtv-still { position: relative; flex: none; width: 132px; aspect-ratio: 9 / 16; border-radius: 12px; overflow: hidden; background: #0b0b0c;
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.1); }
.vtv-still img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.6s cubic-bezier(0.22,1,0.36,1); }
.vtv-card:hover .vtv-still img { transform: scale(1.05); }
.vtv-still::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,0.55) 100%); }
.vtv-play { position: absolute; left: 50%; top: 50%; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%; z-index: 1;
  display: flex; align-items: center; justify-content: center; color: #fff;
  background: rgba(20,20,22,0.55); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.3), inset 0 1px 0 rgba(255,255,255,0.35), 0 6px 20px rgba(0,0,0,0.4);
  transition: transform 0.4s cubic-bezier(0.3, 1.36, 0.5, 1), background 0.25s ease, box-shadow 0.3s ease; }
.vtv-card:hover .vtv-play, .vtv-card:focus-visible .vtv-play { transform: scale(1.14); background: rgba(var(--c), 0.8);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,0.45), inset 0 1px 0 rgba(255,255,255,0.5), 0 0 26px rgba(var(--c), 0.55); }
.vtv-play svg { width: 15px; height: 15px; margin-left: 2px; fill: currentColor; }
.vtv-len { position: absolute; left: 9px; bottom: 8px; z-index: 1; font-family: 'Geist Mono', monospace; font-size: 9.5px; font-weight: 500; letter-spacing: 0.12em; color: rgba(255,255,255,0.9); }
.vtv-words { display: flex; flex-direction: column; gap: 16px; min-width: 0; flex: 1; padding: 8px 0 6px; }
.vtv-tag { display: inline-flex; align-items: center; gap: 8px; font-family: 'Geist Mono', monospace; font-size: 9.5px; font-weight: 500; letter-spacing: 0.2em; text-transform: uppercase; color: rgba(var(--c), 0.95); }
.vtv-tag i { width: 5px; height: 5px; border-radius: 50%; background: rgb(var(--c)); box-shadow: 0 0 10px rgba(var(--c), 0.7); }
.vtv-quote { margin: 0; flex: 1; font-family: 'Switzer', sans-serif; font-size: clamp(15px, 1.55vw, 17px); line-height: 1.55; letter-spacing: -0.005em; color: rgba(255,255,255,0.9); }
.vtv-who { font-family: 'Switzer', sans-serif; font-size: 15px; font-weight: 500; letter-spacing: -0.005em; color: rgba(255,255,255,0.95); }
@media (max-width: 640px) { .vtv-card { gap: 16px; padding: 14px 16px 14px 14px; } .vtv-still { width: 108px; } .vtv-words { gap: 12px; padding: 4px 0; } }

.vtv-over { position: fixed; inset: 0; z-index: 2000; display: flex; align-items: center; justify-content: center; padding: 20px;
  background: rgba(0,0,0,0.86); -webkit-backdrop-filter: blur(14px); backdrop-filter: blur(14px); animation: vtvIn 0.25s ease both; }
.vtv-frame { position: relative; height: min(86vh, 860px); max-width: calc(100vw - 32px); aspect-ratio: 9 / 16; border-radius: 22px; overflow: hidden; background: #000;
  box-shadow: 0 0 0 1px rgba(255,255,255,0.12), 0 40px 120px rgba(0,0,0,0.8), 0 0 80px rgba(var(--c), 0.14); animation: vtvUp 0.45s cubic-bezier(0.22,1,0.36,1) both; }
.vtv-frame video { width: 100%; height: 100%; display: block; object-fit: cover; background: #000; }
.vtv-x { all: unset; position: absolute; top: 12px; right: 12px; width: 38px; height: 38px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center;
  color: #fff; background: rgba(20,20,22,0.6); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px); box-shadow: inset 0 0 0 1px rgba(255,255,255,0.25); }
.vtv-x:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
.vtv-x svg { width: 14px; height: 14px; stroke: currentColor; stroke-width: 2; fill: none; }
@keyframes vtvIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes vtvUp { from { opacity: 0; transform: translateY(18px) scale(0.96); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .vtv-over, .vtv-frame { animation: none; } .vtv-card, .vtv-play, .vtv-still img { transition: none; } }
`;

function Player({ item, rgb, onClose }) {
  const closeRef = useRef(null);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = was; };
  }, [onClose]);
  return createPortal(
    <div className="vtv-over" style={{ '--c': rgb }} role="dialog" aria-modal="true" aria-label={`${item.name}: video`} onClick={onClose}>
      <style>{CSS}</style>
      <div className="vtv-frame" onClick={(e) => e.stopPropagation()}>
        <video src={`/testimonials/${item.id}.mp4`} poster={`/testimonials/${item.id}-poster.jpg`} controls autoPlay playsInline preload="auto" />
        <button ref={closeRef} type="button" className="vtv-x" aria-label="Close" onClick={onClose}>
          <svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 2l10 10M12 2L2 12" strokeLinecap="round" /></svg>
        </button>
      </div>
    </div>,
    document.body,
  );
}

export default function VideoTestimonials({ color, lang = 'en' }) {
  const [open, setOpen] = useState(null);
  const item = VIDEO_TESTIMONIALS.find((v) => v.id === open);
  return (
    <>
      <style>{CSS}</style>
      {VIDEO_TESTIMONIALS.map((v) => (
        <button key={v.id} type="button" className="vtv-card" style={{ '--c': color.rgb }} onClick={() => setOpen(v.id)}
          aria-label={`${lang === 'es' ? 'Ver el video de' : 'Watch the video from'} ${v.name}, ${say(v.role, lang)}`}>
          <span className="vtv-still">
            <img src={`/testimonials/${v.id}-poster.jpg`} alt="" loading="lazy" draggable={false} />
            <span className="vtv-play"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.6v12.8a.6.6 0 0 0 .92.5l10-6.4a.6.6 0 0 0 0-1L3.92 1.1A.6.6 0 0 0 3 1.6z" /></svg></span>
            <span className="vtv-len">{v.length}</span>
          </span>
          <span className="vtv-words">
            <span className="vtv-tag"><i />{lang === 'es' ? 'Ver video' : 'Watch video'}</span>
            <span className="vtv-quote">{say(v.quote, lang)}</span>
            <span className="vtv-who">
              {v.name} <span style={{ color: 'rgba(255,255,255,0.45)' }}>|</span>{' '}
              <span style={{ color: `rgba(${color.rgb},0.9)` }}>{say(v.role, lang)}</span>
            </span>
          </span>
        </button>
      ))}
      {item && <Player item={item} rgb={color.rgb} onClose={() => setOpen(null)} />}
    </>
  );
}
