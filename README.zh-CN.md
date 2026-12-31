# Open Handoff

[English](README.md) · 简体中文 · [日本語](README.ja.md)

**Open Handoff 让任何编码 Agent 都能做出可以打开、编辑、评论的东西，而不只是一堆文件。** 你让 Agent 做一份幻灯片、
一套 UI 设计、一个设计系统、一块白板、一张表格、一个数据看板、一份文档或一段短动画，Agent 写出一个普通的文件夹；本地页面用真正的编辑器打开它，你可以直接改标题、
挪便利贴、留评论、导出。点"Send to agent"，你的评论就回到 Agent 的会话里。

https://github.com/user-attachments/assets/0d141d5a-5176-4ddd-af0d-51c0df259363

一切都在你自己的电脑上运行：不需要账号，不用上传，也不限定模型或厂商。页面或编辑器要请模型写东西时（比如给答案打分的小测验、
Sheets 帮你写公式），用的是你选定并允许的来源：你自己的 API key，或者电脑上已有的 Agent 应用。页面也可以调用你的 MCP 连接器
里的工具，每个连接器都要你先允许（见[设置](docs/settings.zh-CN.md#模型允许和连接器)）。

```
  你 ──"/open-handoff slides a 6-slide pitch"──▶ Agent（Claude Code、Codex、Cursor、Copilot……）
                                                    │ 写文件
                                                    ▼
                                          ./my-deck/project/deck.json + slides/*.html
                                                    │ 由本地 daemon 提供页面
                                                    ▼
  你 ◀── 编辑 · 评论 · 导出（PDF/PPTX/PNG/HTML）── http://127.0.0.1:<port>/a/<id>
   └──────────────── "Send to agent" ──────────────▶ 评论回到 Agent 的会话
```

## 文档指南

完整的双语（中/英）用户与 Agent 文档在 [docs/](docs/README.zh-CN.md)：

- [什么是 Open Handoff？](docs/overview.zh-CN.md) — 核心概念、核心优势与快速上手。
- [Artifact 类型总览](docs/artifact-types.zh-CN.md) — 对比全部 9 种类型、选型建议与存储模型。
- [Agent 使用指南](docs/agent-guide.zh-CN.md) — MCP 工具、CLI 回退、生命周期、评论处理与安全边界。
- [设置，以及作品存在哪里](docs/settings.zh-CN.md) — 放在项目里还是 `~/OpenHandoff` 下、怎么选，以及 `open-handoff config`。
- [匿名统计](docs/statistics.zh-CN.md) — 统计什么、发送的原文、从不发送什么，以及怎么关掉（`open-handoff statistics off`）。
- [作品库页面和文件夹](docs/library.zh-CN.md) — 在作品库页面里把作品分到文件夹，在站点上还能共享文件夹（库文件夹不是磁盘上的文件夹）。

### 在做 Agent 产品？

如果你发布的是一个 Agent 应用（桌面应用、IDE 扩展、命令行，或带本地助手的网页应用），可以把 Open Handoff 做进去：你的 Agent 通过它自己的工具创建作品，页面显示在你的界面里，人从页面发出的评论送到正确的会话。从[把 Open Handoff 接入 Agent 产品](docs/integrating.zh-CN.md)开始；Node SDK 是 [`@openhandoff/harness-kit`](packages/harness-kit/README.md)，[examples/](examples/README.md) 里有可以运行的适配器。不是用 JavaScript 写的应用用 stdio 桥（`open-handoff harness --stdio`）。

## Artifact 类型

| 类型 | 你得到什么 | 标识文件 | 导出格式 | 指南 |
|---|---|---|---|---|
| **Slides** | 演示文稿支持自定义画幅，导入 PowerPoint 和 PDF 时可中断后继续，还提供幻灯片栏、总览、演讲者备注、逐项动画、转场、演示模式、可编辑图表、布局检查和多边形相框 | `project/deck.json` | PDF、PPTX、HTML、PNG | [指南](docs/types/slides.zh-CN.md) · [SKILL](artifact-types/slides/SKILL.md) |
| **Design** | 由实时 `.dc.html` 画板组成的无限画布：界面、组件、可点击原型、便签、多页面 | `project/canvas.json` | PNG、JPEG（画板或单个元素）、PDF、HTML（单文件或 ZIP） | [指南](docs/types/design.zh-CN.md) · [SKILL](artifact-types/design/SKILL.md) |
| **Design System** | 可搜索的品牌手册，含主题令牌、对比度检查、字体、独立 HTML 页面、组件预览和素材。Design、Slides、Data 和 Motion 均可安装副本 | `project/design-system.json` | 整个文件夹（.zip） | [指南](docs/types/design-system.zh-CN.md) · [SKILL](artifact-types/design-system/SKILL.md) |
| **Whiteboard** | 多人共享的无限白板，支持便利贴、形状、箭头、手绘、分层插画、图片、表格、实时嵌入的网页、协作光标和计时器 | `db/board/meta.json` | PNG、GIF、MP4 | [指南](docs/types/whiteboard.zh-CN.md) · [SKILL](artifact-types/whiteboard/SKILL.md) |
| **Sheets** | 多人共享的电子表格：多工作表单元格、完整公式引擎、数字格式、边框、合并单元格、带筛选的数据表、下拉菜单、复选框、条件格式、冻结与分组行列、基于单元格的图表、CSV 导入、单元格历史、用你自己的模型按一句话写公式、规则和图表 | `sheet/sheet.json` | XLSX、CSV | [指南](docs/types/sheets.zh-CN.md) · [SKILL](artifact-types/sheets/SKILL.md) |
| **Data** | 用上传文件、MCP 实时查询和计算结果制作看板与报告。可追溯来源、查找文字、分享单张图表、跟随协作者和编辑草稿 | `db/dash/meta.json` | PDF、HTML、JSON | [指南](docs/types/data.zh-CN.md) · [SKILL](artifact-types/data/SKILL.md) |
| **Docs** | 分标签页的在线文档：标题、列表、表格、图表、图示、图片、日期、提及和下拉选项；幻灯片、白板和看板可以直接显示在页面里；可接受或拒绝的修改建议、评论、每个标签页各自的版本历史；可导入 Markdown、Word 和 PDF | `doc/doc.json` | Markdown、纯文本、Word、PDF、HTML；可[发到](docs/send.zh-CN.md)公众号草稿箱、飞书、Google Docs 或你的博客 | [指南](docs/types/docs.zh-CN.md) · [SKILL](artifact-types/docs/SKILL.md) |
| **Motion** | 制作动画短片或跨场景的软件演示。添加旁白、配乐、音效和字幕，调整场景时长，在画面上标注意见。录制和多版本对比可选。 | `db/film/meta.json` | MP4、GIF，可选 MOV、HTML 和 ZIP | [指南](docs/types/motion.zh-CN.md) · [SKILL](artifact-types/motion/SKILL.md) |
| **Page** | Agent 整张写好的自由 HTML 页面（小部件、小工具、小游戏或解释页），也可以按网址翻译或复刻一张网页，连同它的图片、样式和脚本；按声明开放运行时能力（共享数据库、上传、评论、实时消息、你选的模型、你的连接器里的工具）；可发布到自建的 Node 站点或 Cloudflare 站点 | `index.html` | PDF、Markdown | [指南](docs/types/page.zh-CN.md) · [SKILL](artifact-types/page/SKILL.md) |

每个类型文件夹都是一个独立的 skill：`SKILL.md` 告诉 Agent 怎么写，`reference/` 说明文件格式，`artifact-type.json`
向宿主描述这个类型，`scripts/`（构建产物）里是命令行工具和编辑器。

**模板**建在这些类型之上：一种可以反复用的做法，专门做某一类作品（按你的风格翻译、每周的周报、你的版式的幻灯片）。
用一句话描述，Agent 就能把它做出来；可以导出成 `.zip` 或放进 GitHub 仓库分享，装别人的模板也一样。见
[模板：制作、分享与安装](docs/templates.zh-CN.md)。

## 开发

由于 PR 较多、维护精力有限，目前不再接受外部 PR；如遇到问题，请描述清楚后[提交 Issue](https://github.com/ianmaciel7/open-handoff/issues/new/choose)。本地环境准备和 Issue 说明见 [CONTRIBUTING.md](CONTRIBUTING.md)（英文）。

### 从源码构建

在源码目录里安装依赖，构建工作区和插件。

```bash
npm ci
npm run build
node scripts/build-plugins.mjs
```

开发时可以用 `dist/plugins/` 代替各插件安装说明中的解压目录。

要用本地最新源码启动 Desktop 并启用热更新，在仓库根目录运行 `npm run desktop`。它会补齐缺失依赖，
构建 runtime 和应用，并监听修改。React/CSS 原地更新；runtime 修改后重新构建，只重启 daemon（打开的标签页重新加载）；主进程和 preload 修改要等你在它的终端里输入 `r` 才重启，应用不会自己弹到前台。
开发配置目录默认为 `.desktop-dev/`，daemon 端口为 4890；可用
`npm run desktop -- --home /tmp/oa-desktop --port 4891` 覆盖。agent 用的是另一个 daemon，要在 Desktop 里让 agent
来做作品，请运行 `npm run desktop -- --shared-home`。详见 [Desktop 开发指南](apps/desktop/DEVELOPMENT.zh-CN.md)。

```bash
npm run typecheck
npm test             # 单元测试（node --test）
npm run e2e          # 端到端测试：用 CLI 和 Chrome 驱动构建好的类型，见 e2e/README.md
```

`crates/` 里的 Rust crate 会编译成 WebAssembly，产物已经提交在 `packages/wasm-*/generated/` 下，所以只有改了 crate
才需要 Rust 工具链：

```bash
node scripts/build-wasm.mjs   # 需要 cargo + wasm32-unknown-unknown、wasm-bindgen、wasm-opt
```

### 发布

`node scripts/build-npm.mjs` 把要发布的包整理到 `dist/npm/`：`@openhandoff/*` 库包（编译成 JavaScript，带类型声明）、
`@openhandoff/cli`（自带 daemon 的 `open-handoff` 命令）、`dsh-open-handoff`、`pi-open-handoff`、`omp-open-handoff` 和 `opencode-open-handoff`。发布新版的步骤：

1. 改高版本号（所有包和插件清单共用一个版本号）。
2. 运行 `node scripts/changelog.mjs` 列出上一个 tag 以来的提交，据此在 [CHANGELOG.md](CHANGELOG.md) 顶部加一节
   `## [x.y.z] - 日期`，按 Added / Changed / Fixed 写清用户能感知的变化，并在文末补上对比链接。
3. 将提交推送到 `main` 后，立即把同一提交的两个标签一起推送（`git push --atomic origin vx.y.z desktop-vx.y.z`）。
   npm 和桌面端构建与 CI 并行。两个发布任务都会等该提交的 Ubuntu、Windows 检查和两端构建全部通过。
   CHANGELOG.md 里没有这个版本的条目时，[Publish to npm](.github/workflows/publish-npm.yml)
   工作流会直接停下。有对应条目时，工作流通过 trusted publishing 发布 npm 上还没有的版本，并在该 tag 的 GitHub Release
   为每个插件分别上传 `open-handoff-<app>.zip`，用该条目作为发布说明。随后把每个插件的构建产物提交到各应用安装它的仓库
   （`open-handoff-claude-code`、`-codex`、`-copilot`、`-cursor`、`-devin`、`-zcode`、`-hermes`、`-agy`、`-grok`、`-workbuddy`、`-orca`），
   把 skill 提交到 `open-handoff-skills`，并打上版本 tag，已安装的插件用各应用自己的更新命令就能升级。官网不在本仓库维护，在发布之后另行部署。

在本机也可以运行 `node scripts/publish-npm.mjs` 发布 npm 包，可加 `--dry-run` 预览。
新包首次发布时，用 `node scripts/publish-npm.mjs --claim` 发布已准备好的包，并将工作流设为其 trusted publisher。

0.23.0 是改名为 Open Handoff 后的第一版，还要在本机用旧名字再发一次，让按旧名字装的东西能更新上来：
`node scripts/build-npm.mjs --legacy` 准备 `@open-handoff/cli`、`dsh-open-handoff`、`pi-open-handoff` 和 `omp-open-handoff`，
`node scripts/publish-npm.mjs --legacy` 发布它们，之后 `node scripts/publish-npm.mjs --deprecate-legacy` 把旧名字标为 deprecated
（见 [Build, test and release](docs/references/build-test-release.md#releasing)）。

Open Handoff Desktop 共用版本号，使用独立的 `desktop-v<版本>` tag。[Desktop release 工作流](.github/workflows/desktop-release.yml)
为 macOS 应用完成 Developer ID 签名、Apple 公证并在 GitHub 发布 ZIP / DMG 和更新清单，同一个 release 里还有 Windows x64
安装程序和免安装 ZIP（暂未做代码签名）。macOS Apple Silicon 正式签名版默认从
GitHub 检查桌面应用更新；有更新时，侧边栏“设置”右边显示更新按钮，点击可查看下载进度并重启安装，本机服务随之一起更新，也可开启自动下载。
Open Handoff Desktop 0.19.x 会原地更新到它，设置、登录状态、装成应用的作品和 `open-handoff://` 链接都保留。
配置见[桌面应用发布指南](apps/desktop/RELEASING.zh-CN.md)。

## 仓库结构

| 路径 | 内容 |
|---|---|
| `artifact-types/` | 九种类型，各自是一个 skill：`SKILL.md`、`reference/`、`artifact-type.json`（`page` 没有自己的编辑器和 CLI）。 |
| `skills/open-handoff/` | 统一的 `/open-handoff <类型或模板>` skill；`vendor/`（构建产物）里是 daemon。 |
| `plugins/` | 为各个 Agent 应用打包的 skill，带 hooks 和 MCP 配置（[README](plugins/README.md)）。 |
| **平台** | |
| `packages/daemon` | `open-handoff` daemon：类型注册、artifact 库、Agent 工具、MCP、唤醒路由、Harness API。 |
| `packages/shell` | daemon 的页面：包住每个 artifact 的 Shell 框架、`/` 上的作品库页面（`packages/library-page`，带模板库和设置页），以及站点的首页。 |
| `packages/protocol` | daemon、harness 适配器、类型服务、Shell 和页面之间共享的类型化协议。 |
| `packages/harness-kit` | Agent 应用用来连接 daemon、显示页面和接收唤醒的 SDK（[README](packages/harness-kit/README.md)）。 |
| `packages/runtime` | `window.openhandoff`，页面使用的能力 API（文件、上传、用户、Agent、在线状态、下载）。 |
| `packages/type-server`、`packages/server-sdk` | 每种类型的本地服务和 `cli.mjs`；服务端共享代码。 |
| **类型** | |
| `packages/slides-core`、`slides-editor` | Slides 的数据模型（HTML 子集、`deck.json`）和编辑器。 |
| `packages/design-core`、`design-editor`、`dc` | Design 的数据模型（`canvas.json`）、编辑器，以及 `.dc.html` 画板格式。 |
| `packages/design-system-core`、`design-system-editor` | Design System 的数据模型（令牌语法、CSS 编译器）和编辑器。 |
| `packages/whiteboard-core`、`whiteboard-editor` | Whiteboard 的数据模型（schema、实时同步、几何计算）和编辑器。 |
| `packages/sheets-core`、`sheets-editor` | Sheets 的数据模型（工作簿、单元格、样式、数据表、图表）和编辑器。 |
| `packages/data-core`、`data-editor` | Data 的数据模型（数据集、查询、规则、看板页面）和编辑器。 |
| `packages/docs-core`、`docs-editor` | Docs 的数据模型（带 ID 的块与字符、ops、修订建议、Markdown）和编辑器。 |
| `packages/motion-core`、`motion-stage`、`motion-audio`、`motion-export`、`motion-editor` | 影片文档和关键帧、沙箱舞台和 `kit`、声音合成与混音、时间轴编辑器和导出。 |
| **共享** | |
| `packages/live-store` | Whiteboard、Data 与 Motion 共用的实时文档同步库。 |
| `packages/ui`、`editor-kit`、`export-kit` | UI 组件库（Base UI + Tailwind）、各编辑器共用的部分（评论、历史、在线状态……）、浏览器端导出。 |
| `packages/canvas-engine`、`wasm-*`、`crates/` | WebGL2 画布引擎，以及背后的 Rust/WebAssembly crate（画布、导出、白板几何、数据规则、表格公式引擎与动效编码/频闪分析）。 |
| `examples/` | 可以运行的 Agent 应用接入示例（[README](examples/README.md)）。 |
| `e2e/` | 端到端测试。 |
| `scripts/` | `build.mjs`、`build-plugins.mjs`、`build-skill.mjs`、`build-wasm.mjs`。 |

## 许可证

[Apache License 2.0](LICENSE)，详见 [NOTICE](NOTICE)。
