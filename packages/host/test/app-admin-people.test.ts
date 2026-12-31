import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signInWith } from '../src/core/auth/accounts.ts';
import { makeApp } from './app-fixture.ts';

const PEOPLE = '/api/open-handoff.admin.people';
const INVITE = `${PEOPLE}.invite`;
const REMOVE = `${PEOPLE}.remove`;

const google = (email: string, emailVerified = true) => ({ provider: 'google', subject: email, email, emailVerified, name: email });

test('an invited address can sign up, a removed person cannot sign in, and inviting again restores them', async () => {
  const app = await makeApp();
  try {
    const admin = await app.person('Ada', 'ada@example.com', { siteRole: 'admin' });
    const post = (path: string, email: string) => app.fetch(path, { cookie: admin.cookie, body: { email } });
    const signIn = (email: string, verified?: boolean) => signInWith(google(email, verified), { config: app.config, catalog: app.catalog, now: () => new Date(), log: () => {} });
    const list = async () => (await app.fetch(PEOPLE, { cookie: admin.cookie })).json() as Promise<{ people: { email: string }[]; invites: { email: string }[]; removed: { email: string }[] }>;

    await assert.rejects(signIn('bo@example.com'), /not_invited/);
    assert.equal((await post(INVITE, ' Bo@Example.com ')).status, 200);
    assert.deepEqual((await list()).invites.map((i) => i.email), ['bo@example.com']);
    await assert.rejects(signIn('bo@example.com', false), /not_invited/, 'an unverified address does not use the invite');

    const bo = await signIn('bo@example.com');
    assert.equal(bo.siteRole, 'member');
    assert.deepEqual((await list()).invites, []);
    assert.equal((await post(INVITE, 'bo@example.com')).status, 409);

    await app.catalog.createSession({ userId: bo.id, ttlMs: 60_000 });
    assert.equal((await post(REMOVE, 'bo@example.com')).status, 200);
    assert.equal((await app.catalog.listSessions(bo.id)).length, 0);
    await assert.rejects(signIn('bo@example.com'), /disabled/);
    assert.ok(!(await list()).people.some((p) => p.email === 'bo@example.com'));
    assert.deepEqual((await list()).removed.map((p) => p.email), ['bo@example.com']);

    assert.equal((await post(INVITE, 'bo@example.com')).status, 200);
    assert.equal((await signIn('bo@example.com')).id, bo.id);

    await post(INVITE, 'cy@example.com');
    assert.equal((await post(REMOVE, 'cy@example.com')).status, 200);
    await assert.rejects(signIn('cy@example.com'), /not_invited/);
    assert.equal((await post(REMOVE, 'cy@example.com')).status, 404);
    assert.equal((await post(INVITE, 'not-an-address')).status, 400);
    assert.equal((await app.catalog.listAudit({ actionPrefix: 'user.invited' })).length, 3);
    assert.equal((await app.catalog.listAudit({ actionPrefix: 'user.removed' })).length, 2);
  } finally {
    await app.close();
  }
});

test('only a signed-in site admin manages people, and no admin or owner can be removed', async () => {
  const app = await makeApp({ env: { OA_OWNERS: 'owner@example.com' } });
  try {
    const admin = await app.person('Ada', 'ada@example.com', { siteRole: 'admin' });
    const other = await app.person('Eve', 'eve@example.com', { siteRole: 'admin' });
    await app.person('Owner', 'owner@example.com');
    const member = await app.person('Bo', 'bo@example.com');
    const { accessToken } = await app.catalog.issueAgentToken({ userId: admin.user.id, label: 'Laptop', scopes: ['link'], accessTtlMs: 60_000 });
    for (const path of [INVITE, REMOVE]) {
      const body = { email: 'cy@example.com' };
      assert.equal((await app.fetch(path, { body })).status, 401);
      assert.equal((await app.fetch(path, { body, cookie: member.cookie })).status, 403);
      assert.equal((await app.fetch(path, { body, cookie: admin.cookie, headers: { authorization: 'Bearer ' + accessToken } })).status, 401);
      assert.equal((await app.fetch(path, { body, cookie: admin.cookie, origin: 'https://other.example' })).status, 403);
    }
    assert.equal((await app.fetch(PEOPLE, {})).status, 401);
    assert.equal((await app.fetch(PEOPLE, { cookie: member.cookie })).status, 403);
    for (const email of [admin.user.email, other.user.email, 'owner@example.com']) {
      assert.equal((await app.fetch(REMOVE, { body: { email }, cookie: admin.cookie })).status, 403);
    }
    assert.deepEqual(await app.catalog.listInvites(), []);
  } finally {
    await app.close();
  }
});

test('a site that lets only owners in takes no invites', async () => {
  const app = await makeApp({ env: { OA_SIGNUP: 'owners-only' } });
  try {
    const admin = await app.person('Ada', 'ada@example.com', { siteRole: 'admin' });
    assert.equal((await app.fetch(INVITE, { body: { email: 'bo@example.com' }, cookie: admin.cookie })).status, 409);
  } finally {
    await app.close();
  }
});
