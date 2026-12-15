import React from 'react';
import './ExecutionModeBadge.css';
import { suiteExecutionStats, isMostlySimulated, getExecutionMode, getFallbackReason } from '../utils/executionMode';

/**
 * Warns when most of the suite is simulated (the numbers are then not
 * measurements), and flags data that carries no execution-mode metadata.
 */
function SimulationBanner({ configs }) {
  const stats = suiteExecutionStats(configs);
  if (stats.total === 0) return null;

  if (isMostlySimulated(stats)) {
    const simulated = configs.filter((c) => c.tests && c.tests.length && getExecutionMode(c) === 'simulated');
    // Group by reason so the banner explains the cause, not just the count.
    const byReason = new Map();
    simulated.forEach((c) => {
      const r = getFallbackReason(c) || 'No reason recorded';
      byReason.set(r, [...(byReason.get(r) || []), c.name]);
    });
    return (
      <div className="sim-banner" role="alert">
        <span className="sim-banner-icon" aria-hidden="true">⚠</span>
        <div>
          <strong>
            {stats.simulated} of {stats.known} configs are simulated
            ({Math.round(stats.simulatedRatio * 100)}%).
          </strong>{' '}
          These results come from multipliers or fixed constants, not from running real code.
          {stats.partial > 0 && ` ${stats.partial} more ${stats.partial === 1 ? 'is' : 'are'} partially simulated.`}
          <ul>
            {[...byReason.entries()].map(([reason, names]) => (
              <li key={reason}>{names.slice(0, 4).join(', ')}{names.length > 4 ? ` +${names.length - 4} more` : ''}: {reason}</li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  if (stats.unknown > 0 && stats.unknown >= stats.known) {
    return (
      <div className="sim-banner info" role="status">
        <span className="sim-banner-icon" aria-hidden="true">?</span>
        <div>
          This data has no execution-mode metadata (saved before real/simulated tracking), so it
          cannot be confirmed as measured. Re-run the suite to record it.
        </div>
      </div>
    );
  }

  return null;
}

export default SimulationBanner;
