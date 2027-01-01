import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import { releases, catalogJSON } from './build.mjs';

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

test('Site sources and generated catalog are ASCII, including non-Latin release notes', async () => {
  for (const file of ['site/index.html', 'site/theme.js', 'site/style.css', 'site/releases.js', 'site/catalog.js', 'site/winkit.svg',
    'build.mjs', 'test-build.mjs', 'test-releases.cjs', '.github/workflows/pages.yml']) {
    assert.doesNotMatch(await readFile(file, 'utf8'), /[^\x00-\x7f]/, file);
  }
  const data = { body: '\u041f\u0443\u0441\u043a \u{1f680}\n"\\' };
  const encoded = catalogJSON(data);
  assert.doesNotMatch(encoded, /[^\x00-\x7f]/);
  assert.deepEqual(JSON.parse(encoded), data);
});

test('WebP images are smaller than the corresponding PNG files', async () => {
  for (const file of await readdir('site')) {
    if (!file.endsWith('.webp')) continue;
    const png = file.replace(/(?:-\d+)?\.webp$/, '.png');
    const image = await stat('site/' + file);
    const source = await stat('site/' + png);
    assert(image.size > 0 && image.size < source.size, file);
  }
});
