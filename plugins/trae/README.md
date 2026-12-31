# Open Handoff for Trae

[简体中文](README.zh-CN.md)

For Trae, ByteDance's AI IDE (`Trae.app`, the international edition). Slide decks, design canvases, whiteboards,
spreadsheets, data dashboards, docs, animated films and design systems, each a folder of files that opens in one local
page where you view, edit and comment: `/open-handoff slides …`, `design …`, `whiteboard …`, `sheets …`, `data …`,
`docs …`, `motion …` or `page …`. Needs Node.js 22.18+ on the PATH: Trae runs the plugin's MCP server and hooks with the
`node` it finds there.

Trae does not document its plugin format. This plugin is written for Trae 3.6.38 on macOS, from what the app itself
loads and from its code: see [What was checked](#what-was-checked), which also says what was not. The
[Trae plugin](https://docs.trae.ai/plugin/what-is-trae-plugin) in Trae's docs is something else: ByteDance's extension
for VS Code and JetBrains IDEs, which this plugin does not cover.

## What it adds

| Part | File | What it does |
|---|---|---|
| Manifest | `.trae-plugin/plugin.json` | the name, the version, a description, the icon, and the two paths below |
| MCP server | `.mcp.json` | the server `open-handoff`, with the `Artifact`, `ArtifactData`, `ArtifactComments` and `ShowArtifact` tools: `node ./skills/open-handoff/scripts/open-handoff.mjs mcp --harness trae --no-workspace` (stdio, through the local daemon) |
| Skill `open-handoff` | `skills/open-handoff/` | the skill, which says how to begin with the tools, with the runtime and the editors in `vendor/` |
| Icon | `assets/icon.png` | |

Trae starts one MCP server per window, in the plugin's folder, so the server names no folder of its own
(`--no-workspace`). `${workspaceFolder}` in its arguments would give it the window's, but Trae does not start a server
that uses it in a window with no folder open.

## Where artifacts go

New artifacts go in the chat's folder: `artifacts/<slug>`, owned by the chat (`trae:<session id>`). Trae names the chat
with each tool call (`chatSessionId`), and the hooks have told the daemon which folder that chat works in. Without the
hooks, or in a window with no folder, new artifacts go to `~/OpenHandoff/artifacts/<slug>`. To keep all of them there,
turn that on in the page's settings or run `open-handoff config set artifactsLocation home` in your terminal
([settings](../../docs/settings.md)).

The agent shows a page by its link, in your browser.

## Send to agent

Trae cannot start a turn by itself for a comment. What you send from a page reaches the chat that owns the artifact:

- in the result of the agent's next Open Handoff call, while it works;
- at the end of the turn: the `Stop` hook has the agent go on with it (at most 10 times in a row, the hook's
  `loop_limit`);
- with your next message, or when the chat is opened again, when it was idle.

### Hooks

| Event | What it does |
|---|---|
| `SessionStart` | registers the chat and its folder, and gives what waits for it |
| `UserPromptSubmit` | gives what waits, with your message |
| `Stop` | gives what came while the agent worked, and has it go on |

They answer in the `claude-code` hook dialect, which Trae reads.

For manual setup, add these entries to `~/.trae/hooks.json`:

```json
{
  "version": 1,
  "hooks": {
    "SessionStart": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"$HOME/.trae/plugins/local/open-handoff/current/skills/open-handoff/scripts/open-handoff.mjs\" hook SessionStart --harness trae",
            "timeout": 30
          }
        ]
      }
    ],
    "UserPromptSubmit": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node \"$HOME/.trae/plugins/local/open-handoff/current/skills/open-handoff/scripts/open-handoff.mjs\" hook UserPromptSubmit --harness trae",
            "timeout": 30
          }
        ]
      }
    ],
    "Stop": [
      {
        "loop_limit": 10,
        "hooks": [
          {
            "type": "command",
            "command": "node \"$HOME/.trae/plugins/local/open-handoff/current/skills/open-handoff/scripts/open-handoff.mjs\" hook Stop --harness trae",
            "timeout": 30
          }
        ]
      }
    ]
  }
}
```

## Limits

- **Two copies of the hooks.** Trae can also import plugins and hooks of Claude Code and Codex (the switches under
  **Load Settings** in its settings). With Open Handoff installed in one of those and its switch on, Trae may run that
  app's hooks and server too, which then speak for the other app. Turn the switch off, or keep one of the two.
- **Agent permissions.** Commands Trae's agent runs carry `TRAE_CHAT_SESSION_ID`, so
  [what an agent may not do](../../docs/settings.md#agent-permissions) is refused there too: `agents install`, for one,
  is yours to run in a terminal of your own.
- **Sharing server.** The plugin has no settings: name a server in `preset.json`
  ([connecting agents](../../docs/connecting-agents.md)).
- **A page that asks a model** (`use("sample")`) is offered Trae's own model only if Trae's MCP client declares sampling.

## When something is wrong

- `open-handoff agents list` says what is installed, whether the hooks are there, and whether there is another copy.
- The tools are missing: open a new window, look for `open-handoff` in **Marketplace → Manage → MCP**, and check that
  `node --version` in a terminal is 22.18 or later.
- Comments do not arrive: run `open-handoff agents repair trae`.
- `open-handoff doctor --harness trae`, run in the project's folder, says where its artifacts go and checks the daemon.

## What was checked

On 2026-12-22, with Trae 3.6.38 (international, signed in) on macOS:

- Trae loaded the built plugin from `~/.trae/plugins/local/open-handoff/current` when a window opened, and started its
  MCP server within seconds, in a window with a folder and in one with none. It listed the tools, and **Manage → MCP**
  shows the server connected. With only the plugin installed, the chat box's **+ → Skills** menu lists `open-handoff`.
- A plugin right in `open-handoff/`, one whose servers are written in the manifest, and a server with
  `${workspaceFolder}` in a window with no folder were tried: the first two are not loaded, the last does not start.
- The `agents` end-to-end suite installs, updates and removes it in a fake Trae, then runs the `SessionStart` hook by the
  command in `hooks.json` and the MCP server from `.mcp.json`, with the input Trae gives by its code: the artifact lands
  in the chat's folder. Unit tests cover the files, the hooks' answers and what happens to a hooks file of your own.

Read from Trae's code, and not yet seen in a chat:

- that `chatSessionId` in a tool call, `session_id` in a hook's input and `TRAE_CHAT_SESSION_ID` are the same id. If they
  were not, artifacts would go to `~/OpenHandoff` and comments would wait for the chat's next call;
- that Trae runs the hooks in `~/.trae/hooks.json` and goes on after a `Stop`;
- the card `ShowArtifact` shows in a chat.

Not tried: Windows (beyond the project's CI), Linux, and the China edition.
