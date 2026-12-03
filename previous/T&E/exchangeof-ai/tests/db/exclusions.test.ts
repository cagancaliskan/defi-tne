/* EXCLUDE constraints. Two overlapping truths for the same key is the failure mode these
   prevent: two list rates for the same model on the same day, two instrument rules for the
   same provider/instrument/region, two posted references for the same series window. */
import { describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeTenant } from '../helpers/factories'

const db = testDatabase('exclusions')

const pricePoint = (db_: typeof db, over: { from: string; to?: string | null; model?: string; tenantId?: string | null }) =>
  db_.migrator`
    INSERT INTO register.price_point (tenant_id, provider, model, class, unit, rate, currency, rate_basis, observed_at, effective_from, effective_to)
    VALUES (${over.tenantId ?? null}, 'anthropic', ${over.model ?? 'claude-sonnet-x'}, 'input_uncached', '$/M dTok',
            '3.0000000000', 'USD', 'list', ${over.from}, ${over.from}, ${over.to ?? null})
  `

describe('register.price_point', () => {
  it('refuses two overlapping rows for the same key', async () => {
    await pricePoint(db, { from: '2026-01-01T00:00:00Z', to: '2026-06-01T00:00:00Z' })
    await expect(pricePoint(db, { from: '2026-03-01T00:00:00Z', to: '2026-09-01T00:00:00Z' })).rejects.toMatchObject({
      constraint_name: 'price_point_no_overlap',
    })
  })

  it('accepts adjacent windows', async () => {
    await pricePoint(db, { from: '2025-01-01T00:00:00Z', to: '2025-06-01T00:00:00Z', model: 'adjacent' })
    await expect(
      pricePoint(db, { from: '2025-06-01T00:00:00Z', to: '2025-09-01T00:00:00Z', model: 'adjacent' }),
    ).resolves.toBeDefined()
  })

  it('keeps a tenant row and the global row apart', async () => {
    const t = await makeTenant(db)
    await pricePoint(db, { from: '2024-01-01T00:00:00Z', model: 'tenant-vs-global' })
    await expect(
      pricePoint(db, { from: '2024-01-01T00:00:00Z', model: 'tenant-vs-global', tenantId: t.id }),
    ).resolves.toBeDefined()
  })
})

describe('register.instrument_list_rate', () => {
  const listRate = (from: string, to: string | null, region = 'we') =>
    db.migrator`
      INSERT INTO register.instrument_list_rate (instrument, region, data_class, unit, rate, currency, observed_at, effective_from, effective_to)
      VALUES ('azure_ptu', ${region}, 'D2', 'PTU-month', '150.0000000000', 'USD', ${from}, ${from}, ${to})
    `

  it('refuses two overlapping list rates', async () => {
    await listRate('2026-01-01T00:00:00Z', '2026-06-01T00:00:00Z')
    await expect(listRate('2026-02-01T00:00:00Z', null)).rejects.toMatchObject({
      constraint_name: 'instrument_list_rate_no_overlap',
    })
  })

  it('lets two regions overlap', async () => {
    await listRate('2026-01-01T00:00:00Z', null, 'us-east')
    await expect(listRate('2026-01-01T00:00:00Z', null, 'us-west')).resolves.toBeDefined()
  })
})

describe('market.instrument_rule', () => {
  const rule = (from: string, to: string | null, region = 'we') =>
    db.migrator`
      INSERT INTO market.instrument_rule (provider, instrument, region, data_class, unit, effective_from, effective_to)
      VALUES ('azure_foundry', 'azure_ptu', ${region}, 'D2', 'PTU-month', ${from}, ${to})
    `

  it('refuses two rules covering the same instrument at the same time', async () => {
    await rule('2026-01-01T00:00:00Z', null)
    await expect(rule('2026-05-01T00:00:00Z', null)).rejects.toMatchObject({
      constraint_name: 'instrument_rule_no_overlap',
    })
  })
})

describe('index.market_reference', () => {
  const ref = (basis: string, from: string, region = 'we') =>
    db.migrator`
      INSERT INTO index.market_reference (instrument, region, data_class, basis, unit, rate, currency, effective_from, observed_at)
      VALUES ('azure_ptu', ${region}, 'D2', ${basis}::index.reference_basis, 'PTU-month', '100.0000000000', 'USD', ${from}, ${from})
    `

  it('refuses two overlapping posted rows', async () => {
    await ref('posted_rate', '2026-01-01T00:00:00Z')
    await expect(ref('posted_rate', '2026-02-01T00:00:00Z')).rejects.toMatchObject({
      constraint_name: 'market_reference_no_overlap',
    })
  })

  it('lets prints overlap — two trades on the same day are two observations (ADR-13)', async () => {
    const [{ id: refA }] = await db.migrator<{ id: string }[]>`
      INSERT INTO index.market_reference (instrument, region, data_class, basis, unit, rate, currency, effective_from, observed_at)
      VALUES ('azure_ptu', 'prints', 'D2', 'venue_print', 'PTU-month', '90.0000000000', 'USD', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')
      RETURNING id
    `
    expect(refA).toBeTruthy()
    await expect(ref('venue_print', '2026-01-01T00:00:00Z', 'prints')).resolves.toBeDefined()
  })
})

describe('market.fee_schedule', () => {
  it('refuses a second row for the same code in an overlapping window', async () => {
    await expect(
      db.migrator`
        INSERT INTO market.fee_schedule (code, price_mode, seller_rate, buyer_rate, engine, effective_from)
        VALUES ('assignment_desk', 'desk', 0.12, 0, 'face_value', '2026-06-01T00:00:00Z')
      `,
    ).rejects.toMatchObject({ constraint_name: 'fee_schedule_no_overlap' })
  })
})
