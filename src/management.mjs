import { createHash, randomUUID } from 'node:crypto';
import { validDeviceLabel } from './store.mjs';
import { createSetup } from './setup.mjs';
import { createPairing } from './pairing.mjs';
import { createAutoCapture } from './auto-capture.mjs';
import { restoreContext, restoreMarkers, restoreSince, validateSelection } from './restore.mjs';
import { restoreCommand } from './restore-command.mjs';
import { savedPolicy, savePolicy } from './project-policy.mjs';
import { languages } from './i18n.mjs';

function fail(code) {
  throw Object.assign(new Error(code), { code });
}

// Keep discovery tokens, transcript previews and one-time deletion plans in
// memory, local to this setup process. No route accepts a filesystem path.
export function createManagement(store, options) {
  const setup = createSetup(store, options);
  const capture = createAutoCapture(store,options);
  const pairing = createPairing(store,options?.pairing);
  const plans = new Map();

  function projectStatus() {
    const policy = savedPolicy(store);
    const status = capture.status(policy);
    const projectPolicy = policy ?? { mode:'auto', ...(status.rules.some(rule => rule.legacy) && { legacy:true }) };
    return { projectPolicy, capture:status };
  }

  function preview(selector) {
    const { fingerprint, sessions, messages } = store.previewDeletion(selector);
    if (selector.id && !messages) fail('STALE');
    const previewId = randomUUID();
    if (plans.size >= 12) plans.delete(plans.keys().next().value);
    plans.set(previewId, { selector, fingerprint, expires: Date.now() + 300000 });
    return { previewId, sessions, messages };
  }

  function commit({ previewId, days }, retention) {
    const plan = plans.get(previewId);
    plans.delete(previewId);
    if (!plan || plan.expires <= Date.now()) fail('STALE');
    if (retention && (!Number.isInteger(days) || days !== plan.selector.days)) fail('INVALID');
    return store.deleteSelection(plan.selector, plan.fingerprint, retention);
  }

  function post(path, body) {
    if (!body || Array.isArray(body) || typeof body !== 'object') fail('INVALID');
    if (path.startsWith('/api/pair/')) return pairing.action(path.slice('/api/pair/'.length), body);
    switch (path) {
      case '/api/preferences/language': {
        const { language } = body;
        if (typeof language !== 'string' || !Object.hasOwn(languages,language)) fail('INVALID');
        store.set('uiLanguage',language);
        options?.onLanguageChange?.(language);
        return { language };
      }
      case '/api/restore/options': {
        const { project, offset = 0, namesOnly = false } = body;
        const { remoteOnly, localOnly, device } = validateSelection(body);
        if (typeof project !== 'string' || !project.trim() || project.length > 128 ||
            !Number.isSafeInteger(offset) || offset < 0 || typeof namesOnly !== 'boolean') fail('INVALID');
        const devices = store.receivedDevices(project);
        if (namesOnly) return { devices };
        const now = Date.now();
        const page = store.sessions({ project, device, offset, limit:40 }, {
          provenance:true, local:remoteOnly ? false : localOnly ? true : undefined,
          since:restoreSince(store,now), until:new Date(now).toISOString(), skip:restoreMarkers,
        });
        // A session title can be the first message from a different device.
        // Only use the excerpt matching the selected scope in the picker.
        return { devices, total:page.total,
          sessions:page.sessions.map(({id,source,device,matchedAt,snippet}) =>
            ({id,source,device,at:matchedAt,snippet:snippet.slice(0,100)})) };
      }
      case '/api/restore/preview': {
        const { source, project } = body;
        const selection = validateSelection(body);
        const hook = restoreCommand(source,project,selection.remoteOnly,selection);
        const context = restoreContext(store,{project,...selection});
        const result = { hook, context };
        if (!context) return result;
        result.previewKey = createHash('sha256').update(context.text).digest('hex');
        // Compare timestamps locally. Never append another thread (or even
        // its metadata) to the clipboard, generated command or startup hook.
        if (body.checkNewer === true && (selection.sessionId || selection.device ||
            selection.remoteOnly || selection.localOnly)) {
          const latest = restoreContext(store,{ project, includeOlder:!!selection.sessionId });
          if (latest && latest.updatedAt > context.updatedAt) {
            const { id, source, device, origin, updatedAt } = latest;
            result.newer = { id, source, device, origin, updatedAt };
          }
        }
        return result;
      }
      case '/api/capture/enable': return capture.enable(body);
      case '/api/capture/disable': return capture.disable(body);
      case '/api/device/name': {
        const { name, previous } = body;
        if (!validDeviceLabel(name)) fail('INVALID');
        const device = name.trim();
        const current = store.setting('device');
        if (previous !== undefined && previous !== current) fail('STALE');
        if (device === current) return { device };
        // The device label travels with each message. Never rewrite old events
        // or allow a newly chosen name to match a known remote origin.
        const known = store.receivedDevices();
        const peer = pairing.status(false).peer;
        if (peer) known.push(peer);
        if (known.some(label => label.trim().normalize() === device.normalize())) fail('INVALID');
        if (!store.replaceSetting('device',current,device)) fail('STALE');
        return { device };
      }
      case '/api/projects/policy':
        savePolicy(store, body);
        return projectStatus();
      case '/api/setup/preview': return setup.preview(body);
      case '/api/setup/import': return setup.importFile(body);
      case '/api/privacy/preview': return preview(body);
      case '/api/privacy/delete': return commit(body, false);
      case '/api/privacy/retention':
        if (body.days === null) {
          store.disableRetention();
          return { days: null, sessions: 0, messages: 0 };
        }
        return { days: body.days, ...commit(body, true) };
      default: fail('INVALID');
    }
  }
  return {
    discover: setup.discover, post,
    status: () => ({ pair:pairing.status(false), ...projectStatus(), latestReceived:store.latestReceived(),
      uiLanguage:store.setting('uiLanguage') }),
    pair: () => pairing.status(),
    close() { pairing.close(); capture.close(); plans.clear(); },
  };
}
