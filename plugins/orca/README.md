# Open Handoff for Orca

[中文](README.zh-CN.md)

Orca runs coding agents (Claude Code, Codex, Cursor, Copilot, Antigravity and more) in its terminals. This plugin
connects them to Open Handoff inside Orca: the slide decks, designs, whiteboards, docs and dashboards they make open
as tabs in Orca's own browser, comments you send from a page reach the agent that made it even while it sits idle,
and a sidebar panel lists each workspace's artifacts.

It needs **Orca 1.4.276 or later**, **Node.js 22.18+**, and Open Handoff itself:

- the Open Handoff plugin of each agent you use (Claude Code, Codex, Cursor, Copilot, Antigravity; see
  [plugins](https://github.com/ianmaciel7/open-handoff/blob/main/plugins/README.md)), which brings the tools, the skill and the runtime; or
  [Other agents](#other-agents)).

## What it does

- **Pages open in Orca.** When an agent opens an artifact, its page shows as a tab in Orca's browser, in that agent's
  workspace; a tab already showing the same artifact comes to the front instead of a second one. Turn off
  **Open pages in Orca** to use the system browser.
- **Agent status.** The plugin reports when an Orca session is working or idle, including changes that occur as the session connects.
- **Comments while an agent is idle.** When you send comments from a page, they wait in the session's inbox, and the
  agent's own hooks hand them over on its next turn. When that agent is **done** (not working, not asking a question,
  not waiting for permission), one fixed line is typed into its terminal, or sent to its chat as a message, so the turn
  starts now, in whichever workspace the agent is. The line is the **Wake line** setting, never text from the page;
  nothing is sent while the agent works, asks or waits. The Open Handoff daemon sends it with Orca's command line; the
  plugin tells it which terminal the agent is in and what you set here. Chats need Orca 1.4.287 or later, and an agent
  whose hooks know its chat: Codex and Hermes run several chats in one process, so their chats get the comments with
  their next turn. Claude Code is left to its own plugin, whose monitor starts that turn once the session has used the
  `/open-handoff` skill; a Claude Code session that never did gets the comments with its next turn. An Open Handoff
  too old to do this is named in the panel; until it is updated, comments wait for the agent's next turn.
- **Sidebar panel.** The artifacts of the workspace in front (it follows when another comes to the front), newest first, with the ones whose messages are waiting
  marked. Open one in Orca or in the system browser, or ask its idle agent to read them. When the daemon is not
  running, the panel starts it. For a workspace on another computer it says so instead (see
  [Remote Orca servers, SSH and WSL](#remote-orca-servers-ssh-and-wsl)).
- **Status bar.** A bell shows how many artifacts have messages waiting for an agent that is busy, waiting for you, or
  has not taken them after five minutes; pressing it opens the panel. The command **Open Handoff: Ask idle agents to
  read their waiting messages** sends the line to every idle one, also with **Wake idle agents** off.

Starting a new session in Orca does not need this plugin. While Orca runs, an artifact's page offers each agent Orca
has installed as **New session in Orca · Claude**, **Orca · Cursor** and so on, with the models and efforts
`orca agent models` lists. The daemon starts the one you pick with `orca agent launch`, in the Orca workspace that
contains the artifact's project (a folder no workspace contains is added as a folder workspace first), and the new
session takes the artifact over. See [Harness API](https://github.com/ianmaciel7/open-handoff/blob/main/docs/spec/harness-api.md#other-http-routes-an-adapter-uses).

## Remote Orca servers, SSH and WSL

The plugin works for the workspaces on the computer Orca's desktop runs on. An agent on a paired Orca server
(`orca-ide serve`), on an SSH host or in WSL uses the Open Handoff installed where it runs, not this computer's. For
such a workspace the panel says so, and the plugin shows no list or bell for it and has no agent woken there: Orca
shows only the desktop's own plugins, and its server runs none.

For a paired Orca server, install Open Handoff on the server as you would here: the Open Handoff plugin of each

- **Pages.** A server with no screen has no browser to open, so its daemon opens an agent's page with Orca's command
  line instead (`orca` in Orca's terminals or `~/.local/bin/orca`, or `orca-ide`; `OPEN_HANDOFF_ORCA` names another
  path, or `off`). The page comes up as a tab in Orca's browser on this computer, in the workspace that holds the
  agent's folder. Orca carries the tab's `127.0.0.1` traffic to the server, so the page comes from the server's
  daemon. The agent's tool result says `opened_in: "orca"`; when no paired desktop shows browser pages, the agent
  gives you the link instead. A server with a screen of its own (a desktop reached over remote desktop or VNC) does the
  same for an agent in one of Orca's terminals or chats: its daemon asks Orca's command line (`orca status`) whether that Orca
  is a server, and when it is, the page goes to Orca, not to that screen's browser. In the daemon's environment on the
  server, `OPEN_HANDOFF_BROWSER=none` turns automatic opening off, and `OPEN_HANDOFF_BROWSER=orca` sends every page
  an agent opens to Orca. This plugin's settings do not apply there.
- **Comments.** Claude Code's own plugin starts an idle session's turn by itself. For the other agents the server's
  daemon does what this computer's does here, with no plugin to ask: when page messages wait for an agent in one of Orca's terminals and the
  agent is **done**, it types one fixed line into that terminal with Orca's command line (`orca worktree ps` to see the
  agent, `orca terminal send` to type), so the turn starts now. An agent in one of Orca's chats gets the line as a
  message (`orca agent send`, in Orca 1.4.287 and later). Nothing is typed or sent while the agent works, asks or
  waits, and the line is never text from the page. The agent's Open Handoff hooks tell the daemon which terminal or
  chat it is in (`ORCA_PANE_KEY`, `ORCA_AGENT_SESSION_ID`); an agent reached through the MCP server below gets a line
  that names the tool call to make. This takes the place of a profile's own nudge (Codex's `codex queue`) for a session
  in Orca. A terminal or chat runs one agent at a time: once another agent starts in it, nothing more is sent there for
  the one before, whose messages wait in its inbox for its next turn. Chats whose agent shares one process with other
  chats (Codex, Hermes) are not told which chat they are: their messages wait for the next turn too. On the server, `open-handoff config set orca.wakeIdleAgents off` turns it off
  (`auto`, the default, is on in chats, and in terminals where Orca is a server or the computer has no screen; `on` everywhere), and
  `orca.wakeLine` sets the line.
- **The library.** Open the daemon's address in Orca's browser, in a workspace on the server:
  `http://127.0.0.1:4800/`, or the next free port when 4800 is taken. `open-handoff daemon status` on the server
  prints it (`url`). `open-handoff config set serverPort <port>` picks another port, from the daemon's next start.

## Settings

| Setting | Default | Does |
|---|---|---|
| Open pages in Orca | on | Show pages in Orca's browser; off: the system browser. |
| Wake idle agents | on | Send the wake line to a done agent, in its terminal or chat, when page messages wait for it. Off: none is sent by itself. `open-handoff config set orca.wakeIdleAgents off` turns it off for every Orca on this computer. |
| Wake line | `Open Handoff: new messages from an artifact page are waiting. Handle them.` | The line sent. One line of printable text, at most 200 characters, not starting with `-`. Unchanged, it is the daemon's `orca.wakeLine`. |
| Agents | `claude,codex,cursor,copilot,antigravity` | The Orca agent kinds the plugin speaks for. |
| Other agents | off | Also speak for agents with no Open Handoff plugin (see below). |
| Orca command line | empty | The path to Orca's `orca` command, which opens the browser tabs and sends the wake line; empty: found by itself. |

Pi, OMP, OpenCode and Hermes have adapters of their own and are never taken over.

## Other agents

An agent with no Open Handoff plugin (Gemini and others) reaches Open Handoff through an MCP server you add
yourself. The plugin does not add one: Orca would turn a plugin's server on for every agent, and an agent with its own
Open Handoff plugin would then have every tool twice, with artifacts made through the second copy owned by the wrong
session.

2. In Orca, open Settings → MCP servers and add a command server named `open-handoff`: command `open-handoff`, arguments
   `mcp --harness orca --session-env ORCA_PANE_KEY`.
3. Under its **Agents**, turn it on **only for those agents**. Leave **Share one process across agents** off: each agent
   needs its own process, which is how it learns its terminal.
4. Turn on **Other agents** in this plugin's settings.

Each terminal is one session (Orca's pane key). Such an agent has no hooks, so the line typed for it names the tool call
that hands it the messages.

## Where artifacts go

As for the agent's own plugin: in the folder the agent works in, `artifacts/<slug>`; agents reached through that MCP
server use the `orca` profile, which does the same. See [Settings](https://github.com/ianmaciel7/open-handoff/blob/main/docs/settings.md).
