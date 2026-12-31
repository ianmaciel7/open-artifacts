// node --test .github/fork/preview.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { commentBody, MARKER } from './preview-comment.mjs';
import { previewConfig, previewSecrets, stale, workerGone } from './preview.mjs';
import { configFor } from './wrangler-config.mjs';
import { parseJsonc } from './wrangler-config.mjs';

const template = parseJsonc(readFileSync(new URL('../../deploy/cloudflare/wrangler.jsonc', import.meta.url), 'utf8'));
const production = {
  name: 'site',
  account_id: 'acc',
  d1_databases: [{ binding: 'DB', database_name: 'site', database_id: 'PRODUCTION-DB' }],
  routes: [{ pattern: '*-oh.example.com/*', zone_name: 'example.com' }],
  vars: { OA_APP_ORIGIN: 'https://site.someone.workers.dev', OA_PUBLIC_ACCESS: 'true', OA_PLUGINS: 'secret-ish' },
};

test('a preview shares nothing with production but the account and the zone', () => {
  const config = previewConfig(template, production, 12, 'PREVIEW-DB');
  assert.equal(config.name, 'oh-preview-12');
  assert.deepEqual(config.d1_databases, [{ binding: 'DB', database_name: 'oh-preview-12', database_id: 'PREVIEW-DB' }]);
  assert.deepEqual(config.routes, [{ pattern: '*-pr12.example.com/*', zone_name: 'example.com' }]);
  assert.equal(config.vars.OA_APP_ORIGIN, 'https://oh-preview-12.someone.workers.dev');
  assert.equal(config.vars.OA_CONTENT_ORIGIN, 'https://{id}-pr12.example.com');
  assert.deepEqual([config.vars.OA_SIGNUP, config.vars.OA_PUBLIC_ACCESS, config.vars.OA_GUESTS], ['owners-only', 'false', 'false']);
  assert.deepEqual(config.triggers, { crons: [] });
  assert.doesNotMatch(JSON.stringify(config), /PRODUCTION-DB|secret-ish|-oh\./);
});

test('bad input is refused', () => {
  assert.throws(() => previewConfig(template, production, '1; rm -rf /', 'x'), /pull request number/);
  assert.throws(() => previewConfig(template, {}, 1, 'x'), /OA_WRANGLER_OVERRIDES/);
});

test('only previews of closed pull requests are removed', () => {
  const state = { 1: 'open', 2: 'closed' };
  assert.deepEqual(stale(['oh-preview-1', 'oh-preview-2', 'oh-preview-x', 'open-handoff'], (pr) => state[pr]), ['oh-preview-2']);
});

test('a preview needs only the owner key: the signing key is made when none is set', () => {
  const made = previewSecrets({ OA_OWNER_KEY: 'owner', OA_SIGNING_KEYS: '' });
  assert.ok(made.OA_SIGNING_KEYS.length >= 32);
  assert.notEqual(made.OA_SIGNING_KEYS, previewSecrets({ OA_OWNER_KEY: 'owner' }).OA_SIGNING_KEYS);
  assert.equal(previewSecrets({ OA_OWNER_KEY: 'owner', OA_SIGNING_KEYS: 'mine' }).OA_SIGNING_KEYS, 'mine');
  assert.throws(() => previewSecrets({}), /PREVIEW_OWNER_KEY/);
});

test('a Worker is gone when there was none, or only the KV lookup after deleting it failed', () => {
  assert.ok(workerGone('This Worker does not exist on your account. [code: 10007]'));
  assert.ok(workerGone('A request to the Cloudflare API (/accounts/a/storage/kv/namespaces) failed. Authentication error [code: 10000]'));
  assert.ok(!workerGone('A request to the Cloudflare API (/accounts/a/workers/services/oh-preview-1) failed. Authentication error [code: 10000]'));
});

test('the sign-in screen, with placeholders only, goes to a build that knows them', () => {
  assert.equal(previewConfig(template, production, 1, 'DB').vars.OA_AUTH, undefined);
  const { vars } = previewConfig(template, production, 1, 'DB', { signInScreen: true });
  assert.deepEqual(JSON.parse(vars.OA_AUTH).map((auth) => auth.kind), ['owner-key', 'password', 'better-auth']);
  assert.match(vars.OA_AUTH, /"clientSecret":"preview-placeholder"/);
  assert.equal(vars.OA_OWNERS, 'preview@example.com');
});

test('a preview with the sign-in screen signs in through the main site', () => {
  const config = previewConfig(template, production, 1, 'DB', { signInScreen: true });
  assert.equal(config.vars.OA_RELAY_FROM, production.vars.OA_APP_ORIGIN);
  assert.ok(config.compatibility_flags.includes('global_fetch_strictly_public'));
  const main = configFor({ vars: {} }, { account_id: 'a', d1_databases: [{ database_id: 'abc' }], vars: { ...production.vars, OA_CONTENT_ORIGIN: 'https://{id}.example.com' } });
  assert.equal(main.vars.OA_RELAY_TO, 'https://oh-preview-{n}.someone.workers.dev');
});

test('the pull request comment says the state and, when there is one, the address', () => {
  assert.ok(commentBody('ready', 'https://x.workers.dev').startsWith(MARKER));
  assert.match(commentBody('building', 'https://x.workers.dev'), /building.*https:\/\/x\.workers\.dev/);
  assert.doesNotMatch(commentBody('removed', 'https://x.workers.dev'), /x\.workers\.dev/);
  assert.throws(() => commentBody('other', ''), /Unknown state/);
});
