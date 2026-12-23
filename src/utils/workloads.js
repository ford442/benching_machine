// workloads.js
//
// Browser side of the shared workload registry. Names, parameters and simulation
// scores come from `workloads[]` in shared/benchmark-registry.json, so a config
// reports the same tests here and in the CLI (backend/benchmarks/workloads, which
// holds the runInNode() equivalents). src/__tests__/workloads.test.js checks parity.

import { configurations, multipliers, workloads } from '../generated/benchmarkRegistry';
import { REASONS } from './executionMode';

const workloadById = Object.fromEntries(workloads.map((w) => [w.id, w]));

function configWorkloads(configId) {
  const config = configurations.find((c) => c.id === configId);
  return config ? config.workloads.map((id) => workloadById[id]) : [];
}

function matrixIsCorrect(result, size) {
  if (typeof result === 'number') return result === 2 * size ** 3;
  return !!result && result.length === size * size && Number(result[0]) === 2 * size;
}

// Each entry returns the function to time, or null when `module` does not
// implement the workload. Results are checked first, so a kernel that was
// optimised away or miscompiled is never reported as a measurement.
const operations = {
  fibonacci(module, { n }) {
    if (!module.fibonacci) return null;
    if (Number(module.fibonacci(20)) !== 6765) throw new Error('fibonacci(20) returned a wrong result');
    return () => module.fibonacci(n);
  },
  prime_check(module, { limit }) {
    if (!module.count_primes) return null;
    if (Number(module.count_primes(10000)) !== 1229) throw new Error('count_primes(10000) returned a wrong result');
    return () => module.count_primes(limit);
  },
  matrix_multiply(module, { size }) {
    if (!module.matrix_multiply) return null;
    if (!matrixIsCorrect(module.matrix_multiply(size), size)) throw new Error('matrix_multiply returned a wrong or empty result');
    // AssemblyScript's minimal runtime never collects by itself.
    if (module.__collect) return () => { module.matrix_multiply(size); module.__collect(); };
    return () => module.matrix_multiply(size);
  },
  async wasm_startup(module, { n }) {
    if (!module.wasm_startup) return null;
    if ((await module.wasm_startup(10)) !== 55) throw new Error('fibonacci(10) returned a wrong result');
    return () => module.wasm_startup(n);
  },
  physics_sim(module, { count, dt }) {
    const step = module.update_boids_openmp || module.update_boids;
    if (!step) return null;
    if (module.init_boids) module.init_boids(count);
    return () => step.call(module, dt);
  },
};

const defaults = (workload, { iterations = workload.iterations, runs = 5, warmUpRuns = 2 } = {}) =>
  ({ iterations, runs, warmUpRuns });

/** Untimed warm-up runs, then `runs` timed runs of `iterations` ops, averaged. */
export function measure(workload, op, options) {
  const { iterations, runs, warmUpRuns } = defaults(workload, options);
  const once = () => {
    const start = performance.now();
    for (let i = 0; i < iterations; i++) op();
    return performance.now() - start;
  };
  for (let w = 0; w < warmUpRuns; w++) once();
  return summarize(workload, Array.from({ length: runs }, once), iterations);
}

/** measure() for an `op` that returns a promise: each one is awaited before the next. */
export async function measureAsync(workload, op, options) {
  const { iterations, runs, warmUpRuns } = defaults(workload, options);
  const once = async () => {
    const start = performance.now();
    for (let i = 0; i < iterations; i++) await op();
    return performance.now() - start;
  };
  for (let w = 0; w < warmUpRuns; w++) await once();
  const times = [];
  for (let r = 0; r < runs; r++) times.push(await once());
  return summarize(workload, times, iterations);
}

function summarize(workload, times, iterations) {
  const runs = times.length;
  const rawSamples = times.map((ms) => iterations / (ms / 1000));
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const avgOpsPerSec = mean(rawSamples);
  const avgTimeMs = mean(times);
  const deviation = runs > 1
    ? Math.sqrt(times.reduce((s, t) => s + (t - avgTimeMs) ** 2, 0) / (runs - 1))
    : 0;

  return {
    name: workload.testName,
    opsPerSec: avgOpsPerSec,
    // mean/deviation: ms per run; margin: relative standard error in percent.
    stats: { mean: avgTimeMs, deviation, margin: (deviation / Math.sqrt(runs) / avgTimeMs) * 100 },
    avgOpsPerSec,
    avgTimeMs,
    rawSamples,
    runs,
    iterationsPerRun: iterations,
    timestamp: new Date().toISOString(),
    executionMode: 'real',
  };
}

// A `derivedFrom` workload is another workload's result times an assumed factor.
function derive(workload, base, reason) {
  const f = workload.factor;
  const out = {
    ...base,
    name: workload.testName,
    opsPerSec: base.opsPerSec * f,
    stats: { ...base.stats, mean: base.stats.mean / f, deviation: base.stats.deviation / f },
    executionMode: 'simulated',
    fallbackReason: reason,
  };
  if (base.rawSamples) {
    out.avgOpsPerSec = base.avgOpsPerSec * f;
    out.avgTimeMs = base.avgTimeMs / f;
    out.rawSamples = base.rawSamples.map((s) => s * f);
  }
  return out;
}

/**
 * Time every workload of the config that `wasmModule` implements. Workloads it
 * does not implement are left out; an empty array means nothing was measured.
 */
export async function runWasmBenchmark(wasmModule, configId, options) {
  const measured = {};
  const tests = [];
  for (const workload of configWorkloads(configId)) {
    if (workload.derivedFrom) {
      const base = measured[workload.derivedFrom];
      if (base) tests.push(derive(workload, base, `${REASONS.derived} (×${workload.factor}) ${workload.desc}.`));
      continue;
    }
    try {
      const op = operations[workload.id] && await operations[workload.id](wasmModule, workload.params);
      if (!op) continue;
      const time = workload.async ? measureAsync : measure;
      measured[workload.id] = await time(workload, op, options);
      tests.push(measured[workload.id]);
    } catch (e) {
      console.warn(`${configId}: ${workload.testName} was not measured:`, e);
    }
  }
  return tests;
}

/** Registry-multiplier results for every workload of the config. */
export function simulateTests(configId, reason) {
  const m = multipliers[configId] ?? 1.0;
  const simulated = {};
  return configWorkloads(configId).map((workload) => {
    if (workload.derivedFrom) return derive(workload, simulated[workload.derivedFrom], reason);
    const { base, variance, scaled } = workload.sim;
    simulated[workload.id] = {
      name: workload.testName,
      opsPerSec: base * (scaled ? m : 1) + Math.random() * variance,
      stats: { mean: 0.00001, deviation: 0.000001, margin: 2.0 },
      executionMode: 'simulated',
      fallbackReason: reason,
    };
    return simulated[workload.id];
  });
}
