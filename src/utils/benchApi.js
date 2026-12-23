// Client for the optional bench server (backend/server.js). Enabled at build time
// with REACT_APP_USE_BACKEND=true; REACT_APP_BENCH_API overrides the address.

import { configurations } from '../generated/benchmarkRegistry';

/** True if this config should be measured by the bench server, i.e. in Node. */
export function shouldUseBackend(configId) {
  if (process.env.REACT_APP_USE_BACKEND !== 'true') return false;
  const config = configurations.find((c) => c.id === configId);
  return !!config && !!config.nodeTarget;
}

/** Run one config on the bench server and return its tests. */
export async function runOnBackend(configId) {
  const base = process.env.REACT_APP_BENCH_API || 'http://localhost:4000';
  const response = await fetch(`${base}/api/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ configs: [configId] }),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
  return body.configurations[0].tests;
}
