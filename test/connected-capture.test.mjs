import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { createManagement } from '../src/management.mjs';
import { openStore } from '../src/store.mjs';

const project = 'Travel';
const json = row => JSON.stringify(row) + '\n';
const event = (type, message) => json({ type:'event_msg', payload:{ type, message } });

function device(t, name) {
  const home = mkdtempSync(join(tmpdir(), 'hecue-connected-'));
  const store = openStore(join(home, 'archive.sqlite'));
  store.set('device', name);
  const api = createManagement(store, { home, pairing:{ address:'127.0.0.1', bridge:null } });
  t.after(() => {
    api.close();
    store.close();
    rmSync(home, { recursive:true, force:true });
  });
  function write(path, contents) {
    const file = join(home, path);
    mkdirSync(dirname(file), { recursive:true });
    writeFileSync(file, contents);
    return file;
  }
  function preview(source, name) {
    const { files } = api.discover().sources.find(item => item.source === source);
    const { id } = files.find(file => file.name === name);
    return { id, project, ...api.post('/api/setup/preview', { id, project }) };
  }
  return { store, api, write, preview };
}

async function until(description, ready) {
  const deadline = Date.now() + 8000;
  while (!ready()) {
    assert.ok(Date.now() < deadline, 'Timed out waiting for ' + description);
    await sleep(25);
  }
}

test('empty paired archives exchange only imported history and newly opted-in turns in both directions', async t => {
  const a = device(t, 'Laptop'), b = device(t, 'Desktop');
  const main = a.write('.codex/sessions/rollout-main.jsonl',
    json({ type:'session_meta', payload:{ id:'main' } }) + event('user_message', 'Plan a coastal route'));
  const child = a.write('.codex/sessions/rollout-child.jsonl',
    json({ type:'session_meta', payload:{ id:'child', source:{ subagent:{} } } }) +
    event('user_message', 'Private delegated instructions'));
  b.write('.claude/projects/trip/notes.jsonl', json({ type:'user', message:{ content:'Book a ferry' } }));

  const peers = [a, b];
  const invite = await a.api.post('/api/pair/host', {});
  assert.equal(invite.state, 'hosting');
  await b.api.post('/api/pair/join', { code:invite.code });
  await until('verification', () => peers.every(({api}) => api.pair().state === 'verify'));
  const { verification } = a.api.pair();
  assert.equal(b.api.pair().verification, verification);
  for (const { api } of peers) await api.post('/api/pair/confirm', { verification });
  await until('both empty receipts', () => peers.every(({api}) => api.pair().lastSync));
  for (const { api, store } of peers) {
    await assert.rejects(api.post('/api/pair/confirm', { verification }));
    const { state, mode, sent, received } = api.pair();
    assert.equal(api.pair().exchanged, true);
    assert.deepEqual([state, mode, sent, received], ['connected', 'direct', 0, 0]);
    assert.equal(store.status().messages, 0);
    assert.deepEqual(api.status().capture.rules, []);
  }

  const skipped = a.preview('codex', 'rollout-child.jsonl');
  assert.equal(skipped.messages, 0);
  assert.equal(skipped.sample, '');
  const visible = a.preview('codex', 'rollout-main.jsonl');
  assert.equal(visible.messages, 1);
  assert.equal(a.store.status().messages, 0);
  const { imported, sessionId } = a.api.post('/api/setup/import', visible);
  assert.equal(imported, 1);
  await until('searchable manual import', () => b.store.sessions({ q:'coastal', id:sessionId }).total);
  assert.equal(b.store.status().messages, 1);

  a.api.post('/api/capture/enable', { source:'codex', project });
  appendFileSync(child, event('user_message', 'Private follow-up'));
  appendFileSync(main, event('user_message', 'Where is the lighthouse?') + event('agent_message', 'Near the harbor'));
  const reverse = b.preview('claude', 'notes.jsonl');
  assert.equal(b.api.post('/api/setup/import', reverse).imported, 1);
  await until('live capture and reverse import', () =>
    b.store.sessions({ q:'harbor' }).total && a.store.sessions({ q:'ferry' }).total &&
    peers.every(({store}) => !store.status().sync.pending));
  assert.equal(a.api.status().capture.rules[0].captured, 2);
  assert.deepEqual(b.store.conversation(sessionId).messages.map(m => [m.role, m.text, m.syncState]), [
    ['user', 'Plan a coastal route', 'received'],
    ['user', 'Where is the lighthouse?', 'received'],
    ['assistant', 'Near the harbor', 'received'],
  ]);
  assert.equal(a.store.status().messages, 4);
  assert.deepEqual(a.store.known(), b.store.known());
});
