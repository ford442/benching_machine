// Racks do not all run the same tests, and ops/sec differ by orders of magnitude
// between tests, so averaging raw ops/sec compares nothing. Speeds are compared
// test by test, over the tests both sides ran, with a geometric mean.

export function geometricMean(values) {
  return Math.exp(values.reduce((sum, v) => sum + Math.log(v), 0) / values.length);
}

/** Names of the tests that every one of `configs` ran. */
export function sharedTestNames(configs) {
  const [first, ...rest] = configs.map((c) => (c.tests || []).filter((t) => t.opsPerSec > 0).map((t) => t.name));
  return (first || []).filter((name) => rest.every((names) => names.includes(name)));
}

/** How many times faster `config` is than `base`, or null if they share no test. */
export function relativeSpeed(config, base) {
  const names = sharedTestNames([config, base]);
  if (names.length === 0) return null;
  const ops = (c, name) => c.tests.find((t) => t.name === name).opsPerSec;
  return geometricMean(names.map((name) => ops(config, name) / ops(base, name)));
}
