import { configurations } from '../generated/benchmarkRegistry';
import { racks, withoutHidden } from '../utils/racks';
import { assetUrl } from '../utils/artifactProbe';
import { relativeSpeed, sharedTestNames } from '../utils/relativeSpeed';

describe('visible racks', () => {
  test('configs with no real build are hidden, also from saved data', () => {
    const ids = racks.map((c) => c.id);
    expect(ids).not.toContain('wasm_javy');
    expect(ids).not.toContain('wasmfs');
    const data = { timestamp: 't', configurations: [{ id: 'wasmfs' }, { id: 'wasm_emcc' }] };
    expect(withoutHidden(data).configurations).toEqual([{ id: 'wasm_emcc' }]);
    expect(withoutHidden(null)).toBeNull();
  });

  test('every visible CPU rack can be measured', () => {
    racks.filter((c) => c.compilation.family !== 'gpu').forEach((c) => {
      expect([c.id, c.compilation.status]).toEqual([c.id, 'real']);
      expect(c.artifacts.length).toBeGreaterThan(0);
    });
    expect(configurations.length).toBeGreaterThan(racks.length);
  });
});

describe('asset URLs on a sub-path deployment', () => {
  const env = process.env;
  afterEach(() => { process.env = env; });

  // import() resolves a relative URL against static/js/, so it must be absolute.
  test('resolve against the page, with the relative PUBLIC_URL of a build', () => {
    process.env = { ...env, PUBLIC_URL: '.' };
    const page = 'https://example.test/benching-machine/index.html';
    expect(assetUrl('public/benchmarks/physics/candy_physics.js', page))
      .toBe('https://example.test/benching-machine/benchmarks/physics/candy_physics.js');
  });
});

describe('relative speed', () => {
  const rack = (...tests) => ({ tests: tests.map(([name, opsPerSec]) => ({ name, opsPerSec })) });

  test('compares only shared tests, so an extra fast test changes nothing', () => {
    const base = rack(['a', 100], ['b', 10]);
    const other = rack(['a', 400], ['b', 10], ['physics', 1e6]);
    expect(sharedTestNames([base, other])).toEqual(['a', 'b']);
    expect(relativeSpeed(other, base)).toBeCloseTo(2);
    expect(relativeSpeed(rack(['c', 5]), base)).toBeNull();
  });
});
