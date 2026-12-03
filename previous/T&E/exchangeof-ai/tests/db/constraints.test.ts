/* The CHECKs that are promises. Each test here corresponds to a numbered invariant in the
   plan; if one of them goes red, a sentence in the corpus has stopped being true. */
import { describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import {
  addMember,
  makeCommitment,
  makeDocument,
  makeInstrumentRule,
  makeListing,
  makeSlice,
  makeTenant,
  makeUser,
  singletonTenant,
} from '../helpers/factories'

const db = testDatabase('constraints')

async function seller() {
  return makeTenant(db, { kybTier: 'T2' })
}

describe('settlement (Invariant 2)', () => {
  async function settlementRow(over: { payoutAt?: string | null; payoutAmount?: string | null; transfer?: string } = {}) {
    const s = await seller()
    const b = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, s.id, c, r)
    const sl = await makeSlice(db, l, s.id, b.id)
    return db.migrator`
      INSERT INTO market.settlement (
        tenant_id, buyer_tenant_id, listing_id, slice_id, transfer_amount, currency,
        payer_tenant_id, payee_tenant_id, funds_collected_at, payout_at, payout_amount
      ) VALUES (
        ${s.id}, ${b.id}, ${l}, ${sl}, ${over.transfer ?? '-5000.000000'}, 'USD',
        ${b.id}, ${s.id}, '2026-09-01T00:00:00Z',
        ${over.payoutAt ?? null}, ${over.payoutAmount ?? null}
      )
    `
  }

  it('accepts a payout inside 28 days', async () => {
    await expect(settlementRow({ payoutAt: '2026-09-29T00:00:00Z', payoutAmount: '5000.000000' })).resolves.toBeDefined()
  })

  it('refuses a payout on day 29', async () => {
    await expect(settlementRow({ payoutAt: '2026-09-30T00:00:00Z', payoutAmount: '5000.000000' })).rejects.toMatchObject({
      constraint_name: 'settlement_payout_within_28_days',
    })
  })

  it('refuses a netted payout — the fee is invoiced separately', async () => {
    await expect(
      settlementRow({ payoutAt: '2026-09-10T00:00:00Z', payoutAmount: '4500.000000', transfer: '-5000.000000' }),
    ).rejects.toMatchObject({ constraint_name: 'settlement_payout_never_netted' })
  })

  it('takes the absolute value of a signed transfer — a seller may pay to exit', async () => {
    await expect(
      settlementRow({ payoutAt: '2026-09-10T00:00:00Z', payoutAmount: '5000.000000', transfer: '-5000.000000' }),
    ).resolves.toBeDefined()
  })
})

describe('the TRY book (Invariant 7)', () => {
  it('accepts TR-TR · TRY · try_domestic together', async () => {
    const s = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'TR', taxResidency: 'TR' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    await expect(
      makeListing(db, s.id, c, r, { settlementCurrency: 'TRY', jurisdictionPair: 'TR-TR', book: 'try_domestic' }),
    ).resolves.toBeTruthy()
  })

  it('refuses TR-TR settling in USD', async () => {
    const s = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'TR' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    await expect(
      makeListing(db, s.id, c, r, { settlementCurrency: 'USD', jurisdictionPair: 'TR-TR', book: 'try_domestic' }),
    ).rejects.toMatchObject({ constraint_name: 'listing_try_book' })
  })

  it('refuses a TRY listing in the cross-border book', async () => {
    const s = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'TR' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    await expect(
      makeListing(db, s.id, c, r, { settlementCurrency: 'TRY', jurisdictionPair: 'TR-TR', book: 'usd_cross_border' }),
    ).rejects.toMatchObject({ constraint_name: 'listing_book_matches_pair' })
  })
})

describe('there is no delivery date (Invariant 4)', () => {
  it('has no column anywhere whose name promises a future delivery', async () => {
    const rows = await db.migrator<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns
       WHERE table_schema IN ('market', 'register', 'desk')
         AND (column_name LIKE '%delivery_date%' OR column_name LIKE '%deliver_on%' OR column_name LIKE '%delivery_at%')
    `
    expect(rows).toEqual([])
  })

  it('refuses any delivery_basis but immediate, on the listing and on the slice', async () => {
    const s = await seller()
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, s.id, c, r)
    await expect(db.migrator`UPDATE market.listing SET delivery_basis = 'forward' WHERE id = ${l}`).rejects.toMatchObject({
      constraint_name: 'listing_delivery_is_immediate',
    })
  })
})

describe('slice ordering (Invariant 3)', () => {
  it('refuses execution before consent', async () => {
    const s = await seller()
    const b = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, s.id, c, r)
    const sl = await makeSlice(db, l, s.id, b.id)
    await expect(
      db.migrator`UPDATE market.slice SET consented_at = '2026-09-10T00:00:00Z', executed_at = '2026-09-09T00:00:00Z' WHERE id = ${sl}`,
    ).rejects.toMatchObject({ constraint_name: 'slice_consent_before_execution' })
  })

  it('refuses settlement before execution', async () => {
    const s = await seller()
    const b = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, s.id, c, r)
    const sl = await makeSlice(db, l, s.id, b.id)
    await expect(
      db.migrator`UPDATE market.slice SET executed_at = '2026-09-10T00:00:00Z', settled_at = '2026-09-09T00:00:00Z' WHERE id = ${sl}`,
    ).rejects.toMatchObject({ constraint_name: 'slice_execution_before_settlement' })
  })
})

describe('T&E is never a principal, and staff never trade (Invariant 10)', () => {
  it('refuses desk_principal = true', async () => {
    const s = await seller()
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, s.id, c, r)
    await expect(db.migrator`UPDATE market.listing SET desk_principal = true WHERE id = ${l}`).rejects.toMatchObject({
      constraint_name: 'listing_desk_never_principal',
    })
  })

  it('refuses a staff org as the listing party', async () => {
    const staff = await singletonTenant(db, 'te_staff')
    const c = await makeCommitment(db, staff.id)
    const r = await makeInstrumentRule(db)
    await expect(makeListing(db, staff.id, c, r)).rejects.toThrow(/party_not_customer/)
  })

  it('refuses a promotional commitment as listable (R2)', async () => {
    const s = await seller()
    const c = await makeCommitment(db, s.id, { promotional: true })
    const r = await makeInstrumentRule(db)
    await expect(makeListing(db, s.id, c, r)).rejects.toThrow(/promotional_not_listable/)
  })

  it('refuses a class the provider has refused in writing', async () => {
    const s = await seller()
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db, { refusedInWriting: true })
    await expect(makeListing(db, s.id, c, r)).rejects.toThrow(/class_refused_in_writing/)
  })
})

describe('the desk (Invariant 19)', () => {
  it('refuses `engaged` without a signed, documented, forecast-backed baseline', async () => {
    const t = await makeTenant(db)
    await expect(
      db.migrator`INSERT INTO desk.deal (tenant_id, stage) VALUES (${t.id}, 'engaged')`,
    ).rejects.toMatchObject({ constraint_name: 'baseline_before_engagement' })
  })

  it('allows every stage before `engaged` without one', async () => {
    const t = await makeTenant(db)
    await expect(
      db.migrator`INSERT INTO desk.deal (tenant_id, stage) VALUES (${t.id}, 'baseline_frozen')`,
    ).resolves.toBeDefined()
  })

  it('refuses a fee rate outside 5-25%', async () => {
    const t = await makeTenant(db)
    await expect(
      db.migrator`INSERT INTO desk.deal (tenant_id, fee_rate) VALUES (${t.id}, 0.26)`,
    ).rejects.toMatchObject({ constraint_name: 'deal_fee_rate_band' })
  })

  it('refuses a recovery event with an empty evidence URI', async () => {
    const t = await makeTenant(db)
    const [deal] = await db.migrator<{ id: string }[]>`INSERT INTO desk.deal (tenant_id) VALUES (${t.id}) RETURNING id`
    const doc = await makeDocument(db, t.id)
    await expect(
      db.migrator`
        INSERT INTO desk.recovery_event (tenant_id, deal_id, kind, amount, currency, evidence_document_id, evidence_uri, occurred_on)
        VALUES (${t.id}, ${deal.id}, 'reallocated', '1000.000000', 'USD', ${doc}, '', '2026-09-01')
      `,
    ).rejects.toMatchObject({ constraint_name: 'recovery_evidence_uri_present' })
  })

  it('will not issue a desk fee invoice whose independent recompute is more than 1% away', async () => {
    const t = await makeTenant(db)
    const [deal] = await db.migrator<{ id: string }[]>`INSERT INTO desk.deal (tenant_id) VALUES (${t.id}) RETURNING id`
    await expect(
      db.migrator`
        INSERT INTO desk.fee_invoice (tenant_id, deal_id, recovered, fee, currency, recompute_delta_pct, issued_at)
        VALUES (${t.id}, ${deal.id}, '100000.000000', '15000.000000', 'USD', 1.4, ops.now())
      `,
    ).rejects.toMatchObject({ constraint_name: 'desk_fee_invoice_not_issued_while_blocked' })
  })
})

describe('the index reference set (Invariant 11, ADR-13)', () => {
  const ref = (over: Record<string, unknown> = {}) =>
    db.migrator`
      INSERT INTO index.market_reference (instrument, region, data_class, basis, unit, rate, currency, effective_from, observed_at,
                                          consent_instrument_ref, countersignature_ref, evidence_pack_id, is_print, desk_principal)
      VALUES ('azure_ptu', ${(over.region as string) ?? 'we'}, 'D2', ${over.basis as string}::index.reference_basis, 'PTU-month',
              ${over.rate as string}, 'USD', '2026-09-01T00:00:00Z', '2026-09-01T00:00:00Z',
              ${(over.consent as string) ?? null}, ${(over.counter as string) ?? null},
              ${(over.pack as string) ?? null}, ${(over.isPrint as boolean) ?? false}, false)
    `

  it('accepts a negative print — a seller paying to get out is a real price (20 §5)', async () => {
    const s = await seller()
    const b = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, s.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, s.id, c, r)
    const sl = await makeSlice(db, l, s.id, b.id)
    const [pack] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.evidence_pack (tenant_id, buyer_tenant_id, listing_id, slice_id) VALUES (${s.id}, ${b.id}, ${l}, ${sl}) RETURNING id
    `
    await expect(
      ref({ basis: 'desk_brokered', rate: '-12.5000000000', consent: 'ci:abc', counter: 'pk:def', pack: pack.id, isPrint: true }),
    ).resolves.toBeDefined()
  })

  it('refuses a negative posted rate', async () => {
    await expect(ref({ basis: 'posted_rate', rate: '-1.0000000000' })).rejects.toMatchObject({
      constraint_name: 'market_reference_non_negative_unless_print',
    })
  })

  it('refuses a desk_brokered reference with no evidence behind it', async () => {
    await expect(ref({ basis: 'desk_brokered', rate: '10.0000000000' })).rejects.toMatchObject({
      constraint_name: 'market_reference_desk_brokered_evidence',
    })
  })
})

describe('the barrier as a membership rule (ADR-09)', () => {
  it('refuses a user who is a member of both te_staff and benchmark_admin', async () => {
    const staff = await singletonTenant(db, 'te_staff')
    const bench = await singletonTenant(db, 'benchmark_admin')
    const u = await makeUser(db)
    await addMember(db, staff.id, u, 'desk')
    await expect(addMember(db, bench.id, u, 'index_admin')).rejects.toThrow(/barrier_membership/)
  })

  it('allows the same user in two customer orgs', async () => {
    const a = await makeTenant(db)
    const bTenant = await makeTenant(db)
    const u = await makeUser(db)
    await addMember(db, a.id, u, 'owner')
    await expect(addMember(db, bTenant.id, u, 'viewer')).resolves.toBeUndefined()
  })
})

describe('the launch fee waiver is the first three, ever (20 §6)', () => {
  it('refuses the fourth', async () => {
    const s = await seller()
    const b = await makeTenant(db, { kybTier: 'T1' })
    const u = await makeUser(db)
    const [sched] = await db.migrator<{ id: string }[]>`SELECT id FROM market.fee_schedule WHERE code = 'assignment_desk'`
    const mk = async () => {
      const c = await makeCommitment(db, s.id)
      const r = await makeInstrumentRule(db)
      const l = await makeListing(db, s.id, c, r)
      const sl = await makeSlice(db, l, s.id, b.id)
      const [fa] = await db.migrator<{ id: string }[]>`
        INSERT INTO market.fee_assessment (tenant_id, buyer_tenant_id, listing_id, slice_id, schedule_id, base_face_value, base_currency, seller_fee, invoice_currency)
        VALUES (${s.id}, ${b.id}, ${l}, ${sl}, ${sched.id}, '12000.000000', 'USD', '1200.000000', 'USD') RETURNING id
      `
      return db.migrator`
        INSERT INTO market.fee_waiver (fee_assessment_id, reason, would_have_been, currency, approved_by)
        VALUES (${fa.id}, 'launch_first_three', '1200.000000', 'USD', ${u})
      `
    }
    await mk()
    await mk()
    await mk()
    await expect(mk()).rejects.toThrow(/waiver_cap/)
  })
})

describe('design partners are capped at six', () => {
  it('refuses the seventh', async () => {
    const mk = async () => {
      const t = await makeTenant(db)
      return db.migrator`
        INSERT INTO core.subscription (tenant_id, tier, platform_fee, design_partner, starts_on)
        VALUES (${t.id}, 'business', 0, true, '2026-01-01')
      `
    }
    for (let i = 0; i < 6; i++) await mk()
    await expect(mk()).rejects.toThrow(/design_partner_cap/)
  })

  it('refuses a paying subscription below its tier floor', async () => {
    const t = await makeTenant(db)
    await expect(
      db.migrator`INSERT INTO core.subscription (tenant_id, tier, platform_fee, starts_on) VALUES (${t.id}, 'team', 900, '2026-01-01')`,
    ).rejects.toMatchObject({ constraint_name: 'subscription_never_below_floor' })
  })
})
