import React from 'react';
import './ExecutionModeBadge.css';
import { MODE_META } from '../utils/executionMode';

/**
 * Small pill showing how a result was produced: ✓ Real / ~ Simulated / ⚠ Partial /
 * ? Unverified. The native tooltip explains why a fallback happened.
 *
 * Props:
 *   mode      'real' | 'simulated' | 'partial' | 'unknown' (anything else → unknown)
 *   reason    fallbackReason text (tooltip)
 *   compact   smaller pill
 *   iconOnly  show just the icon (dense charts); the tooltip still has the full text
 *   predicted true when `mode` is a pre-run prediction from the artifact probe
 */
function ExecutionModeBadge({ mode, reason, compact = false, iconOnly = false, predicted = false }) {
  const key = MODE_META[mode] ? mode : 'unknown';
  const meta = MODE_META[key];
  const label = predicted
    ? (key === 'real' ? 'Ready' : key === 'simulated' ? 'Will simulate' : meta.label)
    : meta.label;
  const fallbackBlurb = predicted && key === 'real'
    ? 'Required artifacts are present and browser requirements are met; the run itself decides the final mode.'
    : meta.blurb;
  const tip = [
    predicted ? `Expected: ${meta.label}` : meta.label,
    reason || fallbackBlurb,
  ].join(' — ');

  return (
    <span
      className={`exec-badge exec-${key}${compact ? ' compact' : ''}${iconOnly ? ' icon-only' : ''}`}
      title={tip}
      aria-label={tip}
      data-execution-mode={key}
    >
      <span className="exec-badge-icon" aria-hidden="true">{meta.icon}</span>
      {!iconOnly && label}
    </span>
  );
}

export default ExecutionModeBadge;
