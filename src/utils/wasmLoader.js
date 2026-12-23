import { urlExists } from './artifactProbe';
import { createStartupTarget } from './wasmStartup';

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

// import() resolves relative URLs against the bundle (static/js/), not the page, so
// a relative PUBLIC_URL (homepage "./") has to be made absolute first.
const pageUrl = (path) => new URL(path, document.baseURI).href;

export async function loadWasmModule(configId) {
  try {
    let module;
    switch (configId) {
      case 'js_wasm_std':
        // Not instantiated here: compiling and instantiating is what gets timed.
        module = createStartupTarget(await fetchWasm('/benchmarks/physics/candy_physics.wasm'));
        break;

      case 'wasm_emcc': {
        // Scalar C via Emscripten: a standalone module, no imports and no JS glue.
        const bytes = await fetchWasm('/benchmarks/emcc/emcc_benchmark.wasm');
        try {
          const { instance } = await WebAssembly.instantiate(bytes);
          if (instance.exports._initialize) instance.exports._initialize();
          module = instance.exports;
        } catch (e) {
          throw new LoaderError('LOAD_FAILED', `Emscripten C WASM load failed: ${e.message}`);
        }
        break;
      }

      case 'wasm_as':
      case 'wasm_asc_opt':
        // AssemblyScript (ES Module)
        // Fix: Use dynamic import() instead of script tag to handle 'export' syntax
        const asPath = process.env.PUBLIC_URL + '/benchmarks/physics/candy_physics.js';
        await checkFileExists(asPath);
        module = await import(/* webpackIgnore: true */ pageUrl(asPath));
        break;

      case 'wasm_rust':
        // Rust via wasm-pack
        try {
          const path = process.env.PUBLIC_URL + '/benchmarks/rust/rust_benchmark.js';
          await checkFileExists(path);
          const rustModule = await import(/* webpackIgnore: true */ pageUrl(path));
          module = await rustModule.default();
        } catch (e) {
          if (e instanceof LoaderError) throw e;
          throw new LoaderError('LOAD_FAILED', `Rust WASM load failed: ${e.message}`);
        }
        break;

      case 'wasm_cheerp':
        // Cheerp (C++)
        await checkFileExists(process.env.PUBLIC_URL + '/benchmarks/cheerp/cheerp_benchmark.js');
        await new Promise((resolve, reject) => {
          const script = document.createElement('script');
          script.src = process.env.PUBLIC_URL + '/benchmarks/cheerp/cheerp_benchmark.js';
          script.onload = resolve;
          script.onerror = () => reject(new LoaderError('LOAD_FAILED', `Failed to load script ${script.src}`));
          document.head.appendChild(script);
        });
        if (!window.CheerpModule) throw new LoaderError('LOAD_FAILED', 'Cheerp script loaded but defined no CheerpModule');
        module = window.CheerpModule;
        break;

      case 'wasm_opt':
        // Optimized WASM (post-processed)
        module = await loadWasmModule('wasm_as'); // Base, then assume optimized loaded
        break;

      case 'wasmedge_aot':
        // AOT (simulated as optimized WASM)
        module = await loadWasmModule('wasm_opt');
        break;

      case 'wasm_openmp':
      case 'wasm_max':
      case 'wasm_threads':
        if (!window.crossOriginIsolated || typeof SharedArrayBuffer === 'undefined') {
          throw new LoaderError('NO_ISOLATION', 'Threaded WASM requires cross-origin isolation and SharedArrayBuffer');
        }
        // Fall through to the shared Emscripten loader.
      case 'wasm_simd':
        // Threaded via Emscripten
        const swarmPath = process.env.PUBLIC_URL + '/wasm/swarm.js';
        await checkFileExists(swarmPath);

        // Fix: Check if script is ALREADY loaded to prevent "Identifier declared" errors
        if (!document.querySelector(`script[src="${swarmPath}"]`)) {
          // main() is empty. Skip it: it runs on a pthread, and its exit(0) would later
          // surface on this thread as an exception, possibly inside a timed call.
          window.Module = { noInitialRun: true };
          await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = swarmPath;
            script.onload = resolve;
            script.onerror = () => reject(new LoaderError('LOAD_FAILED', `Failed to load script ${script.src}`));
            document.head.appendChild(script);
          });
        }

        // Wait briefly for Module to initialize if it was just loaded or previously loaded
        if (!window.Module) {
             // Retry briefly or throw (Emscripten usually inits synchronously after script load unless -s MODULARIZE=1)
             throw new LoaderError('LOAD_FAILED', 'Threaded WASM script loaded but defined no Module');
        }
        // The Emscripten runtime instantiates the .wasm asynchronously: embind exports
        // (init_boids, update_boids, ...) only exist once it has run. Returning earlier
        // hands the benchmark a module with no functions to time.
        await waitForRuntime(window.Module);
        module = window.Module;
        break;

      default:
        throw new LoaderError('NO_LOADER', `No loader for ${configId}`);
    }
    return module;
  } catch (error) {
    console.warn(`WASM load failed for ${configId}:`, error);
    throw error;
  }
}

async function waitForRuntime(module, timeoutMs = 10000) {
  const start = Date.now();
  while (!module.calledRun) {
    if (Date.now() - start > timeoutMs) {
      throw new LoaderError('LOAD_FAILED', `Emscripten runtime did not finish initialising within ${timeoutMs} ms`);
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

async function fetchWasm(publicPath) {
  const url = process.env.PUBLIC_URL + publicPath;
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
