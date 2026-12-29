// The hook itself never receives a project label, token or transcript on its
// command line. Each rule is local to the archive, even after pairing.
import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { lstatSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, isAbsolute, dirname, win32 } from 'node:path';
import { restoreConfig, restoreHook } from '../src/restore-hook.mjs';
import { restoreContext, validateSelection } from '../src/restore.mjs';
import { sources } from '../src/store.mjs';

const key = 'desktopRestoreV1';
const maxSettingsBytes = 1024 * 1024;
// An older app must never mistake a narrower rule for permission to send
// any conversation in its project. It skips entries without a project.
const read = store => JSON.parse(store.setting(key) || '[]')
  .map(({selection, ...rule}) => ({...rule,...selection}));
const save = (store, rules) => store.set(key,JSON.stringify(rules.map(rule => {
  if (!rule.localOnly && !rule.device && !rule.sessionId) return rule;
  const {id,source,root,file,entry,...selection} = rule;
  return {id,source,root,file,entry,selection};
})));
function check(ok, issue = 'settings') {
  if (!ok) throw Object.assign(new Error('Cannot configure restore'),{issue});
}
const object = x => x && typeof x === 'object' && !Array.isArray(x);

export function hookFile(source, home, env = {}) {
  check(sources.includes(source));
  const dir = source === 'codex' ? env.CODEX_HOME : source === 'claude' ? env.CLAUDE_CONFIG_DIR : null;
  if (dir) check(isAbsolute(dir));
  return join(dir || join(home, '.' + source), source === 'claude' ? 'settings.json' : 'hooks.json');
}

export function entryFor(source, exe, platform = process.platform) {
  check(sources.includes(source));
  check(!/[\x00-\x1f\x7f]/.test(exe) && !exe.includes('/AppTranslocation/'),'move');
  const arg = '--hecue-restore=' + source;
  let command;
  if (platform === 'win32') {
    check(!/["%!`$&|<>^]/.test(exe),'move');
    // Windows Electron otherwise redirects inherited pipes to the parent
    // console. Set this only for the command shell that invokes the hook.
    // The .cmd launcher waits for the GUI app and passes its pipes
    // through without interpreting the JSON event as shell input.
    const launcher = win32.join(win32.dirname(exe),'hecue-restore.cmd');
    command = source === 'codex' ? 'set "ELECTRON_NO_ATTACH_CONSOLE=1" && "' + exe + '" ' + arg :
      "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); & '" +
      launcher.replaceAll("'","''") + "' " + source;
  } else {
    command = "'" + exe.replaceAll("'", "'\\''") + "' " + arg;
  }
  const {config} = restoreConfig(source,command);
  const [entry] = Object.values(config.hooks)[0];
  // The client timeout covers starting PowerShell and its console launcher
  // too. Allow for a cold shell without extending the SQLite lock wait.
  if (platform === 'win32' && source !== 'codex') {
    const hook = source === 'cursor' ? entry : entry.hooks[0];
    hook.timeout = 15;
  }
  if (platform === 'win32' && source === 'claude') entry.hooks[0].shell = 'powershell';
  return entry;
}

function load(file) {
  const parent = lstatSync(dirname(file),{throwIfNoEntry:false});
  check(parent?.isDirectory() && !parent.isSymbolicLink(),'client');
  const info = lstatSync(file,{throwIfNoEntry:false});
  if (!info) return null;
  check(info.isFile() && !info.isSymbolicLink() && info.nlink === 1 && info.size <= maxSettingsBytes);
  return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(readFileSync(file));
}

function configure(file, source, entry, previous) {
  const original = load(file);
  const config = original === null ? {} : JSON.parse(original);
  check(object(config));
  const cursor = source === 'cursor';
  const event = cursor ? 'sessionStart' : 'SessionStart';
  if (cursor) {
    if (config.version === undefined) config.version = 1;
    check(config.version === 1);
  }
  if (!Object.hasOwn(config,'hooks')) config.hooks = {};
  check(object(config.hooks));
  const list = Object.hasOwn(config.hooks,event) ? config.hooks[event] : [];
  check(Array.isArray(list));
  const next = list.filter(item => !previous || !isDeepStrictEqual(item,previous));
  if (entry) {
    // An edited command belongs to the user. Never replace it or append a
    // second startup hook which could disclose the same history twice.
    check(!next.some(item => /--hecue-restore=|hecue-restore\.cmd/i.test(JSON.stringify(item))),'conflict');
    next.push(entry);
  } else if (next.length === list.length) return;
  if (isDeepStrictEqual(list,next)) return;
  if (next.length) config.hooks[event] = next;
  else delete config.hooks[event];
  // Formatting and the new entry can push a valid input past the read
  // limit. Never write a configuration that this app cannot reopen.
  const serialized = JSON.stringify(config,null,2) + '\n';
  check(Buffer.byteLength(serialized) <= maxSettingsBytes);
  const temp = file + '.hecue-' + randomUUID();
  try {
    writeFileSync(temp,serialized,{flag:'wx',mode:0o600});
    check(load(file) === original,'conflict');
    renameSync(temp,file);
  } finally { rmSync(temp,{force:true}); }
}

// A hook runs even in unapproved folders. Reject UNC paths before realpath
// can contact a remote share on behalf of the client.
export function localWorkspacePath(path, platform = process.platform) {
  return typeof path === 'string' && !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(path) &&
    (platform === 'win32' ? /^[a-z]:[\\/]/i.test(path) : path.startsWith('/'));
}

function directory(path) {
  check(localWorkspacePath(path));
  const real = realpathSync.native(path);
  check(localWorkspacePath(real) && lstatSync(real).isDirectory());
  return real;
}

const fingerprint = text => createHash('sha256').update(text).digest('hex');

// Resolve the selected chat afresh for the native dialog and the rules list.
// Never persist its text or show another chat's title when the preview is stale.
function reviewed(store, selection) {
  const context = restoreContext(store,selection);
  return context && fingerprint(context.text) === selection.previewKey ? context : null;
}

function selectionFor(store, input) {
  const {source,project,remoteOnly,previewKey} = input;
  const scope = validateSelection(input);
  check(sources.includes(source) && typeof remoteOnly === 'boolean' && typeof project === 'string' &&
    !/[\u202a-\u202e\u2066-\u2069]/.test(project));
  check(store.status().projects.includes(project),scope.sessionId ? 'stale' : 'settings');
  if (scope.device) check(remoteOnly && store.receivedDevices(project).includes(scope.device),'stale');
  const selection = {source,project,...scope};
  if (scope.sessionId) {
    selection.previewKey = previewKey;
    check(reviewed(store,selection),'stale');
  }
  return selection;
}

// An empty file beside the archive lets competing hook processes claim a
// one-time selection atomically without writing to the read-only archive.
// Only an explicit .used marker allows the original rule to resume.
function ticket(store, rule) {
  check(store.archiveDirectory && /^[a-f0-9-]{36}$/.test(rule.id));
  return join(store.archiveDirectory,'restore-' + rule.id);
}

function used(store, rule) {
  return lstatSync(ticket(store,rule) + '.used',{throwIfNoEntry:false})?.isFile();
}

function discard(store, rule) {
  if (!rule.sessionId) return;
  // A cleanup failure leaves only a random, inert filename.
  for (const ext of ['.pending','.used']) {
    try { rmSync(ticket(store,rule) + ext,{force:true}); } catch {}
  }
}

export function enableRestore(store, input) {
  const {folder,file,exe,confirmedRoot} = input;
  const selection = selectionFor(store,input);
  const {source,sessionId} = selection;
  const root = directory(folder);
  // The directory shown in the native confirmation may have been replaced
  // by a link while the user was reviewing it.
  if (confirmedRoot !== undefined) check(root === confirmedRoot,'conflict');
  const rules = read(store);
  const prior = rules.find(r => r.source === source);
  check(!prior || prior.file === file,'conflict');
  const entry = entryFor(source,exe);
  // Queueing a single conversation leaves the existing standing grant in
  // place. Changing the standing grant supersedes any pending selection here.
  const others = rules.filter(r => {
    if (r.source !== source) return true;
    if (r.root === root) return sessionId && !r.sessionId;
    return !r.sessionId || !used(store,r);
  });
  check(others.length < 64);
  const rule = {id:randomUUID(),...selection,root,file,entry};
  if (sessionId) writeFileSync(ticket(store,rule) + '.pending','',{flag:'wx',mode:0o600});
  try {
    configure(file,source,entry,prior?.entry);
    for (const other of others) if (other.source === source) other.entry = entry;
    save(store,[rule,...others]);
  } catch (error) {
    discard(store,rule);
    throw error;
  }
  for (const old of rules) if (!others.includes(old)) discard(store,old);
}

export function disableRestore(store, id) {
  const rules = read(store);
  const target = rules.find(r => r.id === id);
  check(target);
  const next = rules.filter(r => r !== target);
  // Revoke access even when a user or an editor has changed the settings.
  save(store,next);
  discard(store,target);
  if (!next.some(r => r.source === target.source)) {
    try { configure(target.file,target.source,null,target.entry); }
    catch { return 'cleanup'; }
  }
}

export function sessionResponse(store, source, payload) {
  if (!sources.includes(source) || !object(payload)) return null;
  const roots = source === 'cursor' ? payload.workspace_roots : [payload.cwd];
  if (!Array.isArray(roots) || roots.length !== 1) return null;
  let root;
  try { root = directory(roots[0]); } catch { return null; }
  const rules = read(store).filter(r => r.source === source && r.root === root);
  const once = rules.find(r => r.sessionId);
  if (!once || used(store,once)) {
    const rule = rules.find(r => !r.sessionId);
    return rule ? restoreHook(store,source,payload,rule) : null;
  }
  const result = restoreHook(store,source,payload,once);
  const text = result?.additional_context ?? result?.hookSpecificOutput?.additionalContext;
  if (!text || fingerprint(text) !== once.previewKey) return null;
  // Resume events, mismatched workspaces and missing or changed transcripts
  // never consume the selection or fall back to an unrelated thread.
  const path = ticket(store,once);
  try { renameSync(path + '.pending',path + '.used'); }
  catch { return null; }
  return result;
}

export function attachRestore(win, page, store, home, dialog) {
  const contents = win.webContents;
  const visible = () => !win.isDestroyed() && win.isVisible() && contents.getURL() === page;
  let busy = false;
  const status = issue => ({issue,rules:read(store).map(rule => {
    const {id,source,project,root,sessionId} = rule;
    const result = {id,source,project,folder:root,...validateSelection(rule)};
    if (sessionId) {
      const context = reviewed(store,rule);
      result.stale = !context || !lstatSync(ticket(store,rule) + '.pending',{throwIfNoEntry:false})?.isFile();
      if (!result.stale) result.updatedAt = context.updatedAt;
    }
    return result;
  })});
  contents.ipc.handle('hecue:restore',async (event,request) => {
    if (!visible() || busy || event.senderFrame !== contents.mainFrame || !object(request)) return;
    const {action,zh,source,id} = request;
    const t = (en,cn) => zh ? cn : en;
    busy = true;
    try {
      // The hook never edits client settings. Retire spent grants when the
      // dashboard next opens, including an otherwise unused startup hook.
      if (action === 'list') {
        let issue;
        for (const rule of read(store)) {
          if (rule.sessionId && used(store,rule)) issue = disableRestore(store,rule.id) || issue;
        }
        return status(issue);
      }
      const enable = action === 'enable';
      check(enable || action === 'disable');
      let target;
      if (enable) {
        const selection = selectionFor(store,request);
        const file = hookFile(source,home,process.env);
        const pick = await dialog.showOpenDialog(win,{
          title:t('Choose the exact workspace for new chats','选择启动新对话的工作目录'),
          properties:['openDirectory'],
        });
        if (pick.canceled || !visible()) return status();
        const folder = directory(pick.filePaths[0]);
        check(folder !== directory(home) && dirname(folder) !== folder);
        target = {...selection,root:folder,file};
      } else target = read(store).find(r=>r.id===id);
      check(target);
      const once = Boolean(target.sessionId);
      const scope = target.localOnly ? t('Local messages only.','仅限本机消息。') :
        target.device ? t('Received from device ','接收自设备 ') + target.device :
        target.remoteOnly ? t('Received messages only.','仅恢复从其他设备收到的消息。') :
        t('Local and received messages.','包括本地和从其他设备收到的消息。');
      const detail = [target.source,target.project,target.root,target.file,'',scope];
      if (once) {
        const context = reviewed(store,target);
        if (enable) check(context,'stale');
        detail.push(t('Conversation ','会话 ') + target.sessionId.slice(0,12));
        if (context) detail.push([context.source,context.device,
          new Date(context.updatedAt).toLocaleString(zh ? 'zh-CN' : 'en')].join(' · '));
      }
      if (enable) {
        detail.push(t('A startup hook will share excerpts with this AI client and possibly its model provider.',
          '启动钩子会将片段发给该 AI 工具，模型服务商也可能收到。'));
        detail.push(once
          ? t('Use this selection for the next new chat here, replacing any pending choice. Then the previous rule resumes. If the preview changes, reselect or cancel it.',
            '仅本目录的下一次新会话使用所选内容，替换此前的待用会话，之后恢复原规则。预览内容变化后需重新选择或取消。')
          : t('This replaces the existing rule and any pending selection for this folder and client.',
            '这会替换此工具在本目录的旧规则和待用会话。'));
      } else {
        detail.push(once ? t('Any previous rule resumes.','移除后将恢复原规则。') :
          t('Previously shared excerpts and any separate one-time selection remain.',
            '已分享的片段及单独设置的待用会话会保留。'));
      }
      const {response} = await dialog.showMessageBox(win,{
        message:once ? (enable ? t('Use this conversation once?','下一次新会话使用这段对话？') :
          t('Cancel this selection?','取消待用会话？')) :
          enable ? t('Enable automatic context for this folder?','为这个目录开启自动恢复？') :
          t('Disable automatic context for this folder?','关闭这个目录的自动恢复？'),
        detail:detail.join('\n'), defaultId:0,cancelId:0,
        buttons:[t('Cancel','取消'),once ? (enable?t('Use once','使用一次'):t('Remove','移除')) :
          enable?t('Enable','开启'):t('Disable','关闭')],
      });
      if (response !== 1 || !visible()) return status();
      if (!enable) return status(disableRestore(store,id));
      enableRestore(store,{...target,folder:target.root,exe:process.execPath,confirmedRoot:target.root});
      return status(once ? 'queued' : 'enabled');
    } catch (error) { return status(error.issue || 'settings'); }
    finally { busy = false; }
  });
}
