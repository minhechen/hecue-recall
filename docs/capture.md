# Capture conversations

Open Hecue Recall Desktop or run `hecue-recall setup`. Choose **Import** to review an existing transcript or **Auto-capture** to save future messages. Use the project-specific [hooks](#capture-new-messages-automatically) below if only one project should be captured. To bring recent messages into a new chat, enable [Auto-restore](restore.md) separately.

## Project grouping

Open **Project grouping** from Import or Auto-capture. On upgrade, existing capture rules keep their labels until you choose **Save on this computer**.

- **Detect automatically** is the default for new archives. Conversations from one tool can belong to different projects. Hecue Recall first checks the Git URL recorded with the conversation, then the nearest repository’s `origin` in `.git/config` under your home directory. GitHub labels use lowercase `owner/repo`. Other hosts keep the hostname, as in `git.example.org/team/repo`. If neither lookup works, Hecue Recall tries a safe folder name, then `Personal`.
- **Use one project for all chats** sets one name for future imports and captures across tools in this local archive. **Combined view** also lists earlier and received conversations with their original labels. Auto-restore and MCP still filter by saved label.

Saving preserves capture positions, enabled tools and sync scope. Reimporting the same conversation under a different label can create a second copy. Check the preview on each computer, especially when folder names differ. See [what detection reads locally](../SECURITY.md#local-access).

## Turn on Auto-capture

1. Open **Auto-capture** on the computer where you use Codex, Claude Code or Cursor. Review the grouping above.
2. Turn on the switch for that tool. Each tool starts off. Hecue Recall records the current file positions without changing the tool’s configuration or installing hooks.
3. Send a harmless test message and look for it in Hecue Recall. The panel shows a message count and **Last checked** or **Last saved**.

While Desktop or `hecue-recall setup` is running, Hecue Recall checks for new JSONL conversations and additions to existing ones. It catches up after reopening if the files are still available. The rule stays local to this archive. Saved messages are readable locally and included in sync. **Avoid combining hooks and transcript capture for the same chat.** A tool can assign different IDs to the same message.

Turn the switch off to stop collection. Saved messages remain. Each activation starts at the current end of existing files. Use manual import for earlier messages, including anything written while the switch was off.

Auto-capture checks the default folders below, up to 5,000 entries per tool, subject to the [file limits](#find-a-recent-conversation). It skips hidden entries, linked files and known subagent records. Recent files are checked about every 1.5 seconds. New files can take 15 seconds to appear. Larger backlogs arrive over several passes. Use manual import for Cursor Markdown exports, older Codex logs containing only `response_item` records and files that were replaced or truncated.

## Find a recent conversation

Run `hecue-recall setup` (or `npm run setup` from a checkout). The private link opens a local browser tab. To open it yourself, use `hecue-recall setup --no-open`. Keep the terminal open and the link private. Add `--device "Laptop"` to label new imports.

Choose a file and select **Preview file**. You can preview without entering a project name. Review the excerpt and suggested labels. To override them, check **Choose one project for this import only**, enter a name and preview again. This leaves your default unchanged.

**Import into Hecue Recall** saves all supported messages in the file. If the transcript changes while you review it, scan again and preview the new version. A preview expires after five minutes. Use **Import** to add another chat.

The picker checks file metadata only and lists up to 12 recent files per tool. It skips hidden entries, links, empty files and known subagent directories. It limits directory depth and examines up to 5,000 entries per tool. Use the [CLI](#import-one-file) for custom paths or older sessions.

**No supported messages?** A Codex subagent can share the same folder as your main chat. Hecue Recall skips its instructions. If the preview identifies a unique parent file, choose **Select parent chat**, then **Preview file** and **Import into Hecue Recall**. If that option is missing, preview a different rollout containing your own question.

**File limits for the picker and Auto-capture.** Hecue Recall supports Codex files up to 256 MiB with at most 32 MiB per JSONL line. Claude Code and Cursor files are limited to 16 MiB each.

Each saved message must fit in a 4 MiB sync event, including metadata and JSON encoding. The preview and Auto-capture show how many messages exceed that limit. Hecue Recall skips those messages and keeps the rest.

## Import one file

Run these examples with a file you have reviewed. The `--project` flag is optional for `import` and `hook`. Omit it to follow local [project grouping](#project-grouping), or pass it to override the label for that command. Try `hecue-recall import codex ./rollout.jsonl --dry-run` to see the detected labels before saving.

```sh
hecue-recall import codex ./rollout.jsonl --project Orbit
hecue-recall import claude ./session.jsonl --project Orbit
hecue-recall import cursor ./conversation.jsonl --project Orbit
hecue-recall import cursor ./export.md --project Orbit
```

| Client | Files to look for | What the importer reads |
| --- | --- | --- |
| Codex | `~/.codex/sessions/YYYY/MM/DD/rollout-*.jsonl` | User and assistant events, including structured question replies. Falls back to message records for older exports. |
| Claude Code | `~/.claude/projects/<project>/<session>.jsonl` | User and assistant text blocks in the main conversation. Skips known metadata, sidechains and compaction summaries. |
| Cursor | `~/.cursor/projects/<project>/agent-transcripts/` or a Markdown chat export | JSONL role and content records or Markdown turns separated by horizontal rules and labeled `**User**` and `**Cursor**`. |

Export formats vary by client version. The parser skips unrecognized records and malformed JSONL lines. Retry after the client finishes writing a file. Some exports omit timestamps or session IDs. Keep input files distinct and retain their names when reimporting. Reformatting a file can change line-based message IDs.

For an active file, add `--watch` to the import command. In watch mode, Codex capture waits for visible message events to avoid recording a prompt twice while the client is still writing. If an older Codex export contains only `response_item` records, import it once after the session ends. Codex sessions marked as subagents are skipped in both modes.

## Capture new messages automatically

These optional hooks run inside a trusted project. Turn off **Auto-capture** for that tool before adding hooks to avoid duplicate messages.

Install the CLI on the machine running your AI client. When upgrading, edit each custom `hecue hook` entry in place to call `hecue-recall hook` with the same arguments. Keep the old CLI until all clients have switched. Check that `hecue-recall` is on **the client's PATH**. For a source checkout you can replace the command name below with the absolute paths to Node and the entry point, for example `/opt/homebrew/bin/node /path/to/hecue-recall/src/cli.mjs`.

1. Pick one client below. Merge its entries into the existing JSON in your project. Keep other hooks in place.
2. Replace `Orbit` with a project label of your choice. Quote labels containing spaces as shell arguments inside the JSON string.
3. Keep these settings local. Check Git status before committing any project changes. Restart the client, then review and trust the hooks if prompted.
4. Send a harmless prompt such as “What is the capital of Portugal?” and search your local archive for “Portugal”. Check the reply appears after the turn ends.

**Privacy** — Prompt hooks fire before the AI service accepts the request. They can record canceled or blocked prompts, pasted code and editor context. Use file import instead if you need to review each message before capture. The adapters only select text fields, but exports can include sensitive details in ordinary text. Review what you store before enabling sync or giving an AI client access through MCP.

### Codex

Merge into `.codex/hooks.json` in a trusted project. Use `/hooks` to review the commands in the CLI. See [Codex hooks](https://learn.chatgpt.com/docs/hooks).

```json
{
  "hooks": {
    "UserPromptSubmit": [
      { "hooks": [{ "type": "command", "command": "hecue-recall hook codex --project Orbit" }] }
    ],
    "Stop": [
      { "hooks": [{ "type": "command", "command": "hecue-recall hook codex --project Orbit" }] }
    ]
  }
}
```

### Claude Code

Merge into `.claude/settings.local.json` for this project. See [Claude Code hooks](https://code.claude.com/docs/en/hooks).

```json
{
  "hooks": {
    "UserPromptSubmit": [
      { "hooks": [{ "type": "command", "command": "hecue-recall hook claude --project Orbit" }] }
    ],
    "Stop": [
      { "hooks": [{ "type": "command", "command": "hecue-recall hook claude --project Orbit" }] }
    ]
  }
}
```

### Cursor

Merge into `.cursor/hooks.json`. See [Cursor hooks](https://cursor.com/docs/hooks).

```json
{
  "version": 1,
  "hooks": {
    "beforeSubmitPrompt": [{ "command": "hecue-recall hook cursor --project Orbit" }],
    "afterAgentResponse": [{ "command": "hecue-recall hook cursor --project Orbit" }]
  }
}
```

## Coverage and removal

Each hook reads one JSON object from standard input. Prompt and reply events arrive separately. An interrupted request can leave a prompt without a reply. A missing session ID, an empty answer or an unsupported event adds no message. No tool calls, thinking blocks or image attachments are requested by these configurations.

Remove only the `hecue-recall` commands from the selected file and restart the client to stop future capture. Removing a hook leaves existing local and synced records intact.

## Follow a folder

```sh
hecue-recall import claude ./reviewed-project --project Orbit --dry-run
hecue-recall import claude ./reviewed-project --project Orbit --watch
```

The initial scan imports the whole selected tree. Every 10 seconds, watch mode reparses changed files. It skips symlinks, hidden entries, `subagents` and `node_modules`. Use `--interval 30` to change the period. Choose a trusted directory. With `--project Orbit`, all supported files under it receive that label, including Markdown files in Cursor mode. Imports do not track source deletions.

Watch mode retries files it could not read or save. It reports the affected path on stderr and continues importing other files in the directory. File imports are transactional, so a failed file can be retried after repair. Malformed JSONL lines are still skipped.

### Keep unrelated exports separate

For exports without a native session ID, Hecue Recall uses the filename relative to the import root. Two different conversations named `chat.md` in the same project can otherwise merge on sync. Give each collection a different namespace from the first import.

```sh
hecue-recall import cursor ./laptop/chat.md --project Orbit --namespace laptop
hecue-recall import cursor ./desktop/chat.md --project Orbit --namespace desktop
```

Keep the same namespace and input root when reimporting a collection, including a copy on another computer. Changing either can create a second copy. Existing imports keep their original IDs and native session IDs always take precedence. Namespaces only distinguish fallback IDs. They do not control access or sync. For exports without timestamps Hecue Recall uses import time and the original message order.

## Optional start a session with recent context

Use [Auto-restore](restore.md) to give a new Codex, Claude Code or Cursor chat the latest eligible conversation from a chosen project. Desktop lets you preview the excerpts, choose a workspace and optionally limit restoration to received messages. The client may send these excerpts to its model provider. For retrieval on demand, use [MCP](mcp.md).

Legacy `hecue recall --project Orbit` hooks need the old CLI until you change the executable to `hecue-recall`. The `recall` command keeps its original output, with titles and excerpts from up to four recent conversations. Remove the old `recall` entry before enabling Auto-restore in the same workspace to avoid sending both sets of excerpts. Leave your prompt and response capture hooks in place.
