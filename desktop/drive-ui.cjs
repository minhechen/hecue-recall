// Isolated dashboard preload. No drive API or secret is exposed to the page.
const { ipcRenderer } = require('electron');

window.addEventListener('DOMContentLoaded', () => {
  const { desktop } = JSON.parse(document.getElementById('hecue-languages').textContent);
  const translateKey = key => desktop[document.documentElement.lang]?.[key] ?? desktop.en[key];
  const t = key => translateKey('drive' + key[0].toUpperCase() + key.slice(1));
  function el(type, className, text) {
    const node = document.createElement(type);
    node.className = className;
    if (text) node.textContent = t(text);
    return node;
  }
  const panel = el('dialog', 'panel');
  panel.id = 'drive-dialog';
  panel.setAttribute('aria-labelledby', 'drive-title');
  document.body.append(panel);
  const title = el('h2', '', 'title');
  title.id = 'drive-title';
  const note = el('p', 'hint');
  note.setAttribute('role', 'status');
  const controls = el('div', '');
  const done = el('button', 'secondary', 'done');
  done.onclick = () => panel.close();
  panel.append(title, controls, note, done);

  let pending = false;
  function action(name, style = 'secondary') {
    const button = el('button', style, name);
    button.onclick = event => {
      if (event.isTrusted && panel.open && button.checkVisibility()) perform(name);
    };
    return button;
  }
  async function perform(name) {
    if (pending) return;
    pending = true;
    panel.setAttribute('aria-busy', 'true');
    for (const button of controls.querySelectorAll('button')) button.disabled = true;
    note.className = 'hint';
    note.textContent = t('busy');
    let result;
    try {
      result = await ipcRenderer.invoke('hecue:drive', name, document.documentElement.lang);
    } catch {}
    pending = false;
    panel.setAttribute('aria-busy', 'false');
    if (!result) {
      controls.replaceChildren();
      note.textContent = t('folder');
      return;
    }
    if (!result.active && result.issue === 'paired') {
      controls.replaceChildren();
    } else if (result.active) {
      controls.replaceChildren(el('p', '', 'running'), el('p', 'hint', 'secret'),
        action('copy', 'primary'), action('sync'), action('stop', 'secondary danger'));
    } else {
      controls.replaceChildren(el('p', '', 'intro'), el('p', 'hint', 'consent'),
        action('create', 'primary'), el('p', 'hint', 'second'), action('join'));
    }
    note.className = result.issue ? 'issue' : 'hint';
    note.textContent = result.issue ? t(result.issue) : name === 'copy' ? t('copied') : '';
  }
  const buttons = [el('button', 'secondary'), el('button', 'secondary')];
  document.getElementById('join-pair').after(buttons[0]);
  document.getElementById('sync-guide').before(buttons[1]);
  for (const button of buttons) {
    button.classList.add('open-drive');
    button.onclick = event => {
      if (!event.isTrusted || !button.checkVisibility() || panel.open) return;
      title.textContent = t('title');
      done.textContent = t('done');
      panel.showModal();
      perform('status');
    };
  }
  function translate() {
    for (const button of buttons) button.textContent = t('title');
  }
  new MutationObserver(translate).observe(document.documentElement, { attributeFilter: ['lang'] });
  translate();
});
