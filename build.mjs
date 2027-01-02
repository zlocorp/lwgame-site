import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

async function get(repo, suffix) {
  const headers = { Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.Authorization = 'Bearer ' + process.env.GITHUB_TOKEN;
  const url = `https://api.github.com/repos${repo}/releases${suffix}`;
  const response = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

export async function releases(repo) {
  const history = [];
  for (let page = 1; history.length < 5; page++) {
    const list = await get(repo, '?per_page=30&page=' + page);
    if (!Array.isArray(list)) throw new Error('Invalid release list for ' + repo);
    for (const { draft, prerelease, tag_name, published_at, body } of list) {
      if (draft || prerelease) continue;
      if (!tag_name) throw new Error('Missing release tag for ' + repo);
      history.push({ tag_name, published_at, body });
      if (history.length === 5) break;
    }
    if (list.length < 30) break;
  }
  if (!history.length) return { latest: null, history };

  // GitHub can mark an older release as the latest.
  const latest = await get(repo, '/latest');
  if (!latest.tag_name || latest.draft || latest.prerelease || !Array.isArray(latest.assets)) {
    throw new Error('Invalid latest release for ' + repo);
  }
  const assets = latest.assets.filter(file => file.state === 'uploaded')
    .map(({ name, size, browser_download_url }) => ({ name, size, browser_download_url }));
  return { latest: { tag_name: latest.tag_name, published_at: latest.published_at, assets }, history };
}

export function catalogJSON(catalog) {
  // Escape UTF-16 code units separately so surrogate pairs round-trip.
  return JSON.stringify(catalog).replace(/[^\x00-\x7f]/g,
    unit => '\\u' + unit.charCodeAt(0).toString(16).padStart(4, '0'));
}

export function selectImages(html, sizes) {
  function smallest(name, optional = false) {
    const files = [name + '.png', name + '.webp', name + '.jpg', name + '.jpeg'];
    if (name === 'lwgame') files.push('lwgame-144.webp');
    const [best] = files.filter(file => sizes[file] > 0).sort((a, b) => sizes[a] - sizes[b]);
    if (!best && !optional) throw new Error('Missing image: ' + name);
    return best;
  }

  // Keep a PNG fallback for browsers that ignore the responsive source list.
  return html.replace(/(src|href)="([\w-]+)\.(?:png|webp|jpe?g)"(\s+srcset=)?/g, (match, attr, name, responsive) => {
    if (responsive && sizes[name + '.png']) return attr + '="' + name + '.png"' + responsive;
    const file = smallest(name === 'lwgame-144' ? 'lwgame' : name);
    return attr + '="' + file + '"' + (responsive || '');
  }).replace(/srcset="(?:[^"]*, )?([\w-]+)\.(?:png|webp|jpe?g) (\d+)w"/g, (_, name, width) => {
    // The last candidate is the original. Never label it with a thumbnail's width.
    const full = smallest(name);
    const preview = smallest(name + '-288', true);
    const usePreview = sizes[preview] > 0 && sizes[preview] < sizes[full];
    return 'srcset="' + (usePreview ? preview + ' 288w, ' : '') + full + ' ' + width + 'w"';
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = await readFile('site/index.html', 'utf8');
  const catalog = {};
  for (const [, repo] of html.matchAll(/class="repo" href="https:\/\/github\.com(\/[\w.-]+\/[\w.-]+)"/g)) {
    catalog[repo] = await releases(repo);
    console.log(repo, catalog[repo].latest?.tag_name ?? 'no stable releases');
  }
  if (!Object.keys(catalog).length) throw new Error('No public project links found');
  const sizes = {};
  for (const file of await readdir('site')) {
    if (/\.(png|webp|jpe?g)$/.test(file)) sizes[file] = (await stat('site/' + file)).size;
  }
  const result = selectImages(html, sizes);
  if (result !== html) await writeFile('site/index.html', result);
  await writeFile('site/catalog.js', `const catalogReleases = ${catalogJSON(catalog)};\n`);
}
