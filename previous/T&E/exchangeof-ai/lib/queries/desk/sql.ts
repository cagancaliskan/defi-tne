/* How the desk package talks to the database. Every read/write runs as `te_staff`
   (`app_staff`, ADR-10) through P1's `withSession` — nothing here opens a transaction any
   other way. `rows`/`raw`/`toIso`/`toIsoDate`/`readOrNull` are P2's generic, provider-
   agnostic helpers (lib/queries/auth/sql.ts) — reused, not duplicated, the same way every
   package reuses P1's `withSession` and P0's `lib/clock`. */
import { withStaff } from '@/lib/db/withSession'
import type { Tx } from '@/lib/db/withSession'
import { raw, readOrNull, rows, toIso, toIsoDate } from '@/lib/queries/auth/sql'
import type { Permission } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'
import { requireRead } from '@/lib/queries/read-refused'

export { raw, rows, toIso, toIsoDate, readOrNull }
export type { Tx }

/** A staff READ that names its verbs (ADR-0012; lib/queries/read-refused.ts): `requireRead`
 *  throws `ReadRefused` before any transaction when the session holds none of `anyOf`, then the
 *  same staff transaction as `asDesk`. The verbs are the read's row in lib/queries/staff-reads.ts
 *  (`needOf('desk/<file>.<fn>')`). */
export async function readAsDesk<T>(session: AppSession, anyOf: readonly Permission[], fn: (tx: Tx) => Promise<T>): Promise<T> {
  requireRead(session, anyOf)
  return withStaff({ userId: session.userId, role: session.role }, fn)
}

/** An ACTION's staff transaction, attributed to the acting session (`ops.audit_event.actor_user_id`
 *  via the caller's own writeAudit; this only sets the DB GUCs). Only a server action that has
 *  already passed its `assert` calls it. It is no longer a read path: the LP closing gate
 *  (25 Sep 2026, ADR-0012) moved the last query off it, and tests/perimeter/staff-reads.test.ts
 *  fails any file under lib/queries that calls it — a read names its verbs through `readAsDesk`. */
export function asDesk<T>(session: AppSession, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withStaff({ userId: session.userId, role: session.role }, fn)
}

/** For jobs / seed-adjacent reads with no session (kept honest, not `null` everywhere). */
export function asDeskJob<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withStaff({ userId: null, role: null }, fn)
}
