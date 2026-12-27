// artifactProbe.js
//
// At startup, HEAD-checks every artifact URL declared in the config registry
// (`artifacts[]` in shared/benchmark-registry.json) and probes the browser
// capabilities (`requires[]`) so the UI can say — before a run — which configs
// will really execute and which will fall back to simulation, and why.
//
// The results of an actual run (executionMode/fallbackReason) are authoritative;
// this probe only predicts them.

import { artifactMissingReason, capabilityReason, REASONS } from './executionMode';

/** Repo path ("public/wasm/swarm.js") → served URL ("<PUBLIC_URL>/wasm/swarm.js"). */
export function artifactUrl(repoPath, publicUrl = process.env.PUBLIC_URL || '') {
  return `${publicUrl}/${repoPath.replace(/^public\//, '')}`;
}

/**
 * artifactUrl() made absolute against the page. PUBLIC_URL is relative (homepage
 * "./"), and import() would otherwise resolve it against the bundle in static/js/,
 * not against the page.
 */
export function assetUrl(repoPath, base = document.baseURI) {
  return new URL(artifactUrl(repoPath), base).href;
}

// A module with nothing but one 64-bit memory; it validates only with Memory64.
const MEMORY64_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 5, 3, 1, 4, 0]);

/**
 * True if `url` is served as a real file. Dev servers and SPA hosts answer a
 * missing file with index.html and status 200, so an HTML content-type is
 * treated as "missing". Falls back to GET when the host rejects HEAD.
 */
export async function urlExists(url, fetchImpl = (typeof fetch === 'function' ? fetch : null)) {
  if (!fetchImpl) return false;
  const isHtml = (res) => (res.headers.get('content-type') || '').includes('text/html');
  try {
    const head = await fetchImpl(url, { method: 'HEAD' });
    if (head.ok) return !isHtml(head);
    if (head.status !== 405 && head.status !== 501) return false;
    const get = await fetchImpl(url, { method: 'GET', headers: { Range: 'bytes=0-0' } });
    return get.ok && !isHtml(get);
  } catch {
    return false;
  }
}

/**
 * HEAD-check all artifacts declared by `configs`. Each distinct URL is fetched once.
 * @returns {Promise<Object<string,{required:string[], missing:string[], available:boolean}>>}
 *          keyed by config id; configs without artifacts are omitted.
 */
export async function probeArtifacts(configs, { fetchImpl, publicUrl } = {}) {
  const wanted = configs.filter((c) => Array.isArray(c.artifacts) && c.artifacts.length > 0);
  const paths = [...new Set(wanted.flatMap((c) => c.artifacts))];
  const present = new Map();
  await Promise.all(paths.map(async (p) => {
    present.set(p, await urlExists(artifactUrl(p, publicUrl), fetchImpl));
  }));

  const out = {};
  wanted.forEach((c) => {
    const missing = c.artifacts.filter((p) => !present.get(p));
    out[c.id] = { required: [...c.artifacts], missing, available: missing.length === 0 };
  });
  return out;
}

/** Browser capabilities referenced by registry `requires[]`. */
export async function probeCapabilities(win = typeof window !== 'undefined' ? window : {}, doc = typeof document !== 'undefined' ? document : null) {
  let webgpu = false;
  if (win.navigator && win.navigator.gpu) {
    try { webgpu = !!(await win.navigator.gpu.requestAdapter()); } catch { webgpu = false; }
  }
  let webgl2 = false;
  try { webgl2 = !!(doc && doc.createElement('canvas').getContext('webgl2')); } catch { webgl2 = false; }
  let memory64 = false;
  try { memory64 = WebAssembly.validate(MEMORY64_PROBE); } catch { memory64 = false; }
  return {
    webgpu,
    webgl2,
    memory64,
    crossOriginIsolation: !!win.crossOriginIsolated && typeof win.SharedArrayBuffer !== 'undefined',
  };
}

let probePromise = null;

/** Run (once per page load) the full probe. Pass `force` to re-probe. */
export function runProbe(configs, { force = false, ...opts } = {}) {
  if (!probePromise || force) {
    probePromise = Promise.all([probeArtifacts(configs, opts), probeCapabilities()])
      .then(([artifacts, capabilities]) => ({ artifacts, capabilities, probedAt: new Date().toISOString() }));
  }
  return probePromise;
}

/**
 * Predict how a config will execute given a probe result.
 * @returns {{executionMode:'real'|'simulated', fallbackReason?:string}|null} null while probing
 */
export function predictExecution(config, probe) {
  if (!probe) return null;
  const art = probe.artifacts[config.id];
  if (art && !art.available) {
    return { executionMode: 'simulated', fallbackReason: artifactMissingReason(art.missing) };
  }
  for (const cap of config.requires || []) {
    if (!probe.capabilities[cap]) {
      return { executionMode: 'simulated', fallbackReason: capabilityReason(cap) };
    }
  }
  const status = config.compilation && config.compilation.status;
  if (!art && !(config.requires && config.requires.length) && status === 'simulated') {
    return { executionMode: 'simulated', fallbackReason: config.simulatedReason || REASONS.byDesign };
  }
  return { executionMode: 'real' };
}
