import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  clearRateLogForTest,
  getRateLogSizeForTest,
  isRateLimited,
  pruneStaleRateEntries,
} from '../../api/explain';
import { createServerApp } from '../app';

describe('Express Cloud Run Server', () => {
  let tmpDistDir: string;
  let baseUrl: string;
  let closeServer: () => Promise<void>;

  beforeAll(async () => {
    clearRateLogForTest();
    tmpDistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medibridge-dist-'));
    fs.writeFileSync(
      path.join(tmpDistDir, 'index.html'),
      '<!doctype html><html><body><div id="root">MediBridge SPA</div></body></html>',
      'utf8',
    );
    const assetsDir = path.join(tmpDistDir, 'assets');
    fs.mkdirSync(assetsDir);
    fs.writeFileSync(path.join(assetsDir, 'app.12345.js'), 'console.log("ok");', 'utf8');

    const app = createServerApp(tmpDistDir);
    await new Promise<void>((resolve) => {
      const server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        closeServer = () =>
          new Promise<void>((res, rej) => server.close((err) => (err ? rej(err) : res())));
        resolve();
      });
    });
  });

  afterEach(() => {
    delete process.env.GEMINI_API_KEY;
    vi.restoreAllMocks();
    clearRateLogForTest();
  });

  afterAll(async () => {
    if (closeServer) await closeServer();
    if (tmpDistDir && fs.existsSync(tmpDistDir)) {
      fs.rmSync(tmpDistDir, { recursive: true, force: true });
    }
  });

  it('serves SPA fallback with no-cache and /assets with 1-year immutable cache', async () => {
    const spaRes = await fetch(`${baseUrl}/some-client-route`);
    expect(spaRes.status).toBe(200);
    expect(spaRes.headers.get('cache-control')).toBe('no-cache');
    const html = await spaRes.text();
    expect(html).toContain('MediBridge SPA');

    expect(spaRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(spaRes.headers.get('x-frame-options')).toBe('DENY');
    expect(spaRes.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(spaRes.headers.get('permissions-policy')).toBe(
      'camera=(), microphone=(), geolocation=()',
    );

    const csp = spaRes.headers.get('content-security-policy') ?? '';
    expect(csp).toContain('https://fonts.googleapis.com');
    expect(csp).toContain('https://fonts.gstatic.com');
    expect(csp).not.toContain('unsafe-inline');

    const assetRes = await fetch(`${baseUrl}/assets/app.12345.js`);
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get('cache-control')).toContain('max-age=31536000');
    expect(assetRes.headers.get('cache-control')).toContain('immutable');
  });

  it('handles POST /api/explain with rule-based fallback and prunes stale rate entries', async () => {
    const res = await fetch(`${baseUrl}/api/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        facilityName: 'Cedar Grove Clinic (Facility A)',
        medicineName: 'Insulin Glargine (Medicine X)',
        currentStock: 5,
        projectedDailyDemand: 1.25,
        daysOfCover: 4,
        stockoutDate: '2026-12-14',
        expiringUnitsAtNetwork: 18,
      }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('x-explanation-source')).toBe('rule-based');
    expect(getRateLogSizeForTest()).toBeGreaterThan(0);

    // Pruning with a timestamp 2 minutes in the future clears stale IP entries
    pruneStaleRateEntries(Date.now() + 120_000);
    expect(getRateLogSizeForTest()).toBe(0);
  });

  it('rejects invalid /api/explain payload with 400 and GET with 405', async () => {
    const badPost = await fetch(`${baseUrl}/api/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ facilityName: '' }),
    });
    expect(badPost.status).toBe(400);

    const badMethod = await fetch(`${baseUrl}/api/explain`, { method: 'GET' });
    expect(badMethod.status).toBe(405);
  });

  it('calls Gemini with x-goog-api-key header and returns X-Explanation-Source: gemini on valid response', async () => {
    process.env.GEMINI_API_KEY = 'test-secret-key';
    const realFetch = globalThis.fetch;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('generativelanguage.googleapis.com')) {
        expect(url).not.toContain('key=');
        const headers = new Headers(init?.headers);
        expect(headers.get('x-goog-api-key')).toBe('test-secret-key');
        return Promise.resolve(
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: JSON.stringify({
                          cause: '5 units left at Cedar Grove Clinic.',
                          affectedFacilities: ['Cedar Grove Clinic'],
                          action: 'Move 13 units from Harborview Health Hub.',
                          riskIfIgnored: 'Stockout on 2026-12-14.',
                        }),
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return realFetch(input, init);
    });

    const res = await fetch(`${baseUrl}/api/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        facilityName: 'Cedar Grove Clinic (Facility A)',
        medicineName: 'Insulin Glargine (Medicine X)',
        currentStock: 5,
        projectedDailyDemand: 1.25,
        daysOfCover: 4,
        stockoutDate: '2026-12-14',
        expiringUnitsAtNetwork: 18,
      }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('x-explanation-source')).toBe('gemini');
    const json = (await res.json()) as { cause: string };
    expect(json.cause).toContain('5 units left');
    expect(fetchSpy).toHaveBeenCalled();
  });

  it('falls back to deterministic rule-based explanation on malformed Gemini JSON', async () => {
    process.env.GEMINI_API_KEY = 'test-secret-key';
    const realFetch = globalThis.fetch;
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (url.includes('generativelanguage.googleapis.com')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: '{not-valid-json' }] } }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        );
      }
      return realFetch(input, init);
    });

    const res = await fetch(`${baseUrl}/api/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        facilityName: 'Cedar Grove Clinic (Facility A)',
        medicineName: 'Insulin Glargine (Medicine X)',
        currentStock: 5,
        projectedDailyDemand: 1.25,
        daysOfCover: 4,
        stockoutDate: '2026-12-14',
        expiringUnitsAtNetwork: 18,
      }),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('x-explanation-source')).toBe('rule-based');
    const json = (await res.json()) as { source: string; cause: string };
    expect(json.source).toBe('rule-based');
    expect(json.cause).toContain('5 units');
  });

  it('returns HTTP 429 when rate limit is exceeded', async () => {
    const payload = JSON.stringify({
      facilityName: 'Cedar Grove Clinic (Facility A)',
      medicineName: 'Insulin Glargine (Medicine X)',
      currentStock: 5,
      projectedDailyDemand: 1.25,
      daysOfCover: 4,
      stockoutDate: '2026-12-14',
      expiringUnitsAtNetwork: 18,
    });

    for (let i = 0; i < 25; i++) {
      const okRes = await fetch(`${baseUrl}/api/explain`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      expect(okRes.status).toBe(200);
    }

    const limitedRes = await fetch(`${baseUrl}/api/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    });
    expect(limitedRes.status).toBe(429);
  });

  it('prunes stale IPs first and evicts oldest active IP deterministically when at maxEntries', () => {
    const t0 = 1_000_000;
    expect(isRateLimited('10.0.0.1', t0, 2)).toBe(false);
    expect(isRateLimited('10.0.0.2', t0 + 50_000, 2)).toBe(false);
    expect(getRateLogSizeForTest()).toBe(2);

    // At t0 + 70_000, 10.0.0.1 is stale (>60s) and pruned before inserting 10.0.0.3
    expect(isRateLimited('10.0.0.3', t0 + 70_000, 2)).toBe(false);
    expect(getRateLogSizeForTest()).toBe(2);

    // Both 10.0.0.2 and 10.0.0.3 are active; inserting 10.0.0.4 evicts oldest (10.0.0.2)
    expect(isRateLimited('10.0.0.4', t0 + 75_000, 2)).toBe(false);
    expect(getRateLogSizeForTest()).toBe(2);
  });
});
