import { readFileSync } from 'node:fs';
import languages from '../locales/languages.json' with { type:'json' };
import { resolveLanguage, translateKey } from '../web/i18n.js';

export { languages };
export const localeFor = (...preferences) => resolveLanguage(languages,...preferences);

const catalogs = new Map();
export function catalog(group, language) {
  if (!['app','desktop','site','cli'].includes(group) || !Object.hasOwn(languages,language)) {
    throw new Error('Unknown translation catalog');
  }
  const id = group + '/' + language;
  if (!catalogs.has(id)) {
    try {
      catalogs.set(id,Object.freeze(JSON.parse(readFileSync(new URL('../locales/' + id + '.json',import.meta.url),'utf8'))));
    } catch (error) {
      if (language === 'en' || error.code !== 'ENOENT') throw error;
      catalogs.set(id,Object.freeze({}));
    }
  }
  return catalogs.get(id);
}

export function translator(group, language) {
  const messages = catalog(group,localeFor(language));
  const fallback = catalog(group,'en');
  return key => translateKey(messages,fallback,key);
}

// Inert JSON keeps translations out of executable code, including file:// demos.
export function languageData(desktop = false) {
  const all = group => Object.fromEntries(Object.keys(languages).map(code => [code,catalog(group,code)]));
  const data = { languages, app:all('app') };
  if (desktop) data.desktop = all('desktop');
  return JSON.stringify(data).replaceAll('<','\\u003c');
}
