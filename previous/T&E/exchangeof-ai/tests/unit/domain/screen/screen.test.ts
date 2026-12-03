/* ADR-02 (plan `docs/adr/0003-panel-decisions.md` #2); exact bands at 08 §2.4.
   docs/design/panel/integrity.md §3.7. */
import { describe, expect, it } from 'vitest'
import { redCounter, screen, type RedScreenEvent, type ScreenComparator } from '@/domain/screen'

const listComparator = (value: string): ScreenComparator => ({
  kind: 'list_rate_equivalent',
  value,
  ref: 'price_point/list-1',
  observedAt: '2026-09-01T00:00:00Z',
})
const indexComparator = (value: string): ScreenComparator => ({
  kind: 'index',
  value,
  ref: 'series/azure-ptu-weu-d2',
  observedAt: '2026-09-01T00:00:00Z',
})

// Attested rate low enough that 0.45×attested never intrudes on the ratio-only tests below.
const NEGLIGIBLE_ATTESTED = '0.0001'

describe('domain/screen — list_rate_equivalent comparator (only the 60%-below floor + own-rate limb)', () => {
  it('ratio exactly 0.40 is green (the boundary is not below it)', () => {
    const r = screen('40', listComparator('100'), NEGLIGIBLE_ATTESTED)
    expect(r.band).toBe('green')
    expect(r.reasonCode).toBeUndefined()
  })
  it('ratio just under 0.40 is red — the stolen-inventory floor', () => {
    const r = screen('39.99', listComparator('100'), NEGLIGIBLE_ATTESTED)
    expect(r.band).toBe('red')
    expect(r.reasonCode).toBe('stolen_inventory_floor_list')
  })
  it('there is no amber band for list_rate_equivalent', () => {
    const r = screen('50', listComparator('100'), NEGLIGIBLE_ATTESTED)
    expect(r.band).toBe('green')
  })
  it('the own-rate limb still applies under list: P < 0.45 × seller attested rate ⇒ red even with a fine ratio', () => {
    // ratio = 50/100 = 0.50 (would be green on ratio alone); attested 200 ⇒ 0.45×200=90 > P(50)
    const r = screen('50', listComparator('100'), '200')
    expect(r.band).toBe('red')
    expect(r.reasonCode).toBe('below_own_attested_rate')
  })
  it('screenBasis is always populated, including on green', () => {
    const r = screen('60', listComparator('100'), NEGLIGIBLE_ATTESTED)
    expect(r.screenBasis).toBeDefined()
    expect(r.screenBasis.comparatorKind).toBe('list_rate_equivalent')
    expect(r.screenBasis.ratio.toFixed(4)).toBe('0.6000')
  })
})

describe('domain/screen — index comparator (08 §2.4 full bands)', () => {
  it('ratio ≥ 0.65 is green', () => {
    expect(screen('65', indexComparator('100'), NEGLIGIBLE_ATTESTED).band).toBe('green')
    expect(screen('70', indexComparator('100'), NEGLIGIBLE_ATTESTED).band).toBe('green')
  })
  it('0.45 ≤ ratio < 0.65 is amber, held, with the 08 §2.4 hold terms', () => {
    const r = screen('50', indexComparator('100'), NEGLIGIBLE_ATTESTED)
    expect(r.band).toBe('amber')
    expect(r.reasonCode).toBe('distressed_hold')
    expect(r.requiresDistressAttestation).toBe(true)
    expect(r.reviewDueHours).toBe(4)
    expect(r.collateralNote).toBe('10% → 25%')
    expect(r.amberCapShare?.toFixed(2)).toBe('0.20')
  })
  it('ratio exactly 0.45 is amber (inclusive lower bound); just under is red', () => {
    expect(screen('45', indexComparator('100'), NEGLIGIBLE_ATTESTED).band).toBe('amber')
    expect(screen('44.99', indexComparator('100'), NEGLIGIBLE_ATTESTED).band).toBe('red')
  })
  it('ratio exactly 0.65 is green; just under is amber', () => {
    expect(screen('65', indexComparator('100'), NEGLIGIBLE_ATTESTED).band).toBe('green')
    expect(screen('64.99', indexComparator('100'), NEGLIGIBLE_ATTESTED).band).toBe('amber')
  })
  it('ratio < 0.45 is red', () => {
    const r = screen('30', indexComparator('100'), NEGLIGIBLE_ATTESTED)
    expect(r.band).toBe('red')
    expect(r.reasonCode).toBe('index_floor')
  })
  it('the own-rate limb overrides an amber-range ratio to red', () => {
    // ratio = 50/100 = 0.50 (amber on ratio alone, since 0.45 ≤ 0.50 < 0.65); attested
    // 200 ⇒ 0.45×200=90 > P(50) trips the second limb on its own, so the ratio limb
    // itself never fires and the reason is the own-rate limb alone.
    const r = screen('50', indexComparator('100'), '200')
    expect(r.band).toBe('red')
    expect(r.reasonCode).toBe('below_own_attested_rate')
  })
})

describe('domain/screen — the same price reads differently by comparator kind (ADR-02)', () => {
  // ratio 0.42 sits in the gap the two rules leave: ≥ the list red floor (0.40) but
  // < the index red floor (0.45). The literal 60%-below-list arithmetic would also flag
  // ordinary deeply-below-list prepaid inventory if the index bands (0.45/0.65) were
  // applied to a list comparator — which is exactly what ADR-02 forbids (08 §2.4 line 134).
  it('green under list_rate_equivalent, red under index, for the identical price and ratio', () => {
    const list = screen('42', listComparator('100'), NEGLIGIBLE_ATTESTED)
    const index = screen('42', indexComparator('100'), NEGLIGIBLE_ATTESTED)
    expect(list.ratio.toFixed(2)).toBe(index.ratio.toFixed(2))
    expect(list.band).toBe('green')
    expect(index.band).toBe('red')
  })
})

describe('domain/screen redCounter — 08 §2.4: 3 in 30 days → re-audit, 5 → suspension', () => {
  const now = new Date('2026-09-14T00:00:00Z')
  const daysAgo = (n: number): RedScreenEvent => ({ at: new Date(now.getTime() - n * 24 * 60 * 60 * 1000) })

  it('2 red events in 30 days ⇒ no action', () => {
    const r = redCounter([daysAgo(1), daysAgo(10)], now)
    expect(r.in30d).toBe(2)
    expect(r.action).toBeNull()
  })
  it('exactly 3 red events in 30 days ⇒ re-audit', () => {
    const r = redCounter([daysAgo(1), daysAgo(10), daysAgo(20)], now)
    expect(r.in30d).toBe(3)
    expect(r.action).toBe('reaudit')
  })
  it('exactly 5 red events in 30 days ⇒ suspend', () => {
    const r = redCounter([daysAgo(1), daysAgo(5), daysAgo(10), daysAgo(20), daysAgo(29)], now)
    expect(r.in30d).toBe(5)
    expect(r.action).toBe('suspend')
  })
  it('an event exactly 30 days ago counts; one 31 days ago does not', () => {
    const r = redCounter([daysAgo(30), daysAgo(31)], now)
    expect(r.in30d).toBe(1)
  })
})
