const dialog = document.querySelector('dialog');
const copy = document.getElementById('copy');
const localFile = location.protocol === 'file:';
const details = document.getElementById('details');
const pages = [...document.querySelectorAll('.more')];
function showProject() {
  const link = pages.find(item => item.hash === location.hash);
  if (!link) {
    // Closing from history must not navigate again if Forward arrives first.
    delete dialog.dataset.project;
    return dialog.close();
  }
  const card = link.closest('article');
  dialog.querySelector('img').src = (card || document.querySelector('.logo')).querySelector('img').src;
  dialog.querySelector('h2').textContent = card ? card.querySelector('h3').textContent : link.textContent;
  dialog.dataset.project = link.hash.slice(1);
  details.replaceChildren(document.getElementById(dialog.dataset.project).content.cloneNode(true));
  copy.textContent = localFile ? '\u041a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u0442\u044c \u043b\u043e\u043a\u0430\u043b\u044c\u043d\u0443\u044e \u0441\u0441\u044b\u043b\u043a\u0443' : '\u041a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u0442\u044c \u0441\u0441\u044b\u043b\u043a\u0443';
  dialog.showModal();
  dialog.scrollTop = 0;
}
// Mark only entries created here. Closing a shared link must not leave the site.
for (const link of pages) {
  link.addEventListener('click', event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState({ project: link.hash }, '', link.hash);
    showProject();
  });
}
window.addEventListener('hashchange', showProject);
dialog.onclose = () => {
  if (dialog.open || !dialog.dataset.project) return;
  const hash = '#' + dialog.dataset.project;
  const fromCatalog = history.state?.project === hash;
  if (location.hash === hash) {
    if (fromCatalog) history.back();
    else history.replaceState(null, '', location.href.split('#')[0]);
  }
  pages.find(link => link.hash === hash)?.focus({ preventScroll: fromCatalog });
};
copy.onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    copy.textContent = localFile ? '\u041b\u043e\u043a\u0430\u043b\u044c\u043d\u0430\u044f \u0441\u0441\u044b\u043b\u043a\u0430 \u0441\u043a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u043d\u0430' : '\u0421\u0441\u044b\u043b\u043a\u0430 \u0441\u043a\u043e\u043f\u0438\u0440\u043e\u0432\u0430\u043d\u0430';
  } catch {
    window.prompt('\u0421\u043a\u043e\u043f\u0438\u0440\u0443\u0439\u0442\u0435 \u0441\u0441\u044b\u043b\u043a\u0443', location.href);
  }
};

showProject();
