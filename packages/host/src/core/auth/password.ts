/**
 * E-mail and password, for accounts that exist already. Nobody signs up with
 * it: a person who just signed in another way chooses a password at
 * `/auth/password/set`, for their own verified address, and that is also how a
 * forgotten one is replaced (no e-mail is sent). Hashing is Better Auth's
 * (salted scrypt); the accounts stay the host's own.
 */

import { sha256Hex } from '../crypto.ts';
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
/** Below the account's limit, so one address alone cannot pause someone's password. */
const ADDRESS_TRIES = 5;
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
      // Cloudflare sets this header itself. A host without it limits by account only.
      const address = request.headers.get('cf-connecting-ip');
      const addressHash = address ? await sha256Hex(address) : undefined;
      // Checked first: a refused address costs no hashing and uses none of the account's tries.
      if (addressHash && !(await ctx.catalog.takeAddressTry(addressHash, ADDRESS_TRIES, WINDOW_MS))) throw new SignInError('wrong_password');
      const user = email ? await ctx.catalog.findUserByEmail(email) : undefined;
      const stored = user?.emailVerified ? await ctx.catalog.takePasswordTry(user.id, TRIES, WINDOW_MS) : undefined;
      const { verifyPassword } = await hashing();
      decoy ??= hashPassword('no account has this password');
      const right = password.length <= PASSWORD_MAX && (await verifyPassword({ hash: stored ?? (await decoy), password }));
      if (!user || !stored || !right) throw new SignInError('wrong_password');
      await ctx.catalog.clearPasswordTries(user.id);
      // Only this try comes back: a right password must not forgive the address its wrong guesses at other accounts.
      if (addressHash) await ctx.catalog.returnAddressTry(addressHash);
      return { identity: { provider: PASSWORD_PROVIDER, subject: user.id }, returnTo: safeReturnTo(form.get('return_to'), ctx.config) };
    },
  };
}
