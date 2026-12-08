import registry from '../../shared/benchmark-registry.json';
import { configurations, machineProfiles } from '../generated/benchmarkRegistry';

const STATUSES = ['real', 'simulated', 'experimental'];

describe('benchmark registry schema', () => {
  test('config ids are unique', () => {
    const ids = registry.configurations.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test.each(registry.configurations.map((c) => [c.id, c]))('%s is well-formed', (_id, c) => {
    expect(typeof c.name).toBe('string');
    expect(c.color).toMatch(/^#[0-9a-fA-F]{3,8}$/);
    expect(c.multiplier).toBeGreaterThan(0);
    expect(['js', 'wasm', 'gpu']).toContain(c.compilation.family);
    expect(STATUSES).toContain(c.compilation.status);
    expect(Array.isArray(c.compilation.flags)).toBe(true);
  });

  test('generated module matches the registry', () => {
    expect(configurations.map((c) => c.id)).toEqual(registry.configurations.map((c) => c.id));
  });

  test('machine profiles have a positive multiplier', () => {
    Object.values(machineProfiles).forEach((p) => expect(p.multiplier).toBeGreaterThan(0));
  });
});
