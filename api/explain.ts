import { z } from 'zod';
import { buildRuleBasedExplanation } from '../src/domain/explainFallback';
import type { ExplainFacts } from '../src/domain/types';

declare const process: {
  env: Record<string, string | undefined>;
};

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

// Simple per-instance sliding window rate limiter
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 25;
const requestLog = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (requestLog.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (timestamps.length >= MAX_REQUESTS_PER_WINDOW) {
    requestLog.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  requestLog.set(ip, timestamps);
  return false;
}

interface ReqLike {
  method?: string;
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

  const forwarded = req.headers['x-forwarded-for'];
  const clientIp =
    typeof forwarded === 'string'
      ? (forwarded.split(',')[0]?.trim() ?? 'unknown')
      : Array.isArray(forwarded)
        ? (forwarded[0] ?? 'unknown')
        : 'unknown';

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

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    const prompt = [
      'You are a healthcare supply chain analyst. Explain the situation below using ONLY the exact numbers and facts provided.',
      'NEVER invent, round differently, or alter any number, facility name, or date.',
      'Return valid JSON with exact keys: cause (string), affectedFacilities (string[]), action (string), riskIfIgnored (string).',
      `Facts JSON: ${JSON.stringify(facts)}`,
    ].join('\n');

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
            maxOutputTokens: 350,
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
