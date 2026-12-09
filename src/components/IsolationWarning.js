import React from 'react';

/**
 * Dev-mode self-test: warns when the page is not cross-origin isolated,
 * in which case SharedArrayBuffer (wasm_threads / wasm_openmp / wasm_max)
 * is unavailable and those configs fall back to simulation.
 */
export default function IsolationWarning() {
  const isolated = typeof window !== 'undefined' && window.crossOriginIsolated === true;
  if (isolated) return null;
  const hasSAB = typeof SharedArrayBuffer !== 'undefined';
  if (!isolated) {
    // eslint-disable-next-line no-console
    console.warn('[benching_machine] crossOriginIsolated is false; SharedArrayBuffer present:', hasSAB);
  }
  return (
    <div role="alert" style={{ background: '#5c3a00', color: '#ffe0a3', padding: '8px 16px', fontSize: 13 }}>
      ⚠️ Cross-origin isolation is unavailable (COOP/COEP headers missing or unsupported browser).
      Threaded WASM configs (wasm_threads, wasm_openmp, wasm_max) cannot use SharedArrayBuffer and will
      fall back to simulation. Run via <code>npm run web</code> in a recent Chrome/Edge/Firefox.
    </div>
  );
}
