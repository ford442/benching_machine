// Loads the code a config benchmarks (registry `nodeTarget`) in Node. Every loader
// resolves to an object exposing the workload entry points.
//
// Browser equivalent: loadWasmModule() in src/utils/wasmLoader.js.

const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { createRequire } = require('module');
const { pathToFileURL } = require('url');
const kernels = require('./kernels');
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

async function loadSwarm([jsPath]) {
  // main() is empty. Skip it: it runs on a pthread, and its exit(0) would later
  // surface on this thread as an exception, possibly inside a timed call.
  // Emscripten reads options from a `Module` variable already in scope, which
  // require() cannot provide, so compile the script with one as a parameter.
  const Module = { noInitialRun: true };
  const params = { Module, module: { exports: {} }, require: createRequire(jsPath), __filename: jsPath, __dirname: path.dirname(jsPath) };
  vm.compileFunction(fs.readFileSync(jsPath, 'utf8'), Object.keys(params), { filename: jsPath })(...Object.values(params));

  const deadline = Date.now() + 10000;
  while (!Module.calledRun) {
    if (Date.now() > deadline) throw new Error('Emscripten runtime did not finish initialising within 10000 ms');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return Module;
}

const loaders = {
  js: async () => kernels.js,
  js_bigint: async () => kernels.js_bigint,
  assemblyscript: ([js, wasm]) => importGlue(js, wasm),
  rust: async ([js, wasm]) => {
    const glue = await importGlue(js, wasm);
    return glue.default({ module_or_path: fs.readFileSync(wasm) }); // raw exports, as in the browser
  },
  swarm: loadSwarm,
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
