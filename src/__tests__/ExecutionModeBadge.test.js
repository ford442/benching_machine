import React from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import ExecutionModeBadge from '../components/ExecutionModeBadge';
import SimulationBanner from '../components/SimulationBanner';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function render(el) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => root.render(el));
  return { host, unmount: () => act(() => root.unmount()) };
}

const cfg = (name, mode, reason) => ({ id: name, name, executionMode: mode, fallbackReason: reason, tests: [{ name: 't', opsPerSec: 1 }] });

describe('ExecutionModeBadge', () => {
  test.each([['real', '✓Real'], ['simulated', '~Simulated'], ['partial', '⚠Partial'], ['unknown', '?Unverified']])(
    '%s renders %s',
    (mode, text) => {
      const { host, unmount } = render(<ExecutionModeBadge mode={mode} />);
      expect(host.textContent.trim()).toBe(text);
      unmount();
    }
  );
  test('missing/invalid mode renders as unverified, and the tooltip carries the reason', () => {
    const { host, unmount } = render(<ExecutionModeBadge mode={undefined} reason="why" />);
    const el = host.querySelector('.exec-badge');
    expect(el.dataset.executionMode).toBe('unknown');
    expect(el.title).toContain('why');
    unmount();
  });
});

describe('SimulationBanner', () => {
  test('shown with reasons when >50% simulated', () => {
    const { host, unmount } = render(
      <SimulationBanner configs={[cfg('a', 'simulated', 'no artifact'), cfg('b', 'simulated', 'no artifact'), cfg('c', 'real')]} />
    );
    expect(host.querySelector('.sim-banner')).not.toBeNull();
    expect(host.textContent).toContain('2 of 3');
    expect(host.textContent).toContain('no artifact');
    unmount();
  });
  test('hidden at 50% or below', () => {
    const { host, unmount } = render(<SimulationBanner configs={[cfg('a', 'simulated', 'x'), cfg('b', 'real')]} />);
    expect(host.querySelector('.sim-banner')).toBeNull();
    unmount();
  });
  test('legacy data without metadata gets an info note, not a simulated warning', () => {
    const { host, unmount } = render(<SimulationBanner configs={[cfg('a', undefined)]} />);
    expect(host.querySelector('.sim-banner.info')).not.toBeNull();
    unmount();
  });
});
