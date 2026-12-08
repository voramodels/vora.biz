// The hero's moving parts that are worth a download of their own (they share the wordmark's outlines):
//
//   HeroMark    the wordmark as a solid, lit object (heroMark.js), laid exactly over the logo picture. The picture is
//               what the page paints first; this fades in on top of it and tells the page (`onLive`) to let it go.
//   HeroStars   a few loose asterisks, the page's own bullet, hanging in the dark at different depths. Each is drawn
//               once; after that only its position changes, which costs the page nothing.
//
// A device that asks for less motion never loads this file: it keeps the picture and a plain background.
import React, { useEffect, useRef } from 'react';
import { createHeroMark, starSprite, STAR_COLOURS } from './heroMark.js';

const query = (key) => { try { return new URLSearchParams(window.location.search).get(key); } catch { return null; } };

export default function HeroMark({ height, onLive }) {
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const liveRef = useRef(onLive);
  liveRef.current = onLive;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const api = createHeroMark(canvas, {
      height,
      onLive: () => { canvas.style.opacity = '1'; liveRef.current?.(); },
    });
    apiRef.current = api;
    if (query('markdebug') !== null) window.__hero = api;
    // a click anywhere on the hero turns the asterisk once (the page sends this; HeroField ripples on the same event)
    const onClick = () => api.spin();
    window.addEventListener('vora:hero-click', onClick);
    return () => { window.removeEventListener('vora:hero-click', onClick); api.destroy(); apiRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { apiRef.current?.resize(height); }, [height]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ position: 'absolute', display: 'block', pointerEvents: 'none', opacity: 0, transition: 'opacity 0.55s ease', willChange: 'transform' }}
    />
  );
}

// where each one hangs: x, y in % of the hero, size in px, colour, how far out of focus, how near (parallax)
const STARS = [
  { x: 9, y: 24, size: 92, c: 'v', soft: 1.6, near: 0.7, turn: -14, takes: 15 },
  { x: 90, y: 18, size: 64, c: 'r', soft: 0, near: 1, turn: 18, takes: 12 },
  { x: 84, y: 62, size: 150, c: 'star', soft: 4, near: 1.9, turn: -10, takes: 19 },
  { x: 14, y: 69, size: 54, c: 'a', soft: 0.6, near: 0.9, turn: 22, takes: 13 },
  { x: 31, y: 11, size: 30, c: 'star', soft: 0, near: 0.4, turn: -26, takes: 10 },
];
const STARS_PHONE = [
  { x: 10, y: 13, size: 46, c: 'v', soft: 1, near: 0.7, turn: -14, takes: 15 },
  { x: 88, y: 9, size: 34, c: 'r', soft: 0, near: 1, turn: 18, takes: 12 },
  { x: 90, y: 71, size: 78, c: 'star', soft: 3.5, near: 1.6, turn: -10, takes: 19 },
  { x: 8, y: 77, size: 30, c: 'a', soft: 0.4, near: 0.9, turn: 22, takes: 13 },
];

export function HeroStars({ phone = false }) {
  const rootRef = useRef(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const anims = [];
    const holders = (phone ? STARS_PHONE : STARS).map((st, i) => {
      const hold = document.createElement('div');
      hold.style.cssText = `position:absolute;left:${st.x}%;top:${st.y}%;width:0;height:0;transition:transform 0.9s cubic-bezier(0.22,1,0.36,1);will-change:transform;`;
      const sprite = starSprite(st.size, STAR_COLOURS[st.c], st.soft);
      sprite.style.cssText += `position:absolute;left:${-st.size / 2}px;top:${-st.size / 2}px;opacity:0;`;
      hold.appendChild(sprite);
      root.appendChild(hold);
      if (sprite.animate) {
        const rest = st.soft > 3 ? 0.72 : 0.92;
        sprite.animate([{ opacity: 0, transform: `scale(0.6) rotate(${st.turn * 2}deg)` }, { opacity: rest, transform: `scale(1) rotate(${st.turn}deg)` }],
          { duration: 1400, delay: 500 + i * 140, easing: 'cubic-bezier(0.22,1,0.36,1)', fill: 'both' });
        const a = sprite.animate([
          { transform: `translate3d(0,0,0) rotate(${st.turn}deg)` },
          { transform: `translate3d(${(i % 2 ? -1 : 1) * 6}px,${-10 - st.near * 6}px,0) rotate(${st.turn + (i % 2 ? -9 : 9)}deg)` },
        ], { duration: st.takes * 1000, delay: 1900 + i * 140, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' });
        anims.push(a);
      } else sprite.style.opacity = '0.9';
      return { hold, near: st.near };
    });
    // the nearer ones move more as the pointer moves
    let raf = 0, mx = 0, my = 0;
    const apply = () => {
      raf = 0;
      for (const h of holders) h.hold.style.transform = `translate3d(${(-mx * h.near * 16).toFixed(1)}px,${(-my * h.near * 11).toFixed(1)}px,0)`;
    };
    const onMove = (e) => {
      if (e.pointerType === 'touch') return;
      mx = e.clientX / window.innerWidth * 2 - 1; my = e.clientY / window.innerHeight * 2 - 1;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    // nothing runs while the hero is off screen
    const io = new IntersectionObserver((entries) => {
      const on = entries.some((e) => e.isIntersecting);
      for (const a of anims) { if (on) a.play(); else a.pause(); }
    });
    io.observe(root);
    return () => {
      window.removeEventListener('pointermove', onMove);
      io.disconnect();
      cancelAnimationFrame(raf);
      for (const a of anims) a.cancel();
      root.textContent = '';
    };
  }, [phone]);
  return <div ref={rootRef} aria-hidden="true" style={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }} />;
}
