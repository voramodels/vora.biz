// The B2B chapter: two sentences and one way to write to James. The words arrive a few at a time when the chapter
// opens, a hairline draws under them, and the address stands on a strip of glass with a way to copy it (a mail link
// does nothing on a computer with no mail app set up, so the address itself is always in reach).
import React, { useState } from 'react';

// James's wording, 2026-12-08. Messages go to his own inbox, not the hiring one.
export const B2B_TO = 'james@vora.biz';
export const B2B_LEAD = 'Vora specializes in going extremely viral with organic social media.';
export const B2B_REST = 'If you have a business proposition that could complement this, and you think AI organic marketing is what you need, explain the opportunity, and we will look forward to hearing from you.';
const SUBJECT = 'Business opportunity for Vora';

const CSS = `
.vb2b { max-width: 860px; }
.vb2b-w { display: inline-block; opacity: 0; transform: translateY(0.5em); filter: blur(6px); }
.vb2b.is-open .vb2b-w { animation: vb2bWord 0.7s cubic-bezier(0.22,1,0.36,1) both; animation-delay: calc(var(--i) * 26ms + 120ms); }
@keyframes vb2bWord { to { opacity: 1; transform: none; filter: blur(0); } }
.vb2b-lead { margin: 0; font-family: 'Switzer', 'Inter', system-ui, sans-serif; font-weight: 600; font-size: clamp(22px, 2.9vw, 36px);
  line-height: 1.14; letter-spacing: -0.03em; color: #fff; text-wrap: balance; }
.vb2b-rest { margin: 18px 0 0; max-width: 680px; font-family: 'Switzer', 'Inter', system-ui, sans-serif; font-weight: 400;
  font-size: clamp(15.5px, 1.6vw, 18px); line-height: 1.55; letter-spacing: -0.008em; color: rgba(255,255,255,0.68); }
.vb2b-rule { height: 1px; margin: 30px 0 26px; background: linear-gradient(90deg, rgba(var(--c),0.9), rgba(var(--c),0.25) 38%, rgba(255,255,255,0.08) 70%, transparent);
  transform: scaleX(0); transform-origin: left; }
.vb2b.is-open .vb2b-rule { animation: vb2bRule 1.1s cubic-bezier(0.22,1,0.36,1) 0.75s both; }
@keyframes vb2bRule { to { transform: scaleX(1); } }
.vb2b-act { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; opacity: 0; transform: translateY(10px); }
.vb2b.is-open .vb2b-act { animation: vb2bUp 0.7s cubic-bezier(0.22,1,0.36,1) 1s both; }
@keyframes vb2bUp { to { opacity: 1; transform: none; } }
.vb2b-mail { position: relative; overflow: hidden; display: inline-flex; align-items: center; gap: 12px; padding: 14px 22px 14px 18px; border-radius: 999px;
  text-decoration: none; color: #fff; font-family: 'Switzer', 'Inter', system-ui, sans-serif; font-weight: 600; font-size: 16px; letter-spacing: -0.012em;
  border: 1px solid rgba(255,255,255,0.16);
  background: linear-gradient(180deg, rgba(255,255,255,0.09), rgba(255,255,255,0.025));
  -webkit-backdrop-filter: blur(12px) saturate(150%); backdrop-filter: blur(12px) saturate(150%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.14), 0 18px 44px -26px rgba(var(--c),0.9);
  transition: transform 0.35s cubic-bezier(0.22,1,0.36,1), border-color 0.3s ease, box-shadow 0.35s ease; }
.vb2b-mail::after { content: ''; position: absolute; top: 0; bottom: 0; left: -40%; width: 34%; pointer-events: none;
  background: linear-gradient(100deg, transparent, rgba(255,255,255,0.22), transparent); transform: translateX(0) skewX(-18deg); opacity: 0; }
.vb2b-mail:hover { transform: translateY(-2px); border-color: rgba(var(--c),0.75);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.2), 0 0 0 1px rgba(var(--c),0.25), 0 22px 54px -22px rgba(var(--c),1); }
.vb2b-mail:hover::after { opacity: 1; transform: translateX(520%) skewX(-18deg); transition: transform 0.9s cubic-bezier(0.22,1,0.36,1); }
.vb2b-mail:active { transform: translateY(0); }
.vb2b-mail:focus-visible, .vb2b-copy:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }
.vb2b-ico { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: rgba(var(--c),0.22); color: #fff;
  box-shadow: 0 0 18px rgba(var(--c),0.45); }
.vb2b-copy { appearance: none; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; padding: 13px 16px; border-radius: 999px;
  border: 1px solid rgba(255,255,255,0.09); background: transparent; color: rgba(255,255,255,0.6);
  font-family: 'Geist Mono', ui-monospace, monospace; font-size: 11px; font-weight: 500; letter-spacing: 0.14em; text-transform: uppercase;
  transition: color 0.25s ease, border-color 0.25s ease, background 0.25s ease; }
.vb2b-copy:hover { color: #fff; border-color: rgba(255,255,255,0.24); background: rgba(255,255,255,0.04); }
.vb2b-copy.is-done { color: #22C55E; border-color: rgba(34,197,94,0.45); }
@media (max-width: 640px) { .vb2b-mail { font-size: 15px; padding: 13px 18px 13px 14px; } .vb2b-rule { margin: 24px 0 22px; } }
@media (prefers-reduced-motion: reduce) {
  .vb2b-w, .vb2b-act { opacity: 1; transform: none; filter: none; animation: none !important; }
  .vb2b-rule { transform: none; animation: none !important; }
  .vb2b-mail, .vb2b-mail::after { transition: none; }
}
`;

// each word is its own piece so the sentence can arrive a few words at a time; the spaces stay real text
function Words({ text, from = 0 }) {
  return text.split(' ').map((w, i) => (
    <React.Fragment key={i}>
      <span className="vb2b-w" style={{ '--i': from + i }}>{w}</span>{' '}
    </React.Fragment>
  ));
}

export default function B2BPanel({ color, expanded, onWrite }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(B2B_TO); } catch {
      const t = document.createElement('textarea');
      t.value = B2B_TO; t.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } catch { /* nothing more to try */ }
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const leadWords = B2B_LEAD.split(' ').length;
  return (
    <div className={`vb2b${expanded ? ' is-open' : ''}`} style={{ '--c': color.rgb }}>
      <style>{CSS}</style>
      <p className="vb2b-lead"><Words text={B2B_LEAD} /></p>
      <p className="vb2b-rest"><Words text={B2B_REST} from={leadWords} /></p>
      <div className="vb2b-rule" aria-hidden="true" />
      <div className="vb2b-act">
        <a className="vb2b-mail" href={`mailto:${B2B_TO}?subject=${encodeURIComponent(SUBJECT)}`} onClick={onWrite}>
          <span className="vb2b-ico" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="5" width="18" height="14" rx="2.5" /><path d="M3.5 7.5 12 13.5l8.5-6" />
            </svg>
          </span>
          {B2B_TO}
        </a>
        <button type="button" className={`vb2b-copy${copied ? ' is-done' : ''}`} onClick={copy} aria-live="polite">
          {copied ? 'Copied' : 'Copy address'}
        </button>
      </div>
    </div>
  );
}
