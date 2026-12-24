import { runWebGPUWasmDispatch, waitForDevice, measureDispatch } from '../utils/webgpuWasmBenchLoader';
import { compareDispatch, DISPATCH_TESTS } from '../utils/dispatchComparison';
import { describeFailure } from '../utils/executionMode';

const fast = { deviceAttempts: 3, deviceTimeoutMs: 20, retryDelayMs: 1, runTimeoutMs: 20, pollMs: 1, numFrames: 5000 };

// Stand-in for the Emscripten module. `deviceOutcomes` gives the result of each
// device request in turn: 'ready' | 'failed' | 'stuck'.
function fakeModule({ deviceOutcomes = ['ready'], runStates = [1, 2, 3], encodeMs = 250, totalMs = 500 } = {}) {
  const calls = { init: 0 };
  let device = null;
  let polls = 0;
  const api = {
    initializeWebGPUDevice: () => { if (device !== 'ready') device = deviceOutcomes[calls.init++]; },
    isWebGPUDeviceReady: () => (device === 'ready' ? 1 : 0),
    hasWebGPUDeviceFailed: () => (device === 'failed' ? 1 : 0),
    getLastWebGPUError: () => 'boom',
    startGenerativeShaderOverhead: () => { polls = 0; return 1; },
    getRunState: () => runStates[Math.min(polls++, runStates.length - 1)],
    getEncodeMs: () => encodeMs,
    getTotalMs: () => totalMs,
  };
  return { calls, ccall: (name, _type, _types, args) => api[name](...args) };
}

let warn;
beforeEach(() => { warn = jest.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => warn.mockRestore());

describe('device initialisation', () => {
  test('retries a failed and a stuck request', async () => {
    const m = fakeModule({ deviceOutcomes: ['failed', 'stuck', 'ready'] });
    await waitForDevice(m, fast);
    expect(m.calls.init).toBe(3);
  });

  test('gives up with the C++ error, or a timeout, once attempts run out', async () => {
    await expect(waitForDevice(fakeModule({ deviceOutcomes: ['failed', 'failed', 'failed'] }), fast))
      .rejects.toMatchObject({ code: 'DEVICE_FAILED', message: expect.stringContaining('3 attempt(s): boom') });
    await expect(waitForDevice(fakeModule({ deviceOutcomes: ['stuck', 'stuck', 'stuck'] }), fast))
      .rejects.toMatchObject({ code: 'DEVICE_TIMEOUT', message: expect.stringContaining('20 ms') });
  });
});

describe('measurement', () => {
  test('a failed or hung run is an error, never a result', async () => {
    await expect(measureDispatch(fakeModule({ runStates: [2, -1] }), fast)).rejects.toMatchObject({ code: 'RUN_FAILED' });
    await expect(measureDispatch(fakeModule({ runStates: [2] }), fast)).rejects.toMatchObject({ code: 'RUN_TIMEOUT' });
  });
});

describe('runWebGPUWasmDispatch', () => {
  afterEach(() => {
    delete navigator.gpu;
    delete global.fetch;
    delete window.createWebGPUWasmBenchmark;
  });
  const serve = (ok) => { global.fetch = async () => ({ ok, status: ok ? 200 : 404, headers: { get: () => '' } }); };

  test('explains each failure, does not cache it, then reports real timings', async () => {
    const noGpu = await runWebGPUWasmDispatch(fast).catch((e) => e);
    expect(describeFailure(noGpu)).toMatch(/WebGPU is unavailable/);

    navigator.gpu = {};
    serve(false);
    const missing = await runWebGPUWasmDispatch(fast).catch((e) => e);
    expect(describeFailure(missing)).toMatch(/artifact not found: public\/wasm\/webgpu_bench\.js/);

    serve(true);
    window.createWebGPUWasmBenchmark = async () => fakeModule();
    const tests = await runWebGPUWasmDispatch(fast);
    expect(tests.map((t) => t.name)).toEqual(DISPATCH_TESTS.map((t) => t.name));
    expect(tests.map((t) => t.opsPerSec)).toEqual([10000, 20000]);
    expect(tests.map((t) => t.timeMs)).toEqual([500, 250]);
    tests.forEach((t) => expect(t.executionMode).toBe('real'));
  });
});

describe('compareDispatch', () => {
  const rack = (id, ops, executionMode) => ({
    id, tests: DISPATCH_TESTS.map((t) => ({ name: t.name, opsPerSec: ops, executionMode })),
  });

  test('pairs matching tests; only two real sides count as measured', () => {
    const real = compareDispatch([rack('webgpu_dispatch_wasm', 10000, 'real'), rack('webgpu_dispatch', 20000, 'real')]);
    expect(real).toHaveLength(2);
    expect(real[0]).toMatchObject({ ratio: 2, jsMicros: 50, wasmMicros: 100, measured: true });
    const mixed = compareDispatch([rack('webgpu_dispatch', 20000, 'real'), rack('webgpu_dispatch_wasm', 1, 'simulated')]);
    expect(mixed[0].measured).toBe(false);
  });

  test('is empty until both racks have results', () => {
    expect(compareDispatch([rack('webgpu_dispatch', 1, 'real')])).toEqual([]);
  });
});
