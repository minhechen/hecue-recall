# Choose a language

The current source includes 13 interface languages. The v0.3.3 downloads have an English and Simplified Chinese interface. To try the expanded list, run `npm run demo` from the checkout using sample data.

## Dashboard and Desktop

Select the **globe button** at the top right and choose a language by its native name. The setup page (`npm run setup`) and [Desktop built from source](../desktop/README.md#build-and-test) remember this choice in the local archive. If they open the same archive, they share the preference. Paired computers keep their own preferences.

Changing languages leaves messages, project labels and device names untouched. You can still search for a phrase in the language you originally used.

Hecue uses your browser or system language preferences when there is no saved choice. For Chinese, an explicit script takes priority. `zh-Hant` selects Traditional Chinese and `zh-Hans` selects Simplified Chinese. Without a script, `zh-TW`, `zh-HK` and `zh-MO` select Traditional Chinese. Other Chinese locales, including `zh`, select Simplified Chinese. Portuguese locales such as `pt` and `pt-PT` use Brazilian Portuguese. If no preference matches, Hecue falls back to English.

## Command line

Use `--lang` for one command, or set `HECUE_LANG` as your default. These POSIX shell examples show Japanese and Brazilian Portuguese help without changing your shell settings.

```sh
node src/cli.mjs --lang ja --help
HECUE_LANG=pt-BR node src/cli.mjs --help
```

The CLI checks `--lang` first, then `HECUE_LANG`, then the system locale. CLI language settings apply to help and user-facing messages. Use the globe button to change the setup page. Commands, flags, structured JSON, hook payloads and the original demo conversations stay unchanged.

## Website directories

Run `node site/build.mjs` from the checkout to generate the home pages below. Paths are relative to `dist/site/`. The shared sample viewer uses a language parameter such as `demo/?lang=vi`.

| Language in the menu | Code | Website directory |
| --- | --- | --- |
| English | `en` | `./` |
| 简体中文 | `zh-CN` | `zh/` |
| 繁體中文 | `zh-TW` | `zh-tw/` |
| 日本語 | `ja` | `ja/` |
| 한국어 | `ko` | `ko/` |
| Español | `es` | `es/` |
| Português (Brasil) | `pt-BR` | `pt-br/` |
| Deutsch | `de` | `de/` |
| Français | `fr` | `fr/` |
| Русский | `ru` | `ru/` |
| हिन्दी | `hi` | `hi/` |
| Bahasa Indonesia | `id` | `id/` |
| Tiếng Việt | `vi` | `vi/` |

To improve a translation or add a language, see [Update a translation](../CONTRIBUTING.md#update-a-translation).
