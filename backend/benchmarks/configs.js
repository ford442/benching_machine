// backend/benchmarks/configs.js
//
// Runs benchmarks by config ID, for `cli.js run --config` and server.js /api/run.
// Config and workload data is generated from shared/benchmark-registry.json; the
// workloads themselves live in ./workloads.
//
// A config with a `nodeTarget` whose artifacts are on disk is measured for real.
// Anything else is simulated from registry multipliers and tagged as such, using
// the same executionMode / fallbackReason fields as the web UI
// (see src/utils/executionMode.js).

const path = require('path');
const { fork } = require('child_process');
const { configurations, multipliers, machineProfiles } = require('./configs.generated');
const { getWorkload, simulateWorkloads } = require('./workloads');
const { missingArtifacts } = require('./workloads/targets');

const WORKER = path.join(__dirname, 'workloads', 'worker.js');
const CONFIG_TIMEOUT_MS = 120000;

/** Why `config` cannot be measured in Node, or null if it can. */
function nodeBlocker(config) {
  if (config.workloads.every((id) => !getWorkload(id).node)) {
    return 'Browser-only: needs WebGL/WebGPU, which Node does not provide.';
  }
  if (!config.nodeTarget) {
    return config.simulatedReason
      || 'No real build of this config runs in Node yet: ops/sec = baseline workload × registry multiplier.';
  }
  const missing = missingArtifacts(config);
  if (missing.length) {
    return `Required build artifact not found: ${missing.join(', ')}. Build it (see BENCHMARKS_STATUS.md) to get real results.`;
  }
  return null;
}

function measureInChild(configId) {
  return new Promise((resolve, reject) => {
    const child = fork(WORKER, [configId], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    let stderr = '';
    let message = null;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, CONFIG_TIMEOUT_MS);
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-2000); });
    child.on('message', (m) => { message = m; });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (message && !message.error) return resolve(message);
      if (message) return reject(new Error(message.error));
      if (timedOut) return reject(new Error(`timed out after ${CONFIG_TIMEOUT_MS / 1000} s`));
      return reject(new Error(`worker exited with code ${code}${stderr ? `: ${stderr.trim()}` : ''}`));
    });
  });
}

// Mirrors summarizeExecution() in src/utils/executionMode.js.
function summarize(tests) {
  const simulated = tests.filter((t) => t.executionMode !== 'real');
  if (simulated.length === 0) return { executionMode: 'real' };
  const reason = simulated[0].fallbackReason;
  if (simulated.length === tests.length) return { executionMode: 'simulated', fallbackReason: reason };
  return {
    executionMode: 'partial',
    fallbackReason: `Simulated tests: ${simulated.map((t) => t.name).join(', ')}. ${reason}`,
  };
}

const findUnknown = (ids) => ids.filter((id) => !configurations.some((c) => c.id === id));

/** Run one config. Resolves to { ...config, executionMode, fallbackReason?, tests, skipped? }. */
async function runConfig(configId) {
  const config = configurations.find((c) => c.id === configId);
  if (!config) throw new Error(`Unknown config id: ${configId}`);

  let reason = nodeBlocker(config);
  let run = null;
  if (!reason) {
    try {
      run = await measureInChild(configId);
      if (run.tests.length === 0) {
        reason = `No workload could be measured (${run.skipped.map((s) => `${s.name}: ${s.reason}`).join(' ')})`;
      }
    } catch (e) {
      reason = `Real run failed (${e.message}); fell back to simulation.`;
    }
  }
  if (reason) run = { tests: simulateWorkloads(config, multipliers[configId], reason), skipped: [] };

  return {
    ...config,
    ...summarize(run.tests),
    tests: run.tests,
    ...(run.skipped.length ? { skipped: run.skipped } : {}),
  };
}

/** Run configs one after another so they never compete for the CPU. */
async function runConfigsSequential(configIds, onResult = () => {}) {
  const unknown = findUnknown(configIds);
  if (unknown.length) throw new Error(`Unknown config id: ${unknown.join(', ')}`);
  const result = { timestamp: new Date().toISOString(), configurations: [] };
  for (const id of configIds) {
    const config = await runConfig(id);
    result.configurations.push(config);
    onResult(config);
  }
  return result;
}

module.exports = { configurations, machineProfiles, nodeBlocker, findUnknown, runConfig, runConfigsSequential };
