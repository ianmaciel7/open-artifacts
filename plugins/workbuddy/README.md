# Open Handoff for WorkBuddy

[中文](README.zh-CN.md)

For WorkBuddy, Tencent's desktop AI work assistant, built on its CodeBuddy Code agent command line. Slide decks,
design canvases, whiteboards, spreadsheets, data dashboards, docs, animated films and design systems as folders of
files that open in one local page where you view, edit and comment: `/open-handoff slides …`, `design …`,
`whiteboard …`, `sheets …`, `data …`, `docs …`, `motion …` or `page …`. Needs Node.js 22.18+.

Checked with WorkBuddy AI, the international build ([workbuddy.ai](https://workbuddy.ai)), 5.12.3 on macOS. The
mainland-China WorkBuddy build and Windows were not checked.

## Where artifacts go

New artifacts go in the task's working folder: `artifacts/<slug>` (a task's folder is `~/WorkBuddy AI/<timestamp>/`
unless you pick another), owned by the task's session (`workbuddy:<session id>`). In a Git checkout the daemon adds
`artifacts/.gitignore` when it makes that folder, so they stay out of `git status` (delete the file to track them).

WorkBuddy's `SessionStart` hook input names no folder, so the hook takes the task's folder from
`CODEBUDDY_PROJECT_DIR`.

To keep artifacts under your own Open Handoff folder instead (`~/OpenHandoff/<project>/<slug>`), run
`open-handoff config set artifactsLocation home` in your terminal. Whether WorkBuddy lets its agent write outside the
working folder without asking was not measured; when it does not, the agent sends the files through the daemon. See
[Settings](../../docs/settings.md).

## What it adds

- `.codebuddy-plugin/plugin.json`: the manifest, with one setting, `remote` ([Publish to a server](#publish-to-a-server)).
  WorkBuddy reads `.codebuddy-plugin/`, then `.workbuddy-plugin/`, then `.claude-plugin/`;
- `.mcp.json`: the MCP server `open-handoff`, with the `Artifact`, `ArtifactData` and `ArtifactComments` tools
  (stdio, through the local daemon). It runs `scripts/open-handoff.mjs mcp --harness workbuddy`. WorkBuddy loads the
  tools as deferred tools, `mcp__open-handoff__Artifact` and so on; WorkBuddy's command line on its own names them
  `mcp__plugin_open_handoff_open_handoff__Artifact`;
- `SKILL.md`, `reference/`, `scripts/` and `vendor/`: the skill, carrying the daemon, at the plugin's root;
- `hooks/hooks.json`: `SessionStart`, `UserPromptSubmit` and `Stop`. Each is one shell command,
  `node "${CODEBUDDY_PLUGIN_ROOT}/scripts/open-handoff.mjs" hook <event> --harness workbuddy`: WorkBuddy runs a
  hook's `command` through the shell and ignores `args`, unlike Claude Code;
- `assets/icon.png`: the icon.

The other plugins carry the skill in `skills/open-handoff/`. WorkBuddy loads every `SKILL.md` under a plugin's
`skills/` folder, nested ones too, so there the type skills the skill carries in `vendor/artifact-types/` became nine
more skills, and an agent that picked one (`docs`, say) ran that type's own scripts without the daemon. At the root,
WorkBuddy loads `SKILL.md` alone, and its slash menu lists only `open-handoff`.

## Opening artifacts

`Artifact {action: "open", url}` gives WorkBuddy's agent the page's link (the profile does not open the computer's
browser), and the agent shows the page in WorkBuddy's own preview panel. You can open the link in a browser too.

## Publish to a server

The plugin has one setting, `remote`: the address of an Open Handoff server (`userConfig.remote`, as in the Claude
Code plugin). It reaches the daemon as `OPEN_HANDOFF_PLUGIN_REMOTE`, used only when `OPEN_HANDOFF_REMOTE` is unset,
and takes effect when the daemon next starts. WorkBuddy showed no place to set it: it is
`pluginConfigs["open-handoff@open-handoff"].options.remote` in `~/.workbuddy-ai/settings.json`.
`~/.agents/open-handoff/preset.json` (`{ "OPEN_HANDOFF_REMOTE": "https://artifacts.example.com" }`) works however
WorkBuddy was started, and `open-handoff remote add <name> <https://host>` links a server yourself. See
[the plugins README](../README.md#use-a-server-instead-of-this-computer).

## Send to agent

Comments and requests sent from the page reach the task that made the artifact:

- with your next message (`UserPromptSubmit`);
- at the start of the task's next turn (`SessionStart`, as added context);
- at the end of a turn, by keeping it going (`Stop` with `decision: "block"`).

Not while the task is idle: nothing can start a turn there (the profile says `wakesIdle: false`), and the page says the
task gets them on its next turn. WorkBuddy's desktop app takes no plugin MCP server for a channel, and it reclaims a
task's runtime, its MCP servers included, 30 seconds after a turn ends (`WORKBUDDY_TURN_END_RECLAIM_MS`). So the
plugin's MCP server stops then and starts again with the next turn, and `SessionStart` runs at the start of every
turn; the daemon keeps running. That is normal.

The artifact's page knows the task is there by these hooks: once one of them ran it shows the task as idle, as working
while a turn works on the artifact, and as offline only after two hours with no hook (no new turn), or before any hook
of the task ran.

The hooks answer in Claude Code's format (`hookSpecificOutput.additionalContext`, and `decision: "block"` on `Stop`):
the profile's hook dialect is `claude-code`.

The hooks and the agent's own commands have `CODEBUDDY_SESSION_ID`, and the hooks register the session with the task's
folder. WorkBuddy gives MCP servers no session variable, and every task runs in the one app process (the MCP server's
`CODEBUDDY_PROJECT_DIR` is `~/WorkBuddy`, not the task's folder).
The daemon uses a process or recent hook only when it identifies one session. If several sessions match, check
`root` for the folder. The new artifact has no owner, and comments wait until a session takes it over.

## Pages that ask a model

The plugin's profile has no `generate`, so a page that asks a model (`use("sample")`) is not offered WorkBuddy's own
model; such a page offers the others found on this computer.

## What was checked

WorkBuddy AI 5.12.3 on macOS, with its bundled command line (2.181.0), on 2026-12-08:

- Install: a marketplace added from the published repository's layout or a local folder, and
  `open-handoff@open-handoff` installed from it. The command line inside the app (`plugin marketplace add`,
  `plugin install`, `plugin update`) works run with `CODEBUDDY_FORCE_LITE_WB_BUNDLE=1` and
  `CODEBUDDY_CONFIG_DIR=~/.workbuddy-ai`. A plugin change applies to new tasks.
- WorkBuddy loads one skill from the plugin, and its slash menu lists `open-handoff` alone. Choosing it and asking
  for an artifact goes through the daemon; the artifact lands in the task folder's `artifacts/`, owned by
  `workbuddy:<session id>`.
- The three hooks run, `SessionStart` at the start of every turn, and register the session with the task's folder
  (`CODEBUDDY_PROJECT_DIR`).
- The MCP tools are there, as deferred tools (`mcp__open-handoff__Artifact`, …).
- A request sent from a page reached the task with the next message, was marked done, and its reply was recorded.
- The agent showed the page in WorkBuddy's preview panel from the link.
- The MCP server stops 30 seconds after each turn and starts again with the next; the daemon keeps running.

Not checked: the mainland-China WorkBuddy build, and Windows.
