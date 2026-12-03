/* WHERE A FREE-MAIL ADDRESS MAY BECOME AN ACCOUNT (DECISIONS-SPEC D9; decisions/solo.md §3.4;
   risk 15).

   `databaseHooks.user.create.before` (lib/auth/server.ts) refuses a consumer mailbox for every
   path into `auth.user` — a script included — because a free-mail address proves nothing about
   a company (08 §2.1). Two honest admission bases do not ask it to: a PERSON applying for a
   personal account (the address is theirs; identity arrives at T1), and a company without a
   domain of its own applying on the REGISTRY path (the proof is the registry and the person's
   identity, never the address). So the hook stays closed, and opens only inside this scope:

     withFreeMailAllowed('personal_email' | 'representative_check' | 'invitation_domainless', fn)

   which exactly two server actions enter: `signUpAction` for those two bases, and the new-account
   branch of `acceptInvitationAction` when the inviting organisation has no proven domain. HTTP
   `/sign-up/email` stays closed (SEC-002), so no request reaches the hook except through them.

   An `AsyncLocalStorage`, not a module variable: the allowance belongs to ONE request's async
   chain, and a concurrent request — another sign-up on the same server — never sees it
   (tests/actions/auth/free-mail-scope.test.ts). Server-only: never imported by a client file. */
import { AsyncLocalStorage } from 'node:async_hooks'

export const FREE_MAIL_REASONS = ['personal_email', 'representative_check', 'invitation_domainless'] as const
export type FreeMailReason = (typeof FREE_MAIL_REASONS)[number]

const scope = new AsyncLocalStorage<{ reason: FreeMailReason }>()

/** Run `fn` with free-mail account creation allowed, for `reason`. */
export function withFreeMailAllowed<T>(reason: FreeMailReason, fn: () => Promise<T>): Promise<T> {
  return scope.run({ reason }, fn)
}

/** True inside `withFreeMailAllowed`; false everywhere else. */
export function freeMailAllowed(): boolean {
  return scope.getStore() !== undefined
}

/** Why free mail is allowed here, for the hook's log line; null outside the scope. */
export function freeMailReason(): FreeMailReason | null {
  return scope.getStore()?.reason ?? null
}
