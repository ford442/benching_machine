// Shared by scripts/check-artifacts.js and scripts/generate-status-doc.js so the
// CI artifact check and the BENCHMARKS_STATUS.md labels can never disagree.
//
// Rule: a config is only labelled "Real" when its registry status is `real` AND
// every artifact it declares (`artifacts[]` in shared/benchmark-registry.json)
// is present in the repository (tracked by git). Anything else is shown as
// simulated, because that is what the app does at runtime when a file is absent.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const registry = require('../../shared/benchmark-registry.json');

let tracked = null;
function trackedFiles() {
  if (tracked) return tracked;
  try {
    const out = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    tracked = new Set(out.split('\0').filter(Boolean));
  } catch {
    tracked = false; // not a git checkout (e.g. tarball): fall back to the filesystem
  }
  return tracked;
}

// "In the repo" = tracked by git, so a locally built (gitignored) artifact does not
// change the generated docs between machines. Falls back to disk outside git.
function inRepo(relPath) {
  const files = trackedFiles();
  return files ? files.has(relPath) : fs.existsSync(path.join(ROOT, relPath));
}

const CAPABILITY_LABELS = {
  webgpu: 'WebGPU',
  webgl2: 'WebGL2',
  memory64: 'Memory64',
  crossOriginIsolation: 'COOP/COEP isolation',
};

function evaluate(cfg) {
  const registryStatus = (cfg.compilation && cfg.compilation.status) || 'simulated';
  const artifacts = cfg.artifacts || [];
  const missing = artifacts.filter((p) => !inRepo(p));
  let effective;
  if (cfg.hidden) effective = 'Hidden (no real build)';
  else if (registryStatus === 'simulated') effective = 'Simulated';
  else if (missing.length) effective = 'Simulated (artifact not in repo)';
  else effective = registryStatus === 'real' ? 'Real' : 'Experimental';
  // CLI / bench server: needs a nodeTarget and its artifacts, but no browser API.
  const nodeReal = !!cfg.nodeTarget && missing.length === 0;
  let node = 'Simulated';
  if (nodeReal) node = 'Real';
  else if (cfg.nodeTarget) node = 'Simulated (artifact not in repo)';
  return {
    id: cfg.id,
    node,
    name: cfg.name,
    desc: cfg.desc,
    family: cfg.compilation && cfg.compilation.family,
    registryStatus,
    artifacts,
    missing,
    requires: (cfg.requires || []).map((r) => CAPABILITY_LABELS[r] || r),
    effective,
    hidden: !!cfg.hidden,
    // A "real" label the repo cannot back up.
    violation: registryStatus === 'real' && missing.length > 0,
  };
}

const evaluateAll = () => registry.configurations.map(evaluate);

module.exports = { ROOT, registry, evaluate, evaluateAll, inRepo };
