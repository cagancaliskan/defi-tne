/* Invariant 2 — 03 §5; 20 §6; 05 §4.1.
   CATALOG the two CHECKs on market.settlement; fees live in their own invoice tables.
   PROBE   a payout on day 29, and a payout netted of anything, are refused by name.
   DATA    every seeded payout is the whole transfer amount, inside 28 days. */
import { afterAll, expect, it } from 'vitest'

import { catalog, closePerimeterDb, constraintNames, describeDb, probe, refusal } from '../helpers/perimeter'

afterAll(closePerimeterDb)

describeDb('Inv 2 · Payout ≤ 28 days after funds_collected_at; payout_amount = abs(transfer_amount) (never netted); fee invoiced separately', () => {
  it('the CHECKs exist by name', async () => {
    expect(await constraintNames('market.settlement')).toEqual(expect.arrayContaining(['settlement_payout_within_28_days', 'settlement_payout_never_netted']))
  })

  it('a payout on day 29 is refused, and a netted payout is refused', async () => {
    const { late, netted } = await probe(async (tx) => {
      // A party under an open reconciliation break would be refused `recon_break_open` by the payout
      // trigger before either CHECK is reached (the gate's Sev-2 break blocks Bosphorus, buyer of gate-pack).
      const [s] = await tx<{ id: string }[]>`
        SELECT st.id::text FROM market.settlement st
         WHERE st.state = 'paid_out' AND st.payout_amount IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM ops.reconciliation_run r
                            WHERE r.status = 'breaks_open' AND r.blocks_counterparty_tenant_id IN (st.tenant_id, st.buyer_tenant_id))
         ORDER BY st.id LIMIT 1`
      expect(s, 'a paid-out settlement in the walkthrough seed').toBeTruthy()
      const late = await refusal(tx, (sp) => sp`UPDATE market.settlement SET payout_at = funds_collected_at + interval '29 days' WHERE id = ${s.id}::uuid`)
      const netted = await refusal(tx, (sp) => sp`UPDATE market.settlement SET payout_amount = abs(transfer_amount) - 1 WHERE id = ${s.id}::uuid`)
      return { late, netted }
    })
    expect(late?.constraint).toBe('settlement_payout_within_28_days')
    expect(netted?.constraint).toBe('settlement_payout_never_netted')
  })

  it('the fee is never a column of the settlement: it is its own invoice, on its own table', async () => {
    const cols = await catalog((sql) => sql<{ column_name: string }[]>`SELECT column_name FROM information_schema.columns WHERE table_schema = 'market' AND table_name = 'settlement'`)
    expect(cols.map((c) => c.column_name).filter((c) => /fee/.test(c))).toEqual([])
    const invoices = await catalog((sql) => sql<{ n: number }[]>`SELECT count(*)::int AS n FROM market.fee_invoice`)
    expect(invoices[0].n).toBeGreaterThan(0)
  })

  it('every seeded payout is the whole transfer amount, inside 28 days', async () => {
    const bad = await catalog((sql) => sql<{ id: string }[]>`
      SELECT id::text FROM market.settlement WHERE payout_at IS NOT NULL
         AND (payout_amount <> abs(transfer_amount) OR payout_at > funds_collected_at + interval '28 days')`)
    expect(bad).toEqual([])
  })
})
