/* How the admin package talks to the database. Every read/write runs as `te_staff`
   (`app_staff`, ADR-10) through P1's `withSession` — the same reused primitives every
   wave-2 package uses (lib/queries/auth/sql.ts, P2). This module is NOT "use server". */
import { withRegulator, withStaff } from '@/lib/db/withSession'
import type { Tx } from '@/lib/db/withSession'
import { raw, readOrNull, rows, toIso, toIsoDate } from '@/lib/queries/auth/sql'
import { clock } from '@/lib/clock'
import type { AppObservation } from '@/lib/fmt/figure'
import type { Permission } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'
import { requireRead } from '@/lib/queries/read-refused'

export { raw, rows, toIso, toIsoDate, readOrNull }
export type { Tx }

/** A plain live count as an `AppObservation` (CLAUDE.md rule 1 / COMMON.md rule 7: no
 *  number reaches the DOM outside `<Figure>`/`<FigureCell>`) — `sourceKind: 'derived'`,
 *  `quality: 'measured'`. `observedAt` defaults to the current clock reading for a count
 *  with no better "as of" timestamp of its own (queue depth, a member roster size); pass
 *  the row's own timestamp (e.g. a chain's last event `at`) when one exists so the figure
 *  says what it actually observed rather than "now". `method` defaults to '#dashboard' —
 *  there is no dedicated `/method` section for an operational admin count, the same
 *  non-resolving-anchor convention `lib/queries/desk/friday.ts` already uses for
 *  '#desk-friday-v0'. */
export function countObs(n: number, observedAt: string = clock().iso(), method: `#${string}` = '#dashboard'): AppObservation {
  return { value: String(n), unit: 'count', decimals: 0, observedAt, quality: 'measured', sourceKind: 'derived', method }
}

/** A staff READ that names its verbs (ADR-0012; lib/queries/read-refused.ts): `requireRead`
 *  throws `ReadRefused` before any transaction when the session holds none of `anyOf`, then the
 *  same staff transaction as `asAdmin`. The verbs are the read's row in
 *  lib/queries/staff-reads.ts (`needOf('admin/<file>.<fn>')`). */
export async function readAsAdmin<T>(session: AppSession, anyOf: readonly Permission[], fn: (tx: Tx) => Promise<T>): Promise<T> {
  requireRead(session, anyOf)
  return withStaff({ userId: session.userId, role: session.role }, fn)
}

/** The regulator's read that names its verb (`regulator.read`): `requireRead`, then the same
 *  `app_regulator` transaction as `asRegulator`. */
export async function readAsRegulator<T>(session: AppSession, anyOf: readonly Permission[], fn: (tx: Tx) => Promise<T>): Promise<T> {
  requireRead(session, anyOf)
  return withRegulator({ userId: session.userId, role: session.role }, fn)
}

/** An ACTION's staff transaction, attributed to the acting session. Only a server action that
 *  has already passed its `assert` calls it. It is no longer a read path: the LP closing gate
 *  (25 Sep 2026, ADR-0012) moved the last query off it, and tests/perimeter/staff-reads.test.ts
 *  fails any file under lib/queries that calls it — a read names its verbs through `readAsAdmin`. */
export function asAdmin<T>(session: AppSession, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withStaff({ userId: session.userId, role: session.role }, fn)
}

/** For jobs / seed-adjacent reads with no session. */
export function asAdminJob<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withStaff({ userId: null, role: null }, fn)
}

/** A regulator transaction (`app_regulator`) — read-only by grant, not by convention. */
export function asRegulator<T>(session: AppSession, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withRegulator({ userId: session.userId, role: session.role }, fn)
}
