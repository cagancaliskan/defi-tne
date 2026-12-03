/* P3f additions to content/facts.ts: clocks, caps, the AWS RI facts, DATE_FACTS
   (Azure cliff, CFTC dates), and factFigure. `tests/unit/content/facts.test.ts`
   (P0-scaffold-owned) already covers the generic FACTS invariants (source, unique keys,
   decimal-parseable values, founder inputs, `fact()` lookup) for every entry including
   these — this file covers what that one cannot: DATE_FACTS (deliberately NOT
   decimal-parseable) and factFigure. integrity §4.3; ADR-19. */
import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { PROVENANCE_TAG } from '@/domain/enums'
import { DATE_FACTS, FACTS, dateFact, fact, factFigure, founderInputs } from '@/content/facts'

describe('content/facts — new P3f entries are present with a source', () => {
  const keys = [
    'market.attested_sla_bd',
    'market.kyb_cleared_sla_bd',
    'market.executed_sla_bd',
    'market.printed_sla_bd',
    'payments.card_buyer_monthly_cap_usd',
    'payments.card_clean_days_threshold',
    'kyb.new_company_collateral_pct',
    'kyb.new_company_age_threshold_days',
    'kyb.new_company_clean_days_threshold',
    'aws_ri.marketplace_fee_rate',
    'aws_ri.lifetime_seller_cap_usd',
  ] as const
  it.each(keys)('%s exists and has a source', (k) => {
    expect(fact(k).source).toMatch(/\S/)
  })
  it('the AWS RI facts carry the corpus values (07 §8.4)', () => {
    expect(fact('aws_ri.marketplace_fee_rate').value).toBe('0.12')
    expect(fact('aws_ri.lifetime_seller_cap_usd').value).toBe('50000')
  })
})

describe('content/facts — DATE_FACTS (dates are not Decimal-parseable, so kept out of FACTS)', () => {
  it('every date fact has a non-empty source and a valid tag', () => {
    for (const f of DATE_FACTS) {
      expect(f.source, `${f.key} has no source`).toMatch(/\S/)
      expect(PROVENANCE_TAG, `${f.key} tag ${f.tag}`).toContain(f.tag)
      expect(f.value).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })
  it('keys are unique', () => {
    const keys = DATE_FACTS.map((f) => f.key)
    expect(new Set(keys).size).toBe(keys.length)
  })
  it('the Azure exchange policy cliff is 2027-02-01, tagged HARD (Microsoft policy)', () => {
    const f = dateFact('desk.azure_exchange_policy_cliff')
    expect(f.value).toBe('2027-02-01')
    expect(f.tag).toBe('HARD')
  })
  it('the CFTC comment deadline is tagged UNVERIFIED per doc 12 §2.1', () => {
    const f = dateFact('cftc.comment_deadline')
    expect(f.value).toBe('2026-10-20')
    expect(f.tag).toBe('UNVERIFIED')
  })
  it('a value that is not a valid Decimal would break FACTS\' own contract — proving why DATE_FACTS is separate', () => {
    expect(() => new Decimal('2027-02-01')).toThrow()
  })
  it('lookup throws on a missing key', () => {
    expect(() => dateFact('no.such.date' as never)).toThrow(/no date fact/)
  })
})

describe('content/facts.factFigure — a Fact as an AppObservation', () => {
  const OBSERVED = '2026-09-14T09:00:00.000Z'
  it('renders a USD fact', () => {
    const o = factFigure('desk.lead_auto_threshold_usd', OBSERVED)
    expect(o.unit).toBe('USD')
    expect(o.value).toBe('150000')
    expect(o.observedAt).toBe(OBSERVED)
    expect(o.provenanceTag).toBe('EST')
    expect(o.method).toBe('#facts')
  })
  it('rescales a ratio fact to percentage-points for fmt-v0\'s %', () => {
    const o = factFigure('concentration.buyer_max_share', OBSERVED) // '0.20' ratio
    expect(o.unit).toBe('%')
    expect(o.value).toBe('20')
  })
  it('a %-unit fact passes through unscaled (already percentage-points)', () => {
    const o = factFigure('report.recon_delta_headline_max_pct', OBSERVED) // '0.5' %
    expect(o.unit).toBe('%')
    expect(o.value).toBe('0.5')
  })
  it('a count fact renders as count', () => {
    const o = factFigure('fee.waiver.launch_first_three', OBSERVED)
    expect(o.unit).toBe('count')
    expect(o.value).toBe('3')
  })
  /* Plan "Before P0 starts" #3 and the ADR-0003 footer: the open founder inputs are
     "rendered in-app as [FOUNDER INPUT] badges". factFigure() used to drop the flag, so
     every page that rendered one of these facts showed only the EST tag. */
  it('carries founderInput through to the observation, so <Figure> can badge it', () => {
    for (const f of founderInputs()) {
      if (f.unit === 'USD/seat-mo') continue // no fmt-v0 Unit; rendered as copy, not a Figure
      expect(factFigure(f.key as Parameters<typeof factFigure>[0], OBSERVED).founderInput, `${f.key} lost its founderInput flag`).toBe(true)
    }
    expect(factFigure('fee.face_value.seller_rate', OBSERVED).founderInput).toBe(true)
    expect(factFigure('fee.rfq.seller_rate', OBSERVED).founderInput).toBe(true)
    expect(factFigure('fee.guarantee.seller_rate', OBSERVED).founderInput).toBe(true)
    expect(factFigure('fee.guarantee.buyer_rate', OBSERVED).founderInput).toBe(true)
    expect(factFigure('fee.waiver.launch_first_three', OBSERVED).founderInput).toBe(true)
  })
  it('a settled fact carries no founderInput flag', () => {
    expect(factFigure('settlement.payout_days_max', OBSERVED).founderInput).toBeUndefined()
    expect(factFigure('fee.provider_share_cap_native', OBSERVED).founderInput).toBeUndefined()
  })
  it('a HARD/MED/SOFT tag maps to sourceKind derived; EST/UNVERIFIED to estimate', () => {
    expect(factFigure('index.threshold.n_tx', OBSERVED).sourceKind).toBe('derived') // HARD
    expect(factFigure('fee.waiver.launch_first_three', OBSERVED).sourceKind).toBe('estimate') // EST
  })
  it('refuses a fact whose unit has no lib/fmt/fmt-v0 equivalent (e.g. USD/seat-mo), rather than mislabelling it', () => {
    expect(() => factFigure('licence.terminal_usd_per_seat_month', OBSERVED)).toThrow(/no <Figure> equivalent/)
  })
})

describe('content/facts — catalogue key snapshot (so additions are deliberate)', () => {
  it('FACTS keys', () => {
    expect(FACTS.map((f) => f.key)).toMatchSnapshot()
  })
  it('DATE_FACTS keys', () => {
    expect(DATE_FACTS.map((f) => f.key)).toMatchSnapshot()
  })
})
