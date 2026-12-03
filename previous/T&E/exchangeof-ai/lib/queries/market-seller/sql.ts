/* How the seller side of the market talks to the database.

   Everything goes through P1's `withSession` (ADR-10, Invariant 14): one transaction,
   `SET LOCAL ROLE app_tenant`, the `app.*` GUCs transaction-local, and RLS deciding what
   the seller can see rather than a `where tenant_id = …` a developer might forget. There
   is no read in this package that opens a transaction any other way — the query module
   takes a `TenantContext` and hands it on.

   Money arrives as a decimal STRING from `numeric(20,6)` / `numeric(20,10)` and stays a
   string all the way to `<Figure>`; `lint:fmt` bans `Number(`/`parseFloat` on this path,
   and `Decimal` is what does arithmetic on it. Timestamps are normalised by P2's `toIso`,
   because postgres.js hands back a Date on a tagged template and a string through
   `execute()`, and the difference is invisible until a page throws. */
import type { TenantContext } from '@/lib/auth/session'
import { asTenant, raw, rows, toIso, toIsoDate, type Tx } from '@/lib/queries/auth/sql'

export { raw, rows, toIso, toIsoDate }
export type { Tx }

/** A read or write inside the seller's own tenant. */
export function asSeller<T>(ctx: TenantContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return asTenant({ tenantId: ctx.tenantId, userId: ctx.userId, orgType: ctx.orgType, role: ctx.role }, fn)
}

/** A decimal column, as the string the number contract wants. Null stays null — an
 *  unmeasured figure renders the em dash, never a zero (fmt-v0 rule 7). */
export function dec(v: string | number | null | undefined): string | null {
  if (v === null || v === undefined) return null
  return typeof v === 'string' ? v : String(v)
}

/** A decimal column that the schema declares NOT NULL. Throws rather than coercing: a
 *  missing required amount is a bug in the query, not a zero. */
export function decRequired(v: string | number | null | undefined, column: string): string {
  const d = dec(v)
  if (d === null) throw new TypeError(`market-seller: ${column} is NOT NULL in the schema but arrived null`)
  return d
}

/** An ISO-Z timestamp the schema declares NOT NULL. */
export function isoRequired(v: Date | string | null | undefined, column: string): string {
  const iso = toIso(v)
  if (iso === null) throw new TypeError(`market-seller: ${column} is NOT NULL in the schema but arrived null`)
  return iso
}
