// This module runs only on the local management dashboard. The desktop
// preload separately requires a native confirmation before installing hooks.
export function showRestore({$, t, request, notice, sources, projects, preferred, pinned}) {
  const panel = $('#restore-panel');
  if (panel.open) return;
  const project = $('#restore-project');
  const tool = $('#restore-tool');
  const scope = $('#restore-scope');
  const device = $('#restore-device');
  const session = $('#restore-session');
  const more = $('#restore-more');
  const preview = $('#preview-restore');
  const info = $('#restore-info');
  const result = $('#restore-result');
  const content = $('#restore-text');
  const copy = $('#copy-restore');
  const enable = $('#enable-restore');
  const cli = $('#restore-cli');
  const config = $('#restore-config');
  const warning = $('#restore-warning');
  const compare = $('#compare-newer');
  const alternative = $('#newer-text');
  const labels = projects.filter(name => name.trim());
  const stamp = at => new Date(at).toLocaleString(document.documentElement.lang);
  const active = id => panel.open && panel.onclose === close && id === revision;
  let revision = 0, offset = 0;

  function comparison(open) {
    panel.classList.toggle('comparing',open);
    $('#restore-title').textContent = t(open ? 'compareNewer' : 'autoRestore');
    $('#restore-intro').textContent = open
      ? [project.value,sources[tool.value],t('restoreWarning')].join(' · ')
      : t('restoreIntro');
    $('#restore-alternative').hidden = $('#restore-decision').hidden = !open;
    $('#restore-actions').hidden = compare.hidden = open;
    if (!open) {
      alternative.textContent = '';
      $('#newer-tool').textContent = '';
      $('#use-newer').onclick = null;
    }
  }

  function clearPreview() {
    revision++;
    delete panel.dataset.previewKey;
    comparison(false);
    result.hidden = warning.hidden = true;
    cli.open = compare.disabled = false;
    content.textContent = info.textContent = config.textContent = $('#restore-status').textContent = '';
    $('#selected-tool').textContent = '';
    $('#newer-origin').textContent = $('#restore-path').textContent = '';
    copy.onclick = compare.onclick = null;
    $('#restore-cursor').hidden = tool.value !== 'cursor';
    preview.disabled = scope.value === 'device' && !device.value;
  }

  function close() {
    clearPreview();
    project.replaceChildren();
    device.replaceChildren();
    session.replaceChildren();
  }

  function filters() {
    const mode = scope.value;
    return {
      project:project.value, remoteOnly:mode === 'remote' || mode === 'device',
      ...(mode === 'local' && {localOnly:true}),
      ...(mode === 'device' && {device:device.value}),
    };
  }

  function optionFor(row) {
    const caption = [sources[row.source],row.device,stamp(row.at),row.snippet].join(' · ');
    return new Option(caption,row.id);
  }

  // An explicit conversation survives a scope change, including a change
  // to a source with no matching messages. Never silently select "latest".
  function selectChat(id) {
    if (id && !Array.from(session.options).some(option => option.value === id)) {
      session.add(new Option(t('pickedChat') + ' · ' + id.slice(0,8),id));
    }
    session.value = id;
    session.title = session.selectedOptions[0]?.text || '';
  }

  async function choices({id = '', append = false, autoPreview = false} = {}) {
    clearPreview();
    const current = revision;
    const byName = scope.value === 'device';
    $('#restore-device-field').hidden = $('#restore-device-hint').hidden = !byName;
    $('#restore-scope-field').classList.toggle('restore-wide',!byName);
    preview.disabled = session.disabled = more.disabled = true;
    more.textContent = t('restoreNextPage');
    if (!append) {
      offset = 0;
      more.hidden = true;
      session.replaceChildren(new Option(t('latestSession'),''));
      selectChat(id);
    }
    try {
      const input = filters();
      // Fetch project-specific sender names first, without making an
      // unselected device behave like an all-device restore.
      const namesOnly = byName && !device.value;
      if (namesOnly) delete input.device;
      const page = await request('restore/options',{...input,offset,namesOnly});
      if (!active(current)) return;
      if (!append) {
        const previous = device.value;
        device.replaceChildren(new Option(t('chooseSender'),''),
          ...page.devices.map(name => new Option(name,name)));
        device.value = page.devices.includes(previous) ? previous : '';
        if (byName && !device.value) {
          info.textContent = t(page.devices.length ? 'chooseSender' : 'noSender');
          return;
        }
      }
      const selected = session.value;
      for (const row of page.sessions) {
        const option = optionFor(row);
        if (row.id === selected) session.selectedOptions[0].replaceWith(option);
        else session.add(option);
      }
      offset += page.sessions.length;
      more.hidden = offset >= page.total || !page.sessions.length;
      selectChat(selected);
      session.disabled = more.disabled = preview.disabled = false;
      if (autoPreview) await showPreview();
    } catch {
      if (!active(current)) return;
      info.textContent = t('unavailable');
      more.hidden = more.disabled = false;
      more.textContent = t('retry');
    }
  }

  function format(context) {
    return context.messages.map(item => {
      const actor = item.role === 'user' ? t('user') : sources[context.source];
      return [actor,item.device,stamp(item.at)].join(' · ') + '\n' + item.text;
    }).join('\n\n');
  }

  function offerComparison(newer, current) {
    warning.hidden = false;
    const local = newer.origin === 'local';
    $('#newer-origin').textContent = [sources[newer.source],newer.device,
      t(local ? 'thisDevice' : 'received'),stamp(newer.updatedAt)].join(' · ');
    compare.onclick = async () => {
      compare.disabled = true;
      const mode = local ? 'local' : scope.value === 'device' ? 'device' : 'remote';
      try {
        // Reading another source is an explicit local action. Keep the
        // original selection and its hook untouched until the user switches.
        const {context} = await request('restore/preview',{
          project:project.value, source:tool.value, sessionId:newer.id,
          remoteOnly:!local, localOnly:local, ...(mode === 'device' && {device:newer.device}),
        });
        if (!active(current)) return;
        if (!context || context.updatedAt !== newer.updatedAt) {
          clearPreview();
          info.textContent = t('restoreChanged');
          return;
        }
        alternative.textContent = format(context);
        $('#newer-tool').textContent = sources[context.source];
        comparison(true);
        alternative.scrollTop = content.scrollTop = 0;
        $('#use-newer').onclick = () => {
          scope.value = mode;
          if (mode === 'device') device.replaceChildren(new Option(newer.device,newer.device));
          choices({id:newer.id, autoPreview:true});
        };
        $('#keep-choice').focus();
      } catch {
        if (active(current)) info.textContent = t('unavailable');
      } finally {
        if (active(current)) compare.disabled = false;
      }
    };
  }

  async function showPreview() {
    if (preview.disabled) return;
    clearPreview();
    const current = revision;
    preview.disabled = true;
    const sessionId = session.value;
    try {
      const {hook,context,previewKey,newer} = await request('restore/preview',{
        ...filters(), source:tool.value, ...(sessionId && {sessionId}), checkNewer:true,
      });
      if (!active(current)) return;
      if (!context) {
        info.textContent = t(sessionId ? 'restoreNoMatch' : 'restoreMissing');
        return;
      }
      panel.dataset.previewKey = previewKey;
      content.textContent = format(context);
      $('#selected-tool').textContent = sources[context.source];
      copy.onclick = async () => {
        try { await navigator.clipboard.writeText(context.text); notice(t('copied')); }
        catch { notice(t('copyError')); }
      };
      enable.textContent = t(sessionId ? 'restoreOnce' : 'restoreEnable');
      $('#restore-mode').textContent = enable.hidden ? '' : t(sessionId ? 'onceHint' : 'restoreAuto');
      $('#restore-pinned-cli').hidden = !sessionId;
      $('#restore-path').textContent = hook.file;
      config.textContent = JSON.stringify(hook.config,null,2);
      cli.open = enable.hidden;
      result.hidden = false;
      content.scrollTop = 0;
      if (newer) offerComparison(newer,current);
      // Bring the reviewed excerpt and action into view on short displays.
      (enable.hidden ? copy : enable).scrollIntoView({block:'nearest'});
      if (newer && warning.getBoundingClientRect().top < $('#restore-title').getBoundingClientRect().bottom) {
        warning.scrollIntoView({block:'start'});
      }
    } catch {
      if (active(current)) info.textContent = t('unavailable');
    } finally {
      if (active(current)) preview.disabled = false;
    }
  }

  project.replaceChildren(...labels.map(name => new Option(name,name)));
  if (labels.includes(preferred)) project.value = preferred;
  $('#restore-options').hidden = !labels.length;
  $('#restore-empty').hidden = !!labels.length;
  scope.value = pinned?.scope || 'remote';
  device.replaceChildren(...(pinned?.device ? [new Option(pinned.device,pinned.device)] : []));
  project.onchange = () => { device.replaceChildren(); choices(); };
  scope.onchange = device.onchange = () => choices({id:session.value});
  session.onchange = () => { selectChat(session.value); clearPreview(); };
  tool.onchange = () => {
    if (session.disabled) choices({id:session.value});
    else clearPreview();
  };
  more.onclick = () => {
    more.textContent = t('restoreNextPage');
    choices({append:offset > 0,id:session.value});
  };
  preview.onclick = showPreview;
  $('#keep-choice').onclick = () => { comparison(false); compare.focus(); };
  panel.onclose = close;
  clearPreview();
  panel.showModal();
  if (labels.length) choices({id:pinned?.id,autoPreview:!!pinned});
}
