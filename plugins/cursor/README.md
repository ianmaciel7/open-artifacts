# Open Handoff for Cursor

Slide decks, design canvases, whiteboards, spreadsheets, data dashboards, docs, animated films and design systems as folders of files that open in one local page where you view, edit
and comment. Type `/open-handoff slides …`, `design …`, `whiteboard …`, `sheets …`, `data …`, `docs …`, `motion …` or `page …` in the agent chat.

## Grok Build 3.35.4

In the Agents Window, `ShowArtifact` shows only the tool call. Open the `view_url` link in a browser to use the artifact.

For the live editor in chat, press **Cmd+Shift+N** on macOS (**Open IDE**) and open the same project in the
classic editor. Enable Open Handoff under **Customize → MCPs**, then start a new chat and ask the agent to
call `ShowArtifact {url}`. You can turn pages in Slides and use the dashboard controls in Data directly in chat.

## Where artifacts go

New artifacts go in the folder Cursor works in: `artifacts/<slug>`. In a Git checkout the daemon adds
`artifacts/.gitignore` when it makes that folder, so they stay out of `git status` (delete the file to track them).

`open-handoff config set artifactsLocation home` moves them under your own Open Handoff folder
(`~/OpenHandoff/<project>/<slug>`), but `cursor-agent` refuses writes outside the working folder unless it runs with
`--force` (`--add-dir` does not lift it), so the workspace is the place that works. See
[Settings](../../docs/settings.md).

## What it adds

- `mcp.json`: the `Artifact`, `ArtifactData` and `ArtifactComments` tools (stdio, through the local daemon);
- `skills/open-handoff/`: the skill, carrying the daemon;
- `hooks/hooks.json`: `sessionStart`, `postToolUse` and `stop`.

## Pages that ask a model

A page can ask a model for text (`use("sample")`). The Cursor CLI can answer it with your own Cursor plan: the page's
consent dialog lists **Cursor**, "through its command line", with the line "Uses your Cursor plan. While it writes,
Cursor's command line can still read files on this computer, and text in the page could steer it to." Nothing is sent
until you allow the page, and the Shell's AI models panel shows each artifact's calls.

- Each round runs `cursor-agent -p --mode ask` once, in an empty temporary folder (`generate` in
  `packages/daemon/harnesses/cursor.json`). Its arguments make it read-only but cannot take its tools away, hence the
  notice. The page's prompt never becomes a turn of your session.
- Every tier answers with the Cursor CLI's own default model. The answer streams. Text only, no images; a page's tools
  are described to the model in text.
- It is offered only when `cursor-agent` is on `PATH` or in `~/.local/bin` (or `OPEN_HANDOFF_CURSOR_BIN` names the
  program). `open-handoff doctor --harness cursor` says whether Cursor can answer, and by which way.

This entry was checked against one captured run of `cursor-agent`.

## Publish to a server

A team admin can set the plugin's **Open Handoff server** variable (`OPEN_HANDOFF_SERVER`) in the Cursor dashboard.
Otherwise `mcp.json` forwards `OPEN_HANDOFF_REMOTE`, `OPEN_HANDOFF_REMOTE_NAME`, `OPEN_HANDOFF_REMOTE_TOKEN`,
`OPEN_HANDOFF_PUBLISH` and `OPEN_HANDOFF_REMOTE_INSECURE_HTTP` from the environment Cursor starts in (Cursor passes
no other variables to MCP servers; [`OPEN_HANDOFF_PLUGIN`](../README.md#off-in-one-session) is forwarded too), and `~/.agents/open-handoff/preset.json` works however Cursor was started. See
[the plugins README](../README.md#use-a-server-instead-of-this-computer).

## Send to agent

Comments sent from the page reach the agent at the start of a chat, after any tool call it makes (as added context,
which also ties a resumed chat's Open Handoff calls to it), or at the end of its turn as a follow-up message (up to 10
in a row). Cursor's hooks cannot add them to the message you send, so while the agent is idle they arrive during or
at the end of its next turn; say "check the comments" to have them read at once. Cursor offers no way to start a turn in an idle chat from outside
(nothing like `codex queue`), so the daemon cannot wake it. The page says so: a comment sent while Cursor idles reads "Cursor isn’t
listening now" and asks you to send its chat a message, or to hand the artifact to another session (the profile's
`wakesIdle: false`; Copilot and ChatGPT read the same).

The Cursor CLI (`cursor-agent -p`) runs the plugin's `sessionStart` (for a new chat, not on `--resume`) and
`postToolUse` hooks, but not `stop`: there, comments come with the next tool call, in tool results, and through `wait`.

Cursor's auto-review (Smart Mode) may stop an `ArtifactComments` reply it takes for a write to an outside service. The
tools say they work only on this computer's artifact folders (`openWorldHint: false`); if a reply is still stopped,
approve it on the card Cursor shows, or tell the agent to reply in the thread.
