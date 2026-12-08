import { diffSnapshots } from '../utils/snapshotManager';

const cfg = (id, tests) => ({ id, tests: tests.map(([name, opsPerSec]) => ({ name, opsPerSec })) });

describe('diffSnapshots', () => {
  test('computes per-test delta and percent change', () => {
    const r = diffSnapshots([cfg('a', [['fib', 100]])], [cfg('a', [['fib', 150]])]);
    expect(r.a.fib).toEqual({ delta: 50, pct: 50 });
  });

  test('computes the average across shared tests only', () => {
    const base = [cfg('a', [['x', 100], ['y', 200], ['gone', 999]])];
    const cur = [cfg('a', [['x', 200], ['y', 200], ['new', 1]])];
    expect(diffSnapshots(base, cur).a.__avg__).toEqual({ delta: 50, pct: pct(50, 150) });
  });

  test('skips configs missing from the baseline and handles zero baselines', () => {
    const r = diffSnapshots([cfg('a', [['x', 0]])], [cfg('a', [['x', 5]]), cfg('b', [['x', 1]])]);
    expect(r.b).toBeUndefined();
    expect(r.a.x.pct).toBe(0);
  });

  test('returns {} for missing input', () => {
    expect(diffSnapshots(null, [])).toEqual({});
  });
});

function pct(delta, base) { return (delta / base) * 100; }
