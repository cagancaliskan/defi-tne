/* How P2 talks to the database.

   Everything tenant-scoped goes through P1's `withSession` — one transaction, `SET LOCAL
   ROLE`, and the four `app.*` GUCs, all transaction-local (ADR-10, Invariant 14). Nothing
   in this package opens a transaction any other way.

   The exception, and it is a real one rather than a convenience: the SESSION BOOTSTRAP.
   `withSession` needs `orgType` to pick a database role, and `orgType` is a column on
   `core.tenant`, which is the thing being looked up. The bootstrap reads — "which seats
   does this user hold, and what kind of organisation is each?" — therefore run as
   `app_staff` against ids the session cookie already proved, and read nothing else. Every
   other read in this package is an ordinary tenant-scoped read.

   Two failure modes are reported rather than swallowed, because P1's later migrations land
   during this same wave:
     · 42P01 / 42703 / 42883 / 42704 — the object is not created yet.
     · 42501 — created, but the grant is not there yet. Tolerated ONLY for the bootstrap
       reads named below, and logged as `auth.query.grant_pending` so it cannot pass for
       an RLS result. Every other 42501 propagates, which is what the fail-closed tests
       in tests/db assert. */
import { sql as dsql } from 'drizzle-orm'
import { runtimeSql } from '@/lib/db/client'
import { withSession, type Tx } from '@/lib/db/withSession'
import type { OrgType } from '@/domain/enums'
import { log } from '@/lib/log'

export type { Tx }
export const raw = dsql

/** The raw postgres.js handle. Only the auth-side reads that cannot go through a session
 *  use it; prefer `asTenant` / `asStaff`. */
export function rawSql() {
  return runtimeSql()
}

/** A tenant-scoped transaction: the customer's or provider's own rows, by policy. */
export function asTenant<T>(
  ctx: { tenantId: string; userId: string; orgType: OrgType; role: string | null },
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  return withSession(ctx, fn)
}

/** A staff transaction. Used for the bootstrap reads and for the desk's own approvals. */
export function asStaff<T>(userId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withSession({ tenantId: null, userId, orgType: 'te_staff', role: null }, fn)
}

function codeOf(e: unknown): string | undefined {
  return typeof e === 'object' && e !== null && 'code' in e ? (e as { code?: string }).code : undefined
}

/** The object has not been created yet. */
export function isMissingSchemaObject(e: unknown): boolean {
  const code = codeOf(e)
  return code === '42P01' || code === '42703' || code === '42883' || code === '42704'
}

export function isNotGranted(e: unknown): boolean {
  return codeOf(e) === '42501'
}

/** A read that may legitimately come back empty while P1's migrations are in flight. */
export async function readOrNull<T>(what: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch (e) {
    if (isMissingSchemaObject(e)) {
      log.warn('auth.query.schema_pending', { what, code: codeOf(e) })
      return null
    }
    throw e
  }
}

/** The bootstrap reads only (see the header). Also tolerates a missing grant, loudly. */
export async function readBootstrap<T>(what: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn()
  } catch (e) {
    if (isMissingSchemaObject(e)) {
      log.warn('auth.query.schema_pending', { what, code: codeOf(e) })
      return null
    }
    if (isNotGranted(e)) {
      log.warn('auth.query.grant_pending', { what, code: '42501' })
      return null
    }
    throw e
  }
}

/** `tx.execute` typed to the row shape the caller expects. */
export async function rows<T>(tx: Tx, query: ReturnType<typeof dsql>): Promise<T[]> {
  const result = await tx.execute(query)
  return result as unknown as T[]
}

/* Drizzle's `execute` hands back whatever the driver produced: postgres.js gives a Date for
   `timestamptz` on a tagged-template query but a STRING through `execute`
   (`2026-09-14 09:00:00+00`), and the difference is invisible until a page throws
   `toISOString is not a function` in front of someone. Both shapes are normalised here, in
   one place.

   The string branch is a TEXT transformation and builds no `Date`: `new Date()` is banned
   outside lib/clock.ts (Invariant 9) and the ban is worth keeping even where the argument
   would be harmless — an exception in one file is an exception everywhere, six months
   later. A shape this does not recognise throws with the value rather than guessing. */
const PG_TIMESTAMP = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d{1,6})?(?:(Z)|([+-]\d{2})(?::?(\d{2}))?)?$/
const PG_DATE = /^\d{4}-\d{2}-\d{2}$/

export function toIso(v: Date | string | null | undefined): string | null {
  if (v === null || v === undefined) return null
  if (v instanceof Date) return v.toISOString()
  if (PG_DATE.test(v)) return `${v}T00:00:00.000Z`

  const m = PG_TIMESTAMP.exec(v)
  if (!m) throw new TypeError(`lib/queries/auth: not a timestamp this driver produces: ${JSON.stringify(v)}`)
  const [, date, time, frac, zulu, offsetHours, offsetMinutes] = m
  if (!zulu && offsetHours !== undefined && !(offsetHours === '+00' && (offsetMinutes ?? '00') === '00')) {
    // Every timestamptz comes back in UTC because `SET timezone` is never touched; an
    // offset would mean somebody changed that, and silently shifting it would be worse
    // than saying so.
    throw new TypeError(`lib/queries/auth: expected a UTC timestamp, got the offset in ${JSON.stringify(v)}`)
  }
  const ms = (frac ?? '.000').slice(0, 4).padEnd(4, '0')
  return `${date}T${time}${ms}Z`
}

/** The date-only form, `YYYY-MM-DD`, for a `date` column. */
export function toIsoDate(v: Date | string | null | undefined): string | null {
  const iso = toIso(v)
  return iso === null ? null : iso.slice(0, 10)
}
