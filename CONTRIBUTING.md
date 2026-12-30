# Contributing to Hecue Recall

Thanks for helping people find their past conversations. A small bug report, a clearer setup step, a translation fix or a new parser test is a great first contribution.

## Run the project

Fork the repository, clone your fork and enter the checkout. Use Node.js 22.13.0 or newer. You can run the tests and demo directly.

```sh
npm test
npm run demo
```

The demo uses synthetic conversations in memory. Stop it with Ctrl+C.

## Choose a change

- **Adapters** live in `src/capture.mjs`. Add a tiny invented transcript to `test/capture.test.mjs` and check what gets included and excluded. See the [capture guide](docs/capture.md).
- **Search and storage** live in `src/store.mjs`. Try repeated prompts, short search terms and non-English text.
- **Interface changes** live in `web/`. Try a narrow screen and keyboard navigation. Use the globe button in the demo to check long labels and different writing systems.

For a new client or a change to the sync format, [open an issue](https://github.com/minhechen/hecue-recall/issues/new/choose) to discuss the use case and compatibility.

## Update a translation

Find the language code in [locales/languages.json](locales/languages.json). Each language has a flat JSON file in four directories under `locales/`. Edit `app` for the dashboard, `desktop` for native dialogs and menus, `cli` for command-line text and `site` for the home page. For a new language, add its code and native name to the list and create all four files using the matching `en.json` files as templates.

Keep keys and placeholders such as `{count}` intact. Preserve commands, flags, environment variables, URLs and the original sample messages. Check that instructions use the same button labels as the app. See [language selection and website paths](docs/localization.md).

Run both checks from the checkout, then inspect the translated pages under `dist/site/`.

```sh
npm test
node site/build.mjs
```

## Keep existing archives compatible

Use **Hecue Recall** for the app name and `hecue-recall` for the CLI. Keep the `~/.hecue` archive location, `HECUE_*` settings, MCP server identifier `hecue`, and sync formats stable. Historical release notes refer to the original executable, tags and downloads. Use [the migration steps](README.md#run-from-source) when testing manually configured hooks.

## Protect private data

Use invented conversations, devices, project names and file paths throughout. Never attach a real transcript, database, token, sync key or log. Use demo data for screenshots. Keep tests isolated from installed AI clients and personal configuration.

## Send a pull request

Keep the change focused. Add a regression test for a fix, update relevant docs and run `npm test`. Review `git diff --cached` before committing. Tell reviewers what changed, how you tested it and whether data crosses a new boundary.
