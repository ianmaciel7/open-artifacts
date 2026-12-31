# Open Handoff for Codex and ChatGPT desktop

Slide decks, design canvases, whiteboards, spreadsheets, data dashboards, docs, animated films and design systems as folders of files that open in one local page where you view, edit
and comment. Ask for `/open-handoff slides …`, `design …`, `whiteboard …`, `sheets …`, `data …`, `docs …`, `motion …` or `page …` (the skill is `open-handoff:open-handoff`).

## Where artifacts go

New artifacts go under the thread's folder (`artifacts/<slug>`). In a Git checkout the daemon adds
`artifacts/.gitignore` when it makes that folder, so they stay out of `git status`. Codex starts the MCP server in the
plugin's own folder, so the daemon looks the thread's folder up: from its hook, or from the thread's rollout file in
`~/.codex/sessions` (`$CODEX_HOME`).

To keep them under your own Open Handoff folder instead (`~/OpenHandoff/<project>/<slug>`), run
`open-handoff config set artifactsLocation home` and let Codex write there: `codex --add-dir ~/OpenHandoff`, or
`sandbox_workspace_write.writable_roots = ["/Users/you/OpenHandoff"]` in `config.toml` (without it, `workspace-write`
refuses the write). See [Settings](../../docs/settings.md).

## What it adds

- `mcp.json`: the `Artifact`, `ArtifactData` and `ArtifactComments` tools (stdio, through the local daemon). What the
  tools say about themselves is short ([as in every plugin](../README.md#when-a-session-gets-the-tools)): Codex cuts a
  longer description and leaves out what a longer list of arguments says about each one, so `OPEN_HANDOFF_LOADING=always`
  changes nothing here. Codex cuts a plugin's instructions too, so they begin with a still shorter text: the main rules, the current permission and the installed types;
- `skills/open-handoff/`: the skill, carrying the daemon. It says how to begin; the tools say the rest as it is needed
  ([in steps](../README.md#when-a-session-gets-the-tools)). Its description, which is in every request, is short;
- `hooks/hooks.json`: SessionStart, UserPromptSubmit and Stop. Codex gives its model `/open-handoff …` as you typed it;
  UserPromptSubmit adds that it asks for an artifact, and with which call to begin.

On Windows, all three hooks use `commandWindows`. Node reads `PLUGIN_ROOT` directly from the environment, so the
same command works in PowerShell and `cmd.exe`, even when the plugin path contains spaces. Codex sets this variable
for you.

## Pictures

Codex makes pictures with an image tool of its own, included with the app (its profile's
[`agentMedia`](../../docs/spec/profile.md#agentmedia)). So an artifact's instructions tell its agent to use that first,
at no extra cost to you, and store the file with `upload` (`provenance: {kind: "image", app: true}`); an image source
set up in Settings → Models makes what the app's tool cannot (reference pictures, a transparent background), or every
picture when you choose **Always this source** there
([Media](../../docs/settings.md#media-sound-pictures-and-video)).

## Pages that ask a model

A page can ask a model for text (`use("sample")`). The Codex CLI can answer it with your own Codex plan: the page's
consent dialog lists **Codex**, "through its command line", with the line "Uses your Codex plan. While it writes,
Codex's command line can still read files on this computer, and text in the page could steer it to." Nothing is sent
until you allow the page, and the Shell's AI models panel shows each artifact's calls.

- Each round runs `codex exec --sandbox read-only --ephemeral` once, in an empty temporary folder, without your Codex
  config or rules (`generate` in `packages/daemon/harnesses/codex.json`). Its arguments make it read-only but cannot
  take its tools away, hence the notice. The page's prompt never becomes a turn of your session.
- Every tier answers with Codex's own default model. The answer arrives whole, not as it is written. Text only, no
  images; a page's tools are described to the model in text.
- It is offered only when `codex` is on `PATH`, or the copy inside the ChatGPT desktop app is installed (or
  `OPEN_HANDOFF_CODEX_BIN` names the program). `open-handoff doctor --harness codex` says whether Codex can answer,
  and by which way.

This entry was checked against one captured run of `codex`.

## Agent permissions and other devices

The Open Handoff daemon supplies the current local permissions in the plugin instructions. Choose **Settings →
Access & limits → Agent permissions** in your library. **Protected** is the default. **Allow sharing** lets Codex
handle artifact links and publication on request. **Full access** adds administrative CLI operations, including
installing executable code. These [permissions](../../docs/settings.md#agent-permissions) apply to all connected
agent apps and are independent of Codex's own sandbox. Start a new thread if older instructions are still shown.

To reach this library in your own browser on a private network, [enable HTTPS](../../docs/settings.md#open-your-library-over-https)
in the daemon. The plugin keeps using the local connection.

## Publish to a server

Codex gives a plugin's MCP server only a few variables of its own (`HOME`, `PATH`, `USER`, …), so `OPEN_HANDOFF_*`
variables in your shell do not reach Open Handoff. Put them in `~/.agents/open-handoff/preset.json` instead
(`{ "OPEN_HANDOFF_REMOTE": "https://artifacts.example.com" }`), or link a site yourself with
`open-handoff remote add <name> <https://host>`. See [the plugins README](../README.md#use-a-server-instead-of-this-computer).

## Send to agent

Comments sent from the page reach the thread that made the artifact at session start, with your next message, or,
when they arrive while Codex works, by keeping its turn going (the Stop hook). Without the hooks they come with the
thread's next Open Handoff tool call. While the thread is idle, the daemon queues a short message for it with
`codex queue --thread <id> --message …` (the `codex` the ChatGPT app carries, else the one on the `PATH`;
`$OPEN_HANDOFF_CODEX_BIN` names another). The desktop app runs a queued message as soon as the thread is idle (tried
with a thread open in the ChatGPT app), which starts a turn that handles the comments. A thread run only from the
command line (`codex exec`) gets it the next time it is resumed.

While the thread works on the artifact, the Shell's bar, the Ask pane and the comment thread name it by its title in
Codex (`session_index.jsonl`), with the model and reasoning effort of its latest turn (its rollout file), to you on
this computer only. When the Codex desktop app is installed on this computer, the artifact's page also offers **Open
session in Codex** (`codex://threads/<id>`) to jump straight to that thread.

## The card in the conversation

In Codex Desktop with MCP Apps, ask “Use Open Handoff to make a three-slide deck and show it in chat.”
After creating or updating an artifact, the agent calls `ShowArtifact {url}` by default for a read-only preview.
It also opens `view_url` in the built-in browser when available and includes the link in its reply.

- Changes show by themselves while the card is on screen; **Refresh** takes a new picture now. Only the card calls the
  read-only `ArtifactPreview` tool.
- Use the buttons or arrow keys to turn pages: slides, a design's artboards, whiteboard pages, spreadsheet and doc tabs,
  a film's scenes, or a long page by the screen. **Open in browser** takes you to the current one.
- In **Data**, switch between saved datasets and numeric columns, then select a bar to see its value.
  The chart shows up to the first 50 rows from a local CSV, TSV or JSON file or a shared table.
  Open the full dashboard for its own charts, scripts, live queries and filters.

Choose **Open in browser** to edit or comment, even if local Chromium cannot render an image. Then **Send comments** on
the card asks Codex to read them; if there are none, the button says **No comments yet**, and if Codex does not take the
message, the card shows it to copy. The card's button opens your default browser: the app does not open this computer's
addresses from a card, so Open Handoff does. If nothing opens, copy the address from the card. Links in the
conversation follow Codex's *Local URL open destination* setting.
With no `url`, `ShowArtifact` offers to open the library. CLI sessions without MCP Apps use the page link.
