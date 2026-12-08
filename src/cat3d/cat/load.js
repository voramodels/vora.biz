// Load the baked cat (public/hubcat/cat.glb) and dress it: the materials from materials.js, the tail (built here from
// the bake's spline so it can swish), and the point aura sampled from the surfaces. The coin's geometry is handed to
// the world, which places the coins.

import { BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, Group, Mesh, Points, Vector3 } from 'three';
import { mulberry32 } from '../motion.js';
import { readGlb } from './glb.js';
import { auraMaterial, createLights, eyeMaterial, idMaterial, ledMaterial, vinylMaterial } from './materials.js';

export async function loadCat(url, { seed = 7, aura = 6000 } = {}) {
  const { root, textures } = await readGlb(url);
  const meta = root.userData.hubcat;
  if (!meta) throw new Error('cat.glb has no hubcat extras');
  const get = (name) => root.getObjectByName(name);
  const cat = get('vora-cat'), body = get('body'), head = get('head'), mark = get('mark');
  const eyes = { l: get('eye-l'), r: get('eye-r') };
  const coin = get('coin');
  coin.removeFromParent();
  const lights = createLights();
  const rnd = mulberry32(seed);

  const vinyl = vinylMaterial(lights, { part: 'body' });
  const headVinyl = vinylMaterial(lights, { part: 'head', ears: meta.ears });
  const tailVinyl = vinylMaterial(lights, { part: 'tail', tail: meta.tail });
  body.material = vinyl;
  head.material = headVinyl;
  const eyeMats = {};
  for (const s of ['l', 'r']) {
    const e = meta.eyes[s];
    const half = [Math.max(...e.outline.map(([x]) => Math.abs(x - e.centre[0]))), Math.max(...e.outline.map(([, y]) => Math.abs(y - e.centre[1])))];
    eyes[s].material = eyeMats[s] = eyeMaterial(lights, { ...e, half });
  }
  const grid = textures[0];
  const led = ledMaterial(lights, grid, [meta.mark.cols, meta.mark.rows]);
  mark.material = led;
  mark.renderOrder = 2;

  const tail = new Mesh(tailGeometry(meta.tail), tailVinyl);
  tail.name = 'tail';
  body.add(tail);

  // The head's aura rides its own pivot, which follows the head on a slower spring (the rig turns it), so the points
  // trail a fast head turn the way ChatDog's fur did.
  const headAura = new Group();
  headAura.name = 'head-aura';
  headAura.position.copy(head.position);
  cat.add(headAura);
  const auraMat = auraMaterial(lights);
  const auraObjs = sampleAura([head, body], aura, rnd).map(({ owner, geometry }) => {
    const p = new Points(geometry, auraMat);
    p.renderOrder = 3;
    (owner === head ? headAura : owner).add(p);
    return p;
  });

  root.traverse((o) => { o.frustumCulled = false; });

  // overlay check: flat ids instead of shading
  const saved = new Map();
  const id = idMaterial();
  function setId(on) {
    const vinylParts = [body, head, tail];
    if (on) {
      for (const o of vinylParts) { saved.set(o, o.material); o.material = id; }
      for (const s of ['l', 'r']) eyeMats[s].uniforms.uId.value = 1;
      led.uniforms.uId.value = 1;
      led.blending = 0; led.transparent = false; led.depthWrite = true; led.needsUpdate = true;
      auraObjs.forEach((p) => { p.visible = false; });
    } else {
      for (const [o, m] of saved) o.material = m;
      saved.clear();
      for (const s of ['l', 'r']) eyeMats[s].uniforms.uId.value = 0;
      led.uniforms.uId.value = 0;
      led.blending = 2; led.transparent = true; led.depthWrite = false; led.needsUpdate = true;
      auraObjs.forEach((p) => { p.visible = true; });
    }
  }

  function dispose() {
    const seen = new Set();
    root.traverse((o) => { if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); o.geometry.dispose(); } });
    coin.geometry.dispose();
    for (const m of [vinyl, headVinyl, tailVinyl, led, auraMat, id, eyeMats.l, eyeMats.r]) m.dispose();
    for (const t of textures) { t.dispose(); t.image?.close?.(); }
  }

  return {
    root, cat, body, head, headAura, eyes, mark, tail, coin: coin.geometry, aura: auraObjs, meta, lights,
    materials: { vinyl, headVinyl, tailVinyl, eyes: eyeMats, led, aura: auraMat }, setId, dispose,
  };
}

// A tapered tube along the bake's spline (radius 0.06 to 0.02 HW), closed with a round tip.
export function tailGeometry({ points, radius }, along = 72, around = 18) {
  const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), false, 'centripetal');
  const frames = curve.computeFrenetFrames(along, false);
  const pos = [], nor = [], idx = [], along01 = [];
  const rAt = (t) => radius[0] + (radius[1] - radius[0]) * Math.pow(t, 0.85);
  const ring = (c, n, b, r) => {
    for (let j = 0; j < around; j++) {
      const a = (j / around) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const nx = n.x * ca + b.x * sa, ny = n.y * ca + b.y * sa, nz = n.z * ca + b.z * sa;
      pos.push(c.x + nx * r, c.y + ny * r, c.z + nz * r);
      nor.push(nx, ny, nz);
    }
  };
  for (let i = 0; i <= along; i++) {
    const t = i / along;
    ring(curve.getPointAt(t), frames.normals[i], frames.binormals[i], rAt(t));
    for (let j = 0; j < around; j++) along01.push(t);
  }
  // the round tip
  const tipC = curve.getPointAt(1), T = frames.tangents[along], n = frames.normals[along], b = frames.binormals[along], r1 = radius[1];
  const caps = 5;
  for (let k = 1; k <= caps; k++) {
    const a = (k / caps) * Math.PI / 2, rr = Math.cos(a) * r1, off = Math.sin(a) * r1;
    for (let j = 0; j < around; j++) {
      const ang = (j / around) * Math.PI * 2, ca = Math.cos(ang), sa = Math.sin(ang);
      const rx = n.x * ca + b.x * sa, ry = n.y * ca + b.y * sa, rz = n.z * ca + b.z * sa;
      pos.push(tipC.x + T.x * off + rx * rr, tipC.y + T.y * off + ry * rr, tipC.z + T.z * off + rz * rr);
      const nn = new Vector3(rx * Math.cos(a) + T.x * Math.sin(a), ry * Math.cos(a) + T.y * Math.sin(a), rz * Math.cos(a) + T.z * Math.sin(a)).normalize();
      nor.push(nn.x, nn.y, nn.z);
      along01.push(1);
    }
  }
  const rings = along + 1 + caps;
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * around + j, b2 = i * around + ((j + 1) % around), c = a + around, d = b2 + around;
      idx.push(a, b2, c, b2, d, c);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  g.setAttribute('aS', new Float32BufferAttribute(along01, 1));
  g.setIndex(idx);
  return g;
}

// Points spread over the surfaces by area, each with three random numbers for its size and drift.
function sampleAura(owners, count, rnd) {
  const tris = [];
  let total = 0;
  for (const owner of owners) {
    const g = owner.geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index;
    const n = I ? I.count : P.count;
    for (let t = 0; t < n; t += 3) {
      const ia = I ? I.getX(t) : t, ib = I ? I.getX(t + 1) : t + 1, ic = I ? I.getX(t + 2) : t + 2;
      const a = new Vector3().fromBufferAttribute(P, ia), b = new Vector3().fromBufferAttribute(P, ib), c = new Vector3().fromBufferAttribute(P, ic);
      const area = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).length() / 2;
      if (area <= 0) continue;
      total += area;
      tris.push({ owner, a, b, c, ia, ib, ic, N, cum: total });
    }
  }
  const per = new Map(owners.map((o) => [o, { pos: [], nor: [], seed: [] }]));
  for (let k = 0; k < count; k++) {
    const x = rnd() * total;
    let lo = 0, hi = tris.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tris[mid].cum < x) lo = mid + 1; else hi = mid; }
    const t = tris[lo];
    let u = rnd(), v = rnd();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const w = 1 - u - v;
    const p = new Vector3().addScaledVector(t.a, w).addScaledVector(t.b, u).addScaledVector(t.c, v);
    const na = new Vector3().fromBufferAttribute(t.N, t.ia), nb = new Vector3().fromBufferAttribute(t.N, t.ib), nc = new Vector3().fromBufferAttribute(t.N, t.ic);
    const n = na.multiplyScalar(w).addScaledVector(nb, u).addScaledVector(nc, v).normalize();
    const o = per.get(t.owner);
    o.pos.push(p.x, p.y, p.z); o.nor.push(n.x, n.y, n.z); o.seed.push(rnd(), rnd(), rnd());
  }
  return owners.filter((o) => per.get(o).pos.length).map((owner) => {
    const d = per.get(owner), g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(d.pos, 3));
    g.setAttribute('normal', new Float32BufferAttribute(d.nor, 3));
    g.setAttribute('aSeed', new Float32BufferAttribute(d.seed, 3));
    return { owner, geometry: g };
  });
}
