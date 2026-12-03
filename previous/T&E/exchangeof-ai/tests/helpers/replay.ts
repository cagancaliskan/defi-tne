/* The chaos-replay harness (Invariant 22). Loading the same statement three times, with
   duplicate lines inside it and a restatement on top, must add zero rows and move the cost
   by zero. The idempotency is the unique index `usage_line_idem`, so the loader is allowed
   to be naive — it says ON CONFLICT DO NOTHING and the database keeps the promise.

   P3a's CSV adapters will hand real `CanonicalRow[]` to the same shape; until then the
   tests build rows inline. `loadUsage` is deliberately the whole loader: any smarter
   de-duplication in TypeScript would be testing the test. */
import type { TestDb } from './db'

export interface UsageRow {
  sourceId: string
  sourceLineId: string
  statementVersion?: number
  occurredOn: string
  provider: string
  model?: string | null
  billingClass?: string | null
  quantity: string
  unit: 'token' | 'second' | 'request' | 'hour' | 'usd'
  cost: string
  currency: string
}

export interface LoadResult {
  rowsIn: number
  rowsNew: number
  costBefore: string
  costAfter: string
  costDelta: string
}

export async function loadUsage(db: TestDb, tenantId: string, rows: UsageRow[]): Promise<LoadResult> {
  const before = await totalCost(db, tenantId)
  let rowsNew = 0
  for (const r of rows) {
    const inserted = await db.migrator<{ id: string }[]>`
      INSERT INTO register.usage_line (
        tenant_id, source_id, source_line_id, statement_version, occurred_on, provider,
        model, class, quantity, unit, cost, currency
      ) VALUES (
        ${tenantId}, ${r.sourceId}, ${r.sourceLineId}, ${r.statementVersion ?? 1}, ${r.occurredOn},
        ${r.provider}::register.provider_kind, ${r.model ?? null},
        ${r.billingClass ?? null}::register.billing_class,
        ${r.quantity}, ${r.unit}, ${r.cost}, ${r.currency}
      )
      ON CONFLICT DO NOTHING
      RETURNING id
    `
    rowsNew += inserted.length
  }
  const after = await totalCost(db, tenantId)
  return {
    rowsIn: rows.length,
    rowsNew,
    costBefore: before,
    costAfter: after,
    costDelta: (Number(after) - Number(before)).toFixed(6),
  }
}

/** The cost the register actually reports: the latest statement version of every line. */
export async function totalCost(db: TestDb, tenantId: string): Promise<string> {
  const [row] = await db.migrator<{ total: string }[]>`
    SELECT coalesce(sum(cost), 0)::text AS total FROM register.usage_line_current WHERE tenant_id = ${tenantId}
  `
  return row.total
}
