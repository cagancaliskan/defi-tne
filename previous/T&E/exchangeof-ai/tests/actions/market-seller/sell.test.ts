/* Sell in three screens (W2-L4; BUILD-SPEC §3.4, §3.10): where every refusal is answered, and
   the checklist's rows — pure, no database.

     · CHECK_ROW_OF answers every code the declaration and the checks behind `sellAction`
       can return, at a checklist row or a form field — never "somewhere above the form";
     · the checklist's rows come in the order a seller fixes them: the organisation's four
       (sellerRefusal's order), then the commitment's (commitmentRefusal's order), then what
       the provider and the corridor say (sellPreview appends those two on screen 1);
     · every unmet row is named at once, and the first unmet one is the refusal the action
       would give — the page and the server never disagree about why. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { MARKET_SELLER_REFUSALS } from '@/lib/actions/market-seller/refusals'
import {
  CHECK_FIELDS,
  CHECK_ROWS,
  CHECK_ROW_OF,
  DECLARE_REFUSALS,
  PRICE_CHECK_REFUSALS,
  commitmentChecks,
  commitmentRefusal,
  isCheckField,
  sellerRefusal,
  standingChecks,
  type CommitmentFacts,
  type InstrumentRuleFacts,
  type SellerStanding,
} from '@/lib/actions/market-seller/rules'

const TODAY = '2026-09-14'
const RULE: InstrumentRuleFacts = { instrument: 'azure_ptu', refusedInWriting: false, consentCycleDaysP50: null, priceMode: 'desk', minLot: '1', divisible: false, buyerGuarantee: false, unit: 'PTU-month' }
const COMMITMENT: CommitmentFacts = { promotional: false, dataQuality: 'verified', endsOn: '2027-06-30', committedRate: '100', sourceDocumentId: 'doc' }
const STANDING: SellerStanding = { tier: 'T2', finalitySigned: true, payoutTrusted: true, suspended: false }

describe('CHECK_ROW_OF — every refusal is answered in place', () => {
  it('covers every code the declaration and the checks behind sellAction can return', () => {
    for (const code of [...DECLARE_REFUSALS, ...PRICE_CHECK_REFUSALS]) expect(CHECK_ROW_OF[code], code).toBeDefined()
  })

  it('every listed code is a real refusal with a corpus rule', () => {
    for (const code of [...DECLARE_REFUSALS, ...PRICE_CHECK_REFUSALS]) expect(MARKET_SELLER_REFUSALS[code], code).toBeTruthy()
  })

  it('every target is a checklist row or a form field', () => {
    for (const target of Object.values(CHECK_ROW_OF)) {
      expect([...CHECK_ROWS, ...CHECK_FIELDS] as string[], String(target)).toContain(target)
    }
    expect(isCheckField('price')).toBe(true)
    expect(isCheckField('verified')).toBe(false)
  })

  it('a field is wrong at its field: units, the receipt, the price', () => {
    expect(CHECK_ROW_OF.listing_cap_exceeded).toBe('units')
    expect(CHECK_ROW_OF.below_min_lot).toBe('units')
    expect(CHECK_ROW_OF.key_material_refused).toBe('receipt')
    expect(CHECK_ROW_OF.probe_receipt_required).toBe('receipt')
    expect(CHECK_ROW_OF.stolen_inventory_red).toBe('price')
  })

  it('every standing and commitment refusal has its own checklist row', () => {
    for (const code of ['tier_required', 'finality_ack_missing', 'no_trusted_payout_account', 'seller_suspended'] as const) {
      expect(isCheckField(CHECK_ROW_OF[code]!), code).toBe(false)
    }
    for (const code of ['promotional', 'instrument_unmapped', 'terms_not_entered', 'expired_commitment', 'class_refused_in_writing', 'authority_unknown', 'under_120_days', 'committed_rate_missing', 'committed_rate_out_of_range'] as const) {
      expect(isCheckField(CHECK_ROW_OF[code]!), code).toBe(false)
    }
  })
})

describe('the checklist rows (sellPreview order)', () => {
  it('the organisation first, in sellerRefusal\'s order', () => {
    expect(standingChecks(STANDING).map((r) => r.row)).toEqual(['seller_tier', 'finality', 'payout', 'not_suspended'])
    expect(standingChecks(STANDING).every((r) => r.met)).toBe(true)
  })

  it('then the commitment, in commitmentRefusal\'s order; transferable and consent only with an instrument', () => {
    // 0402 / plan 3a (9 Oct 2026): no `evidenced` row, and `verified` only while a sell term is pending.
    expect(commitmentChecks(COMMITMENT, RULE, TODAY, true).map((r) => r.row)).toEqual([
      'not_promotional', 'instrument', 'term_left', 'transferable', 'consent_person', 'committed_rate',
    ])
    expect(commitmentChecks(COMMITMENT, null, TODAY, true).map((r) => r.row)).toEqual(['not_promotional', 'instrument', 'term_left', 'committed_rate'])
    expect(commitmentChecks({ ...COMMITMENT, termsPending: ['model_locked'] }, RULE, TODAY, true).map((r) => r.row)).toEqual([
      'not_promotional', 'instrument', 'verified', 'term_left', 'transferable', 'consent_person', 'committed_rate',
    ])
  })

  it('then the provider and the corridor (appended by sellPreview on screen 1)', () => {
    const src = readFileSync(join(process.cwd(), 'lib/queries/market-seller/sell.ts'), 'utf8')
    expect(src.indexOf("row: 'ownership'")).toBeGreaterThan(src.indexOf('commitmentChecks('))
    expect(src.indexOf("row: 'corridor'")).toBeGreaterThan(src.indexOf("row: 'ownership'"))
    expect(CHECK_ROWS.slice(-2)).toEqual(['ownership', 'corridor'])
  })

  it('the first unmet standing row is sellerRefusal\'s code', () => {
    const cases: SellerStanding[] = [
      { ...STANDING, tier: 'T1' },
      { ...STANDING, finalitySigned: false },
      { ...STANDING, payoutTrusted: false, suspended: true },
      { ...STANDING, suspended: true },
    ]
    for (const s of cases) {
      const first = standingChecks(s).find((r) => !r.met)!
      expect(CHECK_ROW_OF[sellerRefusal(s)!.code]).toBe(first.row)
    }
  })

  it('every unmet commitment row is named at once, and commitmentRefusal\'s code is among them', () => {
    const cases: [CommitmentFacts, InstrumentRuleFacts | null, boolean][] = [
      [{ ...COMMITMENT, promotional: true, dataQuality: 'entered' }, RULE, true],
      [COMMITMENT, null, true],
      // Plan 3a: an unchecked committed rate far below the list rate.
      [{ ...COMMITMENT, dataQuality: 'entered', sourceDocumentId: null, listRate: '1000' }, RULE, true],
      [{ ...COMMITMENT, endsOn: '2026-09-01' }, RULE, true],
      [{ ...COMMITMENT, endsOn: '2026-12-01' }, { ...RULE, refusedInWriting: true }, false],
      [COMMITMENT, RULE, false],
      [{ ...COMMITMENT, committedRate: null }, RULE, true],
      // B1-S N-2, narrowed 9 Oct 2026: a term a transfer reads not entered — the `verified` row, which says why.
      [{ ...COMMITMENT, dataQuality: 'entered', termsPending: ['model_locked', 'termination_fee'] }, RULE, true],
    ]
    for (const [c, rule, authority] of cases) {
      const unmet = commitmentChecks(c, rule, TODAY, authority).filter((r) => !r.met).map((r) => r.row)
      const refusal = commitmentRefusal(c, rule, TODAY, authority)
      expect(refusal).not.toBeNull()
      expect(unmet, refusal!.code).toContain(CHECK_ROW_OF[refusal!.code])
    }
    expect(commitmentChecks(COMMITMENT, RULE, TODAY, true).every((r) => r.met)).toBe(true)
    expect(commitmentRefusal(COMMITMENT, RULE, TODAY, true)).toBeNull()
  })

  it('B1-S N-2: a commitment with a sell term still to enter says so on its verified row', () => {
    const row = commitmentChecks({ ...COMMITMENT, dataQuality: 'entered', termsPending: ['committed_rate'] }, RULE, TODAY, true).find((r) => r.row === 'verified')!
    expect(row).toEqual({ row: 'verified', met: false, detail: 'termsPending' })
  })

  it('plan 3a: an optional term, an unverified commitment and no Order Form stop nothing', () => {
    const c: CommitmentFacts = { ...COMMITMENT, dataQuality: 'entered', sourceDocumentId: null, termsPending: ['termination_fee', 'region'], listRate: '110' }
    expect(commitmentRefusal(c, RULE, TODAY, true)).toBeNull()
    expect(commitmentChecks(c, RULE, TODAY, true).every((r) => r.met)).toBe(true)
  })

  it('plan 3a: an out-of-range committed rate is the committed_rate row, detail outOfRange', () => {
    const c: CommitmentFacts = { ...COMMITMENT, dataQuality: 'entered', listRate: '50' } // 100 / 50 = 2 > 1.5
    expect(commitmentRefusal(c, RULE, TODAY, true)).toEqual({ code: 'committed_rate_out_of_range', detail: 'ceiling' })
    expect(commitmentChecks(c, RULE, TODAY, true).find((r) => r.row === 'committed_rate')).toEqual({ row: 'committed_rate', met: false, detail: 'outOfRange' })
    expect(CHECK_ROW_OF.committed_rate_out_of_range).toBe('committed_rate')
  })

  it('an ended commitment says so, not "fewer than N days"', () => {
    const row = commitmentChecks({ ...COMMITMENT, endsOn: '2026-09-01' }, RULE, TODAY, true).find((r) => r.row === 'term_left')!
    expect(row).toEqual({ row: 'term_left', met: false, detail: 'ended' })
  })
})

describe('messages — Sell\'s checklist has a sentence for every row, in both locales', () => {
  const en = JSON.parse(readFileSync(join(process.cwd(), 'messages/en/market-seller.json'), 'utf8'))
  const tr = JSON.parse(readFileSync(join(process.cwd(), 'messages/tr/market-seller.json'), 'utf8'))
  it('met and unmet for every row', () => {
    for (const row of CHECK_ROWS) {
      for (const m of [en, tr]) {
        expect(m.sell.checks.row[row]?.met, row).toBeTruthy()
        expect(m.sell.checks.row[row]?.unmet, row).toBeTruthy()
      }
    }
  })

  it('no digit in any Sell sentence (numbers arrive through placeholders)', () => {
    const walk = (o: unknown, p = ''): [string, string][] =>
      typeof o === 'string' ? [[p, o]] : typeof o === 'object' && o !== null ? Object.entries(o).flatMap(([k, v]) => walk(v, p ? `${p}.${k}` : k)) : []
    for (const m of [en, tr]) {
      const hits = walk(m.sell).filter(([, v]) => /\d/.test(v.replace(/\{[^}]*\}/g, '')))
      expect(hits).toEqual([])
    }
  })
})

describe('the price is understood, and never silently outside the corridor (the transfer walk Z9)', () => {
  const src = (f: string) => readFileSync(join(process.cwd(), f), 'utf8')

  it('sellAction refuses a price above the ceiling before the draft is written, against the corridor the screen previewed', () => {
    const w = src('lib/actions/market-seller/wizard.ts')
    const draft = w.slice(w.indexOf('async function createDraft('), w.indexOf('insert into market.listing ('))
    expect(draft).toContain('offerCorridor(')
    expect(draft).toContain('corridorPriceRefusal(')
    // after the commitment's and the slice's own refusals
    expect(draft.indexOf('corridorPriceRefusal(')).toBeGreaterThan(draft.indexOf('sliceRefusal('))
    expect(w).toContain('createDraft(tenant, { commitmentId, units: input.units as string, book: input.book, price: input.price })')
    // the screen previews the same corridor (one body)
    expect(src('lib/queries/market-seller/sell.ts')).toContain('await offerCorridor(tx, c, rule, out.seller.jurisdiction')
  })

  it('on a draft, the ceiling is asked before the screen runs — never after it (SEC-025: a draft is screened once)', () => {
    const w = src('lib/actions/market-seller/wizard.ts')
    const checks = w.slice(w.indexOf('async function runChecks('), w.indexOf('async function distressStep('))
    expect(checks.indexOf('corridorPriceRefusal(')).toBeGreaterThan(-1)
    expect(checks.indexOf('corridorPriceRefusal(')).toBeLessThan(checks.indexOf("'screen.run'"))
  })

  it('a new ask on a live offer is refused above the ceiling too, before the attempt is recorded (listing.ts updateAskAction)', () => {
    const l = src('lib/actions/market-seller/listing.ts')
    const ask = l.slice(l.indexOf('export async function updateAskAction'), l.indexOf('async function signedOfferOf('))
    expect(ask).toContain("corridorPriceRefusal(input.ask, l.corridorCeiling)")
    // after the Mode 3 / state refusal and the reference check, before the screen and the staff transaction
    expect(ask.indexOf('corridorPriceRefusal(')).toBeGreaterThan(ask.indexOf('askRefusal('))
    expect(ask.indexOf('corridorPriceRefusal(')).toBeGreaterThan(ask.indexOf("'reference_missing'"))
    expect(ask.indexOf('corridorPriceRefusal(')).toBeLessThan(ask.indexOf('screenFor('))
    expect(ask.indexOf('corridorPriceRefusal(')).toBeLessThan(ask.indexOf('asStaff('))
  })

  it('every sentence the screen and the refusal need exists in both locales', () => {
    for (const l of ['en', 'tr']) {
      const m = JSON.parse(src(`messages/${l}/market-seller.json`))
      for (const k of ['buyerPays', 'listRate', 'takesOver', 'buyerFee', 'above', 'corridor']) expect(m.sell.price[k], `${l} sell.price.${k}`).toBeTruthy()
      expect(m.sell.what.paidFromKind, l).toMatch(/\{paid\}[\s\S]*\{kind\}/)
      expect(m.refusals.price_outside_corridor, l).toBeTruthy()
      // the corridor in plain words names the ceiling twice: the range, and "above it nobody buys"
      expect(m.sell.price.corridor.match(/<ceiling><\/ceiling>/g), l).toHaveLength(2)
      // the ask on a live offer no longer says a buyer never sees it (walk Z10)
      expect(m.wizard.screen.priceHint, l).toBe(m.sell.price.askHint)
    }
  })
})

describe('walk loop 2 — no dead end, no reset, an honest range', () => {
  const src = (f: string) => readFileSync(join(process.cwd(), f), 'utf8')

  it('Z5: with no committed rate the preview waits for the rate instead of refusing "nothing left"; a real nothing-left still refuses', () => {
    const s = src('lib/queries/market-seller/sell.ts')
    // the wait needs all three: the rate is what the form asks, the provider confirms, and it could not count
    expect(s).toContain('out.capAwaitsRate = out.rateEntry && confirmed && snap.remaining === undefined')
    expect(s).toContain('out.cap = confirmed && !out.capAwaitsRate ? fixed(cap, 6) : null')
    // the ownership row is skipped only while the cap waits; otherwise unchanged (cap 0 → `none`)
    const guard = s.indexOf('if (!out.capAwaitsRate) {')
    expect(guard).toBeGreaterThan(-1)
    expect(s.indexOf("row: 'ownership', met: false, detail: confirmed ? 'none' : undefined")).toBeGreaterThan(guard)
    // the screen says the cap follows from the rate
    expect(src('app/[locale]/(customer)/market/transfers/new/_screens/sell.tsx')).toContain("p.capAwaitsRate ? (\n      t('sell.what.unitsAfterRate')")
  })

  it('Z5: sellAction saves the sell terms FIRST, then the draft polls the provider, then the ceiling is asked', () => {
    const w = src('lib/actions/market-seller/wizard.ts')
    const action = w.slice(w.indexOf('export async function sellAction('), w.indexOf('export async function discardDraftAction('))
    expect(action.indexOf('modelLockStep(')).toBeGreaterThan(-1)
    expect(action.indexOf('committedRateStep(')).toBeLessThan(action.indexOf('createDraft('))
    expect(action.indexOf('modelLockStep(')).toBeLessThan(action.indexOf('createDraft('))
    const draft = w.slice(w.indexOf('async function createDraft('), w.indexOf('insert into market.listing ('))
    expect(draft.indexOf('a.attestation.poll(')).toBeGreaterThan(-1)
    expect(draft.indexOf('a.attestation.poll(')).toBeLessThan(draft.indexOf('offerCorridor('))
  })

  it('Z10: a refused press keeps every value — the form cancels React\'s reset before Radix hears it, and the book never re-picks itself', () => {
    const f = src('components/market/sell-flow.tsx')
    // The guard lives in components/app since the gate fixes (10 Oct 2026): /contact carries it too.
    const keep = src('components/app/keep-values-on-reset.tsx')
    expect(f).toContain("import { KeepValuesOnReset } from '@/components/app/keep-values-on-reset'")
    expect(f).not.toContain('export function KeepValuesOnReset(')
    expect(keep).toContain("addEventListener('reset', keep, { capture: true })")
    expect(keep).toContain('e.preventDefault()')
    expect(keep).toContain('e.stopImmediatePropagation()')
    const form = f.slice(f.indexOf('export function SellForm('), f.indexOf('export function DiscardDraft('))
    expect(form).toContain('<KeepValuesOnReset />')
    const choice = f.slice(f.indexOf('export function SellChoice('), f.indexOf('/* ── the one form'))
    expect(choice.indexOf('if (v === current) return')).toBeGreaterThan(-1)
    expect(choice.indexOf('if (v === current) return')).toBeLessThan(choice.indexOf('router.replace('))
  })

  it('Z10: after a refused press the sentence is said once — the live "nobody buys" line steps aside for the banner at the price', () => {
    const f = src('components/market/sell-flow.tsx')
    expect(f).toContain("return state.status === 'refused' && state.code === 'price_outside_corridor'")
    const form = f.slice(f.indexOf('export function SellForm('), f.indexOf('export function DiscardDraft('))
    expect(form).toContain('{aboveCeiling && side && !refusedAbove(state) ? (')
    // the refusal itself stays where it is drawn: at the price
    expect(CHECK_ROW_OF.price_outside_corridor).toBe('price')
    expect(form).toContain('<BannerAt at="price" state={state} labels={p.banner} />')
  })

  it('S4: the sentences exist in both locales, digit-free, and the range is no longer "Prices that can sell"', () => {
    for (const l of ['en', 'tr']) {
      const m = JSON.parse(src(`messages/${l}/market-seller.json`))
      expect(m.sell.price.cheapest, l).toBeTruthy()
      expect(m.sell.price.atList, l).toBeTruthy()
      expect(m.sell.what.unitsAfterRate, l).toBeTruthy()
      expect(m.sell.price.corridor, l).not.toMatch(/can sell|Alıcı bulabilecek/)
    }
    const s = src('lib/queries/market-seller/sell.ts')
    expect(s).toContain('export async function cheapestOfferNow(')
    // the Market's own read, redacted for this reader — never a second body of the fee maths
    expect(s).toContain('listBrowse(tx, observedAt, { tenantId: reader.tenantId, anyBook: true })')
    // she does not compete with herself: her own listed offers are skipped
    expect(s).toContain('if (own.has(r.id)) continue')
  })

  it('re-walk: a basics-only commitment still shows what the buyer pays, computed from the rate as it is typed', () => {
    const s = src('lib/queries/market-seller/sell.ts')
    expect(s).toContain('byRate: {')
    expect(s).toContain("out.byRate = await buyerSideByRate(")
    const f = src('components/market/sell-flow.tsx')
    // the rate input is controlled, so the form can follow it
    expect(f).toContain('onChange={(e) => setTypedRate(e.target.value)}')
    // the corridor's own arithmetic: ceiling = list − bill − fee, bill 0 when prepaid
    expect(f).toContain("buyer.byRate.structure === 'prepaid' ? dec('0') : rate")
    expect(f).toContain('ceiling: dec(buyer.listRate).minus(billing).minus(fee)')
    const page = src('app/[locale]/(customer)/market/transfers/new/_screens/sell.tsx')
    expect(page).toContain('(p.buyer || p.byRate) && instrument')
  })

  it('re-walk: the range and the at-list line are exact, in both locales', () => {
    for (const l of ['en', 'tr']) {
      const m = JSON.parse(src(`messages/${l}/market-seller.json`))
      // the ceiling itself is still a price a buyer can take: at or under, not "under"
      expect(m.sell.price.corridor, l).not.toMatch(/leave a buyer under|liste fiyatının altında tutan/)
      // the line speaks of the committed rate AND the buyer fee, never "matches the list rate"
      expect(m.sell.price.atList, l).not.toMatch(/matches the list rate|liste fiyatında;/)
    }
  })
})
