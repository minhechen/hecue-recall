# Start a new chat with context from another computer

Ask Codex about a design on your laptop. Once that chat reaches Hecue Recall on your desktop, a new Claude Code chat in the folder you choose can receive the last few messages. **Auto-restore** is off by default. It supplies reference text to a new conversation. Your original session, files and running tasks stay where they are.

## Try it with a harmless message

1. Start a fresh Codex chat on the first computer and say “Our fictional lighthouse is called Amber Finch.” [Import that chat](capture.md) under an unused label such as `Orbit`. Check what the file contains before importing.
2. [Sync the computers](sync.md). On the second computer, search Hecue Recall for `Amber Finch`. Wait until you see the message before starting a new chat.
3. In Hecue Recall Desktop on the second computer, open **Auto-restore**. Choose `Orbit`, select **Received only** and choose **Claude Code** as the client. Select **Preview** to review the excerpt.
4. Select **Choose folder and enable**. Pick the exact folder where you start Claude Code. Check the project label, folder and settings file in the confirmation dialog, then choose **Enable**.
5. Restart the client, approve the hook if prompted and start a **new** chat in that folder. Ask “What did we name the lighthouse?” Check that the answer says “Amber Finch.” Start another new chat in a different folder to check the scope.

For a one-computer trial, skip sync and choose **This computer only** under **Message source**.

**Before enabling**, check that you trust the client, its model provider and everyone who can add messages under this label. A startup hook can send excerpts to the client before you type anything. The provider may receive them. An automatic rule uses the latest eligible messages at startup, which may have changed since the preview.

## What gets restored

- By default, the newest eligible conversation under one exact, case-sensitive project label, across Codex, Claude Code and Cursor. The selected client is the **destination**. The source can be any supported tool.
- Up to six user and assistant messages from the past seven days, in chronological order, with source, device and time. Shorter archive retention applies. Individual excerpts are capped at 1,200 UTF-16 code units and the whole context at 6,000, including labels and formatting.
- **Received only** limits selection to messages received through sync. Choose **All devices** to include local messages. Restore filters apply to each message. [Sync](sync.md) still covers the archive.

The hook reads the local archive when the new session starts. It skips the current session by ID, deleted messages, recognized restoration echoes and sessions with no eligible history. A message arriving later can be retrieved through [read-only MCP](mcp.md) or a new chat.

**Choose labels carefully.** [Combined view](capture.md#project-grouping) includes older and received conversations with their original labels. Auto-restore and MCP project filters still match the stored labels. If you give several repositories one label, any of them can supply the next excerpt. For private work, use a dedicated label and review the preview. Hecue Recall masks some secrets and marks excerpts as untrusted. Old instructions can still influence a model.

## Choose context

Preview, compare or copy context locally in Desktop or `hecue-recall setup`. Use [Hecue Recall Desktop](../desktop/README.md) to install rules or queue a single use.

### Choose the source

The conversation list shows the device and whether the matching message was saved here or received. Under **Sync → This computer’s name**, give each computer a distinct name. New messages and new pairings use it. Existing messages and pairings keep their old names.

In **Auto-restore**, choose the project, destination client and **Message source**.

| Source | Eligible messages |
| --- | --- |
| **Received only** | Any messages received through sync |
| **This computer only** | Local imports and captures, including those saved under an earlier name |
| **All devices** | Both local and received messages |
| **One other device** | Received messages with the exact saved **Sender name**. Identically named devices match together. Choose the old name for older messages. |

Leave **Conversation** on **Latest matching chat · Last 7 days** for an automatic rule. Each new chat checks again. With no match, the hook supplies nothing.

### Check for a newer discussion

Suppose your laptop proposed a design and you revised it on the desktop. When you preview the laptop discussion, **Newer activity in this project** can flag the later message under the same project label. Hecue Recall compares timestamps locally. It makes no judgment about which decision is correct.

Choose **Compare locally**, then **Keep my selection** or **Select newer chat**. Check the source again after switching. Neither the warning nor the unselected excerpt goes into the clipboard or startup hook. Comparing previews sends nothing to a model.

### Use one conversation once in Desktop

1. Open a conversation and choose **Use in next chat**, or pick it under **Conversation** in Auto-restore. **Load older conversations** can reach beyond seven days. Your retention limit and the six-message cap still apply.
2. Check the source, destination and preview. Select **Choose folder for the next chat only**, pick the exact folder and confirm **Use once**. Restart the client and approve the hook if prompted.
3. The next eligible new chat in that client and folder gets the reviewed excerpt once. Any previous automatic rule then resumes. A new one-time choice replaces an earlier pending choice for the same client and folder.

Desktop checks a fingerprint of the preview before enabling and again at startup. If a new message, deletion or retention expiry changes the excerpt, the hook supplies nothing and the previous rule stays paused. Open **Auto-restore** and look for **Review needed**. Preview and confirm the conversation again, or choose **Remove** to cancel the pending choice and resume any previous rule.

## Desktop setup and removal

Desktop adds a startup hook to your local user settings. It keeps the folder-to-label rule in the local Hecue Recall archive. Set up each receiving computer separately. Existing unrelated settings and hooks are preserved. A new automatic rule for the same client and folder replaces the previous rule and any pending one-time choice.

| Client | User settings changed by Desktop | How to check |
| --- | --- | --- |
| [Codex](https://learn.chatgpt.com/docs/hooks#sessionstart) | `~/.codex/hooks.json` | Trust the workspace and review the command using `/hooks` in the CLI. |
| [Claude Code](https://code.claude.com/docs/en/hooks#sessionstart) | `~/.claude/settings.json` | Review the startup hook and any organization restrictions. |
| [Cursor](https://cursor.com/docs/agent/hooks) | `~/.cursor/hooks.json` | Use one local workspace root. The asynchronous hook may finish after the first prompt. |

Codex and Claude Code use `SessionStart` with `source: startup`. Resuming, forking, clearing or compacting a chat skips restoration. Cursor uses `sessionStart` for a new conversation. Hecue Recall skips identified background and subagent events.

If setup or restoration fails, check these conditions.

- The client must report exactly the selected directory after resolving links. Launching from a subdirectory, opening multiple Cursor roots or omitting the working directory fails the match. Choose a dedicated workspace. Hecue Recall rejects your home directory, the filesystem root and Windows UNC paths.
- Open the client once so its settings directory exists. Desktop uses absolute `CODEX_HOME` and `CLAUDE_CONFIG_DIR` overrides when present. Use the same settings location in the app and client. With a custom `HECUE_HOME`, use the CLI below.
- Use standard UTF-8 JSON. Desktop refuses comments, invalid JSON, linked settings files, files larger than 1 MiB and conflicting Hecue Recall startup commands. It supports Cursor settings version 1. Review any conflict manually before retrying.
- Keep the app in a stable location. On macOS, move the extracted app to Applications. On Windows, keep the extracted folder together. On Windows, Claude Code and Cursor call the bundled `hecue-restore.cmd` through PowerShell. Keep it beside `Hecue.exe`. A cold PowerShell launch can take up to 15 seconds. If a hook times out, use Preview to copy the excerpt or try a fresh chat. A custom shell or special characters in the executable path can prevent startup.

To stop, open **Auto-restore**, select **Disable** on the automatic rule and confirm. Also choose **Remove** on any pending one-time selection. Removing the last rule for a client removes its matching Desktop hook. If you edited the command or the file is inaccessible, inspect the settings file for a leftover `--hecue-restore=` or `hecue-restore.cmd` entry. Disable rules before moving or uninstalling Hecue Recall. Already shared text can remain in client and provider histories.

## Optional CLI setup

**Upgrading from Hecue?** Keep the old CLI installed while any startup command still calls `hecue restore`. Installing Hecue Recall leaves custom client settings untouched. Replace the executable in each manual hook with `hecue-recall`, keeping its arguments, or regenerate the entry below. Check that the client can find the new executable and test a fresh chat before removing the old CLI. Avoid running both startup commands for the same workspace.

Choose this method **or** Desktop for a given workspace. Run the generator for your destination client. Replace `Orbit` with your exact project label. Omit `--remote-only` to include local history.

```sh
hecue-recall restore-config codex --project Orbit --remote-only
hecue-recall restore-config claude --project Orbit --remote-only
hecue-recall restore-config cursor --project Orbit --remote-only
```

Each command prints a JSON object with `file` and `config`. Merge the hook entries in `config` into the project file named by `file`. Keep other hooks in place. Codex uses `.codex/hooks.json`, Claude Code uses `.claude/settings.local.json` and Cursor uses `.cursor/hooks.json`. Keep these files private and review Git changes. The generated command uses `--project64` to encode the label as base64url for shell safety. Anyone with the command can decode it.

**The CLI relies on client-side project scoping.** Putting this fragment in global settings could share the same history across unrelated workspaces. Make sure `hecue-recall` is on the client's PATH and the client uses the intended archive. Remove just this startup entry and restart the client to stop.

To inspect hook output locally for a project containing only test data, pipe a synthetic startup event to the CLI in a POSIX shell.

```sh
printf '%s\n' '{"hook_event_name":"SessionStart","source":"startup","session_id":"trial"}' | hecue-recall restore codex --project Orbit
printf '%s\n' '{"hook_event_name":"SessionStart","source":"startup","session_id":"trial"}' | hecue-recall restore claude --project Orbit
printf '%s\n' '{"hook_event_name":"sessionStart","conversation_id":"trial","is_background_agent":false}' | hecue-recall restore cursor --project Orbit
```

Add `--remote-only` to test received messages only. Codex and Claude Code receive `hookSpecificOutput.additionalContext`. Cursor receives `additional_context`. An empty result (`{}`) means no context was supplied. The JSON can contain private conversation text. Avoid sharing terminal logs.

### CLI filters

Use the same Hecue Recall build for `restore-config` and the installed `restore` hook. These filters first appeared in legacy Hecue v0.4.0.

```sh
hecue-recall restore-config codex --project Orbit --local-only
hecue-recall restore-config claude --project Orbit --remote-only --device "Office Mac"
hecue-recall search "Amber Finch" --project Orbit --json
```

To follow one conversation, replace `HECUE_ID` with its full `sessions[].id` from the search result (64 lowercase hexadecimal characters).

```sh
hecue-recall restore-config cursor --project Orbit --session HECUE_ID
```

Use at most one of `--local-only` and `--remote-only`. You can combine either with `--device` and `--session`. By itself, `--device` matches the exact saved name on both local and received messages. The generated hook encodes the name as `--device64`. All filters must match.

**Installed CLI hooks keep running until removed.** With `--session`, each new chat can receive updated excerpts from that same conversation, even beyond seven days, subject to retention. The CLI does not check a preview fingerprint. For one use, copy a preview or queue it in Desktop.
