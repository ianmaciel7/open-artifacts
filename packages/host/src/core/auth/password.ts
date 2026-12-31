/**
 * E-mail and password, for accounts that exist already. Nobody signs up with
 * it: a person who just signed in another way chooses a password at
 * `/auth/password/set`, for their own verified address, and that is also how a
 * forgotten one is replaced (no e-mail is sent). Hashing is Better Auth's
 * (salted scrypt); the accounts stay the host's own.
 */

import { SignInError } from './errors.ts';
import { safeReturnTo } from './flow.ts';
import { readForm } from './owner-key.ts';
import type { IdentityProvider } from './provider.ts';

export const PASSWORD_PROVIDER = 'password';
export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
/** How long after signing in a person may set or replace their password. */
export const FRESH_SIGN_IN_MS = 10 * 60_000;
const TRIES = 10;
const WINDOW_MS = 15 * 60_000;

// Loaded on first use: a host without this sign-in method never runs it.
const hashing = () => import('better-auth/crypto');

export async function hashPassword(password: string): Promise<string> {
  return (await hashing()).hashPassword(password);
}

/** A hash nobody's password makes: checked when there is no account, so the answer takes as long. */
let decoy: Promise<string> | undefined;

export function passwordProvider(): IdentityProvider {
  return {
    id: PASSWORD_PROVIDER,
    name: 'Password',

    async finish(request, ctx) {
      const form = await readForm(request);
      const email = (form.get('email') ?? '').trim().toLowerCase();
      const password = form.get('password') ?? '';
      const user = email ? await ctx.catalog.findUserByEmail(email) : undefined;
      const stored = user?.emailVerified ? await ctx.catalog.takePasswordTry(user.id, TRIES, WINDOW_MS) : undefined;
      const { verifyPassword } = await hashing();
      decoy ??= hashPassword('no account has this password');
      const right = password.length <= PASSWORD_MAX && (await verifyPassword({ hash: stored ?? (await decoy), password }));
      if (!user || !stored || !right) throw new SignInError('wrong_password');
      await ctx.catalog.clearPasswordTries(user.id);
      return { identity: { provider: PASSWORD_PROVIDER, subject: user.id }, returnTo: safeReturnTo(form.get('return_to'), ctx.config) };
    },
  };
}
