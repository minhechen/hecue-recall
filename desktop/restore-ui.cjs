// Isolated preload. Only native confirmation can persist a rule. No command,
// executable or path can be supplied by the dashboard.
const { ipcRenderer } = require('electron');
window.addEventListener('DOMContentLoaded', () => {
  const dialog = document.getElementById('restore-panel');
  const enable = document.getElementById('enable-restore');
  if (!dialog || !enable) return;
  const text = (en, zh) => document.documentElement.lang.startsWith('zh') ? zh : en;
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
        action, id, zh:document.documentElement.lang.startsWith('zh'),
        ...(action === 'enable' && selection()),
      });
    } catch {}
    busy = false;
    if (!dialog.open) return;
    enable.disabled = false;
    const labels = {
      client:text('Open this AI client once to create its settings folder.','请先打开该 AI 工具，创建它的设置目录。'),
      move:text('Move Hecue to a permanent location first.','请先将 Hecue 移到固定的应用目录。'),
      conflict:text('The hook was edited. Review the settings before retrying.','钩子配置已更改，请先检查原有配置。'),
      stale:text('The excerpt changed or is unavailable. Preview this conversation again.',
        '片段已更改或不可用，请重新预览这段对话。'),
      queued:text('Ready for the next new chat only. Restart the client and approve its hook if prompted.',
        '已设为仅下次新对话使用。请重启工具并按提示审核钩子。'),
      enabled:text('Enabled. Restart the AI client, approve its hook if prompted and start a new chat.',
        '已开启。请重启 AI 工具，按提示审核钩子，然后新建对话。'),
      cleanup:text('Disabled. Remove the leftover Hecue hook from the client settings.',
        '已禁用。请从工具设置中移除残留的 Hecue 钩子。'),
    };
    const issue = result ? result.issue : 'settings';
    note.textContent = issue ? labels[issue] || text('Check the client settings file. No new rule was enabled.',
      '请检查工具配置文件。未启用新规则。') : '';
    list.replaceChildren();
    for (const rule of result?.rules || []) {
      const row = document.createElement('div');
      row.className = 'flow-row';
      const name = document.createElement('span');
      const scope = rule.localOnly ? text('This device','仅本机') :
        rule.device ? text('Received from ','接收自 ') + rule.device :
        rule.remoteOnly ? text('Received only','仅接收') : text('All devices','所有设备');
      const once = [];
      if (rule.sessionId) {
        once.push(rule.stale ? text('Review needed','需重新选择') : text('Next chat only','仅下次使用'));
        if (rule.updatedAt) once.push(new Date(rule.updatedAt).toLocaleString(document.documentElement.lang));
        once.push('#' + rule.sessionId.slice(0,12));
      }
      name.textContent = [...once,rule.project,{codex:'Codex',claude:'Claude Code',cursor:'Cursor'}[rule.source],
        scope,rule.folder].filter(Boolean).join(' · ');
      const remove = document.createElement('button');
      remove.className = 'quiet';
      remove.textContent = rule.sessionId ? text('Remove','移除') : text('Disable','关闭');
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
