// webgpuWasmBenchLoader.js
//
// Loads and drives the C++ side of the WebGPU dispatch-overhead benchmark
// (backend/experiments/webgpu_wasm → public/wasm/webgpu_bench.{js,wasm}).
//
// Every step the browser completes asynchronously (adapter, device, GPU work)
// is started in C++ and polled from here. Failures are thrown as LoaderError
// with a `code`, so the UI can say exactly why a run was simulated.

import { LoaderError } from './wasmLoader';
import { artifactUrl, urlExists } from './artifactProbe';

const SCRIPT = 'public/wasm/webgpu_bench.js';
const WASM = 'public/wasm/webgpu_bench.wasm';

const DEFAULTS = {
  numFrames: 5000,
  deviceAttempts: 3,
  deviceTimeoutMs: 5000, // per attempt
  retryDelayMs: 250, // doubled after each attempt
  runTimeoutMs: 60000,
  pollMs: 16,
};

// RunState in main.cpp
const RUN_DONE = 3;
const RUN_FAILED = -1;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const callNumber = (module, name, ...args) => module.ccall(name, 'number', args.map(() => 'number'), args);
const lastError = (module) => module.ccall('getLastWebGPUError', 'string', [], []) || 'no details reported';

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => {
      script.remove(); // so that the next run can try again
      reject(new LoaderError('LOAD_FAILED', `could not load ${src}`, { url: src }));
    };
    document.head.appendChild(script);
  });
}

async function instantiateModule() {
  if (!navigator.gpu) throw new LoaderError('NO_WEBGPU', 'navigator.gpu is not available');

  const urls = { [SCRIPT]: artifactUrl(SCRIPT), [WASM]: artifactUrl(WASM) };
  for (const [path, url] of Object.entries(urls)) {
    if (!(await urlExists(url))) throw new LoaderError('ARTIFACT_MISSING', `${path} not found`, { url: path });
  }

  if (typeof window.createWebGPUWasmBenchmark !== 'function') await loadScript(urls[SCRIPT]);
  if (typeof window.createWebGPUWasmBenchmark !== 'function') {
    throw new LoaderError('LOAD_FAILED', `${SCRIPT} did not define createWebGPUWasmBenchmark; rebuild it with npm run build:webgpu`);
  }

  try {
    return await window.createWebGPUWasmBenchmark({
      locateFile: (file) => (file.endsWith('.wasm') ? urls[WASM] : file),
    });
  } catch (e) {
    throw new LoaderError('LOAD_FAILED', `could not instantiate ${WASM}: ${(e && e.message) || e}`);
  }
}

/** Resolves once the module holds a device; retries failed or stuck requests. */
export async function waitForDevice(module, options = {}) {
  const { deviceAttempts, deviceTimeoutMs, retryDelayMs, pollMs } = { ...DEFAULTS, ...options };
  let error;

  for (let attempt = 1; attempt <= deviceAttempts; attempt++) {
    if (attempt > 1) await sleep(retryDelayMs * 2 ** (attempt - 2));
    callNumber(module, 'initializeWebGPUDevice'); // no-op when ready; otherwise starts afresh

    const start = performance.now();
    error = null;
    while (!error) {
      if (callNumber(module, 'isWebGPUDeviceReady')) return;
      if (callNumber(module, 'hasWebGPUDeviceFailed')) {
        error = new LoaderError('DEVICE_FAILED', `WebGPU device creation failed after ${attempt} attempt(s): ${lastError(module)}`);
      } else if (performance.now() - start >= deviceTimeoutMs) {
        error = new LoaderError('DEVICE_TIMEOUT', `no WebGPU device within ${deviceTimeoutMs} ms, after ${attempt} attempt(s)`);
      } else {
        await sleep(pollMs);
      }
    }
    console.warn(`[webgpu_dispatch_wasm] attempt ${attempt}/${deviceAttempts}: ${error.message}`);
  }
  throw error;
}

/** Run the C++ loop once. The times are taken in C++, so polling does not affect them. */
export async function measureDispatch(module, options = {}) {
  const { numFrames, runTimeoutMs, pollMs } = { ...DEFAULTS, ...options };
  if (!callNumber(module, 'startGenerativeShaderOverhead', numFrames)) {
    throw new LoaderError('RUN_FAILED', 'the C++ benchmark refused to start (device lost or a run already in progress)');
  }

  const start = performance.now();
  for (;;) {
    const state = callNumber(module, 'getRunState');
    if (state === RUN_DONE) break;
    if (state === RUN_FAILED) throw new LoaderError('RUN_FAILED', `the C++ benchmark failed: ${lastError(module)}`);
    if (performance.now() - start >= runTimeoutMs) {
      throw new LoaderError('RUN_TIMEOUT', `the C++ benchmark did not finish within ${runTimeoutMs} ms`);
    }
    await sleep(pollMs);
  }

  const encodeMs = callNumber(module, 'getEncodeMs');
  const totalMs = callNumber(module, 'getTotalMs');
  if (!(encodeMs > 0 && totalMs > 0)) throw new LoaderError('RUN_FAILED', 'the C++ benchmark reported no elapsed time');
  return { numFrames, encodeMs, totalMs };
}

let modulePromise = null;

/** Measured results for `webgpu_dispatch_wasm`; test names match `webgpu_dispatch`. */
export async function runWebGPUWasmDispatch(options) {
  if (!modulePromise) modulePromise = instantiateModule();
  try {
    const module = await modulePromise;
    await waitForDevice(module, options);
    const { numFrames, encodeMs, totalMs } = await measureDispatch(module, options);

    const result = (name, timeMs) => ({
      name,
      opsPerSec: Math.round((numFrames * 1000) / timeMs),
      stats: { mean: timeMs, deviation: 0, margin: 0 },
      timeMs,
      frames: numFrames,
      source: SCRIPT,
      executionMode: 'real',
    });
    return [
      result('Dispatch Overhead (FPS)', totalMs),
      result('Command Encoding Ops/Sec', encodeMs),
    ];
  } catch (e) {
    modulePromise = null; // start clean next time instead of caching the failure
    throw e;
  }
}
