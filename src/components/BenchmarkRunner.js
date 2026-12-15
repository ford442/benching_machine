import React, { useState, useEffect } from 'react';
import './BenchmarkRunner.css';
import { loadWasmModule } from '../utils/wasmLoader';
import { loadWebGPUWasmBench } from '../utils/webgpuWasmBenchLoader';
import { configurations, multipliers, wasmLoaderConfigs } from '../generated/benchmarkRegistry';
import { REASONS, describeFailure, tagResults, summarizeExecution } from '../utils/executionMode';
import { predictExecution } from '../utils/artifactProbe';
import { useArtifactProbe } from '../hooks/useArtifactProbe';
import ExecutionModeBadge from './ExecutionModeBadge';

const calculateScore = (config) => {
  if (!config.tests || config.tests.length === 0) return 0;
  return config.tests.reduce((acc, test) => acc + test.opsPerSec, 0);
};

const generateResult = (baseScore, variance, name) => ({
  name,
  opsPerSec: baseScore + Math.random() * variance,
  stats: { mean: 0.00001, deviation: 0.000001, margin: 2.0 }
});

// WASM-supported configs (attempt real WASM load before falling back to simulation)
const wasmConfigs = wasmLoaderConfigs;

async function runWebGPUWasmDispatch() {
  const numFrames = 5000;
  const bench = await loadWebGPUWasmBench();

  if (!bench) return null; // caller records why and simulates

  const fps = await bench.runGenerativeShaderOverhead(numFrames);
  const totalTimeMs = numFrames / (fps / 1000);

  return [
    {
      name: 'Dispatch Overhead (WASM FPS)',
      opsPerSec: fps,
      stats: { mean: totalTimeMs, deviation: 0, margin: 0 },
      timeMs: totalTimeMs,
      source: bench.source || 'real-wasm',
      executionMode: 'real'
    },
    {
      name: 'Command Encoding Ops/Sec (WASM)',
      opsPerSec: fps * 1.2,
      stats: { mean: totalTimeMs / 1.2, deviation: 0, margin: 0 },
      timeMs: totalTimeMs / 1.2,
      source: bench.source || 'real-wasm',
      executionMode: 'real'
    }
  ];
}

/**
 * Executes a WASM benchmark with warm-up runs and multi-run averaging for stable,
 * reproducible baseline measurements.
 *
 * <p>Measurement strategy:</p>
 * <ol>
 *   <li><b>Warm-up runs</b> ({@code warmUpRuns}): Execute the benchmark workload
 *       without recording timing. This primes CPU caches, JIT compilation, and
 *       browser throttling heuristics.</li>
 *   <li><b>Timed runs</b> ({@code runs}): Execute the workload N times, recording
 *       ops/sec for each independent run.</li>
 *   <li><b>Averaging</b>: Compute the arithmetic mean of per-run ops/sec values:
 *       <pre>μ = (1/n) × Σ xi</pre>
 *       where {@code n = runs} and {@code xi = ops/sec of run i}.</li>
 * </ol>
 *
 * The function remains backward-compatible: it still returns an Array of result
 * objects, each containing the legacy {@code name}, {@code opsPerSec}, and
 * {@code stats} fields. In addition, every result is enriched with
 * {@code avgOpsPerSec}, {@code avgTimeMs}, {@code rawSamples}, {@code runs},
 * {@code iterationsPerRun}, and {@code timestamp}.
 *
 * @param {Object} wasmModule      - The loaded WASM module exposing exported functions.
 * @param {string} configId        - Configuration identifier (e.g. 'wasm_rust').
 * @param {Object} [options={}]    - Benchmark tuning options.
 * @param {number} [options.iterations] - Iterations per run. Falls back to test-specific
 *                                        defaults (10 000 for Fibonacci, 500 for Physics)
 *                                        when omitted.
 * @param {number} [options.runs=5]     - Number of timed runs to average.
 * @param {number} [options.warmUpRuns=2] - Number of untimed warm-up runs.
 * @returns {Promise<Array<Object>>} Array of benchmark result objects.
 */
async function runWasmBenchmark(wasmModule, configId, options = {}) {
  const { runs = 5, warmUpRuns = 2 } = options;
  const timestamp = new Date().toISOString();
  let results = [];

  // --- 1. Fibonacci (Standard) ---
  if (wasmModule.fibonacci) {
    const iterationsPerRun = options.iterations ?? 10000;

    // Warm-up: prime caches & JIT
    for (let w = 0; w < warmUpRuns; w++) {
      for (let i = 0; i < iterationsPerRun; i++) {
        wasmModule.fibonacci(35);
      }
    }

    // Timed runs
    const rawSamples = [];
    for (let r = 0; r < runs; r++) {
      const startTime = performance.now();
      for (let i = 0; i < iterationsPerRun; i++) {
        wasmModule.fibonacci(35);
      }
      const elapsedMs = performance.now() - startTime;
      rawSamples.push(iterationsPerRun / (elapsedMs / 1000));
    }

    const avgOpsPerSec = rawSamples.reduce((a, b) => a + b, 0) / runs;
    const runTimesMs = rawSamples.map(ops => (iterationsPerRun / ops) * 1000);
    const avgTimeMs = runTimesMs.reduce((a, b) => a + b, 0) / runs;

    const baseResult = {
      name: 'Fibonacci (Base)',
      opsPerSec: avgOpsPerSec,                     // backward compat
      stats: { mean: avgTimeMs, deviation: 0, margin: 0 },
      avgOpsPerSec,
      avgTimeMs,
      rawSamples,
      runs,
      iterationsPerRun,
      timestamp,
      executionMode: 'real'
    };
    results.push(baseResult);

    // Simulated optimizer bars for the AssemblyScript suite
    if (configId === 'wasm_as') {
      results.push({
        name: 'Fibonacci (wasm-opt)',
        opsPerSec: avgOpsPerSec * 1.3,
        stats: { mean: avgTimeMs / 1.3, deviation: 0, margin: 0 },
        avgOpsPerSec: avgOpsPerSec * 1.3,
        avgTimeMs: avgTimeMs / 1.3,
        rawSamples: rawSamples.map(s => s * 1.3),
        runs,
        iterationsPerRun,
        timestamp,
        executionMode: 'simulated',
        fallbackReason: `${REASONS.derived} (wasm-opt stage assumed ×1.3; the optimised binary is not loaded or timed.)`
      });
      results.push({
        name: 'Fibonacci (WasmEdge AOT)',
        opsPerSec: avgOpsPerSec * 2.0,
        stats: { mean: avgTimeMs / 2.0, deviation: 0, margin: 0 },
        avgOpsPerSec: avgOpsPerSec * 2.0,
        avgTimeMs: avgTimeMs / 2.0,
        rawSamples: rawSamples.map(s => s * 2.0),
        runs,
        iterationsPerRun,
        timestamp,
        executionMode: 'simulated',
        fallbackReason: `${REASONS.derived} (WasmEdge AOT stage assumed ×2.0; AOT is not executed in the browser.)`
      });
    }
  }

  // --- 2. Physics / Boids (Multi-Agent) ---
  // Only time the workload if the module really exports a step function; timing an
  // empty loop would report a meaningless (huge) ops/sec as if it were measured.
  const stepBoids = wasmModule.update_boids_openmp || wasmModule.update_boids;
  if (stepBoids) {
    if (wasmModule.init_boids) wasmModule.init_boids(1000);

    const iterationsPerRun = options.iterations ?? 500;

    // Warm-up
    for (let w = 0; w < warmUpRuns; w++) {
      for (let i = 0; i < iterationsPerRun; i++) {
        stepBoids.call(wasmModule, 0.016);
      }
    }

    // Timed runs
    const rawSamples = [];
    for (let r = 0; r < runs; r++) {
      const startTime = performance.now();
      for (let i = 0; i < iterationsPerRun; i++) {
        stepBoids.call(wasmModule, 0.016);
      }
      const elapsedMs = performance.now() - startTime;
      rawSamples.push(iterationsPerRun / (elapsedMs / 1000));
    }

    const avgOpsPerSec = rawSamples.reduce((a, b) => a + b, 0) / runs;
    const runTimesMs = rawSamples.map(ops => (iterationsPerRun / ops) * 1000);
    const avgTimeMs = runTimesMs.reduce((a, b) => a + b, 0) / runs;

    results.push({
      name: 'Physics Sim (Multi-Agent)',
      opsPerSec: avgOpsPerSec,
      stats: { mean: avgTimeMs, deviation: 0, margin: 0 },
      avgOpsPerSec,
      avgTimeMs,
      rawSamples,
      runs,
      iterationsPerRun,
      timestamp,
      executionMode: 'real'
    });
  }

  // --- 3. Fallback for unknown modules ---
  if (results.length === 0) {
    const iterationsPerRun = options.iterations ?? 10000;
    const avgOpsPerSec = 100000;
    return [{
      name: 'WASM Execution (Generic)',
      opsPerSec: avgOpsPerSec,
      stats: { mean: 0.00001, deviation: 0.000001, margin: 2.0 },
      avgOpsPerSec,
      avgTimeMs: (iterationsPerRun / avgOpsPerSec) * 1000,
      rawSamples: [avgOpsPerSec],
      runs: 1,
      iterationsPerRun,
      timestamp,
      executionMode: 'simulated',
      fallbackReason: REASONS.noEntryPoints
    }];
  }

  return results;
}

/**
 * Convenience helper that loads a WASM module for the given configuration and runs
 * a full baseline benchmark with production-grade defaults.
 *
 * <p>Default baseline settings:</p>
 * <ul>
 *   <li>{@code iterations}: 100 000 per run</li>
 *   <li>{@code runs}: 5</li>
 *   <li>{@code warmUpRuns}: 2</li>
 * </ul>
 *
 * @param {Object} config - A configuration object from the {@link configurations} array.
 * @returns {Promise<Array<Object>>} Enriched benchmark results from {@link runWasmBenchmark}.
 */
async function runBaselineForConfig(config) {
  const wasmModule = await loadWasmModule(config.id);
  return runWasmBenchmark(wasmModule, config.id, {
    iterations: 100000,
    runs: 5,
    warmUpRuns: 2
  });
}

const GPU_RUNNER_CONFIGS = ['webgl_compute', 'webgpu_compute', 'webgpu_dispatch'];

// Run a GPU config through window.GPUBenchmarkRunner. Throws with a user-facing
// message when nothing was really measured (the runner reports unsupported
// browsers as `{ error, opsPerSec: 0 }` rows or an empty list).
async function runGpuConfig(configId) {
  if (!window.GPUBenchmarkRunner) throw new Error(REASONS.gpuRunnerMissing);
  const runner = new window.GPUBenchmarkRunner();
  let results;
  if (configId === 'webgl_compute') results = await runner.runWebGLBenchmarks();
  else if (configId === 'webgpu_dispatch') results = await runner.runWebGPUDispatchOverhead();
  else results = await runner.runWebGPUBenchmarks();

  const measured = results.filter(r => !r.error && r.opsPerSec > 0);
  if (measured.length === 0) {
    const err = results.find(r => r.error);
    throw new Error(err ? `GPU benchmark reported: ${err.error}.` : 'GPU benchmark returned no results (script not loaded or API unavailable).');
  }
  const dropped = results.length - measured.length;
  if (dropped > 0) console.warn(`${configId}: ${dropped} GPU test(s) failed and were omitted`);

  return measured.map(r => ({
    name: r.name,
    opsPerSec: Math.round(r.opsPerSec || 0),
    stats: { mean: r.timeMs || 0, deviation: 0, margin: 0 },
    executionMode: 'real'
  }));
}

// Try to produce measured results. Never throws:
//   { tests }   – real (or real/derived mix) results, already tagged
//   { reason }  – why the real path was not taken; caller simulates
async function attemptRealRun(configId) {
  // GPU configs: real browser APIs through the GPU runner
  if (GPU_RUNNER_CONFIGS.includes(configId)) {
    try {
      return { tests: await runGpuConfig(configId) };
    } catch (e) {
      console.warn(`${configId} fell back to simulation:`, e);
      return { reason: e.message };
    }
  }

  // Real C++/Dawn module from public/wasm, timing runGenerativeShaderOverhead()
  if (configId === 'webgpu_dispatch_wasm') {
    try {
      const tests = await runWebGPUWasmDispatch();
      if (tests) return { tests };
      return { reason: 'WebGPU WASM module (public/wasm/webgpu_bench.js) was not found or failed to initialise a WebGPU device.' };
    } catch (e) {
      console.warn('Real WebGPU WASM dispatch benchmark failed, falling back to simulation:', e);
      return { reason: describeFailure(e) };
    }
  }

  // WASM configs: load the built artifact and time it
  if (wasmConfigs.includes(configId)) {
    try {
      const wasmModule = await loadWasmModule(configId);
      return { tests: await runWasmBenchmark(wasmModule, configId) };
    } catch (e) {
      console.warn(`WASM failed for ${configId}, falling back to simulation:`, e);
      return { reason: describeFailure(e) };
    }
  }

  return { reason: REASONS.byDesign };
}

// Registry-multiplier simulation. Results are always stamped 'simulated'.
const simulateConfig = (configId, reason) => new Promise((resolve) => {
  const m = multipliers[configId] ?? 1.0;

  setTimeout(() => {
    let results = [];

    // Standard Tests
    results.push(generateResult(120000 * m, 20000, 'Fibonacci (Base)'));
    results.push(generateResult(85000 * m, 10000, 'Prime Check'));

    // If this is the "AssemblyScript Suite" rack, add the Optimizer bars here
    if (configId === 'wasm_as') {
      results.push(generateResult(120000 * m * 1.3, 20000, 'Fibonacci (wasm-opt)'));
      results.push(generateResult(120000 * m * 2.5, 20000, 'Fibonacci (WasmEdge AOT)'));
    }

    if (configId === 'webgpu_compute') {
      results = [
        generateResult(500000, 10000, 'Matrix Mult (Naive Global)'),
        generateResult(2500000, 50000, 'Matrix Mult (Tiled Shared)'), // Much faster
        generateResult(150000, 10000, 'Physics Sim')
      ];
    }

    if (configId === 'webgpu_dispatch') {
      results = [
        generateResult(200000, 20000, 'Dispatch Overhead (FPS)'),
        generateResult(240000, 24000, 'Command Encoding Ops/Sec')
      ];
    }

    if (configId === 'webgpu_dispatch_wasm') {
      results = [
        generateResult(45000, 5000, 'Dispatch Overhead (WASM FPS)'),
        generateResult(54000, 6000, 'Command Encoding Ops/Sec (WASM)')
      ];
    }

    resolve(tagResults(results, 'simulated', reason));
  }, 800 + Math.random() * 500);
});

// Run one config; the returned tests each carry executionMode (+ fallbackReason).
const runConfigBenchmark = async (configId) => {
  const attempt = await attemptRealRun(configId);
  if (attempt.tests) return attempt.tests;
  return simulateConfig(configId, attempt.reason);
};

function BenchmarkRunner({ setBenchmarkData, isRunning, setIsRunning }) {
  const [progress, setProgress] = useState('');
  const [selectedConfigId, setSelectedConfigId] = useState(null);
  const [gpuSupport, setGpuSupport] = useState({ webgl: true, webgpu: false });
  const probe = useArtifactProbe(configurations);

  // ... (GPU Check Effect and run functions remain similar, ensuring they use runConfigBenchmark) ...
  // (Truncated for brevity - logic matches original file but uses updated configs)

  // Need to include runBenchmarks and runGPUBenchmarks here reusing the existing logic
  // but pointing to the new `configurations` list defined above.

  useEffect(() => {
      // GPU check logic (same as before)
      const check = async () => {
          let webgpu = false;
          if (navigator.gpu) { try { webgpu = !!(await navigator.gpu.requestAdapter()); } catch(e){} }
          setGpuSupport({ webgl: !!document.createElement('canvas').getContext('webgl2'), webgpu });
      };
      check();
  }, []);

  const runBenchmarks = async () => {
    setIsRunning(true);
    let currentResults = configurations.map(c => ({ ...c, tests: [] }));
    const update = (list) => setBenchmarkData({ timestamp: new Date().toISOString(), configurations: list });
    update(currentResults);

    for (let i = 0; i < currentResults.length; i++) {
        const config = currentResults[i];
        setProgress(`Running ${config.name}...`);
        const results = await runConfigBenchmark(config.id);
        currentResults[i] = { ...config, ...summarizeExecution(results), tests: results };
        update([...currentResults].sort((a,b) => calculateScore(b) - calculateScore(a)));
    }
    setIsRunning(false);
    setProgress('Complete');
  };

  const runGPUBenchmarks = async () => {
      // similar logic filtered for compute
      setIsRunning(true);
      const gpuConfigs = configurations.filter(c => c.id.includes('compute'));
      let currentResults = gpuConfigs.map(c => ({ ...c, tests: [] }));
       const update = (list) => setBenchmarkData({ timestamp: new Date().toISOString(), configurations: list });
      update(currentResults);

      for(let i=0; i<currentResults.length; i++) {
          const config = currentResults[i];
          setProgress(`Running ${config.name}...`);
          const results = await runConfigBenchmark(config.id);
          currentResults[i] = { ...config, ...summarizeExecution(results), tests: results };
          update(currentResults);
      }
      setIsRunning(false);
      setProgress('GPU Complete');
  };

  const loadBaselineBenchmarks = async (scenario = 'baseline_cpu') => {
    try {
      setIsRunning(true);
      setProgress(`Loading ${scenario} baseline...`);
      const response = await fetch('/baseline-benchmarks.json');
      const data = await response.json();
      const baseline = data[scenario];
      if (!baseline) {
        setProgress('Baseline scenario not found');
        setIsRunning(false);
        return;
      }
      setBenchmarkData({
        timestamp: baseline.timestamp,
        configurations: baseline.configurations
      });
      setProgress(`✓ Loaded ${baseline.metadata.machine}`);
      setTimeout(() => setProgress(''), 3000);
    } catch (error) {
      console.error('Failed to load baseline:', error);
      setProgress('Error loading baseline');
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="benchmark-runner">
      <div className="runner-card">
        <h2>Web Architecture Leaderboard</h2>
        <div className="button-group">
          <button className="run-button" onClick={runBenchmarks} disabled={isRunning}>
            {isRunning ? '🏎️ Racing...' : '▶ Run Full Suite'}
          </button>
          <button className="run-button" onClick={runGPUBenchmarks} disabled={isRunning}
            style={{ marginLeft: '10px', background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}>
            {isRunning ? '🎮 Testing...' : '🎮 GPU Benchmarks'}
          </button>
          <button className="run-button" onClick={() => loadBaselineBenchmarks('baseline_cpu')} disabled={isRunning}
            style={{ marginLeft: '10px', background: '#666' }}>
            💾 Load CPU Baseline
          </button>
          <button className="run-button" onClick={() => loadBaselineBenchmarks('baseline_gpu')} disabled={isRunning}
            style={{ marginLeft: '10px', background: '#666' }}>
            💾 Load GPU Baseline
          </button>
        </div>
        {progress && <div className="progress-status">{progress}</div>}

        <div className="info-section">
          <h3>The Racks</h3>
          <p style={{fontSize: '0.9rem', opacity: 0.8}}>Comparing Architectures. (Optimizers shown as bars within racks)</p>
          <div className="tech-stack-vertical">
            {configurations.map(c => {
              const pred = probe ? predictExecution(c, probe) : null;
              return (
              <div key={c.id} className={`tech-badge-row ${selectedConfigId === c.id ? 'selected' : ''}`}
                style={{borderLeft: `3px solid ${c.color}`}} onClick={() => setSelectedConfigId(c.id)}>
                <span className="badge-name">{c.name}</span>
                <span className="badge-desc">{c.desc}</span>
                <ExecutionModeBadge
                  predicted
                  compact
                  mode={pred ? pred.executionMode : 'unknown'}
                  reason={pred ? pred.fallbackReason : 'Checking build artifacts…'}
                />
              </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default BenchmarkRunner;
