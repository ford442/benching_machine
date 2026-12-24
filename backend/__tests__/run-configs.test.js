// Runs with `npm run test:backend` (node --test): needs real child processes,
// WASM and worker threads, which the CRA jest environment does not provide.
const test = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const app = require('../server');
const { runConfig } = require('../benchmarks/configs');
const { uniqueCopy } = require('../benchmarks/workloads/wasm_startup');

const CLI = path.join(__dirname, '..', 'cli.js');
const real = (config) => config.tests.filter((t) => t.executionMode === 'real').map((t) => t.name);

test('JS and committed WASM configs are measured in Node', async () => {
  assert.deepStrictEqual(real(await runConfig('js_inline')), ['Fibonacci (Base)', 'Prime Check', 'Matrix Multiply (64x64)']);
  const as = await runConfig('wasm_as');
  assert.strictEqual(as.executionMode, 'partial');
  assert.deepStrictEqual(real(as), ['Fibonacci (Base)', 'Matrix Multiply (64x64)']);
});

test('scalar C baseline and WASM cold start are measured in Node', async () => {
  const emcc = await runConfig('wasm_emcc');
  assert.strictEqual(emcc.executionMode, 'real', emcc.fallbackReason);
  assert.deepStrictEqual(real(emcc), ['Fibonacci (Base)', 'Prime Check', 'Matrix Multiply (64x64)']);
  const std = await runConfig('js_wasm_std');
  assert.strictEqual(std.executionMode, 'real', std.fallbackReason);
  assert.deepStrictEqual(real(std), ['WASM Compile + Instantiate']);
});

test('cold-start modules have distinct bytes, so the compile cache cannot answer', () => {
  const bytes = fs.readFileSync(path.join(__dirname, '../../public/benchmarks/physics/candy_physics.wasm'));
  const [a, b] = [uniqueCopy(bytes), uniqueCopy(bytes)];
  assert.ok(!a.equals(b));
  assert.ok(WebAssembly.validate(a));
});

test('configs without a toolchain say why they are simulated', async () => {
  for (const [id, why] of [['wasm_javy', /Javy/], ['wasm64', /Memory64/], ['wasmfs', /WASMFS/]]) {
    const config = await runConfig(id);
    assert.strictEqual(config.executionMode, 'simulated');
    assert.match(config.fallbackReason, why);
  }
});

test('threaded swarm module is measured every time', async () => {
  for (let i = 0; i < 5; i++) {
    const swarm = await runConfig('wasm_openmp');
    assert.strictEqual(swarm.executionMode, 'real', swarm.fallbackReason);
    assert.deepStrictEqual(real(swarm), ['Physics Sim (Multi-Agent)']);
  }
});

test('browser-only and unbuilt configs are tagged simulated with a reason', async () => {
  const gpu = await runConfig('webgpu_compute');
  assert.strictEqual(gpu.executionMode, 'simulated');
  assert.match(gpu.fallbackReason, /Browser-only/);
  assert.match((await runConfig('js_terser')).fallbackReason, /No real build/);
});

test('cli run --config writes web-shaped JSON and rejects unknown ids', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-cli-'));
  try {
    const out = path.join(dir, 'out.json');
    const ok = spawnSync(process.execPath, [CLI, 'run', '--config', 'js_external, webgl_compute', '-o', out], { encoding: 'utf8' });
    assert.strictEqual(ok.status, 0, ok.stderr);
    const saved = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.deepStrictEqual(saved.configurations.map((c) => c.id), ['js_external', 'webgl_compute']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const bad = spawnSync(process.execPath, [CLI, 'run', '--config', 'js_inline,nope'], { encoding: 'utf8' });
  assert.strictEqual(bad.status, 1);
  assert.match(bad.stderr, /Unknown config id: nope/);
});

test('POST /api/run measures configs and validates ids', async () => {
  const server = app.listen(0);
  try {
    const post = (configs) => fetch(`http://127.0.0.1:${server.address().port}/api/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ configs }),
    });
    const body = await (await post(['js_inline'])).json();
    assert.strictEqual(body.configurations[0].executionMode, 'real');
    assert.strictEqual((await post(['nope'])).status, 400);
  } finally {
    server.close();
  }
});
