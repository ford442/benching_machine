#!/usr/bin/env node
// Verifies that build outputs exist ON DISK (built or committed) at the paths the
// loaders consume: every `artifacts[]` entry in shared/benchmark-registry.json,
// plus the rack unit images in public/design/ (must be real PNGs, not placeholders).
// Intended for `npm run build:all-wasm && npm run verify:artifacts`. Exit 1 on any miss.
// (scripts/check-artifacts.js is different: it checks git-tracked artifacts vs status labels.)
const fs = require('fs');
const path = require('path');
const registry = require('../shared/benchmark-registry.json');

const ROOT = path.resolve(__dirname, '..');
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const MIN_IMAGE_BYTES = 100 * 1024;
const problems = [];
const owners = new Map();

for (const cfg of registry.configurations) {
  for (const a of cfg.artifacts || []) {
    if (!owners.has(a)) owners.set(a, []);
    owners.get(a).push(cfg.id);
  }
}
for (const [rel, ids] of owners) {
  const abs = path.join(ROOT, rel);
  const ok = fs.existsSync(abs) && fs.statSync(abs).size > 0;
  console.log(`${ok ? 'ok     ' : 'MISSING'} ${rel}  (${ids.join(', ')})`);
  if (!ok) problems.push(rel);
}

const designDir = path.join(ROOT, 'design');
for (const f of fs.readdirSync(designDir).filter((n) => /^rack_unit_.*\.png$/.test(n))) {
  const rel = `public/design/${f}`;
  const abs = path.join(ROOT, rel);
  let ok = false;
  if (fs.existsSync(abs) && fs.statSync(abs).size >= MIN_IMAGE_BYTES) {
    const fd = fs.openSync(abs, 'r');
    const buf = Buffer.alloc(4);
    fs.readSync(fd, buf, 0, 4, 0);
    fs.closeSync(fd);
    ok = buf.equals(PNG_MAGIC);
  }
  console.log(`${ok ? 'ok     ' : 'INVALID'} ${rel}${ok ? '' : '  (run: npm run copy:assets)'}`);
  if (!ok) problems.push(rel);
}

if (problems.length) {
  console.error(`\nverify:artifacts failed: ${problems.length} missing/invalid file(s).`);
  process.exit(1);
}
console.log('\nverify:artifacts: all artifacts present.');
