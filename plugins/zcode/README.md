# Open Handoff for ZCode

Slide decks, design canvases, whiteboards, spreadsheets, data dashboards, docs, animated films and design systems as folders of files that open in one local page where you view, edit
and comment. Type `/open-handoff slides a 6-slide pitch for this repo` (or `design …`, `whiteboard …`, `sheets …`, `data …`, `docs …`, `motion …`, `page …`).

## Where artifacts go

New artifacts go in the folder ZCode works in: `artifacts/<slug>`. In a Git checkout the daemon adds
`artifacts/.gitignore` when it makes that folder, so they stay out of `git status` (delete the file to track them).

To keep them under your own Open Handoff folder instead (`~/OpenHandoff/<project>/<slug>`), run
`open-handoff config set artifactsLocation home` in your terminal. Whether ZCode lets its agent write outside the
working folder was not measured; when it does not, the agent sends the files through the daemon. See
[Settings](../../docs/settings.md).

## What it adds

| Part | File | Does |
|---|---|---|
| MCP server `open-handoff` | `.mcp.json` | the `Artifact`, `ArtifactData` and `ArtifactComments` tools, through the local daemon |
| Skill `/open-handoff` | `skills/open-handoff/` | how to begin with the tools, which say the rest as it is needed ([in steps](../README.md#when-a-session-gets-the-tools)); carries the daemon |
| Hooks | `hooks/hooks.json` | SessionStart, UserPromptSubmit and Stop: comments sent from the page reach ZCode at session start, with your next message, or keep its turn going when they arrive while it works |
| Extension | `extension/index.mjs` | keeps ZCode sessions visible to the daemon, and starts a turn the moment a page message is sent to an idle session |

## Send to agent

Press "Send to agent" (or "Ask ZCode") on the page. The comments reach the session that made the artifact: as it starts, with your next
message, right after a running turn (the Stop hook continues it), and, while the session idles, the moment they are sent through the
extension. With the grant declined, an agent that keeps the skill's background `wait` command running still receives everything.
