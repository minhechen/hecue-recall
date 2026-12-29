// Sandboxed preload on the private dashboard only. The page receives no Node
// or IPC API. Only a real click on one of these controls can request a change.
const { ipcRenderer } = require('electron');

window.addEventListener('DOMContentLoaded', () => {
  const mac = process.platform === 'darwin';
  const { desktop } = JSON.parse(document.getElementById('hecue-languages').textContent);
  const translateKey = key => desktop[document.documentElement.lang]?.[key] ?? desktop.en[key];
  function t(key) {
    const system = mac && ['hint','failed'].includes(key) ? 'Mac' : '';
    return translateKey('startup' + key[0].toUpperCase() + key.slice(1) + system);
  }
  const controls = [];
  let state = {}, busy = false;
  function render() {
    for (const { input, text, hint } of controls) {
      input.checked = Boolean(state.enabled || state.pending);
      input.indeterminate = state.issue === 'unavailable';
      input.disabled = busy || input.indeterminate;
      text.textContent = t('label');
      hint.textContent = t(state.issue || 'hint');
      hint.className = state.issue ? 'issue' : 'hint';
    }
  }
  async function update(wanted) {
    if (busy) return;
    busy = true;
    render();
    try {
      state = await ipcRenderer.invoke('hecue:startup', wanted);
    } catch {
      state = { issue: 'unavailable' };
    } finally {
      busy = false;
      render();
    }
  }

  for (const id of ['finish-pair', 'sync-guide']) {
    const anchor = document.getElementById(id);
    const label = document.createElement('label');
    label.className = 'choice';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.autocomplete = 'off';
    input.className = 'start-at-login';
    const text = document.createElement('span');
    const hint = document.createElement('p');
    hint.id = id + '-startup-hint';
    hint.setAttribute('role', 'status');
    input.setAttribute('aria-describedby', hint.id);
    input.addEventListener('click', event => {
      if (!event.isTrusted || busy || input.indeterminate || !input.checkVisibility()) {
        event.preventDefault();
        return;
      }
      update(input.checked);
    });
    label.append(input, text);
    anchor.before(label, hint);
    controls.push({ input, text, hint });
  }
  new MutationObserver(render).observe(document.documentElement, { attributeFilter: ['lang'] });
  window.addEventListener('focus', () => update());
  update();
});
