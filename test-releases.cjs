// node test-releases.cjs (Playwright + Edge). Block GitHub API requests.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const page = await browser.newPage();
    const requests = [];
    const images = [];
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (request.url().endsWith('-window.png')) images.push(request.url());
    });
    await page.route('https://api.github.com/**', route => {
      requests.push(route.request().url());
      return route.abort();
    });
    const repo = 'zlocorp/windows-recovery';
    const assets = ['app-source.zip', 'app.zip', 'app.zip.sha256'].map(name => ({
      name, size: 1572864, browser_download_url: `https://github.com/${repo}/releases/download/v1/${name}`
    }));
    const fixture = {
      ['/' + repo]: {
        latest: { tag_name: 'v1', published_at: '2026-12-21T12:00:00Z', assets },
        history: [{ tag_name: 'v1', body: '<img src=x>Example' }]
      },
      '/zlocorp/driver-updater': { latest: null, history: [] }
    };
    await page.route('**/catalog.js', route => route.fulfill({
      contentType: 'application/javascript', body: 'const catalogReleases = ' + JSON.stringify(fixture)
    }));
    await page.goto(pathToFileURL(__dirname + '/site/index.html').href, { waitUntil: 'networkidle' });
    assert.equal(await page.locator('nav .logo').textContent(), 'LWGAME TEAM');
    assert.equal(await page.locator('nav .logo img').evaluate(img => img.naturalWidth > 0), true);
    const groups = page.locator('#projects section');
    assert.deepEqual(await groups.evaluateAll(items => items.map(section =>
      [...section.querySelectorAll('h3')].map(h => h.textContent)
    )), [['Windows Recovery', 'Driver Updater'], ['WinKit'], ['H2testw 1.5.2']]);
    await page.locator('.views button').last().click();
    assert.equal(await page.locator('#projects.list article').count(), 4);
    await page.locator('.views button').first().click();
    assert.equal(await page.locator('#projects.list').count(), 0);
    const brandText = await page.content();
    assert.equal(/\bLWGAME\b(?! TEAM)|\u041b\u0412\u0413\u0415\u0419\u041c/.test(brandText), false);
    assert.equal(await page.locator('article .release').count(), 1);
    const link = page.locator('article .release').first();
    assert.match(await link.getAttribute('href', { timeout: 2000 }), /\/download\/v1\/app\.zip$/);
    assert.equal(images.length, 0);
    assert.match(await link.textContent(), /21\.12\.2026 \| 1,5 \u041c\u0438\u0411/);
    await page.locator('nav [href="#about"]').click();
    await page.waitForSelector('dialog[open]');
    const about = await page.locator('#details').textContent();
    assert.match(about, /LWGAME TEAM.*Long Way Game/s);
    assert.equal(await page.locator('dialog .share a').textContent(), 'Telegram');
    assert.equal(await page.locator('dialog .share a').getAttribute('href'), 'https://t.me/lwgame');
    await page.locator('dialog form button').click();
    await page.waitForURL(url => !url.hash, { timeout: 2000 });
    await page.locator('article .more').first().click();
    await page.waitForSelector('dialog .shot img', { timeout: 2000 });
    assert.equal(images.length, 1);
    assert.equal(new URL(page.url()).hash, '#windows-recovery');
    await page.locator('summary').click();
    await page.waitForSelector('details p', { timeout: 2000 });
    assert.deepEqual(await page.locator('details p').allTextContents(), ['<img src=x>Example']);
    assert.equal(await page.locator('details img').count(), 0);
    assert.equal(await page.locator('dialog .release').getAttribute('href'), await link.getAttribute('href'));
    assert.equal(await page.locator('.downloads a').last().getAttribute('href'), await link.getAttribute('href') + '.sha256');
    await page.emulateMedia({ colorScheme: 'light' });
    const background = () => page.locator('dialog').evaluate(el => getComputedStyle(el).backgroundColor);
    const light = await background();
    await page.emulateMedia({ colorScheme: 'dark' });
    assert.notEqual(await background(), light);
    await page.selectOption('.theme select', 'light');
    assert.equal(await background(), light);
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await background(), light);
    assert.equal(await page.locator('dialog h2').textContent(), 'Windows Recovery');
    await page.locator('summary').click();
    await page.waitForSelector('details p', { timeout: 2000 });
    await page.keyboard.press('Escape');
    await page.waitForURL(url => !url.hash, { timeout: 2000 });
    await page.locator('[href="#h2testw"]').click();
    await page.waitForSelector('dialog[open]');
    assert.equal(await page.locator('dialog .repo').count(), 0);
    assert.equal(await page.locator('dialog h2').textContent(), 'H2testw 1.5.2');
    await page.locator('dialog summary').click({ timeout: 2500 });
    const versions = await page.locator('dialog details h3').allTextContents();
    assert.deepEqual(versions, ['1.5.2 | 01.01.2027', '1.5.1 | 21.12.2026', '1.5 | 20.12.2026']);
    assert.equal(await page.locator('dialog details li:visible').count(), 17);
    assert.equal(await page.locator('dialog a[href*="github.com"]').count(), 0);
    await page.goBack();
    assert(!await page.locator('dialog').isVisible());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.locator('.theme select').selectOption('dark');
    assert.equal(await page.evaluate(() => document.documentElement.style.colorScheme), 'dark');
    assert.deepEqual(requests, []);
    assert.equal(await page.locator('article .repo').count(), 2);

    // Published links to the previous Pages path must keep the project fragment.
    await page.route('https://example.org/lwgame-site/', route =>
      route.fulfill({ path: __dirname + '/site/lwgame-site/index.html' }));
    await page.route('https://example.org/', route => route.fulfill({ body: 'OK' }));
    await page.goto('https://example.org/lwgame-site/#driver-updater', { waitUntil: 'commit' });
    await page.waitForURL('https://example.org/#driver-updater', { timeout: 3000 });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
