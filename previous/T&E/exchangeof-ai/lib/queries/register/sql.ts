/* How the Register talks to the database.

   Everything goes through P1's `withSession` (ADR-10, Invariant 14): one transaction,
   `SET LOCAL ROLE app_tenant`, the `app.*` GUCs, and therefore the tenant policy. Nothing
   in this package opens a transaction any other way, and nothing reads a register table
   outside a session — a register page with no tenant renders E0, it does not read.

   `toIso` / `toIsoDate` are P2's (`lib/queries/auth/sql.ts`): the driver hands a Date on a
   tagged-template query and a string through `execute`, and normalising that in two places
   is how the two drift. */
import { sql as dsql } from 'drizzle-orm'

import type { TenantContext } from '@/lib/auth/session'
import { withSession, withStaff, type Tx } from '@/lib/db/withSession'

export { toIso, toIsoDate } from '@/lib/queries/auth/sql'
export type { Tx }
export const raw = dsql

/** `tx.execute` typed to the row shape the caller expects. */
export async function rows<T>(tx: Tx, query: ReturnType<typeof dsql>): Promise<T[]> {
  const result = await tx.execute(query)
  return result as unknown as T[]
}

export async function one<T>(tx: Tx, query: ReturnType<typeof dsql>): Promise<T | null> {
  const r = await rows<T>(tx, query)
  return r[0] ?? null
}

/** The tenant-scoped transaction every page and action in this area uses. */
export function asRegisterTenant<T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withSession({ tenantId: ctx.tenantId, userId: ctx.userId, orgType: ctx.orgType, role: ctx.role }, fn)
}

/** The nightly job has no session: it runs per tenant as that tenant, by construction. */
export function asTenantId<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withSession({ tenantId, userId: null, orgType: 'customer', role: 'owner' }, fn)
}

/** The one staff-shaped read this area performs: the job runner enumerating tenants. */
export function asRegisterStaff<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withStaff({ userId: null, role: null }, fn)
}

/** A decimal column as it leaves postgres.js: a string, or null. Never a JS number. */
export type Num = string | null

export function decOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null
  return String(v)
}
