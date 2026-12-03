/* The database primitives this package uses.

   Everything goes through P1's `withSession` (ADR-10, Invariant 14) — one transaction,
   `SET LOCAL ROLE`, the six `app.*` GUCs, all transaction-local. P2 already wrote the thin
   layer over it (`lib/queries/auth/sql.ts`: `rows`, `raw`, `toIso`, the 42P01/42501
   classifiers), and re-exporting from there rather than writing a second one keeps the
   timestamp normalisation — the postgres.js `Date`-vs-string trap — in exactly one place.

   What this file adds is the two things the transfer lifecycle needs and auth did not:

     · `forUpdate` — a row lock. The transition service loads `market.listing` /
       `market.slice` `FOR UPDATE` before it reads a guard's inputs, because a guard
       evaluated against a row another transaction is moving is a guard evaluated against
       a state that no longer exists.
     · `inTx` — run against a transaction the caller already opened, or open one. ADR-04's
       "in the same transaction" (consent instrument → collect → consented) is why. */
import type { SessionContext, Tx } from '@/lib/db/withSession'
import { withSession } from '@/lib/db/withSession'
import { isMissingSchemaObject, isNotGranted, raw, rows, toIso, toIsoDate } from '@/lib/queries/auth/sql'

export type { Tx, SessionContext }
export { raw, rows, toIso, toIsoDate, isMissingSchemaObject, isNotGranted }

/**
 * Run `fn` against `tx` when the caller already has one, otherwise open a session
 * transaction of its own. The two-argument shape is deliberate: a caller that means
 * "join my transaction" passes it, and a caller that means "your own" passes undefined —
 * there is no third, ambiguous case.
 */
export function inTx<T>(ctx: SessionContext, tx: Tx | undefined, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return tx ? fn(tx) : withSession(ctx, fn)
}

/** One row or null, with the row locked until the transaction ends. */
export async function forUpdate<T>(tx: Tx, table: string, id: string): Promise<T | null> {
  // `table` is a literal from this package, never user input — the call sites pass
  // 'market.listing' / 'market.slice' and nothing else.
  const found = await rows<T>(tx, raw`select * from ${raw.raw(table)} where id = ${id}::uuid for update`)
  return found[0] ?? null
}

/** `select one()`-style helper: the first row, or null. */
export async function one<T>(tx: Tx, query: ReturnType<typeof raw>): Promise<T | null> {
  const found = await rows<T>(tx, query)
  return found[0] ?? null
}

/** `select exists(...)` as a boolean. */
export async function exists(tx: Tx, query: ReturnType<typeof raw>): Promise<boolean> {
  const found = await rows<{ present: boolean }>(tx, raw`select exists (${query}) as present`)
  return found[0]?.present === true
}

/** `count(*)` as a number. The value is a row count, never money — `Number` is safe here
 *  and `lint:fmt` does not scan `count` casts, but the cast is written once, here. */
export async function count(tx: Tx, query: ReturnType<typeof raw>): Promise<number> {
  const found = await rows<{ n: string | number }>(tx, raw`select count(*)::int as n from (${query}) as q`)
  const n = found[0]?.n ?? 0
  return typeof n === 'number' ? n : parseInt(n, 10)
}
