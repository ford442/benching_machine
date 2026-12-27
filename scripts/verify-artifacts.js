#!/usr/bin/env node
// Checks that every file the racks load is there: each `artifacts[]` entry of the
// visible configs in shared/benchmark-registry.json, the rack unit images and the
// GPU scripts and baseline that the page loads.
//
//   node scripts/verify-artifacts.js                 in public/ (after a toolchain build)
//   node scripts/verify-artifacts.js build           in build/  (what gets deployed; runs after `npm run build`)
//   node scripts/verify-artifacts.js https://host/x/ on a deployed site
//
// Exit 1 on any miss. Behind an HTTP proxy, run the URL form with NODE_USE_ENV_PROXY=1.
// (scripts/check-artifacts.js is different: it checks git-tracked artifacts vs status labels.)
const fs = require('fs');
const path = require('path');
const registry = require('../shared/benchmark-registry.json');

const ROOT = path.resolve(__dirname, '..');
const arg = process.argv[2] || 'public';
const isUrl = /^https?:\/\//.test(arg);

/** Path below public/ → ids of the configs that need it. */
function requiredFiles() {
  const owners = new Map();
  const add = (file, owner) => owners.set(file, [...(owners.get(file) || []), owner]);
  registry.configurations
    .filter((c) => !c.hidden)
    .forEach((c) => (c.artifacts || []).forEach((a) => add(a.replace(/^public\//, ''), c.id)));
  fs.readdirSync(path.join(ROOT, 'design'))
    .filter((f) => /^rack_unit_.*\.png$/.test(f))
    .forEach((f) => add(`design/${f}`, 'rack image'));
  ['webgl-benchmarks.js', 'webgpu-benchmarks.js', 'gpu-benchmark-runner.js', 'baseline-benchmarks.json']
    .forEach((f) => add(f, 'page'));
  return owners;
}

// Rack images are 7-8 MB; anything tiny under design/ is a placeholder.
const minBytes = (file) => (file.startsWith('design/') ? 100 * 1024 : 1);

function checkDisk(dir, file) {
  const abs = path.join(ROOT, dir, file);
  if (!fs.existsSync(abs)) return 'not found';
  return fs.statSync(abs).size >= minBytes(file) ? null : 'empty or a placeholder';
}

// SPA hosts and error pages answer a missing file with HTML, so HTML means missing.
async function checkUrl(base, file) {
  const res = await fetch(new URL(file, base), { method: 'HEAD' });
  if (!res.ok) return `HTTP ${res.status}`;
  return (res.headers.get('content-type') || '').includes('text/html') ? 'served an HTML page' : null;
}

/** The page must load the bundle that was just built, and be cross-origin isolated. */
async function checkPage(base) {
  const res = await fetch(new URL(`index.html?check=${Date.now()}`, base));
  if (!res.ok) return [`index.html: HTTP ${res.status}`];
  const problems = [];
  const bundleOf = (html) => (html.match(/static\/js\/main\.[0-9a-f]+\.js/) || [])[0];
  const served = bundleOf(await res.text());
  const local = path.join(ROOT, 'build', 'index.html');
  const built = fs.existsSync(local) ? bundleOf(fs.readFileSync(local, 'utf8')) : null;
  if (!served) problems.push('index.html references no main bundle');
  else {
    if (built && built !== served) problems.push(`index.html is stale: it loads ${served}, build/ has ${built}`);
    const why = await checkUrl(base, served);
    if (why) problems.push(`${served}: ${why}`);
  }
  if (res.headers.get('cross-origin-opener-policy') !== 'same-origin'
    || res.headers.get('cross-origin-embedder-policy') !== 'require-corp') {
    problems.push('index.html lacks the COOP/COEP headers, so threaded racks cannot run');
  }
  return problems;
}

async function main() {
  const base = isUrl ? new URL(arg.endsWith('/') ? arg : `${arg}/`) : null;
  const problems = [];
  for (const [file, ids] of requiredFiles()) {
    const why = isUrl ? await checkUrl(base, file) : checkDisk(arg, file);
    console.log(`${why ? 'MISSING' : 'ok     '} ${file}  (${ids.join(', ')})${why ? `: ${why}` : ''}`);
    if (why) problems.push(`${file}: ${why}`);
  }
  if (isUrl) {
    const page = await checkPage(base);
    page.forEach((p) => console.log(`PROBLEM ${p}`));
    problems.push(...page);
  }
  if (problems.length) {
    console.error(`\nverify:artifacts failed (${arg}): ${problems.length} problem(s).`);
    process.exit(1);
  }
  console.log(`\nverify:artifacts: all present (${arg}).`);
}

main().catch((e) => { console.error(`verify:artifacts failed: ${e.message}${e.cause ? ` (${e.cause.message})` : ''}`); process.exit(1); });
