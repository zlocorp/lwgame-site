function releaseDate(release) {
  const time = Date.parse(release.published_at);
  return Number.isFinite(time) ? new Date(time).toLocaleDateString('ru-RU') : '';
}

function fileSize(bytes) {
  if (!Number.isSafeInteger(bytes) || bytes < 1) return '';
  const mb = bytes >= 1048576;
  const size = (bytes / (mb ? 1048576 : 1024)).toLocaleString('ru-RU', { maximumFractionDigits: 1 });
  return size + (mb ? ' \u041c\u0438\u0411' : ' \u041a\u0438\u0411');
}

function showHistory(repo, panel, history) {
  const output = panel.querySelector('div');
  if (!history.length) output.textContent = '\u041f\u043e\u043a\u0430 \u043d\u0435\u0442 \u0441\u0442\u0430\u0431\u0438\u043b\u044c\u043d\u044b\u0445 \u0432\u044b\u043f\u0443\u0441\u043a\u043e\u0432.';
  for (const item of history) {
    const title = document.createElement('a');
    title.href = `${repo.href}/releases/tag/${encodeURIComponent(item.tag_name)}`;
    title.textContent = [item.tag_name, releaseDate(item)].filter(Boolean).join(' | ');
    const heading = document.createElement('h3');
    heading.append(title);
    output.append(heading);
    const body = item.body?.trim() || '\u041e\u043f\u0438\u0441\u0430\u043d\u0438\u0435 \u043d\u0435 \u0434\u043e\u0431\u0430\u0432\u043b\u0435\u043d\u043e.';
    let list;
    for (const line of body.split(/\r?\n/)) {
      const bullet = /^[-*+] +/.test(line);
      if (!bullet) list = null;
      if (!line.trim()) continue;
      const version = /^## v?([\d.]+) - \d{4}-\d{2}-\d{2}$/.exec(line);
      if (version && version[1] === item.tag_name.replace(/^v/, '')) continue;
      if (bullet && !list) {
        list = document.createElement('ul');
        output.append(list);
      }
      const row = document.createElement(bullet ? 'li' : /^#{1,6} +/.test(line) ? 'h4' : 'p');
      row.textContent = line.replace(/^(?:#{1,6}|[-*+]) +/, '').replace(/`([^`]+)`/g, '$1');
      (list || output).append(row);
    }
  }
}

function showRelease(repo) {
  const more = repo.parentElement.querySelector('.more');
  const content = document.getElementById(more.hash.slice(1)).content;
  const panel = document.createElement('details');
  panel.innerHTML = '<summary>\u0418\u0441\u0442\u043e\u0440\u0438\u044f \u0438\u0437\u043c\u0435\u043d\u0435\u043d\u0438\u0439</summary><div></div><a>\u0412\u0441\u0435 \u0432\u044b\u043f\u0443\u0441\u043a\u0438 \u043d\u0430 GitHub</a>';
  panel.querySelector('a').href = repo.href + '/releases';
  content.append(repo.cloneNode(true), panel);
  const entry = typeof catalogReleases === 'undefined' ? null : catalogReleases[repo.pathname];
  if (!entry) {
    panel.querySelector('div').textContent = '\u0410\u043a\u0442\u0443\u0430\u043b\u044c\u043d\u044b\u0435 \u0432\u0435\u0440\u0441\u0438\u0438 \u0434\u043e\u0441\u0442\u0443\u043f\u043d\u044b \u043d\u0430 \u0441\u0442\u0440\u0430\u043d\u0438\u0446\u0435 \u043f\u0440\u043e\u0435\u043a\u0442\u0430.';
    return;
  }
  showHistory(repo, panel, entry.history);
  const release = entry.latest;
  if (!release) return;
  const base = `${repo.href}/releases`;
  const assets = release.assets.filter(file => typeof file.browser_download_url === 'string' &&
    file.browser_download_url.toLowerCase().startsWith(base.toLowerCase() + '/download/')
  );
  const files = assets.filter(file =>
    /\.(zip|exe|msi|7z)$/i.test(file.name) &&
    !/(^|[._-])(sources?|src|symbols?|debug)([._-]|$)/i.test(file.name)
  );
  const link = document.createElement('a');
  link.className = 'release';
  const links = document.createElement('div');
  links.className = 'downloads';
  links.append(link);
  if (files.length === 1) {
    link.classList.add('download');
    link.href = files[0].browser_download_url;
    link.textContent = `\u0421\u043a\u0430\u0447\u0430\u0442\u044c ${release.tag_name}`;
    link.title = files[0].name;
    const checksum = assets.find(file => file.name === files[0].name + '.sha256');
    if (checksum) {
      const hash = document.createElement('a');
      hash.href = checksum.browser_download_url;
      hash.textContent = 'SHA-256';
      hash.title = checksum.name;
      links.append(hash);
    }
  } else {
    link.href = `${base}/tag/${encodeURIComponent(release.tag_name)}`;
    link.textContent = `\u0420\u0435\u043b\u0438\u0437 ${release.tag_name}`;
  }

  const meta = [releaseDate(release), files.length === 1 && fileSize(files[0].size)].filter(Boolean);
  if (meta.length) {
    const info = document.createElement('small');
    info.textContent = meta.join(' | ');
    link.append(info);
  }
  link.setAttribute('aria-label', link.firstChild.textContent + ' - ' +
    repo.closest('article').querySelector('h3').textContent + (meta.length ? ' | ' + meta.join(' | ') : ''));
  more.before(link.cloneNode(true));
  content.prepend(links);
}

for (const download of document.querySelectorAll('article .download')) {
  const id = download.parentElement.querySelector('.more').hash.slice(1);
  document.getElementById(id).content.prepend(download.cloneNode(true));
}
document.querySelectorAll('article a.repo').forEach(showRelease);
