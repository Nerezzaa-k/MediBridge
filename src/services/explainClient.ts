import { z } from 'zod';
import { buildRuleBasedExplanation } from '../domain/explainFallback';
import type { ExplainFacts, ExplainResponse } from '../domain/types';

const EXPLAIN_FETCH_TIMEOUT_MS = 5000;
const MAX_CACHE_ENTRIES = 100;

const explainResponseSchema = z.object({
  cause: z.string().min(1),
  affectedFacilities: z.array(z.string()).min(1),
  action: z.string().min(1),
  riskIfIgnored: z.string().min(1),
});

const explanationCache = new Map<string, ExplainResponse>();

export function buildFactsCacheKey(facts: ExplainFacts): string {
  return JSON.stringify(facts);
}

export function getCachedExplanation(facts: ExplainFacts): ExplainResponse | undefined {
  return explanationCache.get(buildFactsCacheKey(facts));
}

export function clearExplanationCache(): void {
  explanationCache.clear();
}

function setCachedExplanation(key: string, value: ExplainResponse): void {
  if (explanationCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = explanationCache.keys().next().value;
    if (oldestKey !== undefined) {
      explanationCache.delete(oldestKey);
    }
  }
  explanationCache.set(key, value);
}

export async function fetchSupplyExplanation(facts: ExplainFacts): Promise<ExplainResponse> {
  const cacheKey = buildFactsCacheKey(facts);
  const cached = explanationCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EXPLAIN_FETCH_TIMEOUT_MS);

  try {
    const res = await fetch('/api/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: cacheKey,
      signal: controller.signal,
    });

    if (!res.ok) {
      const fallback = buildRuleBasedExplanation(facts);
      setCachedExplanation(cacheKey, fallback);
      return fallback;
    }

    const json: unknown = await res.json();
    const parsed = explainResponseSchema.safeParse(json);
    if (!parsed.success) {
      const fallback = buildRuleBasedExplanation(facts);
      setCachedExplanation(cacheKey, fallback);
      return fallback;
    }

    const sourceHeader = res.headers.get('X-Explanation-Source');
    const result: ExplainResponse = {
      ...parsed.data,
      source: sourceHeader === 'gemini' ? 'gemini' : 'rule-based',
    };
    setCachedExplanation(cacheKey, result);
    return result;
  } catch {
    const fallback = buildRuleBasedExplanation(facts);
    setCachedExplanation(cacheKey, fallback);
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}
