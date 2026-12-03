/* How the buyer side of the Market talks to the database. Everything tenant-scoped goes
   through P1's `withSession` (ADR-10, Invariant 14); nothing here opens a transaction any
   other way. Re-exports P2's timestamp normalisation (`lib/queries/auth/sql.ts`) rather
   than a second copy, same reasoning as `lib/queries/transfers/sql.ts` / `lib/queries/
   register/sql.ts`. */
import { sql as dsql } from 'drizzle-orm'

import type { TenantContext } from '@/lib/auth/session'
import { withSession, withStaff, type Tx } from '@/lib/db/withSession'

export { toIso, toIsoDate, isMissingSchemaObject, isNotGranted } from '@/lib/queries/auth/sql'
export type { Tx }
export const raw = dsql

export async function rows<T>(tx: Tx, query: ReturnType<typeof dsql>): Promise<T[]> {
  const result = await tx.execute(query)
  return result as unknown as T[]
}

export async function one<T>(tx: Tx, query: ReturnType<typeof dsql>): Promise<T | null> {
  const r = await rows<T>(tx, query)
  return r[0] ?? null
}

export async function exists(tx: Tx, query: ReturnType<typeof dsql>): Promise<boolean> {
  const found = await rows<{ present: boolean }>(tx, dsql`select exists (${query}) as present`)
  return found[0]?.present === true
}

/** The tenant-scoped transaction every buyer-side page and action uses. */
export function asBuyerTenant<T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withSession({ tenantId: ctx.tenantId, userId: ctx.userId, orgType: ctx.orgType, role: ctx.role }, fn)
}

/** Market-wide reads (browse, RFQ boards) span organisations by nature — every eligible
 *  buyer sees the same posted book. Staff-shaped, read-mostly; write paths still run under
 *  `asBuyerTenant` or the lifecycle transition service. */
export function asMarketReader<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withStaff({ userId: null, role: null }, fn)
}

/** The `quote_expiry` / `mode_evaluation` job has no session — it runs staff-shaped. */
export function asJob<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withStaff({ userId: null, role: null }, fn)
}

/** A decimal column as it leaves postgres.js: a string, or null. Never a JS number. */
export type Num = string | null
