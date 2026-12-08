// Which version of the cat a device gets, decided before the engine is downloaded (the same rules as the vora.biz
// hologram, src/holo/tier.js in vora-deploy):
//
//   full  the cat as designed
//   lite  1x resolution, no MSAA, a shorter bloom, half the aura
//   off   nothing: the hub stays as it was
//
// The engine checks again while it runs: frames that keep running late step quality down, then hand back to nothing.

// The context the cat runs on. A browser that would draw WebGL in software says no instead of crawling.
export const GL_ATTRS = {
  alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false,
  powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true,
};

// Data Saver, a 2G or 3G connection, 2 GB of memory or less, or two cores or fewer: no cat, and nothing is fetched.
export function skipCat(nav = typeof navigator !== 'undefined' ? navigator : {}) {
  const c = nav.connection;
  if (c && (c.saveData || /(^|-)[23]g$/.test(c.effectiveType || ''))) return true;
  if (nav.deviceMemory && nav.deviceMemory <= 2) return true;
  if (nav.hardwareConcurrency && nav.hardwareConcurrency <= 2) return true;
  return false;
}

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render/i;
const WEAK = [
  /mali-(4\d\d|t\d+|g(31|51|52|57))\b/i,      // ARM entry level
  /adreno\D*([1-5]\d\d|6[01]\d)\b/i,          // Qualcomm Adreno up to the 61x
  /powervr|imagination|\bge8\d{3}\b|rogue/i,   // PowerVR
  /intel.*\b(hd|uhd) graphics/i,               // laptop integrated graphics
];

export function rendererName(gl) {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch {
    return '';
  }
}

export function deviceTier(gl, nav = typeof navigator !== 'undefined' ? navigator : {}) {
  const gpu = rendererName(gl);
  if (SOFTWARE.test(gpu)) return 'off';
  if (WEAK.some((re) => re.test(gpu))) return 'lite';
  if (nav.deviceMemory && nav.deviceMemory <= 4) return 'lite';
  return 'full';
}
