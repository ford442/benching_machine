import { useEffect, useState } from 'react';
import { runProbe } from '../utils/artifactProbe';

/**
 * Probes registry artifacts + browser capabilities once at startup.
 * @returns {null | { artifacts, capabilities, probedAt }}  null while probing
 */
export function useArtifactProbe(configs) {
  const [probe, setProbe] = useState(null);

  useEffect(() => {
    let cancelled = false;
    runProbe(configs).then((result) => { if (!cancelled) setProbe(result); });
    return () => { cancelled = true; };
  }, [configs]);

  return probe;
}
