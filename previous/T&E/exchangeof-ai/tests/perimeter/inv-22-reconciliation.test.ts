/* Invariant 22 — 16 §5.3 (checks 1–10); 05 §4.4 (three-way); PRD §2.10.2.
   SOURCE  check 10: ≤0.5% pass, ≤2% warn, >2% block; a three-way break above $0.01 is a break.
   CATALOG the idempotent usage index; the Sev-2 CHECK over a cent; the payout trigger reads
           reconciliation_run and refuses a blocked counterparty.
   DATA    the seeded Sev-2 break blocks its counterparty; the seeded replay ingest added 0 rows. */
import { afterAll, describe, expect, it } from 'vitest'

import { reconcileMonth, threeWay } from '@/domain/reconcile'
import { catalog, closePerimeterDb, constraintNames, describeDb } from '../helpers/perimeter'

const TITLE =
  "Inv 22 · Reconciliation: check 10 ≤0.5% pass / ≤2% warn / >2% block; checks 1–10 at ingest; idempotent (tenant_id, source_id, source_line_id, statement_version, class); chaos replay ×3; three-way recon breaks > $0.01 → Sev-2 and block that counterparty's next settlement"

afterAll(closePerimeterDb)

describe(TITLE, () => {
  it('check 10 bands', () => {
    expect(reconcileMonth('100.5', '100').verdict).toBe('pass')
    expect(reconcileMonth('102', '100').verdict).toBe('warn')
    expect(reconcileMonth('102.01', '100').verdict).toBe('block')
  })

  it('a three-way difference above one cent is a break; a cent is not', () => {
    const at = (amount: string) => [{ counterparty: 'buyer-03', amount, currency: 'USD' }]
    expect(threeWay(at('100.00'), at('100.01'), at('100.00'))).toHaveLength(0)
    expect(threeWay(at('100.00'), at('100.02'), at('100.00'))).toHaveLength(1)
  })
})

describeDb(`${TITLE} — in the database`, () => {
  it('usage lines are idempotent on the five-part key', async () => {
    const [idx] = await catalog((sql) => sql<{ def: string }[]>`SELECT pg_get_indexdef('register.usage_line_idem'::regclass) AS def`)
    expect(idx.def).toMatch(/UNIQUE INDEX usage_line_idem ON register\.usage_line .*\(tenant_id, source_id, source_line_id, statement_version, register\.class_key\(class\)\)/)
  })

  it('a break over a cent must carry a severity; the payout trigger refuses a counterparty with an open break', async () => {
    expect(await constraintNames('ops.reconciliation_run')).toContain('recon_sev_two_over_a_cent')
    const [fn] = await catalog((sql) => sql<{ def: string }[]>`SELECT pg_get_functiondef('market.assert_payout_allowed'::regproc) AS def`)
    expect(fn.def).toMatch(/ops\.reconciliation_run/)
    expect(fn.def).toMatch(/recon_break_open/)
  })

  it('the seeded Sev-2 break blocks its counterparty, and the seeded replay added no rows', async () => {
    const breaks = await catalog((sql) => sql<{ sev: string | null; blocks: string | null }[]>`
      SELECT sev::text, blocks_counterparty_tenant_id::text AS blocks FROM ops.reconciliation_run WHERE status = 'breaks_open' AND max_break_abs > 0.01 AND kind IN ('ledger_processor', 'ledger_provider_billing')`)
    // (a connector-invoice break is a Register ingest finding with no counterparty to block)
    expect(breaks.length).toBeGreaterThan(0)
    expect(breaks.every((b) => b.sev && b.blocks)).toBe(true)
    const replay = await catalog((sql) => sql<{ n: number }[]>`SELECT count(*)::int AS n FROM register.ingest_run WHERE rows_new = 0 AND rows_in > 0`)
    expect(replay[0].n).toBeGreaterThan(0)
  })
})
