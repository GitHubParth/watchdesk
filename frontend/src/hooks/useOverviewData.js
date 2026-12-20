import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchOverview } from '../api/telemetryApi.js';

/**
 * Loads filtered overview telemetry with AbortController race protection
 * and caches the unfiltered fleet snapshot for the sidebar and audit view.
 */
export function useOverviewData({ service, from, to, q }) {
  const [data, setData] = useState(null);
  const [fullMeta, setFullMeta] = useState(null);
  const [error, setError] = useState(null);
  const fullMetaRef = useRef(null);

  const load = useCallback(
    async (signal) => {
      setError(null);
      try {
        const payload = await fetchOverview({ service, from, to, q }, { signal });
        setData(payload);

        const isUnfiltered =
          service === 'all' &&
          !q &&
          from === payload.meta.fullDateRange.min &&
          to === payload.meta.fullDateRange.max;
        if (!fullMetaRef.current || isUnfiltered) {
          fullMetaRef.current = payload;
          setFullMeta(payload);
        }
      } catch (err) {
        if (err.name === 'AbortError') return;
        setError(err.message);
      }
    },
    [service, from, to, q]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const retry = useCallback(() => {
    load();
  }, [load]);

  return { data, fullMeta, error, retry };
}
