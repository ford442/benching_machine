// Target for the `wasm_startup` workload (config js_wasm_std): a cold start of a
// real module with nothing but the WebAssembly JS API.
//
// Node equivalent: createStartupTarget() in backend/benchmarks/workloads/wasm_startup.js.

let serial = Date.now() >>> 0;

// Engines cache compiled modules by their bytes, so compiling one buffer again
// and again times a cache lookup. A custom section holding a fresh number makes
// every module new without changing what has to be compiled.
export function uniqueCopy(bytes) {
  const name = 'bench';
  const out = new Uint8Array(bytes.byteLength + 12);
  out.set(new Uint8Array(bytes));
  // section id 0, size 10, name length 5, "bench", 4-byte payload
  out.set([0, 10, name.length, ...Array.from(name, (c) => c.charCodeAt(0))], bytes.byteLength);
  serial = (serial + 1) >>> 0;
  new DataView(out.buffer).setUint32(out.length - 4, serial, true);
  return out;
}

/** `bytes` must be a module exporting fibonacci() whose only import is env.abort. */
export function createStartupTarget(bytes) {
  const imports = { env: { abort() { throw new Error('WASM module aborted'); } } };
  return {
    async wasm_startup(n) {
      const module = await WebAssembly.compile(uniqueCopy(bytes));
      const instance = await WebAssembly.instantiate(module, imports);
      return instance.exports.fibonacci(n);
    },
  };
}
