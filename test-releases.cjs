// node test-releases.cjs (Playwright with Edge or Chrome). Block GitHub API requests.
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' });
  try {
    const page = await browser.newPage();
    const requests = [];
    const images = [];
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (/-window\.(png|webp)$/.test(request.url())) images.push(request.url());
    });
    await page.route('https://api.github.com/**', route => {
      requests.push(route.request().url());
      return route.abort();
    });
    const home = pathToFileURL(__dirname + '/site/index.html').href;
    await page.goto(home);
    const repos = page.locator('article .repo');
    assert.equal(await repos.count(), 2);
    for (const repo of await repos.all()) {
      const entry = await repo.evaluate(a => catalogReleases[a.pathname]);
      assert(entry, 'Project missing from catalog');
      if (!entry.latest) continue;
      const link = repo.locator('..').locator('.release');
      assert((await link.innerText()).includes(entry.latest.tag_name));
      const href = await link.getAttribute('href');
      await repo.locator('..').locator('.more').click();
      assert.equal(await page.locator('dialog .release').getAttribute('href'), href);
      await page.keyboard.press('Escape');
      await page.waitForURL(home);
    }
    images.length = 0;
    const repo = 'zlocorp/windows-recovery';
    const assets = ['app-source.zip', 'app.zip', 'app.zip.sha256'].map(name => ({
      name, size: 1572864, browser_download_url: `https://github.com/${repo}/releases/download/v1/${name}`
    }));
    const fixture = {
      ['/' + repo]: {
        latest: { tag_name: 'v1', published_at: '2026-12-21T12:00:00Z', assets },
        history: [{ tag_name: 'v1', body: '## 1 - 2026-12-21\n### Changes\n- One\n- Two\n\n<img src=x>Example' }]
      },
      '/zlocorp/driver-updater': { latest: null, history: [] }
    };
    await page.route('**/catalog.js', route => route.fulfill({
      contentType: 'application/javascript', body: 'const catalogReleases = ' + JSON.stringify(fixture)
    }));
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('nav .logo').textContent(), 'LWGAME TEAM');
    assert.equal(await page.locator('nav .logo img').evaluate(img => img.naturalWidth > 0), true);
    assert.equal(await page.locator('nav [aria-current="page"]').getAttribute('class', { timeout: 1500 }), 'projects-link');
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('.skip:focus').count(), 1);
    await page.keyboard.press('Enter');
    await page.waitForURL(url => url.hash === '#main', { timeout: 2000 });
    await page.goBack();
    const groups = page.locator('#projects section');
    assert.deepEqual(await groups.evaluateAll(items => items.map(section =>
      [...section.querySelectorAll('h3')].map(h => h.textContent)
    )), [['Windows Recovery', 'Driver Updater'], ['WinKit'], ['H2testw 1.5.2']]);
    await page.locator('.views button').last().click();
    await page.reload();
    assert.equal(await page.locator('#projects.list article').count(), 4);
    assert.equal(await page.locator('.views button').last().getAttribute('aria-pressed'), 'true');
    await page.setViewportSize({ width: 360, height: 800 });
    assert.equal(await page.locator('#projects article p:visible').count(), 4);
    assert.equal(await page.locator('meta[name="theme-color"]').count(), 1);
    await page.locator('.views button').first().click();
    assert.equal(await page.locator('#projects.list').count(), 0);
    for (const [width, height] of [[360, 800], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => scrollTo(0, 0));
      const button = await page.locator('article .release').first().boundingBox();
      assert(button.y + button.height <= height, 'Download below fold at ' + width);
    }
    const brandText = await page.content();
    assert.equal(/\bLWGAME\b(?! TEAM)|\u041b\u0412\u0413\u0415\u0419\u041c/.test(brandText), false);
    assert.equal(await page.locator('article .release').count(), 2);
    const link = page.locator('article .release').first();
    assert.match(await link.getAttribute('href', { timeout: 2000 }), /\/download\/v1\/app\.zip$/);
    assert.equal(images.length, 0);
    assert.match(await link.textContent(), /21\.12\.2026 \| 1,5 \u041c\u0438\u0411/);
    await page.locator('nav [href="#about"]').click();
    await page.waitForSelector('dialog[open]');
    const historySize = await page.evaluate(() => history.length);
    const about = await page.locator('#details').textContent();
    assert.match(about, /LWGAME TEAM.*Long Way Game/s);
    assert.equal(await page.locator('dialog .share a').textContent(), 'Telegram');
    assert.equal(await page.locator('dialog .share a').getAttribute('href'), 'https://t.me/lwgame');
    await page.locator('dialog form button').click();
    await page.waitForURL(url => !url.hash, { timeout: 2000 });
    await page.locator('article .more').first().press('Enter');
    await page.waitForSelector('dialog .shot img', { timeout: 2000 });
    assert.equal(images.length, 1);
    assert.equal(images[0], await page.locator('dialog .shot').evaluate(link => link.href));
    await page.locator('dialog .shot img').evaluate(img => img.decode());
    assert.equal(await page.evaluate(() => history.length), historySize);
    assert.equal(await page.locator('dialog').evaluate(el => getComputedStyle(el).overscrollBehaviorY), 'contain');
    assert.equal(new URL(page.url()).hash, '#windows-recovery');
    await page.locator('summary').click();
    await page.waitForSelector('details p', { timeout: 2000 });
    assert.deepEqual(await page.locator('details p').allTextContents(), ['<img src=x>Example']);
    assert.equal(await page.locator('details img').count(), 0);
    assert.deepEqual(await page.locator('details li').allTextContents(), ['One', 'Two']);
    assert.equal(await page.locator('details h4').textContent(), 'Changes');
    assert.doesNotMatch(await page.locator('details').innerText(), /##/);
    assert.equal(await page.locator('dialog .release').getAttribute('href'), await link.getAttribute('href'));
    const mirror = page.locator('dialog .mirror');
    assert.equal(await mirror.getAttribute('href', { timeout: 2000 }), 'https://disk.yandex.ru/d/2U_g9Bw-v2Ihkw');
    assert(await mirror.isVisible());
    assert.equal(await page.locator('.downloads a').last().getAttribute('href'), await link.getAttribute('href') + '.sha256');
    await page.emulateMedia({ colorScheme: 'light' });
    const background = () => page.locator('dialog').evaluate(el => getComputedStyle(el).backgroundColor);
    const light = await background();
    await page.emulateMedia({ colorScheme: 'dark' });
    assert.notEqual(await background(), light);
    await page.waitForFunction(() => document.querySelector('meta[name="theme-color"]').content === '#0c1029');
    await page.selectOption('.theme select', 'light');
    assert.equal(await background(), light);
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#ffffff');
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await background(), light);
    assert.equal(await page.locator('dialog h2').textContent(), 'Windows Recovery');
    await page.locator('summary').click();
    await page.waitForSelector('details p', { timeout: 2000 });
    await page.keyboard.press('Escape');
    await page.waitForURL(url => !url.hash, { timeout: 2000 });
    assert.equal(await page.locator('article a[href="#windows-recovery"]:focus').count(), 1);
    const disk = 'https://disk.yandex.ru/d/GW1-LErLT0EWIw';
    assert.equal(await page.locator('article .download').last().getAttribute('href'), disk);
    await page.locator('[href="#h2testw"]').click();
    assert.equal(await page.locator('dialog .download').getAttribute('href'), disk);
    await page.waitForSelector('dialog[open]');
    assert.equal(await page.locator('dialog .repo').count(), 0);
    assert.equal(await page.locator('dialog h2').textContent(), 'H2testw 1.5.2');
    await page.locator('dialog summary').click({ timeout: 2500 });
    const versions = await page.locator('dialog details h3').allTextContents();
    assert.deepEqual(versions, ['1.5.2 | 01.01.2027', '1.5.1 | 21.12.2026', '1.5 | 20.12.2026']);
    assert.equal(await page.locator('dialog details li:visible').count(), 17);
    assert.equal(await page.locator('dialog a[href*="github.com"]').count(), 0);
    await page.goBack();
    await page.waitForSelector('dialog', { state: 'hidden', timeout: 2000 });
    await page.goForward();
    await page.waitForSelector('dialog[open]', { timeout: 2000 });
    assert.equal(await page.locator('dialog h2').textContent(), 'H2testw 1.5.2');
    await page.keyboard.press('Escape');
    await page.waitForURL(url => !url.hash, { timeout: 2000 });
    await page.setViewportSize({ width: 360, height: 800 });
    for (const width of [320, 360, 680, 901, 1366]) {
      await page.setViewportSize({ width, height: 800 });
      await page.locator('.skip').focus();
      let last = { x: -1, y: -1 };
      for (const control of await page.locator('nav a, nav select').all()) {
        await page.keyboard.press('Tab');
        assert(await control.evaluate(el => el === document.activeElement));
        const { x, y } = await control.boundingBox();
        assert(y >= last.y + 20 || (Math.abs(y - last.y) < 20 && x > last.x), 'Menu focus jumps backwards at ' + width);
        last = { x, y };
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.setViewportSize({ width: 360, height: 800 });
    assert.equal(await page.locator('nav a:visible').count(), 5);
    await page.goto(home + '#h2testw');
    await page.waitForSelector('dialog[open]');
    await page.keyboard.press('Escape');
    await page.waitForURL(home);
    assert(await page.locator('[href="#h2testw"]:focus').evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
    await page.locator('.theme select').selectOption('dark');
    assert.equal(await page.evaluate(() => document.documentElement.style.colorScheme), 'dark');
    await page.goto(home + '#winkit');
    await page.waitForSelector('dialog[open]');
    await page.keyboard.press('Escape');
    await page.waitForURL(url => !url.hash, { timeout: 2000 });
    assert(page.url().endsWith('/index.html'));
    assert.deepEqual(requests, []);
    assert.equal(await page.locator('article .repo').count(), 2);

    await page.route('**/catalog.js', route => route.fulfill({ body: '' }));
    await page.reload();
    await page.locator('[href="#driver-updater"]').click();
    assert.equal(await page.locator('dialog .repo').getAttribute('href'), 'https://github.com/zlocorp/driver-updater');
    assert.equal(await page.locator('dialog .release').count(), 0);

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
