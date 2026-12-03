/* Onboarding re-exports P2's one action wrapper, so both packages' actions are built on the
   same guard → zod → idempotency → audit path and there is only ever one of them to read.
   Not `"use server"`: it exports a class and a helper. */
export { Refused, guarded, guardedPublic, ok, refused, failed, invalid } from '@/lib/actions/auth/guard'
export type { GuardOptions, Handler } from '@/lib/actions/auth/guard'
