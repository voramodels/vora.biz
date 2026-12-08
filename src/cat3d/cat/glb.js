// Reads cat.glb without three's GLTFLoader. The file is ours (build.mjs writes it) and uses a small, known part of
// glTF: one binary buffer, meshopt-compressed views, one primitive per mesh, node translations, one PNG. A reader for
// just that keeps the hub's chunk about 20 KB lighter than the general loader.

import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Group, Mesh, NearestFilter, Texture } from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const ARRAYS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const NAMES = { POSITION: 'position', NORMAL: 'normal', TEXCOORD_0: 'uv' };

export async function readGlb(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`cat.glb: HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('cat.glb is not a GLB');
  const jsonLength = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLength)));
  const bin = new Uint8Array(buf, 20 + jsonLength + 8, dv.getUint32(20 + jsonLength, true));

  await MeshoptDecoder.ready;
  const views = json.bufferViews.map((v) => {
    const ext = v.extensions?.EXT_meshopt_compression;
    if (!ext) return bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
    const out = new Uint8Array(ext.count * ext.byteStride);
    const src = bin.subarray(ext.byteOffset || 0, (ext.byteOffset || 0) + ext.byteLength);
    MeshoptDecoder.decodeGltfBuffer(out, ext.count, ext.byteStride, src, ext.mode, ext.filter || 'NONE');
    return out;
  });

  const accessor = (i) => {
    const a = json.accessors[i], view = views[a.bufferView], T = ARRAYS[a.componentType], n = SIZE[a.type];
    const stride = (json.bufferViews[a.bufferView].byteStride || n * T.BYTES_PER_ELEMENT) / T.BYTES_PER_ELEMENT;
    const src = new T(view.buffer, view.byteOffset, view.byteLength / T.BYTES_PER_ELEMENT);
    if (stride === n) return { array: src.slice(0, a.count * n), n, normalized: !!a.normalized };
    const array = new T(a.count * n);   // padded strides (byte normals, two-short uvs) unpacked
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) array[k * n + c] = src[k * stride + c];
    return { array, n, normalized: !!a.normalized };
  };

  const geometries = json.meshes.map((m) => {
    const p = m.primitives[0], g = new BufferGeometry();
    for (const [name, i] of Object.entries(p.attributes)) {
      const { array, n, normalized } = accessor(i);
      g.setAttribute(NAMES[name] || name.toLowerCase(), new BufferAttribute(array, n, normalized));
    }
    g.setIndex(new BufferAttribute(accessor(p.indices).array, 1));
    g.userData.material = json.materials?.[p.material]?.name;
    return g;
  });

  const build = (i) => {
    const n = json.nodes[i];
    const o = n.mesh != null ? new Mesh(geometries[n.mesh]) : new Group();
    o.name = n.name || '';
    if (n.translation) o.position.fromArray(n.translation);
    if (n.extras) o.userData = { ...n.extras };
    for (const c of n.children || []) o.add(build(c));
    return o;
  };
  const root = new Group();
  root.name = json.scenes[0].name || '';
  root.userData = { ...(json.scenes[0].extras || {}) };
  for (const i of json.scenes[0].nodes) root.add(build(i));

  const textures = await Promise.all((json.images || []).map(async (im) => {
    const bytes = views[im.bufferView];
    const bitmap = await createImageBitmap(new Blob([bytes], { type: im.mimeType }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = new Texture(bitmap);
    t.flipY = false;   // glTF images run top-down
    t.magFilter = t.minFilter = NearestFilter;
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  }));

  return { root, textures };
}
