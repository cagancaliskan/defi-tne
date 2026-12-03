/* Is this reset link still good? (W4 A4 hand-off H-12, B1-S N-6; optional.)

   `/reset/[token]` drew the new-password form for any token and refused only after the person had
   typed a password twice. `resetTokenState(token)` lets the page ask first, and answer an old link
   before anyone types: `live` draws the form, `expired` the expired card.

   It answers those two words and NOTHING else, on purpose (no account enumeration):
     · an unknown token, a spent one and an expired one are all `expired` — the page cannot tell
       "no such account" from "old link", and neither can anyone probing it;
     · it never names, counts or returns the account a token belongs to.

   The rule is Better Auth's own, so the page and the reset agree: the token is the row
   `reset-password:<token>` in `auth.verification` (stored as sent — the identifier is not hashed
   in this app), the latest such row counts, and it is good until `expires_at` on the WALL clock
   (better-auth `resetPassword` compares with `new Date()`, not the business clock; lib/auth/mfa.ts
   reads its challenges the same way). Read as app_auth: the table is Better Auth's.

   A read that fails answers `live`: the page then draws today's form, and the reset itself
   still refuses a bad token. Failing to `expired` would hide the form from a good link. */
import { SystemClock } from '@/lib/clock'
import { log } from '@/lib/log'

export type ResetTokenState = 'live' | 'expired'

/** Better Auth mints the token with `generateId(24)`; anything outside this shape was never one. */
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{8,128}$/

export async function resetTokenState(token: string): Promise<ResetTokenState> {
  if (!TOKEN_SHAPE.test(token)) return 'expired'
  try {
    const { authSql } = await import('@/lib/db/client')
    const now = new SystemClock().iso()
    const found = await authSql()<{ live: boolean }[]>`
      select (expires_at > ${now}::timestamptz) as live
        from auth.verification
       where identifier = ${`reset-password:${token}`}
       order by created_at desc
       limit 1`
    return found[0]?.live === true ? 'live' : 'expired'
  } catch (e) {
    log.warn('auth.reset.token_state_unread', { error: e })
    return 'live'
  }
}
