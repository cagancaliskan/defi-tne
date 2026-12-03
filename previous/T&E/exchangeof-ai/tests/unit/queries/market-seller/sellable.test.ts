/* `sellRefusalOf` — the Sell picker's one question per commitment (lib/queries/market-seller/
   sellable.ts; the transfer walk Z8, 10 Oct 2026).

   What is proved:
     · the refusal is the wizard's own (`commitmentRefusal`), unchanged — Home's Sell rows still
       read `refusal === null`;
     · `askOnSell` is true exactly when the ONLY reason is a missing sell term (the committed rate,
       the model lock): a commitment saved with its seven basics, all 18 terms "Not entered yet",
       is offered on the picker, because the Sell screen asks both terms itself;
     · any other reason behind the missing terms (ended, under 120 days, promotional, no rule, no
       consent authority, a committed rate outside the sanity band) keeps it off the picker. */
import { describe, expect, it, vi } from 'vitest'

// The module also holds the database read; this file asks only its pure half.
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), authSql: () => ({}), loadClockOverride: async () => null }))

import { PENDING_TERMS } from '@/domain/register/terms'
import { sellRefusalOf } from '@/lib/queries/market-seller/sellable'

const TODAY = '2026-10-10'
const RULE = {
  instrument: 'azure_ptu' as const, refusedInWriting: false, consentCycleDaysP50: null, priceMode: 'desk' as const,
  minLot: '1', divisible: false, buyerGuarantee: false, unit: 'ptu_month',
}
/** Zeynep's new commitment (walk Z3): the seven basics saved, every other term not entered. */
const NEW = { promotional: false, dataQuality: 'unverified', endsOn: '2027-09-30', committedRate: null, termsPending: [...PENDING_TERMS] as string[] }

describe('sellRefusalOf — offered on the picker when only a sell term is missing', () => {
  it('a commitment just saved: refused `terms_not_entered`, and asked on Sell', () => {
    const r = sellRefusalOf(NEW, RULE, TODAY, true)
    expect(r.refusal).toEqual({ code: 'terms_not_entered', detail: 'committed_rate,model_locked' })
    expect(r.askOnSell).toBe(true)
  })

  it('only the model lock pending, a rate inside the band: asked on Sell', () => {
    const r = sellRefusalOf({ ...NEW, committedRate: '150', listRate: '150', termsPending: ['model_locked', 'rollover'] }, RULE, TODAY, true)
    expect(r).toEqual({ refusal: { code: 'terms_not_entered', detail: 'model_locked' }, askOnSell: true })
  })

  it('the committed rate missing but not pending: asked on Sell too', () => {
    const r = sellRefusalOf({ ...NEW, termsPending: [] }, RULE, TODAY, true)
    expect(r).toEqual({ refusal: { code: 'committed_rate_missing' }, askOnSell: true })
  })

  it('nothing missing: no refusal, nothing to ask', () => {
    expect(sellRefusalOf({ ...NEW, committedRate: '150', listRate: '150', termsPending: ['rollover'] }, RULE, TODAY, true)).toEqual({ refusal: null, askOnSell: false })
  })

  it('another reason behind the missing terms keeps it off the picker', () => {
    // Ended, or under the 120 days a transfer needs.
    expect(sellRefusalOf({ ...NEW, endsOn: '2026-10-01' }, RULE, TODAY, true).askOnSell).toBe(false)
    expect(sellRefusalOf({ ...NEW, endsOn: '2026-12-01' }, RULE, TODAY, true).askOnSell).toBe(false)
    // No consent authority on the register.
    expect(sellRefusalOf(NEW, RULE, TODAY, false).askOnSell).toBe(false)
    // A rate already on file, outside the sanity band, with the model lock pending.
    expect(sellRefusalOf({ ...NEW, committedRate: '150', listRate: '1500', termsPending: ['model_locked'] }, RULE, TODAY, true).askOnSell).toBe(false)
    // Promotional, or no instrument rule: refused before the terms are asked at all.
    expect(sellRefusalOf({ ...NEW, promotional: true }, RULE, TODAY, true)).toEqual({ refusal: { code: 'promotional' }, askOnSell: false })
    expect(sellRefusalOf(NEW, null, TODAY, true)).toEqual({ refusal: { code: 'instrument_unmapped' }, askOnSell: false })
  })
})
