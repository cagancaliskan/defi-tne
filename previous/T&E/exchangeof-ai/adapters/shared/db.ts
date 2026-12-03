/* The one database handle every adapter that keeps state in Postgres uses — the mocks (their `mock` schema) and the
   shared pieces that sit over the application's own tables (the token bucket, the CB7 gate's read).

   postgres.js on the application's login role, OUTSIDE the caller's transaction: Stripe is not enlisted in your
   transaction either, and an adapter that quietly joined it would hide the "collected, then rolled back" case the
   money path has to handle (ADR-04; the plan's deviation 4). Lazily opened, so importing an adapter opens no pool.
   Tests inject a template clone (`setAdapterSql`); adapters/mock/db.ts `setMockSql` is the same switch under its old
   name, so a test that injects for the mocks injects for the shared pieces too. */
import { runtimeSql } from '@/lib/db/client'

export type Sql = ReturnType<typeof runtimeSql>

let handle: Sql | undefined

export function adapterSql(): Sql {
  handle ??= runtimeSql()
  return handle
}

export function setAdapterSql(next: Sql | undefined): void {
  handle = next
}
