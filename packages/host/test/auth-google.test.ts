import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { base64urlEncode } from '../src/core/crypto.ts';
import { form, makeHost, setCookies, type TestHost } from './auth-fixture.ts';

const OWNER = 'owner@example.com';
const KEY = 'k'.repeat(32);
const enc = (value: unknown): string => base64urlEncode(new TextEncoder().encode(JSON.stringify(value)));

/** What the fake Google answers the code with; Better Auth calls the global `fetch`. */
let claims: Record<string, unknown> = {};
const realFetch = globalThis.fetch;
before(() => {
  globalThis.fetch = async (input) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url !== 'https://oauth2.googleapis.com/token') return new Response('not found', { status: 404 });
    const idToken = `${enc({ alg: 'RS256' })}.${enc({ iss: 'https://accounts.google.com', aud: 'client', ...claims })}.sig`;
    return Response.json({ access_token: 'at', token_type: 'Bearer', id_token: idToken });
  };
});
after(() => {
  globalThis.fetch = realFetch;
});

const env = {
  OA_AUTH: JSON.stringify([{ kind: 'owner-key' }, { kind: 'better-auth', clientId: 'client', clientSecret: 'secret' }]),
  OA_OWNER_KEY: KEY,
  OA_SIGNUP: 'owners-only',
};

const navigation = { 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' };

async function google(host: TestHost, query = 'code=abc', returnTo = '/a/x') {
  const start = await host.fetch(`/auth/google/start?return_to=${encodeURIComponent(returnTo)}`, { headers: navigation });
  assert.equal(start.status, 303, await start.clone().text());
  const location = new URL(start.headers.get('location')!);
  const cookies = setCookies(start);
  const state = location.searchParams.get('state')!;
  const callback = await host.fetch(`/auth/google/callback?${query}&state=${encodeURIComponent(state)}`, {
    cookies: Object.fromEntries(Object.entries(cookies).map(([k, v]) => [k, encodeURIComponent(v)])),
    headers: navigation,
  });
  return { location, callback, cookies };
}

test('the owner who signed in by key without an address keeps one account with Google', async () => {
  const bare = await makeHost(env);
  const signIn = await bare.fetch('/auth/owner-key', form({ key: KEY }, bare.config.appOrigin));
  assert.equal(signIn.status, 303);
  const owners = await makeHost({ ...env, OA_OWNERS: OWNER });
  // The same catalog, now with the owner's address configured.
  owners.ctx.catalog = bare.catalog;
  claims = { sub: 'g-1', email: OWNER, email_verified: true, name: 'Owner' };
  const { location, callback } = await google(owners);
  assert.equal(location.origin, 'https://accounts.google.com');
  assert.equal(location.searchParams.get('redirect_uri'), `${owners.config.appOrigin}/auth/google/callback`);
  assert.equal(callback.status, 303, await callback.clone().text());
  assert.equal(callback.headers.get('location'), '/a/x');
  assert.equal(await bare.catalog.countUsers(), 1);
  const user = (await bare.catalog.findUserByEmail(OWNER))!;
  assert.equal((await bare.catalog.findIdentity('google', 'g-1'))!.userId, user.id);
  const me = await owners.fetch('/api/open-handoff.auth.me', { cookies: Object.fromEntries(Object.entries(setCookies(callback)).filter(([, v]) => v).map(([k, v]) => [k, encodeURIComponent(v)])) });
  assert.equal((await me.json()).principal.id, user.id);
  // Only the host's session reaches the browser: none of Better Auth's cookies.
  assert.deepEqual(callback.headers.getSetCookie().filter((line) => line.includes('better-auth')), []);
  await owners.close();
  await bare.close();
});

test('the owner who signed in with Google first keeps one account with the key', async () => {
  const host = await makeHost({ ...env, OA_OWNERS: OWNER });
  claims = { sub: 'g-4', email: OWNER, email_verified: true, name: 'Ada' };
  assert.equal((await google(host)).callback.status, 303);
  const signIn = await host.fetch('/auth/owner-key', form({ key: KEY }, host.config.appOrigin));
  assert.equal(signIn.status, 303);
  assert.equal(await host.catalog.countUsers(), 1);
  const user = (await host.catalog.findUserByEmail(OWNER))!;
  assert.equal(user.name, 'Ada');
  assert.equal(user.siteRole, 'admin');
  assert.equal((await host.catalog.findIdentity('owner-key', 'owner'))!.userId, user.id);
  await host.close();
});

test('Google obeys owners-only signup, and an unverified address is not the owner', async () => {
  const host = await makeHost({ ...env, OA_OWNERS: OWNER });
  for (const bad of [{ sub: 'g-2', email: 'someone@example.com', email_verified: true }, { sub: 'g-3', email: OWNER, email_verified: false }]) {
    claims = bad;
    const { callback } = await google(host);
    assert.equal(callback.status, 403);
  }
  assert.equal(await host.catalog.countUsers(), 0);
  await host.close();
});

test('a callback that this browser did not start, or that was cancelled, is refused', async () => {
  const host = await makeHost({ ...env, OA_OWNERS: OWNER });
  const stray = await host.fetch('/auth/google/callback?code=abc&state=nope', { headers: navigation });
  assert.ok(stray.status >= 400);
  const { callback } = await google(host, 'error=access_denied');
  assert.ok(callback.status >= 400);
  assert.equal(await host.catalog.countUsers(), 0);
  await host.close();
});

test('better-auth needs its client id and secret', async () => {
  await assert.rejects(makeHost({ OA_AUTH: '[{"kind":"better-auth","clientId":"c"}]' }), /clientSecret/);
});
