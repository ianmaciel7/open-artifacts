# CI/CD of this fork

Only this fork has this folder and the `fork-*.yml` workflows. No upstream file is changed, so syncing with upstream
never conflicts.

## How it works

| Workflow | File | What it does |
| --- | --- | --- |
| Check, Check (Windows) | `ci.yml`, `ci-windows.yml` (upstream's) | Test every pull request and every commit on `main`. |
| Deploy (fork) | `fork-deploy.yml` | Publishes the site to Cloudflare after **Check** passed for the SAME `main` commit. Off by default. |
| Audit (fork) | `fork-audit.yml` | Daily `npm audit` of what ships. Not required on any pull request. |
| Linked issue (fork) | `fork-linked-issue.yml` | Fails a pull request with no open issue (`Closes #N`), or a second one for the same issue. Dependabot and the `no-issue` label pass. |
| CodeQL (fork) | `fork-codeql.yml` | Code scanning on pull requests, `main` and weekly. Not required; the deploy does not wait. |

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

1. On Cloudflare, create the database: `wrangler d1 create open-artifacts` (keep the id). See
   `deploy/cloudflare/README.md`, steps 1 to 4, for the two origins and the DNS record.
2. On Cloudflare, create an API token from the "Edit Cloudflare Workers" template, limited to this one account and
   zone ([Cloudflare: GitHub Actions](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions)).
   On GitHub, Settings > Environments > create `production` with it as the secret `CLOUDFLARE_API_TOKEN`. To approve
   each deploy by hand, tick "Required reviewers" there.
3. Settings > Variables > `OA_WRANGLER_OVERRIDES`, a JSON laid over `deploy/cloudflare/wrangler.jsonc`:

   ```json
   {
     "account_id": "<account id>",
     "d1_databases": [{ "binding": "DB", "database_name": "open-artifacts", "database_id": "<database id>" }],
     "workers_dev": true,
     "routes": [{ "pattern": "*.example.com/*", "zone_name": "example.com" }],
     "vars": { "OA_APP_ORIGIN": "https://open-artifacts.<account>.workers.dev", "OA_CONTENT_ORIGIN": "https://{id}.example.com" }
   }
   ```

4. Settings > Variables > `DEPLOY_ENABLED` = `true`.
5. After the first deploy, put the Worker's secrets (`OA_SIGNING_KEYS`, `OA_OWNER_KEY`) with `wrangler secret put`,
   as in step 3 of `deploy/cloudflare/README.md`.

To try it without publishing: Actions > Deploy (fork) > Run workflow, with "dry_run" ticked. It builds everything and
uploads nothing.

## Requiring the linked issue (the owner, once)

Add the `Linked issue` check to the rule for `main`, after the pull requests that were already open are merged.
Until then it only warns.

## Security settings (the owner, once)

The policy is in [`../SECURITY.md`](../SECURITY.md). In [Settings > Advanced Security](https://github.com/ianmaciel7/open-artifacts/settings/security_analysis),
turn on **Private vulnerability reporting**, **Dependabot alerts** and **Dependabot security updates**. Keep **Secret
scanning** and **Push protection** on. Leave **CodeQL default setup** off: `fork-codeql.yml` does that job. All of
these are free for a public repository.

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
