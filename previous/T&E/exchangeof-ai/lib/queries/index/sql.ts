/* How the index area talks to the database.

   One rule, and it is the barrier: every read and write in this package runs as
   `app_index` through P1's `withIndex` (ADR-10). `app_index` holds `index.*` and exactly
   four things on the market side — `market.evidence_pack`, `market.v_slice_for_index`,
   `market.v_expired_quote_for_index` and `EXECUTE` on `market.print(uuid)` (0012). It has
   no grant on `desk.*` at all and none on `register.*`. So a query written here cannot
   reach across the barrier even by accident: the privilege does not exist, and the failure
   is a 42501, not a silent extra row.

   Two deliberate exceptions, both named:

   · `asPublicReader` — the public series page and `/api/v1/index/*` serve a visitor with no
     session. They read `index.v_series_history` (0706), which is granted to `app_tenant`, and
     they run as `app_tenant` with a NULL tenant id. That is the least-privileged role with the
     grant: every tenant-scoped table it can otherwise name returns zero rows, because
     `tenant_id = core.current_tenant()` is `NULL` and NULL is not true — and the view itself
     returns only each series' latest and latest unflagged day to a session with no licence.

   · `asOperatingSide` — the k-anonymised panel aggregate (PRD §6; 19 §4 rung 1) is
     arithmetic over `register.*`, which the administrator deliberately cannot read. It runs
     as `app_staff` and never touches `index.*`. The k-anonymity RULE is the index module's
     (`domain/index.kAnon`); the DATA is the operating company's. Keeping the job's code
     here and its transaction there is the honest split.

   Timestamps are normalised the way P2 does it, and for the same reason: drizzle's
   `execute` hands back a driver string for `timestamptz`, and the difference is invisible
   until a page throws in front of someone. */
import { sql as dsql } from 'drizzle-orm'
import { withSession, type Tx } from '@/lib/db/withSession'
import { log } from '@/lib/log'

export type { Tx }
export const raw = dsql

/** The administrator's own transaction. Everything in `lib/actions/index` uses this. */
export function asIndex<T>(userId: string | null, fn: (tx: Tx) => Promise<T>, role: string | null = null): Promise<T> {
  return withSession({ tenantId: null, userId, orgType: 'benchmark_admin', role }, fn)
}

/** Read-only pages: the administrator's own seats read as app_index; the regulator's
 *  read-only seat (08 §6 REG_RO) reads the same pages as app_regulator, which holds SELECT
 *  and nothing else. */
export function asReader<T>(session: { userId: string; role: string | null; orgType: string | null }, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (session.orgType === 'regulator_readonly') {
    return withSession({ tenantId: null, userId: session.userId, orgType: 'regulator_readonly', role: session.role }, fn)
  }
  return asIndex(session.userId, fn, session.role)
}

/** A licensee reading its own licence rows (05 §5 history gate): app_tenant, RLS-scoped. */
export function asTenant<T>(tenantId: string, userId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withSession({ tenantId, userId, orgType: 'customer', role: null }, fn)
}

/** The signed-out reader of the free current-day headline (04 §8.5; PRD §5). */
export function asPublicReader<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withSession({ tenantId: null, userId: null, orgType: 'customer', role: null }, fn)
}

/** The operating side, for the panel aggregate only. Never `index.*`. */
export function asOperatingSide<T>(userId: string | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withSession({ tenantId: null, userId, orgType: 'te_staff', role: null }, fn)
}

export async function rows<T>(tx: Tx, query: ReturnType<typeof dsql>): Promise<T[]> {
  const result = await tx.execute(query)
  return result as unknown as T[]
}

function codeOf(e: unknown): string | undefined {
  return typeof e === 'object' && e !== null && 'code' in e ? (e as { code?: string }).code : undefined
}

export function isMissingSchemaObject(e: unknown): boolean {
  const code = codeOf(e)
  return code === '42P01' || code === '42703' || code === '42883' || code === '42704'
}

export function isNotGranted(e: unknown): boolean {
  return codeOf(e) === '42501'
}

/** A `RAISE EXCEPTION` from one of P1's guards (`gov1_entity_missing`, `series_suspended`,
 *  `oversight_composition`, `evidence_pack_incomplete`, …). The message carries the corpus
 *  rule, so the action turns it into a REFUSAL rather than an error. */
export function pgMessage(e: unknown): string | null {
  if (typeof e !== 'object' || e === null) return null
  const m = (e as { message?: unknown }).message
  return typeof m === 'string' ? m : null
}

/** A read that may legitimately come back empty while a sibling package's DDL is in
 *  flight. Never used to hide a permission error: 42501 propagates. */
export async function readOrEmpty<T>(what: string, fn: () => Promise<T[]>): Promise<T[]> {
  try {
    return await fn()
  } catch (e) {
    if (isMissingSchemaObject(e)) {
      log.warn('index.query.schema_pending', { what, code: codeOf(e) })
      return []
    }
    throw e
  }
}

const PG_TIMESTAMP = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})(\.\d{1,6})?(?:(Z)|([+-]\d{2})(?::?(\d{2}))?)?$/
const PG_DATE = /^\d{4}-\d{2}-\d{2}$/

/** ISO 8601 with milliseconds, always Z — the form every `observedAt` uses. */
export function toIso(v: Date | string | null | undefined): string | null {
  if (v === null || v === undefined) return null
  if (v instanceof Date) return v.toISOString()
  if (PG_DATE.test(v)) return `${v}T00:00:00.000Z`
  const m = PG_TIMESTAMP.exec(v)
  if (!m) throw new TypeError(`lib/queries/index: not a timestamp this driver produces: ${JSON.stringify(v)}`)
  const [, date, time, frac, zulu, offsetHours, offsetMinutes] = m
  if (!zulu && offsetHours !== undefined && !(offsetHours === '+00' && (offsetMinutes ?? '00') === '00')) {
    throw new TypeError(`lib/queries/index: expected a UTC timestamp, got the offset in ${JSON.stringify(v)}`)
  }
  const ms = (frac ?? '.000').slice(0, 4).padEnd(4, '0')
  return `${date}T${time}${ms}Z`
}

/** `YYYY-MM-DD` for a `date` column. */
export function toIsoDate(v: Date | string | null | undefined): string | null {
  const iso = toIso(v)
  return iso === null ? null : iso.slice(0, 10)
}

/** A `numeric` column arrives as a string through `execute`. It stays a string until
 *  `fmt-v0` or `domain/decimal` takes it — never `Number()`. */
export function toDecimalString(v: unknown): string | null {
  if (v === null || v === undefined) return null
  return String(v)
}
