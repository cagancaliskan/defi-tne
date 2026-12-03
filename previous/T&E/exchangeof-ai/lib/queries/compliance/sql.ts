/* How the compliance package talks to the database. Every read/write runs as `te_staff`
   through P1's `withSession` — nothing here opens a transaction any other way. A compliance or
   head_compliance seat, and every compliance job, runs as `app_compliance` (app_staff plus the
   case tables, 0907; `dbRoleFor`); any other staff seat that reaches a read here (the officers'
   overview, the halts page) runs as `app_staff` and reads no case table. `rows`/`raw`/`toIso`/`toIsoDate`/`readOrNull` are P2's generic,
   provider-agnostic helpers (lib/queries/auth/sql.ts) — reused, not duplicated, the same
   way lib/queries/desk/sql.ts (P5-B) reuses them. */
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
 *  same staff transaction as `asCompliance`. The verbs are the read's row in
 *  lib/queries/staff-reads.ts (`needOf('compliance/<file>.<fn>')`). */
export async function readAsCompliance<T>(session: AppSession, anyOf: readonly Permission[], fn: (tx: Tx) => Promise<T>): Promise<T> {
  requireRead(session, anyOf)
  return withStaff({ userId: session.userId, role: session.role }, fn)
}

/** An ACTION's staff transaction, attributed to the acting session. Only a server action that
 *  has already passed its `assert` calls it. It is no longer a read path: the LP closing gate
 *  (25 Sep 2026, ADR-0012) moved the last query off it, and tests/perimeter/staff-reads.test.ts
 *  fails any file under lib/queries that calls it — a read names its verbs through
 *  `readAsCompliance`. */
export function asCompliance<T>(session: AppSession, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withStaff({ userId: session.userId, role: session.role }, fn)
}

/** For the compliance jobs (sanctions delta, TM, KYB expiry, …): no session, and they run as
 *  the compliance function, `app_compliance` (LP-6, 0907) — the only caller that names it. */
export function asComplianceJob<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withStaff({ userId: null, role: null, jobDbRole: 'app_compliance' }, fn)
}
