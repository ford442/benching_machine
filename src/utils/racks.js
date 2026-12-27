// The racks the UI shows. A config marked `hidden` in the registry has no real
// build, so the UI leaves it out rather than chart made-up numbers next to
// measurements. The CLI still accepts its id and reports why it is simulated.

import { configurations } from '../generated/benchmarkRegistry';

export const racks = configurations.filter((c) => !c.hidden);

const hiddenIds = new Set(configurations.filter((c) => c.hidden).map((c) => c.id));

/** Saved or bundled benchmark data without the hidden racks. */
export function withoutHidden(data) {
  if (!data || !Array.isArray(data.configurations)) return data;
  return { ...data, configurations: data.configurations.filter((c) => !hiddenIds.has(c.id)) };
}
