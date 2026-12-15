#!/usr/bin/env node
// Regenerates the status table in BENCHMARKS_STATUS.md (between the GENERATED
// markers) from shared/benchmark-registry.json + artifact presence in the repo.
//
//   node scripts/generate-status-doc.js          # rewrite the table
//   node scripts/generate-status-doc.js --check  # exit 1 if the table is stale (CI)
const fs = require('fs');
const path = require('path');
const { ROOT, evaluateAll } = require('./lib/status');

const DOC = path.join(ROOT, 'BENCHMARKS_STATUS.md');
const BEGIN = '<!-- BEGIN GENERATED STATUS TABLE (npm run status:generate) -->';
const END = '<!-- END GENERATED STATUS TABLE -->';

const EFFECTIVE_ICON = { Real: '✅', Experimental: '🧪' };

function artifactCell(r) {
  if (r.artifacts.length === 0) return '—';
  if (r.missing.length === 0) return '✓ in repo';
  return `✗ missing: ${r.missing.map((p) => `\`${p}\``).join(', ')}`;
}

function renderTable() {
  const rows = evaluateAll();
  const real = rows.filter((r) => r.effective === 'Real').length;
  const lines = [
    BEGIN,
    '<!-- Do not edit by hand: regenerated from shared/benchmark-registry.json. CI fails if stale. -->',
    '',
    `**${real} of ${rows.length} configs** can run real code from a stock checkout (artifact present; browser requirements permitting — see "Needs at runtime"). The rest are simulated (registry multiplier) until their artifact is built and committed. A run can still fall back at runtime; each result records \`executionMode\` and \`fallbackReason\` (see below).`,
    '',
    '| Config ID | Name | Family | Registry status | Artifacts | Effective status | Needs at runtime |',
    '|-----------|------|--------|-----------------|-----------|------------------|------------------|',
  ];
  rows.forEach((r) => {
    const icon = EFFECTIVE_ICON[r.effective] || '⚠️';
    lines.push(
      `| \`${r.id}\` | ${r.name} | ${r.family} | ${r.registryStatus} | ${artifactCell(r)} | ${icon} ${r.effective} | ${r.requires.join(', ') || '—'} |`
    );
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
