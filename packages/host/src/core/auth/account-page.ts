/**
 * The signed-in person's account page: who they are and how they sign in, their browser sessions and the agents
 * connected to their account.
 *
 * | Route | |
 * |---|---|
 * | `GET /auth/account` | the page (else the sign-in page, which returns here) |
 * | `POST /auth/account` | `action=session` or `agent` with `id`, or `action=sessions` for every session (same origin only) |
 *
 * Plain forms and no script, like the other host pages. It needs the person's own session: an agent's token or a guest
 * cannot open it.
 */

import { assertSameOrigin, httpError, parseCookies, sessionCookie, type BaseCtx, type Router } from '../http.ts';
import { McpStore } from '../mcp/store.ts';
import { pageSite } from '../site-identity.ts';
import type { SessionRecord } from '../types.ts';
import { redirect } from './flow.ts';
import { escapeHtml, htmlPage, pageLanguage, type PageLanguage } from './pages.ts';
import { PASSWORD_PROVIDER } from './password.ts';
import { readForm } from './owner-key.ts';
import { providerById, type ProviderDeps } from './provider.ts';
import { authenticate, clearSessionCookie } from './session.ts';

export const ACCOUNT_PATH = '/auth/account';

interface Words {
  title: string;
  back: string;
  signIn: string;
  methods: string;
  ownerKey: string;
  password: string;
  setPassword: string;
  changePassword: string;
  sessions: string;
  thisDevice: string;
  unknownDevice: string;
  lastActive(when: string): string;
  end: string;
  signOut: string;
  endAll: string;
  endAllWarning: string;
  endAllConfirm: string;
  agents: string;
  noAgents: string;
  lastUsed(when: string): string;
  neverUsed: string;
  disconnect: string;
  done: Record<'session' | 'agent', string>;
  scopes: Record<string, string>;
}

const EN: Words = {
  title: 'Your account',
  back: 'Back to the library',
  signIn: 'Sign in to see your account.',
  methods: 'Sign-in methods',
  ownerKey: 'Owner key',
  password: 'Email and password',
  setPassword: 'Set a password',
  changePassword: 'Change password',
  sessions: 'Active sessions',
  thisDevice: 'This device',
  unknownDevice: 'Unknown device',
  lastActive: (when) => `Active ${when}`,
  end: 'End session',
  signOut: 'Sign out',
  endAll: 'End all sessions',
  endAllWarning: 'Every browser and app is signed out, this one too.',
  endAllConfirm: 'Yes, end all',
  agents: 'Connected agents',
  noAgents: 'No agent is connected.',
  lastUsed: (when) => `Last used ${when}`,
  neverUsed: 'Never used',
  disconnect: 'Disconnect',
  done: { session: 'Session ended.', agent: 'Agent disconnected.' },
  scopes: {
    'artifacts.read': 'read artifacts',
    'artifacts.write': 'change artifacts',
    comments: 'comments',
    'share.read': 'see sharing',
  },
};

const ZH: Words = {
  title: '你的账号',
  back: '返回资料库',
  signIn: '登录后查看你的账号。',
  methods: '登录方式',
  ownerKey: '所有者密钥',
  password: '邮箱和密码',
  setPassword: '设置密码',
  changePassword: '修改密码',
  sessions: '活跃会话',
  thisDevice: '当前设备',
  unknownDevice: '未知设备',
  lastActive: (when) => `${when}活跃`,
  end: '结束会话',
  signOut: '退出登录',
  endAll: '结束所有会话',
  endAllWarning: '所有浏览器和应用都会退出登录，包括这一个。',
  endAllConfirm: '确认全部结束',
  agents: '已连接的 agent',
  noAgents: '还没有连接任何 agent。',
  lastUsed: (when) => `上次使用：${when}`,
  neverUsed: '从未使用',
  disconnect: '断开连接',
  done: { session: '会话已结束。', agent: '已断开 agent。' },
  scopes: {
    'artifacts.read': '读取 artifact',
    'artifacts.write': '修改 artifact',
    comments: '评论',
    'share.read': '查看分享方式',
  },
};

/** "3 hours ago": a relative time reads the same in every time zone, and the page runs no script. */
export function ago(iso: string, now: Date, lang: PageLanguage): string {
  const seconds = (Date.parse(iso) - now.getTime()) / 1000;
  const format = new Intl.RelativeTimeFormat(lang === 'zh' ? 'zh-CN' : 'en', { numeric: 'auto' });
  for (const [unit, size] of [['day', 86_400], ['hour', 3600], ['minute', 60]] as const) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  }
  return format.format(0, 'second');
}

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

async function signedIn(request: Request, ctx: BaseCtx): Promise<{ userId: string; session: SessionRecord; setCookie?: string } | null> {
  const auth = await authenticate(request, ctx);
  if (auth.principal.kind !== 'user' || auth.credential !== 'session') return null;
  const token = parseCookies(request.headers.get('cookie'))[sessionCookie(ctx.config).name];
  const session = (await ctx.catalog.listSessions(auth.principal.id)).find((s) => s.idHash === auth.sessionId) ?? (token ? await ctx.catalog.findSession(token) : undefined);
  return session ? { userId: auth.principal.id, session, ...(auth.setCookie ? { setCookie: auth.setCookie } : {}) } : null;
}

export function accountRoutes<C extends BaseCtx>(router: Router<C>, deps: ProviderDeps, signInPage: (request: Request, ctx: BaseCtx, lead: string) => Promise<Response>): void {
  router.get(ACCOUNT_PATH, async (request, ctx) => {
    const lang = pageLanguage(request);
    const w = lang === 'zh' ? ZH : EN;
    const me = await signedIn(request, ctx);
    if (!me) return signInPage(request, ctx, w.signIn);
    const user = (await ctx.catalog.getUser(me.userId))!;
    const identities = await ctx.catalog.listIdentities(user.id);
    const sessions = await ctx.catalog.listSessions(user.id);
    const apps = new Map((await new McpStore(ctx.catalog, ctx.now).connectedApps(user.id)).map((a) => [a.tokenId, a]));
    const agents = (await ctx.catalog.listAgentTokens(user.id)).filter((t) => t.revokedAt === null);
    const now = ctx.now();

    const act = (action: string, id: string, label: string, about: string) =>
      `<form method="post" action="${ACCOUNT_PATH}"><input type="hidden" name="action" value="${action}"><input type="hidden" name="id" value="${escapeHtml(id)}">` +
      `<button type="submit" class="button secondary small" aria-label="${escapeHtml(`${label}: ${about}`)}">${escapeHtml(label)}</button></form>`;
    const row = (title: string, details: string[], action: string) =>
      `<li><div><strong>${title}</strong>${details.map((d) => `<span>${escapeHtml(d)}</span>`).join('')}</div>${action}</li>`;

    const methods = new Set(identities.map((i) => i.provider));
    const canSetPassword = providerById(ctx.config, PASSWORD_PROVIDER, deps) !== undefined && user.email !== null && user.emailVerified;
    const methodName = (id: string) => (id === 'owner-key' ? w.ownerKey : id === PASSWORD_PROVIDER ? w.password : (providerById(ctx.config, id, deps)?.name ?? id));
    const passwordLink = canSetPassword
      ? `<p class="aside"><a href="/auth/password/set">${escapeHtml(methods.has(PASSWORD_PROVIDER) ? w.changePassword : w.setPassword)}</a></p>`
      : '';

    const sessionRows = sessions.map((s) => {
      const current = s.idHash === me.session.idHash;
      const name = deviceName(s.userAgent) ?? w.unknownDevice;
      return row(
        `${escapeHtml(name)}${current ? ` <em>${escapeHtml(w.thisDevice)}</em>` : ''}`,
        [w.lastActive(ago(s.seenAt, now, lang))],
        act('session', s.idHash, current ? w.signOut : w.end, name),
      );
    });
    const agentRows = agents.map((t) => {
      const name = apps.get(t.id)?.clientName ?? t.label;
      const scopes = t.scopes.map((s) => w.scopes[s] ?? s).join(', ');
      return row(
        escapeHtml(name),
        [t.harness, scopes, t.usedAt ? w.lastUsed(ago(t.usedAt, now, lang)) : w.neverUsed].filter((d): d is string => !!d),
        act('agent', t.id, w.disconnect, name),
      );
    });

    const done = new URL(request.url).searchParams.get('done');
    const body =
      `<h1>${escapeHtml(w.title)}</h1><p>${escapeHtml(user.email ? `${user.name} · ${user.email}` : user.name)}</p>` +
      (done === 'session' || done === 'agent' ? `<p role="status">${escapeHtml(w.done[done])}</p>` : '') +
      `<h2>${escapeHtml(w.methods)}</h2><ul class="rows">${[...methods].map((m) => `<li><strong>${escapeHtml(methodName(m))}</strong></li>`).join('')}</ul>${passwordLink}` +
      `<h2>${escapeHtml(w.sessions)}</h2><ul class="rows">${sessionRows.join('')}</ul>` +
      `<details><summary>${escapeHtml(w.endAll)}</summary><p>${escapeHtml(w.endAllWarning)}</p>` +
      `<form method="post" action="${ACCOUNT_PATH}"><input type="hidden" name="action" value="sessions"><button type="submit">${escapeHtml(w.endAllConfirm)}</button></form></details>` +
      `<h2>${escapeHtml(w.agents)}</h2>` +
      (agentRows.length > 0 ? `<ul class="rows">${agentRows.join('')}</ul>` : `<p>${escapeHtml(w.noAgents)}</p>`) +
      `<p class="aside"><a href="/">${escapeHtml(w.back)}</a></p>`;
    return htmlPage({ title: w.title, site: pageSite(ctx), body, lang, ...(me.setCookie ? { headers: { 'set-cookie': me.setCookie } } : {}) });
  });

  router.post(ACCOUNT_PATH, async (request, ctx) => {
    assertSameOrigin(request, ctx.config);
    const me = await signedIn(request, ctx);
    if (!me) return redirect(ACCOUNT_PATH, []);
    const form = await readForm(request);
    const action = form.get('action');
    const id = form.get('id') ?? '';
    if (action === 'agent') {
      const token = (await ctx.catalog.listAgentTokens(me.userId)).find((t) => t.id === id);
      if (!token) throw httpError('not_found', 'No such connected agent.');
      if (await ctx.catalog.revokeAgentToken(token.id)) {
        await ctx.catalog.appendAudit({ actorKind: 'user', actorId: me.userId, action: 'mcp.token_revoked', detail: { token: token.id, reason: 'user_disconnected' } });
      }
      return redirect(`${ACCOUNT_PATH}?done=agent`, []);
    }
    if (action !== 'session' && action !== 'sessions') throw httpError('invalid_argument', 'Unknown action.');
    const mine = await ctx.catalog.listSessions(me.userId);
    const ended = action === 'sessions' ? mine : mine.filter((s) => s.idHash === id);
    if (ended.length === 0) throw httpError('not_found', 'No such session.');
    if (action === 'sessions') await ctx.catalog.revokeUserSessions(me.userId);
    else await ctx.catalog.revokeSession(id);
    const current = ended.some((s) => s.idHash === me.session.idHash);
    await ctx.catalog.appendAudit({ actorKind: 'user', actorId: me.userId, action: 'auth.sessions_revoked', detail: { count: ended.length, current } });
    return current ? redirect(ACCOUNT_PATH, [clearSessionCookie(ctx.config)]) : redirect(`${ACCOUNT_PATH}?done=session`, []);
  });
}
