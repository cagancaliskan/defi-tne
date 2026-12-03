/* THE SUPPORT SEARCH: SEALED IN THE URL, HASHED IN THE CHAIN, METERED (SECURITY-R2 SEC2-019,
   SEC2-020; lenses LP2-04, LP2-05; founder question 7's default).

   NOT "use server". These are helpers for the admin pages and their reads, never a door a browser
   can call: an exported `openSearch` behind "use server" would be a decryption oracle.

   1. THE QUERY NEVER RIDES IN A URL. /admin/users searched by GET (`?q=dana@northwind.example`),
      and every Server Action on the page posts to that URL — the query sat in platform request
      logs, the operator's history and autofill. W6's People and Organisations views (V15) post the
      query instead, and answer with `?s=<sealed>`:
        · `sealSearch(query, { actor, scope })` — AES-256-GCM under a sub-key derived with HKDF
          from BETTER_AUTH_SECRET (its own label, so it never equals a key the secret makes for
          anything else), a fresh 96-bit nonce per seal, and the actor and the scope as associated
          data: a sealed search opens only for the operator who made it and only on the view it
          was made for;
        · `openSearch(token, { actor, scope })` — the query, or null when the token is malformed,
          forged, someone else's, another view's, or older than thirty minutes (wall clock, as the
          step-up window: `pnpm clock advance` must not expire or revive it). The page answers
          null with `search_expired` ("That search has expired. Search again.").
      `Referrer-Policy: no-referrer` on /admin is L8's (next.config.ts).

   2. THE CHAIN KEEPS A KEYED HASH, NOT THE TEXT (founder Q7, counsel). The staff chain is
      append-only, readable by every staff session and outside erasure; a customer's name or
      address in `detail.query` outlived the person. `searchAuditFacts(query)` is what a search row
      records instead: an HMAC of the normalised query under a second HKDF sub-key (two searches
      for the same thing hash the same, so a pattern is still visible to an auditor who is given
      a candidate), its length, and its shape — `email` (it holds an `@`), `digits` (numbers and
      separators only) or `text`.

   3. A BUDGET PER OPERATOR. `takeSearchBudget(session)`: sixty searches an hour — people,
      organisations and compliance's members together — then `search_budget`. The first refusal in a window pages
      compliance once (`search_burst`, lib/queries/compliance/alerts.ts); the reveal budget
      (lib/actions/admin/users.ts) does the same with `reveal_burst`. The buckets are
      lib/queries/auth/rate-limit.ts's, in the database, so a second instance does not reset
      them. */
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto'

import { SystemClock, type Clock } from '@/lib/clock'
import type { AppSession } from '@/lib/auth/session'
import { requireSecret } from '@/lib/env/secret'
import { asAdmin } from '@/lib/queries/admin/sql'
import { takeToken } from '@/lib/queries/auth/rate-limit'
import { raiseComplianceAlert, type ComplianceAlertTitle } from '@/lib/queries/compliance/alerts'

/** How long a sealed search opens (founder question 7's default: thirty minutes). */
export const SEARCH_TTL_MS = 30 * 60 * 1000

/** Searches an operator may run in `SEARCH_BUDGET_WINDOW_MINUTES`, people and organisations
 *  together. */
export const SEARCH_BUDGET = 60
export const SEARCH_BUDGET_WINDOW_MINUTES = 60

/** Which view a sealed search belongs to. `members` is Compliance › Members (Round 4 · Part 2,
 *  debt register #68: app/[locale]/(staff)/compliance/members/find/route.ts) — it spends the same
 *  budget as the admin searches. */
export type SearchScope = 'people' | 'orgs' | 'members'

const SEAL_INFO = 'exchangeof-ai:admin-search:seal:v1'
const HASH_INFO = 'exchangeof-ai:admin-search:audit:v1'
const VERSION = 'v1'
const NONCE_BYTES = 12
const TAG_BYTES = 16

function subKey(info: string): Buffer {
  return Buffer.from(hkdfSync('sha256', requireSecret('BETTER_AUTH_SECRET'), Buffer.alloc(0), info, 32))
}

function associated(ctx: { actor: string; scope: SearchScope }): Buffer {
  return Buffer.from(`${VERSION}|${ctx.scope}|${ctx.actor.toLowerCase()}`, 'utf8')
}

function wallClock(): Clock {
  return new SystemClock()
}

/** The query sealed for the URL: `v1.<base64url(nonce ‖ ciphertext ‖ tag)>`. */
export function sealSearch(query: string, ctx: { actor: string; scope: SearchScope }, now: Clock = wallClock()): string {
  const nonce = randomBytes(NONCE_BYTES)
  const cipher = createCipheriv('aes-256-gcm', subKey(SEAL_INFO), nonce)
  cipher.setAAD(associated(ctx))
  const payload = Buffer.from(JSON.stringify({ q: query, exp: now.now().getTime() + SEARCH_TTL_MS }), 'utf8')
  const sealed = Buffer.concat([nonce, cipher.update(payload), cipher.final(), cipher.getAuthTag()])
  return `${VERSION}.${sealed.toString('base64url')}`
}

/** The query a sealed search carries, or null when it is not one this operator may open now. */
export function openSearch(token: unknown, ctx: { actor: string; scope: SearchScope }, now: Clock = wallClock()): string | null {
  if (typeof token !== 'string' || token.length > 1024 || !token.startsWith(`${VERSION}.`)) return null
  const body = token.slice(VERSION.length + 1)
  if (!/^[A-Za-z0-9_-]+$/.test(body)) return null
  const raw = Buffer.from(body, 'base64url')
  if (raw.length <= NONCE_BYTES + TAG_BYTES) return null
  try {
    const decipher = createDecipheriv('aes-256-gcm', subKey(SEAL_INFO), raw.subarray(0, NONCE_BYTES))
    decipher.setAAD(associated(ctx))
    decipher.setAuthTag(raw.subarray(raw.length - TAG_BYTES))
    const plain = Buffer.concat([decipher.update(raw.subarray(NONCE_BYTES, raw.length - TAG_BYTES)), decipher.final()]).toString('utf8')
    const parsed = JSON.parse(plain) as { q?: unknown; exp?: unknown }
    if (typeof parsed.q !== 'string' || typeof parsed.exp !== 'number') return null
    return now.now().getTime() < parsed.exp ? parsed.q : null
  } catch {
    return null
  }
}

export type SearchShape = 'email' | 'digits' | 'text'

/** What a search's audit row records in place of the text (founder Q7). */
export type SearchAuditFacts = { queryHash: string; queryLength: number; queryShape: SearchShape }

export function searchShape(query: string): SearchShape {
  if (query.includes('@')) return 'email'
  if (/^[\d\s+\-./()]+$/.test(query)) return 'digits'
  return 'text'
}

export function searchAuditFacts(query: string): SearchAuditFacts {
  const normalised = query.trim().toLowerCase()
  return {
    queryHash: createHmac('sha256', subKey(HASH_INFO)).update(normalised, 'utf8').digest('hex').slice(0, 32),
    queryLength: normalised.length,
    queryShape: searchShape(normalised),
  }
}

/** Takes one search from the operator's budget. False when it is spent; the first refusal of a
 *  window pages compliance (`search_burst`) once. */
export async function takeSearchBudget(session: AppSession): Promise<boolean> {
  const v = await takeToken(`admin.search:user:${session.userId}`, SEARCH_BUDGET, SEARCH_BUDGET_WINDOW_MINUTES)
  if (v.allowed) return true
  await pageBurstOnce(session, 'search_burst', 'An operator ran more people or organisation searches this hour than the budget allows. Further searches are refused until the hour passes.')
  return false
}

/** Pages compliance with `title` for this operator at most once per budget window. */
export async function pageBurstOnce(session: AppSession, title: Extract<ComplianceAlertTitle, 'search_burst' | 'reveal_burst'>, body: string): Promise<void> {
  const first = await takeToken(`admin.${title}:user:${session.userId}`, 1, SEARCH_BUDGET_WINDOW_MINUTES)
  if (!first.allowed) return
  await asAdmin(session, (tx) => raiseComplianceAlert(tx, { title, body, subjectRef: `user:${session.userId}` }))
}
