#!/usr/bin/env node
// Browser check for the CPU racks: serves build/ under /benching-machine/, clicks
// "Run Full Suite" and fails on any 404 or any CPU rack that did not measure every
// one of its workloads. GPU racks are ignored (see smoke-webgpu-dispatch.js).
//
// Usage: npm run build && node scripts/smoke-racks.js [screenshot.png]
// Needs `playwright-core` (npm install --no-save playwright-core). Set
// CHROME_CHANNEL=chrome to use an installed Google Chrome. Memory64 needs Chrome 133+.
const registry = require('../shared/benchmark-registry.json');
const { serveBuild } = require('./lib/serve-build');

let chromium;
try { ({ chromium } = require('playwright-core')); } catch { ({ chromium } = require('playwright')); }

// Workloads a rack declares but its module does not export.
const NOT_EXPORTED = { wasm_as: ['prime_check'] };

const cpuRacks = registry.configurations.filter(
  (c) => !c.hidden && registry.loaderConfigs.includes(c.id)
);
const workload = Object.fromEntries(registry.workloads.map((w) => [w.id, w]));

function check(results) {
  const problems = [];
  for (const rack of cpuRacks) {
    const got = results.configurations.find((c) => c.id === rack.id);
    for (const id of rack.workloads) {
      if ((NOT_EXPORTED[rack.id] || []).includes(id)) continue;
      const { testName, derivedFrom } = workload[id];
      const test = got && got.tests.find((t) => t.name === testName);
      if (!test) problems.push(`${rack.id}: no "${testName}" result`);
      else if (!derivedFrom && test.executionMode !== 'real') problems.push(`${rack.id}: "${testName}" was ${test.executionMode}: ${test.fallbackReason}`);
    }
  }
  for (const hidden of registry.configurations.filter((c) => c.hidden)) {
    if (results.configurations.some((c) => c.id === hidden.id)) problems.push(`${hidden.id}: hidden rack is shown`);
  }
  return problems;
}

async function main() {
  const site = await serveBuild();
  const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
    page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) console.log(`[browser] ${m.text()}`); });
    page.on('pageerror', (e) => console.log(`[browser] ${e}`));
    await page.goto(site.url);
    await page.getByRole('button', { name: /Run Full Suite/ }).click();
    await page.getByText('Complete', { exact: true }).waitFor({ timeout: 600000 });
    const results = await page.evaluate(() => JSON.parse(localStorage.getItem('benching_machine_live_data')));

    for (const rack of cpuRacks) {
      const got = results.configurations.find((c) => c.id === rack.id);
      const tests = got.tests.map((t) => `${t.name} ${Math.round(t.opsPerSec)}${t.executionMode === 'real' ? '' : ` (${t.executionMode})`}`);
      console.log(`${rack.id.padEnd(13)} ${tests.join(' | ')}`);
    }

    await page.getByRole('button', { name: 'Compiler Charts', exact: true }).click();
    await page.getByRole('button', { name: /Speedup vs Baseline/ }).click();
    console.log(`\nSpeedup vs js_inline:\n${(await page.locator('.speedup-chart').innerText()).replace(/\n(?=[\d.]+×)/g, '  ')}`);
    if (process.argv[2]) await page.screenshot({ path: process.argv[2] });

    // The bundled baseline is fetched by URL too.
    await page.getByRole('button', { name: /Load CPU Baseline/ }).click();
    await page.getByText(/✓ Loaded/).waitFor({ timeout: 10000 });

    const problems = [...check(results), ...site.missing.map((u) => `404 ${u}`)];
    if (problems.length) throw new Error(`\n  ${problems.join('\n  ')}`);
    console.log(`\nsmoke: all ${cpuRacks.length} CPU racks ran for real, no 404s.`);
  } finally {
    await browser.close();
  }
}

main()
  .then(() => process.exit(0), (e) => { console.error(`smoke failed: ${e.message}`); process.exit(1); });
