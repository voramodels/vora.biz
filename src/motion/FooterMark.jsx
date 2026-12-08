// The footer's wordmark with the cat standing on it (footerMark.js draws the glass; the cat is the portal's 3D one).
// The box holds its height from the first paint. The cat's code and model are fetched only when the footer is a
// screen away, on a device that can run it.
import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createFooterMark, markLayout } from './footerMark.js';
import { quietDevice } from './quiet.js';

const MiniCat = lazy(() => import('../cat3d/mini/MiniCat.jsx'));
const query = (key) => { try { return new URLSearchParams(window.location.search).get(key); } catch { return null; } };

export default function FooterMark() {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const [layout, setLayout] = useState(() => markLayout(typeof window !== 'undefined' ? Math.min(1180, window.innerWidth - 32) : 1100));
  const [near, setNear] = useState(false);
  const [quiet] = useState(() => quietDevice());

  useEffect(() => {
    const box = boxRef.current, canvas = canvasRef.current;
    if (!box || !canvas) return undefined;
    const api = createFooterMark(canvas, box, { still: quiet, onLayout: setLayout });
    apiRef.current = api;
    if (query('markdebug') !== null) window.__mark = api;
    return () => { api.destroy(); apiRef.current = null; };
  }, [quiet]);

  // the cat: asked for one screen before the footer arrives
  useEffect(() => {
    const box = boxRef.current;
    if (!box || quiet || query('cat') === 'off') return undefined;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setNear(true); io.disconnect(); }
    }, { rootMargin: '900px 0px' });
    io.observe(box);
    return () => io.disconnect();
  }, [quiet]);

  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      style={{ position: 'relative', width: '100%', maxWidth: 1180, margin: '0 auto', height: layout.height, overflow: 'visible' }}
    >
      <canvas
        ref={canvasRef}
        style={{
          position: 'absolute', left: 0, top: 0, display: 'block', pointerEvents: 'none',
          // the letters go down into the dark
          WebkitMaskImage: 'linear-gradient(to bottom, #000 0%, #000 60%, rgba(0,0,0,0.3) 100%)',
          maskImage: 'linear-gradient(to bottom, #000 0%, #000 60%, rgba(0,0,0,0.3) 100%)',
        }}
      />
      {near && (
        <Suspense fallback={null}>
          <MiniCat
            name="footer"
            ring
            onLive={() => apiRef.current?.setCat(true)}
            onPress={() => apiRef.current?.poke()}
            style={{ position: 'absolute', left: layout.cat.left, top: layout.cat.top, width: layout.cat.width, height: layout.cat.height }}
          />
        </Suspense>
      )}
    </div>
  );
}
