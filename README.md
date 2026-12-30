# Hecue Recall

[![Hecue Recall. Ask in Codex. Find it in Cursor. Search conversations across computers.](docs/hecue.png)](https://minhechen.github.io/hecue-recall/)

<p align="center">
  <strong><a href="https://minhechen.github.io/hecue-recall/demo/?q=trigram&amp;lang=en">Try the live demo ↗</a></strong> ·
  <a href="https://minhechen.github.io/hecue-recall/#sync">See two devices sync</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="#run-from-source">Run from source</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

**Design offline search with Codex on your laptop. Open Claude Code on your desktop and ask “What did we decide for two-character queries?”**

Hecue Recall syncs conversations across **Codex, Claude Code and Cursor**. Search your history offline or enable [Auto-restore](docs/restore.md) to give a new chat recent project context. Your files, running tasks and native chat lists stay where they are.

**Sync directly over your LAN.** On a trusted home or office network, choose **Same network**. The two computers exchange encrypted messages directly, even without Internet access. Hecue Recall never switches a LAN pairing to a cloud service.

**Local SQLite** · **Encrypted sync** · **No Hecue Recall account** · **[13 languages](docs/localization.md)** · **[MIT](LICENSE)**

## Run from source

Use Node.js 24 and Git. If you have already cloned the repository, run just the last command.

```sh
git clone https://github.com/minhechen/hecue-recall.git
cd hecue-recall
npm run setup
```

This opens the [browser setup page](#use-the-browser-and-cli). To install the `hecue-recall` command, run `npm link` in the checkout. You can also use `node src/cli.mjs` directly. [Build the desktop app](desktop/README.md#build-and-test) from the same source.

**Hecue is now Hecue Recall.** The screenshots show the previous name. Your archive stays in `~/.hecue` and the `HECUE_*` variables still work. Custom hooks and MCP settings are not rewritten. Keep the old CLI installed while any client calls `hecue restore`. Update the executable in your [restore](docs/restore.md#optional-cli-setup), [capture](docs/capture.md#capture-new-messages-automatically) and [MCP](docs/mcp.md) settings to `hecue-recall`, keep the existing arguments and verify each client before removing the old CLI.

<details>
<summary>Legacy Hecue v0.4.0 downloads and commands</summary>

The following files and commands are for the original [Hecue v0.4.0](docs/release.md).

[**Mac · Apple silicon**](https://github.com/minhechen/hecue-recall/releases/download/v0.4.0/Hecue-0.4.0-mac-arm64.zip) · [**Mac · Intel**](https://github.com/minhechen/hecue-recall/releases/download/v0.4.0/Hecue-0.4.0-mac-x64.zip) · [**Windows · x64**](https://github.com/minhechen/hecue-recall/releases/download/v0.4.0/Hecue-0.4.0-win-x64.zip)

Check the [signing status and checksums](https://github.com/minhechen/hecue-recall/releases/tag/v0.4.0) before opening the app. Your OS may block unsigned builds.

```sh
npx --yes github:minhechen/hecue-recall#v0.4.0 setup
npx --yes github:minhechen/hecue-recall#v0.4.0 demo-sync
npx --yes github:minhechen/hecue-recall#v0.4.0 --lang ja --help
```

</details>

## Connect two computers without a terminal

Open Hecue Recall Desktop on both computers. On the first computer, choose a conversation and click **Preview file**. Check the messages and the suggested project, then click **Import into Hecue Recall** and **Connect a computer**. The second computer can scan a code directly from the welcome screen.

| Where are your computers? | On the first computer | On the second computer |
| --- | --- | --- |
| Same trusted Wi-Fi | **Same network** → show a code | **Scan or enter a code** |
| Different networks, both online | **Different networks** → choose a bridge → show a code | **Scan or enter a code** → choose the same bridge |
| Online at different times | **Use a synced folder** → create an exchange → copy the setup key | Copy the key privately → **Paste key and choose folder** |

**Across networks**, keep both computers online and choose the same bridge. It forwards end-to-end encrypted traffic and can see IP addresses, connection times and traffic sizes. A **synced folder** lets the computers connect at different times by storing encrypted files with your drive provider. [Compare what each service can see](SECURITY.md#desktop-and-direct-pairing).

- **Your own bridge** (recommended) gives you control over settings and quota. [Review the template](https://github.com/minhechen/hecue-recall/tree/main/bridge), [deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https://github.com/minhechen/hecue-recall/tree/main/bridge) and paste the same Workers hostname on both computers.
- If available, choose **Free Hecue bridge** on both computers to skip entering an address. Sync may pause if the shared daily quota runs out.

If either network blocks `workers.dev`, a self-hosted Worker on that domain may also be unreachable. Use a trusted LAN or a synced folder instead.

**For live pairing**, scan the QR, choose a screenshot or type the 12 characters. Confirm on both screens only if all six digits match. Pairing syncs saved Hecue Recall messages and deletions across all projects. To add older chats, preview and import them on either computer. [Connected but missing a conversation?](docs/sync.md#connected-but-missing-a-conversation)

**For a synced folder**, choose the same private folder in a drive service you already use. Each computer uploads its own imports and captures. Deletions sync both ways. Keep the setup key private.

**Check delivery on the second computer.** The status bar shows the last sync and pending changes or sent and received counts. Click **New message** or **View last received message** to jump to the exact line. With [Auto-capture](docs/capture.md) enabled, a question can arrive while Codex is still working. The answer follows separately.

Check **Sync → Start Hecue Recall at login** on each computer to keep syncing in the background after you close the window. This is optional. [Pairing guide](docs/sync.md) · [Build from source](desktop/README.md)

## Give a new chat the last few messages

1. On the receiving computer, open **Auto-restore** in Hecue Recall Desktop. Choose your project and **Claude Code**. Set **Message source** to **Received only**, leave **Conversation** on **Latest matching chat · Last 7 days** and click **Preview**.
2. Click **Choose folder and enable**. Pick the exact folder where you start Claude Code. Review and approve the startup hook in your local client settings.
3. Restart Claude Code, approve the hook if prompted and start a **new chat** in that folder. Ask your follow-up. The same setup works with supported versions of Codex and Cursor.

Auto-restore is off by default. Each new chat can receive up to six messages from the newest matching conversation in the last seven days. Your model provider may receive those excerpts. Conversations from different repositories can share a label, so check the preview. [Try a harmless example, check client limits or disable a rule](docs/restore.md).

### Choose a device or conversation

Preview and compare in Desktop or the browser setup page. Use Desktop to enable a rule or restore a chat once.

- **Choose a source.** The conversation list shows the device and whether the message was local or received. Under **Auto-restore**, choose this computer, received messages, all devices or one other device. The last option includes messages received from any device with the chosen name. Renaming this computer under **Sync** affects new messages and new pairings only.
- **Check for updates.** If a newer message exists under the same project label, choose **Compare locally** to review both excerpts. Hecue Recall checks timestamps only. Comparing sends nothing to a model and leaves the choice to you.
- **Use one chat once.** Open it in Desktop, select **Use in next chat**, review the preview and choose a folder. Chats older than seven days qualify within your retention period. Desktop checks the preview fingerprint at startup. If the excerpt changes or expires, Desktop sends nothing until you confirm a fresh preview or choose **Remove**. After one use or removal, any previous automatic rule resumes.

[How Desktop checks your preview](docs/restore.md#use-one-conversation-once-in-desktop) · [CLI examples](docs/restore.md#cli-filters) (installed CLI hooks keep running until removed)

## Use the browser and CLI

Run `npm run setup` in your [source checkout](#run-from-source) or `hecue-recall setup` if you linked the CLI.

1. Hecue Recall opens a private local page and lists recent transcript files from Codex, Claude Code and Cursor. It only checks file metadata at this stage.
2. Choose a file and click **Preview file**. Check the sample, message count and project name.
3. Click **Import into Hecue Recall** to save the supported messages locally. Search a phrase or copy the conversation into another tool.

Keep the terminal open and the setup link private. Press Ctrl+C to stop. No account, API key or sync configuration is needed for local search. [Troubleshoot missing files](docs/capture.md) or [set up a second computer](docs/sync.md).

### Choose a language

On first launch, Hecue Recall checks your system or browser language and falls back to English. Use the **globe button** at the top right to choose from **13 interface languages**. Setup and Desktop remember your choice in the local archive. Each computer can use a different language. Conversation text stays as written.

For CLI help, try `hecue-recall --lang ja --help` or set `HECUE_LANG=ja` in your shell. Commands, structured output and sample conversations keep their original wording. [See supported languages, regional defaults and website paths](docs/localization.md).

### Group conversations by project

New archives use [automatic project detection](docs/capture.md#project-grouping). A Git remote lets Hecue Recall recognize the same repository even when the local paths differ. If the remote is unavailable, Hecue Recall tries the folder name and finally `Personal`. To override a suggestion, check **Choose one project for this import only**, enter a name and preview again.

Prefer a single list? Open **Project grouping** and choose **Use one project for all chats** for future imports and Auto-capture on this computer. **Combined view** includes earlier and received chats with their saved labels. Auto-restore and MCP project filters still use those labels.

On upgrade, existing capture rules keep their labels until you save the grouping settings. Saving preserves sync scope and capture switches.

## Try it without installing anything

Start with a word you remember. These links open the working viewer with nine fictional conversations. No account, install or API key needed.

| What you remember | What you can recover |
| --- | --- |
| [`笔记` in Codex](https://minhechen.github.io/hecue-recall/demo/?source=codex&project=Orbit&q=%E7%AC%94%E8%AE%B0&lang=en) | Why a short Chinese search needs a different query, plus the original SQL |
| [`GPX` in Claude Code](https://minhechen.github.io/hecue-recall/demo/?source=claude&project=Atlas&q=GPX&lang=en) | Which export format the team picked for GPS devices |
| [`viewport` in Cursor](https://minhechen.github.io/hecue-recall/demo/?source=cursor&project=Atlas&q=viewport&lang=en) | Which map tiles to load first on a slow connection |

Remember a word from each side of a conversation? In the [**trip GPX** example](https://minhechen.github.io/hecue-recall/demo/?q=trip+GPX&match=thread&lang=en), “trip” is in the question and “GPX” is in the reply. Switch between **Same message** (the default) and **Whole chat** to see the difference. Try it from a checkout with `node src/cli.mjs search "trip GPX" --match thread --demo`.

Click **Copy context** to bring the thread into your next chat. **Share search** copies a link with the search terms and filters in the online sample viewer only.

[![The Hecue Recall viewer with device and project filters, search results and a Codex conversation about offline search](docs/dashboard.png)](https://minhechen.github.io/hecue-recall/demo/?lang=en)

## Test two computers on one machine

From your [source checkout](#run-from-source), run an encrypted round trip using two temporary stores and synthetic messages.

```sh
npm run demo:sync
```

1. A simulated laptop records a Codex prompt. The desktop finds **“How should we search offline?”** via MCP before the script adds an answer.
2. Codex replies and the desktop records a follow-up from Cursor. The example checks that both machines return the same search results.
3. A simulated Claude Code startup in `Orbit` gets the Codex prompt and reply. **Received only** excludes the local Cursor message. Another project, `Atlas`, gets nothing. The script then removes its temporary data.

[Inspect the script](examples/two-devices.mjs) or [see its output](https://minhechen.github.io/hecue-recall/#sync). The browser viewer demonstrates search. The command runs the sync and MCP code.

<details>
<summary>Run the viewer offline or inspect the source first</summary>

[Download the legacy Hecue v0.4.0 HTML demo](https://github.com/minhechen/hecue-recall/releases/download/v0.4.0/hecue-demo.html) or use Node.js 22.13+ and Git.

```sh
git clone https://github.com/minhechen/hecue-recall.git
cd hecue-recall
npm run demo
```

Open [127.0.0.1:47821](http://127.0.0.1:47821). Press **/** to search, **J/K** to switch conversations and **?** for shortcuts. Run `npm run demo:sync` to try the exchange from source, `npm run build:demo` to generate the standalone viewer or `npm test` to run the tests.

</details>

## From a prompt to a second computer

Imagine asking Codex how to keep search working on a plane. You close your laptop after sync. Later, on your desktop, you ask Claude Code:

> Search my Orbit history for “offline search”. Which tokenizer did we choose, and what happens with two-character Chinese queries? Cite the original conversation.

The assistant can retrieve the original text, see which tool and device it came from, and explain the decision. Your editors keep their own chat lists. Hecue Recall provides a separate archive they can all query.

```text
                 Laptop                                  Desktop
   Codex · Claude Code · Cursor              Codex · Claude Code · Cursor
          ↓ hooks   ↑ MCP                           ↓ hooks   ↑ MCP
           SQLite + FTS5                             SQLite + FTS5
                 ↕                                         ↕
                 └─── LAN, bridge, folder or storage relay ┘
```

### 1. Import from the command line

If you used the setup page, skip to sync. For the examples below, use `npm link` in the cloned directory, or replace `hecue-recall` with `node src/cli.mjs` from that directory.

```sh
hecue-recall init --device "Laptop"
hecue-recall import codex ./rollout.jsonl --project Orbit --dry-run
hecue-recall import codex ./rollout.jsonl --project Orbit
hecue-recall search "offline search" --project Orbit
hecue-recall serve
```

Replace the sample path with a reviewed file. A dry run parses it in memory and reports a count. Both `import` and `hook` follow local project grouping unless you pass `--project`. The read-only dashboard (`hecue-recall serve`) and management page (`hecue-recall setup`) listen on loopback and show **all projects in that store**. Use `--home DIR` or `HECUE_HOME` to keep separate archives.

| Client | Import | Automatic capture |
| --- | --- | --- |
| Codex | Session JSONL | UserPromptSubmit + Stop |
| Claude Code | Project JSONL | UserPromptSubmit + Stop |
| Cursor | Agent transcript JSONL or Markdown export | beforeSubmitPrompt + afterAgentResponse |

[Set up capture](docs/capture.md) for future prompts and replies, or watch a selected transcript directory with `import … --watch`. Choose one capture route per conversation to avoid duplicates. When importing different exports with the same filename and no session ID, give each collection a stable label such as `--namespace laptop`.

Search uses literal terms. With `--match thread`, each term must occur in the same conversation and satisfy the selected filters. The result points to the latest matching message. Use `--json` for its ID and offset, and `--limit 10 --offset 10` to read the second page of ten conversations. Hecue Recall uses SQLite’s FTS5 index for terms of three characters or more. On Node builds without FTS5, it scans messages directly. This can be slower on large archives. The next time you open the archive with FTS5 available, Hecue Recall rebuilds the index automatically.

### 2. Sync using a private drive or relay

Skip this section if you used the desktop controls. The CLI also supports an encrypted folder or private storage relay.

Generate **one** shared secret with `hecue-recall keygen`. Save it in a password manager, then load it into `HECUE_KEY` on both devices. Pick a private directory already mirrored between them.

```sh
hecue-recall sync "$HOME/PrivateDrive/Hecue" --watch
```

Run this on each computer using its own path to the shared folder. Every 10 seconds the client looks for missing messages. It sends each prompt independently of the answer. The cloud drive or relay can hold the encrypted changes while the other computer is offline.

No shared drive? [Run a private relay](docs/sync.md#2b-run-your-own-relay) behind HTTPS or an SSH tunnel. Each client encrypts messages with AES-256-GCM before they leave the device. The relay only needs a separate access token. [Read the sync guide and limits](docs/sync.md).

### 3. Give your assistant read-only search

Register `hecue-recall mcp --project Orbit` in your client. Try `--demo` first to limit the server to synthetic data. [Copy the configuration for Codex, Claude Code or Cursor](docs/mcp.md).

| Tool | Purpose |
| --- | --- |
| `search_history` | Find original snippets by text, source, project or device |
| `recent_context` | See what changed most recently |
| `get_conversation` | Read the selected conversation in chronological pages |

MCP lets the assistant look up older decisions on demand. [Auto-restore](docs/restore.md) works independently and supplies recent excerpts when you start a new chat.

## Check sync and manage history

- **Sync** shows messages by device, pending uploads and deletions, and the latest sync result. An uploaded message reached your exchange. The other computer still needs to sync to receive it.
- **Delete conversation** previews one thread. **Privacy & retention** previews whole conversations inactive for a chosen number of days across all projects. Automatic cleanup is off by default.
- **Before deleting, use Hecue Recall or legacy Hecue v0.2.0 or later on every device.** Sync both sides to apply deletions. Hecue Recall blocks reimports with the same message IDs. Source files, backups and other exports can remain. [Read about retention and optional relay cleanup](docs/sync.md#delete-history-and-set-retention).

## What stays private

- The local database at `~/.hecue/history.sqlite` contains **readable text**. Use disk encryption. Keep it outside Git and shared folders.
- Sync covers all projects in that archive. Deleting an original chat leaves its archive copy intact. Use a separate store and exchange for each trust boundary.
- A best-effort filter masks some common secrets. Review what you import. A client may send retrieved context to its model provider.
- The archive stores visible text. Attachments, running tasks, native sidebar state and model internals are outside its scope.

See [security and data handling](SECURITY.md). Hecue Recall is designed for personal archives. Client transcript formats vary. The project has no affiliation with OpenAI, Anthropic or Cursor.

## Help shape the next release

Want support for another tool? [Request an adapter](https://github.com/minhechen/hecue-recall/issues/new?template=feature.yml) with a tiny **invented** example. Fork the repo to add a parser or improve the translations. [The contributor guide](CONTRIBUTING.md) shows where to start.

If this saves you from explaining a decision twice, a GitHub star helps others find it.
