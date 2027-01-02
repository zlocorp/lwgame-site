import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { releases, catalogJSON, selectImages } from './build.mjs';

test('Only published releases are listed, with the download selected by GitHub', async t => {
  const latest = { tag_name: 'v2', assets: [{ state: 'uploaded', name: 'app.zip' }, { state: 'new' }] };
  const list = [{ prerelease: true }, { draft: true }, ...Array.from({ length: 6 }, (_, i) => ({ tag_name: 'v' + (6 - i) }))];
  t.mock.method(globalThis, 'fetch', async url => Response.json(url.endsWith('/latest') ? latest : list));
  const result = await releases('/demo/project');
  assert.equal(result.latest.tag_name, 'v2');
  assert.deepEqual(result.latest.assets.map(a => a.name), ['app.zip']);
  assert.deepEqual(result.history.map(r => r.tag_name), ['v6', 'v5', 'v4', 'v3', 'v2']);
});

test('An empty repository is valid, an API failure stops the build', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json([]));
  assert.deepEqual(await releases('/demo/project'), { latest: null, history: [] });
  request.mock.mockImplementation(async () => new Response(null, { status: 403 }));
  await assert.rejects(releases('/demo/project'), /403/);
});

test('Publish only the catalog and the legacy redirect as HTML', async () => {
  const files = await readdir('site', { recursive: true });
  const pages = files.filter(name => /\.html?$/i.test(name)).map(name => name.replaceAll('\\', '/'));
  assert.deepEqual(pages.sort(), ['index.html', 'lwgame-site/index.html']);
});

test('Site sources and generated catalog are ASCII, including non-Latin release notes', async () => {
  for (const file of ['site/index.html', 'site/lwgame-site/index.html', 'site/theme.js', 'site/dialog.js', 'site/style.css', 'site/releases.js', 'site/catalog.js', 'site/winkit.svg',
    'build.mjs', 'test-build.mjs', 'test-releases.cjs', '.github/workflows/pages.yml']) {
    assert.doesNotMatch(await readFile(file, 'utf8'), /[^\x00-\x7f]/, file);
  }
  const data = { body: '\u041f\u0443\u0441\u043a \u{1f680}\n"\\' };
  const encoded = catalogJSON(data);
  assert.doesNotMatch(encoded, /[^\x00-\x7f]/);
  assert.deepEqual(JSON.parse(encoded), data);
});

test('Use the smaller file for previews, full-size links and icons, preferring PNG on ties', () => {
  const source = '<a href="app.webp"><img src="app.webp"></a>';
  const png = source.replaceAll('app.webp', 'app.png');
  for (const size of [undefined, 0, 10, 11]) {
    assert.equal(selectImages(source, { 'app.png': 10, 'app.webp': size }), png);
  }
  assert.equal(selectImages(png, { 'app.png': 10, 'app.webp': 9 }), source);
  assert.equal(selectImages(source, { 'app.webp': 9 }), source);
  const jpg = source.replaceAll('app.webp', 'app.jpg');
  assert.equal(selectImages(source, { 'app.png': 10, 'app.webp': 9, 'app.jpg': 8 }), jpg);
  assert.equal(selectImages(jpg, { 'app.webp': 9, 'app.jpg': 10 }), source);
  const logo = '<link rel="icon" href="lwgame-144.webp">';
  assert.equal(selectImages(logo, { 'lwgame.png': 8, 'lwgame-144.webp': 9 }), logo.replace('lwgame-144.webp', 'lwgame.png'));
  assert.throws(() => selectImages(source, {}), /app/);
});

test('Retain a responsive preview only when it saves bytes over the chosen full image', () => {
  const html = '<img src="cover.png" srcset="cover-288.webp 288w, cover.webp 546w">';
  const sizes = { 'cover.png': 10, 'cover.webp': 12, 'cover-288.webp': 6 };
  const fallback = selectImages(html, sizes);
  assert.match(fallback, /srcset="cover-288.webp 288w, cover.png 546w"/);
  sizes['cover.webp'] = 5;
  const full = selectImages(fallback, sizes);
  assert.match(full, /srcset="cover.webp 546w"/);
  assert.equal(selectImages(full, sizes), full);
  delete sizes['cover-288.webp'];
  assert.equal(selectImages(html, sizes), full);
  sizes['cover-288.png'] = 3;
  assert.match(selectImages(full, sizes), /srcset="cover-288.png 288w, cover.webp 546w"/);
  delete sizes['cover.png'];
  assert.match(selectImages(html, sizes), /src="cover.webp" srcset=/);
});
