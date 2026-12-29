import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { createManagement } from '../src/management.mjs';
import { createDashboard } from '../src/server.mjs';
import { eventFor, openStore } from '../src/store.mjs';

const route = '/api/device/name';
const row = text => ({ session:'demo', nativeId:text, role:'user', text });
const options = { source:'codex', project:'Orbit' };

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(),'hecue-device-name-'));
  const store = openStore();
  const manage = createManagement(store,{home,pairing:{address:'127.0.0.1',bridge:null}});
  t.after(() => {
    manage.close();
    store.close();
    rmSync(home,{ recursive:true, force:true });
  });
  return { home,store,manage,rename:(name,previous) => manage.post(route,{ name,previous }) };
}

test('a new name applies to future messages without relabeling or resending history', t => {
  const {store,rename} = fixture(t);
  const original = store.status().device;
  store.add([row('first')],options);
  const [first] = store.outbound();
  store.confirmSynced([first.id]);
  assert.deepEqual(rename('  办公室 Mac  ',original),{ device:'办公室 Mac' });
  assert.equal(store.status().device,'办公室 Mac');
  assert.deepEqual(store.readEvent(first.id),first);
  assert.equal(store.status().sync.pending,0);
  assert.equal(store.add([row('first'),row('second')],options),1);
  assert.equal(store.status().sync.pending,1);
  assert.deepEqual(store.conversation(first.sessionId).messages.map(m=>m.device),[original,'办公室 Mac']);
  assert.throws(() => rename('Outdated edit',original),{ code:'STALE' });
  assert.equal(store.setting('device'),'办公室 Mac');
  assert.deepEqual(rename(original),{ device:original });
});

test('invalid names and known remote labels are rejected even across projects', t => {
  const {store,rename} = fixture(t);
  const original = store.setting('device');
  store.insert(eventFor(row('remote'),{...options,project:'Atlas',device:'Café'}));
  for (const name of [null, 42, ['Home'], '', '  ', '\u200b', ' bad\t', 'a\nb', 'a\0b', '\x7f',
    'A\u2028B', 'A\u202eB', '\ud800', 'a'.repeat(129), ' Café ', 'Cafe\u0301']) {
    assert.throws(() => rename(name),{ code:'INVALID' });
  }
  assert.equal(store.setting('device'),original);
  const maxName = 'A'.repeat(128);
  assert.deepEqual(rename(maxName),{ device:maxName });
  assert.deepEqual(rename(maxName),{ device:maxName });
});

test('an import reviewed under the old name needs a fresh preview', t => {
  const {store,manage,home,rename} = fixture(t);
  const root = join(home,'.codex','sessions');
  mkdirSync(root,{recursive:true});
  writeFileSync(join(root,'rollout-1.jsonl'),JSON.stringify({
    type:'event_msg',payload:{ type:'user_message', message:'A synthetic question' },
  })+'\n');
  const [{id}] = manage.discover().sources.find(s=>s.source==='codex').files;
  const preview = () => manage.post('/api/setup/preview',{id}).previewId;
  const save = previewId => manage.post('/api/setup/import',{id,previewId});
  const old = preview();
  rename('Home');
  assert.throws(() => save(old),{code:'STALE'});
  assert.equal(store.status().messages,0);
  assert.equal(store.conversation(save(preview()).sessionId).messages[0].device,'Home');
});

test('a live pair retains its original names but delivers messages under the new name', async t => {
  const a = fixture(t), b = fixture(t);
  a.rename('Laptop');
  b.rename('Studio');
  const {code} = await a.manage.post('/api/pair/host',{});
  await b.manage.post('/api/pair/join',{code});
  async function until(ready) {
    const deadline = Date.now() + 8000;
    while (!ready()) {
      assert.ok(Date.now() < deadline,'Timed out waiting for the loopback pair');
      await sleep(25);
    }
  }
  const peers = [a.manage,b.manage];
  await until(() => peers.every(p=>p.pair().state === 'verify'));
  const {verification} = a.manage.pair();
  for (const peer of peers) await peer.post('/api/pair/confirm',{verification});
  await until(() => peers.every(p=>p.pair().lastSync));
  assert.equal(b.manage.pair().peer,'Laptop');
  assert.throws(() => a.rename('Studio'),{code:'INVALID'});
  a.rename('Travel laptop');
  a.store.add([row('new message')],options);
  await until(() => b.store.latestReceived());
  assert.equal(b.store.latestReceived().device,'Travel laptop');
  assert.equal(b.manage.pair().peer,'Laptop');
  assert.throws(() => b.rename('Travel laptop'),{code:'INVALID'});
});

test('only an authorized setup dashboard can change the device name', async t => {
  const {home,store} = fixture(t);
  const token = 'device-name-fixture'.padEnd(43,'x');
  for (const management of [false,true]) {
    const server = createDashboard(store,{home,token:management ? token : undefined});
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    try {
      const url = 'http://127.0.0.1:' + server.address().port;
      const save = async headers => (await fetch(url+route,{
        method:'POST', body:JSON.stringify({name:'Studio'}),
        headers:{'Content-Type':'application/json','X-Hecue-Token':token,Origin:url,...headers},
      })).status;
      assert.equal(await save({'X-Hecue-Token':''}),management ? 403 : 405);
      assert.equal(await save({Origin:'https://example.org'}),403);
      assert.equal(await save(),management ? 200 : 405);
      assert.equal(store.setting('device')==='Studio',management);
    } finally {
      await new Promise(resolve=>server.close(resolve));
    }
  }
});
