import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServerApp } from '../app';

describe('Express Cloud Run Server', () => {
  let tmpDistDir: string;
  let baseUrl: string;
  let closeServer: () => Promise<void>;

  beforeAll(async () => {
    tmpDistDir = fs.mkdtempSync(path.join(os.tmpdir(), 'medibridge-dist-'));
    fs.writeFileSync(
      path.join(tmpDistDir, 'index.html'),
      '<!doctype html><html><body><div id="root">MediBridge SPA</div></body></html>',
      'utf8',
    );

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

  afterAll(async () => {
    if (closeServer) await closeServer();
    if (tmpDistDir && fs.existsSync(tmpDistDir)) {
      fs.rmSync(tmpDistDir, { recursive: true, force: true });
    }
  });

  it('serves SPA fallback and security headers including Google Fonts CSP', async () => {
    const res = await fetch(`${baseUrl}/some-client-route`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('MediBridge SPA');

    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(res.headers.get('permissions-policy')).toBe('camera=(), microphone=(), geolocation=()');

    const csp = res.headers.get('content-security-policy') ?? '';
    expect(csp).toContain('https://fonts.googleapis.com');
    expect(csp).toContain('https://fonts.gstatic.com');
  });

  it('handles POST /api/explain with rule-based fallback when GEMINI_API_KEY is unset', async () => {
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
    const json = (await res.json()) as {
      cause: string;
      affectedFacilities: string[];
      action: string;
      riskIfIgnored: string;
    };
    expect(json.cause).toContain('5 units');
    expect(json.affectedFacilities.length).toBeGreaterThan(0);
    expect(json.riskIfIgnored).toContain('2026-12-14');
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
});
