# Open Handoff for Grok Build

For xAI's Grok Build (the `grok` command line and its terminal UI). Slide decks, design canvases, whiteboards,
spreadsheets, data dashboards, docs, animated films and design systems as folders of files that open in one local page
where you view, edit and comment: `/open-handoff slides …`, `design …`, `whiteboard …`, `sheets …`, `data …`,
`docs …`, `motion …` or `page …`. Needs Node.js 22.18+.

## Where artifacts go

New artifacts go in the folder Grok works in: `artifacts/<slug>`. In a Git checkout the daemon adds
`artifacts/.gitignore` when it makes that folder, so they stay out of `git status` (delete the file to track them).

`open-handoff config set artifactsLocation home` keeps them under your own Open Handoff folder instead
(`~/OpenHandoff/<project>/<slug>`). Whether Grok lets its agent write there without asking was not measured; when it
does not, the agent sends the files through the daemon. See [Settings](../../docs/settings.md).

## What it adds

- `.grok-plugin/plugin.json`: the manifest;
- `.mcp.json`: the `Artifact`, `ArtifactData`, `ArtifactComments` and `ShowArtifact` tools (stdio, through the local
  daemon);
- `skills/open-handoff/`: the skill, carrying the daemon;
- `hooks/hooks.json`: `SessionStart`, `PostToolUse` and `Stop`.

Grok looks for skills in nested folders too, so besides `open-handoff` it lists each type's own skill that the
plugin carries (`slides`, `docs`, `whiteboard`, … from `skills/open-handoff/vendor/artifact-types/`; a name another
skill holds shows as `open-handoff:<name>`). Each of them makes and changes its type through the same tools, so
either way in works; `/open-handoff <type or template> …` stays the one to type. A plugin's manifest cannot narrow this: a path
to the one `SKILL.md` loads no skill at all.

## Pictures

Grok Build makes pictures with an image tool of its own, included with the app (its profile's
[`agentMedia`](../../docs/spec/profile.md#agentmedia)). So an artifact's instructions tell its agent to use that first,
at no extra cost to you, and store the file with `upload` (`provenance: {kind: "image", app: true}`); an image source
set up in Settings → Models makes what the app's tool cannot (reference pictures, a transparent background), or every
picture when you choose **Always this source** there
([Media](../../docs/settings.md#media-sound-pictures-and-video)).

## Opening artifacts

Grok Build has no page view of its own, so an artifact opens in your computer's browser
(`Artifact {action: "open", url}`), and the agent gives you its link.

## Publish to a server

Grok starts an MCP server with only the variables its `.mcp.json` names, so the plugin passes on
`OPEN_HANDOFF_REMOTE`, `OPEN_HANDOFF_REMOTE_NAME`, `OPEN_HANDOFF_REMOTE_TOKEN`, `OPEN_HANDOFF_PUBLISH` and
`OPEN_HANDOFF_REMOTE_INSECURE_HTTP` from the environment `grok` starts in, and
[`OPEN_HANDOFF_PLUGIN`](../README.md#off-in-one-session), which turns the plugin off there. `~/.agents/open-handoff/preset.json` works
however Grok was started, and `open-handoff remote add <name> <https://host>` links a server yourself. See
[the plugins README](../README.md#use-a-server-instead-of-this-computer).

## Send to agent

Comments sent from the page reach the agent after any tool call it makes (`PostToolUse`, as added context), or, when
they arrive as it finishes, by keeping its turn going (`Stop` with `decision: "block"`; Grok allows a few in a row).
Grok shows the model nothing a `SessionStart` or `UserPromptSubmit` hook prints, so `SessionStart` only ties the session
to its folder, and a comment sent while the agent is idle waits for its next turn; say "check the comments" to have it
read at once. Grok offers no way to start a turn in an idle session from outside, so the daemon cannot wake it, and the
page says so (the profile's `wakesIdle: false`).

## Pages that ask a model

Grok is not yet among the apps a page can ask for text (`use("sample")`); such a page offers the others found on this
computer.

## Grok Bot and the Agents Window

This plugin is only for Grok Build on your own computer. Grok Bot, whose Bots work on a cloud computer, has
[its own plugin](../grok-bot/README.md). Grok Build's desktop Agents Window was not checked: it reads Cursor's plugin format
(`.cursor-plugin/`), which this folder does not carry.

## What was checked

Grok Build 2.0.9 on macOS, through `grok` and `grok -p`: the plugin installs and validates
(`grok plugin validate`), loads its skill, hooks and MCP server, makes an artifact owned by the Grok session, receives a
comment through `PostToolUse` after a resumed session's tool call, and continues a turn with a comment through `Stop`.
Windows was not checked.
