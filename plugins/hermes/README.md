# Open Handoff for Hermes Agent

[中文](README.zh-CN.md)

Slide decks, design canvases, whiteboards, spreadsheets, data dashboards, docs, animated films and design systems as
folders of files that open in one local page where you view, edit and comment, made by
[Hermes Agent](https://github.com/NousResearch/hermes-agent). Ask for one in any Hermes chat (the CLI, or a messaging
platform through the gateway), or type `/open-handoff slides a 6-slide pitch for this repo`.

This is a Hermes plugin written in Python (standard library only). It is a full adapter (L3) that speaks the Harness API
over `open-handoff harness --stdio --harness hermes`, the path for hosts that are not written for Node
([Integrating](../../docs/integrating.md)).

## What it gives Hermes

| Part | Does |
| --- | --- |
| Tools `Artifact`, `ArtifactData`, `ArtifactComments` | Registered as Hermes tools (toolset `open_handoff`) with the daemon's own schemas (`schemas.json`, refreshed from `tools.list` when the bridge connects). Hermes sends every tool whole in each request, so they come in their [lean form](../README.md#when-a-session-gets-the-tools): the everyday arguments are declared, any other goes in `args`, and `{action: "help", name}` says what an action takes. `OPEN_HANDOFF_LOADING=always` in the profile's environment gives the whole ones, from the second start on. Each call names the calling Hermes session (its session key) and its folder, so the artifacts it makes belong to that session. A session's first call attaches it; what waited for it comes back in that call's `messages`. |
| Comments and requests from the page | In the gateway they reach the session that owns the artifact right away (`wake.deliver`). Only the owner's own words become a user turn (`ctx.inject_message`, a new turn when the session is idle, queued behind the running one otherwise). A collaborator's comment, a system message (a background task's result) or a message that says no sender is answered `failed`, so it stays in the daemon's inbox; the session's next turn reads it before the model call (`pre_llm_call`) under a line that says it is data, not the person's instructions. |
| Reconnects | The gateway keeps the bridge up and starts it again when it exits; the bridge reconnects to the daemon (starting it when needed) and attaches the sessions again. What a reattach brings for a session the plugin cannot hand on goes back with `inbox.return`; when that is not possible (the bridge is gone, or an older daemon), the plugin keeps it for the session's next tool result or turn. A tool call is never sent twice. Known sessions are kept in `~/.hermes/plugin_data/open-handoff/sessions.json` for 7 days, so a gateway restart attaches them again. |
| Session state | `running` before each model call, `idle` when the session ends. Files the agent's own `write_file` and `patch` tools change are reported (`agent.wrote`), so an open page follows at once. |

Outside the gateway (the classic CLI, a one-shot `hermes chat -q`, cron) nothing is started until a tool is called.
After that the process's bridge takes wakes too; the classic CLI queues the owner's words as your next input.

Hermes has no page view of its own: the agent gives you the page's `view_url`, or `Artifact {action: "open"}` opens it
in the computer's browser.

## Pages asking Hermes's model

A page that asks a model for text (`use("sample")`) can be answered by Hermes, with the provider and model you use in
Hermes and the sign-in it already holds (`ctx.llm`). Nothing is spent until you allow it: the page first asks you, in
its consent dialog, which model source may answer, and Hermes is one you can pick. Each answer's model and tokens are
then shown in the Shell's usage for that artifact. The round carries only the page's own text, never your
conversation, and Hermes runs none of its tools for it.

Limits: the answer arrives whole, not as it is written; a request cannot be stopped once it is sent (the page stops
waiting, Hermes finishes the call); text only, no images; the page's tools are described to the model in text rather
than passed as tools. Hermes answers with your active model. A model the page names is used only after you grant the
plugin `llm.model_override` (`hermes plugins enable open-handoff` asks; the older
`plugins.entries.open-handoff.llm.allow_model_override: true` also works). When Hermes's sign-in or key is
rejected, the page is told to sign in to Hermes again.

## Where artifacts go

New artifacts go under your own Open Handoff folder, one folder per project: `~/OpenHandoff/<project>/<slug>`
(`policy.artifacts: "home"`), so a repository stays clean. To keep them in the project instead, run
`open-handoff config set artifactsLocation workspace` in your terminal. See [Settings](../../docs/settings.md).

## The profile

The daemon's profile for Hermes is `packages/daemon/harnesses/hermes.json` (harness `hermes`). Hermes puts
`HERMES_AGENT` in every command its agent runs, so an `open-handoff` command the agent runs is known as Hermes's, and
the commands that are the person's (publishing, sites) refuse to run there.

The tools name a session by its Hermes session key (`HERMES_SESSION_KEY`, which the gateway, the TUI and ACP sessions
set). A classic CLI session has no key, and the tools use its session id instead.

Settings, all optional: `OPEN_HANDOFF_CLI` (how to run the command line instead of the runtime the folder carries, e.g. `npx @openhandoff/cli`),
`OPEN_HANDOFF_HERMES_AGENT_NAME` (what the Shell calls the agent, default `Hermes`), `OPEN_HANDOFF_HERMES_DATA`
(where it keeps its sessions), `OPEN_HANDOFF_HERMES_DISABLE` (load nothing; `OPEN_HANDOFF_PLUGIN=off` does the same for
[any app's plugin](../README.md#off-in-one-session)). To check a session, run
`open-handoff doctor --harness hermes --session <session key or id>`.

## Multiple profiles in one gateway

With `gateway.multiplex_profiles: true`, each profile keeps its sessions and cached tools in its own
`plugin_data/open-handoff/`, even when the plugin folders link to the same installation.

To publish as different people, set `OPEN_HANDOFF_HOME` in each profile's `.env` to a different absolute path.
For example, put `OPEN_HANDOFF_HOME=/srv/oa/alice` in Alice's profile and `OPEN_HANDOFF_HOME=/srv/oa/bob` in
Bob's. In your terminal, [connect the site](../../docs/connecting-agents.md#connect-a-computer-to-a-site) once per
home, approving each connection as the right person. For Alice, run
`OPEN_HANDOFF_HOME=/srv/oa/alice open-handoff remote add work https://artifacts.example.com` with your site's
address. If the home is already linked, check it with `OPEN_HANDOFF_HOME=/srv/oa/alice open-handoff remote list`.
Restart the gateway after changing settings.

When the plugin runs in the gateway process, the launch profile keeps its existing environment. Other profiles
use their own Open Handoff settings, including `OPEN_HANDOFF_CLI`. Without an explicit home, each of those
profiles uses `runtime/` under its plugin data directory. With `plugins.isolation: host`, each profile runs in a
separate process, so set distinct homes explicitly.

To keep project files separate too, set a different `homeWorkspace` in each home. Changing homes leaves earlier
publications and session records in place.

## Known limits

- **Use the tools, not the command line.** The agent should make and change artifacts with the three tools. An
  `open-handoff` command it runs in a shell speaks for harness `cli` unless it passes `--harness hermes`; even then
  it names the session only where `HERMES_SESSION_KEY` is set (not in a classic CLI session). The daemon then takes
  it for another owner than the session's tools, and comments on what it made go there instead of into the chat. The
  skill rendered with `--harness hermes` says to use the tools; with `--form entry` it says only how to begin, as they
  say the rest.
- **No resume.** `caps.wake.resume` is `false`: a wake for a session that is no longer live (a finished
  `hermes chat -q`) waits in the inbox until that session calls a tool again.
- **Session keys are chat keys.** In the gateway a session key names a chat (a DM, a thread). A new conversation in the
  same chat (`/new`) keeps the key, so it keeps the chat's artifacts and their comments.
- **No pages in Hermes.** `host.open` is not answered: pages open in the browser, or as a link.

## Test

```bash
node --test plugins/hermes/test/hermes.test.mjs   # part of npm test; skipped, saying so, without python3
```

It checks `schemas.json` against the daemon's tool definitions and the plugin's hello against the shipped profile,
then runs the plugin in a fake Hermes gateway (`test/fake_gateway.py`) against a real daemon in a temporary
`OPEN_HANDOFF_HOME`: the tools and hooks are registered, an artifact is made, the owner's Ask arrives live as a user
turn, a collaborator's never does, and a wake the host refuses is handed to the next turn as data. `test/sample_cases.py`
checks a page's model round with Hermes's model call faked (no model is called): the messages it sends, the refusal
codes, the model choice; and a round goes through the real stdio bridge to the kit's fake daemon and back.
