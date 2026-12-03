/* SECURITY-R1 SEC-L3 — the pure halves, without a database. The database halves (0604's
   triggers, the operations end to end) are tests/db/transfers-integrity.test.ts.

     SEC-029  the Public Suffix List: `.com.tr` is not one company, `anadolu.example` is
     SEC-030  the book is read from both parties
     SEC-010  a rate converted with the dated FX row, never 1:1
     SEC-028  the funding window: two business days, the deadline day still funds
     SEC-008  a customer's blockers never name a halt or a break
     SEC-042  a buyer never reads a core refusal's detail
     SEC-025  the price screen at match, over the listing's own basis
     SEC-026  the lift form carries the ask the buyer saw
     SEC-050  the evidence JSON route answers the market area first */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))

const route = vi.hoisted(() => ({
  session: null as null | Record<string, unknown>,
  refused: false,
  areaCalls: [] as string[],
  reads: 0,
}))
vi.mock('@/lib/auth/session', () => ({
  getSession: async () => route.session,
  requireSession: async () => route.session,
  NotSignedIn: class extends Error {},
  NotPermitted: class extends Error {},
}))
vi.mock('@/components/auth/customer-gate', () => ({
  areaRefusedInHandler: async (_s: unknown, current: string) => {
    route.areaCalls.push(current)
    return route.refused
  },
}))
vi.mock('@/lib/queries/transfers/slice', async (orig) => {
  const real = await orig<typeof import('@/lib/queries/transfers/slice')>()
  return {
    ...real,
    evidenceView: async () => {
      route.reads++
      return null
    },
  }
})

import { dec } from '@/domain/decimal'
import { bookForParties, convertAmount } from '@/domain/fx'
import { fundingDeadline, fundingLapsed, gSliceExpired } from '@/domain/lifecycle'
import { publicSuffix, registrableDomain } from '@/lib/transfers/public-suffix'
import { PSL_ICANN_RULES, PSL_ICANN_SHA256 } from '@/lib/transfers/public-suffix-data'
import { quarterOf, registrableDomain as matchRegistrable } from '@/lib/actions/transfers/core/match'
import { screenListingPrice } from '@/lib/actions/transfers/core/screen'
import { BUYER_VISIBLE_DETAIL, BuyerBidLiftInput, DeskConsentResponseInput, toBuyerState } from '@/lib/actions/transfers/doors'
import { refused } from '@/lib/actions/transfers/state'
import { corpusRule, REASON_RULES } from '@/lib/actions/lifecycle/types'
import { blockersForCustomer } from '@/lib/queries/transfers/slice'
import { createHash } from 'node:crypto'

const ROOT = join(__dirname, '..', '..', '..')

describe('SEC-029 · the Public Suffix List', () => {
  it('is the vendored ICANN section, unchanged since it was vendored', () => {
    const rules = PSL_ICANN_RULES.split(/\s+/).filter(Boolean)
    expect(rules.length).toBeGreaterThan(7000)
    expect(createHash('sha256').update(rules.join('\n'), 'utf8').digest('hex')).toBe(PSL_ICANN_SHA256)
  })

  it.each([
    ['enerji.anadolu.com.tr', 'com.tr', 'anadolu.com.tr'],
    ['perakende.anadolu.com.tr', 'com.tr', 'anadolu.com.tr'],
    ['alpha.com.tr', 'com.tr', 'alpha.com.tr'],
    ['www.lakeshore.co.uk', 'co.uk', 'lakeshore.co.uk'],
    ['enerji.anadolu.example', 'example', 'anadolu.example'],
    ['Northwind.COM.', 'com', 'northwind.com'],
    ['a.b.ck', 'b.ck', 'a.b.ck'],
    ['x.www.ck', 'ck', 'www.ck'],
  ])('%s → suffix %s, registrable %s', (host, suffix, reg) => {
    expect(publicSuffix(host)).toBe(suffix)
    expect(registrableDomain(host)).toBe(reg)
    expect(matchRegistrable(host)).toBe(reg)
  })

  it('two unrelated Turkish companies are two groups; two arms of one are one', () => {
    expect(registrableDomain('alpha.com.tr')).not.toBe(registrableDomain('beta.com.tr'))
    expect(registrableDomain('enerji.anadolu.com.tr')).toBe(registrableDomain('perakende.anadolu.com.tr'))
  })

  it('a bare public suffix or nonsense has no registrable domain', () => {
    for (const bad of ['com.tr', 'com', '', '   ', null, 'a..b.com', 'user@evil.com', 'http://x.com']) expect(registrableDomain(bad as string | null)).toBeNull()
  })

  it('punycode reads as the Unicode the list is written in', () => {
    expect(registrableDomain('shop.xn--fiqs8s')).toBe('shop.xn--fiqs8s'.replace('xn--fiqs8s', '中国'))
  })
})

describe('SEC-030 · the book from both parties', () => {
  it('TR↔TR clears in TRY; anything else in USD', () => {
    expect(bookForParties('TR', 'TR')).toEqual({ book: 'try_domestic', currency: 'TRY' })
    expect(bookForParties('tr ', 'TR')).toEqual({ book: 'try_domestic', currency: 'TRY' })
    expect(bookForParties('TR', 'GB')).toEqual({ book: 'usd_cross_border', currency: 'USD' })
    expect(bookForParties('US', 'TR')).toEqual({ book: 'usd_cross_border', currency: 'USD' })
    expect(bookForParties('US', 'US')).toEqual({ book: 'usd_cross_border', currency: 'USD' })
  })
})

describe('SEC-010 · a rate in another currency', () => {
  const usdTry = { id: 'fx', base: 'USD', quote: 'TRY', rateDate: '2026-09-01', rate: '40' }
  it('converts USD→TRY and back with the dated row, and passes the same currency through', () => {
    expect(convertAmount('120', 'USD', 'TRY', usdTry).toString()).toBe('4800')
    expect(convertAmount('4800', 'TRY', 'USD', usdTry).toString()).toBe('120')
    expect(convertAmount('7', 'USD', 'USD', null).toString()).toBe('7')
  })
  it('refuses rather than assume 1:1', () => {
    expect(() => convertAmount('1', 'USD', 'TRY', null)).toThrow(/dated fx_rate/)
    expect(() => convertAmount('1', 'EUR', 'TRY', usdTry)).toThrow(/does not price/)
  })
})

describe('SEC-028 · the funding window', () => {
  it('two business days from the consent; the deadline day still funds', () => {
    // Monday 14 Sep 2026 → Wednesday 16 Sep.
    expect(fundingDeadline('2026-09-14T09:00:00.000Z')).toBe('2026-09-16')
    expect(fundingLapsed('2026-09-14T09:00:00.000Z', '2026-09-16')).toBe(false)
    expect(fundingLapsed('2026-09-14T09:00:00.000Z', '2026-09-17')).toBe(true)
    // Friday → the following Tuesday.
    expect(fundingDeadline('2026-09-18T09:00:00.000Z')).toBe('2026-09-22')
  })
  it('the expiry guard passes on a lapsed window as on a passed transfer_by, and says which', () => {
    expect(gSliceExpired({ today: '2026-09-17', transferBy: '2027-03-31' })[0].passed).toBe(false)
    const lapsed = gSliceExpired({ today: '2026-09-17', transferBy: '2027-03-31', fundingLapsed: true })[0]
    expect(lapsed.passed).toBe(true)
    expect(lapsed.detail).toMatch(/funding/)
    expect(gSliceExpired({ today: '2027-04-01', transferBy: '2027-03-31' })).toEqual([{ guard: 'g_slice_expired.past_transfer_by', passed: true }])
  })
})

describe('SEC-008 · a customer is told “under review”', () => {
  it('never names a halt or a break; the payee reads its own hold, the other party does not', () => {
    const codes = ['halt_open', 'recon_break_open', 'payout_held', 'payout_past_deadline']
    expect(blockersForCustomer(codes, true)).toEqual(['payout_under_review', 'payout_held', 'payout_past_deadline'])
    expect(blockersForCustomer(codes, false)).toEqual(['payout_under_review', 'payout_past_deadline'])
    expect(blockersForCustomer(['settlement_check_failed'], false)).toEqual(['settlement_check_failed'])
    // Fix round: a payee that may not trade is under review to both parties, never named.
    expect(blockersForCustomer(['party_suspended', 'payout_held'], true)).toEqual(['payout_under_review', 'payout_held'])
    expect(blockersForCustomer(['party_suspended'], false)).toEqual(['payout_under_review'])
  })
  it('the neutral code is catalogued with a rule that names neither', () => {
    expect(REASON_RULES.payout_under_review).toBeTruthy()
    expect(REASON_RULES.payout_under_review).not.toMatch(/halt|break|sanction|reconcil/i)
  })
})

describe('SEC-042 · a buyer reads the code and the rule, never the core detail', () => {
  const codes = [...readFileSync(join(ROOT, 'lib/actions/transfers/core/match.ts'), 'utf8').matchAll(/TransferRefusal\('([a-z0-9_]+)'/g)].map((m) => m[1])
  it('covers every refusal createMatch can throw', () => {
    expect(codes.length).toBeGreaterThan(15)
    expect(BUYER_VISIBLE_DETAIL.size).toBe(0)
  })
  it.each([...new Set(codes)].map((c) => [c]))('%s: detail is the rule alone', (code) => {
    const state = toBuyerState(refused(code, 'SECRET: listing at intake; share 0.93 > 0.20; seller quote on listing X'))
    expect(state.status).toBe('refused')
    if (state.status === 'refused') {
      expect(state.detail).toBe(corpusRule(code))
      expect(state.detail ?? '').not.toContain('SECRET')
    }
  })
})

describe('SEC-025 · the price screen at match', () => {
  const basis = {
    kind: 'list_rate_equivalent',
    instrument_list_rate_id: 'lr',
    rate_basis: 'list',
    list_rate: '200',
    list_rate_currency: 'USD',
    observed_at: '2026-09-01T00:00:00.000Z',
    source: 'test',
    derived: false,
    fx: null,
    forecast_as_of: null,
    facts: { structure: 'prepaid', listRate: '200.0000000000', committedRate: '120.0000000000', exitCostPerUnit: null, useValuePerUnit: '0', fees: { sellerRate: '0.1000', buyerRate: '0' } },
    fee_schedule_code: 'assignment_desk',
    fee_provenance: 'EST',
  }
  const listing = (over: Partial<{ basis: unknown; kind: string | null; screen: unknown }> = {}) => ({
    id: 'l',
    corridor_reference_basis: over.basis === undefined ? JSON.stringify(basis) : (over.basis as string | null),
    screen_comparator_kind: over.kind ?? 'list_rate_equivalent',
    screen_basis: over.screen ?? null,
  })
  it('red below 40% of list or 45% of the seller’s own rate; green above both', () => {
    expect(screenListingPrice(listing(), dec('30')).band).toBe('red')
    expect(screenListingPrice(listing(), dec('50')).band).toBe('red') // 0.25 × list, and under 54 = 0.45 × 120
    expect(screenListingPrice(listing(), dec('90')).band).toBe('green')
  })
  it('an index screen reads the stored comparator and can hold amber', () => {
    const idx = listing({ kind: 'index', screen: { comparatorValue: '100', comparatorRef: 'TE.x', observedAt: '2026-09-01T00:00:00.000Z' } })
    expect(screenListingPrice(idx, dec('55')).band).toBe('amber') // 0.55 I
    expect(screenListingPrice(idx, dec('70')).band).toBe('green')
    expect(screenListingPrice(idx, dec('40')).band).toBe('red')
  })
  it('a listing no wizard made (no basis) is not re-screened here', () => {
    expect(screenListingPrice(listing({ basis: null }), dec('1')).band).toBe('unscreened')
    expect(screenListingPrice(listing({ basis: 'list_rate_equivalent' }), dec('1')).band).toBe('unscreened')
  })
})

describe('SEC-026 / SEC-006 · the doors carry what the core needs', () => {
  it('the lift carries the ask the buyer saw and the most it agreed to pay', () => {
    const parsed = BuyerBidLiftInput.parse({ idempotencyKey: 'k', listingId: '00000000-0000-4000-8000-000000000001', units: '10', expectedAsk: '50.5', maxTotal: '505' })
    expect(parsed).toMatchObject({ expectedAsk: '50.5', maxTotal: '505' })
    // Fix round (verifier 2 #2): the ask the buyer was shown is required — blank or absent is invalid.
    expect(() => BuyerBidLiftInput.parse({ idempotencyKey: 'k', listingId: '00000000-0000-4000-8000-000000000001', units: '10', expectedAsk: '' })).toThrow()
    expect(() => BuyerBidLiftInput.parse({ idempotencyKey: 'k', listingId: '00000000-0000-4000-8000-000000000001', units: '10' })).toThrow()
    expect(() => BuyerBidLiftInput.parse({ idempotencyKey: 'k', listingId: '00000000-0000-4000-8000-000000000001', units: '10', expectedAsk: '1e3' })).toThrow()
  })
  it('the desk’s recorded response can name the provider’s document', () => {
    const parsed = DeskConsentResponseInput.parse({ idempotencyKey: 'k-12345678', consentRequestId: '00000000-0000-4000-8000-000000000002', outcome: 'accepted', responseText: 'ok', documentId: '00000000-0000-4000-8000-000000000003' })
    expect(parsed.documentId).toBe('00000000-0000-4000-8000-000000000003')
  })
  it('the concentration lock is per quarter', () => {
    expect(quarterOf('2026-09-24')).toBe('2026-Q3')
    expect(quarterOf('2027-01-01')).toBe('2027-Q1')
    expect(quarterOf('2026-12-31')).toBe('2026-Q4')
  })
})

describe('SEC-050 · the evidence JSON route answers the market area first', () => {
  const PACK = '00000000-0000-4000-8000-0000000000aa'
  const call = async (packId: string) => {
    const { GET } = await import('@/app/[locale]/(customer)/market/evidence/[packId]/json/route')
    return GET(new Request(`http://x/en/market/evidence/${packId}/json`), { params: Promise.resolve({ locale: 'en', packId }) })
  }
  beforeEach(() => {
    route.session = null
    route.refused = false
    route.areaCalls = []
    route.reads = 0
  })

  it('signed out → 401; a malformed id → 404 before the area is asked', async () => {
    expect((await call(PACK)).status).toBe(401)
    route.session = { userId: 'u', organizationId: 'o', orgType: 'customer', role: 'viewer', sessionId: 's' }
    expect((await call('not-a-uuid')).status).toBe(404)
    expect(route.areaCalls).toEqual([])
  })

  it('a seat the market area refuses (finance, engineer, viewer) → 403, and nothing is read', async () => {
    route.session = { userId: 'u', organizationId: 'o', orgType: 'customer', role: 'finance', sessionId: 's' }
    route.refused = true
    const res = await call(PACK)
    expect(res.status).toBe(403)
    expect(await res.text()).toBe('permission_denied')
    expect(route.areaCalls).toEqual([`/market/evidence/${PACK}`])
    expect(route.reads).toBe(0)
  })

  it('an admitted seat reaches the read (and a pack it cannot see is 404)', async () => {
    route.session = { userId: 'u', organizationId: 'o', orgType: 'customer', role: 'buyer_officer', sessionId: 's' }
    const res = await call(PACK)
    expect(res.status).toBe(404)
    expect(route.reads).toBe(1)
  })
})
