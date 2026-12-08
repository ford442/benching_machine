#!/usr/bin/env node
// Verifies that every config marked `status: "real"` that needs a built WASM
// artifact actually has it on disk, and reports artifact presence per config.
// Exit 1 if a "real" config is missing its artifacts (use --warn to never fail).
const fs = require('fs');
const path = require('path');
const registry = require('../shared/benchmark-registry.json');

const root = path.join(__dirname, '..');
const swarm = ['public/wasm/swarm.js', 'public/wasm/swarm.wasm'];
// Config id -> artifact paths (mirrors src/utils/wasmLoader.js)
const ARTIFACTS = {
  wasm_as: ['public/benchmarks/physics/candy_physics.js', 'public/benchmarks/physics/candy_physics.wasm'],
  wasm_rust: ['public/benchmarks/rust/rust_benchmark.js'],
  wasm_cheerp: ['public/benchmarks/cheerp/cheerp_benchmark.js'],
  wasm_openmp: swarm,
  wasm_max: swarm,
  wasm_threads: swarm,
  wasm_simd: swarm,
};

const warnOnly = process.argv.includes('--warn');
let failures = 0;
const rows = [];
for (const cfg of registry.configurations) {
  const status = cfg.compilation && cfg.compilation.status;
  const needed = ARTIFACTS[cfg.id];
  if (!needed) { rows.push([cfg.id, status, 'n/a', 'no build artifact required']); continue; }
  const missing = needed.filter((p) => !fs.existsSync(path.join(root, p)));
  const present = missing.length === 0;
  let verdict = present ? 'OK' : 'MISSING';
  if (!present && status === 'real') {
    verdict = 'FAIL'; failures++;
    if (process.env.GITHUB_ACTIONS) console.log(`::warning title=Missing artifact::${cfg.id} is marked real but is missing ${missing.join(', ')}`);
  }
  rows.push([cfg.id, status, present ? 'present' : 'missing', verdict + (present ? '' : ': ' + missing.join(', '))]);
}
const w = (i) => Math.max(...rows.map((r) => String(r[i]).length));
rows.forEach((r) => console.log(`${String(r[0]).padEnd(w(0))}  ${String(r[1]).padEnd(w(1))}  ${String(r[2]).padEnd(8)}  ${r[3]}`));
if (failures) {
  console.error(`\n${failures} config(s) marked "real" lack built artifacts. Build them or mark them "simulated"/"experimental" in shared/benchmark-registry.json.`);
  if (!warnOnly) process.exit(1);
}
