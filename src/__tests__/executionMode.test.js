import {
  tagResults, summarizeExecution, getExecutionMode, getTestMode, suiteExecutionStats,
  isMostlySimulated, describeFailure, artifactMissingReason, REASONS,
} from '../utils/executionMode';

const t = (name, mode, reason) => ({ name, opsPerSec: 1, ...(mode ? { executionMode: mode } : {}), ...(reason ? { fallbackReason: reason } : {}) });

describe('tagResults', () => {
  test('stamps mode and reason without mutating input', () => {
    const input = [{ name: 'a', opsPerSec: 1 }];
    const out = tagResults(input, 'simulated', 'because');
    expect(out[0]).toMatchObject({ executionMode: 'simulated', fallbackReason: 'because' });
    expect(input[0].executionMode).toBeUndefined();
  });
  test('real results never carry a fallbackReason', () => {
    const out = tagResults([{ name: 'a', fallbackReason: 'stale' }], 'real', 'ignored');
    expect(out[0].executionMode).toBe('real');
    expect(out[0].fallbackReason).toBeUndefined();
  });
});

describe('summarizeExecution', () => {
  test('all real → real, no reason', () => {
    expect(summarizeExecution([t('a', 'real'), t('b', 'real')])).toEqual({ executionMode: 'real' });
  });
  test('all simulated → simulated with first reason', () => {
    expect(summarizeExecution([t('a', 'simulated', 'r1'), t('b', 'simulated', 'r2')]))
      .toEqual({ executionMode: 'simulated', fallbackReason: 'r1' });
  });
  test('mixture → partial naming the simulated tests', () => {
    const s = summarizeExecution([t('base', 'real'), t('opt', 'simulated', 'derived')]);
    expect(s.executionMode).toBe('partial');
    expect(s.fallbackReason).toContain('opt');
    expect(s.fallbackReason).toContain('derived');
  });
  test('untagged tests → nothing (stays unverified)', () => {
    expect(summarizeExecution([t('a')])).toEqual({});
    expect(summarizeExecution([])).toEqual({});
  });
});

describe('getExecutionMode / getTestMode', () => {
  test('unknown when no metadata exists — never assumed real', () => {
    expect(getExecutionMode({ tests: [t('a')] })).toBe('unknown');
    expect(getExecutionMode({})).toBe('unknown');
  });
  test('config value wins, else derived from tests', () => {
    expect(getExecutionMode({ executionMode: 'partial', tests: [] })).toBe('partial');
    expect(getExecutionMode({ tests: [t('a', 'simulated', 'x')] })).toBe('simulated');
  });
  test('test inherits its config mode when untagged', () => {
    expect(getTestMode({ executionMode: 'simulated' }, t('a'))).toBe('simulated');
    expect(getTestMode({ executionMode: 'simulated' }, t('a', 'real'))).toBe('real');
  });
});

describe('suite stats and banner threshold', () => {
  const cfg = (mode) => ({ executionMode: mode, tests: [t('a')] });
  test('>50% simulated triggers; exactly 50% does not', () => {
    expect(isMostlySimulated(suiteExecutionStats([cfg('simulated'), cfg('simulated'), cfg('real')]))).toBe(true);
    expect(isMostlySimulated(suiteExecutionStats([cfg('simulated'), cfg('real')]))).toBe(false);
  });
  test('configs without results and unknown-mode configs are excluded from the ratio', () => {
    const stats = suiteExecutionStats([cfg('simulated'), cfg(undefined), { tests: [] }]);
    expect(stats).toMatchObject({ total: 2, known: 1, unknown: 1, simulated: 1 });
    expect(isMostlySimulated(stats)).toBe(true);
  });
  test('nothing known → no banner', () => {
    expect(isMostlySimulated(suiteExecutionStats([]))).toBe(false);
  });
});

describe('describeFailure', () => {
  test('maps loader error codes to reasons', () => {
    expect(describeFailure({ code: 'ARTIFACT_MISSING', url: '/wasm/swarm.js' })).toBe(artifactMissingReason(['/wasm/swarm.js']));
    expect(describeFailure({ code: 'NO_ISOLATION' })).toMatch(/cross-origin isolation/);
    expect(describeFailure({ code: 'NO_LOADER' })).toBe(REASONS.noLoader);
  });
  test('unknown errors keep their message', () => {
    expect(describeFailure(new Error('boom'))).toContain('boom');
  });
});
