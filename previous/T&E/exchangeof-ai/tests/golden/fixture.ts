/* The golden fixture: one figure set covering USD and TRY money, rates, percentages,
   counts, zero, null, unmeasurable, negative, and a published price with n — rendered
   through four surfaces and byte-diffed against tests/golden/expected/*. PRD §2.11.5.
   Every observedAt is fixed; nothing here may read a clock. */
import { Decimal } from '@/domain/decimal'
import type { AppObservation } from '@/lib/fmt/figure'

const AT = '2026-09-14T09:00:00Z'

export const FIXTURE: { slot: string; o: AppObservation }[] = [
  { slot: 'usd_money', o: { value: '1250000.000000', unit: 'USD', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'derived', method: '#spread-v0.1', completeness: 1 } },
  { slot: 'try_money', o: { value: '1250000.000000', unit: 'TRY', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'derived', method: '#spread-v0.1', usdRef: '30487.80' } },
  { slot: 'rate_usd_dtok', o: { value: new Decimal('2.19'), unit: '$/M dTok', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'posted', method: '#dtok-v0', n: 11, nLabel: '{n} providers' } },
  { slot: 'rate_try_dtok', o: { value: '71.230000', unit: 'TRY/M dTok', decimals: 2, observedAt: AT, quality: 'derived', sourceKind: 'derived', method: '#dtok-v0' } },
  { slot: 'rate_ptu', o: { value: '312.500000', unit: '$/PTU-mo', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'quote', method: '#corridor', n: 2 } },
  { slot: 'pct', o: { value: '29.04', unit: '%', decimals: 1, observedAt: AT, quality: 'derived', sourceKind: 'derived', method: '#strand-v0.1', completeness: 0.875 } },
  { slot: 'ratio', o: { value: '1.2', unit: '×', decimals: 2, observedAt: AT, quality: 'estimated', sourceKind: 'estimate', method: '#strand-v0.1', provenanceTag: 'EST' } },
  { slot: 'count', o: { value: '5', unit: 'count', decimals: 0, observedAt: AT, quality: 'measured', sourceKind: 'derived', method: '#ref-v0' } },
  { slot: 'days', o: { value: '28', unit: 'days', decimals: 0, observedAt: AT, quality: 'measured', sourceKind: 'derived', method: '#fee-engines', provenanceTag: 'HARD' } },
  { slot: 'zero', o: { value: '0', unit: 'USD', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'derived', method: '#spread-v0.1' } },
  { slot: 'null', o: { value: null, unit: 'USD', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'derived', method: '#spread-v0.1' } },
  { slot: 'unmeasurable', o: { value: 'unmeasurable', unit: '%', decimals: 1, observedAt: AT, quality: 'unmeasurable', sourceKind: 'derived', method: '#spread-v0.1' } },
  { slot: 'negative', o: { value: '-4.50', unit: 'USD', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'transacted', method: '#corridor', n: 1, signed: true } },
  { slot: 'negative_try', o: { value: '-1250.5', unit: 'TRY', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'derived', method: '#corridor', signed: true } },
  { slot: 'rounds_half_even', o: { value: '2.185', unit: 'USD', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'derived', method: '#spread-v0.1' } },
  { slot: 'rounds_to_zero_no_sign', o: { value: '-0.001', unit: 'USD', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'derived', method: '#spread-v0.1' } },
  { slot: 'range', o: { value: '2.19', valueHigh: '11.06', unit: '$/GPU-hr', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'posted', method: '#ref-v0', n: 11 } },
  { slot: 'published_print', o: { value: '298.750000', unit: '$/PTU-mo', decimals: 2, observedAt: AT, quality: 'measured', sourceKind: 'transacted', method: '#ref-v0', n: 5, pairs: 4, published: true, methodologyVersion: 'ref-v0', nLabel: '{n} transactions' } },
  { slot: 'suppressed', o: { value: '1250000', unit: 'USD', decimals: 2, observedAt: AT, quality: 'derived', sourceKind: 'derived', method: '#spread-v0.1', suppressed: { reason: 'recon_delta_pct > 0.5', show: 'recon delta 0.7%' } } },
  { slot: 'draft', o: { value: '1', unit: 'count', decimals: 0, observedAt: AT, quality: 'derived', sourceKind: 'assessment', method: '#lease', reviewed: false } },
  /* An open founder input, shaped exactly as `content/facts.factFigure('fee.face_value.seller_rate')`
     returns it: the [FOUNDER INPUT] badge must appear in both figure surfaces (plan
     "Before P0 starts" #3; ADR-0003 footer). */
  { slot: 'founder_input', o: { value: '10', unit: '%', decimals: 1, observedAt: AT, quality: 'estimated', sourceKind: 'estimate', method: '#facts', provenanceTag: 'EST', founderInput: true } },
]
