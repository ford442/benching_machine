// executionMode.js
//
// Every benchmark result (and the config that owns it) records HOW it was
// produced, so the UI never presents simulated numbers as measurements:
//
//   executionMode:  'real'       – measured by running the real artifact/API
//                   'simulated'  – generated from registry multipliers / fixed constants
//                   'partial'    – (config level) some tests real, some simulated
//   fallbackReason: human-readable string, set whenever the mode is not 'real'
//
// Results that predate this field (old snapshots, public/baseline-benchmarks.json)
// have no mode and are shown as 'unknown' ("Unverified") — never assumed real.

export const MODE_META = {
  real:      { icon: '✓', label: 'Real',       blurb: 'Measured by running the real code, artifact or API.' },
  simulated: { icon: '~', label: 'Simulated',  blurb: 'Generated from multipliers or fixed constants — not measured.' },
  partial:   { icon: '⚠', label: 'Partial',    blurb: 'Some tests were measured, others were derived or simulated.' },
  unknown:   { icon: '?', label: 'Unverified', blurb: 'Saved without execution-mode metadata, so it cannot be confirmed as measured.' },
};

export const EXECUTION_MODES = ['real', 'simulated', 'partial'];

/** Reasons a config runs as a simulation (stable phrasing; shown in tooltips). */
export const REASONS = {
  byDesign: 'No real build/runtime for this config yet: ops/sec = baseline workload × registry multiplier.',
  noLoader: 'No loader exists for this config in the browser runner, so results come from the registry multiplier.',
  derived: 'Derived from the measured base result with a fixed gain factor, not measured.',
  noEntryPoints: 'The loaded WASM module exports no recognised benchmark function, so results were simulated.',
  gpuRunnerMissing: 'GPU benchmark runner script is not loaded, so results were simulated.',
};

export function artifactMissingReason(missing) {
  const list = (missing || []).join(', ');
  return `Required build artifact not found${list ? `: ${list}` : ''}. Build it (see BENCHMARKS_STATUS.md) to get real results.`;
}

export function isolationReason() {
  return 'Threaded WASM needs cross-origin isolation (COOP/COEP headers) and SharedArrayBuffer, which this page does not have.';
}

export function capabilityReason(capability) {
  switch (capability) {
    case 'webgpu': return 'WebGPU is unavailable in this browser (no navigator.gpu adapter).';
    case 'webgl2': return 'WebGL2 is unavailable in this browser.';
    case 'memory64': return 'This browser does not support WebAssembly Memory64.';
    case 'crossOriginIsolation': return isolationReason();
    default: return `Required capability "${capability}" is unavailable.`;
  }
}

/**
 * Turn an exception thrown while attempting a real run into a fallbackReason.
 * Loader errors carry a `code` (see LoaderError in wasmLoader.js).
 */
export function describeFailure(error) {
  const code = error && error.code;
  const msg = (error && error.message) || String(error);
  switch (code) {
    case 'ARTIFACT_MISSING': return artifactMissingReason(error.url ? [error.url] : []);
    case 'NO_ISOLATION': return isolationReason();
    case 'NO_WEBGPU': return capabilityReason('webgpu');
    case 'NO_LOADER': return REASONS.noLoader;
    default: return `Real run failed (${msg}); fell back to simulation.`;
  }
}

/** Copy of `tests` with executionMode (and fallbackReason when not real) stamped on each. */
export function tagResults(tests, mode, reason) {
  return (tests || []).map((t) => {
    const { fallbackReason, ...rest } = t; // never carry a stale reason onto a re-tagged result
    return reason && mode !== 'real'
      ? { ...rest, executionMode: mode, fallbackReason: reason }
      : { ...rest, executionMode: mode };
  });
}

/** Config-level { executionMode, fallbackReason? } derived from its tests. */
export function summarizeExecution(tests) {
  const modes = (tests || []).map((t) => t.executionMode).filter(Boolean);
  if (modes.length === 0) return {};
  const simulated = tests.filter((t) => t.executionMode === 'simulated' || t.executionMode === 'partial');
  if (simulated.length === 0) return { executionMode: 'real' };
  if (simulated.length === tests.length) {
    return { executionMode: 'simulated', fallbackReason: simulated[0].fallbackReason || REASONS.byDesign };
  }
  const names = simulated.map((t) => t.name).join(', ');
  const why = simulated[0].fallbackReason ? ` ${simulated[0].fallbackReason}` : '';
  return { executionMode: 'partial', fallbackReason: `Simulated tests: ${names}.${why}` };
}

/** Mode of a config as stored, falling back to its tests, else 'unknown'. */
export function getExecutionMode(config) {
  if (config && config.executionMode) return config.executionMode;
  return (config && summarizeExecution(config.tests).executionMode) || 'unknown';
}

export function getFallbackReason(config) {
  if (!config) return undefined;
  return config.fallbackReason || summarizeExecution(config.tests).fallbackReason;
}

/** Mode of one test row, inheriting from its config when the row has none. */
export function getTestMode(config, test) {
  return (test && test.executionMode) || getExecutionMode(config);
}

/**
 * Counts across configs that have results.
 * simulatedRatio is over configs with a known mode (unknown ones are excluded).
 */
export function suiteExecutionStats(configs) {
  const stats = { real: 0, simulated: 0, partial: 0, unknown: 0, total: 0, known: 0, simulatedRatio: 0 };
  (configs || []).forEach((c) => {
    if (!c.tests || c.tests.length === 0) return;
    stats[getExecutionMode(c)] += 1;
    stats.total += 1;
  });
  stats.known = stats.real + stats.simulated + stats.partial;
  stats.simulatedRatio = stats.known > 0 ? stats.simulated / stats.known : 0;
  return stats;
}

/** True when more than half of the (known-mode) suite is simulated. */
export function isMostlySimulated(stats) {
  return stats.known > 0 && stats.simulatedRatio > 0.5;
}
