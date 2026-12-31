# Open Handoff for Devin

For local Devin: the Devin CLI (`devin`) and the Devin Local agent in Devin Desktop. Slide decks, design canvases,
whiteboards, spreadsheets, data dashboards, docs, animated films and design systems as folders of files that open in
one local page where you view, edit and comment: `/open-handoff slides …`, `design …`, `whiteboard …`, `sheets …`,
`data …`, `docs …`, `motion …` or `page …`. Needs Node.js 22.18+.

## Where artifacts go

New artifacts go in the folder Devin works in: `artifacts/<slug>`. In a Git checkout the daemon adds
`artifacts/.gitignore` when it makes that folder, so they stay out of `git status` (delete the file to track them).

Devin starts the plugin's MCP server in the plugin's own folder, so the daemon takes the session's folder from its
hooks, which Devin runs with `DEVIN_PROJECT_DIR` set to the project's root.

To keep artifacts under your own Open Handoff folder instead (`~/OpenHandoff/<project>/<slug>`), run
`open-handoff config set artifactsLocation home` in your terminal. Whether Devin lets its agent write outside the
working folder was not measured. See [Settings](../../docs/settings.md).

## What it adds

- `plugin.json`: the manifest, in the root `plugin.json` layout ([Agent Plugins](https://github.com/agentplugins/agent-plugins-spec)),
  where Devin expands `${PLUGIN_ROOT}` in the MCP server's arguments. `platforms: ["local"]`: a cloud Devin session
  runs on a machine of its own, where a page on `127.0.0.1` is out of your reach, so the plugin loads only in the CLI
  and Devin Desktop;
- `.mcp.json`: the `Artifact`, `ArtifactData` and `ArtifactComments` tools (stdio, through the local daemon);
- `skills/open-handoff/`: the skill, carrying the daemon (`/open-handoff:open-handoff` in Devin);
- `hooks.json`: `SessionStart`, `UserPromptSubmit` and `Stop`.

## Opening artifacts

In Devin Desktop the agent opens a page in the app's own **Browser** tab, which shows `127.0.0.1` pages, when it may
use it. In the CLI, or when it cannot, it opens the page in your computer's browser (`Artifact {action: "open", url}`)
and gives you the link.

## Publish to a server

The plugin has no setting for it, and Devin's documentation does not say whether a plugin's MCP server gets the
environment `devin` starts in. Put the site in `~/.agents/open-handoff/preset.json`
(`{ "OPEN_HANDOFF_REMOTE": "https://artifacts.example.com" }`), or link one yourself with
`open-handoff remote add <name> <https://host>`. See [the plugins README](../README.md#use-a-server-instead-of-this-computer).

## Send to agent

Comments sent from the page reach Devin at session start, with your next message, or, when they arrive while it
works, by keeping its turn going (`Stop` with `decision: "block"`). The hooks answer in
Devin's format, which is Claude Code's: `hookSpecificOutput.additionalContext`, and `decision: "block"` on `Stop`.
Devin has no documented way to start a turn in an idle local session from outside, so the page says the comment waits
for your next message.

## Pages that ask a model

The plugin's profile has no `generate`, so a page that asks a model (`use("sample")`) is not offered Devin's own
model. `devin -p` prints one answer, but how to run it with no tools at all is not documented.

## What was checked

Read from Devin's plugin, hook and MCP documentation (Devin CLI 3000.16). Not run in Devin itself: the built
`dist/plugins/devin` was driven the way the documentation says Devin drives it. The MCP server was started in the plugin's
folder with `${PLUGIN_ROOT}` expanded and `PLUGIN_ROOT` set. The hook commands were run through `sh` with Devin's
stdin (`hook_event_name`, `session_id`) and `DEVIN_PROJECT_DIR`. The session was registered with the project's
folder, a whiteboard made through the tools landed in `<project>/artifacts/`, owned by `devin:<session>`, and
messages that waited came back as added context and as `Stop`'s reason. Not checked: Windows (the shell Devin runs a
hook command in there), and Devin Desktop running several sessions from one background process, where the daemon
needs a conversation ID or a unique match to route comments.
