import { z } from 'zod';
import { buildRuleBasedExplanation } from '../domain/explainFallback';
import type { ExplainFacts, ExplainResponse } from '../domain/types';

const explainResponseSchema = z.object({
  cause: z.string().min(1),
  affectedFacilities: z.array(z.string()).min(1),
  action: z.string().min(1),
  riskIfIgnored: z.string().min(1),
});

export async function fetchSupplyExplanation(facts: ExplainFacts): Promise<ExplainResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch('/api/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(facts),
      signal: controller.signal,
    });

    if (!res.ok) {
      return buildRuleBasedExplanation(facts);
    }

    const json: unknown = await res.json();
    const parsed = explainResponseSchema.safeParse(json);
    if (!parsed.success) {
      return buildRuleBasedExplanation(facts);
    }

    const sourceHeader = res.headers.get('X-Explanation-Source');
    return {
      ...parsed.data,
      source: sourceHeader === 'gemini' ? 'gemini' : 'rule-based',
    };
  } catch {
    return buildRuleBasedExplanation(facts);
  } finally {
    clearTimeout(timer);
  }
}
