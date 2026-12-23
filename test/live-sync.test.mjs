import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConnections, liveExchange } from '../web/connect.js';

const previous = { mode:'folder', state:'ok', lastSuccess:'2026-01-01T00:00:00Z', sent:17, received:23,
  pending:0, deletedPending:0 };
const connected = { state:'connected', mode:'internet', peer:'Studio', lastSync:null, sent:0, received:0 };
const view = (pair, sync = previous) => liveExchange({management:true,pair,sync});

test('the live status distinguishes connecting, transferring, connected and reconnecting', () => {
  assert.equal(liveExchange({management:false,pair:connected,sync:previous}),null);
  for (const state of ['idle','hosting','connecting','verify','waiting','error']) {
    assert.equal(view({state}),null);
  }
  const first = view(connected);
  assert.equal(first.message,'syncing');
  assert.equal(first.lastSync,null);
  assert.equal(first.received,0);
  const receipt = { ...connected,lastSync:'2026-01-02T00:00:00Z',sent:1,received:2 };
  const changes = { ...previous,pending:1,deletedPending:2 };
  assert.equal(view(receipt,changes).message,'syncing');
  assert.equal(view(receipt,changes).waiting,3);
  assert.equal(view(receipt).message,'connected');
  const offline = view({ ...receipt,state:'offline' },changes);
  assert.equal(offline.state,'offline');
  assert.equal(offline.message,'reconnect');
  assert.equal(view({ ...receipt,state:'offline',error:'bridgeChanged' }).message,'bridgeChangedTitle');
  assert.equal(offline.peer,'Studio');
  assert.equal(offline.mode,'internet');
  assert.equal(offline.lastSync,receipt.lastSync);
  assert.equal(offline.received,2);
});

test('a synced folder reports its own storage receipt and never claims another computer is online', () => {
  const folder = { state:'idle',drive:true };
  assert.equal(view(folder).peer,undefined);
  assert.equal(view(folder).message,'ok');
  assert.equal(view(folder).lastSync,previous.lastSuccess);
  assert.equal(view(folder,{...previous,state:'error',pending:2}).message,'error');
  assert.equal(view(folder,{...previous,deletedPending:1}).message,'changesPending');
  const beforeFirst = view(folder,{...previous,mode:'internet'});
  assert.equal(beforeFirst.state,'never');
  assert.equal(beforeFirst.lastSync,null);
  assert.equal(beforeFirst.sent,0);
});

test('a previous receipt cannot mark a reconnected peer as synced', () => {
  const peer = {...connected,lastSync:previous.lastSuccess};
  assert.equal(view(peer).message,'connected'); // Older servers only provide lastSync.
  const reconnected = view({...peer,exchanged:false});
  assert.equal(reconnected.message,'syncing');
  assert.equal(reconnected.lastSync,previous.lastSuccess);
  assert.equal(view({...connected,exchanged:true}).message,'connected');
  assert.equal(view({...peer,exchanged:true},{...previous,pending:1}).message,'syncing');
});

// Exercise status and settings transitions with synthetic controls. No
// browser, camera, transcript files or network connections are needed.
function dashboard(t,info,request) {
  const nodes = new Map();
  function el(tag,className,textContent = '') {
    return {
      tag,className,textContent,dataset:{},hidden:false,children:[],
      append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; },
      setAttribute(key,value) { this[key] = value; },
      getAttribute(key) { return this[key]; },
      querySelectorAll() { return []; },
      showModal() { this.open = true; },
      close() { this.open = false; this.onclose?.(); },
      focus() {},
    };
  }
  function $(selector) {
    if (!nodes.has(selector)) nodes.set(selector,el('div'));
    return nodes.get(selector);
  }
  $('.capture-action .status-dot').parentElement = $('.capture-action');
  globalThis.document = {
    querySelectorAll:selector => selector === '.capture-action' ? [$(selector)] : [],
    addEventListener() {},
  };
  globalThis.window = {addEventListener() {}};
  t.after(() => { delete globalThis.document; delete globalThis.window; });
  const {render} = createConnections({
    $,el,request,t:key => key,label() {},icon() {},fullTime:value => value,reportError() {},
    count:n => n + ' messages',sources:{codex:'Codex'},status:() => info,
    getProject:input => input.value.trim(),onPolicySaved:() => render(),onSynced() {},
  });
  return {$,render};
}

test('paired setup explains an empty archive and lets a received chat wait for the user', t => {
  const pair = {...connected,mode:'direct',exchanged:false,lastSync:previous.lastSuccess};
  const info = {management:true,pair,sync:previous,messages:0,capture:{rules:[]}};
  const {$,render} = dashboard(t,info);
  let left = false;
  $('#leave-setup').click = () => { left = true; };
  const guidance = () => { render(); return $('#setup-guidance').textContent; };
  assert.equal(guidance(),'exchangeInProgress');
  assert.equal($('#pair-empty').hidden,true);
  assert.equal($('#pair-hint').textContent,'Studio · syncing');
  assert.equal($('#setup-local').textContent,'thisDevice · 0 messages');
  assert.equal($('#setup-transfer').textContent,'thisConnection · sent 0 · received 0');
  assert.equal($('#setup-view').hidden,true);
  pair.exchanged = true;
  assert.equal(guidance(),'emptyCaptureOff');
  assert.equal($('#pair-empty').hidden,false);
  info.sync = {...previous,deletedPending:1};
  assert.equal(guidance(),'exchangeInProgress');
  info.sync = previous;
  info.capture.rules.push({source:'codex'});
  assert.equal(guidance(),'emptyCaptureOn');
  assert.equal($('#pair-empty').textContent,'emptyCaptureOn');
  info.capture.rules[0].error = 'unavailable';
  assert.equal(guidance(),'emptyCaptureIssue');
  pair.state = 'offline';
  assert.equal(guidance(),'offlineDirect');
  assert.equal($('#setup-transfer').textContent,'reconnect');
  assert.equal($('#pair-empty').hidden,true);
  pair.mode = 'internet';
  assert.equal(guidance(),'onlineLinked');
  pair.error = 'bridgeChanged';
  assert.equal(guidance(),'bridgeChanged');
  pair.error = null;
  pair.state = 'connected';
  info.messages = pair.received = 2;
  info.latestReceived = {id:'new'};
  assert.equal(guidance(),'');
  assert.equal($('#setup-transfer').textContent,'thisConnection · sent 0 · received 2');
  assert.equal($('#setup-view').hidden,false);
  assert.equal($('#preview').hidden,false);
  assert.equal(left,false);
  $('#setup-view').onclick();
  assert.equal(left,true);
  info.pair = {state:'idle',drive:true};
  render();
  assert.equal($('#setup-exchange').hidden,true);
});

test('the two project settings buttons share a local default and leave capture enabled', async t => {
  const stats = {source:'codex',captured:4,lastScan:'now'};
  const info = {management:true,messages:4,projects:[],projectPolicy:{mode:'auto',legacy:true},
    capture:{rules:[{...stats,project:'Previous',legacy:true}]}};
  const sent = [];
  const {$,render} = dashboard(t,info,async (path,data) => {
    sent.push([path,data]);
    const capture = {rules:[{...stats,project:data.project ?? null}]};
    if (path === 'projects/policy') return {projectPolicy:data,capture};
    return path === 'capture/disable' ? {rules:[]} : capture;
  });
  render();
  assert.equal($('#setup-policy-current').textContent,'projectAuto');
  $('.capture-action').onclick();
  const [title,group,details] = $('#capture-tools').children[0].children;
  const toggle = title.children.at(-1);
  assert.equal(group.textContent,'legacyProject · Previous');
  $('#capture-policy').onclick();
  assert.equal($('#policy-legacy').hidden,false);
  assert.equal($('#policy-auto').checked,true);
  $('#policy-custom').checked = true;
  $('#policy-custom').onchange();
  assert.equal($('#policy-field').hidden,false);
  $('#policy-name').value = '   ';
  await $('#save-policy').onclick();
  assert.equal(sent.length,0);
  $('#policy-name').value = '  Work  ';
  render();
  assert.equal($('#policy-name').value,'  Work  ');
  await $('#save-policy').onclick();
  assert.deepEqual(sent,[['projects/policy',{mode:'custom',project:'Work'}]]);
  assert.equal($('#project-dialog').open,false);
  assert.equal($('#capture-dialog').open,true);
  assert.equal($('#setup-policy-current').textContent,'Work');
  assert.equal($('#capture-policy-current').textContent,'Work');
  assert.equal(group.textContent,'projectLabel · Work');
  assert.equal(toggle.getAttribute('aria-checked'),'true');
  assert.match(details.textContent,/4 messages/);
  $('#capture-dialog').close();
  $('#setup-policy').onclick();
  assert.equal($('#policy-name').value,'Work');
  assert.equal($('#policy-legacy').hidden,true);
  $('#policy-custom').checked = false;
  $('#policy-auto').onchange();
  assert.equal($('#policy-field').hidden,true);
  await $('#save-policy').onclick();
  assert.deepEqual(sent[1],['projects/policy',{mode:'auto'}]);
  $('.capture-action').onclick();
  const [row,automatic] = $('#capture-tools').children[0].children;
  assert.equal(automatic.textContent,'projectAuto');
  await row.children.at(-1).onclick();
  await row.children.at(-1).onclick();
  assert.deepEqual(sent.slice(2),[['capture/disable',{source:'codex'}],['capture/enable',{source:'codex'}]]);
});
