// Isolated preload. Only native confirmation can persist a rule. No command,
// executable or path can be supplied by the dashboard.
const { ipcRenderer } = require('electron');
window.addEventListener('DOMContentLoaded', () => {
  const dialog = document.getElementById('restore-panel');
  const enable = document.getElementById('enable-restore');
  if (!dialog || !enable) return;
  const { desktop } = JSON.parse(document.getElementById('hecue-languages').textContent);
  const t = key => desktop[document.documentElement.lang]?.[key] ?? desktop.en[key];
  const note = document.getElementById('restore-status');
  const list = document.getElementById('restore-rules');
  let busy = false;
  function selection() {
    const scope = document.getElementById('restore-scope').value;
    if (!['all','local','remote','device'].includes(scope)) throw new Error('Unknown restore scope');
    const sessionId = document.getElementById('restore-session').value;
    return {
      source:document.getElementById('restore-tool').value,
      project:document.getElementById('restore-project').value,
      remoteOnly:scope === 'remote' || scope === 'device',
      ...(scope === 'local' && {localOnly:true}),
      ...(scope === 'device' && {device:document.getElementById('restore-device').value}),
      ...(sessionId && {sessionId,previewKey:dialog.dataset.previewKey}),
    };
  }
  async function change(action, id) {
    if (busy || !dialog.open) return;
    busy = true;
    enable.disabled = true;
    let result;
    try {
      result = await ipcRenderer.invoke('hecue:restore', {
        action, id, language:document.documentElement.lang,
        ...(action === 'enable' && selection()),
      });
    } catch {}
    busy = false;
    if (!dialog.open) return;
    enable.disabled = false;
    const labels = {
      client:t('restoreClient'),
      move:t('restoreMove'),
      conflict:t('restoreConflict'),
      stale:t('restoreStale'),
      queued:t('restoreQueued'),
      enabled:t('restoreEnabled'),
      cleanup:t('restoreCleanup'),
    };
    const issue = result ? result.issue : 'settings';
    note.textContent = issue ? labels[issue] || t('restoreSettings') : '';
    list.replaceChildren();
    for (const rule of result?.rules || []) {
      const row = document.createElement('div');
      row.className = 'flow-row';
      const name = document.createElement('span');
      const scope = rule.localOnly ? t('thisDevice') :
        rule.device ? t('receivedFrom') + ' ' + rule.device :
        rule.remoteOnly ? t('receivedOnly') : t('allDevices');
      const once = [];
      if (rule.sessionId) {
        once.push(rule.stale ? t('reviewNeeded') : t('nextOnly'));
        if (rule.updatedAt) once.push(new Date(rule.updatedAt).toLocaleString(document.documentElement.lang));
        once.push('#' + rule.sessionId.slice(0,12));
      }
      name.textContent = [...once,rule.project,{codex:'Codex',claude:'Claude Code',cursor:'Cursor'}[rule.source],
        scope,rule.folder].filter(Boolean).join(' · ');
      const remove = document.createElement('button');
      remove.className = 'quiet';
      remove.textContent = rule.sessionId ? t('remove') : t('disable');
      remove.onclick = event => { if (event.isTrusted && remove.checkVisibility()) change('disable',rule.id); };
      row.append(name,remove);
      list.append(row);
    }
  }
  enable.hidden = false;
  enable.addEventListener('click', event => {
    if (event.isTrusted && enable.checkVisibility()) change('enable');
  });
  new MutationObserver(() => {
    if (dialog.open) change('list');
    else list.replaceChildren();
  }).observe(dialog,{attributes:true,attributeFilter:['open']});
});
