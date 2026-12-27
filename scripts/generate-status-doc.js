#!/usr/bin/env node
// Regenerates the status table in BENCHMARKS_STATUS.md (between the GENERATED
// markers) from shared/benchmark-registry.json + artifact presence in the repo.
//
//   node scripts/generate-status-doc.js          # rewrite the table
//   node scripts/generate-status-doc.js --check  # exit 1 if the table is stale (CI)
const fs = require('fs');
const path = require('path');
const { ROOT, registry, evaluateAll } = require('./lib/status');

const DOC = path.join(ROOT, 'BENCHMARKS_STATUS.md');
const BEGIN = '<!-- BEGIN GENERATED STATUS TABLE (npm run status:generate) -->';
const END = '<!-- END GENERATED STATUS TABLE -->';

const EFFECTIVE_ICON = { Real: '✅', Experimental: '🧪' };

function artifactCell(r) {
  if (r.artifacts.length === 0) return '—';
  if (r.missing.length === 0) return '✓ in repo';
  return `✗ missing: ${r.missing.map((p) => `\`${p}\``).join(', ')}`;
}

// Targets that implement each workload in Node (see backend/benchmarks/workloads).
const TARGET_WORKLOADS = {
  js_build: ['fibonacci', 'prime_check', 'matrix_multiply'],
  assemblyscript: ['fibonacci', 'matrix_multiply'],
  rust: ['fibonacci', 'prime_check', 'matrix_multiply'],
  cheerp: ['fibonacci', 'prime_check', 'matrix_multiply'],
  swarm: ['fibonacci', 'prime_check', 'matrix_multiply', 'physics_sim'],
  emcc: ['fibonacci', 'prime_check', 'matrix_multiply', 'physics_sim'],
  wasm_startup: ['wasm_startup'],
};

function nodeConfigs(w) {
  const ids = registry.configurations
    .filter((c) => c.nodeTarget && TARGET_WORKLOADS[c.nodeTarget].includes(w.id))
    .map((c) => `\`${c.id}\``);
  return ids.join(', ') || '—';
}

function renderTable() {
  const rows = evaluateAll();
  const real = rows.filter((r) => r.effective === 'Real').length;
  const hidden = rows.filter((r) => r.hidden).length;
  const lines = [
    BEGIN,
    '<!-- Do not edit by hand: regenerated from shared/benchmark-registry.json. CI fails if stale. -->',
    '',
    `**${real} of ${rows.length - hidden} racks** can run real code in the web UI from a stock checkout (artifact present; browser requirements permitting — see "Needs at runtime"). Any others are simulated (registry multiplier) until their artifact is built and committed. ${hidden} config(s) with no real build are hidden from the web UI. A run can still fall back at runtime; each result records \`executionMode\` and \`fallbackReason\` (see below).`,
    '',
    '| Config ID | Name | Family | Registry status | Artifacts | Web UI status | Needs at runtime | CLI / API (Node) |',
    '|-----------|------|--------|-----------------|-----------|---------------|------------------|------------------|',
  ];
  rows.forEach((r) => {
    const icon = EFFECTIVE_ICON[r.effective] || '⚠️';
    lines.push(
      `| \`${r.id}\` | ${r.name} | ${r.family} | ${r.registryStatus} | ${artifactCell(r)} | ${icon} ${r.effective} | ${r.requires.join(', ') || '—'} | ${r.node === 'Real' ? '✅' : '⚠️'} ${r.node} |`
    );
  });
  const explained = registry.configurations.filter((c) => c.simulatedReason);
  if (explained.length) {
    lines.push('', '### Why some configs have no real build', '');
    explained.forEach((c) => lines.push(`- \`${c.id}\`: ${c.simulatedReason}`));
  }
  lines.push(
    '',
    '### Workloads',
    '',
    'Test names and parameters are shared by the web UI, `cli.js run --config` and `/api/run`. A config runs for real only the workloads its module exports.',
    '',
    '| Workload ID | Test name | What 1 op is | Runs in Node | Real in Node for | Browser implementation |',
    '|-------------|-----------|--------------|--------------|------------------|------------------------|'
  );
  registry.workloads.forEach((w) => {
    let node = w.node ? '✅ Yes' : '🌐 Browser only';
    if (w.derivedFrom) node = `~ Derived (${w.derivedFrom} × ${w.factor})`;
    lines.push(`| \`${w.id}\` | ${w.testName} | ${w.desc} | ${node} | ${nodeConfigs(w)} | \`${w.browser}\` |`);
  });
  lines.push('', END);
  return lines.join('\n');
}

function main() {
  const check = process.argv.includes('--check');
  const doc = fs.readFileSync(DOC, 'utf8');
  const a = doc.indexOf(BEGIN);
  const b = doc.indexOf(END);
  if (a === -1 || b === -1 || b < a) {
    console.error(`Markers not found in ${path.relative(ROOT, DOC)}.`);
    process.exit(1);
  }
  const next = doc.slice(0, a) + renderTable() + doc.slice(b + END.length);
  if (check) {
    if (next !== doc) {
      console.error('BENCHMARKS_STATUS.md status table is stale. Run `npm run status:generate` and commit the result.');
      process.exit(1);
    }
    console.log('BENCHMARKS_STATUS.md status table is up to date.');
    return;
  }
  fs.writeFileSync(DOC, next);
  console.log('Updated BENCHMARKS_STATUS.md');
}

main();
