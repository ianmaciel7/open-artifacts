// Deploys a pull request's preview site, or removes those of closed pull requests (.github/fork/PREVIEW.md). Runs from the checkout of `main`,
// never from the pull request: the pull request only supplies the built files in deploy/cloudflare/dist.
//   node preview.mjs deploy <pr>
//   node preview.mjs sweep
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseJsonc } from './wrangler-config.mjs';

export const PREFIX = 'oh-preview-';

/**
 * Whether a failed `wrangler delete` still left no Worker: there was none (10007), or wrangler deleted it and then could not
 * list the KV namespaces of Workers Sites, which the API token may not read and a preview never has.
 */
export function workerGone(output) {
  return /10007|does not exist|\/storage\/kv\/namespaces\)/.test(output);
}

/** The preview Worker's secrets. Without a signing key each deploy makes its own, which only signs people out. */
export function previewSecrets({ OA_SIGNING_KEYS, OA_OWNER_KEY }) {
  if (!OA_OWNER_KEY) throw new Error('Set the PREVIEW_OWNER_KEY secret.');
  return { OA_SIGNING_KEYS: OA_SIGNING_KEYS || randomBytes(48).toString('base64'), OA_OWNER_KEY };
}

/**
 * The sign-in screen as production shows it: e-mail and password, and a Google button with placeholder values, so no
 * production credential reaches a preview: its Google button signs in through the main site. Only for a build that
 * knows the placeholder; another keeps the owner key alone.
 */
const SIGN_IN_SCREEN = {
  OA_AUTH: JSON.stringify([
    { kind: 'owner-key' },
    { kind: 'password' },
    { kind: 'better-auth', clientId: 'preview-placeholder', clientSecret: 'preview-placeholder' },
  ]),
  OA_OWNERS: 'preview@example.com',
  // The key is the only way in here: the Google button is a placeholder and no password exists yet.
  OA_OWNER_KEY_SIGNIN: 'true',
};

/** The preview's config: the template, with only the account, zone and subdomain taken from production's overrides. */
export function previewConfig(template, production, pr, databaseId, { signInScreen = false } = {}) {
  if (!/^[1-9]\d*$/.test(String(pr))) throw new Error(`Not a pull request number: ${pr}`);
  const account = production.account_id;
  const zone = production.routes?.[0]?.zone_name;
  const subdomain = /^https:\/\/[^.]+\.([a-z0-9-]+)\.workers\.dev$/.exec(production.vars?.OA_APP_ORIGIN ?? '')?.[1];
  if (!account || !zone || !subdomain) {
    throw new Error('OA_WRANGLER_OVERRIDES needs "account_id", "routes[0].zone_name" and a workers.dev "vars.OA_APP_ORIGIN".');
  }
  const name = `${PREFIX}${pr}`;
  return {
    ...template,
    name,
    account_id: account,
    workers_dev: true,
    preview_urls: false,
    // To redeem a sign-in at the main site: a Worker of the same account (Cloudflare error 1042 without it).
    ...(signInScreen ? { compatibility_flags: [...(template.compatibility_flags ?? []), 'global_fetch_strictly_public'] } : {}),
    triggers: { crons: [] },
    routes: [{ pattern: `*-pr${pr}.${zone}/*`, zone_name: zone }],
    d1_databases: [{ binding: 'DB', database_name: name, database_id: databaseId }],
    vars: {
      OA_APP_ORIGIN: `https://${name}.${subdomain}.workers.dev`,
      OA_CONTENT_ORIGIN: `https://{id}-pr${pr}.${zone}`,
      OA_SIGNUP: 'owners-only',
      OA_PUBLIC_ACCESS: 'false',
      OA_GUESTS: 'false',
      ...(signInScreen ? { ...SIGN_IN_SCREEN, OA_RELAY_FROM: production.vars.OA_APP_ORIGIN } : {}),
    },
  };
}

/** The open previews whose pull request is closed. `stateOf(number)` answers 'open' or 'closed'. */
export function stale(databaseNames, stateOf) {
  return databaseNames.filter((name) => {
    const pr = new RegExp(`^${PREFIX}([1-9]\\d*)$`).exec(name)?.[1];
    return pr !== undefined && stateOf(pr) === 'closed';
  });
}

/** For the job of the workflow that writes the pull request's comment: this one has no right to. */
function output(name, value) {
  if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`, { flag: 'a' });
}

function main(action, pr) {
  const dir = new URL('../../deploy/cloudflare/', import.meta.url);
  const cwd = fileURLToPath(dir);
  const production = JSON.parse(process.env.OA_WRANGLER_OVERRIDES || '{}');
  const template = parseJsonc(readFileSync(new URL('wrangler.jsonc', dir), 'utf8'));
  const env = { ...process.env, CLOUDFLARE_ACCOUNT_ID: production.account_id };
  const wrangler = (args, options = {}) =>
    execFileSync('./node_modules/.bin/wrangler', args, { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...options });
  const databases = () => JSON.parse(wrangler(['d1', 'list', '--json'])).filter((db) => db.name.startsWith(PREFIX));

  // The database is what is counted, so it goes last: a failed removal is tried again by the next sweep.
  if (action === 'sweep') {
    const stateOf = (number) =>
      execFileSync('gh', ['api', `repos/${process.env.GITHUB_REPOSITORY}/pulls/${number}`, '--jq', '.state'], { encoding: 'utf8' }).trim();
    const removed = [];
    for (const name of stale(databases().map((db) => db.name), stateOf)) {
      try {
        wrangler(['delete', name, '--force'], { stdio: ['ignore', 'pipe', 'pipe'] });
      } catch (error) {
        if (!workerGone(`${error.stdout}${error.stderr}`)) throw new Error(`${error.stdout}${error.stderr}`);
      }
      wrangler(['d1', 'delete', name, '--skip-confirmation']);
      console.log(`Preview ${name} removed.`);
      removed.push(`${name.slice(PREFIX.length)}:removed`);
      // Written each time, so a later removal that fails does not lose the ones done.
      output('comments', removed.join(' '));
    }
    return;
  }
  const name = `${PREFIX}${pr}`;
  previewConfig(template, production, pr, 'check'); // Fails on bad input before anything is touched.

  if (action !== 'deploy') throw new Error(`Unknown action: ${action}`);

  let all = databases();
  if (!all.some((db) => db.name === name)) {
    // Publishing again after a change of the setup takes no new slot.
    if (process.env.PREVIEW_ONLY_OPEN) return;
    const max = Number(process.env.PREVIEW_MAX || 3);
    if (all.length >= max) {
      console.log(`::warning::No preview: ${all.length} are open and the limit is ${max} (variable PREVIEW_MAX).`);
      output('state', 'full');
      return;
    }
    wrangler(['d1', 'create', name]);
    all = databases();
  }
  const signInScreen = readFileSync(new URL('dist/site/worker.js', dir), 'utf8').includes('preview-placeholder');
  const config = previewConfig(template, production, pr, all.find((db) => db.name === name).uuid, { signInScreen });
  writeFileSync(new URL('wrangler.preview.jsonc', dir), JSON.stringify(config, null, 2));

  const values = previewSecrets(process.env);
  const secrets = new URL('preview-secrets.json', dir);
  writeFileSync(secrets, JSON.stringify(values), { mode: 0o600 });
  try {
    wrangler(['deploy', '-c', 'wrangler.preview.jsonc', '--secrets-file', 'preview-secrets.json'], { stdio: 'inherit' });
  } finally {
    rmSync(secrets, { force: true });
  }
  output('state', 'ready');
  console.log(`::notice::Preview: ${config.vars.OA_APP_ORIGIN}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    writeFileSync(process.env.GITHUB_STEP_SUMMARY, `Preview: ${config.vars.OA_APP_ORIGIN}\n`, { flag: 'a' });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(...process.argv.slice(2));
