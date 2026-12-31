# Open Handoff for Doubao Work

[中文](README.zh-CN.md)

For Doubao Work (豆包工作, ByteDance's desktop agent app), in tasks that run on your own computer (「本地电脑」, Local
computer). Slide decks, design canvases, whiteboards, spreadsheets, data dashboards, docs, animated films and design
systems as folders of files that open in one local page where you view, edit, comment and export. Nothing else to
install. Doubao Work uses its own Node.js. Upload `open-handoff-doubao.zip` directly. The small ZIP (about 63 KiB
in 0.30.0) contains the skill and launcher. If no compatible runtime is installed, the launcher downloads it on
first use (39.3 MB in 0.30.0, 112.9 MB unpacked).

## Use it

1. Start a task that runs on 「本地电脑」 (Local computer). Doubao Work's cloud sandbox has no Open Handoff daemon and
   cannot reach pages on `127.0.0.1`.
2. Name Open Handoff in the request: 「用 Open Handoff 做一份 6 页的路演幻灯片」. A plain 「做一份幻灯片」 goes to
   Doubao's own PPT skill. You can also pick Open Handoff under 「技能」 (Skills), or type `/` in the message box and
   choose it.
3. The agent writes the artifact, checks it and opens it in your browser, and gives you the link in its reply.

## What it adds

| Part | File | Does |
|---|---|---|
| Manifest | `plugin.json` | the name `open-handoff`, and `extensions["com.doubao"]`: the name, description (Chinese and English) and icon Doubao Work shows |
| Icon | `com.doubao/assets/plugin-icon.png` | 512×512 |
| Skill `open-handoff` | `skills/open-handoff/SKILL.md` | how to pick the type, create, fill, check and show an artifact, rendered for Doubao (the command line only), with the front matter Doubao Work takes (`name`, a `description` of at most 300 characters, `metadata`) |
| | `skills/open-handoff/reference/new-template.md` | the guide to making a template from a sentence |
| | `skills/open-handoff/reference/new-type.md` | the guide to making an artifact type of your own |
| Launcher | `skills/open-handoff/scripts/open-handoff.mjs` | about 90 KB, Node's built-ins only: finds or downloads the runtime and runs it |

Plus `LICENSE` and `NOTICE`: eight files, a ZIP of about 80 KB. There are no hooks, no MCP server and no runtime in it.
Doubao Work refuses hooks in a personal plugin, drops a CLI connector (`com.doubao/cli.json`), takes only remote HTTPS
MCP servers, and limits a plugin to 16 MB, which the runtime does not fit in.

## Pictures

Doubao Work makes pictures with an image tool of its own, included with the app (its profile's
[`agentMedia`](../../docs/spec/profile.md#agentmedia)). So an artifact's instructions tell its agent to use that first,
at no extra cost to you, and store the file with `upload` (`provenance: {kind: "image", app: true}`); an image source
set up in Settings → Models makes what the app's tool cannot (reference pictures, a transparent background), or every
picture when you choose **Always this source** there
([Media](../../docs/settings.md#media-sound-pictures-and-video)).

## How it runs

The agent runs the launcher with the skill folder's full path, quoted, since Doubao Work keeps skills under
`Application Support`:

```bash
node "<skill>/scripts/open-handoff.mjs" artifact '{"action":"list","scope":"types"}'
```

The launcher:

1. Picks the highest runtime on this computer, registered in `<home>/runtimes.json` (Open Handoff Desktop and other
   apps register theirs) or in `<home>/runtime/<version>/`, whose version is at least the plugin's and whose Harness
   API versions fit, within your `runtime.pin`. `<home>` is `~/.agents/open-handoff` (or `$OPEN_HANDOFF_HOME`).
2. When there is none, downloads exactly the plugin's version of `@openhandoff/cli`,
   never the latest. It asks the registry npm is set to first (in Doubao Work, its mirror, npmmirror), and
   `https://registry.npmjs.org/` when that one lacks the version; `OPEN_HANDOFF_REGISTRY`, or `runtime.registry` in `settings.json`, names the only one to
   use. The download carries no credentials. It is refused unless its sha512 matches the registry's, unpacked into a
   staging folder and renamed to `<home>/runtime/<version>/`. A download cut off leaves nothing behind, and the next
   command starts it again. The agent sees how it goes on stderr.
3. Runs that runtime's `scripts/open-handoff.mjs` with the same arguments, as harness `doubao`
   (`OPEN_HANDOFF_HARNESS`, unless one is set) with `OPEN_HANDOFF_PLUGIN_DIR` set to the skill folder, and passes
   its exit code on. Doubao Work's own credentials (variables whose names start with `DOUBAO_` and contain `TOKEN`,
   `KEY` or `SECRET`) are taken out of the runtime's environment; their values are never read.

`open-handoff runtime update` requires [full access](../../docs/settings.md#agent-permissions) in an agent session. The launcher downloads only the version the
plugin was built with, which you chose when you installed the plugin; it never changes the pin. It downloads nothing
when the computer turns runtime downloads off (`OPEN_HANDOFF_RUNTIME_UPDATE=off`, or `"runtimeUpdate": "off"` in the
machine policy file), and when your pin keeps out the plugin's version and every newer one. The command then stops and
says what to do in your own terminal: install Open Handoff Desktop, or run
`open-handoff runtime pin --clear`.

A `hook` command never downloads: an app gives a hook seconds (MiniMax Code stops one after 10), so with no runtime
here it ends at once, saying nothing. Doubao Work runs no hooks of a personal plugin; the rule comes from the launcher
this plugin shares with [MiniMax Code's](../minimax/README.md) (`packages/daemon/src/light-launcher.ts`).

To see which runtime runs, without downloading or starting anything:

```bash
node "<skill>/scripts/open-handoff.mjs" runtime-path
```

It prints JSON: the runtime's folder, entry, version and source, the version the plugin needs, the home, the pin, and,
when no runtime fits, where the first call would download from (or why it would not).

## Where artifacts go

New artifacts go in the task's own folder, `~/DoubaoWork/chats/<date>/<slug>`: `artifacts/<slug>`. Each Doubao task
is one session (`MCP_VM_CONVERSATION_ID`, the same across the task's turns), so an artifact belongs to the task that
made it.

To keep them under your own Open Handoff folder instead (`~/OpenHandoff/<project>/<slug>`), run
`open-handoff config set artifactsLocation home` in your terminal. Whether Doubao Work asks before its agent writes
outside the task folder was not measured; when it cannot write there, the agent sends the files through the daemon.
See [Settings](../../docs/settings.md).

The skill's own folder is never taken for a workspace: a command run from there makes its artifact in your Open
Artifacts folder.

## Opening artifacts

Pages open in your computer's browser. The agent gives you the link (`view_url`) in its reply.

## Send to Doubao

Doubao Work cannot be woken from outside, and a personal plugin has no hooks. So when you press "Send to Doubao" on a
page (or name Doubao with `@` in a comment, or ask in the Ask pane), the page says the comments wait. The agent says so
too whenever it gives you a link. Go back to the task that made the artifact and say 「看评论」 ("check the comments"):
the agent reads them, makes the changes, checks the artifact and replies in the threads, resolving them. They also come
along in the result of the agent's next Open Handoff command in that task.

## Publish to a server

The plugin has no setting for it. Put the site in `~/.agents/open-handoff/preset.json`
(`{ "OPEN_HANDOFF_REMOTE": "https://artifacts.example.com" }`), or link one yourself with
`open-handoff remote add <name> <https://host>`. See [the plugins README](../README.md#use-a-server-instead-of-this-computer).

## The profile

`packages/daemon/harnesses/doubao.json`: level L1, `entry: "cli"` (the agent reaches the daemon through the command
line), `sessionEnv: "MCP_VM_CONVERSATION_ID"`, `markers: ["DOUBAO_OFFICE_AGENT_NAME"]` (set in every command Doubao's
agent runs, so the CLI checks the current permission level), `wake: ["inbox"]` with
`wakesIdle: false`, `open: "browser"`, `caps.tools: "cli"` and `policy.artifacts: "workspace"`. Its `rules` tell the
agent that nothing sent from a page can start a turn: whenever it gives a `view_url`, it tells you to come back to the
task and say 「看评论」 after sending, then reads what was sent with `comments '{"action":"read",…}'`; it starts no
background `wait`, since Doubao Work cannot tell it when one ends. The profile has no `generate`, so a page that asks a
model (`use("sample")`) is not offered Doubao's.

## What was checked

In Doubao Work 2.40.3 on macOS, this plugin uploaded as a personal plugin and used in a 「本地电脑」 task: asked by
name, the agent made a deck (its files written in the task folder's `artifacts/`), ran the check and opened it, with
the link in its reply. A request sent from the page's Ask pane waited; after 「看评论」 the agent read it, changed the
deck, checked it again and replied in the thread, resolving it. With no runtime on the computer, the first call
downloaded about 26 MB in 4 seconds from `registry.npmjs.org`. With the profile's rules as they are now, the agent
ended the reply that gave the link to a doc it made by telling you to come back and say 「看评论」.

Measured before, with a test plugin: hooks are refused at upload, `com.doubao/cli.json` is dropped, and the skill folder
is copied to `.user_skills/<skill>/` with its scripts still executable. In a local-computer task the agent's shell runs
in the task folder with Doubao's Node.js 22 and npm (its registry set to npmmirror) first on `PATH`, can write the home
folder, reach `127.0.0.1` and leave a process running, and has `DOUBAO_OFFICE_AGENT_NAME` and `MCP_VM_CONVERSATION_ID`
set.

The ZIP's rules, the launcher (choosing a runtime, the registries, a sha512 that does not match, two downloads at once,
the machine policy, the environment the runtime gets) and the profile are unit tests (`plugins/doubao/test/`,
`packages/daemon/test/doubao-package.test.ts`). The `doubao` end-to-end suite unpacks the built ZIP where Doubao Work
puts a skill and runs it as Doubao does, in a task folder, with a fake npm registry: the first call downloads and
installs the runtime, the artifact lands in the task folder owned by `doubao:<MCP_VM_CONVERSATION_ID>`.

The one-command install (`agents install doubao`) is tested with a fake `dbx` that keeps a sign-in, a list of
personal plugins and their versions: unit tests (`packages/daemon/test/agent-apps-doubao.test.ts`) and the `agents`
end-to-end suite's Doubao case, which also runs it inside a Doubao session, where only `install doubao` and
`update doubao` are allowed.

Not checked: Windows, a download over a slow connection inside one Doubao command, and the one-command install
against Doubao's real open platform.
