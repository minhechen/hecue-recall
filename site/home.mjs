import { languages, translator } from '../src/i18n.mjs';

const base = 'https://minhechen.github.io/hecue-recall/';
const project = 'minhechen/hecue-recall';
const repo = 'https://github.com/' + project;
const paths = {
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  out: 'M6 18 18 6M7 6h11v11',
  star: 'm12 2 3 6.6 7 .8-5.2 5 1.4 7L12 18l-6.2 3.4 1.4-7L2 9.4l7-.8Z',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  copy: 'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM15 5V4q0-1-1-1H4Q3 3 3 4v10q0 1 1 1h1',
  search: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0m12 5 6 6',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M4 10h16v11H4zM12 14v3',
  screen: 'M2 4h20v13H2zM8 21h8m-4-4v4',
  laptop: 'M4 5h16v12H4ZM2 20h20',
  check: 'M4 12l5 5L20 6',
};
function icon(name) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}

export const route = lang => lang === 'en' ? '' : lang === 'zh-CN' ? 'zh/' : lang.toLowerCase() + '/';
export const escape = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

export function home(lang, version, replay) {
  // Releases up to 0.4.0 are tagged and packaged under the original name.
  const legacy = /^0\.(?:[0-3]\.\d+|4\.0)$/.test(version);
  const releaseProject = legacy ? 'minhechen/hecue' : project;
  const releases = 'https://github.com/' + releaseProject + '/releases';
  const archive = legacy ? 'Hecue' : 'Hecue-Recall';
  const local = translator('site',lang);
  const t = key => escape(local(key));
  const root = lang === 'en' ? './' : '../';
  const docs = repo + (lang.startsWith('zh-') ? '/blob/main/README.zh-CN.md' : '/blob/main/docs/sync.md');
  const alternate = Object.keys(languages).map(code =>
    `<link rel="alternate" hreflang="${code}" href="${base}${route(code)}">`).join('\n');
  const options = Object.entries(languages).map(([code,name]) =>
    `<a href="${root}${route(code)}" hreflang="${code}" lang="${code}"${code === lang ? ' aria-current="page"' : ''}>${escape(name)}</a>`).join('');
  const label = escape(translator('app',lang)('language'));
  const download = (platform, name, detail) => `<a class="download" href="${releases}/download/v${version}/${archive}-${version}-${platform}.zip">
    ${icon(platform === 'win-x64' ? 'screen' : 'laptop')}<span><strong>${name}</strong><small>${detail}</small></span>${icon('download')}</a>`;
  const demo = root + 'demo/?lang=' + lang;
  const title = t('title');
  const description = t('description');
  const brand = `<a class="brand" href="${root}${route(lang)}"><img width="36" height="36" src="${root}icon.svg" alt="">Hecue Recall</a>`;
  function command(which) {
    return `<div class="command"><code>npx --yes github:${releaseProject}#v${version} ${which}</code>
      <button type="button" data-copy aria-label="${t('copyCommand')} ${which}">${icon('copy')}<span>${t('copy')}</span></button></div>`;
  }
  const search = (source,project,term,label,thread = false) => `<a class="example" href="${demo}&amp;source=${source}&amp;project=${project}&amp;q=${encodeURIComponent(term)}${thread ? '&amp;match=thread' : ''}">
    <span>${icon('search')}${term}</span><strong>${label}</strong><small>${{codex:'Codex',claude:'Claude Code',cursor:'Cursor'}[source]} · ${project} ${icon('out')}</small></a>`;
  const star = `<a class="btn star" href="${repo}" aria-label="${t('star')}">${icon('star')}${t('star')}</a>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'; form-action 'none'; img-src 'self'; style-src 'self'; script-src 'self'">
<title>${title}</title>
<meta name="description" content="${description}">
<link rel="canonical" href="${base}${route(lang)}">
${alternate}
<link rel="alternate" hreflang="x-default" href="${base}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Hecue Recall">
<meta property="og:url" content="${base}${route(lang)}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${base}hecue${lang.startsWith('zh-') ? '-zh' : ''}.png">
<meta property="og:image:width" content="1280">
<meta property="og:image:height" content="640">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${root}icon.svg">
<link rel="stylesheet" href="${root}home.css">
<script src="${root}tour.js" defer></script>
</head>
<body>
<header><nav class="wrap">${brand}
  <a class="wide" href="#sync">${t('how')}</a>
  <a class="wide" href="#restore">${t('restore')}</a>
  <a class="wide" href="#start">${t('start')}</a>
  <a class="wide" href="${docs}">${t('docs')}${icon('out')}</a>
  <details class="switch">
    <summary aria-label="${label} · ${escape(languages[lang])}">${escape(languages[lang])}</summary>
    <div>${options}</div>
  </details>${star}
</nav></header>
<main>
  <section class="wrap hero">
    <div>
      <div class="eyebrow"><i></i>${t('eyebrow')}</div>
      <h1>${t('ask')}<br><em>${t('find')}</em></h1>
      <p>${t('intro')}</p>
      <div class="buttons"><a class="btn solid" href="#start">${icon('download')}${t('get')}</a>
      <a class="btn" href="${demo}&amp;q=trigram">${t('tryDemo')}${icon('arrow')}</a></div>
      <small>${t('platform')}</small>
    </div>
    <div class="art"><img src="${root}devices.svg" width="640" height="425" alt="${t('devices')}"></div>
  </section>
  <section class="band" id="sync"><div class="wrap split">
    <div class="story">
      <div class="eyebrow">${icon('lock')}${t('sync')}</div>
      <h2>${t('syncLead')}</h2>
      <p>${t('syncBody')}</p>
      <a href="#cli">${t('reproduce')}${icon('arrow')}</a>
    </div>
    <div class="replay" data-tour>
      <div class="tabs" role="group" aria-label="${t('example')}">
        <button type="button" aria-pressed="true" aria-controls="first">${icon('screen')} 01 · ${t('onDesktop')}</button>
        <button type="button" aria-pressed="false" aria-controls="second">${icon('laptop')} 02 · ${t('onLaptop')}</button>
      </div>
      <div class="results" aria-live="polite">
      ${replay.map((step,i) => `<div id="${i ? 'second':'first'}" ${i?'hidden':''}>
        <code>${step.call}</code>
        ${step.rows.map(row => `<div class="row"><small><b class="${row.client.toLowerCase()}"></b>${row.client} <span> / </span> ${row.device}</small><p>${row.text}</p></div>`).join('')}
        <small class="outcome">${icon('check')}${i ? t('sameResults') : t('foundPrompt')}</small>
        </div>`).join('')}
      </div>
      <div class="legend"><a href="${repo}/blob/main/examples/two-devices.mjs">${t('recording')}${icon('out')}</a><button type="button" data-next="${t('next')}" data-again="${t('again')}">${t('next')}${icon('arrow')}</button></div>
    </div>
  </div></section>
  <section class="wrap split" id="restore">
    <div>
      <div class="eyebrow">${icon('laptop')}${t('optional')}</div>
      <h2>${t('followUp')}</h2>
      <p>${t('followUpBody')}</p>
      <a class="line" href="${demo}&amp;source=codex&amp;project=Orbit&amp;q=trigram">${t('readChat')}${icon('arrow')}</a>
    </div>
    <div class="downloads">
      <h3>${t('receiving')}</h3>
      <ol>
        <li>${t('chooseProject')}</li>
        <li>${t('chooseFolder')}</li>
        <li>${t('restart')}</li>
      </ol>
      <small>${t('privacyHook')}</small>
      <a class="line" href="${repo}/blob/main/docs/restore.md">${t('guide')}${icon('out')}</a>
    </div>
  </section>
  <section class="wrap examples">
    <div class="eyebrow">${t('sample')}</div>
    <h2>${t('searchLead')}</h2>
    <p>${t('searchBody')}</p>
    <div class="queries">
      ${search('codex','Orbit','笔记',t('queryShort'))}
      ${search('claude','Atlas','trip GPX',t('queryAcross'),true)}
      ${search('cursor','Atlas','viewport',t('queryTiles'))}
    </div>
  </section>
  <section id="start" class="wrap split start">
    <div>
      <div class="eyebrow">${t('start')}</div>
      <h2>${t('pair')}</h2>
      <p>${t('pairBody')}</p>
      <p>${t('networks')}</p>
      <p>${t('confirm')}</p>
      <a class="line" href="${docs}">${t('pairingGuide')}${icon('out')}</a> ·
      <a class="line" href="${repo}/tree/main/bridge">${t('host')}${icon('out')}</a>
    </div>
    <div class="downloads">
      <h3>${legacy ? 'Hecue' : 'Hecue Recall'} Desktop · v${version}</h3>
      ${download('mac-arm64','macOS',t('apple'))}
      ${download('mac-x64','macOS',t('intel'))}
      ${download('win-x64','Windows','x64 · Intel / AMD')}
      <small>${t('signing')} <a href="${releases}/tag/v${version}">${t('checksums')}${icon('out')}</a></small>
      <small>${t('status')}</small>
    </div>
  </section>
  <section id="cli" class="wrap split start">
    <div>
      <div class="eyebrow">${t('optionalCli')}</div>
      <h2>${t('terminal')}</h2>
      <p>${t('setup')}</p>
    </div>
    <div>
      <h3>${t('openSetup')}</h3>
      ${command('setup')}
      <h3>${t('demoSync')}</h3>
      ${command('demo-sync')}
      <span class="state" role="status" data-copied="${t('copied')}" data-manual="${t('manual')}"></span>
    </div>
  </section>
  <section class="wrap notes">
    <h2>${t('private')}</h2>
    <p>${t('privacy')}</p>
    <a class="line" href="${repo}/blob/main/SECURITY.md">${t('privacyLimits')}${icon('out')}</a>
  </section>
</main>
<footer><div class="wrap">${brand}<a href="${repo}/blob/main/LICENSE">MIT</a><a href="${repo}/blob/main/CONTRIBUTING.md">${t('contribute')}</a><a href="${repo}">GitHub ${icon('out')}</a></div></footer>
</body>
</html>`;
}
