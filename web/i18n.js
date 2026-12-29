// This module also runs in Node and the single-file offline demo.
export function resolveLanguage(languages, ...preferences) {
  const codes = Object.keys(languages);
  for (const preference of preferences) {
    if (typeof preference !== 'string' || !preference) continue;
    let locale;
    try {
      locale = new Intl.Locale(preference.split(/[.@]/)[0].replaceAll('_','-'));
    } catch { continue; }
    if (Object.hasOwn(languages,locale.baseName)) return locale.baseName;
    if (locale.language === 'zh') {
      const traditional = locale.script ? locale.script === 'Hant' : ['TW','HK','MO'].includes(locale.region);
      const code = traditional ? 'zh-TW' : 'zh-CN';
      if (Object.hasOwn(languages,code)) return code;
    }
    const match = codes.find(code => code.split('-')[0] === locale.language);
    if (match) return match;
  }
  return 'en';
}

export function translateKey(messages, fallback, key) {
  for (const source of [messages,fallback]) {
    if (source && Object.hasOwn(source,key) && typeof source[key] === 'string' && source[key]) return source[key];
  }
  return key;
}

const numbers = new Map();
export function quantity(catalogs, language, key, value) {
  if (!numbers.has(language)) {
    numbers.set(language,{ rules:new Intl.PluralRules(language), format:new Intl.NumberFormat(language) });
  }
  const {rules,format} = numbers.get(language);
  const category = rules.select(value);
  const single = category === 'one' ? key : key + 's';
  const messages = catalogs[language];
  const form = messages?.[key + '_' + category] || translateKey(messages,catalogs.en,single);
  return format.format(value) + ' ' + form;
}
