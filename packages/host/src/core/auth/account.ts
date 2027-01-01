/**
 * The signed-in person's own account, shown in the site's Settings → Account: how they sign in, their browser sessions
 * and the agents connected to their account.
 *
 * | Route | |
 * |---|---|
 * | `GET /auth/account` | opens Settings → Account (else the sign-in page, which returns here) |
 * | `GET /api/open-handoff.account` | the sign-in methods, sessions and connected agents |
 * | `POST /api/open-handoff.account.signOut` | ends another session of the person (`id`) |
 * | `POST /api/open-handoff.account.signOutOthers` | ends every session but this one |
 * | `POST /api/open-handoff.account.disconnect` | revokes a connected agent (`id`) |
 *
 * It needs the person's own session: an agent's token or a guest cannot use it.
 */

import { assertSameOrigin, httpError, json, parseCookies, readJson, sessionCookie, type BaseCtx, type Router } from '../http.ts';
import { McpStore } from '../mcp/store.ts';
import type { SessionRecord } from '../types.ts';
import { redirect } from './flow.ts';
import { pageLanguage } from './pages.ts';
import { PASSWORD_PROVIDER } from './password.ts';
import { providerById, type ProviderDeps } from './provider.ts';
import { authenticate } from './session.ts';

export const ACCOUNT_PATH = '/auth/account';
const API = '/api/open-handoff.account';
/** The site's home page, at its Settings → Account section. */
const SETTINGS = '/#settings/account';

/** "Chrome · Windows" from a user agent, as far as it says. */
export function deviceName(userAgent: string | null): string | null {
  if (!userAgent) return null;
  const first = (table: [RegExp, string][]) => table.find(([pattern]) => pattern.test(userAgent))?.[1];
  const app = first([
    [/OpenHandoff|Electron/i, 'Open Handoff Desktop'],
    [/Edg(e|A|iOS)?\//, 'Edge'],
    [/OPR\//, 'Opera'],
    [/Firefox\/|FxiOS/, 'Firefox'],
    [/Chrome\/|CriOS/, 'Chrome'],
    [/Safari\//, 'Safari'],
  ]);
  const system = first([
    [/iPhone/, 'iPhone'],
    [/iPad/, 'iPad'],
    [/Android/, 'Android'],
    [/Windows/, 'Windows'],
    [/Mac OS X|Macintosh/, 'macOS'],
    [/Linux|X11/, 'Linux'],
  ]);
  return [app, system].filter(Boolean).join(' · ') || userAgent.slice(0, 60);
}

async function signedIn(request: Request, ctx: BaseCtx): Promise<{ userId: string; session: SessionRecord } | null> {
  const auth = await authenticate(request, ctx);
  if (auth.principal.kind !== 'user' || auth.credential !== 'session') return null;
  const token = parseCookies(request.headers.get('cookie'))[sessionCookie(ctx.config).name];
  const session = (await ctx.catalog.listSessions(auth.principal.id)).find((s) => s.idHash === auth.sessionId) ?? (token ? await ctx.catalog.findSession(token) : undefined);
  return session ? { userId: auth.principal.id, session } : null;
}

export function accountRoutes<C extends BaseCtx>(router: Router<C>, deps: ProviderDeps, signInPage: (request: Request, ctx: BaseCtx, lead: string) => Promise<Response>): void {
  router.get(ACCOUNT_PATH, async (request, ctx) => {
    if (await signedIn(request, ctx)) return redirect(SETTINGS, []);
    return signInPage(request, ctx, pageLanguage(request) === 'zh' ? '登录后查看你的账号。' : 'Sign in to see your account.');
  });

  const required = async (request: Request, ctx: BaseCtx) => {
    const me = await signedIn(request, ctx);
    if (!me) throw httpError('not_granted', 'Sign in in a browser to manage your account.');
    return me;
  };
  const bodyId = async (request: Request): Promise<string> => {
    const body = await readJson<Record<string, unknown>>(request, 4096);
    return body && typeof body.id === 'string' ? body.id : '';
  };

  router.get(API, async (request, ctx) => {
    const me = await required(request, ctx);
    const user = (await ctx.catalog.getUser(me.userId))!;
    const identities = await ctx.catalog.listIdentities(user.id);
    const has = new Set(identities.map((i) => i.provider));
    const canSetPassword = providerById(ctx.config, PASSWORD_PROVIDER, deps) !== undefined && user.email !== null && user.emailVerified;
    const methods = [...new Set([...has, ...(canSetPassword ? [PASSWORD_PROVIDER] : [])])].map((id) => ({
      id,
      name: providerById(ctx.config, id, deps)?.name ?? id,
      ...(id === PASSWORD_PROVIDER && canSetPassword ? { password: has.has(id) ? 'set' : 'unset' } : {}),
    }));
    // This device first, then the most recently active.
    const all = await ctx.catalog.listSessions(user.id);
    const isCurrent = (s: SessionRecord) => s.idHash === me.session.idHash;
    const sessions = [...all.filter(isCurrent), ...all.filter((s) => !isCurrent(s))].map((s) => ({
      id: s.idHash,
      device: deviceName(s.userAgent),
      seenAt: s.seenAt,
      current: isCurrent(s),
    }));
    const apps = new Map((await new McpStore(ctx.catalog, ctx.now).connectedApps(user.id)).map((a) => [a.tokenId, a]));
    const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
    const agents = (await ctx.catalog.listAgentTokens(user.id))
      .filter((t) => t.revokedAt === null)
      .map((t) => {
        const name = apps.get(t.id)?.clientName ?? t.label;
        return {
          id: t.id,
          name,
          app: t.harness && plain(t.harness) !== plain(name) ? t.harness : null,
          scopes: t.scopes,
          createdAt: t.createdAt,
          usedAt: t.usedAt,
        };
      });
    return json({ methods, sessions, agents }, { headers: { 'cache-control': 'no-store' } });
  });

  const endSessions = async (ctx: BaseCtx, userId: string, count: number) =>
    ctx.catalog.appendAudit({ actorKind: 'user', actorId: userId, action: 'auth.sessions_revoked', detail: { count, current: false } });

  router.post(`${API}.signOut`, async (request, ctx) => {
    assertSameOrigin(request, ctx.config);
    const me = await required(request, ctx);
    const id = await bodyId(request);
    // This browser signs out from the account menu, not from here.
    if (id === me.session.idHash || !(await ctx.catalog.listSessions(me.userId)).some((s) => s.idHash === id)) throw httpError('not_found', 'No such session.');
    await ctx.catalog.revokeSession(id);
    await endSessions(ctx, me.userId, 1);
    return json({});
  });

  router.post(`${API}.signOutOthers`, async (request, ctx) => {
    assertSameOrigin(request, ctx.config);
    const me = await required(request, ctx);
    const count = (await ctx.catalog.listSessions(me.userId)).filter((s) => s.idHash !== me.session.idHash).length;
    await ctx.catalog.revokeOtherSessions(me.userId, me.session.idHash);
    await endSessions(ctx, me.userId, count);
    return json({});
  });

  router.post(`${API}.disconnect`, async (request, ctx) => {
    assertSameOrigin(request, ctx.config);
    const me = await required(request, ctx);
    const id = await bodyId(request);
    const token = (await ctx.catalog.listAgentTokens(me.userId)).find((t) => t.id === id);
    if (!token) throw httpError('not_found', 'No such connected agent.');
    if (await ctx.catalog.revokeAgentToken(token.id)) {
      await ctx.catalog.appendAudit({ actorKind: 'user', actorId: me.userId, action: 'mcp.token_revoked', detail: { token: token.id, reason: 'user_disconnected' } });
    }
    return json({});
  });
}
