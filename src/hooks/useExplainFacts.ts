import { useEffect, useMemo, useState } from 'react';
import type { ExplainFacts, ExplainResponse } from '../domain/types';
import {
  buildFactsCacheKey,
  fetchSupplyExplanation,
  getCachedExplanation,
} from '../services/explainClient';

export function useExplainFacts(facts: ExplainFacts | null): {
  explanation: ExplainResponse | null;
  loading: boolean;
} {
  const factsKey = useMemo(() => (facts ? buildFactsCacheKey(facts) : null), [facts]);

  const [state, setState] = useState<{
    key: string | null;
    data: ExplainResponse | null;
    loading: boolean;
  }>({ key: null, data: null, loading: false });

  useEffect(() => {
    if (!facts || !factsKey) {
      setState({ key: null, data: null, loading: false });
      return;
    }

    const cached = getCachedExplanation(facts);
    if (cached) {
      setState({ key: factsKey, data: cached, loading: false });
      return;
    }

    let cancelled = false;
    // Clear previous item's explanation immediately while loading the new one
    setState({ key: factsKey, data: null, loading: true });

    void fetchSupplyExplanation(facts).then((res) => {
      if (!cancelled) {
        setState({ key: factsKey, data: res, loading: false });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [facts, factsKey]);

  if (!factsKey || state.key !== factsKey) {
    return { explanation: null, loading: Boolean(factsKey) };
  }

  return { explanation: state.data, loading: state.loading };
}
