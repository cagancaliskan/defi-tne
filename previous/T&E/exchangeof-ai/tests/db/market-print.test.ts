/* ADR-03 · `market.print(slice_id)` is the one door through the information barrier. It is
   SECURITY DEFINER and callable by app_index, and it refuses before the evidence pack is
   complete — which is the whole reason it exists rather than an INSERT from the index side. */
import { describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import {
  makeCommitment,
  makeDocument,
  makeInstrumentRule,
  makeListing,
  makeSlice,
  makeTenant,
  makeUser,
} from '../helpers/factories'

const db = testDatabase('market-print')

async function tradeToSettled() {
  const seller = await makeTenant(db, { kybTier: 'T2' })
  const buyer = await makeTenant(db, { kybTier: 'T1' })
  const provider = await makeTenant(db, { orgType: 'provider' })
  const c = await makeCommitment(db, seller.id)
  const r = await makeInstrumentRule(db)
  const l = await makeListing(db, seller.id, c, r, { state: 'listed' })
  const sl = await makeSlice(db, l, seller.id, buyer.id, { state: 'settled' })

  await db.migrator`
    INSERT INTO market.match (tenant_id, buyer_tenant_id, listing_id, slice_id, price_per_unit, price_currency, price_mode,
                              ubo_overlap, corridor_snapshot, effective_all_in_per_unit)
    VALUES (${seller.id}, ${buyer.id}, ${l}, ${sl}, '60.0000000000', 'USD', 'desk', false,
            '{"floor":"10","ceiling":"120"}'::jsonb, '60.0000000000')
  `
  const [settlement] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.settlement (tenant_id, buyer_tenant_id, listing_id, slice_id, transfer_amount, currency,
                                   payer_tenant_id, payee_tenant_id, funds_collected_at, payout_at, payout_amount, state)
    VALUES (${seller.id}, ${buyer.id}, ${l}, ${sl}, '6000.000000', 'USD', ${buyer.id}, ${seller.id},
            '2026-09-01T00:00:00Z', '2026-09-05T00:00:00Z', '6000.000000', 'paid_out')
    RETURNING id
  `
  const u = await makeUser(db)
  const [authority] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, channel_established_independently, verified_at, provider_user_id)
    VALUES ('azure_foundry', 'azure_ptu', ${provider.id}, 'A. Person', true, '2026-01-01T00:00:00Z', ${u})
    RETURNING id
  `
  const [cr] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_request (tenant_id, listing_id, slice_id, authority_id, channel, state, responded_at)
    VALUES (${seller.id}, ${l}, ${sl}, ${authority.id}, 'email', 'consented', '2026-08-20T00:00:00Z')
    RETURNING id
  `
  const consentDoc = await makeDocument(db, seller.id, 'consent_instrument')
  const [ci] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.consent_instrument (tenant_id, listing_id, slice_id, consent_request_id, signed_by_authority_id, document_id)
    VALUES (${seller.id}, ${l}, ${sl}, ${cr.id}, ${authority.id}, ${consentDoc})
    RETURNING id
  `
  const execDoc = await makeDocument(db, seller.id, 'execution_confirmation')
  const [ec] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.execution_confirmation (tenant_id, listing_id, slice_id, confirmed_by_authority_id,
                                               op_provisioned, op_billing_reattributed, op_obligation_netted,
                                               buyer_provider_tenant_ref, document_id)
    VALUES (${seller.id}, ${l}, ${sl}, ${authority.id}, true, true, true, 'azure/sub-123', ${execDoc})
    RETURNING id
  `
  const [pack] = await db.migrator<{ id: string }[]>`
    INSERT INTO market.evidence_pack (tenant_id, buyer_tenant_id, listing_id, slice_id, units, unit, instrument)
    VALUES (${seller.id}, ${buyer.id}, ${l}, ${sl}, 100, 'PTU-month', 'azure_ptu')
    RETURNING id
  `
  return { seller, buyer, l, sl, settlement: settlement.id, ci: ci.id, ec: ec.id, pack: pack.id }
}

describe('market.print()', () => {
  it('refuses before the evidence pack is complete', async () => {
    const t = await tradeToSettled()
    await expect(db.migrator`SELECT market.print(${t.sl}::uuid)`).rejects.toThrow(/evidence_pack_incomplete/)
  })

  it('refuses for a slice that does not exist', async () => {
    await expect(
      db.migrator`SELECT market.print('00000000-0000-0000-0000-0000000000ff'::uuid)`,
    ).rejects.toThrow(/slice_unknown/)
  })

  it('writes a desk_brokered reference once every item is there', async () => {
    const t = await tradeToSettled()
    const sellerSchedule = await makeDocument(db, t.seller.id, 'slice_schedule_seller')
    const buyerSchedule = await makeDocument(db, t.buyer.id, 'slice_schedule_buyer')
    const settledPrice = await makeDocument(db, t.seller.id, 'settled_price')
    const attestor = await makeUser(db)
    await db.migrator`
      UPDATE market.evidence_pack
         SET seller_schedule_document_id = ${sellerSchedule},
             buyer_schedule_document_id = ${buyerSchedule},
             consent_instrument_id = ${t.ci},
             execution_confirmation_id = ${t.ec},
             settlement_id = ${t.settlement},
             settled_price_document_id = ${settledPrice},
             ubo_overlap_result = false,
             broker_not_principal_attested_by = ${attestor},
             broker_not_principal_attested_at = ops.now(),
             pack_sha256 = ${'b'.repeat(64)},
             completed_at = ops.now()
       WHERE id = ${t.pack}
    `
    const [complete] = await db.migrator<{ complete: boolean }[]>`SELECT complete FROM market.evidence_pack WHERE id = ${t.pack}`
    expect(complete.complete).toBe(true)

    const [out] = await db.migrator<{ print: string }[]>`SELECT market.print(${t.sl}::uuid) AS print`
    expect(out.print).toMatch(/^[0-9a-f-]{36}$/)

    const [ref] = await db.migrator<{
      basis: string
      is_print: boolean
      desk_principal: boolean
      rank: number
      consent_instrument_ref: string
      countersignature_ref: string
      pair_key: string
    }[]>`
      SELECT basis::text, is_print, desk_principal, rank, consent_instrument_ref, countersignature_ref, pair_key
        FROM index.market_reference WHERE id = ${out.print}
    `
    expect(ref.basis).toBe('desk_brokered')
    expect(ref.is_print).toBe(true)
    expect(ref.desk_principal).toBe(false)
    expect(ref.rank).toBe(2)
    expect(ref.consent_instrument_ref).toContain(':')
    expect(ref.countersignature_ref).toContain('b'.repeat(64))
    expect(ref.pair_key).toMatch(/^[0-9a-f]{64}$/)
  })

  it('is callable by app_index and by nobody else', async () => {
    const grants = await db.migrator<{ grantee: string }[]>`
      SELECT grantee FROM information_schema.role_routine_grants
       WHERE routine_schema = 'market' AND routine_name = 'print' AND privilege_type = 'EXECUTE'
       ORDER BY grantee
    `
    const who = grants.map((g) => g.grantee)
    expect(who).toContain('app_index')
    expect(who).not.toContain('PUBLIC')
    expect(who).not.toContain('app_tenant')
  })
})

describe('the match price lives inside the corridor (20 §5)', () => {
  it('refuses a price above the ceiling', async () => {
    const seller = await makeTenant(db, { kybTier: 'T2' })
    const buyer = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, seller.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, seller.id, c, r, { state: 'listed' })
    const sl = await makeSlice(db, l, seller.id, buyer.id)
    await expect(
      db.migrator`
        INSERT INTO market.match (tenant_id, buyer_tenant_id, listing_id, slice_id, price_per_unit, price_currency, price_mode, ubo_overlap, corridor_snapshot)
        VALUES (${seller.id}, ${buyer.id}, ${l}, ${sl}, '900.0000000000', 'USD', 'desk', false, '{}'::jsonb)
      `,
    ).rejects.toThrow(/price_outside_corridor/)
  })

  it('marks a UBO overlap as not a print (Invariant 10)', async () => {
    const seller = await makeTenant(db, { kybTier: 'T2' })
    const buyer = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, seller.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, seller.id, c, r, { state: 'listed' })
    const sl = await makeSlice(db, l, seller.id, buyer.id)
    const [m] = await db.migrator<{ is_print: boolean }[]>`
      INSERT INTO market.match (tenant_id, buyer_tenant_id, listing_id, slice_id, price_per_unit, price_currency, price_mode, ubo_overlap, corridor_snapshot)
      VALUES (${seller.id}, ${buyer.id}, ${l}, ${sl}, '60.0000000000', 'USD', 'desk', true, '{}'::jsonb)
      RETURNING is_print
    `
    expect(m.is_print).toBe(false)
  })
})

describe('consent is written consent (19 §5)', () => {
  it('refuses an instrument signed by an authority that is not active on the register', async () => {
    const seller = await makeTenant(db, { kybTier: 'T2' })
    const buyer = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, seller.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, seller.id, c, r, { state: 'listed' })
    const sl = await makeSlice(db, l, seller.id, buyer.id)
    const [authority] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.consent_authority (provider, person_name, channel_established_independently, verified_at, active)
      VALUES ('azure_foundry', 'Former Person', true, '2026-01-01T00:00:00Z', false) RETURNING id
    `
    const [cr] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.consent_request (tenant_id, listing_id, slice_id, authority_id, channel)
      VALUES (${seller.id}, ${l}, ${sl}, ${authority.id}, 'email') RETURNING id
    `
    const doc = await makeDocument(db, seller.id)
    await expect(
      db.migrator`
        INSERT INTO market.consent_instrument (tenant_id, listing_id, slice_id, consent_request_id, signed_by_authority_id, document_id)
        VALUES (${seller.id}, ${l}, ${sl}, ${cr.id}, ${authority.id}, ${doc})
      `,
    ).rejects.toThrow(/authority_not_on_register/)
  })
})

describe('execution is all three operations (20 §3)', () => {
  it('refuses a confirmation with one of them missing', async () => {
    const seller = await makeTenant(db, { kybTier: 'T2' })
    const buyer = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, seller.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, seller.id, c, r, { state: 'listed' })
    const sl = await makeSlice(db, l, seller.id, buyer.id)
    const doc = await makeDocument(db, seller.id)
    await expect(
      db.migrator`
        INSERT INTO market.execution_confirmation (tenant_id, listing_id, slice_id, op_provisioned, op_billing_reattributed, op_obligation_netted, buyer_provider_tenant_ref, document_id)
        VALUES (${seller.id}, ${l}, ${sl}, true, true, false, 'ref', ${doc})
      `,
    ).rejects.toMatchObject({ constraint_name: 'execution_three_operations' })
  })
})

describe('quote validity counts from reveal (ADR-12)', () => {
  it('sets valid_until to the rfq deadline + 48 hours, and refuses a late quote', async () => {
    const buyer = await makeTenant(db, { kybTier: 'T1' })
    const seller = await makeTenant(db, { kybTier: 'T2' })
    const r = await makeInstrumentRule(db, { priceMode: 'rfq' })
    const [rfq] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.rfq (tenant_id, instrument_rule_id, units, unit, deadline_at)
      VALUES (${buyer.id}, ${r}, 100, 'PTU-month', '2026-09-20T12:00:00Z') RETURNING id
    `
    const [q] = await db.migrator<{ valid_until: Date }[]>`
      INSERT INTO market.quote (tenant_id, rfq_id, price_per_unit, currency, units, submitted_at)
      VALUES (${seller.id}, ${rfq.id}, '55.0000000000', 'USD', 100, '2026-09-18T09:00:00Z')
      RETURNING valid_until
    `
    expect(q.valid_until.toISOString()).toBe('2026-09-22T12:00:00.000Z')

    const other = await makeTenant(db, { kybTier: 'T2' })
    await expect(
      db.migrator`
        INSERT INTO market.quote (tenant_id, rfq_id, price_per_unit, currency, units, submitted_at)
        VALUES (${other.id}, ${rfq.id}, '50.0000000000', 'USD', 100, '2026-09-21T09:00:00Z')
      `,
    ).rejects.toThrow(/quote_after_deadline/)
  })
})
