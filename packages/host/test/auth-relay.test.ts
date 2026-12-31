import assert from 'node:assert/strict';
import { test } from 'node:test';
import { relayAllows } from '../src/core/auth/relay.ts';
import { form, makeHost, setCookies, type TestHost } from './auth-fixture.ts';

const OWNER = 'owner@example.com';
const KEY = 'k'.repeat(32);
const MAIN = 'https://main.someone.example.dev';
const PREVIEW = 'https://oh-preview-7.someone.example.dev';
const navigation = { 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' };
const cookiesOf = (response: Response) =>
  Object.fromEntries(Object.entries(setCookies(response)).filter(([, v]) => v).map(([k, v]) => [k, encodeURIComponent(v)]));

async function sites() {
  const main = await makeHost({
    OA_APP_ORIGIN: MAIN,
    OA_CONTENT_ORIGIN: 'https://{id}.content.example.org',
    OA_OWNER_KEY: KEY,
    OA_OWNERS: OWNER,
    OA_RELAY_TO: 'https://oh-preview-{n}.someone.example.dev',
  });
  const preview = await makeHost({
    OA_APP_ORIGIN: PREVIEW,
    OA_CONTENT_ORIGIN: 'https://{id}-pr7.content.example.org',
    OA_AUTH: JSON.stringify([{ kind: 'owner-key' }, { kind: 'better-auth', clientId: 'preview-placeholder', clientSecret: 'preview-placeholder' }]),
    OA_OWNER_KEY: KEY,
    OA_OWNERS: 'preview@example.com',
    OA_SIGNUP: 'owners-only',
    OA_RELAY_FROM: MAIN,
  });
  return { main, preview };
}

/** An owner signed in on the main site with a verified address. */
async function ownerOnMain(main: TestHost) {
  const signedIn = cookiesOf(await main.fetch('/auth/owner-key', form({ key: KEY }, MAIN)));
  const user = (await main.catalog.findUserByEmail(OWNER)) ?? undefined;
  if (!user) {
    const [only] = await main.catalog.listUsers();
    await main.catalog.updateUser(only!.id, { email: OWNER, emailVerified: true });
  }
  return signedIn;
}

/** Runs the preview's button up to the code the main site answers. */
async function toCode(main: TestHost, preview: TestHost) {
  const start = await preview.fetch('/auth/google/start?return_to=%2Fa%2Fx', { headers: navigation });
  assert.equal(start.status, 303, await start.clone().text());
  const ask = new URL(start.headers.get('location')!);
  assert.equal(ask.origin, MAIN);
  const answer = await main.fetch(ask.href, { headers: navigation, cookies: await ownerOnMain(main) });
  assert.equal(answer.status, 303, await answer.clone().text());
  return { back: new URL(answer.headers.get('location')!), cookies: cookiesOf(start) };
}

test('the owner signs in to a preview through the main site, once per code', async (t) => {
  const { main, preview } = await sites();
  t.mock.method(globalThis, 'fetch', (input: string, init?: RequestInit) => main.fetch(input, init));
  const { back, cookies } = await toCode(main, preview);
  assert.equal(back.origin, PREVIEW);
  const callback = await preview.fetch(back.href, { headers: navigation, cookies });
  assert.equal(callback.status, 303, await callback.clone().text());
  assert.equal(callback.headers.get('location'), '/a/x');
  const user = (await preview.catalog.findUserByEmail(OWNER))!;
  assert.equal(user.siteRole, 'admin');
  const again = await preview.fetch(back.href, { headers: navigation, cookies });
  assert.equal(again.status >= 400, true);
  await main.close();
  await preview.close();
});

test('a code opens nothing without the browser that asked for it', async (t) => {
  const { main, preview } = await sites();
  t.mock.method(globalThis, 'fetch', (input: string, init?: RequestInit) => main.fetch(input, init));
  const { back } = await toCode(main, preview);
  const code = back.searchParams.get('code')!;
  const redeem = await main.fetch('/auth/relay/redeem', { method: 'POST', body: JSON.stringify({ code, verifier: 'x'.repeat(43) }) });
  assert.equal(redeem.status, 403);
  await main.close();
  await preview.close();
});

test('the main site answers its previews only, and only for an owner', async () => {
  const { main, preview } = await sites();
  const ask = (to: string, cookies?: Record<string, string>) =>
    main.fetch(`/auth/relay?${new URLSearchParams({ to, state: 's'.repeat(32), challenge: 'c'.repeat(43) })}`, { headers: navigation, ...(cookies ? { cookies } : {}) });
  assert.equal((await ask('https://evil.example.com')).status, 404);
  assert.equal((await ask('https://oh-preview-7.someone.example.dev.evil.com')).status, 404);
  const signedOut = await ask(PREVIEW);
  assert.match(signedOut.headers.get('location')!, /^\/auth\/sign-in\?return_to=/);
  const owner = await ownerOnMain(main);
  const [user] = await main.catalog.listUsers();
  await main.catalog.updateUser(user!.id, { email: 'someone@example.com', emailVerified: true });
  assert.equal((await ask(PREVIEW, owner)).status, 403);
  await main.close();
  await preview.close();
});

test('the pattern stands for numbers alone', () => {
  const pattern = 'https://oh-preview-{n}.a.workers.dev';
  assert.equal(relayAllows(pattern, 'https://oh-preview-12.a.workers.dev'), true);
  assert.equal(relayAllows(pattern, 'https://oh-preview-x.a.workers.dev'), false);
  assert.equal(relayAllows(pattern, 'https://oh-preview-.a.workers.dev'), false);
});
