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
  OA_OWNER_KEY_SIGNIN: 'true',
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

const withPassword = { ...env, OA_AUTH: JSON.stringify([{ kind: 'owner-key' }, { kind: 'password' }, { kind: 'better-auth', clientId: 'client', clientSecret: 'secret' }]), OA_OWNERS: OWNER, OA_OWNER_KEY_SIGNIN: 'true' };
const PASSWORD = 'correct horse battery';
const cookiesOf = (response: Response) =>
  Object.fromEntries(Object.entries(setCookies(response)).filter(([, v]) => v).map(([k, v]) => [k, encodeURIComponent(v)]));

async function signedInByKey(host: TestHost) {
  return cookiesOf(await host.fetch('/auth/owner-key', form({ key: KEY }, host.config.appOrigin)));
}

test('a password chosen after signing in opens the same account as Google and the key', async () => {
  const host = await makeHost(withPassword);
  const origin = host.config.appOrigin;
  const login = (password: string) => host.fetch('/auth/password', form({ email: OWNER.toUpperCase(), password, return_to: '/a/x' }, origin));
  const set = (password: string, cookies: Record<string, string>) => host.fetch('/auth/password/set', { ...form({ password }, origin), cookies });
  assert.equal((await login(PASSWORD)).status, 401);
  claims = { sub: 'g-5', email: OWNER, email_verified: true };
  const google1 = cookiesOf((await google(host)).callback);
  const key = await signedInByKey(host);
  assert.equal((await set('too short', key)).status, 400);
  assert.match(await (await set(PASSWORD, key)).text(), /Password saved/);
  const signedIn = await login(PASSWORD);
  assert.equal(signedIn.status, 303, await signedIn.clone().text());
  assert.equal(signedIn.headers.get('location'), '/a/x');
  assert.equal(await host.catalog.countUsers(), 1);
  const me = await (await host.fetch('/api/open-handoff.auth.me', { cookies: cookiesOf(signedIn) })).json();
  assert.equal(me.principal.id, (await host.catalog.findUserByEmail(OWNER))!.id);
  // Choosing a password signed the other browser out.
  const other = await (await host.fetch('/api/open-handoff.auth.me', { cookies: google1 })).json();
  assert.equal(other.principal.kind, 'anonymous');
  await host.close();
});

test('a password is set only by a fresh session, from this site, and guesses run out', async () => {
  const host = await makeHost(withPassword);
  const origin = host.config.appOrigin;
  const login = (password: string) => host.fetch('/auth/password', form({ email: OWNER, password }, origin));
  const signedOut = await host.fetch('/auth/password/set', form({ password: PASSWORD }, origin));
  assert.match(await signedOut.text(), /first sign in another way/);
  const cookies = await signedInByKey(host);
  const foreign = await host.fetch('/auth/password/set', { ...form({ password: PASSWORD }, 'https://evil.example'), cookies });
  assert.equal(foreign.status, 403);
  const user = (await host.catalog.findUserByEmail(OWNER))!;
  assert.equal(await host.catalog.takePasswordTry(user.id, 1, 1000), undefined);
  await host.fetch('/auth/password/set', { ...form({ password: PASSWORD }, origin), cookies });
  await host.catalog.driver.run('UPDATE sessions SET created_at = ?', ['2020-01-01T00:00:00.000Z']);
  assert.match(await (await host.fetch('/auth/password/set', { ...form({ password: 'another long password' }, origin), cookies })).text(), /first sign in another way/);
  for (let i = 0; i < 10; i++) assert.equal((await login('wrong password here')).status, 401);
  // Out of tries: even the right one waits, and the answer is the same.
  assert.equal((await login(PASSWORD)).status, 401);
  await host.close();
});

test('the placeholder of a preview site only says where Google works, and only on a preview host', async () => {
  const placeholder = {
    ...env,
    OA_AUTH: JSON.stringify([{ kind: 'owner-key' }, { kind: 'password' }, { kind: 'better-auth', clientId: 'preview-placeholder', clientSecret: 'preview-placeholder' }]),
  };
  for (const [origin, status, words] of [
    ['https://oh-preview-7.someone.workers.dev', 400, 'only works on the main site'],
    ['https://open-handoff.someone.workers.dev', 404, 'role="alert"'],
  ] as const) {
    const host = await makeHost({ ...placeholder, OA_APP_ORIGIN: origin, OA_CONTENT_ORIGIN: 'https://{id}.example.net' });
    const start = await host.fetch('/auth/google/start', { headers: navigation });
    assert.equal(start.status, status);
    assert.equal(start.headers.get('location'), null);
    assert.ok((await start.text()).includes(words));
    await host.close();
  }
});

test('the owner key and the password have no GET callback', async () => {
  const host = await makeHost({ ...env, OA_AUTH: JSON.stringify([{ kind: 'owner-key' }, { kind: 'password' }]) });
  for (const id of ['owner-key', 'password']) assert.equal((await host.fetch(`/auth/${id}/callback`, { headers: navigation })).status, 404);
  await host.close();
});

test('one address runs out before it can pause the account', async () => {
  const host = await makeHost(withPassword);
  const origin = host.config.appOrigin;
  const login = (password: string, address: string) => {
    const init = form({ email: OWNER, password }, origin);
    return host.fetch('/auth/password', { ...init, headers: { ...(init.headers as Record<string, string>), 'cf-connecting-ip': address } });
  };
  const cookies = await signedInByKey(host);
  await host.fetch('/auth/password/set', { ...form({ password: PASSWORD }, origin), cookies });
  // Ten wrong guesses from one address: only five reach the account.
  for (let i = 0; i < 10; i++) assert.equal((await login('wrong password here', '203.0.113.9')).status, 401);
  assert.equal((await login(PASSWORD, '203.0.113.9')).status, 401);
  assert.equal((await login(PASSWORD, '198.51.100.7')).status, 303);
  // After the window the first address may try again.
  host.advance(16 * 60_000);
  assert.equal((await login(PASSWORD, '203.0.113.9')).status, 303);
  await host.close();
});

test('a right password does not forgive the address its wrong guesses', async () => {
  const host = await makeHost(withPassword);
  const origin = host.config.appOrigin;
  const login = (email: string, password: string) => {
    const init = form({ email, password }, origin);
    return host.fetch('/auth/password', { ...init, headers: { ...(init.headers as Record<string, string>), 'cf-connecting-ip': '203.0.113.9' } });
  };
  const cookies = await signedInByKey(host);
  await host.fetch('/auth/password/set', { ...form({ password: PASSWORD }, origin), cookies });
  for (let i = 0; i < 4; i++) assert.equal((await login('other@example.com', 'wrong password here')).status, 401);
  assert.equal((await login(OWNER, PASSWORD)).status, 303);
  assert.equal((await login('other@example.com', 'wrong password here')).status, 401);
  assert.equal((await login(OWNER, PASSWORD)).status, 401);
  await host.close();
});

test('the owner key is off where an owner has another way in, unless OA_OWNER_KEY_SIGNIN turns it on', async () => {
  const off = await makeHost({ ...withPassword, OA_OWNER_KEY_SIGNIN: 'false' });
  const page = await (await off.fetch('/auth/sign-in')).text();
  assert.doesNotMatch(page, /auth\/owner-key|owner key/i);
  assert.equal((await off.fetch('/auth/owner-key', form({ key: 'any' }, off.config.appOrigin))).status, 404);
  const me = (await (await off.fetch('/api/open-handoff.auth.me')).json()) as { providers: { id: string }[] };
  assert.ok(!me.providers.some((p) => p.id === 'owner-key'));
  await off.close();
});

test('the owner key stays where it is the only way an owner gets in, so nobody is locked out', async () => {
  const onlyPassword = { OA_AUTH: JSON.stringify([{ kind: 'owner-key' }, { kind: 'password' }]), OA_OWNERS: OWNER };
  const noOwners = { OA_AUTH: JSON.stringify([{ kind: 'owner-key' }, { kind: 'better-auth', clientId: 'client', clientSecret: 'secret' }]) };
  for (const settings of [onlyPassword, noOwners]) {
    const host = await makeHost({ ...env, OA_OWNER_KEY_SIGNIN: 'false', OA_OWNERS: '', ...settings });
    assert.match(await (await host.fetch('/auth/sign-in')).text(), /auth\/owner-key/);
    await host.close();
  }
});
