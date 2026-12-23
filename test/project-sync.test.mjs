import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { createManagement } from '../src/management.mjs';
import { openStore } from '../src/store.mjs';

const repo = 'atlas/trails';
const custom = 'Field notes';
const json = row => JSON.stringify(row) + '\n';
const prompt = (id, message) => json({ type:'event_msg', payload:{ id, type:'user_message', message } });
const meta = (id, cwd, repository_url) => json({ type:'session_meta', payload:{ id, cwd, git:{ repository_url } } });
const mac = '/Users/private-laptop/Work/coastal-checkout';
const windows = 'C:\\Users\\private-desktop\\Dev\\inland-checkout';
const ssh = 'git@github.com:atlas/trails.git';
const https = 'https://fixture-login:fixture-credential@github.com/atlas/trails.git';

// Only the project label belongs in a public response or a synced event.
function checked(data) {
  assert.doesNotMatch(JSON.stringify(data),
    /hecue-policy-|private-laptop|private-desktop|coastal-checkout|inland-checkout|fixture-login|fixture-credential|github\.com|repository_url|"cwd"/i);
  return data;
}

function device(t, name) {
  const home = mkdtempSync(join(tmpdir(), 'hecue-policy-'));
  const store = openStore(join(home, 'archive.sqlite'));
  store.set('device', name);
  const api = createManagement(store, { home, pairing:{ address:'127.0.0.1', bridge:null } });
  t.after(() => {
    api.close();
    store.close();
    rmSync(home, { recursive:true, force:true });
  });
  function write(path, text) {
    const file = join(home, path);
    mkdirSync(dirname(file), { recursive:true });
    writeFileSync(file, text);
    return file;
  }
  function save(source, filename, project, basis) {
    const { files } = checked(api.discover()).sources.find(item => item.source === source);
    const { id } = files.find(file => file.name === filename);
    const preview = checked(api.post('/api/setup/preview', { id }));
    assert.equal(preview.project, project);
    assert.equal(preview.basis, basis);
    return checked(api.post('/api/setup/import', { id, previewId:preview.previewId }));
  }
  const enable = source => checked(api.post('/api/capture/enable', { source }));
  const policy = input => checked(api.post('/api/projects/policy', input));
  return { api, store, write, save, enable, policy };
}

async function until(description, ready) {
  const deadline = Date.now() + 8000;
  while (!ready()) {
    assert.ok(Date.now() < deadline, 'Timed out waiting for ' + description);
    await sleep(25);
  }
}

test('repository identity survives pairing and local project preferences keep both projects in sync', async t => {
  const a = device(t, 'Laptop'), b = device(t, 'Desktop');
  const peers = [a, b];
  for (const { api } of peers) assert.equal(checked(api.status()).projectPolicy.mode, 'auto');

  // The same visible event has different checkout metadata on each computer.
  const first = prompt('first', 'Choose the coastal route');
  const left = a.write('.codex/sessions/main.jsonl', meta('shared', mac, ssh) + first);
  const right = b.write('.codex/sessions/main.jsonl', meta('shared', windows, https) + first);
  const other = a.write('.codex/sessions/other.jsonl', meta('other', mac, ssh) + prompt('plan', 'Pack the map'));
  const claude = text => json({ type:'user', cwd:mac, sessionId:'guide', message:{ content:text } });
  const guide = a.write('.claude/projects/private-laptop/guide.jsonl', claude('Find the campsite'));
  const cursor = text => json({ role:'user', cwd:windows, content:text });
  const notes = a.write('.cursor/projects/private-desktop/agent-transcripts/notes.jsonl', cursor('Before opt-in'));

  const original = a.save('codex', 'main.jsonl', repo, 'repository');
  assert.equal(original.imported, 1);
  const invite = await a.api.post('/api/pair/host', {});
  assert.equal(invite.state, 'hosting');
  await b.api.post('/api/pair/join', { code:invite.code });
  await until('both verification screens', () => peers.every(({api}) => api.pair().state === 'verify'));
  const { verification } = a.api.pair();
  assert.equal(b.api.pair().verification, verification);
  for (const { api } of peers) await api.post('/api/pair/confirm', { verification });
  await until('first received message', () => b.store.sessions({ project:repo, q:'coastal' }).total);
  const copy = b.save('codex', 'main.jsonl', repo, 'repository');
  assert.equal(copy.imported, 0);
  assert.equal(copy.sessionId, original.sessionId);

  a.enable('codex');
  b.enable('codex');
  appendFileSync(left, prompt('next', 'Check the tide'));
  await until('automatic repository capture', () => b.store.sessions({ id:original.sessionId, q:'tide' }).total);
  const history = a.store.known();
  assert.equal(history.size, 2);

  // An existing capture rule and newly enabled tools must use the same local
  // preference. The other computer continues to identify its own repository.
  const change = a.policy({ mode:'custom', project:custom });
  assert.equal(change.projectPolicy.mode, 'custom');
  assert.equal(change.projectPolicy.project, custom);
  assert.ok(change.capture.rules.some(rule => rule.source === 'codex'));
  assert.equal(a.save('codex', 'other.jsonl', custom, 'custom').imported, 1);
  assert.equal(a.save('claude', 'guide.jsonl', custom, 'custom').imported, 1);
  a.enable('claude');
  a.enable('cursor');
  appendFileSync(other, prompt('followup', 'Bring a compass'));
  appendFileSync(guide, claude('Locate drinking water'));
  appendFileSync(notes, cursor('Inspect the bridge'));
  appendFileSync(right, prompt('return', 'Plan the return'));
  await until('two-way capture and receipts', () => peers.every(({store}) => {
    const { messages, sync } = store.status();
    return messages >= 8 && !sync.pending;
  }));

  assert.equal(checked(a.api.status()).projectPolicy.project, custom);
  assert.equal(checked(b.api.status()).projectPolicy.mode, 'auto');
  assert.deepEqual(a.store.known(), b.store.known());
  for (const { store } of peers) {
    const events = checked([...store.known()].map(id => store.directEvent(id)));
    assert.equal(events.length, 8);
    for (const id of history) assert.equal(store.directEvent(id).project, repo);
    assert.equal(store.sessions({ project:repo, id:original.sessionId, q:'return' }).total, 1);
    assert.equal(store.sessions({ project:custom }).total, 3);
    for (const [source, q] of [['codex','compass'], ['claude','water'], ['cursor','bridge']]) {
      assert.equal(store.sessions({ source, project:custom, q }).total, 1);
    }
    assert.equal(store.sessions({ q:'Before opt-in' }).total, 0);
    checked([store.status(), store.sessions()]);
  }
  const beforeReset = a.store.known();
  assert.equal(a.policy({ mode:'auto' }).projectPolicy.mode, 'auto');
  assert.deepEqual(a.store.known(), beforeReset);
});
