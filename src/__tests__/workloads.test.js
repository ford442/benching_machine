import fs from 'fs';
import path from 'path';
import registry from '../../shared/benchmark-registry.json';
import { runWasmBenchmark, simulateTests } from '../utils/workloads';
import { runWorkloads, simulateWorkloads, implementations } from '../../backend/benchmarks/workloads';
import { shouldUseBackend, runOnBackend } from '../utils/benchApi';

const { configurations, workloads } = registry;
const names = (tests) => tests.map((t) => t.name);
const quick = { iterations: 2, runs: 2, warmUpRuns: 0 };

const fullModule = {
  fibonacci: (n) => (n <= 1 ? n : fullModule.fibonacci(n - 1) + fullModule.fibonacci(n - 2)),
  count_primes: () => 1229,
  matrix_multiply: (size) => 2 * size ** 3,
  init_boids: () => {},
  update_boids: () => {},
  wasm_startup: async () => 55,
};

describe('workload registry', () => {
  test('ids and test names are unique', () => {
    expect(new Set(workloads.map((w) => w.id)).size).toBe(workloads.length);
    expect(new Set(names(workloads.map((w) => ({ name: w.testName })))).size).toBe(workloads.length);
  });

  test('configs only reference known workloads, with a derived one after its base', () => {
    const byId = Object.fromEntries(workloads.map((w) => [w.id, w]));
    configurations.forEach((c) => {
      expect(c.workloads.length).toBeGreaterThan(0);
      c.workloads.forEach((id, i) => {
        expect(byId[id]).toBeDefined();
        const base = byId[id].derivedFrom;
        if (base) expect(c.workloads.slice(0, i)).toContain(base);
      });
    });
  });

  test('every measured Node workload has an implementation', () => {
    const ids = workloads.filter((w) => w.node && !w.derivedFrom).map((w) => w.id);
    expect(Object.keys(implementations).sort()).toEqual(ids.sort());
  });

  test.each(workloads.filter((w) => !w.node))('$id: test name matches its browser implementation', (w) => {
    // The WASM dispatch names are assigned by the component that runs the loader.
    const file = w.browser.endsWith('webgpuWasmBenchLoader.js') ? 'src/components/BenchmarkRunner.js' : w.browser;
    const source = fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8');
    expect(source).toContain(`'${w.testName}'`);
  });
});

describe('CLI / web parity', () => {
  test.each(configurations.map((c) => [c.id, c]))('%s reports the same test names', async (id, config) => {
    expect(names(simulateWorkloads(config, 1, 'r'))).toEqual(names(simulateTests(id, 'r')));
    const web = await runWasmBenchmark(fullModule, id, quick);
    const node = await runWorkloads(config, fullModule, quick);
    expect(names(node.tests)).toEqual(names(web));
    expect(node.tests.map((t) => t.executionMode)).toEqual(web.map((t) => t.executionMode));
  });

  test('a workload the module lacks or gets wrong is never reported as measured', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const broken = { fibonacci: fullModule.fibonacci, matrix_multiply: () => undefined };
    const config = configurations.find((c) => c.id === 'wasm_rust');
    expect(names(await runWasmBenchmark(broken, 'wasm_rust', quick))).toEqual(['Fibonacci (Base)']);
    const node = await runWorkloads(config, broken, quick);
    expect(names(node.tests)).toEqual(['Fibonacci (Base)']);
    expect(names(node.skipped)).toEqual(['Prime Check', 'Matrix Multiply (64x64)']);
    warn.mockRestore();
  });
});

describe('bench server client', () => {
  const env = process.env;
  afterEach(() => { process.env = env; delete global.fetch; });

  test('is opt-in and limited to configs Node can run', () => {
    expect(shouldUseBackend('wasm_as')).toBe(false);
    process.env = { ...env, REACT_APP_USE_BACKEND: 'true' };
    expect(shouldUseBackend('wasm_as')).toBe(true);
    expect(shouldUseBackend('webgpu_compute')).toBe(false);
  });

  test('returns the tests, and throws the server error', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ configurations: [{ tests: [{ name: 'x' }] }] }) });
    expect(await runOnBackend('wasm_as')).toEqual([{ name: 'x' }]);
    expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({ configs: ['wasm_as'] });
    global.fetch.mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'boom' }) });
    await expect(runOnBackend('wasm_as')).rejects.toThrow('boom');
  });
});
