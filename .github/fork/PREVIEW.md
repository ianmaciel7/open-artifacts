# A preview site per pull request

Off until the repository variable `PREVIEW_ENABLED` is `true`. Only this fork has these files.

## What a pull request gets

| Piece | Name | Shared with production |
| --- | --- | --- |
| Worker | `oh-preview-<pr>` | No |
| D1 database | `oh-preview-<pr>`, empty at first | No |
| Durable Objects | Its own, as the Worker is its own | No |
| App | `https://oh-preview-<pr>.<subdomain>.workers.dev` | No |
| Artifacts | `https://<id>-pr<pr>.<zone>` | The zone and its wildcard DNS record |
| Owner key and signing keys | `PREVIEW_OWNER_KEY`, `PREVIEW_SIGNING_KEYS` | No |

Account, zone and subdomain are read from `OA_WRANGLER_OVERRIDES`; nothing else of it is used. Closing or merging the
pull request deletes the Worker, its Durable Object data and the database (a daily run retries what failed). The preview
Worker has no cron triggers.

**Where it is.** One comment on the pull request, edited in place: building, ready (with the address), failed, no room
or removed.
Only the two jobs that comment have `pull-requests: write` (the permission of
[Cloudflare's example](https://developers.cloudflare.com/workers/previews/examples/)); they install nothing and hold
no secret.

**When it is published.** On each push to the pull request, and again for every open preview when the preview setup
changes on `main`.

**Who can open it.** The address is public on the internet, but signing in needs `PREVIEW_OWNER_KEY`: sign-up is
`owners-only`, public artifacts and guests are off.

**Sign-in screen.** A build that knows the placeholder `preview-placeholder` shows e-mail and password and the Google
button, as production does. The Google values are placeholders: the preview holds no Google credential.

**Google sign-in.** The button sends you to the main site, which signs you in as usual and hands the preview your
verified address with a one-time code (`packages/host/src/core/auth/relay.ts`). Only addresses of the main site's
`OA_OWNERS` get one, and only previews of this repository can ask. Nothing to set up: the deploy sets `OA_RELAY_TO` on
the main site and `OA_RELAY_FROM` on each preview. The preview runs the pull request's code, so it learns your name and
address, and nothing that works on the main site.

**Who gets no preview.** Pull requests from other forks and from Dependabot: their build is never published.

A full Worker per pull request is used instead of Cloudflare's Worker Previews because each artifact needs its own
host name, and [Previews do not receive routes](https://developers.cloudflare.com/workers/previews/).

## Trust

The build job runs the pull request's code and has no secret. The publishing job runs `main`'s script and config and
takes only the built files. Those files do run in the preview Worker, so whoever can push a branch here can read the
preview's own secrets and serve pages on `*-pr<pr>.<zone>`, a subdomain of the zone.

A change to `deploy/cloudflare/wrangler.jsonc` (a new binding, for example) reaches previews only once it is on `main`.

## Turning it on (the owner, once)

1. GitHub, Settings > Environments > New environment `preview`. Deployment branches: `main` only (do the same for
   `production`, so that no branch can ask for its secrets).
2. In `preview`, add the secrets `CLOUDFLARE_API_TOKEN` (same permissions as production's) and `PREVIEW_OWNER_KEY`
   (a new password of at least 24 characters, not production's; you sign in to a preview with it).
   `PREVIEW_SIGNING_KEYS` is optional: without it each deploy makes its own, so a new push signs you out.
   With the GitHub CLI, `gh secret set <NAME> --env preview` asks for the value, so it stays out of the shell history.
3. Settings > Variables: `PREVIEW_ENABLED` = `true`. Optional `PREVIEW_MAX`, how many previews may be open (3).

The API token permission "D1 Edit" covers the whole account: Cloudflare does not limit it to the preview databases.

## Cost and alerts

On Workers Paid a preview that is only looked at stays inside the included usage
([pricing](https://developers.cloudflare.com/workers/platform/pricing/)). What could cost money is code that loops,
mostly Durable Object requests. Set a [budget alert](https://developers.cloudflare.com/billing/understand/usage-based-billing/)
(Billing > Billable Usage) at a small amount, such as US$ 1: Cloudflare mails you once a cycle. It does not stop
anything.

## Removing one by hand

Cloudflare dashboard: delete the Worker `oh-preview-<pr>` and the D1 database of the same name.
