/**
 * Google sign-in through Better Auth, in its stateless mode: no database and no
 * second set of users or sessions. Better Auth only proves who the person is
 * (the OAuth round trip with PKCE); `accounts.ts` maps that identity to a user
 * and the host's own session is the only one the browser ever gets. Better
 * Auth's session and account cookies are dropped on the way out, and no Google
 * token is stored.
 *
 * The browser sees the host's own addresses: `/auth/google/start` and
 * `/auth/google/callback` (the redirect URI to register with Google).
 */

import type { AuthConfig, HostConfig } from '../types.ts';
import { SignInError } from './errors.ts';
import { callbackUrl } from './fetch.ts';
import { openFlow, redirect, sealFlow } from './flow.ts';
import type { ExternalIdentity, IdentityProvider } from './provider.ts';
import { relayRedeem, relayStart } from './relay.ts';

type BetterAuthConfig = Extract<AuthConfig, { kind: 'better-auth' }>;

export const GOOGLE_PROVIDER = 'google';
const BASE_PATH = '/auth/better-auth';

/**
 * The client id and secret a fork's preview sites are deployed with, so that the sign-in page shows the button without
 * any real credential. Such a preview signs in through the main site (`relay.ts`); without `OA_RELAY_FROM` the button
 * only refuses, and says where Google does work.
 */
export const PREVIEW_PLACEHOLDER = 'preview-placeholder';

/** The claims of Google's ID token that the host reads. */
interface GoogleProfile {
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  picture?: unknown;
}

const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : undefined);

export function betterAuthProvider(config: BetterAuthConfig): IdentityProvider {
  /** One instance per request: it keeps nothing, and `onProfile` belongs to that request alone. */
  async function instance(host: HostConfig, onProfile: (profile: GoogleProfile) => void) {
    // Loaded on first use: a host without this sign-in method never runs it.
    const { betterAuth } = await import('better-auth/minimal');
    return betterAuth({
      baseURL: host.appOrigin,
      basePath: BASE_PATH,
      secret: host.signingKeys[0]!,
      socialProviders: {
        google: {
          clientId: config.clientId,
          clientSecret: config.clientSecret,
          redirectURI: callbackUrl(host, GOOGLE_PROVIDER),
          prompt: 'select_account',
          mapProfileToUser: (profile: GoogleProfile) => {
            onProfile(profile);
            return {};
          },
        },
      },
      account: { storeStateStrategy: 'cookie' },
      telemetry: { enabled: false },
      logger: { level: 'error' },
    });
  }

  return {
    id: GOOGLE_PROVIDER,
    name: 'Google',

    async start(_request, ctx, returnTo) {
      if (config.clientId === PREVIEW_PLACEHOLDER) {
        const from = ctx.config.relayFrom;
        if (from) {
          const { url, state, verifier } = await relayStart(ctx, from);
          return redirect(url, [await sealFlow({ p: GOOGLE_PROVIDER, s: state, v: verifier, r: returnTo }, ctx.config, ctx.now())]);
        }
        const preview = new URL(ctx.config.appOrigin).hostname.startsWith('oh-preview-');
        throw new SignInError(preview ? 'preview_only' : 'unknown_provider');
      }
      const auth = await instance(ctx.config, () => {});
      const answer = await auth.api.signInSocial({ body: { provider: 'google', callbackURL: '/', disableRedirect: true }, asResponse: true });
      const body = (await answer.json().catch(() => null)) as { url?: unknown } | null;
      const url = text(body?.url);
      const state = url ? new URL(url).searchParams.get('state') : null;
      if (!url || !state) throw new SignInError('provider_error', `Better Auth gave no address (${answer.status})`);
      // Ours binds the round trip to this browser and carries `return_to`; Better Auth's carry its state and PKCE.
      return redirect(url, [await sealFlow({ p: GOOGLE_PROVIDER, s: state, r: returnTo }, ctx.config, ctx.now()), ...answer.headers.getSetCookie()]);
    },

    async finish(request, ctx) {
      const incoming = new URL(request.url);
      const flow = await openFlow(request, GOOGLE_PROVIDER, incoming.searchParams.get('state'), ctx.config, ctx.now());
      if (!flow) throw new SignInError('bad_state');
      const error = incoming.searchParams.get('error');
      if (error) throw new SignInError('cancelled', error);
      if (config.clientId === PREVIEW_PLACEHOLDER) {
        const code = incoming.searchParams.get('code');
        if (!ctx.config.relayFrom || !flow.v || !code) throw new SignInError('bad_state');
        return { identity: await relayRedeem(ctx.config.relayFrom, code, flow.v), returnTo: flow.r };
      }

      let profile: GoogleProfile | undefined;
      const auth = await instance(ctx.config, (p) => (profile = p));
      const url = `${ctx.config.appOrigin}${BASE_PATH}/callback/google${incoming.search}`;
      const answer = await auth.handler(new Request(url, { headers: request.headers }));
      const failure = new URL(answer.headers.get('location') ?? '/', ctx.config.appOrigin).searchParams.get('error');
      const subject = text(profile?.sub);
      if (failure || !subject) throw new SignInError('provider_error', `Better Auth: ${failure ?? answer.status}`);

      const email = text(profile!.email)?.includes('@') ? (profile!.email as string).trim().toLowerCase() : undefined;
      const name = text(profile!.name);
      const avatar = text(profile!.picture);
      const identity: ExternalIdentity = {
        provider: GOOGLE_PROVIDER,
        subject,
        ...(email ? { email, emailVerified: profile!.email_verified === true || profile!.email_verified === 'true' } : {}),
        ...(name ? { name } : {}),
        ...(avatar ? { avatar } : {}),
      };
      return { identity, returnTo: flow.r };
    },
  };
}
