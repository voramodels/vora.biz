// The 3D cat, standing on the site (the footer's wordmark). This is the portal's small cat, carried over whole: the same
// model, materials and behaviour (src/cat3d is a copy of apps/portal/src/hubcat in the portal's repository; change it
// there first). On a device that can run it, three.js and the model load once the page is idle and the cat is near the
// screen. Anywhere else (Data Saver, a slow connection, little memory, software WebGL, a lost context, frames that keep
// running late) it shows `fallback`, which here is nothing: the footer is whole without it.
//
//   ring     the four asterisks go round it at rest; a press makes it celebrate
//   onLive   it has arrived
//   onPress  it was pressed
import React, { useEffect, useRef, useState } from 'react';
import { deviceTier, skipCat } from '../tier.js';

// see-through, and the laptop's low-power GPU is plenty for a stage this small
const GL_ATTRS = { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'default', failIfMajorPerformanceCaveat: true };
const whenIdle = (fn) => (window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 1500 }) : window.setTimeout(fn, 400));
const cancelIdle = (id) => (window.cancelIdleCallback ? window.cancelIdleCallback(id) : window.clearTimeout(id));
const query = (key) => { try { return new URLSearchParams(window.location.search).get(key); } catch { return null; } };

// the first visit of a session prints the cat from its base up; later ones fade it in
function bootKind(name) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 'reduced';
  try {
    const key = `vora.minicat.${name}`;
    if (sessionStorage.getItem(key)) return 'return';
    sessionStorage.setItem(key, '1');
  } catch { /* storage blocked: every visit prints */ }
  return 'full';
}

export default function MiniCat({ name, mood = 'idle', party = 0, ring = false, still = false, className, style, fallback = null, onLive, onPress }) {
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const moodRef = useRef(mood);
  const partied = useRef(0);
  const [clip, setClip] = useState(() => query('stage') === 'clip' || skipCat());
  moodRef.current = mood;
  const partyRef = useRef(party);
  partyRef.current = party;
  const stillRef = useRef(still);
  stillRef.current = still;
  const cbRef = useRef({});
  cbRef.current = { onLive, onPress };
  const sync = () => {
    const api = apiRef.current;
    if (!api) return;
    api.setStill(stillRef.current);
    api.setMood(moodRef.current);
    if (partyRef.current > partied.current) { partied.current = partyRef.current; api.celebrate(); }
  };

  useEffect(() => {
    const stage = stageRef.current, canvas = canvasRef.current;
    if (clip || !stage || !canvas) return undefined;
    let alive = true, api = null;
    const debug = query('catdebug') !== null;        // window.__minicat, for looking at it
    const giveUp = () => { api?.destroy(); api = null; apiRef.current = null; if (alive) setClip(true); };
    const start = async () => {
      if (!alive) return;
      const gl = canvas.getContext('webgl2', GL_ATTRS);
      if (!gl) { giveUp(); return; }
      const tier = deviceTier(gl);
      if (tier === 'off') { gl.getExtension('WEBGL_lose_context')?.loseContext(); giveUp(); return; }
      try {
        const { createMiniCat } = await import('./engine.js');
        if (!alive) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return; }
        const made = await createMiniCat(stage, {
          canvas, gl, tier, ring,
          onEvent: ({ type }) => { if (type === 'lost' || type === 'tooslow') giveUp(); else if (type === 'live') cbRef.current.onLive?.(); },
        });
        if (!alive) { made.destroy(); return; }
        api = made;
        apiRef.current = made;
        if (debug) window.__minicat = made;
        sync();
        made.boot(bootKind(name));
      } catch (err) {
        if (debug) console.error('mini cat', err);
        giveUp();
      }
    };
    const idle = whenIdle(start);
    return () => { alive = false; cancelIdle(idle); api?.destroy(); apiRef.current = null; };
  }, [clip, name, ring]);

  useEffect(sync, [mood, party, still]);

  if (clip) return fallback;
  return (
    <div className={className} style={style} ref={stageRef} aria-hidden="true" onPointerDown={() => cbRef.current.onPress?.()}>
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', cursor: 'pointer', touchAction: 'pan-y', WebkitTapHighlightColor: 'transparent' }} />
    </div>
  );
}
