# Hecue v0.4.0 · Historical release notes

These notes document the original Hecue release, before the rename to **Hecue Recall**. The downloads, tags and CLI commands below refer to that release. [Run Hecue Recall from source](../README.md#run-from-source) for the current build.

## Choose the exact conversation for your next chat

You discussed a fix with Codex on your laptop. A newer chat on your desktop covers something else. Open the synced discussion in Hecue Desktop, choose **Use in next chat**, review the excerpt and select your Claude Code workspace. Confirm **Use once**, restart the client and approve the hook if prompted. Your next new chat in that folder gets the excerpt once. Your usual rule then resumes.

[**Mac · Apple silicon**](https://github.com/minhechen/hecue-recall/releases/download/v0.4.0/Hecue-0.4.0-mac-arm64.zip) · [**Mac · Intel**](https://github.com/minhechen/hecue-recall/releases/download/v0.4.0/Hecue-0.4.0-mac-x64.zip) · [**Windows · x64**](https://github.com/minhechen/hecue-recall/releases/download/v0.4.0/Hecue-0.4.0-win-x64.zip) · [Try the Hecue Recall demo](https://minhechen.github.io/hecue-recall/demo/?lang=en)

### See where a conversation came from

- The conversation list shows the device and whether a message was saved here or received. Give each computer a recognizable name under **Sync**. New messages and pairings use the new name. Older records keep theirs.
- In **Auto-restore → Message source**, choose this computer, received messages, all devices or one other device. A specific sender matches the name saved with each received message.
- **Compare locally** shows your selection alongside newer activity in the same project. Hecue checks timestamps and lets you decide which discussion to use. Comparing sends nothing to a model.
- **Use in next chat** works with Codex, Claude Code and Cursor. You can pick a retained conversation older than seven days. If the reviewed excerpt changes or expires before startup, Hecue sends nothing. Review it again or remove the pending choice to resume your previous rule.

[Restoration](https://github.com/minhechen/hecue-recall/blob/v0.4.0/docs/restore.md) stays off by default. A startup hook can share up to six messages with the selected client and its model provider. Your files and running tasks stay on the original computer.

### Same repository, different paths

Hecue can group chats from `~/work/orbit` and `D:\projects\orbit` under the same Git repository. If it cannot identify the repository, it tries the folder name and then `Personal`. Check the proposed label in the preview before importing.

Override a label for one import or choose **Use one project for all chats** for future imports and captures on this computer. **Combined view** includes older and received chats without relabeling them. MCP and restoration still use the saved labels.

### See what actually synced

On a [local network](https://github.com/minhechen/hecue-recall/blob/v0.4.0/docs/sync.md#pair-on-a-local-network) or through a bridge, **This connection** shows how much each computer has sent and received since it connected. An earlier sync time no longer hides an exchange in progress after reconnecting.

If both archives are empty, Hecue explains how to get the first message across. Import an existing chat on the computer that has it, or enable **Auto-capture** there and send a new message. Pairing still syncs saved messages and deletions across all projects.

### Import larger Codex sessions

- The file picker and Auto-capture now handle Codex logs up to **256 MiB**, with a 32 MiB limit per JSONL line.
- If you select a subagent log, **Select parent chat** takes you to the original conversation when Hecue can identify a unique match.
- Preview and Auto-capture report messages that exceed the 4 MiB sync event limit and keep the other supported messages.

### Choose from 13 languages

The desktop app, dashboard, CLI, website and offline demo now support **Traditional Chinese, Japanese, Korean, Spanish, Brazilian Portuguese, German, French, Russian, Hindi, Indonesian and Vietnamese** alongside English and Simplified Chinese. Use the globe button to save a language on each computer. Conversations stay in their original language.

### Upgrade and CLI

- **Upgrading from v0.3.3?** Existing Auto-capture rules keep their labels until you save [Project grouping](https://github.com/minhechen/hecue-recall/blob/v0.4.0/docs/capture.md#project-grouping) on that computer. Saving preserves capture progress. Reimporting the same chat under another label can create a duplicate.
- `import` and `hook` now follow local project grouping when you omit `--project`. Try `hecue import codex ./rollout.jsonl --dry-run` to check labels first.
- `restore-config` and `restore` add `--local-only`, `--device` and `--session`. An installed CLI hook with `--session` keeps using that conversation until removed. For one use, choose Desktop.
- Use `--lang` or `HECUE_LANG` for localized help and messages. Commands and structured output stay unchanged.

With Node.js 24 and Git, run `npx --yes github:minhechen/hecue-recall#v0.4.0 setup`. For a no-install preview, open the attached `hecue-demo.html` offline with sample chats.

Check the signature details below and compare your download with `SHA256SUMS` before opening it.

[Desktop guide](https://github.com/minhechen/hecue-recall/blob/v0.4.0/desktop/README.md) · [Sync troubleshooting](https://github.com/minhechen/hecue-recall/blob/v0.4.0/docs/sync.md#connected-but-missing-a-conversation) · [Languages](https://github.com/minhechen/hecue-recall/blob/v0.4.0/docs/localization.md) · [Full changelog](https://github.com/minhechen/hecue-recall/compare/v0.3.3...v0.4.0)
