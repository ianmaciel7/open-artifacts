import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ago, deviceName } from '../src/core/auth/account-page.ts';
import { form, makeHost, setCookies, type TestHost } from './auth-fixture.ts';

const KEY = 'k'.repeat(32);
const env = { OA_AUTH: JSON.stringify([{ kind: 'owner-key' }]), OA_OWNER_KEY: KEY };

async function signIn(host: TestHost): Promise<Record<string, string>> {
  const answer = await host.fetch('/auth/owner-key', form({ key: KEY }, host.config.appOrigin));
  return Object.fromEntries(Object.entries(setCookies(answer)).map(([k, v]) => [k, encodeURIComponent(v)]));
}

const post = (host: TestHost, cookies: Record<string, string>, fields: Record<string, string>, origin = host.config.appOrigin) =>
  host.fetch('/auth/account', { ...form(fields, origin), cookies });

test('without a session the account page asks to sign in', async () => {
  const host = await makeHost(env);
  const page = await host.fetch('/auth/account');
  assert.match(await page.text(), /Sign in to see your account/);
  await host.close();
});

test('it lists sessions and agents, ends one session and disconnects an agent', async () => {
  const host = await makeHost(env);
  const mine = await signIn(host);
  const other = await signIn(host);
  const [user] = await host.catalog.listUsers();
  const { token } = await host.catalog.issueAgentToken({ userId: user!.id, label: '<My CLI>', harness: 'claude-code', scopes: ['comments'], accessTtlMs: 60_000 });
  const html = await (await host.fetch('/auth/account', { cookies: mine })).text();
  assert.match(html, /This device/);
  assert.match(html, /&lt;My CLI&gt;/);
  assert.match(html, /Never used/);

  const [first, second] = await host.catalog.listSessions(user!.id);
  const otherSession = await host.catalog.findSession(decodeURIComponent(Object.values(other)[0]!));
  assert.ok([first!.idHash, second!.idHash].includes(otherSession!.idHash));
  const ended = await post(host, mine, { action: 'session', id: otherSession!.idHash });
  assert.equal(ended.status, 303);
  assert.equal(ended.headers.get('location'), '/auth/account?done=session');
  assert.equal((await host.catalog.listSessions(user!.id)).length, 1);

  const disconnected = await post(host, mine, { action: 'agent', id: token.id });
  assert.equal(disconnected.headers.get('location'), '/auth/account?done=agent');
  assert.ok((await host.catalog.getAgentToken(token.id))!.revokedAt);
  await host.close();
});

test('signing out the other sessions keeps this one', async () => {
  const host = await makeHost(env);
  const mine = await signIn(host);
  await signIn(host);
  await signIn(host);
  const answer = await post(host, mine, { action: 'others' });
  assert.equal(answer.headers.get('location'), '/auth/account?done=others');
  const [user] = await host.catalog.listUsers();
  const left = await host.catalog.listSessions(user!.id);
  assert.equal(left.length, 1);
  assert.equal(left[0]!.idHash, (await host.catalog.findSession(decodeURIComponent(Object.values(mine)[0]!)))!.idHash);
  // This browser's own session is not ended from the page.
  assert.equal((await post(host, mine, { action: 'session', id: left[0]!.idHash })).status, 404);
  await host.close();
});

test("another origin and another person's agent are refused", async () => {
  const host = await makeHost(env);
  const mine = await signIn(host);
  assert.equal((await post(host, mine, { action: 'others' }, 'https://evil.example')).status, 403);
  assert.equal((await post(host, mine, { action: 'agent', id: 'agt_nobody' })).status, 404);
  assert.equal((await post(host, mine, { action: 'session', id: 'nope' })).status, 404);
  await host.close();
});

test('times and devices read plainly', () => {
  const now = new Date('2026-06-02T00:00:00.000Z');
  assert.equal(ago('2026-06-01T21:00:00.000Z', now, 'en'), '3 hours ago');
  assert.equal(deviceName('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0 Safari/537.36'), 'Chrome · Windows');
  assert.equal(deviceName(null), null);
});
