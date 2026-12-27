// Loads the code a config benchmarks (registry `nodeTarget`) in Node. Every loader
// resolves to an object exposing the workload entry points.
//
// Browser equivalent: loadWasmModule() in src/utils/wasmLoader.js.

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { pathToFileURL } = require('url');
const { createStartupTarget } = require('./wasm_startup');

const ROOT = path.resolve(__dirname, '..', '..', '..');

// The generated glue is ESM in .js files, which Node only accepts as .mjs here.
// Import it from a temporary directory next to its .wasm (resolved relatively).
async function importGlue(jsPath, wasmPath) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-glue-'));
  try {
    const mjs = path.join(dir, 'glue.mjs');
    fs.copyFileSync(jsPath, mjs);
    fs.copyFileSync(wasmPath, path.join(dir, path.basename(wasmPath)));
    return await import(pathToFileURL(mjs).href);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// The JS racks: a classic script that leaves its kernels on globalThis.
async function loadJsBuild([file]) {
  delete globalThis.__benchKernels;
  vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
  const kernels = globalThis.__benchKernels;
  delete globalThis.__benchKernels;
  if (!kernels) throw new Error(`${file} defined no kernels; rebuild it with npm run build:js`);
  return kernels;
}

const loaders = {
  js_build: loadJsBuild,
  assemblyscript: ([js, wasm]) => importGlue(js, wasm),
  rust: async ([js, wasm]) => {
    const glue = await importGlue(js, wasm);
    return glue.default({ module_or_path: fs.readFileSync(wasm) }); // raw exports, as in the browser
  },
  // MODULARIZE build: a CommonJS factory that resolves once the runtime is ready.
  swarm: ([js]) => require(js)(),
  // The glue reads the .wasm only when called, after importGlue has removed its copy.
  cheerp: async ([js, wasm]) => (await importGlue(js, wasm)).default({ absPath: wasm }),
  emcc: async ([wasm]) => {
    const { instance } = await WebAssembly.instantiate(fs.readFileSync(wasm));
    if (instance.exports._initialize) instance.exports._initialize();
    return instance.exports;
  },
  wasm_startup: async ([wasm]) => createStartupTarget(fs.readFileSync(wasm)),
};

const missingArtifacts = (config) => (config.artifacts || []).filter((p) => !fs.existsSync(path.join(ROOT, p)));

function loadTarget(config) {
  const loader = loaders[config.nodeTarget];
  if (!loader) throw new Error(`Unknown nodeTarget "${config.nodeTarget}"`);
  return loader((config.artifacts || []).map((p) => path.join(ROOT, p)));
}

module.exports = { loadTarget, missingArtifacts, targetIds: Object.keys(loaders) };
