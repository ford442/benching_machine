import { assetUrl, urlExists } from './artifactProbe';
import { createStartupTarget } from './wasmStartup';
import { configurations } from '../generated/benchmarkRegistry';

/**
 * Loader failure with a machine-readable `code` so the runner can record an
 * accurate fallbackReason: ARTIFACT_MISSING | NO_ISOLATION | NO_LOADER | LOAD_FAILED.
 */
export class LoaderError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'LoaderError';
    this.code = code;
    Object.assign(this, extra);
  }
}

// Loads what a config benchmarks and resolves to an object with the workload entry
// points (fibonacci, count_primes, ...). Files come from the config's `artifacts[]`
// in the registry, so the loader, the artifact probe and the deploy check agree.
//
// Node equivalent: loadTarget() in backend/benchmarks/workloads/targets.js.
export async function loadWasmModule(configId) {
  const config = configurations.find((c) => c.id === configId);
  try {
    switch (configId) {
      case 'js_inline':
        return await loadJsKernels(config, { inline: true });

      case 'js_external':
      case 'js_bigint':
      case 'js_terser':
      case 'js_closure':
      case 'js_esbuild':
      case 'js_swc':
      case 'js_tsc':
        return await loadJsKernels(config);

      case 'js_wasm_std':
        // Not instantiated here: compiling and instantiating is what gets timed.
        return createStartupTarget(await fetchWasm(config.artifacts[0]));

      case 'wasm_emcc':
      case 'wasm64':
        // C via Emscripten: standalone modules, no imports and no JS glue.
        return await instantiateStandalone(await fetchWasm(config.artifacts[0]));

      case 'wasm_as':
        // AssemblyScript (ES module)
        await requireFiles(config);
        return await import(/* webpackIgnore: true */ assetUrl(config.artifacts[0]));

      case 'wasm_rust': {
        // Rust via wasm-pack
        await requireFiles(config);
        const glue = await import(/* webpackIgnore: true */ assetUrl(config.artifacts[0]));
        return await glue.default();
      }

      case 'wasm_cheerp': {
        // C++ via Cheerp: an ES module whose default export instantiates the .wasm
        await requireFiles(config);
        const glue = await import(/* webpackIgnore: true */ assetUrl(config.artifacts[0]));
        return await glue.default();
      }

      case 'wasm_openmp':
      case 'wasm_max':
      case 'wasm_threads':
        if (!window.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
          throw new LoaderError('NO_ISOLATION', 'Threaded WASM requires cross-origin isolation and SharedArrayBuffer');
        }
        return await loadSwarm(config);

      case 'wasm_simd':
        return await loadSwarm(config);

      default:
        throw new LoaderError('NO_LOADER', `No loader for ${configId}`);
    }
  } catch (error) {
    console.warn(`Load failed for ${configId}:`, error);
    if (error instanceof LoaderError) throw error;
    throw new LoaderError('LOAD_FAILED', `${configId} load failed: ${(error && error.message) || error}`);
  }
}

// Every file of the config must really be served before any of it is executed.
async function requireFiles(config) {
  for (const path of config.artifacts) await checkFileExists(assetUrl(path));
}

function appendScript(script) {
  return new Promise((resolve, reject) => {
    script.onload = resolve;
    script.onerror = () => {
      script.remove(); // so that the next run can try again
      reject(new LoaderError('LOAD_FAILED', `Failed to load script ${script.src}`));
    };
    document.head.appendChild(script);
  });
}

// The JS racks are classic scripts that leave their kernels on window.
async function loadJsKernels(config, { inline = false } = {}) {
  await requireFiles(config);
  const url = assetUrl(config.artifacts[0]);
  const script = document.createElement('script');
  delete window.__benchKernels;
  if (inline) {
    // The "Inline Script" rack: the source is executed as the body of a <script>.
    const response = await fetch(url);
    if (!response.ok) throw new LoaderError('LOAD_FAILED', `Failed to fetch ${url}: HTTP ${response.status}`);
    script.textContent = await response.text();
    document.head.appendChild(script);
  } else {
    script.src = url;
    await appendScript(script);
  }
  script.remove();
  const kernels = window.__benchKernels;
  delete window.__benchKernels;
  if (!kernels) throw new LoaderError('LOAD_FAILED', `${url} defined no kernels; rebuild it with npm run build:js`);
  return kernels;
}

async function instantiateStandalone(bytes) {
  const { instance } = await WebAssembly.instantiate(bytes);
  if (instance.exports._initialize) instance.exports._initialize();
  return instance.exports;
}

// One instance per config and page: each one starts its own pool of workers.
const swarmModules = new Map();

async function loadSwarm(config) {
  if (swarmModules.has(config.id)) return swarmModules.get(config.id);
  await requireFiles(config);
  const factoryName = `createSwarm_${config.id.replace('wasm_', '')}`;
  if (typeof window[factoryName] !== 'function') {
    const script = document.createElement('script');
    script.src = assetUrl(config.artifacts[0]);
    await appendScript(script);
  }
  if (typeof window[factoryName] !== 'function') {
    throw new LoaderError('LOAD_FAILED', `${config.artifacts[0]} did not define ${factoryName}; rebuild it with npm run build:omp`);
  }
  // Resolves once the runtime, and the thread pool if there is one, is ready.
  const module = await window[factoryName]();
  swarmModules.set(config.id, module);
  return module;
}

async function fetchWasm(repoPath) {
  const url = assetUrl(repoPath);
  await checkFileExists(url);
  const response = await fetch(url);
  if (!response.ok) throw new LoaderError('LOAD_FAILED', `Failed to fetch ${url}: HTTP ${response.status}`);
  return response.arrayBuffer();
}

// Pre-check that a build artifact is really served (a 404 on a dev server returns
// index.html with status 200, which would otherwise surface as a SyntaxError on '<').
async function checkFileExists(url) {
  if (!(await urlExists(url))) {
    throw new LoaderError('ARTIFACT_MISSING', `Artifact not found: ${url}`, { url });
  }
}
