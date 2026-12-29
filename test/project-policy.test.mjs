import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createAutoCapture } from '../src/auto-capture.mjs';
import { createSetup } from '../src/setup.mjs';
import { savePolicy, savedPolicy } from '../src/project-policy.mjs';
import { openStore } from '../src/store.mjs';

const codex = '.codex/sessions/main.jsonl';
const claude = '.claude/projects/work/chat.jsonl';
const json = row => JSON.stringify(row) + '\n';
const prompt = message => json({ type:'event_msg', payload:{type:'user_message',message} });
const chat = (sessionId, cwd, content) => json({type:'user', sessionId, cwd, message:{ content }});

function fixture(t) {
  const home = mkdtempSync(join(tmpdir(), 'hecue-local-project-'));
  // Windows keeps SQLite files locked until every open handle is closed.
  const cleanups = [];
  t.after(() => {
    for (const close of cleanups.reverse()) close();
    rmSync(home, { recursive:true, force:true });
  });
  function open() {
    const store = openStore(join(home, 'archive', 'history.sqlite'));
    cleanups.push(() => store.close());
    const capture = createAutoCapture(store, { home, live:false });
    cleanups.push(() => capture.close());
    return { store, capture, ...createSetup(store, {home}) };
  }
  function write(name, content) {
    const file = join(home, name);
    mkdirSync(dirname(file), { recursive:true });
    writeFileSync(file, content);
    return file;
  }
  return { home, write, open };
}

test('auto preview binds the reviewed repository, choice and policy without exposing workspace data', t => {
  const { home, write, open } = fixture(t);
  const { store, preview, importFile, discover } = open();
  const config = 'private-name/checkout/.git/config';
  const origin = repo => '[remote "origin"]\nurl = https://user:private-credential@github.com/team/' + repo + '.git\n';
  write(config, origin('one'));
  write(codex, json({ type:'turn_context', payload:{ cwd:join(home, 'private-name', 'checkout') } }) + prompt('visible'));
  const { id } = discover().sources[0].files[0];
  const review = preview({id});
  assert.equal(review.project,'team/one');
  assert.equal(review.basis,'repository');
  assert.doesNotMatch(JSON.stringify(review), /private-|checkout|github\.com/);
  write(config, origin('two'));
  const {sessionId} = importFile({ id, previewId:review.previewId });
  assert.equal(store.conversation(sessionId).session.project,'team/one');
  const next = preview({id});
  assert.equal(next.project,'team/two');
  savePolicy(store,{mode:'custom',project:'Book'});
  assert.throws(() => importFile({ id, previewId:next.previewId }), {code:'STALE'});
  const single = preview({id,project:'Other'});
  assert.equal(single.basis,'custom');
  assert.throws(() => importFile({id,previewId:single.previewId}),{code:'STALE'});
  const once = preview({id,project:'Other'});
  assert.equal(importFile({id,project:'Other',previewId:once.previewId}).imported,1);
  assert.equal(preview({id}).project,'Book');
  assert.equal(store.sessions({project:'Other'}).total,1);
  assert.equal(store.status().messages,2);
});

test('a multi-session file keeps projects distinct during both live capture and manual import', t => {
  const { write, open } = fixture(t);
  const { capture, store, preview, importFile, discover } = open();
  const file = write(claude, chat('a','/project/First','old') + chat('b','C:\\dev\\Second','older'));
  capture.enable({source:'claude'});
  appendFileSync(file, chat('a',undefined,'new A') + chat('b',undefined,'new B'));
  assert.equal(capture.scan().rules[0].captured,2);
  assert.equal(store.sessions({project:'First',q:'new A'}).total,1);
  assert.equal(store.sessions({project:'Second',q:'new B'}).total,1);
  const {id} = discover().sources[1].files[0];
  const review = preview({id});
  assert.deepEqual(review.projects.map(item => item.project),['First','Second']);
  assert.equal(review.sessions,2);
  assert.equal(importFile({id,previewId:review.previewId}).imported,2);
  assert.equal(store.status().sessions,2);
  assert.equal(store.status().messages,4);
});

test('unsupported metadata, instructions and tool output cannot supply project identity', t => {
  const { write, open } = fixture(t);
  const { preview, discover } = open();
  write(codex, json({ type:'session_meta', payload:{ id:'child', source:'subagent', cwd:'/private/child' } }) +
    json({type:'session_meta',payload:{id:'main'}}) +
    json({ type:'response_item', payload:{ type:'function_call_output', cwd:'/private/output' } }) +
    prompt('cwd: /private/misleading'));
  const {id} = discover().sources[0].files[0];
  const review = preview({id});
  assert.deepEqual([review.project,review.basis],['Personal','fallback']);
});

test('saving policy survives re-opening and preserves old rules, pending appends and capture progress', t => {
  const { write, open } = fixture(t);
  const { store, capture } = open();
  const file = write(claude, chat('a','/src/Map','before'));
  capture.enable({source:'claude',project:'Old setting'});
  const old = JSON.parse(store.setting('autoCapture.claude'));
  delete old.usePolicy; // Exact older rule shape.
  store.set('autoCapture.claude',JSON.stringify(old));
  assert.equal(capture.status().rules[0].legacy,true);
  appendFileSync(file,chat('a','/src/Map','first'));
  assert.equal(capture.scan().rules[0].captured,1);
  appendFileSync(file,chat('b','/src/Map','second'));
  const offsets = store.setting('autoCapture.claude.cursors');
  savePolicy(store,{mode:'custom', project:'  我的工作  '});
  assert.equal(store.setting('autoCapture.claude.cursors'),offsets);
  const second = open();
  const [rule] = second.capture.scan().rules;
  assert.deepEqual([rule.enabledAt,rule.captured,rule.project,rule.legacy],[old.enabledAt,2,'我的工作',undefined]);
  assert.equal(store.sessions({q:'second',project:'我的工作'}).total,1);
  assert.equal(store.sessions({q:'first',project:'Old setting'}).total,1);
  assert.equal(store.sessions({q:'before'}).total,0);
  savePolicy(second.store,{mode:'auto'});
  appendFileSync(file,chat('c','/src/Map','third'));
  assert.equal(capture.scan().rules[0].project,null);
  assert.equal(store.sessions({q:'third',project:'Map'}).total,1);
  assert.equal(store.status().messages,3);
  for (const value of [null, '', '   ', 'a\nb', {}, 2, 'x'.repeat(129)]) {
    assert.throws(() => savePolicy(store, {mode:'custom',project:value}));
  }
  assert.throws(() => savePolicy(store,{mode:'auto',project:'unexpected'}));
  assert.throws(() => savePolicy(store,{mode:'unknown'}));
  assert.deepEqual(savedPolicy(store),{mode:'auto'});
});

test('CLI import and hooks allow auto or saved grouping with an explicit override', t => {
  const { home, write, open } = fixture(t);
  const { store } = open();
  const cli = fileURLToPath(new URL('../src/cli.mjs', import.meta.url));
  const run = (args, input) => execFileSync(process.execPath,[cli,'--home',join(home,'archive'),...args],{
    encoding:'utf8',input,stdio:['pipe','pipe','pipe'],env:{...process.env,HOME:home,USERPROFILE:home},
  });
  const file = write(claude, chat('a','/src/Globe','one'));
  assert.match(run(['import','claude',file,'--dry-run']),/Globe/);
  assert.equal(store.status().messages,0);
  run(['import','claude',file]);
  const hook = json({ hook_event_name:'beforeSubmitPrompt', conversation_id:'abc', prompt:'two', workspace_roots:['/other/Globe'] });
  run(['hook','cursor'],hook);
  assert.equal(store.sessions({project:'Globe'}).total,2);
  savePolicy(store,{mode:'custom',project:'Book'});
  assert.match(run(['import','claude',file,'--dry-run']),/Book/);
  run(['hook','cursor'],hook);
  run(['import','claude',file,'--project','Once']);
  assert.deepEqual(store.status().projects.sort(),['Book','Globe','Once']);
  assert.throws(() => run(['import','claude',file,'--project',' ']));
});
