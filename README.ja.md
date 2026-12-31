# Open Handoff

[English](README.md) · [简体中文](README.zh-CN.md) · 日本語

**Open Handoff を使うと、どんなコーディングエージェントでも、ただのファイルではなく、人が開いて編集し、コメントできるものを作れます。** エージェントに、
スライドデッキ、UI デザイン、デザインシステム、ホワイトボード、スプレッドシート、データダッシュボード、ドキュメント、短いアニメーション映像を頼むと、エージェントはファイルの入ったプレーンなフォルダーを書き出します。
ローカルのページがそれを本物のエディターで開き、タイトルを直したり、付箋を動かしたり、コメントを残したり、エクスポートしたりできます。そして
「Send to agent」で、コメントがエージェントのセッションに送り返されます。

https://github.com/user-attachments/assets/0d141d5a-5176-4ddd-af0d-51c0df259363

すべてはあなたのコンピューター上で動きます。アカウントもアップロードも不要で、特定のモデルやベンダーにも依存しません。モデルに文章を書かせるページやエディター
（答えを採点するクイズ、数式を提案する Sheets など）は、あなたが選んで許可した提供元を使います。自分の API キーか、すでにコンピューターにある
エージェントアプリです。ページは MCP コネクターのツールも呼び出せますが、ツールごとに許可が必要です（[設定](docs/settings.md#models-permissions-and-connectors)）。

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

## ドキュメント

ユーザーと AI エージェントの両方に向けた、英語と中国語の完全なガイドは [docs/](docs/README.md) から始まります。

- [Open Handoff とは](docs/overview.md) — 基本的な考え方、主な利点、クイックスタート。
- [Artifact タイプの概要](docs/artifact-types.md) — 9 つのタイプの比較、選び方、保存モデル。
- [エージェントによる Open Handoff の使い方](docs/agent-guide.md) — MCP ツール、CLI でのフォールバック、ワークフローのライフサイクル、コメント、安全上のルール。
- [設定と Artifact の保存場所](docs/settings.md) — プロジェクト内か `~/OpenHandoff` か、その選び方、そして `open-handoff config`。
- [匿名の統計](docs/statistics.md) — 何を数え、何を送るか（送る内容そのまま）、決して送らないもの、オフにする方法（`open-handoff statistics off`）。
- [ライブラリページとフォルダー](docs/library.md) — ライブラリページで Artifact をフォルダーに分け、フォルダーをサイトで共有します（このフォルダーはディスク上のフォルダーではありません）。

### エージェント製品を作っていますか？

エージェントアプリ（デスクトップ、IDE 拡張機能、コマンドライン、またはローカルのヘルパーを持つ Web アプリ）を提供しているなら、Open
Artifact をその一部にできます。エージェントは自身のツールで Artifact を作り、ページはあなたの UI に表示され、
ページから送られたコメントは正しいセッションに届きます。まずは
[エージェント製品への Open Handoff の統合](docs/integrating.md)をご覧ください。Node SDK は
[`@openhandoff/harness-kit`](packages/harness-kit/README.md) で、[examples/](examples/README.md) には実行できる
アダプターがあります。JavaScript で書かれていないアプリは、stdio ブリッジ（`open-handoff harness --stdio`）を使います。

## Artifact タイプ

| タイプ | 得られるもの | フォルダーの目印 | エクスポート | ガイド |
|---|---|---|---|---|
| **Slides** | 1920×1080（または 4:3）のデッキ：スライドレール、一覧表示、スピーカーノート、ビルド、トランジション、プレゼンターモード、編集できる図、レイアウトチェック、多角形の画像フレーム | `project/deck.json` | PDF, PPTX, HTML, PNG | [ガイド](docs/types/slides.md) · [SKILL](artifact-types/slides/SKILL.md) |
| **Design** | ライブな `.dc.html` アートボードを並べた無限キャンバス：画面、コンポーネント、クリックで遷移するプロトタイプ、メモ、ページ | `project/canvas.json` | PNG, JPEG, PDF, HTML | [ガイド](docs/types/design.md) · [SKILL](artifact-types/design/SKILL.md) |
| **Design System** | ブランドブック：トークン、コントラストチェック付きの色、書体見本、ライブなコンポーネントプレビュー、アセット。デザイン、デッキ、ダッシュボード、映像にインストールできます | `project/design-system.json` | — | [ガイド](docs/types/design-system.md) · [SKILL](artifact-types/design-system/SKILL.md) |
| **Whiteboard** | 共有の無限ボード：付箋、図形、矢印、手書き、画像、表、埋め込み、ライブカーソル、タイマー | `db/board/meta.json` | PNG, GIF, MP4 | [ガイド](docs/types/whiteboard.md) · [SKILL](artifact-types/whiteboard/SKILL.md) |
| **Sheets** | 共有のスプレッドシート：複数のシート、本格的な数式エンジン、数値の書式、罫線、セルの結合、フィルター付きのテーブル、ドロップダウン、チェックボックス、条件付き書式、行の固定とグループ化、セルからのグラフ、CSV のインポート、セルの履歴、自分のモデルを使って言葉から作る数式・ルール・グラフ | `sheet/sheet.json` | XLSX, CSV | [ガイド](docs/types/sheets.md) · [SKILL](artifact-types/sheets/SKILL.md) |
| **Data** | ライブなダッシュボードやレポート：CSV/JSON/テキストのアップロード、ライブな MCP コネクターのクエリ、計算から作るデータセットを、プレーンな HTML/CSS/d3 のページで描画します。Sources で各数値の出どころを確認でき、フィルター、手動での編集、リミックスの下書きにも対応しています | `db/dash/meta.json` | PDF, HTML, JSON | [ガイド](docs/types/data.md) · [SKILL](artifact-types/data/SKILL.md) |
| **Docs** | タブで構成されるリビングドキュメント：見出し、リスト、表、画像、日付、メンション、ドロップダウン。承認または却下できる編集の提案、コメント、タブごとのバージョン履歴。Markdown、Word、PDF をインポートできます | `doc/doc.json` | Markdown, Word, PDF, HTML | [ガイド](docs/types/docs.md) · [SKILL](artifact-types/docs/SKILL.md) |
| **Motion** | 短いアニメーション映像：時間から描画される HTML/CSS/JS のシーン、生成された音楽、粗編集から完成版まで、字幕とナレーション。文字、色、フォント、カット、スタイルを手で変更でき、コメントは特定の瞬間やフレーム内の位置に固定できます | `db/film/meta.json` | MP4, GIF, HTML, ZIP | [ガイド](docs/types/motion.md) · [SKILL](artifact-types/motion/SKILL.md) |
| **Page** | エージェントがまるごと書く自由な HTML ページ：ウィジェット、ツール、ミニゲーム、解説ページ。宣言したランタイム機能（共有データベース、アップロード、コメント、ライブメッセージ、選んだモデル、コネクターのツール）を使えます。セルフホストの Node サイトや Cloudflare サイトにも公開できます | `index.html` | — | [ガイド](docs/types/page.md) · [SKILL](artifact-types/page/SKILL.md) |

各タイプのフォルダーは自己完結した skill です。`SKILL.md` はエージェントにその書き方を伝え、`reference/` は
ファイル形式を説明し、`artifact-type.json` はホストに向けてタイプを記述し、`scripts/`（ビルド後）には CLI とエディターが入っています。

## 開発

PR の増加とメンテナンス体制の都合により、現在外部からのプルリクエストは受け付けていません。問題を見つけた場合は、状況を詳しく書いて [Issue を作成](https://github.com/ianmaciel7/open-handoff/issues/new/choose)してください。ローカル環境の準備や Issue のガイドラインは [CONTRIBUTING.md](CONTRIBUTING.md)（英語）にあります。

### ソースからビルド

ソースのチェックアウトから、依存関係をインストールし、ワークスペースとプラグインのフォルダーをビルドします。

```bash
npm ci
npm run build
node scripts/build-plugins.mjs
```

ローカルでプラグインを開発するときは、インストールガイドで展開したフォルダーを使う箇所で `dist/plugins/` を使ってください。

最新のローカルソースから Desktop をホットアップデート付きで動かすには、リポジトリーのルートで `npm run desktop` を実行します。
足りない依存関係をインストールし、ランタイムとアプリをビルドして、変更を監視します。React/CSS はその場で更新され、ランタイムの
変更は再ビルドしてデーモンだけを再起動します（開いているタブは再読み込みされます）。メインプロセスと preload の変更は、
ターミナルで `r` を入力するまで再起動しないので、アプリが勝手に前面に出ることはありません。開発用のプロファイルは `.desktop-dev/`、デーモンのポートは 4890 で、
`npm run desktop -- --home /tmp/oa-desktop --port 4891` で変更できます。エージェントは別のデーモンを使うため、Desktop から
エージェントと一緒に Artifact を作るには `npm run desktop -- --shared-home` を実行します。[Desktop 開発ガイド](apps/desktop/DEVELOPMENT.md)を参照してください。

```bash
npm run typecheck
npm test             # unit tests (node --test)
npm run e2e          # end-to-end: drives the built types with the CLI and Chrome, see e2e/README.md
```

`crates/` の Rust クレートは WebAssembly にコンパイルされます。その出力は `packages/wasm-*/generated/` にコミットされているため、
Rust が必要になるのはクレートを変更するときだけです。

```bash
node scripts/build-wasm.mjs   # needs cargo + wasm32-unknown-unknown, wasm-bindgen, wasm-opt
```

### リリース

`node scripts/build-npm.mjs` は、npm パッケージを `dist/npm/` に用意します。`@openhandoff/*` のライブラリ（型宣言付きで
JavaScript にコンパイル）、`@openhandoff/cli`（デーモンを同梱した `open-handoff` コマンド）、
`dsh-open-handoff`、`pi-open-handoff`、`omp-open-handoff`、そして `opencode-open-handoff` です。リリースの手順は次のとおりです。

1. バージョンを上げます（すべてのパッケージとプラグインのマニフェストで同じバージョンを共有します）。
2. `node scripts/changelog.mjs` を実行して前回のタグ以降のコミットを確認し、[CHANGELOG.md](CHANGELOG.md) の先頭に
   使う人にとって何が変わったか（Added / Changed / Fixed）を書いた `## [x.y.z] - date` のエントリーと、
   末尾にその比較リンクを追加します。
3. コミットしてから、タグ（`v0.9.0`）をプッシュします。[Publish to npm](.github/workflows/publish-npm.yml) ワークフローは、
   そのタグの変更履歴のエントリーを必須とします。npm の trusted publishing で新しいバージョンのパッケージを公開し、
   タグの GitHub リリースに 各プラグインの `open-handoff-<app>.zip` を添付して、変更履歴のエントリーをリリースノートとして使います。
   続いて、各プラグインのビルドを、アプリがインストール元にするリポジトリー（`open-handoff-claude-code`、`-codex`、`-copilot`、
   `-cursor`、`-devin`、`-zcode`、`-hermes`、`-agy`、`-grok`、`-workbuddy`、`-orca`）に、skill を `open-handoff-skills` にコミットし、
   バージョンのタグを付けます。インストール済みのプラグインは、各アプリの更新コマンドで更新できます。
   ウェブサイトはこのリポジトリの外で管理され、リリースの後に別途デプロイされます。

npm にまだ存在しないパッケージは、最初のリリースの前に一度だけコンピューターから名前を確保します。
`node scripts/publish-npm.mjs --claim` は、用意したバージョンを公開し、ワークフローを trusted publisher として設定します。
`node scripts/publish-npm.mjs` でもコンピューターから公開できます（`--dry-run` で事前に確認できます）。

Open Handoff として最初のリリースである 0.23.0 は、古い名前でインストールされたものがそこへ更新できるよう、古い名前でも一度だけ
コンピューターから公開します。`node scripts/build-npm.mjs --legacy` が `@open-handoff/cli`、`dsh-open-handoff`、`pi-open-handoff`、
`omp-open-handoff` を用意し、`node scripts/publish-npm.mjs --legacy` が公開し、そのあと `node scripts/publish-npm.mjs --deprecate-legacy`
が古い名前を deprecated にします（[Build, test and release](docs/references/build-test-release.md#releasing) を参照）。

Open Handoff Desktop も同じバージョンを使い、タグは別の `desktop-v<version>` です。[Desktop release ワークフロー](.github/workflows/desktop-release.yml)が
macOS 版を Developer ID で署名、公証し、ZIP / DMG のアセットと更新用のメタデータを GitHub に公開します。同じリリースに
Windows x64 のインストーラーとポータブル ZIP（まだコード署名なし）も入ります。署名済みの macOS Apple Silicon 版アプリは、
既定で GitHub にデスクトップの更新を確認しに行きます。サイドバーの設定の横のボタンから、進捗付きでダウンロードし、再起動してインストールできます。
自動ダウンロードは任意です。Open Handoff Desktop 0.19.x はその場でこれに更新され、設定、サインイン、インストール済みの Artifact アプリ、
`open-handoff://` のリンクはそのまま残ります。[デスクトップのリリース設定](apps/desktop/RELEASING.md)を参照してください。

## リポジトリの構成

| パス | 内容 |
|---|---|
| `artifact-types/` | skill としての 9 つのタイプ: `SKILL.md`、`reference/`、`artifact-type.json`（`page` には専用のエディターと CLI がありません）。 |
| `skills/open-handoff/` | 1 つの `/open-handoff <type or template>` skill。`vendor/`（ビルド後）にはデーモンが入っています。 |
| `plugins/` | エージェントアプリごとにパッケージした skill。フックと MCP の設定付き（[README](plugins/README.md)）。 |
| **プラットフォーム** | |
| `packages/daemon` | `open-handoff` デーモン: タイプのレジストリ、Artifact のライブラリ、エージェントのツール、MCP、wake のルーティング、Harness API。 |
| `packages/shell` | デーモンのページ: すべての Artifact を囲む Shell フレーム、`/` のライブラリページ（`packages/library-page`、設定ビュー付き）、サイトのホームページ。 |
| `packages/protocol` | デーモン、ハーネスのアダプター、タイプサーバー、Shell、ページが共有する型付きの契約。 |
| `packages/harness-kit` | エージェントアプリがデーモンに接続し、ページを表示し、wake を受け取るための SDK（[README](packages/harness-kit/README.md)）。 |
| `packages/runtime` | `window.openhandoff`。ページが使う機能の API（ファイル、アップロード、ユーザー、エージェント、プレゼンス、ダウンロード）。 |
| `packages/type-server`, `packages/server-sdk` | タイプごとのローカルサーバーと `cli.mjs`。共有のサーバーコード。 |
| **タイプ** | |
| `packages/slides-core`, `slides-editor` | Slides のモデル（HTML のサブセット、`deck.json`）とエディター。 |
| `packages/design-core`, `design-editor`, `dc` | Design のモデル（`canvas.json`）、エディター、`.dc.html` のアートボード形式。 |
| `packages/design-system-core`, `design-system-editor` | Design System のモデル（トークンの文法、CSS コンパイラー）とエディター。 |
| `packages/whiteboard-core`, `whiteboard-editor` | Whiteboard のモデル（スキーマ、ライブ同期、ジオメトリ）とエディター。 |
| `packages/sheets-core`, `sheets-editor` | Sheets のモデル（ワークブック、セル、スタイル、テーブル、グラフ）とエディター。 |
| `packages/data-core`, `data-editor` | Data のモデル（データセット、クエリ、ルール、ダッシュボードのページ）とエディター。 |
| `packages/docs-core`, `docs-editor` | Docs のモデル（ID 付きのブロックと文字、操作、提案、Markdown）とエディター。 |
| `packages/motion-core`, `motion-stage`, `motion-audio`, `motion-export`, `motion-editor` | Motion のモデル（映像のストア、シーン、手作業の記録）、サンドボックス化されたステージとその `kit`、音楽の合成、MP4/GIF/HTML/ZIP のエクスポート、プレーヤー。 |
| **共有** | |
| `packages/live-store` | Whiteboard、Data、Motion が共有するライブなドキュメント同期。 |
| `packages/ui`, `editor-kit`, `export-kit` | UI キット（Base UI + Tailwind）、エディター間で共有するもの（コメント、履歴、プレゼンスなど）、ブラウザ側のエクスポート。 |
| `packages/canvas-engine`, `wasm-*`, `crates/` | WebGL2 のキャンバスエンジンと、その背後にある Rust/WebAssembly のクレート。エクスポート、ホワイトボードのジオメトリ、データのルール、シートの数式エンジン、モーション（GIF/MOV のエンコード、フラッシュの解析）。 |
| `examples/` | エージェントアプリの実行できる統合例（[README](examples/README.md)）。 |
| `e2e/` | エンドツーエンドテスト。 |
| `scripts/` | `build.mjs`、`build-plugins.mjs`、`build-skill.mjs`、`build-wasm.mjs`。 |

## ライセンス

[Apache License 2.0](LICENSE)。[NOTICE](NOTICE) を参照してください。
