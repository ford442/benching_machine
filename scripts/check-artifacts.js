#!/usr/bin/env node
// Verifies that every config marked `status: "real"` has the build artifacts it
// declares (`artifacts[]` in shared/benchmark-registry.json) in the repository,
// and reports the effective label BENCHMARKS_STATUS.md will use.
// Exit 1 if a "real" config is missing its artifacts (use --warn to never fail).
const { evaluateAll } = require('./lib/status');

const warnOnly = process.argv.includes('--warn');
const results = evaluateAll();
const rows = results.map((r) => [
  r.id,
  r.registryStatus,
  r.artifacts.length === 0 ? 'n/a' : r.missing.length ? 'missing' : 'present',
  r.effective + (r.missing.length ? `: ${r.missing.join(', ')}` : ''),
]);
const w = (i) => Math.max(...rows.map((r) => String(r[i]).length));
rows.forEach((r) => console.log(`${String(r[0]).padEnd(w(0))}  ${String(r[1]).padEnd(w(1))}  ${String(r[2]).padEnd(8)}  ${r[3]}`));

const violations = results.filter((r) => r.violation);
if (violations.length) {
  violations.forEach((r) => {
    if (process.env.GITHUB_ACTIONS) console.log(`::warning title=Missing artifact::${r.id} is marked real but is missing ${r.missing.join(', ')}`);
  });
  console.error(`\n${violations.length} config(s) marked "real" lack artifacts in the repo (${violations.map((r) => r.id).join(', ')}). They run as simulations until built; BENCHMARKS_STATUS.md already labels them so. Build + commit the artifacts or mark them "simulated"/"experimental" in shared/benchmark-registry.json.`);
  if (!warnOnly) process.exit(1);
}
