/**
 * Google sign-in for preview sites, which Google cannot call back (it takes no wildcard redirect address) and which
 * run unmerged code, so they get no credential of the main site. The main site (`OA_RELAY_TO`) signs the person in as
 * usual and answers a preview (`OA_RELAY_FROM`) with a sealed, one-time code; the preview redeems it server to server.
 * Only a verified address of `OA_OWNERS` is handed on. The main site never takes a code as a sign-in of its own.
 */

import { decryptString, encryptString, randomToken } from '../crypto.ts';
import { httpError, json, readJson, type BaseCtx, type Router } from '../http.ts';
import { useOnce } from '../plugins/kv.ts';
import { SignInError } from './errors.ts';
import { pkceChallenge, redirect } from './flow.ts';
import type { ExternalIdentity } from './provider.ts';
import { authenticate } from './session.ts';

const PURPOSE = 'oa-relay';
const CODE_TTL_SECONDS = 60;
const TOKEN = /^[A-Za-z0-9_-]{16,128}$/;

interface RelayCode {
  /** The preview origin it was made for. */
  aud: string;
  /** PKCE challenge of the browser that asked. */
  c: string;
  id: string;
  exp: number;
  email: string;
  sub: string;
  name: string;
}

/** Whether `origin` is one `OA_RELAY_TO` names: `{n}` stands for digits, everything else is literal. */
export function relayAllows(pattern: string, origin: string): boolean {
  const [before, after] = pattern.split('{n}') as [string, string];
  return origin.startsWith(before) && origin.endsWith(after) && /^\d+$/.test(origin.slice(before.length, origin.length - after.length));
}

export function relayRoutes<C extends BaseCtx>(router: Router<C>): void {
  router.get('/auth/relay', async (request, ctx) => {
    const { relayTo, owners, signingKeys } = ctx.config;
    const query = new URL(request.url).searchParams;
    const to = query.get('to') ?? '';
    const state = query.get('state') ?? '';
    const challenge = query.get('challenge') ?? '';
    if (!relayTo || !relayAllows(relayTo, to) || !TOKEN.test(state) || !TOKEN.test(challenge)) throw httpError('not_found', 'No such page.');
    const auth = await authenticate(request, ctx, { agents: false });
    if (auth.credential !== 'session' || auth.principal.kind !== 'user') {
      const here = `/auth/relay?${new URLSearchParams({ to, state, challenge })}`;
      return redirect(`/auth/sign-in?${new URLSearchParams({ return_to: here })}`);
    }
    const user = await ctx.catalog.getUser(auth.principal.id);
    if (!user?.email || !user.emailVerified || !owners.includes(user.email)) throw httpError('not_granted', 'Only an owner of this site can sign in to its previews.');
    const code: RelayCode = {
      aud: to,
      c: challenge,
      id: randomToken(16),
      exp: Math.floor(ctx.now().getTime() / 1000) + CODE_TTL_SECONDS,
      email: user.email,
      sub: user.id,
      name: user.name,
    };
    const sealed = await encryptString(JSON.stringify(code), signingKeys, PURPOSE);
    return redirect(`${to}/auth/google/callback?${new URLSearchParams({ code: sealed, state })}`);
  });

  // Server to server: no cookie counts, and the verifier never passes through a browser.
  router.post('/auth/relay/redeem', async (request, ctx) => {
    const { relayTo, signingKeys } = ctx.config;
    if (!relayTo) throw httpError('not_found', 'No such page.');
    const body = await readJson<{ code?: unknown; verifier?: unknown }>(request, 8192);
    const sealed = typeof body?.code === 'string' ? await decryptString(body.code, signingKeys, PURPOSE) : null;
    const code = sealed ? (JSON.parse(sealed) as RelayCode) : null;
    const ok =
      code &&
      typeof body.verifier === 'string' &&
      code.exp > Math.floor(ctx.now().getTime() / 1000) &&
      relayAllows(relayTo, code.aud) &&
      (await pkceChallenge(body.verifier)) === code.c &&
      (await useOnce(ctx.catalog.driver, `relay:${code.id}`, new Date(code.exp * 1000).toISOString()));
    if (!ok) throw httpError('not_granted', 'This code is not valid.');
    return json({ email: code.email, sub: code.sub, name: code.name });
  });
}

/** On a preview: where the Google button goes, with what the callback checks. */
export async function relayStart(ctx: BaseCtx, from: string): Promise<{ url: string; state: string; verifier: string }> {
  const state = randomToken(24);
  const verifier = randomToken(32);
  const url = `${from}/auth/relay?${new URLSearchParams({ to: ctx.config.appOrigin, state, challenge: await pkceChallenge(verifier) })}`;
  return { url, state, verifier };
}

/** On a preview: trades the code for who it is. */
export async function relayRedeem(from: string, code: string, verifier: string): Promise<ExternalIdentity> {
  const answer = await fetch(`${from}/auth/relay/redeem`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code, verifier }),
  });
  const who = answer.ok ? ((await answer.json()) as { email?: unknown; sub?: unknown; name?: unknown }) : null;
  if (typeof who?.email !== 'string' || typeof who.sub !== 'string') throw new SignInError('provider_error', `The main site refused the code (${answer.status})`);
  return {
    provider: 'google',
    subject: `relay:${who.sub}`,
    email: who.email,
    emailVerified: true,
    ...(typeof who.name === 'string' && who.name ? { name: who.name } : {}),
    siteAdmin: true,
  };
}
