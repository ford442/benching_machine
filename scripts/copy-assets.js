#!/usr/bin/env node
// Copies the full-size rack unit images from design/ (source of truth) into
// public/design/ where the app serves them. public/design/rack_unit_*.png is
// gitignored (7-8 MB each); this runs automatically before `web` and `build`.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'design');
const DEST = path.join(ROOT, 'public', 'design');
const PATTERN = /^rack_unit_.*\.png$/;

fs.mkdirSync(DEST, { recursive: true });
const files = fs.readdirSync(SRC).filter((f) => PATTERN.test(f));
if (!files.length) {
  console.error(`copy:assets: no rack_unit_*.png found in ${path.relative(ROOT, SRC)}`);
  process.exit(1);
}
for (const f of files) {
  const src = path.join(SRC, f);
  const dest = path.join(DEST, f);
  const s = fs.statSync(src);
  if (fs.existsSync(dest) && fs.statSync(dest).size === s.size) {
    console.log(`up to date  public/design/${f}`);
    continue;
  }
  fs.copyFileSync(src, dest);
  console.log(`copied      public/design/${f} (${(s.size / 1048576).toFixed(1)} MB)`);
}
