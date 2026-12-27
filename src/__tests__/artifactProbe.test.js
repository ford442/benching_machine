import fs from 'fs';
import path from 'path';
import { artifactUrl, urlExists, probeArtifacts, predictExecution } from '../utils/artifactProbe';
import registry from '../../shared/benchmark-registry.json';

const res = (status, type = 'application/javascript') => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (h) => (h.toLowerCase() === 'content-type' ? type : null) },
});

describe('artifactUrl', () => {
  test('maps repo paths under public/ to served URLs', () => {
    expect(artifactUrl('public/wasm/swarm.js', '')).toBe('/wasm/swarm.js');
    expect(artifactUrl('public/wasm/swarm.js', '/app')).toBe('/app/wasm/swarm.js');
  });
});

describe('urlExists', () => {
  test('200 JS is present', async () => {
    expect(await urlExists('/a.js', async () => res(200))).toBe(true);
  });
  test('404 is missing', async () => {
    expect(await urlExists('/a.js', async () => res(404))).toBe(false);
  });
  test('SPA fallback (200 text/html) counts as missing', async () => {
    expect(await urlExists('/a.js', async () => res(200, 'text/html; charset=utf-8'))).toBe(false);
  });
  test('falls back to GET when HEAD is not allowed', async () => {
    const calls = [];
    const f = async (_u, o) => { calls.push(o.method); return o.method === 'HEAD' ? res(405) : res(206); };
    expect(await urlExists('/a.js', f)).toBe(true);
    expect(calls).toEqual(['HEAD', 'GET']);
  });
  test('network errors count as missing', async () => {
    expect(await urlExists('/a.js', async () => { throw new Error('offline'); })).toBe(false);
  });
});

describe('probeArtifacts', () => {
  const configs = [
    { id: 'a', artifacts: ['public/wasm/swarm.js', 'public/wasm/swarm.wasm'] },
    { id: 'b', artifacts: ['public/wasm/swarm.js'] },
    { id: 'c' },
  ];
  test('reports missing files per config, fetches each URL once, skips configs without artifacts', async () => {
    const seen = [];
    const fetchImpl = async (url) => { seen.push(url); return url.endsWith('.wasm') ? res(404) : res(200); };
    const out = await probeArtifacts(configs, { fetchImpl, publicUrl: '' });
    expect(out.a).toEqual({ required: configs[0].artifacts, missing: ['public/wasm/swarm.wasm'], available: false });
    expect(out.b.available).toBe(true);
    expect(out.c).toBeUndefined();
    expect(seen.filter((u) => u === '/wasm/swarm.js')).toHaveLength(1);
  });
});

describe('predictExecution', () => {
  const caps = { webgpu: true, webgl2: true, crossOriginIsolation: true };
  const probe = (artifacts = {}, capabilities = caps) => ({ artifacts, capabilities });
  const cfg = (extra) => ({ id: 'x', compilation: { status: 'real' }, ...extra });

  test('null while probing', () => {
    expect(predictExecution(cfg(), null)).toBeNull();
  });
  test('missing artifact → simulated with the files named', () => {
    const p = predictExecution(cfg({ artifacts: ['public/a.js'] }), probe({ x: { available: false, missing: ['public/a.js'] } }));
    expect(p.executionMode).toBe('simulated');
    expect(p.fallbackReason).toContain('public/a.js');
  });
  test('unmet capability → simulated with reason', () => {
    const p = predictExecution(cfg({ requires: ['webgpu'] }), probe({}, { ...caps, webgpu: false }));
    expect(p.executionMode).toBe('simulated');
    expect(p.fallbackReason).toMatch(/WebGPU/);
  });
  test('registry-simulated config with nothing to load → simulated by design', () => {
    expect(predictExecution(cfg({ compilation: { status: 'simulated' } }), probe()).executionMode).toBe('simulated');
  });
  test('a config can say why it is simulated', () => {
    const p = predictExecution(cfg({ compilation: { status: 'simulated' }, simulatedReason: 'No toolchain.' }), probe());
    expect(p).toEqual({ executionMode: 'simulated', fallbackReason: 'No toolchain.' });
  });
  test('artifacts present + capabilities met → real', () => {
    const p = predictExecution(cfg({ artifacts: ['public/a.js'], requires: ['webgpu'] }), probe({ x: { available: true, missing: [] } }));
    expect(p).toEqual({ executionMode: 'real' });
  });
});

describe('registry declarations', () => {
  test('every artifact path lives under public/ so it can be probed over HTTP', () => {
    registry.configurations.forEach((c) => (c.artifacts || []).forEach((p) => expect(p).toMatch(/^public\//)));
  });
  test('requires[] only uses capabilities the probe knows about', () => {
    const known = ['webgpu', 'webgl2', 'crossOriginIsolation', 'memory64'];
    registry.configurations.forEach((c) => (c.requires || []).forEach((r) => expect(known).toContain(r)));
  });
  test('every real WASM config has a loader and an artifact', () => {
    const real = registry.configurations.filter((c) => c.compilation.family === 'wasm' && c.compilation.status === 'real');
    real.forEach((c) => {
      if (c.id === 'webgpu_dispatch_wasm') { // has its own loader
        const own = fs.readFileSync(path.resolve(__dirname, '../utils/webgpuWasmBenchLoader.js'), 'utf8');
        expect(c.artifacts).toHaveLength(2);
        c.artifacts.forEach((a) => expect(own).toContain(`'${a}'`));
        return;
      }
      expect(registry.loaderConfigs).toContain(c.id);
      const loader = fs.readFileSync(path.resolve(__dirname, '../utils/wasmLoader.js'), 'utf8');
      expect(loader).toContain(`case '${c.id}':`);
      expect(c.artifacts.length).toBeGreaterThan(0);
    });
  });
  test('every config the browser loader loads from an artifact declares it', () => {
    const { loaderConfigs } = registry;
    registry.configurations.filter((c) => c.family !== 'gpu' && c.artifacts && c.id !== 'webgpu_dispatch_wasm').forEach(({ id }) => {
      expect(loaderConfigs).toContain(id);
      expect(registry.configurations.find((c) => c.id === id).artifacts.length).toBeGreaterThan(0);
    });
  });
});
