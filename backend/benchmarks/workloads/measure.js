// Warm-up + repeated timed runs. Same strategy, result shape and units as
// measure() in src/utils/workloads.js so CLI and web results can be diffed.

const RUNS = 5;
const WARM_UP_RUNS = 2;

const defaults = (workload, { iterations = workload.iterations, runs = RUNS, warmUpRuns = WARM_UP_RUNS } = {}) =>
  ({ iterations, runs, warmUpRuns });

function measure(workload, op, options) {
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
async function measureAsync(workload, op, options) {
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
    // mean/deviation: ms per run of `iterationsPerRun` ops; margin: relative
    // standard error in percent.
    stats: { mean: avgTimeMs, deviation, margin: (deviation / Math.sqrt(runs) / avgTimeMs) * 100 },
    avgOpsPerSec,
    avgTimeMs,
    rawSamples,
    runs,
    iterationsPerRun: iterations,
    timestamp: new Date().toISOString(),
    runtime: 'node',
    executionMode: 'real',
  };
}

module.exports = { measure, measureAsync };
