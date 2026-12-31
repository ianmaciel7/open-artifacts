/**
 * The signed-in person's account page: who they are and how they sign in, their browser sessions and the agents
 * connected to their account.
 *
 * | Route | |
 * |---|---|
 * | `GET /auth/account` | the page (else the sign-in page, which returns here) |
 * | `POST /auth/account` | `action=session` or `agent` with `id`, or `action=others` for every session but this one (same origin only) |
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
import { authenticate } from './session.ts';

export const ACCOUNT_PATH = '/auth/account';

interface Words {
  title: string;
  back: string;
  signIn: string;
  methods: string;
  methodsAbout: string;
  ownerKey: string;
  password: string;
  notSet: string;
  setPassword: string;
  changePassword: string;
  sessions: string;
  sessionsAbout: string;
  thisDevice: string;
  unknownDevice: string;
  lastActive(when: string): string;
  signOut: string;
  others: string;
  othersAbout: string;
  othersWarning: string;
  agents: string;
  agentsAbout: string;
  noAgents: string;
  can(scopes: string[]): string;
  connected(when: string): string;
  lastUsed(when: string): string;
  neverUsed: string;
  disconnect: string;
  disconnectWarning(name: string): string;
  done: Record<'session' | 'others' | 'agent', string>;
  scopes: Record<string, string>;
}

const EN: Words = {
  title: 'Account',
  back: '← Library',
  signIn: 'Sign in to see your account.',
  methods: 'Sign-in methods',
  methodsAbout: 'How you get into this account.',
  ownerKey: 'Owner key',
  password: 'Email and password',
  notSet: 'Not set',
  setPassword: 'Set password',
  changePassword: 'Change password',
  sessions: 'Sessions',
  sessionsAbout: 'Browsers and devices signed in now. Sign out any you do not recognise.',
  thisDevice: 'This device',
  unknownDevice: 'Unknown device',
  lastActive: (when) => `Active ${when}`,
  signOut: 'Sign out',
  others: 'Sign out all other sessions',
  othersAbout: 'This device stays signed in.',
  othersWarning: 'Every other browser and device will have to sign in again.',
  agents: 'Connected agents',
  agentsAbout: 'Agents and apps that can act on your behalf.',
  noAgents: 'No agent is connected.',
  can: (scopes) => `Can ${new Intl.ListFormat('en').format(scopes)}`,
  connected: (when) => `Connected ${when}`,
  lastUsed: (when) => `Last used ${when}`,
  neverUsed: 'Never used',
  disconnect: 'Disconnect',
  disconnectWarning: (name) => `${name} will lose access until you connect it again.`,
  done: { session: 'Session signed out.', others: 'Other sessions signed out.', agent: 'Agent disconnected.' },
  scopes: {
    'artifacts.read': 'read artifacts',
    'artifacts.write': 'change artifacts',
    comments: 'use comments',
    'share.read': 'see sharing',
  },
};

const ZH: Words = {
  title: '账号',
  back: '← 资料库',
  signIn: '登录后查看你的账号。',
  methods: '登录方式',
  methodsAbout: '进入这个账号的方式。',
  ownerKey: '所有者密钥',
  password: '邮箱和密码',
  notSet: '未设置',
  setPassword: '设置密码',
  changePassword: '修改密码',
  sessions: '会话',
  sessionsAbout: '当前已登录的浏览器和设备。不认识的请退出。',
  thisDevice: '当前设备',
  unknownDevice: '未知设备',
  lastActive: (when) => `${when}活跃`,
  signOut: '退出登录',
  others: '退出所有其他会话',
  othersAbout: '当前设备保持登录。',
  othersWarning: '其他浏览器和设备都需要重新登录。',
  agents: '已连接的 agent',
  agentsAbout: '可以代表你操作的 agent 和应用。',
  noAgents: '还没有连接任何 agent。',
  can: (scopes) => `可以${new Intl.ListFormat('zh-CN').format(scopes)}`,
  connected: (when) => `连接于${when}`,
  lastUsed: (when) => `上次使用：${when}`,
  neverUsed: '从未使用',
  disconnect: '断开连接',
  disconnectWarning: (name) => `${name} 将无法访问，直到你重新连接。`,
  done: { session: '会话已退出。', others: '其他会话已退出。', agent: '已断开 agent。' },
  scopes: {
    'artifacts.read': '读取 artifact',
    'artifacts.write': '修改 artifact',
    comments: '使用评论',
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

    const form = (action: string, label: string, about: string, id = '') =>
      `<form method="post" action="${ACCOUNT_PATH}"><input type="hidden" name="action" value="${action}">${id ? `<input type="hidden" name="id" value="${escapeHtml(id)}">` : ''}` +
      `<button type="submit" class="button secondary small" aria-label="${escapeHtml(about ? `${label}: ${about}` : label)}">${escapeHtml(label)}</button></form>`;
    // What cannot be undone from this page opens first and says what it does.
    const confirm = (label: string, warning: string, submit: string) =>
      `<details><summary class="button secondary small danger">${escapeHtml(label)}</summary><p>${escapeHtml(warning)}</p>${submit}</details>`;
    const row = (title: string, details: string[], action = '') =>
      `<li><div><strong>${title}</strong>${details.map((d) => `<span>${escapeHtml(d)}</span>`).join('')}</div>${action}</li>`;
    const section = (heading: string, about: string, rows: string[]) => `<h2>${escapeHtml(heading)}</h2><p>${escapeHtml(about)}</p><ul class="rows">${rows.join('')}</ul>`;

    const methods = new Set(identities.map((i) => i.provider));
    const canSetPassword = providerById(ctx.config, PASSWORD_PROVIDER, deps) !== undefined && user.email !== null && user.emailVerified;
    if (canSetPassword) methods.add(PASSWORD_PROVIDER);
    const methodName = (id: string) => (id === 'owner-key' ? w.ownerKey : id === PASSWORD_PROVIDER ? w.password : (providerById(ctx.config, id, deps)?.name ?? id));
    const methodRows = [...methods].map((m) => {
      if (m !== PASSWORD_PROVIDER || !canSetPassword) return row(escapeHtml(methodName(m)), []);
      const set = identities.some((i) => i.provider === PASSWORD_PROVIDER);
      return row(escapeHtml(w.password), set ? [] : [w.notSet], `<a class="button secondary small" href="/auth/password/set">${escapeHtml(set ? w.changePassword : w.setPassword)}</a>`);
    });

    // This device first, then the most recently active.
    const isCurrent = (s: SessionRecord) => s.idHash === me.session.idHash;
    const sessionRows = [...sessions.filter(isCurrent), ...sessions.filter((s) => !isCurrent(s))].map((s) => {
      const name = deviceName(s.userAgent) ?? w.unknownDevice;
      return row(
        `${escapeHtml(name)}${isCurrent(s) ? ` <em>${escapeHtml(w.thisDevice)}</em>` : ''}`,
        [w.lastActive(ago(s.seenAt, now, lang))],
        isCurrent(s) ? '' : form('session', w.signOut, name, s.idHash),
      );
    });
    if (sessions.length > 1) sessionRows.push(row(escapeHtml(w.others), [w.othersAbout], confirm(w.signOut, w.othersWarning, form('others', w.others, ''))));

    const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
    const agentRows = agents.map((t) => {
      const name = apps.get(t.id)?.clientName ?? t.label;
      const app = t.harness && plain(t.harness) !== plain(name) ? t.harness : null;
      return row(
        escapeHtml(name),
        [app, w.can(t.scopes.map((s) => w.scopes[s] ?? s)), `${w.connected(ago(t.createdAt, now, lang))} · ${t.usedAt ? w.lastUsed(ago(t.usedAt, now, lang)) : w.neverUsed}`].filter((d): d is string => !!d),
        confirm(w.disconnect, w.disconnectWarning(name), form('agent', w.disconnect, name, t.id)),
      );
    });

    const done = new URL(request.url).searchParams.get('done');
    const body =
      `<a class="back" href="/">${escapeHtml(w.back)}</a>` +
      `<h1>${escapeHtml(w.title)}</h1><p>${escapeHtml(user.email ? `${user.name} · ${user.email}` : user.name)}</p>` +
      (done === 'session' || done === 'others' || done === 'agent' ? `<p role="status">${escapeHtml(w.done[done])}</p>` : '') +
      section(w.methods, w.methodsAbout, methodRows) +
      section(w.sessions, w.sessionsAbout, sessionRows) +
      section(w.agents, w.agentsAbout, agentRows.length > 0 ? agentRows : [`<li><div><span>${escapeHtml(w.noAgents)}</span></div></li>`]);
    return htmlPage({ title: w.title, site: pageSite(ctx), body, lang, settings: true, ...(me.setCookie ? { headers: { 'set-cookie': me.setCookie } } : {}) });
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
    if (action !== 'session' && action !== 'others') throw httpError('invalid_argument', 'Unknown action.');
    const others = (await ctx.catalog.listSessions(me.userId)).filter((s) => s.idHash !== me.session.idHash);
    if (action === 'others') {
      await ctx.catalog.revokeOtherSessions(me.userId, me.session.idHash);
      await ctx.catalog.appendAudit({ actorKind: 'user', actorId: me.userId, action: 'auth.sessions_revoked', detail: { count: others.length, current: false } });
      return redirect(`${ACCOUNT_PATH}?done=others`, []);
    }
    // This browser signs out from the account menu, not from here.
    if (!others.some((s) => s.idHash === id)) throw httpError('not_found', 'No such session.');
    await ctx.catalog.revokeSession(id);
    await ctx.catalog.appendAudit({ actorKind: 'user', actorId: me.userId, action: 'auth.sessions_revoked', detail: { count: 1, current: false } });
    return redirect(`${ACCOUNT_PATH}?done=session`, []);
  });
}
