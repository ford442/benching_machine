import { scaleBenchmarkData, getSimulatedScore } from '../utils/scaleBenchmarkData';

const data = () => ({
  timestamp: 't',
  configurations: [
    { id: 'j', compilation: { family: 'js' }, tests: [{ name: 'a', opsPerSec: 100, avgOpsPerSec: 50 }] },
    { id: 'w', compilation: { family: 'wasm' }, tests: [{ name: 'a', opsPerSec: 100 }] },
  ],
});
const profile = { id: 'p', multiplier: 2, familyMultipliers: { js: 1, wasm: 3 } };

describe('scaleBenchmarkData', () => {
  test('applies base multiplier times family multiplier', () => {
    const s = scaleBenchmarkData(data(), profile);
    expect(s.configurations[0].tests[0].opsPerSec).toBe(200);
    expect(s.configurations[0].tests[0].avgOpsPerSec).toBe(100);
    expect(s.configurations[1].tests[0].opsPerSec).toBe(600);
    expect(s.machineProfile).toBe('p');
  });

  test('does not mutate its input', () => {
    const d = data();
    scaleBenchmarkData(d, profile);
    expect(d.configurations[0].tests[0].opsPerSec).toBe(100);
  });

  test('returns input unchanged when profile is missing', () => {
    const d = data();
    expect(scaleBenchmarkData(d, null)).toBe(d);
  });

  test('getSimulatedScore sums scaled ops/sec', () => {
    expect(getSimulatedScore(data().configurations[1], profile)).toBe(600);
  });
});
