/* The report link is the entire authentication perimeter of `/r/[id]` (16 §10.8), so it is
   treated like a credential:

     · 32 random bytes, base64url — generated once, handed to the person who asked for it,
       and never stored;
     · only `sha256(REPORT_TOKEN_PEPPER || token)` is stored, on `report_run.url_token_sha256`
       (one per run — the column is the one-per-run guarantee);
     · 14-day expiry against the business clock (`lib/clock.ts`, which `pnpm clock advance`
       moves), revocable by stamping `revoked_at`;
     · a verification compares hashes in constant time;
     · every outcome except "rate limited" and "no such report" is recorded in
       `register.report_access` with hashed IP/UA (05 §2.9 report access log).

   The hash scheme is identical to the interim one in `lib/queries/register/reports.ts`
   (P5-A), so rows generated before this renderer landed still verify.

   Pure functions here; the database side of the link lives in `lib/report/link.ts`. */
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

import { requireSecret } from '../env/secret'

/** 16 §10.8: a report link expires fourteen days after generation. */
export const REPORT_LINK_DAYS = 14
/** 16 §10.8: "32 bytes of entropy". */
export const REPORT_TOKEN_BYTES = 32
/** The `ops.rate_limit_bucket` bucket P4a defines for this route. */
export const REPORT_RATE_BUCKET = 'report_link'

export function newReportToken(): string {
  return randomBytes(REPORT_TOKEN_BYTES).toString('base64url')
}

/** The pepper, through the one door every secret takes (lib/env/secret.ts): refused when missing,
 *  short or a published placeholder. It used to fall back to `''` (SECURITY-R1 SEC-048), which
 *  made every stored hash a plain sha256 of the token. */
export function pepper(): string {
  return requireSecret('REPORT_TOKEN_PEPPER')
}

export function hashReportToken(token: string, withPepper: string = pepper()): string {
  return createHash('sha256').update(`${withPepper}${token}`, 'utf8').digest('hex')
}

/** A reproducible token for SEEDED rows only (the walkthrough and the e2e journeys have to be
 *  able to open a seeded link). Never used by the product path, which always calls
 *  `newReportToken()`.
 *
 *  SECURITY-R1 SEC-048: it used to be `sha256(<public label> : SEED_RNG : row id)` — every input
 *  in the repository, so anyone could compute the seeded links of any database seeded from it.
 *  It is now an HMAC keyed by the report pepper: the seed, the walkthrough and the e2e run (all
 *  of which load `.env`) derive the same link, and nobody without the pepper can. The seed
 *  refuses a production database outright (db/seed/index.ts). */
export function seedReportToken(reportId: string, seedRng: string = process.env.SEED_RNG ?? '20260914', key: string = pepper()): string {
  return createHmac('sha256', key).update(`exchangeof-ai.seed.report-link:${seedRng}:${reportId}`, 'utf8').digest().subarray(0, REPORT_TOKEN_BYTES).toString('base64url')
}

/** Constant-time comparison of two hex digests. A malformed stored hash never matches. */
export function hashesMatch(storedHex: string | null, presentedHex: string): boolean {
  if (!storedHex || !/^[0-9a-f]{64}$/.test(storedHex) || !/^[0-9a-f]{64}$/.test(presentedHex)) return false
  return timingSafeEqual(Buffer.from(storedHex, 'hex'), Buffer.from(presentedHex, 'hex'))
}

/** Shape check before any hashing: a token is 43 base64url characters (32 bytes). */
export function isWellFormedToken(token: string | null | undefined): token is string {
  return typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token)
}

export type LinkRow = {
  id: string
  tenantId: string
  urlTokenSha256: string | null
  expiresAt: string
  revokedAt: string | null
}

export type LinkVerdict = 'ok' | 'not_found' | 'wrong_token' | 'revoked' | 'expired' | 'rate_limited'

/** The whole decision, pure: rate limit first (so a brute force cannot probe), then token,
 *  then revocation, then expiry. Every verdict but `ok` renders the same 404 (429 for the
 *  rate limit) — the page never tells a stranger which of the four it was. */
export function verifyLink(input: { row: LinkRow | null; token: string | null | undefined; nowIso: string; allowed: boolean }): LinkVerdict {
  if (!input.allowed) return 'rate_limited'
  if (!input.row) return 'not_found'
  if (!isWellFormedToken(input.token)) return 'wrong_token'
  if (!hashesMatch(input.row.urlTokenSha256, hashReportToken(input.token))) return 'wrong_token'
  if (input.row.revokedAt) return 'revoked'
  if (isExpired(input.row.expiresAt, input.nowIso)) return 'expired'
  return 'ok'
}

/** Expired at the instant `expires_at` is reached (not one millisecond after). */
export function isExpired(expiresAtIso: string, nowIso: string): boolean {
  return Date.parse(nowIso) >= Date.parse(expiresAtIso)
}

/** The HTTP status each verdict answers with. */
export function statusOf(v: LinkVerdict): 200 | 404 | 429 {
  return v === 'ok' ? 200 : v === 'rate_limited' ? 429 : 404
}

/** One-way hash for the access log's IP and user agent (no raw identifiers stored). */
export function accessHash(value: string | null | undefined): string | null {
  if (!value) return null
  return createHash('sha256').update(`${pepper()}access:${value}`, 'utf8').digest('hex')
}

/** Headers every report surface answers with (16 §10.8). */
export const REPORT_HEADERS: Record<string, string> = {
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
}
