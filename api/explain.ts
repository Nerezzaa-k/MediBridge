import { z } from 'zod';
import { buildRuleBasedExplanation } from '../src/domain/explainFallback';
import type { ExplainFacts } from '../src/domain/types';

declare const process: {
  env: Record<string, string | undefined>;
};

const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 25;
const DEFAULT_MAX_RATE_LOG_ENTRIES = 500;
const GEMINI_TIMEOUT_MS = 4500;
const GEMINI_TEMPERATURE = 0.1;
const GEMINI_MAX_OUTPUT_TOKENS = 350;
const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

const factsSchema = z.object({
  facilityName: z.string().min(1).max(120),
  medicineName: z.string().min(1).max(160),
  currentStock: z.number().finite().min(0).max(1_000_000),
  projectedDailyDemand: z.number().finite().min(0).max(100_000),
  daysOfCover: z.number().finite().min(0).max(10_000),
  stockoutDate: z.string().max(20).nullable(),
  expiringUnitsAtNetwork: z.number().finite().min(0).max(1_000_000),
  suggestedTransfer: z
    .object({
      fromFacilityName: z.string().min(1).max(120),
      toFacilityName: z.string().min(1).max(120),
      quantity: z.number().finite().min(1).max(1_000_000),
      transitDays: z.number().finite().min(0).max(365),
      recipientAfterDaysOfCover: z.number().finite().min(0).max(10_000),
    })
    .optional(),
});

const geminiOutputSchema = z.object({
  cause: z.string().min(1).max(600),
  affectedFacilities: z.array(z.string().min(1).max(120)).min(1).max(10),
  action: z.string().min(1).max(600),
  riskIfIgnored: z.string().min(1).max(600),
});

const requestLog = new Map<string, number[]>();

export function pruneStaleRateEntries(now: number): void {
  for (const [ip, timestamps] of requestLog.entries()) {
    const active = timestamps.filter((ts) => now - ts < RATE_WINDOW_MS);
    if (active.length === 0) {
      requestLog.delete(ip);
    } else {
      requestLog.set(ip, active);
    }
  }
}

export function getConfiguredMaxRateEntries(): number {
  const raw = Number(process.env.RATE_LIMIT_MAX_ENTRIES);
  return Number.isInteger(raw) && raw > 0 ? raw : DEFAULT_MAX_RATE_LOG_ENTRIES;
}

/**
 * Checks and records a rate-limit hit for `ip`.
 * Eviction policy when at `maxEntries`:
 * 1. Prune all expired entries across the map.
 * 2. If still at/above `maxEntries` for a new IP, evict the oldest-inserted IP (FIFO).
 */
export function isRateLimited(
  ip: string,
  now = Date.now(),
  maxEntries = getConfiguredMaxRateEntries(),
): boolean {
  const existing = requestLog.get(ip);
  const active = existing ? existing.filter((ts) => now - ts < RATE_WINDOW_MS) : [];

  if (active.length >= MAX_REQUESTS_PER_WINDOW) {
    requestLog.set(ip, active);
    return true;
  }

  if (!existing && requestLog.size >= maxEntries) {
    pruneStaleRateEntries(now);
    if (requestLog.size >= maxEntries) {
      const oldestIp = requestLog.keys().next().value;
      if (oldestIp !== undefined) {
        requestLog.delete(oldestIp);
      }
    }
  }

  active.push(now);
  requestLog.set(ip, active);
  return false;
}

export function getRateLogSizeForTest(): number {
  return requestLog.size;
}

export function clearRateLogForTest(): void {
  requestLog.clear();
}

interface ReqLike {
  method?: string;
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ResLike {
  status: (code: number) => ResLike;
  setHeader: (name: string, value: string) => void;
  json: (data: unknown) => void;
}

export default async function handler(req: ReqLike, res: ResLike): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const clientIp = req.ip && req.ip.length > 0 ? req.ip : 'unknown';

  if (isRateLimited(clientIp)) {
    res.status(429).json({ error: 'Rate limit exceeded. Try again shortly.' });
    return;
  }

  const parsedFacts = factsSchema.safeParse(req.body);
  if (!parsedFacts.success) {
    res.status(400).json({ error: 'Invalid input facts' });
    return;
  }

  const facts: ExplainFacts = parsedFacts.data;
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    const fallback = buildRuleBasedExplanation(facts);
    res.setHeader('X-Explanation-Source', 'rule-based');
    res.status(200).json(fallback);
    return;
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const prompt = [
      'You are a healthcare supply chain analyst. Explain the situation below using ONLY the exact numbers and facts provided.',
      'NEVER invent, round differently, or alter any number, facility name, or date.',
      'Return valid JSON with exact keys: cause (string), affectedFacilities (string[]), action (string), riskIfIgnored (string).',
      `Facts JSON: ${JSON.stringify(facts)}`,
    ].join('\n');

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: GEMINI_TEMPERATURE,
            maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
          },
        }),
      },
    );

    if (!geminiRes.ok) {
      throw new Error(`Gemini HTTP ${geminiRes.status}`);
    }

    const payload = (await geminiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Empty Gemini response');
    }

    const parsedJson: unknown = JSON.parse(rawText);
    const validated = geminiOutputSchema.safeParse(parsedJson);
    if (!validated.success) {
      throw new Error('Schema validation failed');
    }

    res.setHeader('X-Explanation-Source', 'gemini');
    res.status(200).json(validated.data);
  } catch {
    const fallback = buildRuleBasedExplanation(facts);
    res.setHeader('X-Explanation-Source', 'rule-based');
    res.status(200).json(fallback);
  } finally {
    clearTimeout(timeout);
  }
}
