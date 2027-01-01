# CI/CD of this fork

Only this fork has this folder and the `fork-*.yml` workflows. No upstream file is changed, so syncing with upstream
never conflicts.

## How it works

| Workflow | File | What it does |
| --- | --- | --- |
| Check, Check (Windows) | `ci.yml`, `ci-windows.yml` (upstream's) | Test pull requests and every commit on `main`; Check (Windows) skips drafts. On `main`, both skip the tests when Linux and Windows already passed on that very tree (`tested-tree.mjs`). |
| Deploy (fork) | `fork-deploy.yml` | Publishes the site to Cloudflare after **Check** passed for the SAME `main` commit. It uploads the bundle Check built beside its tests, then checks that the site serves it. Off by default. |
| Audit (fork) | `fork-audit.yml` | Daily `npm audit` of what ships. Not required on any pull request. |
| Linked issue (fork) | `fork-linked-issue.yml` | Fails a pull request with no open issue (`Closes #N`), or a second one for the same issue. Dependabot and the `no-issue` label pass. |
| CodeQL (fork) | `fork-codeql.yml` | Code scanning on pull requests ready for review, `main` and weekly. Not required; the deploy does not wait. |

## What went wrong before, and what changes

| Old problem | Here |
| --- | --- |
| Cloudflare started building on push and waited for GitHub with a 17.5 minute limit. A busy queue meant no deploy. | The deploy starts when Check ends (`workflow_run`). No time limit, no two systems. |
| Every merge spent 9 to 18 build minutes on Cloudflare and ran the tests again. | Cloudflare builds nothing. Do not connect the Worker to the repository (Workers Builds). |
| Merges in a burst: one deploy knocked out another. | The `deploy-production` group: one at a time, and only the tip of `main` is published. |
| `npm audit` inside the required test turned everything red with no code change. | Upstream's Check has no audit. The audit runs apart and blocks nothing. |
| Our own script read the version right after the upload and got a 404. | `wrangler deploy` uploads and activates in one call. |
| The deploy waited for Linux and Windows. | It waits for Check (Linux) only. Windows still runs on pull requests but does not hold a deploy. |

## Turning the deploy on (the owner, once)

Nothing is published while the `DEPLOY_ENABLED` variable does not exist.

1. On Cloudflare, create the database: `wrangler d1 create <name>` (keep the id).
2. On Cloudflare, create an API token with only: Account > Workers Scripts > Edit, Account > D1 > Edit, and Zone >
   Workers Routes > Edit on the one zone used for content
   ([Cloudflare: GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions)).
3. On GitHub, Settings > Environments > `production`, add the secrets `CLOUDFLARE_API_TOKEN`, `OA_OWNER_KEY` (you
   sign in with it: keep a copy) and `OA_SIGNING_KEYS`. Each of the last two is a long random value, for example
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"`. The deploy uploads them with the
   Worker.
4. Settings > Variables > `OA_WRANGLER_OVERRIDES`, a JSON laid over `deploy/cloudflare/wrangler.jsonc`. This one lets
   only the owner key in: no sign-up, no public artifacts, no guests.

   ```json
   {
     "name": "open-handoff",
     "account_id": "<account id>",
     "d1_databases": [{ "binding": "DB", "database_name": "open-handoff", "database_id": "<database id>" }],
     "workers_dev": true,
     "routes": [{ "pattern": "*-oh.example.com/*", "zone_name": "example.com" }],
     "vars": {
       "OA_APP_ORIGIN": "https://open-handoff.<your-subdomain>.workers.dev",
       "OA_CONTENT_ORIGIN": "https://{id}-oh.example.com",
       "OA_SIGNUP": "owners-only",
       "OA_PUBLIC_ACCESS": "false",
       "OA_GUESTS": "false"
     }
   }
   ```

5. On the content zone, a proxied DNS record `AAAA *  100::`, if it has no wildcard record yet. Records that already
   name a host (the root, `www`, mail) keep working.
6. Last, Settings > Variables > `DEPLOY_ENABLED` = `true`, then run the workflow or merge to `main`.

To try it without publishing: Actions > Deploy (fork) > Run workflow, with "dry_run" ticked. It builds everything and
uploads nothing.

## Turning Google sign-in on (the owner, once)

With Google on, the sign-in screen no longer offers the owner key, and `OA_SIGNUP=owners-only` still lets no one else
in. If Google fails and you have no password, turn the key back on: add `"OA_OWNER_KEY_SIGNIN": "true"` to `vars` in
`OA_WRANGLER_OVERRIDES` and run Deploy (fork) again.

1. In [Google Cloud Console > Clients](https://console.cloud.google.com/auth/clients), create a client of type
   **Web application** with the redirect URI `<OA_APP_ORIGIN>/auth/google/callback`.
2. On GitHub, Settings > Environments > `production`, add the secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and
   `OWNER_EMAIL` (your Google address).
3. Run Deploy (fork) with "dry_run" unticked, or merge to `main`.

The same three secrets turn e-mail and password on: sign in with Google, then choose one at `/auth/password/set`.

The first Google sign-in with `OWNER_EMAIL` joins the account the owner key already signs in as. To turn it off,
delete the `OA_AUTH` and `OA_OWNERS` secrets of the Worker on Cloudflare, and these three on GitHub.

## Requiring the linked issue (the owner, once)

Add the `Linked issue` check to the rule for `main`, after the pull requests that were already open are merged.
Until then it only warns.

## Security settings (the owner, once)

The policy is in [`../SECURITY.md`](../SECURITY.md). In [Settings > Advanced Security](https://github.com/ianmaciel7/open-handoff/settings/security_analysis),
turn on **Private vulnerability reporting**, **Dependabot alerts** and **Dependabot security updates**. Keep **Secret
scanning** and **Push protection** on. Leave **CodeQL default setup** off: `fork-codeql.yml` does that job. All of
these are free for a public repository.

## Scanning before a push

The CodeQL CLI runs the same queries as `fork-codeql.yml`. It is about 650 MB to download, so install it only when
you need it:

```bash
mkdir -p /tmp/codeql && curl -fsSL https://github.com/github/codeql-action/releases/latest/download/codeql-bundle-linux64.tar.gz | tar -xz -C /tmp/codeql
Q=/tmp/codeql/codeql/codeql
$Q database create /tmp/db --language=actions --source-root=.   # or rust, python, javascript-typescript
$Q database analyze /tmp/db codeql/actions-queries:codeql-suites/actions-code-scanning.qls --format=csv --output=/tmp/codeql.csv
```

Actions takes under a minute and Rust about three; JavaScript takes more than eight.

## Changes to upstream workflows

`desktop-release.yml` has no manual `workflow_dispatch` trigger here: it ran release code chosen by hand in the
default branch's cache scope, and this fork publishes no Desktop release. Keep it removed when syncing.

## Going back

`wrangler rollback -c wrangler.local.jsonc` in `deploy/cloudflare` makes the previous version active again, with no
build. It is refused across a Durable Object class change, and it does not undo a catalog (D1) schema change: the
Worker migrates the catalog forward when it starts
([Cloudflare: Rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks)). For those
cases, revert the commit on `main` and let the deploy run.

## Why not Workers Builds

Checked against Cloudflare's and GitHub's documentation on 2026-12-31. Workers Builds starts on push and knows
nothing of GitHub's checks, so it either publishes untested commits or needs a wait script like the old one. It
allows 20 minutes a build, and 3,000 build minutes a month with one build at a time on the free plan (6,000 and six
on a paid plan) ([limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/)). This
repository already builds in GitHub's Check, where minutes are free for a public repository. A GitHub concurrency
group keeps one deploy running and one waiting, the newest
([GitHub: concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)).

## Rules

- Nobody merges in a burst. Recommended rule for `main`: require the `Node 24` check and an up-to-date branch.
- A test that fails sometimes is a bug: fix it at once.
- "Published" only after Deploy (fork) is green for that commit.
- `v*` and `desktop-v*` tags start upstream's release workflows, which fail here for lack of secrets. When syncing
  with upstream, do not push tags to the fork.
