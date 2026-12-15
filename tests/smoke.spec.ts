import { test, expect } from '@playwright/test';

test('the site responds and renders the layout title', async ({ page }) => {
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/Caleb Sponheim/);
});

test('important public routes respond successfully', async ({ page }) => {
  for (const route of [
    '/',
    '/about/',
    '/projects/',
    '/projects/prove/',
    '/blog/',
    '/blog/i-built-my-companys-institutional-ai-agent/',
    '/rss.xml',
    '/robots.txt',
  ]) {
    const response = await page.goto(route);
    expect(response?.status(), route).toBe(200);
  }
});

test('the home page exposes canonical and social metadata', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    'href',
    'https://calebsponheim.com/',
  );
  await expect(page.locator('meta[name="description"]')).toHaveAttribute(
    'content',
    /leads AI work at Nielsen Norman Group/i,
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    'https://calebsponheim.com/og/site.png',
  );
  await expect(page.locator('meta[property="og:image:width"]')).toHaveAttribute(
    'content',
    '1200',
  );
  await expect(page.locator('meta[property="og:image:height"]')).toHaveAttribute(
    'content',
    '630',
  );
  await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute(
    'content',
    /Caleb Sponheim/,
  );
});

test('the home page links a locally hosted resume and a direct mailto', async ({
  page,
}) => {
  await page.goto('/');

  await expect(page.locator('a[href^="mailto:"]')).toHaveAttribute(
    'href',
    'mailto:caleb.sponheim@gmail.com',
  );
  await expect(
    page.locator('a[href="/resume/caleb-sponheim-resume.pdf"]'),
  ).toHaveCount(1);

  // The PDF is served from this site, not Google Docs — no login wall.
  const response = await page.request.get('/resume/caleb-sponheim-resume.pdf');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('pdf');
});

test('the home page keeps posts and projects off the homepage', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('main a[href^="/blog"]')).toHaveCount(0);
  await expect(page.locator('main a[href^="/projects/"]')).toHaveCount(0);
});

test('unknown routes use the custom not-found page', async ({ page }) => {
  const response = await page.goto('/this-route-does-not-exist/');

  expect(response?.status()).toBe(404);
  await expect(
    page.getByRole('heading', { name: "That page doesn't exist." }),
  ).toBeVisible();
});

test('the projects sort control reorders by date and is linkable', async ({ page }) => {
  await page.goto('/projects/');

  const titles = page.locator('[data-project-list] .project-title');
  const control = page.getByLabel('Sort by');

  // Server-rendered default is the hand-curated `order` sequence.
  await expect(control).toHaveValue('relevance');
  await expect(titles.first()).toHaveText(/PROVE/);

  // Oldest-first must put the earliest `startYear` at the top.
  await control.selectOption('oldest');
  await expect(titles.first()).toHaveText(/Neuroscience Research/);
  await expect(page).toHaveURL(/\?sort=oldest/);

  // Newest-first ranks ongoing work above anything already finished.
  await control.selectOption('newest');
  await expect(titles.first()).toHaveText(/Lemon/);
  await expect(titles.nth(4)).toHaveText(/Neuroscience Research/);

  // Returning to relevance clears the param rather than leaving ?sort=relevance.
  await control.selectOption('relevance');
  await expect(page).toHaveURL(/\/projects\/$/);
});

test('a chosen sort survives a fresh page load', async ({ page }) => {
  await page.goto('/projects/?sort=oldest');

  await expect(page.getByLabel('Sort by')).toHaveValue('oldest');
  await expect(
    page.locator('[data-project-list] .project-title').first(),
  ).toHaveText(/Neuroscience Research/);
});

test('the skip link targets the main landmark', async ({ page }) => {
  await page.goto('/');

  const skipLink = page.getByRole('link', { name: 'Skip to content' });
  await expect(skipLink).toHaveAttribute('href', '#main');

  await expect(page.locator('main#main')).toHaveCount(1);

  // Focus explicitly rather than pressing Tab: WebKit doesn't move focus to
  // links on Tab unless Safari's "highlight each item" preference is on, so
  // a Tab-based assertion would fail on that project for no good reason.
  await skipLink.focus();
  await expect(skipLink).toBeFocused();

  // Off-screen by default, pulled into view once focused.
  const box = await skipLink.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.y).toBeGreaterThanOrEqual(0);
});

test('editorial pages reflow at 320px in both system themes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 750 });
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    for (const route of [
      '/',
      '/projects/',
      '/projects/interactive-art/',
      '/blog/lemon-lessons-pt-2-why-we-didnt-just-download-an-agent/',
    ]) {
      await page.goto(route);
      await expect(page.locator('main h1')).toBeVisible();
      const dimensions = await page.evaluate(() => ({
        content: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
      }));
      expect(dimensions.content, route).toBeLessThanOrEqual(dimensions.viewport);
      await expect(page.locator('html')).toHaveCSS('color-scheme', colorScheme);
    }
  }
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('projects stay in curated order and their links still work', async ({ page }) => {
    await page.goto('/projects/');
    await expect(page.getByLabel('Sort by')).toBeHidden();
    await expect(page.locator('[data-project-list] .project-title').first()).toHaveText(/PROVE/);
    await page.getByRole('link', { name: /^PROVE/ }).click();
    await expect(page).toHaveURL(/\/projects\/prove\/$/);
    await expect(page.getByRole('link', { name: 'Projects', exact: true })).toHaveAttribute('aria-current', 'location');
  });
});

test('dark mode follows the system until changed and persists across pages', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const toggle = page.getByRole('switch', { name: 'Dark mode' });
  const root = page.locator('html');
  const thumb = toggle.locator('.theme-thumb');
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect(root).toHaveCSS('color-scheme', 'light');
  await expect(thumb).toHaveCSS('grid-column-start', '1');

  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(root).toHaveCSS('color-scheme', 'dark');
  await expect(thumb).toHaveCSS('grid-column-start', '2');
  await toggle.press('Space');
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect(root).toHaveAttribute('data-theme', 'light');

  await page.goto('/projects/');
  await expect(root).toHaveCSS('color-scheme', 'light');
  await toggle.click();
  await page.reload();
  await expect(root).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
});
