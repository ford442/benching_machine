// Workload registry for Node. Names, parameters and simulation scores come from
// `workloads[]` in shared/benchmark-registry.json (shared with the web UI); the
// modules here add runInNode() for the ones Node can execute.
//
// Workloads with `node: false` need a GPU API. Their `browser` field names the
// file that implements them.

const { workloads } = require('../configs.generated');

const implementations = Object.fromEntries(
  [
    require('./fibonacci'),
    require('./prime_check'),
    require('./matrix_multiply'),
    require('./physics_sim'),
    require('./wasm_startup'),
  ].map((w) => [w.id, w])
);

const byId = Object.fromEntries(workloads.map((w) => [w.id, w]));

function getWorkload(id) {
  if (!byId[id]) throw new Error(`Unknown workload "${id}"`);
  return byId[id];
}

const derivedReason = (w) =>
  `Derived from the measured base result with a fixed gain factor (×${w.factor}), not measured. ${w.desc}.`;

// A `derivedFrom` workload is another workload's result times an assumed factor.
function derive(workload, base, reason = derivedReason(workload)) {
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
 * Run every workload of `config` that `target` implements.
 * @returns {Promise<{tests: object[], skipped: {name: string, reason: string}[]}>}
 */
async function runWorkloads(config, target, options) {
  const measured = {};
  const tests = [];
  const skipped = [];
  for (const id of config.workloads) {
    const workload = getWorkload(id);
    if (workload.derivedFrom) {
      const base = measured[workload.derivedFrom];
      if (base) tests.push(derive(workload, base));
      else skipped.push({ name: workload.testName, reason: `Base workload ${workload.derivedFrom} was not measured.` });
      continue;
    }
    const impl = implementations[id];
    if (!impl || !impl.isSupported(target)) {
      skipped.push({ name: workload.testName, reason: 'The loaded module exports no entry point for this workload.' });
      continue;
    }
    try {
      measured[id] = await impl.runInNode(target, workload, options);
      tests.push(measured[id]);
    } catch (e) {
      skipped.push({ name: workload.testName, reason: `Failed: ${e.message}` });
    }
  }
  return { tests, skipped };
}

/** Registry-multiplier results for all workloads of `config`. */
function simulateWorkloads(config, multiplier, reason) {
  const simulated = {};
  return config.workloads.map((id) => {
    const workload = getWorkload(id);
    if (workload.derivedFrom) return derive(workload, simulated[workload.derivedFrom], reason);
    const { base, variance, scaled } = workload.sim;
    simulated[id] = {
      name: workload.testName,
      opsPerSec: Math.round(base * (scaled ? multiplier : 1) + Math.random() * variance),
      stats: { mean: 0.00001, deviation: 0.000001, margin: 2 },
      executionMode: 'simulated',
      fallbackReason: reason,
    };
    return simulated[id];
  });
}

module.exports = { workloads, implementations, getWorkload, runWorkloads, simulateWorkloads };
