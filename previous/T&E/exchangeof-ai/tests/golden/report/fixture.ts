/* The golden report fixture: one full `FrozenResults` (delivery.md §4.5) exercising every
   figure class the report prints — USD and TRY money with a USD reference, $/M dTok rates,
   percentages, counts and days, a measured zero, nulls, an unmeasurable (refused) forecast,
   negative values (a spread below list, a blast radius that lowers cost), a lock date that
   has passed and one ahead, a reviewed and a draft lease row, an uncommenced schedule, and
   every standing gap. `SUPPRESSED` is the same run with the reconciliation over 0.5%.
   ILLUSTRATIVE NUMBERS, NOT REAL DATA — fixed strings, nothing reads a clock. */
import { STANDING_GAPS, type FrozenResults, type RunRow } from '@/lib/report/model'

const AT = '2026-09-14T09:00:00.000Z'

export const RESULTS: FrozenResults = {
  schema: 'report-results-v1',
  asOf: '2026-09-14',
  observedAt: AT,
  tenant: { displayName: 'Golden Fixture Ltd', jurisdiction: 'US' },
  versions: { strand: 'strand-v0.1', spread: 'spread-v0.1', dtok: 'dtok-v0', lease: 'lease-v0', fmt: 'fmt-v0', report: 'report-v0' },
  recon: { month: '2026-08', deltaPct: '0.21', verdict: 'pass' },
  headline: { expectedStranded: '517000.000000', p10: '347000.000000', p90: '698000.000000', lockDate: '2026-08-02', counted: 2, refused: 1 },
  measured: {
    windowFrom: '2026-04-01',
    windowTo: '2026-09-13',
    days: 166,
    completenessPct: '97.20',
    sources: [
      { provider: 'anthropic', displayName: 'Anthropic — fixture org', adapter: 'anthropic_admin_api', lastSuccessAt: AT, earliestAvailable: null },
      { provider: 'azure_foundry', displayName: 'Azure — fixture profile', adapter: 'azure_cm_export', lastSuccessAt: null, earliestAvailable: '2026-04-01' },
    ],
    missing: [{ provider: 'azure_foundry', from: '2026-06-11', to: '2026-06-16', days: 6 }],
  },
  commitments: [
    { id: 'c-anthropic', label: 'Anthropic enterprise minimum', provider: 'anthropic', kind: 'spend_minimum', amount: '2400000.000000', currency: 'USD', amountUsdRef: '2400000.000000', startsOn: '2026-04-01', endsOn: '2027-03-31', rollover: 'forfeit', consumed: '1031000.000000', remaining: '1369000.000000', dataQuality: 'verified', parentId: null, clauses: [{ field: 'amount', quote: 'Committed Spend: USD 2,400,000.', page: 1 }] },
    { id: 'c-azure-try', label: 'Azure PTU reservation (TRY)', provider: 'azure_foundry', kind: 'reserved_throughput', amount: '26400000.000000', currency: 'TRY', amountUsdRef: '643902.440000', startsOn: '2026-07-01', endsOn: '2027-06-30', rollover: 'unknown', consumed: '0', remaining: '26400000.000000', dataQuality: 'unverified', parentId: null, clauses: [{ field: 'rollover', quote: 'not stated', page: null }] },
    { id: 'c-new', label: 'Short-history credits', provider: 'openai', kind: 'prepaid_credit', amount: '50000.000000', currency: 'USD', amountUsdRef: '50000.000000', startsOn: '2026-10-01', endsOn: '2027-09-30', rollover: 'forfeit', consumed: null, remaining: null, dataQuality: 'verified', parentId: null, clauses: [] },
  ],
  forecasts: [
    { commitmentId: 'c-anthropic', label: 'Anthropic enterprise minimum', currency: 'USD', usdPerUnit: '1', quality: 'medium', daysObserved: 166, requiredRunRate: '6949.000000', observedRunRate: '4880.000000', p10: '283000.000000', p50: '409000.000000', p90: '534000.000000', exhaustionDate: null, lockDate: '2026-08-02', rollover: 'forfeit', deferredValue: null, ambiguity: false, modelVersion: 'strand-v0.1', remaining: '1369000.000000', observedCum: [['2026-04-01', '4880'], ['2026-09-13', '1031000']], p50Cum: [['2026-09-14', '1031000'], ['2027-03-31', '1991000']] },
    { commitmentId: 'c-azure-try', label: 'Azure PTU reservation (TRY)', currency: 'TRY', usdPerUnit: '0.02439024', quality: 'low', daysObserved: 75, requiredRunRate: '90410.958904', observedRunRate: '0', p10: '0', p50: '4428000.000000', p90: '9100000.000000', exhaustionDate: null, lockDate: '2027-05-04', rollover: 'unknown', deferredValue: null, ambiguity: true, modelVersion: 'strand-v0.1', remaining: '26400000.000000', observedCum: [['2026-07-01', '0'], ['2026-09-13', '0']], p50Cum: [['2026-09-14', '0'], ['2027-06-30', '21972000']] },
    { commitmentId: 'c-new', label: 'Short-history credits', currency: 'USD', usdPerUnit: '1', quality: 'insufficient_history', daysObserved: 20, requiredRunRate: '137.000000', observedRunRate: null, p10: null, p50: null, p90: null, exhaustionDate: null, lockDate: null, rollover: 'forfeit', deferredValue: null, ambiguity: false, modelVersion: 'strand-v0.1', remaining: null, observedCum: [], p50Cum: [] },
  ],
  price: {
    windowDays: 90,
    blendedRate: '2.6100000000',
    cacheEfficiency: '1.3400',
    committedSharePct: '78.0000',
    onDemandSharePct: '22.0000',
    families: [
      { key: 'anthropic', costUsd: '401000.000000', dtok: '153639846.743295', rate: '2.6100000000', cacheEfficiency: '1.3400' },
      { key: 'azure_foundry', costUsd: '0', dtok: null, rate: null, cacheEfficiency: null },
    ],
  },
  position: {
    rows: [
      { commitmentId: 'c-anthropic', label: 'Anthropic enterprise minimum', realised: '2.6100000000', sameMix: '3.1500000000', cheapest: '2.4400000000', cheapestProvider: 'openai', basisMix: { posted_rate: '1.00' }, postedModelledShare: '1.0000', dollarSuppressed: true, spreadTotalUsd: '-73000.000000', terminationFeeKnown: false },
    ],
    blast: [{ provider: 'anthropic', model: 'claude-sonnet-4-5', effectiveFrom: '2026-09-01', oldRate: '2.0000000000', newRate: '3.0000000000', monthlyDeltaUsd: '-26000.000000', committedSharePct: '78.0000', onDemandSharePct: '22.0000', overageBasis: 'list_rate' }],
  },
  accounting: {
    rows: [
      { commitmentId: 'c-anthropic', label: 'Anthropic enterprise minimum', verdict: 'service', framework: 'ifrs16', precedent: ['IFRS16.B20'], reviewed: true, reviewedAt: '2026-09-09T09:00:00.000Z' },
      { commitmentId: 'c-azure-try', label: 'Azure PTU reservation (TRY)', verdict: 'judgement_required', framework: 'ifrs16', precedent: [], reviewed: false, reviewedAt: null },
    ],
    schedule: [
      { fiscalYear: 'FY2026', amountUsd: '12465.753425' },
      { fiscalYear: 'FY2027', amountUsd: '37534.246575' },
    ],
  },
  gaps: [
    ...STANDING_GAPS,
    { code: 'missing_days', subject: 'azure_foundry', from: '2026-06-11', to: '2026-06-16', detail: '6' },
    { code: 'forecast_refused', subject: 'Short-history credits', detail: '20' },
    { code: 'exit_cost_unknown', subject: 'Anthropic enterprise minimum' },
    { code: 'lease_unreviewed', subject: 'Azure PTU reservation (TRY)' },
  ],
}

function row(lang: 'en' | 'tr', results: FrozenResults, reconDeltaPct: string | null, id: string): RunRow {
  return { id, kind: 'monthly', reportLang: lang, generatedAt: AT, expiresAt: '2026-09-28T09:00:00.000Z', revokedAt: null, inputHash: 'f'.repeat(64), reconDeltaPct, results }
}

export const RUN = (lang: 'en' | 'tr') => row(lang, RESULTS, '0.21', '00000000-0000-4000-8000-0000000000aa')
export const SUPPRESSED = (lang: 'en' | 'tr') =>
  row(lang, { ...RESULTS, recon: { month: '2026-08', deltaPct: '0.7000', verdict: 'warn' } }, '0.7000', '00000000-0000-4000-8000-0000000000bb')
export const LEGACY = (lang: 'en' | 'tr') =>
  row(lang, { as_of: '2026-09-13', versions: { strand: 'strand-v0.1' }, headline: { expected_stranded: '1000.5', p10: '900', p90: '1100', lock_date: null, currency: 'USD' }, completeness_pct: '99.5', gaps: ['check_5:azure_foundry:2026-06'] } as unknown as FrozenResults, null, '00000000-0000-4000-8000-0000000000cc')
