/* The throttles: sign-in lockout, forgot-password, and the password-and-code confirmations.

   PRD §2.9 requires a sign-in lockout and names no number; P2 chose five attempts in a
   fifteen-minute window (tagged EST in components/auth/facts.ts).

   Each throttle is a token bucket in `ops.rate_limit_bucket` rather than memory, for the same
   reason the clock is in the database: a lockout that lives in one process is not a lockout,
   it is a speed bump on whichever instance you happen to hit. Every attempt TAKES a token;
   the bucket refuses once `limit` have been taken inside the window.

   THE SIGN-IN LOCKOUT (SECURITY-R1 SEC-012). It used to be one bucket per address, and any
   successful sign-in from that address DELETED it — so four guesses at someone else's account,
   one correct sign-in to your own waitlisted account, and the count started again: 4 000
   guesses, no lock (scratch/f7-lockout-sim.mjs). Now every attempt takes from two buckets:
     · `auth.sign_in:ip:<ip>` — 20 in 15 minutes, generous enough for an office behind one NAT;
     · `auth.sign_in:acct:<ip>:<sha256(lower(email))>` — the lockout proper, five in fifteen.
   The address is hashed whether or not an account exists, so the lockout answers the same for
   a real and an unknown address (no enumeration). A success REFUNDS the one token that attempt
   took from each bucket; it never clears the bucket, so a success on one account does nothing
   for the guesses at another.

   The keys come from `clientIp()` (lib/auth/client-ip.ts, SEC-013): never the leftmost
   X-Forwarded-For hop, which the client writes.

   The shape is `RateLimiter.take` from adapters/types.ts. */
import { createHash } from 'node:crypto'

import { clock } from '@/lib/clock'
import { log } from '@/lib/log'
import { authFact } from '@/components/auth/facts'
import { asStaff, isMissingSchemaObject, isNotGranted, raw, rows } from './sql'

export type Verdict = { allowed: boolean; remaining: number; retryAfterMinutes: number }

const BUCKET = 'auth.sign_in'

/** The per-address ceiling of the sign-in lockout (SEC-012). */
export const SIGN_IN_IP_LIMIT = 20

/** SEC-003: forgot-password, per address and per account. Silent when exceeded. */
export const FORGOT_IP_LIMIT = 5
export const FORGOT_IP_WINDOW_MINUTES = 15
export const FORGOT_EMAIL_LIMIT = 3
export const FORGOT_EMAIL_WINDOW_MINUTES = 60

/** SEC-011: wrong passwords or codes while confirming (step-up, enrolment, change password),
 *  per person. The fifth sends `security.password_attempts`. */
export const CONFIRM_LIMIT = 5
export const CONFIRM_WINDOW_MINUTES = 15

export function lockoutAttempts(): number {
  return Number.parseInt(authFact('auth.lockout_attempts').value, 10)
}

export function lockoutWindowMinutes(): number {
  return Number.parseInt(authFact('auth.lockout_window_minutes').value, 10)
}

/** `sha256(lower(trim(email)))`, hex — the account half of a bucket key. Computed for every
 *  submitted address, whether or not it names an account. */
export function emailKey(email: string): string {
  return createHash('sha256').update(email.trim().toLowerCase()).digest('hex')
}

/** Take one token from `bucketKey`. A missing table means the bucket is not there yet — that
 *  is reported and the attempt is allowed, because refusing every sign-in during a migration
 *  would be a worse failure than an unmetered one, and the log says exactly what happened. */
export async function takeToken(bucketKey: string, limit: number, windowMinutes: number): Promise<Verdict> {
  const now = clock().iso()
  try {
    const taken = await asStaff(null, (tx) =>
      rows<{ tokens: number }>(
        tx,
        raw`insert into ops.rate_limit_bucket (bucket_key, tokens, refilled_at)
            values (${bucketKey}, 1, ${now}::timestamptz)
            on conflict (bucket_key) do update set
              tokens = case
                when ops.rate_limit_bucket.refilled_at < ${now}::timestamptz - make_interval(mins => ${windowMinutes}) then 1
                else ops.rate_limit_bucket.tokens + 1 end,
              refilled_at = case
                when ops.rate_limit_bucket.refilled_at < ${now}::timestamptz - make_interval(mins => ${windowMinutes}) then ${now}::timestamptz
                else ops.rate_limit_bucket.refilled_at end
            returning tokens`,
      ),
    )
    const used = Number.parseInt(String(taken[0]?.tokens ?? 1), 10)
    return { allowed: used <= limit, remaining: Math.max(0, limit - used), retryAfterMinutes: windowMinutes }
  } catch (e) {
    if (isMissingSchemaObject(e) || isNotGranted(e)) {
      log.warn('auth.rate_limit.unavailable', { bucket: bucketKey.split(':')[0] })
      return { allowed: true, remaining: limit, retryAfterMinutes: windowMinutes }
    }
    throw e
  }
}

/** Give back the one token an attempt took — never below zero, never the whole bucket. */
export async function refundToken(bucketKey: string): Promise<void> {
  try {
    await asStaff(null, (tx) =>
      rows(tx, raw`update ops.rate_limit_bucket set tokens = greatest(tokens - 1, 0) where bucket_key = ${bucketKey}`),
    )
  } catch (e) {
    if (!isMissingSchemaObject(e) && !isNotGranted(e)) throw e
  }
}

/** The two sign-in bucket keys for one attempt (see the header). */
export function signInKeys(ip: string | null, email: string | undefined): string[] {
  const from = ip ?? 'unknown'
  const keys = [`${BUCKET}:ip:${from}`]
  if (email !== undefined) keys.push(`${BUCKET}:acct:${from}:${emailKey(email)}`)
  return keys
}

/** Take one sign-in token from the address bucket and, with `email`, from the account bucket.
 *  Refused when either is spent. */
export async function takeSignInToken(ip: string | null, email?: string): Promise<Verdict> {
  const windowMinutes = lockoutWindowMinutes()
  const [ipKey, acctKey] = signInKeys(ip, email)
  const byIp = await takeToken(ipKey, SIGN_IN_IP_LIMIT, windowMinutes)
  if (acctKey === undefined) return byIp
  const byAccount = await takeToken(acctKey, lockoutAttempts(), windowMinutes)
  return {
    allowed: byIp.allowed && byAccount.allowed,
    remaining: Math.min(byIp.remaining, byAccount.remaining),
    retryAfterMinutes: windowMinutes,
  }
}

/** The success path of a sign-in: REFUNDS the token the attempt took from each bucket. The
 *  name is the one the lockout has always exported (tests/perimeter mock it by name); it no
 *  longer clears anything — clearing the address bucket on any success was SEC-012's bypass. */
export async function clearSignInTokens(ip: string | null, email?: string): Promise<void> {
  for (const key of signInKeys(ip, email)) await refundToken(key)
}

/** SEC-003: the two forgot-password buckets. True when the mail may be queued. */
export async function takeForgotToken(ip: string | null, email: string): Promise<boolean> {
  const byIp = await takeToken(`auth.password_forgot:ip:${ip ?? 'unknown'}`, FORGOT_IP_LIMIT, FORGOT_IP_WINDOW_MINUTES)
  if (!byIp.allowed) return false
  const byEmail = await takeToken(`auth.password_forgot:email:${emailKey(email)}`, FORGOT_EMAIL_LIMIT, FORGOT_EMAIL_WINDOW_MINUTES)
  return byEmail.allowed
}

/** SEC-L2 (29 Sep 2026): "Send the link again" on the Waitlist page, per account — the same
 *  bucket mechanism as forgot-password. Past it the applicant is told plainly (it is their own
 *  account, so the throttle is no oracle). */
export const VERIFY_EMAIL_LIMIT = 3
export const VERIFY_EMAIL_WINDOW_MINUTES = 60

/** One "send the link again" for this account. True while it is under the limit. */
export async function takeVerifyEmailToken(userId: string): Promise<boolean> {
  const v = await takeToken(`auth.email_verify:user:${userId}`, VERIFY_EMAIL_LIMIT, VERIFY_EMAIL_WINDOW_MINUTES)
  return v.allowed
}

/** SEC-011: one wrong password or code while confirming, for this person. `reachedLimit` is true
 *  exactly once per window — on the attempt that spends the last token — so the caller sends
 *  `security.password_attempts` once, not on every refusal after it. */
export async function recordConfirmFailure(userId: string): Promise<{ locked: boolean; reachedLimit: boolean }> {
  const v = await takeToken(`auth.confirm:user:${userId}`, CONFIRM_LIMIT, CONFIRM_WINDOW_MINUTES)
  return { locked: !v.allowed || v.remaining === 0, reachedLimit: v.allowed && v.remaining === 0 }
}

/** True when this person may try to confirm at all: the confirm bucket has a token left. Reads
 *  without taking. */
export async function confirmLocked(userId: string): Promise<boolean> {
  const now = clock().iso()
  try {
    const found = await asStaff(null, (tx) =>
      rows<{ locked: boolean }>(
        tx,
        raw`select (tokens >= ${CONFIRM_LIMIT}
                    and refilled_at >= ${now}::timestamptz - make_interval(mins => ${CONFIRM_WINDOW_MINUTES})) as locked
              from ops.rate_limit_bucket where bucket_key = ${`auth.confirm:user:${userId}`}`,
      ),
    )
    return found[0]?.locked === true
  } catch (e) {
    if (isMissingSchemaObject(e) || isNotGranted(e)) return false
    throw e
  }
}
