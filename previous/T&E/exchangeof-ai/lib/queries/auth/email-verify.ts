/* The applicant's email confirmation link (founder decision 29 Sep 2026, option A; SECURITY-R1
   hand-off SEC-L2).

   WHY THIS EXISTS. `approveWaitlistEntryAction` refuses `email_unverified` on every admission
   basis (SEC-040), and nothing in a production flow set `auth."user".email_verified` for an
   applicant: Better Auth's own `/verify-email` and `/send-verification-email` stay CLOSED over
   HTTP (lib/auth/server.ts, Wave 0 round 4 "verify4 N1" — its stateless JWT turned into a
   session for whatever address it named, and it cannot be revoked). So no real applicant could
   be approved. This is the app's own link instead:

     · the token is 32 random bytes, base64url, sent once in the mail and NEVER stored: the row in
       `auth.verification` (Better Auth's table, which app_auth owns) is keyed on its SHA-256 —
       identifier `verify-email:<sha256 hex>`, value the user id — so a database read yields
       nothing a mailbox holder would not already have;
     · it lasts EMAIL_VERIFY_TTL_HOURS on the BUSINESS clock (lib/clock), so `pnpm clock advance`
       expires it like everything else;
     · it is single use: confirming deletes the row in the same transaction that sets the flag, and
       issuing a new link deletes the account's older ones;
     · confirming answers the account id or null — null for an unknown, used and expired token
       alike, so the page cannot tell them apart and neither can anyone probing it.

   Pure at load: the database client is imported lazily (as lib/actions/auth/password.ts does),
   so the helpers below and a unit test load without opening a pool. */
import { createHash, randomBytes } from 'node:crypto'

import { FixedClock, OffsetClock, clock } from '@/lib/clock'
import { routes } from '@/lib/routes'

/** The `auth.verification.identifier` prefix — distinct from Better Auth's `reset-password:`. */
export const EMAIL_VERIFY_PREFIX = 'verify-email:'

/** How long a link works. The mail says "one day" in words (lint:copy: no digits in copy). */
export const EMAIL_VERIFY_TTL_HOURS = 24

/** A token this module mints: 32 bytes as unpadded base64url is exactly 43 characters. */
export const EMAIL_VERIFY_TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/

/** A fresh token: 32 random bytes, base64url, no padding. */
export function newEmailVerifyToken(): string {
  return randomBytes(32).toString('base64url')
}

/** `sha256(token)`, hex — the only form of the token the database ever holds. */
export function emailVerifyHash(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** The row's identifier for a token. */
export function emailVerifyIdentifier(token: string): string {
  return `${EMAIL_VERIFY_PREFIX}${emailVerifyHash(token)}`
}

/** When a link issued at `nowIso` stops working. */
export function emailVerifyExpiresAt(nowIso: string): string {
  return new OffsetClock(new FixedClock(nowIso), EMAIL_VERIFY_TTL_HOURS * 3_600_000).iso()
}

/** True while a link that expires at `expiresAtIso` still works at `nowIso`. */
export function emailVerifyLive(expiresAtIso: string, nowIso: string): boolean {
  return Date.parse(expiresAtIso) > Date.parse(nowIso)
}

/** The link the mail carries: the app's own page, in the reader's language. `base` is
 *  `appUrl()` (lib/auth/server.ts), passed in so this module stays light. The outbox masks the
 *  token before the row is written (lib/queries/auth/redact-links.ts). */
export function emailVerifyUrl(base: string, locale: 'en' | 'tr', token: string): string {
  return `${base}/${locale}${routes.auth.verifyEmail(token)}`
}

/** The outbox key for one link: the account and the first sixteen hex of the token's hash, so a
 *  retried send queues one mail and a new link queues its own (the reset mail's scheme). */
export function emailVerifyMailKey(userId: string, token: string): string {
  return `verify_email:${userId}:${emailVerifyHash(token).slice(0, 16)}`
}

async function auth() {
  const { authSql } = await import('@/lib/db/client')
  return authSql()
}

/** Issue a new link for `userId`: the account's older links die, the new one's hash is stored,
 *  and the RAW token is returned — for the mail, and nowhere else. Issues for one account run in
 *  turn (a transaction-scoped advisory lock on the account): under READ COMMITTED two concurrent
 *  delete-then-insert runs would each miss the other's row and leave both links live. */
export async function issueEmailVerification(userId: string): Promise<string> {
  const token = newEmailVerifyToken()
  const now = clock().iso()
  const sql = await auth()
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtextextended(${`${EMAIL_VERIFY_PREFIX}${userId}`}, 0))`
    await tx`delete from auth.verification where value = ${userId} and identifier like ${`${EMAIL_VERIFY_PREFIX}%`}`
    await tx`insert into auth.verification (identifier, value, expires_at, created_at, updated_at)
             values (${emailVerifyIdentifier(token)}, ${userId}, ${emailVerifyExpiresAt(now)}::timestamptz,
                     ${now}::timestamptz, ${now}::timestamptz)`
  })
  return token
}

/** Spend a link. The row is deleted whatever its age (a used link is a used link); when it was
 *  still live, the account's address is marked confirmed. Answers the account id, or null for an
 *  unknown, spent or expired token — one answer for all three. */
export async function consumeEmailVerification(token: string): Promise<string | null> {
  if (!EMAIL_VERIFY_TOKEN_SHAPE.test(token)) return null
  const now = clock().iso()
  const sql = await auth()
  return sql.begin(async (tx) => {
    const spent = await tx<{ value: string; live: boolean }[]>`
      delete from auth.verification where identifier = ${emailVerifyIdentifier(token)}
      returning value, (expires_at > ${now}::timestamptz) as live`
    const row = spent[0]
    if (!row || row.live !== true) return null
    const marked = await tx<{ id: string }[]>`
      update auth."user" set email_verified = true, updated_at = ${now}::timestamptz
       where id::text = ${row.value} returning id::text as id`
    return marked[0]?.id ?? null
  })
}

/** Whether this account's address is confirmed; null when there is no such account. */
export async function emailVerifiedOf(userId: string): Promise<boolean | null> {
  const sql = await auth()
  const found = await sql<{ v: boolean }[]>`select email_verified as v from auth."user" where id::text = ${userId}`
  return found[0] ? found[0].v === true : null
}
