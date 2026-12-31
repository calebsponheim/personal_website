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
    '/speaking/',
    '/projects/prove/',
    '/projects/design-system/',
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
    /leads AI initiatives at Nielsen Norman Group/i,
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

test('posts and projects share their own generated 1200×630 cards', async ({ page, request }) => {
  for (const [route, card] of [
    ['/blog/lemon-lessons-pt-2-why-we-didnt-just-download-an-agent/', '/og/lemon-lessons-pt-2-why-we-didnt-just-download-an-agent.png'],
    ['/projects/lemon/', '/og/projects/lemon.png'],
  ]) {
    await page.goto(route);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', `https://calebsponheim.com${card}`);
    const image = await request.get(card);
    expect(image.status(), card).toBe(200);
    expect(image.headers()['content-type']).toBe('image/png');
    // PNG width and height sit at fixed offsets in the IHDR chunk.
    const bytes = await image.body();
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], card).toEqual([1200, 630]);
  }
});

test('the home page links a locally hosted resume and recent work', async ({
  page,
}) => {
  await page.goto('/');

  await expect(page.getByRole('link', { name: 'Recent work' })).toHaveAttribute('href', '/projects/');
  await expect(page.getByRole('link', { name: 'Email Caleb' })).toHaveCount(0);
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
  // One link to the index is fine; individual projects belong on /projects/.
  await expect(page.locator('main a[href^="/projects/"]:not([href="/projects/"])')).toHaveCount(0);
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

  const titles = page.locator('[data-project-list] .ds-content-title');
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
  await expect(titles.nth(5)).toHaveText(/Neuroscience Research/);

  // Returning to relevance clears the param rather than leaving ?sort=relevance.
  await control.selectOption('relevance');
  await expect(page).toHaveURL(/\/projects\/$/);
});

test('the design system contact sheet goes live and its controls drive the visuals', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/projects/design-system/');

  const sheet = page.locator('[data-contact-sheet]');
  await sheet.scrollIntoViewIfNeeded();
  // The still is inert until the live components take over.
  await expect(sheet.locator('[inert]')).toHaveCount(0);

  const drawing = () => sheet.locator('section', { hasText: 'RatioGrid' }).last().locator('svg').last().innerHTML();
  await expect.poll(drawing).not.toBe('');
  const before = await drawing();
  await sheet.getByRole('slider', { name: 'Level', exact: true }).press('Home');
  await expect.poll(drawing).not.toBe(before);
  expect(errors).toEqual([]);
});

test('a switch in the contact sheet glides instead of jumping', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/projects/design-system/');
  const sheet = page.locator('[data-contact-sheet]');
  await sheet.scrollIntoViewIfNeeded();
  await expect(sheet.locator('[inert]')).toHaveCount(0);
  const control = sheet.getByRole('switch', { name: 'Live', exact: true });
  await control.scrollIntoViewIfNeeded();
  const places = await control.evaluate(async (track) => {
    const thumb = track.firstElementChild!;
    const seen = new Set([thumb.getBoundingClientRect().x]);
    (track as HTMLElement).click();
    for (const end = performance.now() + 500; performance.now() < end;) {
      await new Promise(requestAnimationFrame);
      seen.add(thumb.getBoundingClientRect().x);
    }
    return seen.size;
  });
  // Both ends and at least one place between.
  expect(places).toBeGreaterThan(2);
});

test('a chosen sort survives a fresh page load', async ({ page }) => {
  await page.goto('/projects/?sort=oldest');

  await expect(page.getByLabel('Sort by')).toHaveValue('oldest');
  await expect(
    page.locator('[data-project-list] .ds-content-title').first(),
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
      '/about/',
      '/speaking/',
      '/blog/',
      '/tags/',
      '/tags/ai/',
      '/projects/',
      '/projects/interactive-art/',
      '/blog/lemon-lessons-pt-2-why-we-didnt-just-download-an-agent/',
    ]) {
      await page.goto(route);
      await expect(page.locator('main h1')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const dimensions = await page.evaluate(() => ({
        content: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
        linkRows: new Set(Array.from(document.querySelectorAll('.ds-header nav a'),
          element => element.getBoundingClientRect().top)).size,
        logo: document.querySelector('.brand')!.getBoundingClientRect().top,
        theme: document.querySelector('.theme-picker')!.getBoundingClientRect().top,
      }));
      expect(dimensions.linkRows, route).toBe(1);
      expect(dimensions.theme, route).toBe(dimensions.logo);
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
    await expect(page.locator('[data-project-list] .ds-content-title').first()).toHaveText(/PROVE/);
    await page.getByRole('link', { name: /^PROVE/ }).click();
    await expect(page).toHaveURL(/\/projects\/prove\/$/);
    await expect(page.getByRole('link', { name: 'Work', exact: true })).toHaveAttribute('aria-current', 'location');
  });
});

test('two theme choices follow the device until overridden and can resume following it', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await expect(page.getByRole('radio')).toHaveCount(2);
  const light = page.getByRole('radio', { name: 'Light' });
  const dark = page.getByRole('radio', { name: 'Dark' });
  const root = page.locator('html');

  // System follows the device until the reader picks a theme.
  await expect(light).toBeChecked();
  await expect(root).not.toHaveAttribute('data-theme', /.+/);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(root).toHaveCSS('color-scheme', 'dark');

  await expect(dark).toBeChecked();
  await dark.focus();
  await dark.press('ArrowLeft');
  await expect(light).toBeChecked();
  await expect(root).toHaveAttribute('data-theme', 'light');
  await expect(root).toHaveCSS('color-scheme', 'light');

  await page.goto('/projects/');
  await expect(light).toBeChecked();
  await page.reload();
  await expect(light).toBeChecked();
  await expect(root).toHaveAttribute('data-theme', 'light');

  // Choosing the device color clears the override across visits.
  await dark.locator('..').click();
  await page.reload();
  await expect(dark).toBeChecked();
  await expect(root).not.toHaveAttribute('data-theme', /.+/);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(light).toBeChecked();
  await expect(root).toHaveCSS('color-scheme', 'light');
});

test('headings use Instrument Serif while navigation stays in Departure Mono and homepage copy uses Geist Pixel', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('main h1')).toHaveCSS('font-family', /Instrument Serif/);
    await expect(page.locator('.contact h2')).toHaveCSS('font-family', /Instrument Serif/);
    await expect(page.locator('.intro .ds-lede')).toHaveCSS('font-family', /^"?Geist Pixel/);
    await expect(page.locator('header nav')).toHaveCSS('font-family', /Departure Mono/);
    await page.goto('/blog/');
    await expect(page.locator('.ds-content-title').first()).toHaveCSS('font-family', /Instrument Serif/);
    expect(await page.evaluate(async () => {
        const faces = await document.fonts.load('400 32px "Instrument Serif"');
        return faces.length;
    })).toBeGreaterThan(0);
});

test('flow can pause and respects reduced motion at both widths', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/');
    const flow = page.locator('.flow');
    const pixels = () => flow.locator('canvas').evaluate(canvas => (canvas as HTMLCanvasElement).toDataURL());
    await expect(flow).toBeEnabled();
    await flow.click();
    await expect(flow).toHaveAccessibleName('Resume flow animation');
    const paused = await pixels();
    await flow.press('Enter');
    await expect.poll(pixels).not.toBe(paused);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(flow).toBeDisabled();
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(flow).toBeVisible();
    await expect(flow).toBeDisabled();
    await expect(page.locator('.portrait img')).toBeVisible();
});

test('project thumbnails follow the display for four seconds, then rest', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    // Counts how often each kind of texture is drawn: every drawing starts by clearing its canvas.
    await page.addInitScript(() => {
        const draws: Record<string, number[]> = {};
        Object.assign(window, { draws });
        const clear = CanvasRenderingContext2D.prototype.clearRect;
        CanvasRenderingContext2D.prototype.clearRect = function (...box) {
            (draws[this.canvas.dataset.visual ?? ''] ??= []).push(performance.now());
            clear.apply(this, box);
        };
    });
    await page.goto('/projects/');
    const canvases = page.locator('canvas[data-visual]');
    await canvases.first().scrollIntoViewIfNeeded();
    const kind = await canvases.first().getAttribute('data-visual');
    const times = () => page.evaluate((k) => (window as unknown as { draws: Record<string, number[]> }).draws[k!], kind);
    await page.waitForTimeout(5500);
    const seen = await times();
    // The preview is four seconds of real time, however many frames it took.
    const span = seen.at(-1)! - seen.find((_, i) => i > 0)!;
    expect(span).toBeGreaterThan(3500);
    expect(span).toBeLessThan(5000);
    const onPage = await page.locator(`canvas[data-visual="${kind}"]`).count();
    if (kind === 'mosaic') expect(seen.length).toBeLessThan(50 * onPage);
    else expect(seen.length).toBeGreaterThan(80);
    await page.waitForTimeout(500);
    expect((await times()).length).toBe(seen.length);
});

test('homepage intro runs once and skips reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'playing');
    await expect(page.locator('.intro-lines')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('html')).not.toHaveAttribute('data-intro');
    await expect(page.locator('.brand')).toHaveAttribute('href', '/');
    const replay = page.getByRole('link', { name: 'Replay intro' });
    await replay.click();
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'playing');
    await page.goto('/projects/');
    await expect(page.locator('.brand')).toHaveAttribute('href', '/');
    await expect(replay).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?intro=replay');
    await expect(page.locator('html')).not.toHaveAttribute('data-intro');
    await expect(replay).toBeHidden();
});

test('every project has a thumbnail or decorative visual', async ({ page }) => {
    await page.goto('/projects/');
    const rows = page.locator('[data-project-list] > li');
    await expect(rows.locator('.thumbnail :is(img, canvas)')).toHaveCount(await rows.count());
});

test('long-form prose uses Newsreader with real bold emphasis', async ({ page }) => {
    for (const path of ['/about/', '/blog/i-built-my-companys-institutional-ai-agent/', '/projects/lemon/']) {
        await page.goto(path);
        await expect(page.locator('.ds-prose p').first()).toHaveCSS('font-family', /Newsreader/);
        await expect(page.locator('header nav')).toHaveCSS('font-family', /Departure Mono/);
    }
    await expect(page.locator('.ds-prose strong').first()).toHaveCSS('font-weight', '650');
    await expect(page.locator('body')).toHaveCSS('font-synthesis', 'none');
    expect(await page.evaluate(async () => (await document.fonts.load('650 20px Newsreader')).length)).toBeGreaterThan(0);
});

test('mobile intro draws a full-width flow strip beneath the name and portrait and closes the footer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('html')).toHaveAttribute('data-intro', 'playing');
    await expect(page.locator('.intro-lines')).toHaveCount(0);
    // The name shares its row with a small portrait cell; the strip spans both.
    const heading = await page.locator('main h1').boundingBox();
    const portrait = await page.locator('.portrait').boundingBox();
    const home = await page.locator('.home').boundingBox();
    const strip = await page.locator('.flow').boundingBox();
    expect(portrait!.x).toBeCloseTo(heading!.x + heading!.width, 0);
    expect(portrait!.height).toBeCloseTo(heading!.height, 0);
    expect(strip!.y).toBeCloseTo(heading!.y + heading!.height, 0);
    expect(strip!.width).toBe(home!.width);
    await expect(page.locator('body')).toHaveCSS('border-bottom-width', '1px');
    await expect(page.locator('.flow')).toBeEnabled();
    await page.reload();
    await expect(page.locator('html')).not.toHaveAttribute('data-intro');
});

test('artwork videos are reachable through explicit watch links', async ({ page }) => {
  await page.goto('/projects/interactive-art/');
  await expect(page.getByRole('link', { name: /watch .+ on youtube/i })).toHaveCount(4);
});

test('speaking embeds four videos with links to the originals', async ({ page }) => {
    await page.goto('/speaking/');
    const videos = page.locator('.video');
    await expect(videos).toHaveCount(4);
    for (const video of await videos.all()) {
        const id = (await video.locator('iframe').getAttribute('src'))!.split('/').pop();
        await expect(video.locator('iframe')).toHaveAttribute('title', /\S/);
        await expect(video.locator('figcaption a')).toHaveAttribute('href', `https://www.youtube.com/watch?v=${id}`);
    }
});

test('phones hide the project sort control', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/projects/');
    await expect(page.locator('.sort-bar')).toBeHidden();
    await page.setViewportSize({ width: 800, height: 844 });
    await expect(page.locator('.sort-bar')).toBeVisible();
});

test('article headers keep a small framed picture beside the title', async ({ page }) => {
    for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 844 });
        for (const path of ['/projects/lemon/', '/blog/i-built-my-companys-institutional-ai-agent/']) {
            await page.goto(path);
            const title = await page.locator('main h1').boundingBox();
            const picture = page.locator('header .ds-media');
            const box = await picture.boundingBox();
            expect(box!.x, path).toBeGreaterThanOrEqual(title!.x + title!.width);
            expect(box!.y, path).toBeLessThan(title!.y + title!.height);
            expect(box!.width, path).toBeLessThanOrEqual(256);
            await expect(picture).toHaveCSS('border-top-width', '1px');
            await expect(page.getByRole('navigation', { name: 'On this page' })).toHaveCount(0);
        }
    }
});
