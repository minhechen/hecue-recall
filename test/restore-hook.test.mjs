import assert from 'node:assert/strict';
import test from 'node:test';
import { restoreConfig, restoreHook } from '../src/restore-hook.mjs';
import { eventFor, openStore } from '../src/store.mjs';
import { restoreContext } from '../src/restore.mjs';

const options = { project:'Orbit' };
const startup = { hook_event_name:'SessionStart', source:'startup', session_id:'current' };
const cursor = { hook_event_name:'sessionStart', conversation_id:'current', is_background_agent:false };

test('restore fragments use each client’s project format and preserve the prepared command', () => {
  const command = '"/Applications/Hecue Preview.app/Contents/MacOS/Hecue" --restore';
  for (const [source,file] of [['codex','.codex/hooks.json'], ['claude','.claude/settings.local.json']]) {
    assert.deepEqual(restoreConfig(source,command), {
      file, config:{ hooks:{ SessionStart:[{ matcher:'startup', hooks:[{ type:'command',command,timeout:5 }] }] } },
    });
  }
  assert.deepEqual(restoreConfig('cursor',command), {
    file:'.cursor/hooks.json',config:{ version:1,hooks:{ sessionStart:[{ command,timeout:5 }] } },
  });
  for (const command of ['',null,{},'  ','bad\ncommand','bad\0command']) {
    assert.throws(() => restoreConfig('codex',command),TypeError);
  }
  assert.throws(() => restoreConfig('__proto__',command),TypeError);
});

test('skip unrecognized, resumed and background events before accessing any history', () => {
  for (const source of ['codex','claude']) {
    for (const value of [null,[],{},cursor,{ ...startup,agent_id:'subagent' },
      { ...startup,parent_session_id:'owner' },{ ...startup,session_id:' ' },
      { ...startup,session_id:'id\0x' },{ ...startup,session_id:'x'.repeat(1025) },
      { ...startup,hook_event_name:'UserPromptSubmit' },{ ...startup,hook_event_name:'SubagentStart' }]) {
      assert.equal(restoreHook(null,source,value,options),null);
    }
    for (const value of ['resume','clear','fork','compact',undefined,'other']) {
      assert.equal(restoreHook(null,source,{ ...startup,source:value },options),null);
    }
  }
  for (const value of [startup,{ ...cursor,conversation_id:3 },{ ...cursor,session_id:'different' },
    { ...cursor,is_background_agent:true },{ ...cursor,source:'resume' }]) {
    assert.equal(restoreHook(null,'cursor',value,options),null);
  }
  assert.equal(restoreHook(null,'codex',{ ...startup,project:'Orbit' }),null);
  assert.throws(() => restoreHook(null,'unknown',startup,options),TypeError);
});

test('new sessions receive scoped history as context only, without copying input or invoking a prompt', t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  const at = new Date(Date.now() - 1000).toISOString();
  store.add([{ session:'older',role:'user',text:'Find the fjord',at }],{ ...options,source:'claude' });
  for (const source of ['codex','claude','cursor']) {
    store.add([{ session:'current',role:'user',text:'Current message' }],{ ...options,source });
  }
  store.add([{ session:'other',role:'user',text:'Unrelated project' }],{ project:'Other',source:'cursor' });
  const history = restoreContext(store,{ ...options,excludeSession:'current' }).text;
  assert.match(history,/Find the fjord/);
  assert.doesNotMatch(history,/Current message|Unrelated project/);
  const extra = { project:'Other', transcript_path:'/untrusted', prompt:'Unrelated input' };
  for (const source of ['codex','claude']) {
    assert.deepEqual(restoreHook(store,source,{ ...startup,...extra },options),{
      hookSpecificOutput:{ hookEventName:'SessionStart',additionalContext:history },
    });
  }
  for (const event of [cursor,{ ...cursor,conversation_id:undefined,session_id:'current' }]) {
    assert.deepEqual(restoreHook(store,'cursor',{ ...event,...extra },options),{ additional_context:history });
  }
  assert.equal(restoreHook(store,'claude',startup,{ project:'orbit' }),null);
  assert.equal(restoreHook(store,'codex',startup,{ ...options,remoteOnly:true }),null);
  assert.equal(store.status().messages,5);
});

test('only trusted hook options can relax source and age filters', t => {
  const store = openStore(':memory:');
  t.after(() => store.close());
  const at = new Date(Date.now() - 2 * 86400000).toISOString();
  store.insert(eventFor({ session:'remote',text:'Synced answer',role:'assistant',at },
    { ...options,device:'Second computer',source:'cursor' }));
  store.add([{ session:'local',text:'Local answer',role:'assistant' }],{ ...options,source:'codex' });
  const event = { ...startup,remoteOnly:false,maxAgeDays:30 };
  const remote = { ...options,remoteOnly:true };
  assert.equal(restoreHook(store,'claude',event,{ ...remote,maxAgeDays:1 }),null);
  const text = restoreHook(store,'claude',event,remote).hookSpecificOutput.additionalContext;
  assert.match(text,/Synced answer/);
  assert.doesNotMatch(text,/Local answer/);
});

test('startup payloads cannot select an older chat or change its origin, device or project', t => {
  const store = openStore();
  t.after(() => store.close());
  const laptop = { ...options, source:'codex', device:'Laptop' };
  const at = new Date(Date.now() - 12 * 86400000).toISOString();
  const old = eventFor({session:'approved',role:'user',text:'Old design',at},laptop);
  store.insert(old);
  const malicious = { ...startup, includeOlder:true, sessionId:old.sessionId, device:'Laptop' };
  assert.equal(restoreHook(store,'claude',malicious,{ ...options,includeOlder:true }),null);
  store.add([{session:'approved',role:'user',text:'Private local change'}],laptop);
  store.insert(eventFor({session:'other',role:'user',text:'Other computer'}, { ...laptop,device:'Office' }));
  const rules = { ...options, remoteOnly:true, device:'Laptop', sessionId:old.sessionId };
  for (const source of ['codex','claude','cursor']) {
    const event = { ...(source === 'cursor' ? cursor : startup), device:'Office', remoteOnly:false,
      project:'Other', localOnly:true, sessionId:'f'.repeat(64) };
    const result = restoreHook(store,source,event,rules);
    const text = result.additional_context ?? result.hookSpecificOutput.additionalContext;
    assert.match(text,/Old design/);
    assert.doesNotMatch(text,/Other computer|Private local change|"origin"/);
    assert.equal(restoreHook(store,source,event,{ ...rules,device:'Office' }),null);
    assert.equal(restoreHook(store,source,event,{ ...rules,maxAgeDays:7 }),null);
  }
  assert.equal(restoreHook(store,'codex',{ ...startup,session_id:'approved' },rules),null);
});
