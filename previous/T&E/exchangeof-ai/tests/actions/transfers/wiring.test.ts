/* WAVE3-FIX — every match / consent / funding / execution goes through the Transfers core,
   and the pages render money through the number contract. These are the source-level
   guarantees the DB journeys in tests/db/transfers.test.ts rely on; a regression that
   re-introduces a desk or buyer re-implementation fails here before it reaches a database.

   Covers P5-B#1–#4 (desk matching is a door; decimal strings), P5-D#1 (buyer accept/lift are
   doors), P5-E#2 (Reports › Reconciliation through a Figure cell and <Money>), P5-E#4 (desk consents and
   executions are doors), P5-E#5 (no unused actor), the P5-F follow-up (quote expiry through
   insertMarketReference) and the NDA single source. */
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  BuyerAcceptQuoteInput,
  BuyerBidLiftInput,
  DeskExecutionInput,
  DeskMatchInput,
  toBuyerState,
  toDeskState,
} from '@/lib/actions/transfers/doors'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const src = (p: string) => readFileSync(`${root}${p}`, 'utf8')
/** Source without comments, so a header that NAMES a forbidden statement does not trip. */
const code = (p: string) => src(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

const DOORS = [
  'lib/actions/desk/matching.ts',
  'lib/actions/desk/consents.ts',
  'lib/actions/desk/executions.ts',
  'lib/actions/market-buyer/rfq.ts',
  'lib/actions/market-buyer/browse.ts',
]

describe('the doors write nothing the Transfers core owns', () => {
  it.each(DOORS)('%s inserts no slice/match/consent/execution/fee row and moves no state', (file) => {
    const c = code(file).toLowerCase()
    for (const forbidden of [
      'insert into market.slice',
      'insert into market.match',
      'insert into market.consent_request',
      'insert into market.consent_instrument',
      'insert into market.execution_confirmation',
      'insert into market.fee_assessment',
      'insert into market.settlement',
      'update market.slice',
      'update market.consent_request',
      'units_available = units_available',
      'transitionslice(',
    ]) {
      expect(c, `${file} contains "${forbidden}"`).not.toContain(forbidden)
    }
  })

  it('the desk doors call createMatch / sendConsentRequest / recordProviderResponse / recordExecution', () => {
    expect(code('lib/actions/desk/matching.ts')).toMatch(/createMatch\(/)
    expect(code('lib/actions/desk/consents.ts')).toMatch(/sendConsentRequest\(/)
    expect(code('lib/actions/desk/consents.ts')).toMatch(/recordProviderResponse\(/)
    expect(code('lib/actions/desk/executions.ts')).toMatch(/recordExecution\(/)
    expect(code('lib/actions/desk/executions.ts')).toMatch(/reportExecutionFailure\(/)
  })

  it('the buyer doors call acceptQuoteAndMatch / liftPostedOffer (which is createMatch, then the letter)', () => {
    expect(code('lib/actions/market-buyer/rfq.ts')).toMatch(/acceptQuoteAndMatch\(/)
    // Round 3 · Stage 5 (ADR-0015): the lift is the whole Buy — the core's createMatch, then the
    // buyer's order signature and the provider's letter, all in the Transfers core.
    expect(code('lib/actions/market-buyer/browse.ts')).toMatch(/liftPostedOffer\(/)
    const lift = code('lib/actions/transfers/core/match.ts').split('export async function liftPostedOffer')[1] ?? ''
    expect(lift).toMatch(/createMatch\(/)
    expect(lift).toMatch(/askProviderAfterLift\(/)
  })

  it('no door takes money through z.coerce.number (P5-B#4)', () => {
    for (const file of [...DOORS, 'lib/actions/transfers/doors.ts']) {
      const c = code(file)
      expect(c, file).not.toMatch(/(pricePerUnit|units|amount|rate)\s*:\s*z\.coerce\.number/)
    }
  })
})

describe('decimal strings at the boundary', () => {
  const base = { idempotencyKey: 'k-12345678', listingId: '0b6f7a3e-3c1d-4f6e-9f5b-2a7d8c9e0f11', buyerTenantId: '1c7a8b4f-4d2e-4a7f-8a6c-3b8e9d0f1a22' }

  it('accepts signed decimal strings and keeps them strings', () => {
    const r = DeskMatchInput.parse({ ...base, pricePerUnit: '-5.2500000000', units: '12.5' })
    expect(r.pricePerUnit).toBe('-5.2500000000')
    expect(typeof r.pricePerUnit).toBe('string')
    expect(r.units).toBe('12.5')
  })

  it('refuses exponents, eleven places, words and empty prices', () => {
    for (const bad of ['6e1', '1.00000000001', 'sixty', '', ' ']) {
      expect(DeskMatchInput.safeParse({ ...base, pricePerUnit: bad }).success, bad).toBe(false)
    }
  })

  it('strips a client-supplied uboOverlap — the core recomputes it (P5-B#3)', () => {
    const r = DeskMatchInput.parse({ ...base, pricePerUnit: '60', uboOverlap: 'true' }) as Record<string, unknown>
    expect('uboOverlap' in r).toBe(false)
  })

  it('treats a blank units field as absent, and refuses negative units', () => {
    expect(DeskMatchInput.parse({ ...base, pricePerUnit: '60', units: '' }).units).toBeUndefined()
    expect(BuyerBidLiftInput.safeParse({ idempotencyKey: 'k', listingId: base.listingId, units: '-1' }).success).toBe(false)
    expect(BuyerAcceptQuoteInput.parse({ idempotencyKey: 'k', quoteId: base.listingId, units: '' }).units).toBeUndefined()
  })

  it('an unticked execution operation is absent, not "false"', () => {
    const r = DeskExecutionInput.parse({ idempotencyKey: 'k-12345678', sliceId: base.listingId, opProvisioned: 'true', buyerProviderTenantRef: 'azure/x' })
    expect(r.opBillingReattributed).toBeUndefined()
  })
})

describe('outcome adapters keep the core reason code and its rule', () => {
  it('desk: ok carries the slice id; a refusal keeps the core code', () => {
    expect(toDeskState({ status: 'ok', code: 'matched', data: { sliceId: 's-1' } }, 'sliceId')).toEqual({ status: 'ok', code: 'matched', ref: 's-1' })
    expect(toDeskState({ status: 'refused', code: 'buyer_concentration', rule: '08 §2.1', detail: 'share 0.7' })).toEqual({
      status: 'refused', code: 'buyer_concentration', ref: undefined, detail: 'share 0.7',
    })
  })

  it('buyer: catalogued codes are renamed, others keep the core code with the rule — and only the rule — in detail', () => {
    expect(toBuyerState({ status: 'refused', code: 'buyer_nda_missing', rule: 'ADR-04' })).toMatchObject({ status: 'refused', code: 'nda_not_accepted' })
    // SECURITY-R1 SEC-042: the provider's poll status is not the buyer's to read.
    expect(toBuyerState({ status: 'refused', code: 'attestation_failed', rule: '20 §8 A1', detail: 'hard_fail' })).toMatchObject({
      status: 'refused', code: 'attestation_failed', detail: '20 §8 A1',
    })
  })
})

describe('the rest of the wave-3 transfers items', () => {
  it('fundOnConsent uses its actor (P5-E#5)', () => {
    const c = code('lib/actions/transfers/core/consent.ts')
    expect(c).not.toMatch(/_actor\b/)
    expect(c).toMatch(/triggered_by/)
  })

  it('the NDA is read from market.buyer_nda_acceptance at NDA_VERSION, never from a document or the listing column', () => {
    const c = code('lib/actions/transfers/core/match.ts')
    expect(c).toMatch(/market\.buyer_nda_acceptance/)
    expect(c).toMatch(/NDA_VERSION/)
    expect(c).not.toMatch(/kind = 'buyer_nda'/)
    expect(c).not.toMatch(/buyer_nda_accepted_at/)
    expect(code('lib/actions/market-buyer/browse.ts')).not.toMatch(/buyer_nda_accepted_at/)
  })

  it('quote expiry reaches index.market_reference only through insertMarketReference', () => {
    const c = code('lib/jobs/rfq.ts').toLowerCase()
    expect(c).not.toContain('insert into index.')
    expect(code('lib/jobs/rfq.ts')).toMatch(/insertMarketReference\(/)
  })

  /* W6-R (26 Sep 2026): /desk/reconciliation is Reports › Reconciliation (`RETIRED`), a view of
     `_views/reports.tsx`: the break count is a counted observation and the largest break <Money>,
     so neither reaches the DOM raw (P5-E#2). */
  it('Reports › Reconciliation renders the breaks through a Figure cell and <Money>, never a raw break amount (P5-E#2)', () => {
    const view = code('app/[locale]/(staff)/desk/_views/reports.tsx')
    expect(view).toMatch(/breaks: \{ value: String\(r\.breakCount\), unit: 'count', decimals: 0/)
    expect(view).toMatch(/<Money v=\{r\.maxBreakAbs\}/)
    // As JSX text (not a component prop): `> {r.maxBreakAbs} {r.currency} · {r.breakCount}`.
    expect(view).not.toMatch(/[^=]\{r\.maxBreakAbs\}/)
    expect(view).not.toMatch(/[^=(]\{r\.breakCount\}/)
  })

  /* P5-E#1 built three market pages. M4 (23 Sep 2026) deleted /market/settlements and
     /market/invoices into the workspace's Money tab; Wave 2 (W2-L3) made that tab the Money
     view of "Your transfers" (`_views/money.tsx`, under the Market's own loading state); the
     evidence pack is still a page of its own. */
  it('the evidence page and the Money tab that absorbed settlements and invoices exist, with loading states (P5-E#1)', () => {
    const market = `${root}app/[locale]/(customer)/market`
    expect(existsSync(`${market}/evidence/[packId]/page.tsx`)).toBe(true)
    expect(existsSync(`${market}/evidence/[packId]/loading.tsx`)).toBe(true)
    expect(existsSync(`${market}/_views/money.tsx`)).toBe(true)
    expect(existsSync(`${market}/loading.tsx`)).toBe(true)
  })

  it('the widgets are embedded where the brief says (P5-E#3)', () => {
    // The transfer sheet absorbed /market/matches/[id] and /market/listings/[id] (deleted at M4).
    // W2 (T3): the Proof fold (consent, execution, the pack) comes before the Money fold.
    expect(code('app/[locale]/(customer)/market/_sheets/transfer.tsx')).toMatch(/<ConsentStatus[\s\S]*<ExecutionChecklist[\s\S]*<EvidencePackView[\s\S]*<SettlementSummary/)
    // Wave 5 (W5-L2): the desk's consent, execution and matching pages are ONE transfer sheet over
    // Today (their paths answer 308 there); its Proof fold comes before its Money fold, as above.
    expect(code('app/[locale]/(staff)/desk/_sheets/transfer.tsx')).toMatch(/<ConsentStatus[\s\S]*<ExecutionChecklist[\s\S]*<EvidencePackView[\s\S]*<SettlementSummary/)
  })

  it('every transfers message key the new pages use exists in both locales', () => {
    const en = JSON.parse(src('messages/en/transfers.json')) as Record<string, Record<string, unknown>>
    const tr = JSON.parse(src('messages/tr/transfers.json')) as Record<string, Record<string, unknown>>
    const flat = (o: unknown, pre = ''): string[] =>
      o && typeof o === 'object' ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => flat(v, pre ? `${pre}.${k}` : k)) : [pre]
    expect(flat(tr).sort()).toEqual(flat(en).sort())
    const files = [
      // M4: the settlements and invoices pages' bodies are the Money view's (W2-L3).
      'app/[locale]/(customer)/market/_views/money.tsx',
      'app/[locale]/(customer)/market/evidence/[packId]/page.tsx',
      'app/[locale]/(staff)/desk/_sheets/transfer.tsx', // W5: matching, consent and execution
      'app/[locale]/(staff)/desk/_views/reports.tsx', // W6-R: Reconciliation is a Reports view
    ]
    const keys = new Set(flat(en))
    for (const f of files) {
      for (const match of code(f).matchAll(/\bx\('([a-zA-Z.]+)'/g)) {
        expect(keys.has(match[1]!), `${f}: transfers.${match[1]}`).toBe(true)
      }
    }
  })
})
