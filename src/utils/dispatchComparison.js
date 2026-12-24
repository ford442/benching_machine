// JS vs C++/WASM comparison of the WebGPU dispatch-overhead benchmark.
import { configurations, workloads } from '../generated/benchmarkRegistry';
import { getTestMode } from './executionMode';

export const DISPATCH_JS = 'webgpu_dispatch';
export const DISPATCH_WASM = 'webgpu_dispatch_wasm';

const wasmConfig = configurations.find((c) => c.id === DISPATCH_WASM);
export const DISPATCH_TESTS = workloads
  .filter((w) => wasmConfig.workloads.includes(w.id))
  .map((w) => ({ name: w.testName, desc: w.desc }));

/**
 * One row per test both racks have results for. `ratio` is JS over C++, so > 1
 * means JS is faster. `measured` is true only if both sides really ran.
 */
export function compareDispatch(configs) {
  const js = configs.find((c) => c.id === DISPATCH_JS);
  const wasm = configs.find((c) => c.id === DISPATCH_WASM);
  return DISPATCH_TESTS.flatMap(({ name, desc }) => {
    const a = js?.tests?.find((t) => t.name === name);
    const b = wasm?.tests?.find((t) => t.name === name);
    if (!a?.opsPerSec || !b?.opsPerSec) return [];
    return [{
      name,
      desc,
      ratio: a.opsPerSec / b.opsPerSec,
      jsMicros: 1e6 / a.opsPerSec,
      wasmMicros: 1e6 / b.opsPerSec,
      measured: getTestMode(js, a) === 'real' && getTestMode(wasm, b) === 'real',
    }];
  });
}
