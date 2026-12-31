import { expect, test } from '@playwright/test';

test.describe('WazzimaGiygg Core smoke tests', () => {
  test('GET /api/health responds ok with security headers', async ({ request }) => {
    const res = await request.get('/api/health');
    expect(res.ok()).toBeTruthy();

    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(typeof body.uptimeSec).toBe('number');

    const headers = res.headers();
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
    expect(headers['content-security-policy']).toContain("frame-ancestors *");
    expect(headers['x-powered-by']).toBeUndefined();
  });

  test('sensitive server files are blocked from public HTTP access', async ({ request }) => {
    for (const target of ['/.env', '/package.json', '/server.ts', '/firestore.rules', '/lighthouserc.json']) {
      const res = await request.get(target);
      expect(res.status()).toBe(404);
    }
  });

  test('root shell renders without fatal runtime errors', async ({ page }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page).toHaveTitle(/WazzimaGiygg/i);
    await expect(page.locator('#root')).not.toBeEmpty();
    expect(pageErrors).toEqual([]);
  });
});
