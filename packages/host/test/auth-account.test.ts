import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deviceName } from '../src/core/auth/account.ts';
import { form, makeHost, setCookies, type TestHost } from './auth-fixture.ts';

const KEY = 'k'.repeat(32);
const env = { OA_AUTH: JSON.stringify([{ kind: 'owner-key' }]), OA_OWNER_KEY: KEY };

async function signIn(host: TestHost): Promise<Record<string, string>> {
  const answer = await host.fetch('/auth/owner-key', form({ key: KEY }, host.config.appOrigin));
  return Object.fromEntries(Object.entries(setCookies(answer)).map(([k, v]) => [k, encodeURIComponent(v)]));
}

const post = (host: TestHost, cookies: Record<string, string>, action: string, body: object = {}, origin = host.config.appOrigin) =>
  host.fetch(`/api/open-handoff.account.${action}`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body), cookies });

test('without a session the account address asks to sign in, and the data is refused', async () => {
  const host = await makeHost(env);
  assert.match(await (await host.fetch('/auth/account')).text(), /Sign in to see your account/);
  assert.equal((await host.fetch('/api/open-handoff.account')).status, 403);
  await host.close();
});

test('it lists sessions and agents, ends one session and disconnects an agent', async () => {
  const host = await makeHost(env);
  const mine = await signIn(host);
  const other = await signIn(host);
  const [user] = await host.catalog.listUsers();
  const { token } = await host.catalog.issueAgentToken({ userId: user!.id, label: '<My CLI>', harness: 'claude-code', scopes: ['comments'], accessTtlMs: 60_000 });
  const page = await host.fetch('/auth/account', { cookies: mine });
  assert.equal(page.headers.get('location'), '/#settings/account');
  const account = (await (await host.fetch('/api/open-handoff.account', { cookies: mine })).json()) as { sessions: { id: string; current: boolean }[]; agents: { name: string; usedAt: string | null }[] };
  assert.deepEqual(account.sessions.map((s) => s.current), [true, false]);
  assert.deepEqual(account.agents.map((a) => [a.name, a.usedAt]), [['<My CLI>', null]]);

  const otherSession = await host.catalog.findSession(decodeURIComponent(Object.values(other)[0]!));
  assert.equal((await post(host, mine, 'signOut', { id: otherSession!.idHash })).status, 200);
  assert.equal((await host.catalog.listSessions(user!.id)).length, 1);

  assert.equal((await post(host, mine, 'disconnect', { id: token.id })).status, 200);
  assert.ok((await host.catalog.getAgentToken(token.id))!.revokedAt);
  await host.close();
});

test('signing out the other sessions keeps this one', async () => {
  const host = await makeHost(env);
  const mine = await signIn(host);
  await signIn(host);
  await signIn(host);
  assert.equal((await post(host, mine, 'signOutOthers')).status, 200);
  const [user] = await host.catalog.listUsers();
  const left = await host.catalog.listSessions(user!.id);
  assert.equal(left.length, 1);
  assert.equal(left[0]!.idHash, (await host.catalog.findSession(decodeURIComponent(Object.values(mine)[0]!)))!.idHash);
  // This browser's own session is not ended from here.
  assert.equal((await post(host, mine, 'signOut', { id: left[0]!.idHash })).status, 404);
  await host.close();
});

test("another origin and another person's agent are refused", async () => {
  const host = await makeHost(env);
  const mine = await signIn(host);
  assert.equal((await post(host, mine, 'signOutOthers', {}, 'https://evil.example')).status, 403);
  assert.equal((await post(host, mine, 'disconnect', { id: 'agt_nobody' })).status, 404);
  assert.equal((await post(host, mine, 'signOut', { id: 'nope' })).status, 404);
  await host.close();
});

test('devices read plainly', () => {
  assert.equal(deviceName('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0 Safari/537.36'), 'Chrome · Windows');
  assert.equal(deviceName(null), null);
});
