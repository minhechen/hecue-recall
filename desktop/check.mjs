// Only loaded by --hecue-smoke in a hidden window using a newly created home.
import { mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { eventFor, openStore } from '../src/store.mjs';
import { createPairing } from '../src/pairing.mjs';
import { enableRestore } from './restore.mjs';
import { languages } from '../src/i18n.mjs';

// Exercise the bundled bridge UI without ever dialing its displayed hostname.
const testBridge = process.env.HECUE_TEST_BRIDGE;
const freeBridge = 'wss://smoke.test.workers.dev';
let attempts = 0;
class LocalWebSocket {
  constructor(url) {
    attempts++;
    const { origin, pathname } = new URL(url);
    if (origin !== freeBridge) throw new Error('Unexpected bridge');
    // Fail the first join after returning to the renderer, as a real DNS
    // failure would. Retrying must reuse the scanned invitation.
    if (attempts === 2) return new WebSocket(testBridge + '/missing');
    return new WebSocket(testBridge + pathname);
  }
}
if (testBridge && !/^ws:\/\/127\.0\.0\.1:\d{1,5}$/.test(testBridge)) throw new Error('Local test bridge required');
export const pairing = {
  address:'127.0.0.1',
  ...(testBridge ? { freeBridge, WebSocketClient:LocalWebSocket } : { bridge:null }),
};

// Never read or change the user's OS login settings during smoke tests.
let enabled = false;
export const login = {
  setLoginItemSettings({ openAtLogin }) { enabled = openAtLogin; },
  getLoginItemSettings() {
    return { openAtLogin: enabled, launchItems: enabled ? [{ name: 'Hecue', scope: 'user', enabled }] : [] };
  },
};

export function prepare(home) {
  const dir = join(home, '.codex', 'sessions', '2026', '12', '16');
  mkdirSync(dir, { recursive: true });
  const thread = '01810000-1111-7333-8444-555555555555';
  const main = join(dir, 'rollout-desktop-' + thread + '.jsonl');
  writeFileSync(main, JSON.stringify({
    type:'session_meta', payload:{ id:thread, cwd:'/demo/renamed-clone', git:{ repository_url:'git@github.com:Example/Trails.git' } },
  }) + '\n' + JSON.stringify({
    type: 'event_msg', payload: { type: 'user_message', message: 'Hecue Recall desktop smoke' },
  }));
  utimesSync(main, 1000, 1000);
  writeFileSync(join(dir, 'rollout-child.jsonl'), JSON.stringify({
    type:'session_meta', payload:{ source:{ subagent:{} }, parent_thread_id:thread },
  }));
}

async function until(ready) {
  for (let i = 0; i < 200; i++) {
    if (await ready()) return;
    await sleep(50);
  }
  throw new Error('Desktop check timed out');
}

// Run inside the hidden, sandboxed renderer with a generated invitation.
async function scanFixture(qr) {
  if (document.querySelector('#setup').hidden) {
    document.querySelector('#quick-actions .connect-action').click();
    document.querySelector('#join-pair').click();
  } else document.querySelector('#quick-join').click();
  const image = new Image();
  image.src = qr;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 320;
  canvas.getContext('2d').drawImage(image, 0, 0, 320, 320);
  const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const transfer = new DataTransfer();
  transfer.items.add(new File([png], 'fixture.png', { type: 'image/png' }));
  const input = document.querySelector('#qr-file');
  input.files = transfer.files;
  input.dispatchEvent(new Event('change'));
}

function selectFreeBridge(host) {
  const $ = selector => document.querySelector(selector);
  if ($('#bridge-choice').hidden || !$('#bridge-own').checked || $('#worker-field').hidden ||
      $('#worker').value || $('#shared-option').hidden || $('#free-address').textContent !== host) {
    throw new Error('Expected self-hosted bridge by default');
  }
  $('#use-internet').click();
  if ($('#pair-error').hidden || document.activeElement !== $('#worker')) throw new Error('Missing address accepted');
  $('#worker').value = 'https://invalid.example/path';
  $('#use-internet').click();
}

export async function check(win, store, home, startup, reopen) {
  const mark = stage => writeFileSync(join(home, 'progress'), stage);
  const run = script => win.webContents.executeJavaScript(script);
  mark('renderer');
  await until(() => run("!location.hash && typeof require === 'undefined' && document.querySelector('#file').value !== ''"));
  if (!await run("document.title.includes('Hecue Recall')")) throw new Error('Missing Hecue Recall title');
  mark('startup preload');
  await until(() => run("document.querySelectorAll('.start-at-login:enabled:not(:checked)').length === 2"));
  await until(() => run("document.querySelectorAll('.open-drive').length === 2 && !document.querySelector('#drive-dialog').open"));
  mark('language picker');
  const initial = await run('document.documentElement.lang');
  for (const code of Object.keys(languages)) {
    await run(`document.querySelector('#language').click();
      document.querySelector('#language-list [lang="${code}"]').click()`);
    await until(() => run("!document.querySelector('#language').disabled"));
    const matches = await run(`(() => {
      const code = document.documentElement.lang;
      const data = JSON.parse(document.getElementById('hecue-languages').textContent);
      const count = document.querySelector('#filter-list .tail');
      const label = count.previousElementSibling;
      return document.getElementById('preview-file').textContent === data.app[code].previewFile &&
        count.scrollWidth <= count.clientWidth && label.scrollWidth <= label.clientWidth &&
        document.getElementById('search').placeholder === data.app[code].search &&
        document.querySelector('.open-drive').textContent === data.desktop[code].driveTitle &&
        document.querySelector('.start-at-login').parentElement.textContent === data.desktop[code].startupLabel &&
        !document.querySelector('#languages').open && code;
    })()`);
    if (matches !== code || store.setting('uiLanguage') !== code) throw new Error('Language did not update');
  }
  const savedLanguage = initial === 'ja' ? 'de' : 'ja';
  await run(`document.querySelector('#language').click();
    document.querySelector('#language-list [lang="${savedLanguage}"]').click()`);
  await until(() => run("!document.querySelector('#language').disabled"));
  mark('first run pairing');
  await until(() => run("!document.querySelector('#quick-join').disabled && document.querySelector('#quick-join').checkVisibility()"));
  await run("document.querySelector('#quick-join').click()");
  await until(() => run("document.querySelector('#pair-dialog').open && document.querySelector('#pair-steps').checkVisibility() && document.querySelector('#choose-image').checkVisibility()"));
  await run("document.querySelector('#close-pair').click()");
  await until(() => run("!document.querySelector('#pair-dialog').open"));
  async function importChat() {
    mark('subagent preview');
    await run("document.querySelector('#preview-file').click()");
    await until(() => run("document.querySelector('#select-parent').checkVisibility()"));
    await run("document.querySelector('#select-parent').click()");
    if (!await run("document.querySelector('#preview-file').checkVisibility() && document.querySelector('#import-file').hidden")) {
      throw new Error('Selecting a parent must require its own preview');
    }
    mark('preview');
    await run("document.querySelector('#preview-file').click()");
    await until(() => run("!document.querySelector('#import-file').hidden && document.querySelector('#preview-project').textContent === 'example/trails'"));
    if (await run("document.querySelector('#project-name').checkVisibility()")) throw new Error('Unexpected manual project field');
    mark('project override');
    await run("document.querySelector('#override-project').click()");
    if (!await run("document.querySelector('#project-name').checkVisibility() && document.querySelector('#import-file').hidden")) {
      throw new Error('Overriding a project must require another preview');
    }
    await run("document.querySelector('#project-name').value = 'One import'; document.querySelector('#preview-file').click()");
    await until(() => run("document.querySelector('#preview-project').textContent === 'One import'"));
    await run("document.querySelector('#override-project').click(); document.querySelector('#preview-file').click()");
    await until(() => run("document.querySelector('#preview-project').textContent === 'example/trails'"));
    mark('import');
    await run("document.querySelector('#import-file').click()");
    await until(() => store.sessions({ q:'desktop', project:'example/trails' }).total === 1);
    await until(() => run("!document.querySelector('#quick-actions').hidden"));
  }
  // Cover both orders, including a successful first exchange of empty archives.
  if (testBridge) await importChat();
  mark('QR pairing');
  const other = openStore(':memory:');
  const peer = createPairing(other, pairing);
  try {
    await peer.action('host', testBridge ? { mode:'internet', provider:'free' } : { mode:'direct' });
    await until(() => peer.status().state === 'hosting');
    await run('(' + scanFixture.toString() + ')(' + JSON.stringify(peer.status().qr) + ')');
    if (testBridge) {
      mark('Internet bridge selection');
      await until(() => run("!document.querySelector('#pair-internet').hidden"));
      await run('(' + selectFreeBridge.toString() + ')(' + JSON.stringify(new URL(freeBridge).host) + ')');
      await until(() => run(`!document.querySelector('#pair-internet').hidden &&
        !document.querySelector('#pair-error').hidden && document.activeElement === document.querySelector('#worker')`));
      await run("document.querySelector('#bridge-free').click()");
      await until(() => run(`document.querySelector('#bridge-free').checked &&
        document.querySelector('#worker-field').hidden && document.querySelector('#pair-error').hidden`));
      mark('Internet consent');
      if (attempts !== 1 || peer.status().state !== 'hosting') throw new Error('Unexpected connection before consent');
      await run("document.querySelector('#use-internet').click()");
      mark('Internet retry');
      await until(() => attempts === 2 && run(`!document.querySelector('#pair-internet').hidden &&
        !document.querySelector('#pair-error').hidden && document.querySelector('#bridge-free').checked &&
        !document.querySelector('#use-internet').disabled`));
      await run("document.querySelector('#use-internet').click()");
    }
    await until(() => peer.status().state === 'verify' && run("!document.querySelector('#confirm-pair').hidden"));
    const { verification } = peer.status();
    const code = await run("document.querySelector('#verify-code').textContent");
    if (!verification || verification !== code) throw new Error('Verification failed');
    mark('sync');
    await peer.action('confirm', { verification });
    await run("document.querySelector('#confirm-pair').click()");
    await until(() => peer.status().state === 'connected' && peer.status().lastSync && store.status().lastSync);
    if (!testBridge) {
      mark('empty archive');
      await until(() => run("document.querySelector('#pair-empty').checkVisibility()"));
      await run("document.querySelector('#finish-pair').click()");
      await until(() => run("document.querySelector('#setup-exchange').checkVisibility() && document.querySelector('#setup-exchange').dataset.state === 'ok' && document.querySelector('#setup-guidance').textContent.length > 0"));
      if (store.status().messages || other.status().messages) throw new Error('Pairing imported a transcript');
      await importChat();
    }
    await until(() => other.sessions({ q:'desktop', project:'example/trails' }).total === 1);
    if (testBridge) {
      mark('Linked bridge');
      await until(() => run("!document.querySelector('#pair-linked').hidden && !document.querySelector('#link-bridge').hidden"));
      const host = await run("document.querySelector('#link-bridge bdi').textContent");
      if (host !== new URL(freeBridge).host) throw new Error('Incorrect linked bridge');
      await run("document.querySelector('#finish-pair').click()");
    }
    mark('combined project');
    await run("document.querySelector('#quick-actions .capture-action').click(); document.querySelector('#capture-policy').click()");
    await until(() => run("document.querySelector('#project-dialog').open && document.querySelector('#policy-auto').checked"));
    await run("document.querySelector('#policy-custom').click(); document.querySelector('#policy-name').value = 'Notebook'; document.querySelector('#save-policy').click()");
    await until(() => run("!document.querySelector('#project-dialog').open && document.querySelector('#capture-policy-current').textContent === 'Notebook'"));
    await run("document.querySelector('#capture-dialog .primary.dismiss').click()");
    await until(() => run("document.querySelector('#combined-project')?.textContent.includes('Notebook')"));
    mark('background sync');
    if (!startup(true).enabled) throw new Error('Failed to enable mock login');
    win.destroy();
    other.add([{ session: 'test', text: 'Background message · 灯塔', role: 'user', nativeId: 'mock' }],
      { source: 'codex', project: 'Smoke' });
    await until(() => store.sessions({ q: 'background' }).total === 1);
    mark('reopen');
    win = await reopen();
    await until(() => run("document.querySelectorAll('.start-at-login:enabled:checked').length === 2"));
    await until(() => run(`document.documentElement.lang === '${savedLanguage}'`));
    await until(() => run("document.querySelector('#combined-project .tail')?.textContent === '2' && document.querySelector('#combined-project').textContent.includes('Notebook')"));
    mark('new arrival');
    await until(() => run("document.querySelector('#sync-live').checkVisibility() && document.querySelector('#latest-received').checkVisibility()"));
    await run("document.querySelector('#latest-received').click()");
    await until(() => run("document.querySelector('.thread article.arrival')?.textContent.includes('Background message')"));
    mark('device name');
    if (await run("document.querySelector('.session.selected .session-origin bdi')?.textContent") !== other.setting('device')) {
      throw new Error('Missing conversation origin');
    }
    await run(`document.querySelector('#open-sync').click();
      document.querySelector('#device-name').value = 'Studio Mac';
      document.querySelector('#device-name').dispatchEvent(new Event('input'));
      document.querySelector('#save-device-name').click()`);
    await until(() => store.setting('device') === 'Studio Mac' && run("!document.querySelector('#device-name').disabled"));
    await run("document.querySelector('#sync-dialog').close()");
    store.add([{session:'change',role:'user',text:'Correction on desktop',nativeId:'local'}],
      {source:'cursor',project:'Smoke'});
    mark('explicit chat');
    await run("document.querySelector('#restore-this').click()");
    await until(() => run(`document.querySelector('#restore-panel').dataset.previewKey?.length === 64 &&
      document.querySelector('#restore-scope').value === 'device' &&
      document.querySelector('#restore-session').value.length === 64 &&
      document.querySelector('#restore-text').textContent.includes('Background message') &&
      !document.querySelector('#restore-warning').hidden`));
    await run("document.querySelector('#compare-newer').click()");
    await until(() => run(`document.querySelector('#newer-text').textContent.includes('Correction on desktop') &&
      !document.querySelector('#restore-text').textContent.includes('Correction on desktop')`));
    if (!await run(`getComputedStyle(document.querySelector('#restore-text')).color ===
      getComputedStyle(document.querySelector('#restore-panel')).color &&
      document.querySelector('#restore-decision p').textContent !== document.querySelector('[data-text="compareHint"]').textContent`)) {
      throw new Error('Unreadable or mislabeled comparison');
    }
    await run("document.querySelector('#keep-choice').click(); document.querySelector('#compare-newer').click()");
    await until(() => run("!document.querySelector('#restore-decision').hidden"));
    await run("document.querySelector('#use-newer').click()");
    await until(() => run(`document.querySelector('#restore-scope').value === 'local' &&
      document.querySelector('#restore-text').textContent.includes('Correction on desktop') &&
      document.querySelector('#restore-config').textContent.includes('--local-only') &&
      document.querySelector('#restore-config').textContent.includes('--session=')`));
    await run("document.querySelector('#restore-panel').close()");
    await until(() => run("!document.querySelector('#restore-text').textContent"));
    mark('restore preview');
    await run("document.querySelector('#open-restore').click()");
    await until(() => run("document.querySelector('#restore-panel').open && !document.querySelector('#preview-restore').disabled"));
    if (!await run("document.querySelector('#restore-project').value === 'Smoke'")) throw new Error('Wrong restore project');
    await run(`document.querySelector('#restore-tool').value = 'claude';
      document.querySelector('#preview-restore').click()`);
    await until(() => run(`document.querySelector('#restore-scope').value === 'remote' &&
      document.querySelector('#restore-text').textContent.includes('Background message') &&
      document.querySelector('#restore-config').textContent.includes('hecue-recall restore claude')`));
    await run(`document.querySelector('#restore-scope').value = 'device';
      document.querySelector('#restore-scope').dispatchEvent(new Event('change'))`);
    if (!await run("document.querySelector('#restore-result').hidden && !document.querySelector('#restore-text').textContent")) {
      throw new Error('Stale restore preview');
    }
    mark('device filter');
    await until(() => run("document.querySelector('#restore-device').options.length === 2"));
    await run(`document.querySelector('#restore-device').selectedIndex = 1;
      document.querySelector('#restore-device').dispatchEvent(new Event('change'))`);
    await until(() => run("!document.querySelector('#preview-restore').disabled"));
    await run("document.querySelector('#preview-restore').click()");
    await until(() => run(`document.querySelector('#restore-config').textContent.includes('--device64=') &&
      document.querySelector('#restore-text').textContent.includes('Background message')`));
    mark('switch sender');
    const sender = other.setting('device');
    store.insert(eventFor({session:'test',role:'user',text:'Revision from a third computer'},
      {source:'codex',project:'Smoke',device:'Travel PC'}));
    await run("document.querySelector('#restore-panel').close()");
    await until(() => run("!document.querySelector('#restore-text').textContent"));
    await run(`Array.from(document.querySelectorAll('#filter-list button')).find(b => b.title === ${JSON.stringify(sender)}).click()`);
    await until(() => run("document.querySelectorAll('.session').length === 1 && !!document.querySelector('#restore-this')"));
    await run("document.querySelector('#restore-this').click()");
    await until(() => run(`document.querySelector('#restore-scope').value === 'device' &&
      document.querySelector('#restore-text').textContent.includes('Background message') &&
      !document.querySelector('#restore-text').textContent.includes('Revision from') &&
      document.querySelector('#newer-origin').textContent.includes('Travel PC')`));
    await run("document.querySelector('#compare-newer').click()");
    await until(() => run(`document.querySelector('#newer-text').textContent.includes('Revision from') &&
      !document.querySelector('#newer-text').textContent.includes('Background message')`));
    await run("document.querySelector('#use-newer').click()");
    await until(() => run(`document.querySelector('#restore-device').value === 'Travel PC' &&
      document.querySelector('#restore-text').textContent.includes('Revision from') &&
      !document.querySelector('#restore-text').textContent.includes('Background message')`));
    // The follow-up invocation must use this exact archive and a real rule.
    const sessionId = await run("document.querySelector('#restore-session').value");
    const previewKey = await run("document.querySelector('#restore-panel').dataset.previewKey");
    for (const source of ['codex','claude','cursor']) {
      mkdirSync(join(home,'.'+source), {recursive:true});
      const rule = {source,project:'Smoke',remoteOnly:true,folder:home,
        exe:process.execPath,file:join(home,'.'+source,source === 'claude' ? 'settings.json' : 'hooks.json')};
      enableRestore(store,{...rule,device:sender});
      enableRestore(store,{...rule,device:'Travel PC',sessionId,previewKey});
    }
    if (startup(false).enabled !== false) throw new Error('Failed to disable mock login');
    mark('passed');
  } finally {
    peer.close();
    other.close();
  }
}
