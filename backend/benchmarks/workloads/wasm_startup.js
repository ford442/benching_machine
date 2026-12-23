// Browser equivalent: runWasmBenchmark() in src/utils/workloads.js, with the
// target from src/utils/wasmStartup.js.
const { measureAsync } = require('./measure');

let serial = Date.now() >>> 0;

// Engines cache compiled modules by their bytes, so compiling one buffer again
// and again times a cache lookup. A custom section holding a fresh number makes
// every module new without changing what has to be compiled.
function uniqueCopy(bytes) {
  const name = Buffer.from('bench');
  const payload = Buffer.alloc(4);
  serial = (serial + 1) >>> 0;
  payload.writeUInt32LE(serial);
  // section id 0, size 10, name length 5, "bench", 4-byte payload
  return Buffer.concat([bytes, Buffer.from([0, 10, name.length]), name, payload]);
}

/** `bytes` must be a module exporting fibonacci() whose only import is env.abort. */
function createStartupTarget(bytes) {
  const imports = { env: { abort() { throw new Error('WASM module aborted'); } } };
  return {
    async wasm_startup(n) {
      const module = await WebAssembly.compile(uniqueCopy(bytes));
      const instance = await WebAssembly.instantiate(module, imports);
      return instance.exports.fibonacci(n);
    },
  };
}

module.exports = {
  id: 'wasm_startup',
  createStartupTarget,
  uniqueCopy,
  isSupported: (target) => typeof target.wasm_startup === 'function',
  async runInNode(target, workload, options) {
    const { n } = workload.params;
    if ((await target.wasm_startup(10)) !== 55) throw new Error('fibonacci(10) returned a wrong result');
    return measureAsync(workload, () => target.wasm_startup(n), options);
  },
};
