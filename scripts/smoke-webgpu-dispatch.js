#!/usr/bin/env node
// Browser check for the WebGPU dispatch benchmark: serves build/, clicks
// "GPU Benchmarks" and fails unless both the JS and the C++/WASM rack report
// measured results and appear together in the dispatch chart. Uses SwiftShader
// (software Vulkan), so it needs no GPU; the numbers it prints describe
// SwiftShader, not a real adapter.
//
// Usage: npm run build && node scripts/smoke-webgpu-dispatch.js [screenshot.png]
// Needs `playwright-core` (npm install --no-save playwright-core). Set
// CHROME_CHANNEL=chrome to use an installed Google Chrome.
const fs = require('fs');
const http = require('http');
const path = require('path');

let chromium;
try { ({ chromium } = require('playwright-core')); } catch { ({ chromium } = require('playwright')); }

const BUILD = path.resolve(__dirname, '..', 'build');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png' };

const server = http.createServer((req, res) => {
  const file = path.join(BUILD, path.normalize(decodeURIComponent(req.url.split('?')[0])).replace(/\/$/, '/index.html'));
  if (!file.startsWith(BUILD + path.sep) || !fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Embedder-Policy': 'require-corp',
  });
  fs.createReadStream(file).pipe(res);
});

async function main() {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || undefined,
    args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
    page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) console.log(`[browser] ${m.text()}`); });
    page.on('pageerror', (e) => console.log(`[browser] ${e}`));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.getByRole('button', { name: /GPU Benchmarks/ }).click();
    await page.getByText('GPU Complete').waitFor({ timeout: 120000 });
    await page.getByRole('button', { name: 'Compiler Charts', exact: true }).click();
    await page.getByRole('button', { name: /WebGPU Dispatch: JS vs WASM/ }).click();

    const summary = await page.locator('.dispatch-summary').innerText();
    console.log(summary);
    if (process.argv[2]) await page.screenshot({ path: process.argv[2] });

    const panels = await page.locator('.dispatch-ratio').count();
    const bars = await page.locator('.grouped-chart .bar-row').count();
    if (panels !== 2 || bars !== 4) throw new Error(`expected 2 comparisons and 4 bars, got ${panels} and ${bars}`);
    if (await page.locator('.dispatch-warning').count()) throw new Error('at least one rack fell back to simulation (see [browser] lines above)');
    console.log('\nsmoke: both dispatch racks ran for real.');
  } finally {
    await browser.close();
  }
}

main()
  .catch((e) => { console.error(`smoke failed: ${e.message}`); process.exitCode = 1; })
  .finally(() => server.close());
