import { test, expect } from '@playwright/test';
import worker from '../src/worker.js';

test.skip(process.env.SITE_TEST_MODE === 'dev', 'Requires built Cloudflare assets');

test('public host redirects preserve the path and query and use HTTPS', async () => {
    // The local Wrangler proxy rewrites same-host HTTPS redirects to HTTP.
    for (const origin of ['http://calebsponheim.com', 'http://www.calebsponheim.com', 'https://www.calebsponheim.com']) {
        const response = await worker.fetch(new Request(`${origin}/about/?source=redirect`), {});
        expect(response.status).toBe(301);
        expect(response.headers.get('location')).toBe('https://calebsponheim.com/about/?source=redirect');
    }
});

test('production responses carry security headers, including the 404', async ({ request }) => {
    for (const route of ['/', '/projects/', '/this-route-does-not-exist/']) {
        const response = await request.get(route);
        expect(response.status()).toBe(route.includes('does-not-exist') ? 404 : 200);
        const headers = response.headers();
        expect(headers['x-content-type-options']).toBe('nosniff');
        expect(headers['x-frame-options']).toBe('DENY');
        expect(headers['content-security-policy']).toContain("script-src 'self' https://static.cloudflareinsights.com;");
        expect(headers['content-security-policy']).toContain('frame-src https://www.youtube-nocookie.com;');
        expect(headers['content-security-policy']).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    }
});

test('legacy links redirect to their current pages', async ({ request }) => {
    const response = await request.get('/about-industry', { maxRedirects: 0 });
    expect(response.status()).toBe(301);
    expect(new URL(response.headers().location, response.url()).pathname).toBe('/about/');
});

test('built project sorting works under the production security policy', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    await page.goto('/projects/');
    await expect(page.locator('script[type="module"]:not([src])')).toHaveCount(0);
    await page.getByLabel('Sort by').selectOption('oldest');
    await expect(page.locator('[data-project-list] .ds-content-title').first()).toHaveText(/Neuroscience Research/);
    await expect(page).toHaveURL(/\?sort=oldest/);
    expect(errors).toEqual([]);
});

test('fingerprinted assets are cached long-term and pages are not', async ({ page, request }) => {
    const response = await page.goto('/');
    expect(response?.headers()['cache-control']).not.toContain('immutable');
    const stylesheet = await page.locator('link[rel="stylesheet"][href^="/_astro/"]').first().getAttribute('href');
    const asset = await request.get(stylesheet!);
    expect(asset.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
});

test('missing files are never cached', async ({ request }) => {
    for (const route of ['/_astro/missing.css', '/this-route-does-not-exist/']) {
        const response = await request.get(route);
        expect(response.status(), route).toBe(404);
        expect(response.headers()['cache-control'], route).toBe('no-store');
    }
});

test('internal navigation links reach pages without a redirect', async ({ page, request }) => {
    await page.goto('/this-route-does-not-exist/');
    const hrefs = await page.locator('header nav a, main a[href^="/"]').evaluateAll(
        (links) => links.map((link) => link.getAttribute('href')!),
    );
    for (const href of new Set(hrefs)) {
        const response = await request.get(href, { maxRedirects: 0 });
        expect(response.status(), href).toBe(200);
    }
});
