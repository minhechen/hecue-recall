import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { catalog, languages, localeFor, translator } from '../src/i18n.mjs';
import { quantity, translateKey } from '../web/i18n.js';
import { buildViewer } from '../scripts/viewer.mjs';
import { home, route, escape } from '../site/home.mjs';

const codes = Object.keys(languages);
const root = path => new URL('../' + path,import.meta.url);
const read = path => readFileSync(root(path),'utf8');
const tokens = s => (s.match(/\{\w+\}|--[a-z][a-z-]*|HECUE_[A-Z_]+|https?:\/\/[a-z0-9./:-]+|hecue-recall|hecue-v1/gi) || []).sort();

test('each locale ships all four catalogs, keeps CLI syntax and covers markup', () => {
  assert.deepEqual(codes,[...new Set(codes)]);
  assert.equal(new Set(Object.values(languages)).size,codes.length);
  assert.ok(codes.includes('en'));
  for (const group of ['app','desktop','cli','site']) {
    const baseline = catalog(group,'en');
    const files = readdirSync(root('locales/'+group)).filter(f => f.endsWith('.json'));
    assert.deepEqual(files.sort(),codes.map(c => c+'.json').sort());
    for (const code of codes) {
      const name = group+'/'+code;
      assert.equal(new Intl.Locale(code).baseName,code);
      const strings = catalog(group,code);
      assert.equal(Object.keys(strings).length,read('locales/'+name+'.json').match(/^\s*"\w+"\s*:/gm)?.length,
        'duplicate or invalid key in '+name);
      for (const key of Object.keys(baseline)) {
        const value = strings[key];
        assert.ok(typeof value === 'string' && value.length && value.trim() === value,name+'/'+key);
        assert.deepEqual(tokens(value),tokens(baseline[key]),name+'/'+key);
      }
      for (const key of Object.keys(strings)) {
        if (Object.hasOwn(baseline,key)) continue;
        const [base,plural] = key.split('_');
        assert.ok(group === 'app' && Object.hasOwn(baseline,base) &&
          new Intl.PluralRules(code).resolvedOptions().pluralCategories.includes(plural),name+'/'+key);
      }
    }
  }
  for (const [,key] of read('web/index.html').matchAll(/data-(?:text|label)="(\w+)"/g)) {
    assert.ok(catalog('app','en')[key],key);
  }
});

test('language negotiation supports scripts, regions, legacy links and fallback', () => {
  for (const code of codes) assert.equal(localeFor(code),code);
  for (const input of ['zh-HK','zh_MO.UTF-8','zh-Hant-CN','zh-Hant']) assert.equal(localeFor(input),'zh-TW');
  for (const input of ['zh','zh-Hans-TW','zh-SG','zh_CN']) assert.equal(localeFor(input),'zh-CN');
  assert.equal(localeFor('pt-PT'),'pt-BR');
  assert.equal(localeFor('es_MX.UTF-8'),'es');
  assert.equal(localeFor('in-ID'),'id');
  assert.equal(localeFor('it-IT','fr-CA','en-US'),'fr');
  assert.equal(localeFor('en-GB','hi-IN'),'en');
  for (const unknown of ['../app/zh-TW','__proto__','not-a-locale',null,{},'it']) assert.equal(localeFor(unknown),'en');
  assert.throws(() => catalog('app','../desktop/en'));
  assert.throws(() => catalog('../cli','en'));
  assert.equal(translateKey({},{key:'fallback'},'key'),'fallback');
  assert.equal(translateKey({},{},'unknown'),'unknown');
  assert.equal(translator('app','zh-HK')('language'),'語言');
});

test('counts use locale plural categories with optional language-specific forms', () => {
  const data = Object.fromEntries(codes.map(code => [code,catalog('app',code)]));
  for (const [n,s] of [[1,'сообщение'],[2,'сообщения'],[12,'сообщений'],[21,'сообщение'],[24,'сообщения']]) {
    assert.equal(quantity(data,'ru','message',n),n+' '+s);
  }
  assert.equal(quantity(data,'en','day',1),'1 day');
  assert.equal(quantity(data,'es','day',2),'2 días');
});

test('the offline demo embeds local translations and a self-contained, CSP-authorized module', () => {
  const {html,policy} = buildViewer();
  assert.ok(html.includes('<title>Hecue Recall · Interactive demo</title>'));
  assert.ok(html.includes('href="https://github.com/minhechen/hecue-recall"'));
  assert.ok(html.includes('<code>hecue-recall keygen</code>'));
  assert.ok(html.includes('<code>hecue-recall sync "/path/to/private-folder" --watch</code>'));
  assert.ok(html.includes('content="'+policy+'"'));
  const data = JSON.parse(html.match(/id="hecue-languages">([^<]+)<\/script>/)[1]);
  assert.deepEqual(Object.keys(data.app),codes);
  assert.equal(data.desktop,undefined);
  const module = html.match(/<script type="module">([\s\S]+?)<\/script>/)[1];
  assert.doesNotMatch(module,/^import\s/m);
  assert.ok(policy.includes("script-src 'sha256-"+createHash('sha256').update(module).digest('base64')+"'"));
  assert.doesNotMatch(html,/<script[^>]+src=/);
});

test('localized homepages link to every language and keep the original demonstration paths', () => {
  assert.equal(route('en'),'');
  assert.equal(route('zh-CN'),'zh/');
  assert.equal(new Set(codes.map(route)).size,codes.length);
  for (const code of codes) {
    const html = home(code,'1.2.3',[]);
    assert.ok(html.includes('<html lang="'+code+'">'));
    assert.ok(html.includes('<title>'+escape(catalog('site',code).title)+'</title>'));
    assert.ok(catalog('site',code).title.includes('Hecue Recall'));
    assert.ok(html.includes('demo/?lang='+code+'&amp;q=trigram'));
    assert.ok(html.includes('href="https://minhechen.github.io/hecue-recall/'+route(code)+'"'));
    assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
    assert.ok(codes.every(c => html.includes('rel="alternate" hreflang="'+c+'"')));
    assert.doesNotMatch(html,/undefined|\[object Object\]/);
  }
  assert.equal(escape('<b>"&'), '&lt;b&gt;&quot;&amp;');
});

test('Recall serves migrated and future releases with their original tags and filenames', () => {
  const releases = 'https://github.com/minhechen/hecue-recall/releases/';
  for (const [version,file] of [
    ['0.3.0','Hecue'], ['0.3.1','Hecue'], ['0.3.3','Hecue'], ['0.4.0','Hecue'],
    ['0.4.1','Hecue-Recall'], ['1.0.0','Hecue-Recall'],
  ]) {
    for (const lang of codes) {
      const html = home(lang,version,[]);
      assert.doesNotMatch(html,/minhechen\/hecue[/#]/);
      for (const platform of ['mac-arm64','mac-x64','win-x64']) {
        assert.ok(html.includes(releases+'download/v'+version+'/'+file+'-'+version+'-'+platform+'.zip'));
      }
      assert.ok(html.includes(releases+'tag/v'+version));
      for (const command of ['setup','demo-sync']) {
        assert.ok(html.includes('npx --yes github:minhechen/hecue-recall#v'+version+' '+command));
      }
      assert.ok(html.includes('https://github.com/minhechen/hecue-recall/blob/main/docs/restore.md'));
    }
  }
});

test('CLI localization preserves flags, overrides the environment and leaves structured output unchanged', () => {
  const cli = fileURLToPath(root('src/cli.mjs'));
  const run = (...args) => execFileSync(process.execPath,[cli,...args],{
    encoding:'utf8',env:{...process.env,HECUE_LANG:'fr'},stdio:['ignore','pipe','pipe'],
  });
  assert.ok(run('--help').includes(catalog('cli','fr').summary));
  for (const code of codes) {
    const output = run('--lang',code,'--help');
    assert.ok(output.includes(catalog('cli',code).summary));
    assert.ok(output.includes('hecue-recall restore-config SOURCE --project P'));
    assert.ok(output.includes('HECUE_KEY') && output.includes('HECUE_TOKEN'));
  }
  const search = code => JSON.parse(run('search','trip GPX','--demo','--match','thread','--json','--lang',code));
  const fields = result => result.sessions.map(({source,project,device,snippet})=>({source,project,device,snippet}));
  assert.deepEqual(fields(search('de')),fields(search('ja')));
  assert.throws(()=>run('--lang','fr','restore-config','unknown','--project','Demo'),
    error=>error.stderr.includes(catalog('cli','fr').source));
});
