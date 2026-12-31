/**
 * The sign-in routes on the app origin.
 *
 * | Route | |
 * |---|---|
 * | `GET /auth/sign-in?return_to=` | the sign-in page: one button per provider, the owner-key form (`&choose=1`: always the page) |
 * | `POST /auth/owner-key` | the owner-key form (an unknown route where the key is not offered: `offeredProviders`) |
 * | `POST /auth/password` | the e-mail and password form (a site with the password sign-in) |
 * | `GET`, `POST /auth/password/set` | choose or replace one's own password, just after signing in |
 * | `GET /auth/:provider/start?return_to=` | starts a redirect sign-in |
 * | `GET /auth/:provider/callback` | the provider's callback |
 * | `GET`, `POST /auth/account` | the person's account: sessions and connected agents (`account.ts`) |
 * | `GET /auth/relay`, `POST /auth/relay/redeem` | a preview's sign-in through this site (`OA_RELAY_TO`, `relay.ts`) |
 * | `POST /auth/sign-out` | ends the session (same origin only) |
 * | `GET /api/open-handoff.auth.me` | who is asking, the providers, the sign-in and sign-out addresses |
 * | `GET /api/open-handoff.auth.sessions` | the signed-in user's sessions |
 * | `POST /api/open-handoff.auth.sessions.revoke` | `{id}` ends one of them, `{all: true}` every one |
 *
 * A successful sign-in answers 303 to `return_to` (a same-origin path,
 * default `/`) with the session cookie; a script on the page adds the place the address named to it
 * (`return-place.ts`). A refused one shows the sign-in page
 * with the reason. Sign-ins (done or refused), sign-outs and revocations go
 * to the audit log.
 *
 * When the site has exactly one sign-in method and it is a redirect (one OAuth or OIDC provider, or one plugin's
 * `auth.signIn`), `GET /auth/sign-in` goes straight to it (303, `return_to` kept) for someone not signed in, unless
 * `choose=1`. A failed or refused sign-in never comes back through that redirect: the callback answers the page itself,
 * with the reason and a "try again" button, so a provider that keeps failing cannot loop.
 *
 * A plugin's sign-in with `auth.signIn.state: true` is bound to the browser by the host: `start` gets a random
 * `state` sealed in the flow cookie (as the OAuth providers' own), and the callback calls `finish` only when its
 * `state` query parameter matches that cookie (within the flow cookie's 10 minutes) and that state was not used before:
 * the first callback records it in the catalog (`useOnce`), so the same cookie and callback sent again never reach
 * `finish`, even from a copy of the cookie. The response clears the cookie as well. The built-in OAuth and OIDC
 * providers do not record their state: the provider's authorization code is single use, so a replayed callback fails
 * at the provider.
 */

import { httpError, isTopLevelNavigation, json, readJson, assertSameOrigin, parseCookies, sessionCookie, type BaseCtx, type Router } from '../http.ts';
import type { Principal } from '../types.ts';
import { ACCOUNT_PATH, accountRoutes } from './account.ts';
import { signInWith } from './accounts.ts';
import { SignInError, statusOfFailure, type SignInFailure } from './errors.ts';
import { clearFlow, openFlow, redirect, safeReturnTo, sealFlow } from './flow.ts';
import { randomToken } from '../crypto.ts';
import { accessLogoutUrl, CLOUDFLARE_ACCESS_PROVIDER } from './cloudflare-access.ts';
import { GOOGLE_PROVIDER } from './better-auth.ts';
import { OWNER_KEY_PROVIDER, readForm } from './owner-key.ts';
import { FRESH_SIGN_IN_MS, hashPassword, PASSWORD_MAX, PASSWORD_MIN, PASSWORD_PROVIDER } from './password.ts';
import { escapeHtml, htmlPage, pageLanguage, siteTitle, type PageLanguage } from './pages.ts';
import { providerById, providersOf, type ExternalIdentity, type IdentityProvider, type ProviderDeps } from './provider.ts';
import { relayRoutes } from './relay.ts';
import { KEEP_PLACE, KEEP_PLACE_SCRIPT } from './return-place.ts';
import { authenticate, clearSessionCookie, invalidBearer, startSession } from './session.ts';
import { siteUi } from '../plugins/hooks.ts';
import { pageSite } from '../site-identity.ts';
import { useOnce } from '../plugins/kv.ts';
import { DESKTOP_SIGN_IN_PATH, desktopAuthRoutes } from './desktop.ts';
import type { CloudSiteUi } from '@openhandoff/protocol';

export const SIGN_IN_PATH = '/auth/sign-in';
export const SIGN_OUT_PATH = '/auth/sign-out';
export const SET_PASSWORD_PATH = '/auth/password/set';
/** A plugin's sign-in provider id starts with it (`plugin:<id>`). */
export const PLUGIN_PROVIDER_PREFIX = 'plugin:';

/** A provider as `auth.me` lists it. */
export interface AuthProviderView {
  id: string;
  name: string;
  /** Where its button goes (the owner key: the sign-in page). */
  url: string;
}

/** What `auth.me` answers. */
export interface AuthMe {
  principal:
    | { kind: 'user'; id: string; name: string; email?: string; avatar?: string; siteRole: 'admin' | 'member' }
    | { kind: 'agent'; id: string; label: string; harness?: string; user: { id: string; name: string; email?: string } }
    | { kind: 'guest'; id: string; name: string; artifact: string }
    | { kind: 'anonymous' };
  providers: AuthProviderView[];
  signInUrl: string;
  signOutUrl: string;
  /** Where Open Handoff Desktop opens the system browser to hand a session back via PKCE + loopback. */
  desktopSignInUrl: string;
  /**
   * Behind Cloudflare Access only: the team's logout address. Signing out of the host leaves the Access session, so a
   * page offers this too (the same address `auth.sign_out` answers there).
   */
  accessLogoutUrl?: string;
  /** The site's plugins' links and brand, as the boots carry them (only when a plugin adds some). */
  site?: CloudSiteUi;
}

/** One session as `auth.sessions` lists it. */
export interface AuthSessionView {
  /** The session's stored id (a hash; not a credential). */
  id: string;
  createdAt: string;
  seenAt: string;
  expiresAt: string;
  userAgent: string | null;
  current: boolean;
}

// ---------------------------------------------------------------------------
// Words

interface Words {
  title: string;
  lead: string;
  continueWith(name: string): string;
  ownerKey: string;
  /** The summary that opens the owner-key form under the other buttons. */
  useOwnerKey: string;
  or: string;
  email: string;
  password: string;
  forgot: string;
  setTitle: string;
  setLead: (email: string) => string;
  newPassword: string;
  save: string;
  saved: string;
  tooShort: string;
  noEmail: string;
  signInFirst: string;
  yourName: string;
  signIn: string;
  signedInAs(name: string): string;
  continue: string;
  /** The one sign-in method's button after it failed. */
  tryAgainWith(name: string): string;
  none: string;
  /** Cloudflare Access: who signs people in, and how to leave. */
  access: string;
  accessSignedOut: string;
  accessLogout: string;
  failures: Record<SignInFailure, string>;
  /** A plugin's refusal: the host's words around the plugin's own sentence. */
  pluginRefused(sentence: string): string;
}

const EN: Words = {
  title: 'Sign in',
  lead: 'Sign in to open your artifacts and the ones shared with you.',
  continueWith: (name) => `Continue with ${name}`,
  ownerKey: 'Owner key',
  useOwnerKey: 'Use the owner key instead',
  or: 'or',
  email: 'Email',
  password: 'Password',
  forgot: 'Set or reset password',
  setTitle: 'Choose a password',
  setLead: (email) => `For ${email}. It replaces the one you had and signs out your other browsers.`,
  newPassword: `New password (at least ${PASSWORD_MIN} characters)`,
  save: 'Save password',
  saved: 'Password saved. You can now sign in with it.',
  tooShort: `Use ${PASSWORD_MIN} to ${PASSWORD_MAX} characters.`,
  noEmail: 'This account has no verified e-mail address, so it cannot have a password. Sign in with Google once.',
  signInFirst: 'To choose a password, first sign in another way (Google or the owner key).',
  yourName: 'Your name (optional)',
  signIn: 'Sign in',
  signedInAs: (name) => `You are signed in as ${name}.`,
  continue: 'Continue',
  tryAgainWith: (name) => `Try again with ${name}`,
  none: 'This site has no sign-in method. Its operator sets one with OA_AUTH.',
  access: 'This site signs people in through Cloudflare Access. Open the site’s address and sign in there.',
  accessSignedOut: 'You are signed out of this site, but Cloudflare Access keeps its own session: the next visit signs you in again. To sign out for good, sign out of Access.',
  accessLogout: 'Sign out of Cloudflare Access',
  failures: {
    disabled: 'This account is disabled. Ask the site’s admin.',
    not_invited: 'This site only lets invited people in, and this account is not invited. Ask the person who shared with you, or sign in with the address they invited.',
    wrong_key: 'That is not the owner key.',
    wrong_password: 'Wrong e-mail or password. After too many tries the password rests for 15 minutes; the other ways still work.',
    rate_limited: 'Too many wrong keys. Wait a moment, then try again.',
    bad_state: 'The sign-in took too long or was started elsewhere. Start again.',
    preview_only: 'This is a preview: Google sign-in only works on the main site.',
    cancelled: 'The sign-in was cancelled.',
    provider_error: 'The sign-in provider could not be reached or gave an unusable answer. Try again.',
    invalid_token: 'The sign-in provider’s answer could not be verified. Try again.',
    unknown_provider: 'There is no such sign-in method here.',
    plugin_refused: 'This site does not let this account in.',
  },
  pluginRefused: (sentence) => `This site does not let this account in. It says: ${sentence}`,
};

const ZH: Words = {
  title: '登录',
  lead: '登录后可以打开你的 artifact 和分享给你的 artifact。',
  continueWith: (name) => `使用 ${name} 继续`,
  ownerKey: '所有者密钥',
  useOwnerKey: '改用所有者密钥',
  or: '或',
  email: '邮箱',
  password: '密码',
  forgot: '设置或重置密码',
  setTitle: '设置密码',
  setLead: (email) => `用于 ${email}。它会替换原来的密码，并让你在其他浏览器上退出登录。`,
  newPassword: `新密码（至少 ${PASSWORD_MIN} 个字符）`,
  save: '保存密码',
  saved: '密码已保存，现在可以用它登录。',
  tooShort: `请使用 ${PASSWORD_MIN} 到 ${PASSWORD_MAX} 个字符。`,
  noEmail: '这个账号没有已验证的邮箱，不能设置密码。请先用 Google 登录一次。',
  signInFirst: '要设置密码，请先用其他方式登录（Google 或所有者密钥）。',
  yourName: '你的名字（可选）',
  signIn: '登录',
  signedInAs: (name) => `你已登录为 ${name}。`,
  continue: '继续',
  tryAgainWith: (name) => `再试一次（${name}）`,
  none: '这个站点没有配置登录方式。请站点管理员用 OA_AUTH 配置。',
  access: '这个站点通过 Cloudflare Access 登录。请打开站点地址，在那里登录。',
  accessSignedOut: '你已退出这个站点，但 Cloudflare Access 有自己的会话：下次访问会自动重新登录。要彻底退出，请退出 Access。',
  accessLogout: '退出 Cloudflare Access',
  failures: {
    disabled: '这个账号已被停用。请联系站点管理员。',
    not_invited: '这个站点只允许受邀的人加入，而这个账号没有受邀。请联系分享给你的人，或用对方邀请的邮箱登录。',
    wrong_key: '所有者密钥不对。',
    wrong_password: '邮箱或密码不对。尝试次数过多时，密码会暂停 15 分钟；其他登录方式仍然可用。',
    rate_limited: '错误次数太多。请稍等片刻再试。',
    bad_state: '登录超时，或者是在别处开始的。请重新开始。',
    preview_only: '这是预览站点：Google 登录只能在正式站点使用。',
    cancelled: '登录已取消。',
    provider_error: '无法连接登录服务，或它的回答无法使用。请再试一次。',
    invalid_token: '无法验证登录服务的回答。请再试一次。',
    unknown_provider: '这里没有这种登录方式。',
    plugin_refused: '这个站点不允许这个账号登录。',
  },
  pluginRefused: (sentence) => `这个站点不允许这个账号登录。原因：${sentence}`,
};

const wordsOf = (lang: PageLanguage): Words => (lang === 'zh' ? ZH : EN);

/** Google's "G", as its branding guidelines ask for on a sign-in button. */
const GOOGLE_MARK =
  '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';

/** Fills the owner-key field from `#key=` and drops the fragment from the address bar. */
const KEY_FRAGMENT_SCRIPT =
  "(function(){var m=/(?:^#|&)key=([^&]*)/.exec(location.hash);if(!m)return;var i=document.getElementById('key');" +
  "try{if(i){i.value=decodeURIComponent(m[1]);var d=i.closest('details');if(d)d.open=true;}}catch(e){}history.replaceState(null,'',location.pathname+location.search);})();";

// ---------------------------------------------------------------------------
// Pages

async function signInPage(request: Request, ctx: BaseCtx, deps: ProviderDeps, options: { returnTo: string; failure?: SignInError; principal?: Principal; headers?: Headers; lead?: string }): Promise<Response> {
  const lang = pageLanguage(request);
  const w = wordsOf(lang);
  const providers = offeredProviders(ctx, deps);
  const rt = encodeURIComponent(options.returnTo);
  const logoUrl = siteUi(ctx)?.brand?.logoUrl;
  const site = pageSite(ctx);
  const parts: string[] = [];
  if (logoUrl) parts.push(`<img class="brand" src="${escapeHtml(logoUrl)}" alt="" height="32">`);
  parts.push(`<h1>${escapeHtml(siteTitle(w.title, site.name))}</h1>`);
  if (options.failure) {
    const failure = options.failure;
    const text = failure.reason === 'plugin_refused' && failure.plugin ? w.pluginRefused(failure.plugin.sentence) : w.failures[failure.reason];
    parts.push(`<p class="error" role="alert">${escapeHtml(text)}</p>`);
  }
  else parts.push(`<p>${escapeHtml(options.lead ?? w.lead)}</p>`);
  if (options.principal?.kind === 'user') {
    parts.push(`<p>${escapeHtml(w.signedInAs(options.principal.name))}</p><a class="button secondary" ${KEEP_PLACE} href="${escapeHtml(options.returnTo)}">${escapeHtml(w.continue)}</a>`);
  }
  const redirects = providers.filter((p) => p.id !== OWNER_KEY_PROVIDER && p.start);
  // A plugin's sign-in button (`auth.signIn`): its label as the plugin wrote it.
  const pluginButtons = ctx.plugins?.signInButtons() ?? [];
  // After a failure, the only way in says so: the page is where a failed straight-to-provider sign-in lands.
  const only = options.failure && soleRedirect(ctx, deps) !== null;
  // Not on the page that asks someone to sign in first so as to choose a password.
  const password = providers.some((p) => p.id === PASSWORD_PROVIDER) && options.returnTo !== SET_PASSWORD_PATH;
  if (password) {
    parts.push(
      `<form method="post" action="/auth/password">` +
        `<input type="hidden" ${KEEP_PLACE} name="return_to" value="${escapeHtml(options.returnTo)}">` +
        `<label for="email">${escapeHtml(w.email)}</label><input id="email" name="email" type="email" autocomplete="username" required>` +
        `<label for="password">${escapeHtml(w.password)}</label><input id="password" name="password" type="password" autocomplete="current-password" maxlength="${PASSWORD_MAX}" required>` +
        `<button type="submit">${escapeHtml(w.signIn)}</button></form>` +
        `<p class="aside"><a href="${SET_PASSWORD_PATH}">${escapeHtml(w.forgot)}</a></p>`,
    );
    // The other ways in sit below the form.
    if (redirects.length + pluginButtons.length > 0) parts.push(`<p class="or">${escapeHtml(w.or)}</p>`);
  }
  for (const provider of redirects) {
    const google = provider.id === GOOGLE_PROVIDER || provider.id === 'oidc:google';
    parts.push(`<a class="button${google ? ' google' : ''}" ${KEEP_PLACE} href="/auth/${escapeHtml(encodeURIComponent(provider.id))}/start?return_to=${escapeHtml(rt)}">${google ? GOOGLE_MARK : ''}${escapeHtml(only ? w.tryAgainWith(provider.name) : w.continueWith(provider.name))}</a>`);
  }
  for (const button of pluginButtons) {
    parts.push(`<a class="button" ${KEEP_PLACE} href="/auth/${escapeHtml(encodeURIComponent(button.id))}/start?return_to=${escapeHtml(rt)}">${escapeHtml(only ? w.tryAgainWith(button.label) : button.label)}</a>`);
  }
  const ownerKey = providers.some((p) => p.id === OWNER_KEY_PROVIDER);
  if (ownerKey) {
    // With another way in, the key is the fallback: folded away, and open again after a wrong key.
    const folded = redirects.length + pluginButtons.length > 0 || password;
    const open = options.failure?.reason === 'wrong_key' || options.failure?.reason === 'rate_limited';
    const form =
      `<form method="post" action="/auth/owner-key">` +
        `<input type="hidden" ${KEEP_PLACE} name="return_to" value="${escapeHtml(options.returnTo)}">` +
        `<label for="key">${escapeHtml(w.ownerKey)}</label><input id="key" name="key" type="password" autocomplete="current-password" required>` +
        `<label for="name">${escapeHtml(w.yourName)}</label><input id="name" name="name" type="text" autocomplete="name" maxlength="80">` +
        `<button type="submit">${escapeHtml(w.signIn)}</button></form>`;
    parts.push(folded ? `<details${open ? ' open' : ''}><summary>${escapeHtml(w.useOwnerKey)}</summary>${form}</details>` : form);
  }
  if (providers.some((p) => p.id === CLOUDFLARE_ACCESS_PROVIDER) && options.principal?.kind !== 'user') {
    parts.push(`<p>${escapeHtml(w.access)}</p><a class="button" ${KEEP_PLACE} href="${escapeHtml(options.returnTo)}">${escapeHtml(w.continue)}</a>`);
  }
  if (providers.length === 0 && pluginButtons.length === 0 && !ctx.plugins?.hasAuthenticate) parts.push(`<p>${escapeHtml(w.none)}</p>`);
  // The address bar's fragment belongs to `return_to` here and at a start that failed (the redirect to it carried the
  // fragment along). Elsewhere it does not: a callback's is the provider's, a refused visit's is that page's own.
  const keepsPlace = /^\/auth\/(sign-in|[^/]+\/start)$/.test(new URL(request.url).pathname);
  const headers = new Headers(options.headers);
  if (options.failure?.reason === 'rate_limited' && options.failure.retryAfter) headers.set('retry-after', String(options.failure.retryAfter));
  return htmlPage({
    title: w.title,
    site,
    body: parts.join(''),
    lang,
    status: options.failure ? statusOfFailure(options.failure.reason) : 200,
    scripts: [...(keepsPlace ? [KEEP_PLACE_SCRIPT] : []), ...(ownerKey ? [KEY_FRAGMENT_SCRIPT] : [])],
    headers,
  });
}

/**
 * The providers a person is offered. The owner key is left out, and its route refused, unless `OA_OWNER_KEY_SIGNIN`
 * turns it on, but only where an owner has another way in: `OA_OWNERS` names one and a provider or plugin can prove
 * the address (a password cannot, it is first chosen signed in). Elsewhere the key stays, so nobody is locked out.
 */
export function offeredProviders(ctx: BaseCtx, deps: ProviderDeps = {}): IdentityProvider[] {
  const providers = providersOf(ctx.config, deps);
  const another =
    providers.some((p) => p.id !== OWNER_KEY_PROVIDER && p.id !== PASSWORD_PROVIDER) || (ctx.plugins?.signInButtons().length ?? 0) > 0;
  if (ctx.config.ownerKeySignIn || ctx.config.owners.length === 0 || !another) return providers;
  return providers.filter((p) => p.id !== OWNER_KEY_PROVIDER);
}

/**
 * The site's one sign-in method when it has exactly one and it is a redirect (an OAuth or OIDC provider, or a plugin's
 * `auth.signIn`): its id, else null. The owner key and Cloudflare Access are not redirects; a plugin's
 * `auth.authenticate` is no button, so it does not count.
 */
export function soleRedirect(ctx: BaseCtx, deps: ProviderDeps = {}): string | null {
  const providers = offeredProviders(ctx, deps);
  const buttons = ctx.plugins?.signInButtons() ?? [];
  if (providers.length + buttons.length !== 1) return null;
  if (buttons.length === 1) return buttons[0]!.id;
  const provider = providers[0]!;
  return provider.id !== OWNER_KEY_PROVIDER && provider.id !== CLOUDFLARE_ACCESS_PROVIDER && provider.start ? provider.id : null;
}

/**
 * The answer to a request a plugin's `auth.authenticate` named someone on whom signing in was refused (the signup
 * rule, a plugin's `auth.identity`), or null to let the request go on as anonymous: a page visit (`GET` of `/`,
 * `/a/…`, `/s/…`) gets the sign-in page saying why, an `/api/` request a 401 `sign_in_refused` with the reason code
 * and the same sentence. The sign-in pages themselves (`/auth/…`) and the built files are not stopped, so another
 * sign-in method still works.
 */
export function signInRefusedAnswer(request: Request, ctx: BaseCtx, refusal: { reason: SignInFailure; sentence?: string; error: SignInError }, deps: ProviderDeps = {}): Promise<Response> | Response | null {
  const pathname = new URL(request.url).pathname;
  if (pathname.startsWith('/api/')) {
    const message = refusal.reason === 'plugin_refused' && refusal.sentence !== undefined ? EN.pluginRefused(refusal.sentence) : EN.failures[refusal.reason];
    return json({ code: 'sign_in_refused', reason: refusal.reason, message }, { status: 401, headers: { 'cache-control': 'no-store' } });
  }
  if ((request.method === 'GET' || request.method === 'HEAD') && (pathname === '/' || /^\/(a|s)(\/|$)/.test(pathname))) {
    return signInPage(request, ctx, deps, { returnTo: '/', failure: refusal.error });
  }
  return null;
}

// ---------------------------------------------------------------------------
// Routes

function meView(principal: Principal): AuthMe['principal'] {
  switch (principal.kind) {
    case 'user':
      return { kind: 'user', id: principal.id, name: principal.name, ...(principal.email ? { email: principal.email } : {}), ...(principal.avatar ? { avatar: principal.avatar } : {}), siteRole: principal.siteRole };
    case 'agent':
      return {
        kind: 'agent',
        id: principal.id,
        label: principal.label,
        ...(principal.harness ? { harness: principal.harness } : {}),
        user: { id: principal.user.id, name: principal.user.name, ...(principal.user.email ? { email: principal.user.email } : {}) },
      };
    case 'guest':
      return { kind: 'guest', id: principal.id, name: principal.name, artifact: principal.artifact };
    default:
      return { kind: 'anonymous' };
  }
}

/** A 401 JSON answer for a request with a Bearer token that does not work. */
/**
 * Refuses a sign-in step that is not a top-level navigation (`not_granted`, 403). Starting one sets the flow cookie and
 * finishing one sets the session cookie: an `<img>`, a `fetch` or a frame from another page (an artifact's page on the
 * same site, say) may do neither. A same-site navigation cannot be refused here, since a provider may live on the
 * same domain; the flow cookie ties the callback to the browser that started it.
 */
function assertNavigation(request: Request): void {
  if (!isTopLevelNavigation(request)) throw httpError('not_granted', 'A sign-in starts and finishes in a visit to the page, not in an image, a fetch or a frame.', { status: 403 });
}

function bearerRefused(): Response {
  const { error, challenge } = invalidBearer();
  return json(error.toJSON(), { status: 401, headers: { 'www-authenticate': challenge } });
}

/** Registers the sign-in routes; `deps` reaches the providers (tests stub `fetch`). */
export function authRoutes<C extends BaseCtx>(router: Router<C>, deps: ProviderDeps = {}): Router<C> {
  /** Completes a sign-in: account, session, audit, redirect. */
  async function complete(request: Request, ctx: BaseCtx, identity: ExternalIdentity, returnTo: string, extraCookies: string[]): Promise<Response> {
    const user = await signInWith(identity, ctx);
    const cookie = await startSession(user, request, ctx, identity);
    await ctx.catalog.appendAudit({ actorKind: 'user', actorId: user.id, action: 'auth.sign_in', detail: { provider: identity.provider } });
    return redirect(returnTo, [...extraCookies, cookie]);
  }

  async function refused(request: Request, ctx: BaseCtx, provider: string, error: unknown, returnTo: string, extraCookies: string[]): Promise<Response> {
    if (!(error instanceof SignInError)) throw error;
    ctx.log(`sign-in refused (${provider}): ${error.message}`);
    await ctx.catalog.appendAudit({
      actorKind: 'anonymous',
      action: provider === OWNER_KEY_PROVIDER && (error.reason === 'wrong_key' || error.reason === 'rate_limited') ? 'auth.owner_key_failed' : 'auth.sign_in_refused',
      detail: { provider, reason: error.reason, ...(error.plugin ? { plugin: error.plugin.id } : {}) },
    });
    const headers = new Headers();
    for (const cookie of extraCookies) headers.append('set-cookie', cookie);
    return signInPage(request, ctx, deps, { returnTo, failure: error, headers });
  }

  router.get(SIGN_IN_PATH, async (request, ctx) => {
    const query = new URL(request.url).searchParams;
    const returnTo = safeReturnTo(query.get('return_to'), ctx.config);
    const auth = await authenticate(request, ctx);
    // One way in, and it is a redirect: go there (someone signed in still sees the page, and `choose=1` asks for it).
    const sole = auth.principal.kind === 'user' || query.get('choose') === '1' ? null : soleRedirect(ctx, deps);
    if (sole) {
      const headers = new Headers({ location: `/auth/${encodeURIComponent(sole)}/start?return_to=${encodeURIComponent(returnTo)}`, 'cache-control': 'no-store' });
      if (auth.setCookie) headers.append('set-cookie', auth.setCookie);
      return new Response(null, { status: 303, headers });
    }
    return signInPage(request, ctx, deps, { returnTo, principal: auth.principal });
  });

  router.post('/auth/owner-key', async (request, ctx) => {
    const provider = offeredProviders(ctx, deps).find((p) => p.id === OWNER_KEY_PROVIDER);
    // A site without the owner-key sign-in has no such route.
    if (!provider?.finish) throw httpError('not_found', `No route for POST ${new URL(request.url).pathname}.`);
    assertSameOrigin(request, ctx.config);
    // Read the form once here so a refusal can still return to `return_to`.
    const body = await request.clone().text().catch(() => '');
    const returnTo = safeReturnTo(new URLSearchParams(body).get('return_to'), ctx.config);
    try {
      const { identity, returnTo: target } = await provider.finish(request, ctx);
      return await complete(request, ctx, identity, target, []);
    } catch (error) {
      return refused(request, ctx, OWNER_KEY_PROVIDER, error, returnTo, []);
    }
  });

  router.post('/auth/password', async (request, ctx) => {
    const provider = providerById(ctx.config, PASSWORD_PROVIDER, deps);
    if (!provider?.finish) throw httpError('not_found', `No route for POST ${new URL(request.url).pathname}.`);
    assertSameOrigin(request, ctx.config);
    const body = await request.clone().text().catch(() => '');
    const returnTo = safeReturnTo(new URLSearchParams(body).get('return_to'), ctx.config);
    try {
      const { identity, returnTo: target } = await provider.finish(request, ctx);
      return await complete(request, ctx, identity, target, []);
    } catch (error) {
      return refused(request, ctx, PASSWORD_PROVIDER, error, returnTo, []);
    }
  });

  /**
   * Choosing or replacing the password: the person's own session, made moments ago (an old one left open somewhere
   * cannot set it), and a verified address to sign in with.
   */
  async function setPassword(request: Request, ctx: BaseCtx): Promise<Response> {
    if (!providerById(ctx.config, PASSWORD_PROVIDER, deps)) throw httpError('not_found', `No route for ${new URL(request.url).pathname}.`);
    if (request.method === 'POST') assertSameOrigin(request, ctx.config);
    const lang = pageLanguage(request);
    const w = wordsOf(lang);
    const auth = await authenticate(request, ctx);
    const token = parseCookies(request.headers.get('cookie'))[sessionCookie(ctx.config).name];
    const session = token ? (await ctx.catalog.findSessionUser(token))?.session : undefined;
    const fresh = session && ctx.now().getTime() - Date.parse(session.createdAt) < FRESH_SIGN_IN_MS;
    if (auth.credential !== 'session' || auth.principal.kind !== 'user' || !fresh) {
      return signInPage(request, ctx, deps, { returnTo: SET_PASSWORD_PATH, lead: w.signInFirst });
    }
    const user = (await ctx.catalog.getUser(auth.principal.id))!;
    const page = (body: string, status = 200) => htmlPage({ title: w.setTitle, site: pageSite(ctx), body: `<h1>${escapeHtml(w.setTitle)}</h1>${body}`, lang, status });
    if (!user.email || !user.emailVerified) return page(`<p>${escapeHtml(w.noEmail)}</p>`, 403);
    const form = (note: string) =>
      `${note}<form method="post" action="${SET_PASSWORD_PATH}">` +
      // For the browser's password manager: which account the new password belongs to.
      `<input type="email" autocomplete="username" value="${escapeHtml(user.email!)}" readonly hidden>` +
      `<label for="password">${escapeHtml(w.newPassword)}</label><input id="password" name="password" type="password" autocomplete="new-password" minlength="${PASSWORD_MIN}" maxlength="${PASSWORD_MAX}" required>` +
      `<button type="submit">${escapeHtml(w.save)}</button></form>`;
    if (request.method !== 'POST') return page(form(`<p>${escapeHtml(w.setLead(user.email))}</p>`));
    const password = (await readForm(request)).get('password') ?? '';
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) return page(form(`<p class="error" role="alert">${escapeHtml(w.tooShort)}</p>`), 400);
    await ctx.catalog.setPassword(user.id, await hashPassword(password));
    await ctx.catalog.linkIdentity(PASSWORD_PROVIDER, user.id, user.id);
    await ctx.catalog.revokeOtherSessions(user.id, session.idHash);
    await ctx.catalog.appendAudit({ actorKind: 'user', actorId: user.id, action: 'auth.password_set' });
    return page(`<p>${escapeHtml(w.saved)}</p><a class="button" href="/">${escapeHtml(w.continue)}</a>`);
  }
  router.get(SET_PASSWORD_PATH, setPassword);
  router.post(SET_PASSWORD_PATH, setPassword);

  relayRoutes(router);

  router.get('/auth/:provider/start', async (request, ctx) => {
    assertNavigation(request);
    const returnTo = safeReturnTo(new URL(request.url).searchParams.get('return_to'), ctx.config);
    if (ctx.params.provider!.startsWith(PLUGIN_PROVIDER_PREFIX)) {
      const id = ctx.params.provider!;
      if (!ctx.plugins) return refused(request, ctx, id, new SignInError('unknown_provider'), returnTo, []);
      try {
        const callbackUrl = `${ctx.config.appOrigin}/auth/${id}/callback`;
        if (!ctx.plugins.signInUsesState(id)) return await ctx.plugins.startSignIn(id, request, returnTo, callbackUrl);
        // The host binds the round trip to this browser: the state goes to the plugin and into the flow cookie.
        const state = randomToken(24);
        const cookie = await sealFlow({ p: id, s: state, r: returnTo }, ctx.config, ctx.now());
        const answer = await ctx.plugins.startSignIn(id, request, returnTo, callbackUrl, state);
        const headers = new Headers(answer.headers);
        headers.append('set-cookie', cookie);
        return new Response(answer.body, { status: answer.status, statusText: answer.statusText, headers });
      } catch (error) {
        return refused(request, ctx, id, error, returnTo, []);
      }
    }
    const provider = providerById(ctx.config, ctx.params.provider!, deps);
    if (!provider?.start) return refused(request, ctx, ctx.params.provider!, new SignInError('unknown_provider'), returnTo, []);
    try {
      return await provider.start(request, ctx, returnTo);
    } catch (error) {
      return refused(request, ctx, provider.id, error, returnTo, []);
    }
  });

  router.get('/auth/:provider/callback', async (request, ctx) => {
    assertNavigation(request);
    const clear = [clearFlow(ctx.config)];
    if (ctx.params.provider!.startsWith(PLUGIN_PROVIDER_PREFIX)) {
      const id = ctx.params.provider!;
      if (!ctx.plugins) return refused(request, ctx, id, new SignInError('unknown_provider'), '/', clear);
      try {
        let state: string | undefined;
        let flowReturnTo = '/';
        if (ctx.plugins.signInUsesState(id)) {
          // `finish` runs only for the browser that started this sign-in, once, within the flow's time.
          const flow = await openFlow(request, id, new URL(request.url).searchParams.get('state'), ctx.config, ctx.now());
          if (!flow) throw new SignInError('bad_state', `${id}: the callback's state does not match a sign-in started in this browser`);
          // Recorded before `finish` runs, so two callbacks racing with the same state cannot both reach it.
          if (!(await useOnce(ctx.catalog.driver, `sign-in:${id}:${flow.s}`, new Date(flow.exp * 1000).toISOString()))) {
            throw new SignInError('bad_state', `${id}: the callback's state was used already`);
          }
          state = flow.s;
          flowReturnTo = flow.r;
        }
        const { identity, provider, returnTo } = await ctx.plugins.finishSignIn(id, request, state);
        return await complete(request, ctx, { ...identity, provider }, safeReturnTo(returnTo ?? flowReturnTo, ctx.config), clear);
      } catch (error) {
        return refused(request, ctx, id, error, '/', clear);
      }
    }
    const provider = providerById(ctx.config, ctx.params.provider!, deps);
    // Not the owner key, which finishes from a posted form, nor a method that never leaves the site.
    if (!provider?.finish || !provider.start || provider.id === OWNER_KEY_PROVIDER) return refused(request, ctx, ctx.params.provider!, new SignInError('unknown_provider'), '/', clear);
    try {
      const { identity, returnTo } = await provider.finish(request, ctx);
      return await complete(request, ctx, identity, returnTo, clear);
    } catch (error) {
      return refused(request, ctx, provider.id, error, '/', clear);
    }
  });

  router.post(SIGN_OUT_PATH, async (request, ctx) => {
    assertSameOrigin(request, ctx.config);
    const auth = await authenticate(request, ctx);
    const headers = new Headers({ 'set-cookie': clearSessionCookie(ctx.config) });
    let pluginSignOut: string | null = null;
    if (auth.credential === 'session' && auth.principal.kind === 'user' && auth.sessionId) {
      await ctx.catalog.revokeSession(auth.sessionId);
      await ctx.catalog.appendAudit({ actorKind: 'user', actorId: auth.principal.id, action: 'auth.sign_out' });
      // After the session is gone: where a plugin wants the person to go next (to end its own session too).
      if (ctx.plugins) pluginSignOut = await ctx.plugins.signOutUrl(auth.principal);
    }
    const wantsPage = (request.headers.get('accept') ?? '').includes('text/html') || (request.headers.get('content-type') ?? '').includes('application/x-www-form-urlencoded');
    if (pluginSignOut) {
      if (!wantsPage) return json({ signedOut: true, signOutUrl: pluginSignOut }, { headers });
      return redirect(pluginSignOut, [clearSessionCookie(ctx.config)]);
    }
    // Behind Cloudflare Access the host's cookie is not the whole session: say so, and where Access's ends.
    const access = ctx.config.auth.find((auth) => auth.kind === 'cloudflare-access');
    if (access) {
      const logoutUrl = accessLogoutUrl(access);
      if (!wantsPage) return json({ signedOut: true, accessLogoutUrl: logoutUrl }, { headers });
      const lang = pageLanguage(request);
      const w = wordsOf(lang);
      return htmlPage({
        title: w.title,
        site: pageSite(ctx),
        body: `<h1>${escapeHtml(w.title)}</h1><p>${escapeHtml(w.accessSignedOut)}</p><a class="button" href="${escapeHtml(logoutUrl)}">${escapeHtml(w.accessLogout)}</a>`,
        lang,
        headers,
      });
    }
    if (wantsPage) {
      const body = await request.text().catch(() => '');
      return redirect(safeReturnTo(new URLSearchParams(body).get('return_to') ?? SIGN_IN_PATH, ctx.config), [clearSessionCookie(ctx.config)]);
    }
    return json({ signedOut: true }, { headers });
  });

  router.get('/api/open-handoff.auth.me', async (request, ctx) => {
    const auth = await authenticate(request, ctx);
    if (auth.invalid.includes('bearer')) return bearerRefused();
    const me: AuthMe = {
      principal: meView(auth.principal),
      providers: offeredProviders(ctx, deps).map((p) => ({
        id: p.id,
        name: p.name,
        url: p.id === OWNER_KEY_PROVIDER || !p.start ? `${ctx.config.appOrigin}${SIGN_IN_PATH}` : `${ctx.config.appOrigin}/auth/${p.id}/start`,
      })),
      signInUrl: `${ctx.config.appOrigin}${SIGN_IN_PATH}`,
      signOutUrl: `${ctx.config.appOrigin}${SIGN_OUT_PATH}`,
      desktopSignInUrl: `${ctx.config.appOrigin}${DESKTOP_SIGN_IN_PATH}`,
    };
    if (ctx.plugins) {
      for (const button of ctx.plugins.signInButtons()) me.providers.push({ id: button.id, name: button.label, url: `${ctx.config.appOrigin}/auth/${button.id}/start` });
      const site = siteUi(ctx);
      if (site) me.site = site;
    }
    const access = ctx.config.auth.find((auth) => auth.kind === 'cloudflare-access');
    if (access) me.accessLogoutUrl = accessLogoutUrl(access);
    const headers = new Headers();
    if (auth.setCookie) headers.append('set-cookie', auth.setCookie);
    else if (auth.invalid.includes('session')) headers.append('set-cookie', clearSessionCookie(ctx.config));
    return json(me, { headers });
  });

  /** The signed-in user (by session) of a request, or a thrown 401. */
  async function sessionUser(request: Request, ctx: BaseCtx): Promise<{ userId: string; sessionId: string }> {
    const auth = await authenticate(request, ctx);
    if (auth.principal.kind !== 'user' || !auth.sessionId) throw httpError('unauthorized', 'Sign in to see your sessions.', { status: 401 });
    return { userId: auth.principal.id, sessionId: auth.sessionId };
  }

  router.get('/api/open-handoff.auth.sessions', async (request, ctx) => {
    const { userId, sessionId } = await sessionUser(request, ctx);
    const sessions: AuthSessionView[] = (await ctx.catalog.listSessions(userId)).map((s) => ({
      id: s.idHash,
      createdAt: s.createdAt,
      seenAt: s.seenAt,
      expiresAt: s.expiresAt,
      userAgent: s.userAgent,
      current: s.idHash === sessionId,
    }));
    return json({ sessions });
  });

  router.post('/api/open-handoff.auth.sessions.revoke', async (request, ctx) => {
    assertSameOrigin(request, ctx.config);
    const { userId, sessionId } = await sessionUser(request, ctx);
    const body = await readJson<{ id?: unknown; all?: unknown }>(request);
    const mine = await ctx.catalog.listSessions(userId);
    let ended: string[];
    if (body.all === true) {
      ended = mine.map((s) => s.idHash);
      await ctx.catalog.revokeUserSessions(userId);
    } else if (typeof body.id === 'string') {
      if (!mine.some((s) => s.idHash === body.id)) throw httpError('not_found', 'No such session.');
      await ctx.catalog.revokeSession(body.id);
      ended = [body.id];
    } else {
      throw httpError('invalid_argument', 'Send {"id": "<session id>"} or {"all": true}.');
    }
    await ctx.catalog.appendAudit({ actorKind: 'user', actorId: userId, action: 'auth.sessions_revoked', detail: { count: ended.length, current: ended.includes(sessionId) } });
    const headers = new Headers();
    if (ended.includes(sessionId)) headers.append('set-cookie', clearSessionCookie(ctx.config));
    return json({ revoked: ended.length }, { headers });
  });

  accountRoutes(router, deps, (request, ctx, lead) => signInPage(request, ctx, deps, { returnTo: ACCOUNT_PATH, lead }));
  desktopAuthRoutes(router, SIGN_IN_PATH);

  return router;
}
