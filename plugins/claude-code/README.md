# Open Handoff for Claude Code

Slide decks, design canvases, whiteboards, spreadsheets, data dashboards, docs, animated films and design systems as folders of files that open in one local page where you view, edit
and comment. Type `/open-handoff slides a 6-slide pitch for this repo` (or `design …`, `whiteboard …`, `sheets …`, `data …`, `docs …`, `motion …`, `page …`).

For chat in **Claude Desktop**, use the [local MCP server](#claude-desktop). The plugin instructions below are for Claude Code, in a terminal, an IDE or the desktop app.

## Claude Desktop

Claude Desktop chat needs one local Open Handoff MCP server. If a desktop extension already provides it, skip
add this entry to `claude_desktop_config.json`, keeping any other servers. You can use the full path to
`open-handoff` if Claude cannot find it.

```json
{
  "mcpServers": {
    "open-handoff": {
      "command": "open-handoff",
      "args": ["mcp", "--harness", "claude-code"]
    }
  }
}
```

Restart Claude Desktop and ask it to show a deck with `ShowArtifact`. In chat you can turn slides, artboards, whiteboard
pages, tabs and scenes and switch chart metrics for saved Data tables. The read-only preview follows changes to the
artifact while it is on screen. Choose **Open in browser** to edit or comment, then **Send comments** on the card to ask
Claude to read them.
Cowork can share the same server. The MCP handshake selects the preview there, but we have only checked the
card interactions in Claude Desktop chat, and in Claude Code sessions that the card shows its first page.

### Claude Code sessions in the desktop app

A Claude Code session in the desktop app needs no entry in that file: the plugin's own MCP server gives it the same
read-only preview card. The app keeps pages of this computer out of the conversation, so the card shows a picture of
each page; **Open in browser** opens the page itself.

The first page comes with the card, as it was when Claude showed it. For another page or a new picture the card asks,
and Claude Code decides on that as on Claude's own tools, which can take a few seconds: in a session that asks before
tools run, allow `ArtifactPreview` when it asks; it only reads. So the card asks only when you turn a page or press
**Refresh**: press that after a change.

If the card says that your app does not let pages from `127.0.0.1` show, or stays at "Preview unavailable" although
nothing was refused, the plugin or the running Open Handoff is an older version: [upgrade](#upgrade) and start a new
session. Claude Code in a terminal shows no cards.

## Where artifacts go

New artifacts go in the folder Claude Code works in: `artifacts/<slug>`. In a Git checkout the daemon adds
`artifacts/.gitignore` when it makes that folder, so they stay out of `git status` (delete the file to track them).

To keep them under your own Open Handoff folder instead (`~/OpenHandoff/<project>/<slug>`), run
`open-handoff config set artifactsLocation home` in your terminal and let Claude Code write there:
`claude --add-dir ~/OpenHandoff`, or `"permissions": {"additionalDirectories": ["/Users/you/OpenHandoff"]}` in its
settings. Without that, Claude Code asks before each write outside the working folder (`auto` mode does not). See
[Settings](../../docs/settings.md).

## What it adds

| Part | File | Does |
|---|---|---|
| MCP server `open-handoff` | `.mcp.json` | the `Artifact`, `ArtifactData` and `ArtifactComments` tools, through the local daemon; in the desktop app also `ShowArtifact`, the [preview card](#claude-code-sessions-in-the-desktop-app) |
| Skill `/open-handoff` | `skills/open-handoff/` | how to begin with the tools, which say the rest as it is needed ([in steps](../README.md#when-a-session-gets-the-tools)); its description is short, since it is in every request; carries the daemon |
| Hooks | `hooks/hooks.json` | SessionStart, UserPromptSubmit and Stop: comments sent from the page reach Claude at session start, with your next message, or keep its turn going when they arrive while it works. In the Claude desktop app a second Stop hook waits in the background and wakes an idle session when comments arrive |
| Monitor | `monitors/monitors.json` | in the terminal, once the session has used the `/open-handoff` skill, a notice whenever comments wait for it, so Claude reads them without you asking; a session that never uses the skill has none |

## Pages that ask a model

A page can ask a model for text (`use("sample")`). Claude Code can answer it with your own Claude Code plan: the
page's consent dialog lists **Claude Code**, "through its command line", with the line "Uses your Claude Code plan."
Nothing is sent until you allow the page, and the Shell's AI models panel shows each artifact's calls and tokens.

- Each round runs `claude -p` once, in an empty temporary folder, with no tools, no hooks, no MCP servers and no saved
  session (`generate` in `packages/daemon/harnesses/claude-code.json`). The page's prompt never becomes a turn of your
  session.
- The page's quick, default and complex tiers are `haiku`, `sonnet` and `opus`. The answer streams. Text only, no
  images; a page's tools are described to the model in text.
- It is offered only when `claude` is on `PATH` (or `OPEN_HANDOFF_CLAUDE_BIN` names the program).
  `open-handoff doctor --harness claude-code` says whether Claude Code can answer, and by which way.

This entry was checked against one captured run of `claude`.

## Send to agent

Press "Send to agent" (or "Ask Claude") on the page. The comments reach the session that made the artifact: right
away if Claude is working (the Stop hook continues its turn), as a notice that starts a turn if the session is idle (the
monitor in the terminal, the background hook in the desktop app), or with your next message. While the session works on the artifact, the Shell's bar, the Ask pane and the comment thread name it by
its title (`/rename`), with the model and effort of its latest answer, read from its transcript under
`~/.claude/projects`, to you on this computer only.

The monitor (`open-handoff watch`) starts the first time the session uses the `/open-handoff` skill (you type
`/open-handoff`, or Claude loads the skill by its full name, `open-handoff:open-handoff`, as its skill list
shows it) and runs until the session ends. A session that never uses the skill has
no monitor. Neither has a session that made artifacts with the tools alone, or one you resumed, until it uses the
skill: comments still reach it while Claude works and with your next message, but an idle session gets no notice.
Claude Code runs monitors in its terminal only. The monitor ends by itself once the session's Claude Code process or the
shell it ran in is gone, so a session that was closed or killed (on Windows Claude Code does not always stop it)
leaves no Node.js process behind.

**In the Claude desktop app** no monitor runs. There the plugin's second `Stop` hook (`open-handoff watch --rewake`,
an `asyncRewake` hook) stays in the background after each turn of a session that owns an artifact, or used one of
another session in the last 24 hours, and ends once comments wait: Claude Code then starts a turn, which has them.
Such a session is in the page's **Send to** menu, also while it runs a turn: pick it, and the artifact and its
comments go to it. Several comments sent at once start one turn. A session has one such
process at most: the next turn's replaces it, and it ends with the session's Claude Code process. Comments wait for
your next message when the app no longer runs the session, when you interrupted its first turn (Claude Code runs no
`Stop` hook then), and after seven idle days. The hook ends at once in the
terminal, in `claude -p`, in the IDE extensions and in a session that neither owns an artifact nor used one lately. In an IDE extension comments
reach Claude while it works and with your next message.

**The page says which it is.** Under a comment you sent, "Waiting for the agent" means that Claude works or that the
session's monitor or background hook listens. When nothing of the session listens (the cases above, and every session
Claude Desktop closed when it quit or updated itself), it says "Claude isn’t listening now", with the ways to go on:

- **Open its session** opens the session in Claude Desktop (`claude://resume`). Send any message there, such as
  "continue", and Claude gets the comment too. A session that runs in a terminal is not opened: write to it there.
- **Hand to another session** lists the other sessions and apps. A new one in Claude Desktop opens with the message
  filled in; press Return and it takes the artifact over, with the comments that wait.

On a site, the artifact's owner has **Open its session on your computer** and **New session in Claude Desktop** instead.
They open on the computer that published the artifact, while it is connected.

**`/goal` and apps that wait for a session to finish.** While the monitor runs, Claude Code counts it as background
work: `/goal` keeps deferring its check, and an app that waits until no background task runs (an Orca automation, for
one) does not see the session finish. Sessions that never use the skill are not affected. In a session that did, stop
the monitor from Claude Code's task list (↓, Enter, then `x`): it stays off for the rest of that session, and comments
still reach Claude while it works and with your next message.

**Channels (optional).** Claude Code's channels push messages into a running session. To use one instead of the
monitor, add `"--channel"` to the server's `args` in `.mcp.json` and start Claude Code with
`claude --dangerously-load-development-channels plugin:open-handoff@open-handoff` (a research preview).
