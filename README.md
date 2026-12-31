# Open Handoff

> **Open Handoff is a fork of [Open Artifacts](https://github.com/openartifactsai/open-artifacts)** by
> [openartifactsai](https://github.com/openartifactsai), under the same [Apache License 2.0](LICENSE). The original
> copyright and notices are kept in [NOTICE](NOTICE).
>
> - **Why another name:** this project starts from Open Artifacts and is meant to grow beyond it, with parts that have
>   nothing to do with Open Artifacts. None of those parts exist yet.
> - **What is different today:** the name. The command is `open-handoff`, the skill is `/open-handoff` and the plugin id
>   is `open-handoff`. The features are the upstream ones.
> - **What keeps the upstream name:** the `@openartifactsai/*` npm packages, the `OPEN_ARTIFACTS_*` environment
>   variables, the `~/OpenArtifacts` folder and the `open-artifacts.ai` addresses, which belong to upstream.
> - **Installing:** this fork publishes no packages, plugins or releases yet. The install commands and downloads below
>   come from upstream and do not install this fork. To run it, [build from source](#build-from-source).
> - **Issues:** report problems with this fork in this repository, not upstream.

English · [简体中文](README.zh-CN.md) · [日本語](README.ja.md) (the translations do not carry this note)

**Open Handoff lets any coding agent make things people can open, edit and comment on, not just files.** You ask
your agent for a slide deck, a UI design, a design system, a whiteboard, a spreadsheet, a data dashboard, a doc or a short animated film. The agent writes a plain folder of files.
A local page opens it in a real editor, where you can fix a title, move a sticky note, leave comments, and export. Then
"Send to agent" sends your comments back to the agent's session.

https://github.com/user-attachments/assets/148727c2-e51a-433f-9aca-7b6c47f178c7

Everything runs on your machine. No account, no upload, no specific model or vendor. A page or an editor that asks a
model to write (a quiz that grades answers, Sheets suggesting a formula) uses the source you pick and allow: your own
API key, or an agent app already on your computer. A page can also call your MCP connectors' tools, once you allow
each one ([Settings](docs/settings.md#models-permissions-and-connectors)).

```
  you ──"/open-handoff slides a 6-slide pitch"──▶ agent (Claude Code, Codex, Cursor, Copilot, …)
                                                     │ writes files
                                                     ▼
                                           ./my-deck/project/deck.json + slides/*.html
                                                     │ served by the local daemon
                                                     ▼
  you ◀── edit · comment · export (PDF/PPTX/PNG/HTML) ── http://127.0.0.1:<port>/a/<id>
   └──────────────── "Send to agent" ──────────────▶ comments arrive back in the agent's session
```

## Documentation

Start in [docs/](docs/README.md) for full bilingual (English / 中文) guides for both users and AI agents:

- [What is Open Handoff?](docs/overview.md) — Core concept, key advantages, and quick start.
- [Artifact types overview](docs/artifact-types.md) — Compare all 9 types, how to choose, and storage models.
- [How agents use Open Handoff](docs/agent-guide.md) — MCP tools, CLI fallback, workflow lifecycle, comments, and safety rules.
- [Settings, and where artifacts are kept](docs/settings.md) — In the project or under `~/OpenHandoff`, how to choose, and `open-handoff config`.
- [Anonymous statistics](docs/statistics.md) — What is counted and sent, word for word, what never is, and how to turn it off (`open-handoff statistics off`).
- [The library page and its folders](docs/library.md) — Sort artifacts into folders on the library page, and share a folder on a site (a folder is not a folder on disk).

### Building an agent product?

If you ship an agent app (desktop, IDE extension, command line, or a web app with a local helper), you can make Open
Artifact part of it: your agent makes artifacts through its own tools, the pages show in your UI, and the comments
people send from a page arrive in the right session. Start at
[Integrating Open Handoff into an agent product](docs/integrating.md); the Node SDK is
[`@openhandoff/harness-kit`](packages/harness-kit/README.md), and [examples/](examples/README.md) has runnable
adapters. Apps not written in JavaScript use the stdio bridge (`open-handoff harness --stdio`).

## Artifact types

| Type | What you get | Folder marker | Exports | Guides |
|---|---|---|---|---|
| **Slides** | Flexible slide sizes, resumable PowerPoint and PDF import, slide rail, overview, speaker notes, builds and transitions, presenter mode, editable diagrams, layout checks and polygon picture frames | `project/deck.json` | PDF, PPTX, HTML, PNG | [Guide](docs/types/slides.md) · [SKILL](artifact-types/slides/SKILL.md) |
| **Design** | An infinite canvas of live `.dc.html` artboards: screens, components, click-through prototypes, notes, pages | `project/canvas.json` | PNG and JPEG (artboards or elements), PDF, HTML (single file or ZIP) | [Guide](docs/types/design.md) · [SKILL](artifact-types/design/SKILL.md) |
| **Design System** | Searchable brand book with theme tokens, contrast checks, typography, HTML pages, component previews and assets. Install a copy in Design, Slides, Data or Motion | `project/design-system.json` | Whole folder (.zip) | [Guide](docs/types/design-system.md) · [SKILL](artifact-types/design-system/SKILL.md) |
| **Whiteboard** | A shared infinite board with stickies, shapes, arrows, ink, layered illustrations, images, tables, live embeds, cursors and a timer | `db/board/meta.json` | PNG, GIF, MP4 | [Guide](docs/types/whiteboard.md) · [SKILL](artifact-types/whiteboard/SKILL.md) |
| **Sheets** | A shared spreadsheet: several sheets of cells, a full formula engine, number formats, borders, merged cells, tables with filters, dropdowns, checkboxes, conditional formats, frozen and grouped rows, charts from cells, CSV import, cell history, formulas, rules and charts from words with your own model | `sheet/sheet.json` | XLSX, CSV | [Guide](docs/types/sheets.md) · [SKILL](artifact-types/sheets/SKILL.md) |
| **Data** | Live dashboards and reports from uploads, MCP queries and calculations. Trace a number, search the page, link to a chart, follow a teammate or edit a draft. | `db/dash/meta.json` | PDF, HTML, JSON | [Guide](docs/types/data.md) · [SKILL](artifact-types/data/SKILL.md) |
| **Docs** | A living document in tabs: headings, lists, tables, charts, diagrams, pictures, dates, mentions and dropdowns; decks, boards and dashboards shown live in the page; suggested edits to accept or reject, comments, a version history per tab; imports Markdown, Word and PDF | `doc/doc.json` | Markdown, plain text, Word, PDF, HTML; [sent](docs/send.md) to WeChat drafts, Feishu, Google Docs or your blog | [Guide](docs/types/docs.md) · [SKILL](artifact-types/docs/SKILL.md) |
| **Motion** | Animated films and software demos that follow the action across scenes. Add narration, sound effects, captions and frame comments, or adjust scene timing. Recording and alternate cuts are optional. | `db/film/meta.json` | MP4 and GIF, optionally MOV, HTML and ZIP | [Guide](docs/types/motion.md) · [SKILL](artifact-types/motion/SKILL.md) |
| **Page** | A free HTML page the agent writes whole (a widget, tool, mini game or explainer page), or a web page translated or rebuilt from its URL with its own pictures, styles and scripts; it gets the runtime capabilities it declares (a shared database, uploads, comments, live messages, a model you pick, your connectors' tools); publishes to a self-hosted Node or Cloudflare site | `index.html` | PDF, Markdown | [Guide](docs/types/page.md) · [SKILL](artifact-types/page/SKILL.md) |

Each type folder is a self-contained skill: `SKILL.md` tells the agent how to write it, `reference/` documents the
file format, `artifact-type.json` describes it to hosts, and `scripts/` (built) holds the CLI and editors.

**Templates** build on these types: a reusable way to make one kind of artifact (a translation in your style, a weekly
report, a deck in your look). Describe one in a sentence and your agent makes it; share it as a `.zip` or from a GitHub
repository, and install others' the same way. See [Templates: make, share and install](docs/templates.md).

## Development

We are no longer accepting external pull requests due to limited bandwidth — if you run into a problem, please describe
it clearly and [open an issue](https://github.com/ianmaciel7/open-handoff/issues/new/choose). For local setup and issue
guidelines, see [CONTRIBUTING.md](CONTRIBUTING.md).

### Build from source

From a source checkout, install dependencies and build the workspace and plugin folders.

```bash
npm ci
npm run build
node scripts/build-plugins.mjs
```

For local plugin development, use `dist/plugins/` wherever the installation guides use the extracted folder.

To run Desktop from the latest local sources with hot updates, use `npm run desktop` at the repository root. It
installs missing dependencies, builds the runtime and app, and watches changes. React/CSS update in place; runtime changes
rebuild and restart only the daemon (the open tabs reload); main-process and preload changes wait until you type `r`
in its terminal, so the app never jumps to the front by itself. The development profile is `.desktop-dev/`, the daemon port is 4890;
override them with `npm run desktop -- --home /tmp/oa-desktop --port 4891`. Your agents use another daemon, so to
build artifacts with them from Desktop, run `npm run desktop -- --shared-home`. See the [Desktop development guide](apps/desktop/DEVELOPMENT.md).

```bash
npm run typecheck
npm test             # unit tests (node --test)
npm run e2e          # end-to-end: drives the built types with the CLI and Chrome, see e2e/README.md
```

The Rust crates in `crates/` compile to WebAssembly. Their output is committed under `packages/wasm-*/generated/`,
so you only need Rust when you change a crate:

```bash
node scripts/build-wasm.mjs   # needs cargo + wasm32-unknown-unknown, wasm-bindgen, wasm-opt
```

### Releasing

`node scripts/build-npm.mjs` stages the npm packages in `dist/npm/`: the `@openhandoff/*` libraries (compiled to
JavaScript with type declarations), `@openhandoff/cli` (the `open-handoff` command with the daemon vendored),
`dsh-open-handoff`, `pi-open-handoff`, `omp-open-handoff` and `opencode-open-handoff`. To release:

1. Raise the versions (every package and plugin manifest shares one version).
2. Run `node scripts/changelog.mjs` for the commits since the last tag, and add a `## [x.y.z] - date` entry at the top
   of [CHANGELOG.md](CHANGELOG.md) that says what changed for people using it (Added / Changed / Fixed), plus its
   compare link at the bottom.
3. Push the commit to `main`, then immediately push both tags on that commit together
   (`git push --atomic origin vx.y.z desktop-vx.y.z`). The npm and Desktop builds run alongside CI.
   Both publishers wait for Ubuntu and Windows CI and both builds to pass on that commit.
   The [Publish to npm](.github/workflows/publish-npm.yml) workflow requires a
   changelog entry for the tag. It publishes new package versions through npm trusted publishing, attaches
   one ZIP per plugin (`open-handoff-<app>.zip`) to the tag's GitHub release
   and uses the changelog entry as its release notes. It
   then commits each plugin's build to the repository its app installs it from (`open-handoff-claude-code`,
   `-codex`, `-copilot`, `-cursor`, `-devin`, `-zcode`, `-hermes`, `-agy`, `-grok`, `-workbuddy`, `-orca`) and the skill to
   `open-handoff-skills`, tagged with the version, so installed plugins update with their app's own command. The
   website is maintained outside this repository and is deployed separately after a release.

A package npm doesn't have yet is claimed once from a computer before its first release:
`node scripts/publish-npm.mjs --claim` publishes its staged version and sets the workflow as its trusted publisher.
`node scripts/publish-npm.mjs` publishes from a computer too (`--dry-run` to look first).

0.23.0, the first release as Open Handoff, is also published once under the old names, from a computer, so that what
was installed by them updates onto it: `node scripts/build-npm.mjs --legacy` stages `@open-handoff/cli`,
`dsh-open-handoff`, `pi-open-handoff` and `omp-open-handoff`, `node scripts/publish-npm.mjs --legacy` publishes
them, and `node scripts/publish-npm.mjs --deprecate-legacy` then marks the old names deprecated (see
[Build, test and release](docs/references/build-test-release.md#releasing)).

Open Handoff Desktop uses the same version, with separate `desktop-v<version>` tags. Its [Desktop release workflow](.github/workflows/desktop-release.yml)
signs the macOS app with Developer ID, notarizes it and publishes ZIP / DMG assets and update metadata to GitHub, with
a Windows x64 installer and portable ZIP (not code signed yet) in the same release. The signed macOS Apple Silicon app
checks GitHub for desktop updates by default; a button beside Settings in the sidebar offers download with progress
and restart to install, and the update brings the matching local service with it. Automatic download is optional. Open
Artifact Desktop 0.19.x updates to it in place and keeps its settings, sign-ins, installed artifact apps and
`open-handoff://` links.
See [desktop release setup](apps/desktop/RELEASING.md).

## Repository layout

| Path | Contents |
|---|---|
| `artifact-types/` | The nine types as skills: `SKILL.md`, `reference/`, `artifact-type.json` (`page` has no editor or CLI of its own). |
| `skills/open-handoff/` | The one `/open-handoff <type or template>` skill; `vendor/` (built) carries the daemon. |
| `plugins/` | The skill packaged per agent app, with hooks and MCP config ([README](plugins/README.md)). |
| **Platform** | |
| `packages/daemon` | The `open-handoff` daemon: type registry, artifact library, agent tools, MCP, wake routing, the Harness API. |
| `packages/shell` | The daemon's pages: the Shell frame around every artifact, the library page at `/` (`packages/library-page`, with its Templates and Settings views), and a site's home page. |
| `packages/protocol` | Typed contracts shared by the daemon, harness adapters, type servers, the Shell and pages. |
| `packages/harness-kit` | The SDK an agent app uses to connect to the daemon, show pages and receive wakes ([README](packages/harness-kit/README.md)). |
| `packages/runtime` | `window.openhandoff`, the capability API pages use (files, uploads, user, agent, presence, downloads). |
| `packages/type-server`, `packages/server-sdk` | The per-type local server and `cli.mjs`; shared server code. |
| **Types** | |
| `packages/slides-core`, `slides-editor` | Slides model (HTML subset, `deck.json`) and editor. |
| `packages/design-core`, `design-editor`, `dc` | Design model (`canvas.json`), editor, and the `.dc.html` artboard format. |
| `packages/design-system-core`, `design-system-editor` | Design System model (token grammar, CSS compiler) and editor. |
| `packages/whiteboard-core`, `whiteboard-editor` | Whiteboard model (schema, live sync, geometry) and editor. |
| `packages/sheets-core`, `sheets-editor` | Sheets model (workbook, cells, styles, tables, charts) and editor. |
| `packages/data-core`, `data-editor` | Data model (datasets, queries, rules, the dashboard page) and editor. |
| `packages/docs-core`, `docs-editor` | Docs model (blocks and characters with ids, ops, suggestions, markdown) and editor. |
| `packages/motion-core`, `motion-stage`, `motion-audio`, `motion-export`, `motion-editor` | Film documents, keyframes, the sandboxed stage and its `kit`, audio synthesis and mixing, the timeline editor and exports. |
| **Shared** | |
| `packages/live-store` | Live document sync shared by Whiteboard, Data and Motion. |
| `packages/ui`, `editor-kit`, `export-kit` | UI kit (Base UI + Tailwind), what editors share (comments, history, presence…), browser-side exports. |
| `packages/canvas-engine`, `wasm-*`, `crates/` | WebGL2 canvas engine and the Rust/WebAssembly crates behind it, exports, whiteboard geometry, data rules, the sheets formula engine and motion (GIF/MOV encoding, flash analysis). |
| `examples/` | Runnable integrations of an agent app ([README](examples/README.md)). |
| `e2e/` | End-to-end tests. |
| `scripts/` | `build.mjs`, `build-plugins.mjs`, `build-skill.mjs`, `build-wasm.mjs`. |

## License

[Apache License 2.0](LICENSE). See [NOTICE](NOTICE).
