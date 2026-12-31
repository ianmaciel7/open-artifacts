# Open Handoff for Pi

[中文](README.zh-CN.md)

Slide decks, design canvases, whiteboards, spreadsheets, data dashboards, docs, animated films and design systems as
folders of files that open in one local page where you view, edit and comment, made by
[Pi](https://pi.dev). Type `/open-handoff slides a 6-slide pitch for this repo` (or `design …`, `whiteboard …`,
`sheets …`, `data …`, `docs …`, `motion …`, `page …`).

This is a Pi package (`pi-open-handoff`) with one extension. It is a full adapter (L3) over the Harness API, built on
`@openhandoff/harness-kit`, and it carries the Open Handoff runtime (`@openhandoff/cli`).

## What it gives Pi

| Part | Does |
| --- | --- |
| Tools `Artifact`, `ArtifactData`, `ArtifactComments` | Registered as Pi tools with the daemon's own schemas. Each call names the Pi session, so the artifacts it makes belong to that session. A daemon error fails the call, and its text keeps everything the daemon said (a conflict's current files included). Esc stops waiting for a call; nothing else times a call out. |
| Comments and requests from the page | They reach the session that owns the artifact right away. Your own words become a user message: a new turn when Pi is idle, steered into the running turn otherwise. A collaborator's comment or a system message (a background task's result) becomes an `open-handoff` custom message that the model reads and that is never taken for your words; it wakes an idle Pi the same way. What was sent while the session was closed comes when you open it again (`pi --resume`). |
| System prompt | The always-on Open Handoff prompt, as its own `<open_handoff>` section of Pi's system prompt: a short one until the session has the tools ([below](#when-a-session-gets-the-tools)). A run without the artifact tools (`--tools`, `--exclude-tools`) gets none; one with some of them reads only about those. |
| Skill `open-handoff` | Rendered for Pi (native tools, pages in the computer's browser) into `~/.agents/open-handoff/skills/pi/` and given to Pi on start. It says how to begin; the tools say the rest. `/skill:open-handoff` loads it. |
| Command `/open-handoff <type or template> <what to make>` | Runs the skill with your request, with the installed types, then the templates, as completions. |
| Session state | `running` while Pi works and `idle` when it has settled, so pages say whether the agent is busy. Files Pi's own `write` and `edit` tools change are reported (`agent.wrote`), so an open page follows at once. |

Pi has no page view of its own: `Artifact {action: "open"}` opens the page in the computer's browser, and the agent
gives you its `view_url` too.

## When a session gets the tools

The three tools and their instructions are about 20,000 characters, in every request. So a session starts with about
1,000: what Open Handoff is, when something belongs in an artifact, and one small tool, `open_handoff`, which the
model calls to get the rest. `/open-handoff`, `/skill:open-handoff`, an `open-handoff://` address and a comment or
request from a page bring them without that call, in the same request. Once a session has them it keeps them, also with
`pi --continue`, `/resume` and `/fork`. When the model makes the call itself, that is one more request, and the
instructions are in the call's answer: Pi puts its system prompt together once a turn. A model that takes no new tools in
the middle of a session then reads what it had cached of it again, once.

To give every session the tools from its start, with their whole texts (about 28,800 characters), set
`OPEN_HANDOFF_LOADING=always` in the environment Pi starts in, or
`loading: 'always'` when your own extension calls `openHandoff()`
([all the plugins](../README.md#when-a-session-gets-the-tools)). With `--tools` that names the artifact
tools, or `--exclude-tools open_handoff`, the run has them from its start too.

## Pages that ask a model

A page can ask a model for text (`sample`). When you pick Pi as the page's model source, Pi answers with the model
your session uses and the keys or logins Pi already has: nothing new to set up. You are asked before a page can use a
model at all, and the Shell shows how much each artifact has used. When Pi's key or login is missing or rejected, the
page tells you to sign in to Pi again; when its text does not fit the model's context, it says so.

The request goes straight to the model, outside the session: it is not added to the conversation, and Pi runs none of
its own tools for it (a page's tools run in the page). Limits:

- One model: the session's (`/model` changes it). There are no separate fast or most capable ones; a page that asks
  for one gets the session's model.
- Images only when that model reads them, as of when Pi connected to Open Handoff.
- An older Pi without `ctx.modelRegistry` does not offer this.

## Where artifacts go

New artifacts go under your own Open Handoff folder, one folder per project: `~/OpenHandoff/<project>/<slug>`. Pi
lets its agent write there, and the repository stays clean. To keep them in the project instead
(`<session's folder>/artifacts/<slug>`), run `open-handoff config set artifactsLocation workspace` in your terminal,
with `--local` for one project only. See [Settings](../../docs/settings.md).

## How it starts the daemon

A Pi session that never makes an artifact starts nothing. When a daemon already runs at session start, the session
connects and attaches, so comments reach it. Otherwise the first Open Handoff tool call starts the newest compatible
runtime on this computer (this package's `@openhandoff/cli` is one) and connects. A reconnect attaches the session
again. `/new`, `/resume`, `/fork` and `/reload` close the old session's connection, and the new session makes its own.

The daemon's profile for Pi is `packages/daemon/harnesses/pi.json` (harness `pi`). Pi's shell commands carry
`PI_CODING_AGENT` and `PI_SESSION_ID`, so an `open-handoff` command the agent runs is known as Pi's, and the commands
that are the person's (publishing, sites) refuse to run there.

Set `PI_OPEN_HANDOFF_DEBUG=1` to have the extension write what it does to stderr. To check a running session, run
`open-handoff doctor --harness pi --session <id>` (the session id is Pi's `/session`).

## Build and test

There is nothing to build: Pi loads `src/index.ts` as it is. Pi's API is declared in `src/pi.ts`, so the package
depends on no copy of Pi.

```bash
node --test plugins/pi/test/*.test.ts   # against a fake Pi and the kit's fake daemon (part of npm test)
npm run e2e -- --only pi --no-browser   # the real pi against a real daemon, with a scripted local model
```

The e2e suite needs `pi` on `PATH`; it uses a temporary Pi agent folder, so your own Pi settings and sign-ins are not
read. See [e2e/README.md](../../e2e/README.md).
