/* The report's two shapes.

   1. `FrozenResults` — what `generateReport()` writes into `register.report_run.results` at
      generation, together with `input_hash = sha256(canonical JSON of results)`. It holds
      every number the ten blocks of 16 §8 print, as decimal strings, taken from the rows
      the jobs wrote (forecasts, spreads, lease assessments, usage aggregates). A report is
      rendered from THIS and never from the live tables: a link forwarded on day 13 shows
      exactly what was generated on day 0, and `input_hash` proves it.

   2. `ReportViewModel` — the frozen results turned into `AppObservation`s (lib/fmt/figure),
      one per figure, with the Invariant 18 suppressions applied. The HTML page, the PDF,
      the CSV and the JSON are four renderings of this one object (05 §2.11.2).

   Pure: no I/O, no clock, no formatting. The decisions the renderer and the generator
   share (generation blocked over 2%, headline suppressed when the delta is NULL or over
   0.5%, the report language fixed at generation) are exported functions so the action
   tests can pin them without a database. */
import { createHash } from 'node:crypto'

import { canonicalJson, type Json } from '@/domain/audit'
import { MS_PER_DAY } from '@/domain/clock'
import { Decimal, ZERO, dec } from '@/domain/decimal'
import type { DataQuality } from '@/domain/enums'
import type { AppObservation } from '@/lib/fmt/figure'
import { num, type Currency, type Unit } from '@/lib/fmt/fmt-v0'

export const RESULTS_SCHEMA = 'report-results-v1' as const
export const REPORT_VERSION = 'report-v0' as const

/** 16 §8 / Invariant 18: no dollar figure above this reconciliation delta (percent). */
export const HEADLINE_MAX_RECON_PCT = new Decimal('0.5')
/** 16 §5.3 check 10: above this the month blocks report generation (percent). */
export const GENERATION_MAX_RECON_PCT = new Decimal('2')

export type Dec = string | null
export type ReportLang = 'en' | 'tr'
export type ForecastQualityCode = 'medium' | 'low' | 'insufficient_history'

// ── frozen results ──────────────────────────────────────────────────────────────────────

export type SourceFact = { provider: string; displayName: string; adapter: string; lastSuccessAt: string | null; earliestAvailable: string | null }
export type MissingRange = { provider: string; from: string; to: string; days: number }
export type ClauseQuote = { field: string; quote: string; page: number | null }

export type CommitmentFact = {
  id: string
  label: string
  provider: string
  kind: string
  amount: string
  currency: string
  amountUsdRef: Dec
  startsOn: string
  endsOn: string
  rollover: string
  consumed: Dec
  remaining: Dec
  dataQuality: string
  parentId: string | null
  clauses: ClauseQuote[]
}

export type ForecastFact = {
  commitmentId: string
  label: string
  currency: string
  /** usd per unit of `currency`, from the commitment's stored `amount_usd_ref / amount`. */
  usdPerUnit: Dec
  quality: ForecastQualityCode
  daysObserved: number
  requiredRunRate: Dec
  observedRunRate: Dec
  p10: Dec
  p50: Dec
  p90: Dec
  exhaustionDate: string | null
  lockDate: string | null
  rollover: string
  deferredValue: Dec
  ambiguity: boolean
  modelVersion: string
  remaining: Dec
  /** Cumulative paths for block 3, downsampled to at most 60 points each. */
  observedCum: [string, string][]
  p50Cum: [string, string][]
}

export type PriceFamily = { key: string; costUsd: Dec; dtok: Dec; rate: Dec; cacheEfficiency: Dec }
export type PriceFact = {
  windowDays: number
  blendedRate: Dec
  cacheEfficiency: Dec
  committedSharePct: Dec
  onDemandSharePct: Dec
  families: PriceFamily[]
}

export type PositionRowFact = {
  commitmentId: string
  label: string
  realised: Dec
  sameMix: Dec
  cheapest: Dec
  cheapestProvider: string | null
  basisMix: Record<string, string>
  postedModelledShare: Dec
  dollarSuppressed: boolean
  spreadTotalUsd: Dec
  terminationFeeKnown: boolean
}
export type BlastFact = { provider: string; model: string; effectiveFrom: string; oldRate: Dec; newRate: Dec; monthlyDeltaUsd: Dec; committedSharePct: Dec; onDemandSharePct: Dec; overageBasis: string }

export type LeaseFact = { commitmentId: string; label: string; verdict: string; framework: string; precedent: string[]; reviewed: boolean; reviewedAt: string | null }
export type ScheduleFact = { fiscalYear: string; amountUsd: string }

export type GapCode =
  | 'reasoning_not_itemised'
  | 'long_context_unresolved'
  | 'cache_ttl_assumed'
  | 'multimodal_no_dtok'
  | 'missing_days'
  | 'validation_failed'
  | 'forecast_refused'
  | 'forecast_unverified'
  | 'no_list_price'
  | 'exit_cost_unknown'
  | 'lease_unreviewed'
  | 'recon_unknown'
  | 'legacy_run_shape'

export type Gap = { code: GapCode; subject?: string; from?: string; to?: string; detail?: string }

/** The department a report is FOR (Round 4 · Part 2, debt #84): one of the company's own labels
 *  (`core.department`), frozen with its name as it read at generation. A report without one is
 *  for the whole company. A department is a label and a filter, never a permission (ADR-0017). */
export type ReportDepartment = { id: string; name: string }

export type FrozenResults = {
  schema: typeof RESULTS_SCHEMA
  asOf: string
  observedAt: string
  tenant: { displayName: string; jurisdiction: string }
  /** Present only on a report for one department: blocks 0, 2–4, 6, 7 and the commitment gaps
   *  of block 8 read only the commitments filed under it (`register.commitment_department`, 0208);
   *  the usage blocks (1, 5) stay the company's — usage is not filed by department. ABSENT, never
   *  null, on a whole-company report, so its canonical JSON (and `input_hash`) is what it was. */
  department?: ReportDepartment
  versions: { strand: string; spread: string; dtok: string; lease: string; fmt: string; report: string }
  recon: { month: string | null; deltaPct: Dec; verdict: 'pass' | 'warn' | 'block' | 'unknown' }
  headline: { expectedStranded: Dec; p10: Dec; p90: Dec; lockDate: string | null; counted: number; refused: number }
  measured: { windowFrom: string | null; windowTo: string | null; days: number; completenessPct: Dec; sources: SourceFact[]; missing: MissingRange[] }
  commitments: CommitmentFact[]
  forecasts: ForecastFact[]
  price: PriceFact
  position: { rows: PositionRowFact[]; blast: BlastFact[] }
  accounting: { rows: LeaseFact[]; schedule: ScheduleFact[] }
  gaps: Gap[]
}

// ── the shared decisions ───────────────────────────────────────────────────────────────

export type ReconVerdict = FrozenResults['recon']['verdict']

/** 16 §5.3 check 10 bands on an absolute delta in percent. */
export function reconVerdict(deltaPct: Dec): ReconVerdict {
  if (deltaPct === null) return 'unknown'
  const d = dec(deltaPct).abs()
  if (d.lte(HEADLINE_MAX_RECON_PCT)) return 'pass'
  if (d.lte(GENERATION_MAX_RECON_PCT)) return 'warn'
  return 'block'
}

/** Generation is refused when any source's latest closed month is over the 2% band. */
export function generationBlocked(worstDeltaPct: Dec): boolean {
  return reconVerdict(worstDeltaPct) === 'block'
}

/** Invariant 18: the renderer refuses a dollar figure when the delta is NULL or > 0.5%. */
export function dollarSuppression(deltaPct: Dec): null | { reason: 'recon_delta_unknown' | 'recon_delta_over_band'; deltaPct: Dec } {
  if (deltaPct === null) return { reason: 'recon_delta_unknown', deltaPct: null }
  if (dec(deltaPct).abs().gt(HEADLINE_MAX_RECON_PCT)) return { reason: 'recon_delta_over_band', deltaPct }
  return null
}

/** PRD / critic B20: the language is chosen at generation from the requesting user's
 *  locale and stored on the row; the renderer never reads the viewer's language. */
export function reportLangFor(requesterLocale: string | null | undefined): ReportLang {
  return requesterLocale === 'tr' ? 'tr' : 'en'
}

export function asReportLang(stored: string | null | undefined): ReportLang {
  return stored === 'tr' ? 'tr' : 'en'
}

// ── legacy rows ────────────────────────────────────────────────────────────────────────

/** Rows written by the interim generator (P5-A, before this renderer landed) carry only the
 *  headline, the versions, completeness and a list of failed checks. They render honestly:
 *  every block that was not frozen says so in block 8 rather than being filled from the
 *  live tables, which would break the promise that a link shows what was generated. */
export function upgradeResults(raw: unknown, fallback: { asOf: string; observedAt: string; reconDeltaPct: Dec }): FrozenResults {
  const r = (raw ?? {}) as Record<string, unknown>
  if (r.schema === RESULTS_SCHEMA) return r as unknown as FrozenResults
  const head = (r.headline ?? {}) as Record<string, unknown>
  const versions = (r.versions ?? {}) as Record<string, string>
  const failed = Array.isArray(r.gaps) ? (r.gaps as unknown[]).map(String) : []
  const str = (v: unknown): Dec => (v === null || v === undefined ? null : String(v))
  return {
    schema: RESULTS_SCHEMA,
    asOf: typeof r.as_of === 'string' ? r.as_of : fallback.asOf,
    observedAt: fallback.observedAt,
    tenant: { displayName: '', jurisdiction: '' },
    versions: {
      strand: versions.strand ?? 'strand-v0.1',
      spread: versions.spread ?? 'spread-v0.1',
      dtok: versions.dtok ?? 'dtok-v0',
      lease: versions.lease ?? 'lease-v0',
      fmt: 'fmt-v0',
      report: REPORT_VERSION,
    },
    recon: { month: null, deltaPct: fallback.reconDeltaPct, verdict: reconVerdict(fallback.reconDeltaPct) },
    headline: { expectedStranded: str(head.expected_stranded), p10: str(head.p10), p90: str(head.p90), lockDate: str(head.lock_date), counted: 0, refused: 0 },
    measured: { windowFrom: null, windowTo: null, days: 0, completenessPct: str(r.completeness_pct), sources: [], missing: [] },
    commitments: [],
    forecasts: [],
    price: { windowDays: 90, blendedRate: null, cacheEfficiency: null, committedSharePct: null, onDemandSharePct: null, families: [] },
    position: { rows: [], blast: [] },
    accounting: { rows: [], schedule: [] },
    gaps: [
      { code: 'legacy_run_shape' },
      ...failed.map((g) => {
        const [check, provider, month] = g.split(':')
        return { code: 'validation_failed' as const, subject: provider ?? '', detail: (check ?? '').replace('check_', ''), from: month }
      }),
      ...STANDING_GAPS,
    ],
  }
}

/** The dtok-v0 simplifications that are true of every report (16 §6.1 table, 16 §8 block 8):
 *  "never omitted, never softened". */
export const STANDING_GAPS: Gap[] = [
  { code: 'reasoning_not_itemised' },
  { code: 'long_context_unresolved' },
  { code: 'cache_ttl_assumed' },
  { code: 'multimodal_no_dtok' },
]

// ── the view-model ─────────────────────────────────────────────────────────────────────

export type RunRow = {
  id: string
  kind: string
  reportLang: string
  generatedAt: string
  expiresAt: string
  revokedAt: string | null
  inputHash: string | null
  reconDeltaPct: Dec
  results: unknown
}

type Obs = AppObservation

export type ReportViewModel = {
  id: string
  kind: string
  lang: ReportLang
  generatedAt: string
  expiresAt: string
  inputHash: string | null
  asOf: string
  observedAt: string
  tenantName: string
  /** The department the report is for, or null for the whole company (debt #84). */
  department: ReportDepartment | null
  versions: FrozenResults['versions']
  legacy: boolean
  suppression: ReturnType<typeof dollarSuppression>
  block0: { expected: Obs; band: Obs; lockDate: string | null; lockPassed: boolean; counted: number; refused: number }
  block1: { sources: SourceFact[]; windowFrom: string | null; windowTo: string | null; days: Obs; completeness: Obs; reconDelta: Obs; reconVerdict: ReconVerdict; reconMonth: string | null; missing: MissingRange[] }
  block2: {
    rows: { id: string; label: string; provider: string; kind: string; amount: Obs; endsOn: string; rollover: string; consumed: Obs; remaining: Obs; dataQuality: string; clauses: ClauseQuote[] }[]
    wall: { endsOn: string; amountUsd: string }[]
  }
  block3: { series: { commitmentId: string; label: string; required: Obs; observed: Obs; observedCum: [string, string][]; p50Cum: [string, string][]; remaining: Dec }[] }
  block4: {
    rows: { commitmentId: string; label: string; required: Obs; observed: Obs; p50: Obs; band: Obs; exhaustionDate: string | null; lockDate: string | null; lockPassed: boolean; quality: ForecastQualityCode; daysObserved: number; refused: boolean; rollover: string; ambiguity: boolean; modelVersion: string }[]
  }
  block5: { windowDays: number; blended: Obs; cacheEfficiency: Obs; committedShare: Obs; onDemandShare: Obs; families: { key: string; rate: Obs; cost: Obs; cacheEfficiency: Obs }[] }
  block6: {
    rows: { commitmentId: string; label: string; realised: Obs; sameMix: Obs; cheapest: Obs; cheapestProvider: string | null }[]
    blast: { provider: string; model: string; effectiveFrom: string; oldRate: Obs; newRate: Obs; monthlyDelta: Obs; onDemandShare: Obs; overageBasis: string }[]
  }
  block7: { rows: LeaseFact[]; schedule: { fiscalYear: string; amount: Obs }[] }
  block8: { gaps: Gap[] }
  block9: { spread: { commitmentId: string; label: string; total: Obs; mixLiteral: string; postedModelledShare: Obs; suppressed: boolean; headlineWithheld: boolean }[] }
}

const QUALITY_OF_FORECAST: Record<string, DataQuality> = { medium: 'derived', low: 'estimated', insufficient_history: 'unmeasurable' }

function fig(
  value: Dec | 'unmeasurable',
  unit: Unit,
  decimals: number,
  observedAt: string,
  method: `#${string}`,
  extra: Partial<Obs> = {},
): Obs {
  const quality: DataQuality = value === 'unmeasurable' ? 'unmeasurable' : (extra.quality ?? 'derived')
  return { value, unit, decimals, observedAt, method, sourceKind: 'derived', ...extra, quality }
}

function currencyOf(c: string): Currency {
  return c === 'TRY' ? 'TRY' : 'USD'
}

function usdRefOf(value: Dec, currency: string, usdPerUnit: Dec): string | undefined {
  if (currency === 'USD' || value === null || usdPerUnit === null) return undefined
  return dec(value).times(dec(usdPerUnit)).toDecimalPlaces(2).toString()
}

/** Literal basis mix as the method appendix prints it: `{posted_rate: 1.00}` (16 §6.3). */
export function mixLiteral(mix: Record<string, string>): string {
  const entries = Object.entries(mix).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  if (entries.length === 0) return 'reference_basis_mix: {}'
  return `reference_basis_mix: {${entries.map(([k, v]) => `${k}: ${num(v, 2)}`).join(', ')}}`
}

function downsample(points: [string, string][], max = 60): [string, string][] {
  if (points.length <= max) return points
  const step = (points.length - 1) / (max - 1)
  const out: [string, string][] = []
  for (let i = 0; i < max; i++) out.push(points[Math.round(i * step)])
  return out
}

export { downsample }

export function toViewModel(row: RunRow): ReportViewModel {
  const legacy = ((row.results ?? {}) as Record<string, unknown>).schema !== RESULTS_SCHEMA
  const r = upgradeResults(row.results, { asOf: row.generatedAt.slice(0, 10), observedAt: row.generatedAt, reconDeltaPct: row.reconDeltaPct })
  const at = r.observedAt
  const suppression = dollarSuppression(r.recon.deltaPct)
  const suppressedMoney = (o: Obs): Obs => (suppression && o.value !== null ? { ...o, suppressed: { reason: suppression.reason } } : o)

  const expected = suppressedMoney(
    fig(r.headline.expectedStranded, 'USD', 0, at, '#strand-v0.1', { sourceKind: 'estimate', methodologyVersion: r.versions.strand, quality: 'derived' }),
  )
  const band = suppressedMoney(
    fig(r.headline.p10, 'USD', 0, at, '#strand-v0.1', {
      valueHigh: r.headline.p10 === null ? undefined : r.headline.p90,
      sourceKind: 'estimate',
      methodologyVersion: r.versions.strand,
      quality: 'derived',
    }),
  )

  return {
    id: row.id,
    kind: row.kind,
    lang: asReportLang(row.reportLang),
    generatedAt: row.generatedAt,
    expiresAt: row.expiresAt,
    inputHash: row.inputHash,
    asOf: r.asOf,
    observedAt: at,
    tenantName: r.tenant.displayName,
    department: departmentOfResults(r),
    versions: r.versions,
    legacy,
    suppression,
    block0: {
      expected,
      band,
      lockDate: r.headline.lockDate,
      lockPassed: r.headline.lockDate !== null && r.headline.lockDate <= r.asOf,
      counted: r.headline.counted,
      refused: r.headline.refused,
    },
    block1: {
      sources: r.measured.sources,
      windowFrom: r.measured.windowFrom,
      windowTo: r.measured.windowTo,
      days: fig(String(r.measured.days), 'days', 0, at, '#ingest-v0', { quality: 'measured' }),
      completeness: fig(r.measured.completenessPct, '%', 1, at, '#ingest-v0', { quality: 'measured' }),
      reconDelta: fig(r.recon.deltaPct, '%', 2, at, '#reconciliation', { quality: 'measured', signed: true }),
      reconVerdict: r.recon.verdict,
      reconMonth: r.recon.month,
      missing: r.measured.missing,
    },
    block2: {
      rows: r.commitments.map((c) => {
        const cur = currencyOf(c.currency)
        const usdPerUnit = c.amountUsdRef && dec(c.amount).gt(0) ? dec(c.amountUsdRef).div(dec(c.amount)).toString() : null
        const quality: DataQuality = c.dataQuality === 'verified' ? 'measured' : 'estimated'
        return {
          id: c.id,
          label: c.label,
          provider: c.provider,
          kind: c.kind,
          amount: fig(c.amount, cur, 0, at, '#register-commitment', { quality, sourceKind: 'derived', usdRef: usdRefOf(c.amount, c.currency, usdPerUnit) }),
          endsOn: c.endsOn,
          rollover: c.rollover,
          consumed: suppressedMoney(fig(c.consumed, cur, 0, at, '#strand-v0.1', { usdRef: usdRefOf(c.consumed, c.currency, usdPerUnit) })),
          remaining: suppressedMoney(fig(c.remaining, cur, 0, at, '#strand-v0.1', { usdRef: usdRefOf(c.remaining, c.currency, usdPerUnit) })),
          dataQuality: c.dataQuality,
          clauses: c.clauses,
        }
      }),
      wall: r.commitments
        .filter((c) => c.parentId === null || !r.commitments.some((p) => p.parentId === c.id))
        .filter((c) => (c.currency === 'USD' ? true : c.amountUsdRef !== null))
        .map((c) => ({ endsOn: c.endsOn, amountUsd: c.currency === 'USD' ? c.amount : (c.amountUsdRef as string) })),
    },
    block3: {
      series: r.forecasts
        .filter((x) => x.quality !== 'insufficient_history')
        .map((x) => ({
          commitmentId: x.commitmentId,
          label: x.label,
          required: suppressedMoney(fig(x.requiredRunRate, currencyOf(x.currency), 0, at, '#strand-v0.1', { usdRef: usdRefOf(x.requiredRunRate, x.currency, x.usdPerUnit) })),
          observed: suppressedMoney(fig(x.observedRunRate, currencyOf(x.currency), 0, at, '#strand-v0.1', { quality: 'measured', usdRef: usdRefOf(x.observedRunRate, x.currency, x.usdPerUnit) })),
          observedCum: suppression ? [] : x.observedCum,
          p50Cum: suppression ? [] : x.p50Cum,
          remaining: suppression ? null : x.remaining,
        })),
    },
    block4: {
      rows: r.forecasts.map((x) => {
        const cur = currencyOf(x.currency)
        const refused = x.quality === 'insufficient_history'
        const q = QUALITY_OF_FORECAST[x.quality] ?? 'derived'
        const extra = { sourceKind: 'estimate' as const, methodologyVersion: x.modelVersion, quality: q }
        return {
          commitmentId: x.commitmentId,
          label: x.label,
          required: suppressedMoney(fig(x.requiredRunRate, cur, 0, at, '#strand-v0.1', { usdRef: usdRefOf(x.requiredRunRate, x.currency, x.usdPerUnit) })),
          observed: suppressedMoney(fig(x.observedRunRate, cur, 0, at, '#strand-v0.1', { quality: 'measured', usdRef: usdRefOf(x.observedRunRate, x.currency, x.usdPerUnit) })),
          p50: refused
            ? fig('unmeasurable', cur, 0, at, '#strand-v0.1', extra)
            : suppressedMoney(fig(x.p50, cur, 0, at, '#strand-v0.1', { ...extra, usdRef: usdRefOf(x.p50, x.currency, x.usdPerUnit) })),
          band: refused
            ? fig('unmeasurable', cur, 0, at, '#strand-v0.1', extra)
            : suppressedMoney(fig(x.p10, cur, 0, at, '#strand-v0.1', { ...extra, valueHigh: x.p10 === null ? undefined : x.p90 })),
          exhaustionDate: x.exhaustionDate,
          lockDate: x.lockDate,
          lockPassed: x.lockDate !== null && x.lockDate <= r.asOf,
          quality: x.quality,
          daysObserved: x.daysObserved,
          refused,
          rollover: x.rollover,
          ambiguity: x.ambiguity,
          modelVersion: x.modelVersion,
        }
      }),
    },
    block5: {
      windowDays: r.price.windowDays,
      blended: fig(r.price.blendedRate, '$/M dTok', 2, at, '#dtok-v0', { quality: 'measured' }),
      cacheEfficiency: fig(r.price.cacheEfficiency, '×', 2, at, '#dtok-v0'),
      committedShare: fig(r.price.committedSharePct, '%', 1, at, '#dtok-v0'),
      onDemandShare: fig(r.price.onDemandSharePct, '%', 1, at, '#dtok-v0'),
      families: r.price.families.map((p) => ({
        key: p.key,
        rate: fig(p.rate, '$/M dTok', 2, at, '#dtok-v0', { quality: 'measured' }),
        cost: suppressedMoney(fig(p.costUsd, 'USD', 0, at, '#dtok-v0', { quality: 'measured' })),
        cacheEfficiency: fig(p.cacheEfficiency, '×', 2, at, '#dtok-v0'),
      })),
    },
    block6: {
      rows: r.position.rows.map((p) => ({
        commitmentId: p.commitmentId,
        label: p.label,
        realised: fig(p.realised, '$/M dTok', 2, at, '#spread-v0.1', { quality: 'measured', methodologyVersion: r.versions.spread }),
        sameMix: fig(p.sameMix, '$/M dTok', 2, at, '#spread-v0.1', { sourceKind: 'posted', methodologyVersion: r.versions.spread }),
        cheapest: fig(p.cheapest, '$/M dTok', 2, at, '#spread-v0.1', { sourceKind: 'posted', methodologyVersion: r.versions.spread }),
        cheapestProvider: p.cheapestProvider,
      })),
      blast: r.position.blast.map((b) => ({
        provider: b.provider,
        model: b.model,
        effectiveFrom: b.effectiveFrom,
        oldRate: fig(b.oldRate, '$/M dTok', 2, at, '#spread-v0.1', { sourceKind: 'posted', quality: 'measured' }),
        newRate: fig(b.newRate, '$/M dTok', 2, at, '#spread-v0.1', { sourceKind: 'posted', quality: 'measured' }),
        monthlyDelta: suppressedMoney(fig(b.monthlyDeltaUsd, 'USD', 0, at, '#spread-v0.1', { signed: true })),
        onDemandShare: fig(b.onDemandSharePct, '%', 1, at, '#spread-v0.1'),
        overageBasis: b.overageBasis,
      })),
    },
    block7: {
      rows: r.accounting.rows,
      schedule: r.accounting.schedule.map((s) => ({
        fiscalYear: s.fiscalYear,
        amount: suppressedMoney(fig(s.amountUsd, 'USD', 0, at, '#lease-v0', { sourceKind: 'assessment', reviewed: true })),
      })),
    },
    block8: { gaps: r.gaps },
    block9: {
      spread: r.position.rows.map((p) => ({
        commitmentId: p.commitmentId,
        label: p.label,
        // Greyed in the appendix beside its literal basis mix (16 §6.3).
        total: fig(p.spreadTotalUsd, 'USD', 0, at, '#spread-v0.1', {
          signed: true,
          methodologyVersion: r.versions.spread,
          // The basis-mix rule withholds the dollar HEADLINE; the appendix still prints the
          // figure, greyed. Only a failed reconciliation withholds it here too.
          quality: 'estimated',
          suppressed: suppression ? { reason: suppression.reason } : undefined,
        }),
        mixLiteral: mixLiteral(p.basisMix),
        postedModelledShare: fig(p.postedModelledShare === null ? null : dec(p.postedModelledShare).times(100).toString(), '%', 0, at, '#spread-v0.1'),
        suppressed: suppression !== null,
        headlineWithheld: p.dollarSuppressed,
      })),
    },
  }
}

/** Every figure in the view-model with a stable slot name — the machine surfaces (CSV/JSON)
 *  and the golden test iterate this, so a figure added to a block cannot be forgotten by
 *  one surface. */
export function figuresOf(vm: ReportViewModel): { block: number; slot: string; subject: string; o: Obs }[] {
  const out: { block: number; slot: string; subject: string; o: Obs }[] = []
  const push = (block: number, slot: string, subject: string, o: Obs) => out.push({ block, slot, subject, o })
  push(0, 'expected_stranded', '', vm.block0.expected)
  push(0, 'stranded_p10_p90', '', vm.block0.band)
  push(1, 'window_days', '', vm.block1.days)
  push(1, 'completeness', '', vm.block1.completeness)
  push(1, 'recon_delta', vm.block1.reconMonth ?? '', vm.block1.reconDelta)
  for (const c of vm.block2.rows) {
    push(2, 'amount', c.id, c.amount)
    push(2, 'consumed', c.id, c.consumed)
    push(2, 'remaining', c.id, c.remaining)
  }
  for (const s of vm.block3.series) {
    push(3, 'required_run_rate', s.commitmentId, s.required)
    push(3, 'observed_run_rate', s.commitmentId, s.observed)
  }
  for (const x of vm.block4.rows) {
    push(4, 'stranded_p50', x.commitmentId, x.p50)
    push(4, 'stranded_p10_p90', x.commitmentId, x.band)
  }
  push(5, 'blended_rate', '', vm.block5.blended)
  push(5, 'cache_efficiency', '', vm.block5.cacheEfficiency)
  push(5, 'committed_share', '', vm.block5.committedShare)
  push(5, 'on_demand_share', '', vm.block5.onDemandShare)
  for (const p of vm.block5.families) {
    push(5, 'family_rate', p.key, p.rate)
    push(5, 'family_cost', p.key, p.cost)
  }
  for (const p of vm.block6.rows) {
    push(6, 'realised_committed_rate', p.commitmentId, p.realised)
    push(6, 'same_mix_list_rate', p.commitmentId, p.sameMix)
    push(6, 'cheapest_equivalent_rate', p.commitmentId, p.cheapest)
  }
  for (const b of vm.block6.blast) {
    push(6, 'blast_old_rate', `${b.provider}/${b.model}`, b.oldRate)
    push(6, 'blast_new_rate', `${b.provider}/${b.model}`, b.newRate)
    push(6, 'blast_monthly_delta', `${b.provider}/${b.model}`, b.monthlyDelta)
  }
  for (const s of vm.block7.schedule) push(7, 'uncommenced_schedule', s.fiscalYear, s.amount)
  for (const s of vm.block9.spread) push(9, 'spread_total', s.commitmentId, s.total)
  return out
}

// ── the department a report is for (debt #84) ──────────────────────────────────────────

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The department stored results name, or null: a whole-company report, a legacy row, or a
 *  shape this build cannot read (a report never claims a department it cannot show). Reads the
 *  raw `results` jsonb as well as a `FrozenResults`, so the Reports list can file a run without
 *  building its view-model. */
export function departmentOfResults(results: unknown): ReportDepartment | null {
  const d = (results as { department?: unknown } | null | undefined)?.department
  if (typeof d !== 'object' || d === null) return null
  const { id, name } = d as { id?: unknown; name?: unknown }
  return typeof id === 'string' && UUID.test(id) && typeof name === 'string' && name.trim().length > 0 ? { id: id.toLowerCase(), name } : null
}

/** Who the report is about, as its title prints it: the company, then the department when it is
 *  for one ("Northwind Systems · Platform"). The department's name is the company's own word,
 *  printed as written; the separator is the house's middle dot. */
export function reportSubject(company: string, department: ReportDepartment | null): string {
  return department ? `${company} · ${department.name}` : company
}

// ── pure helpers shared with the generator ─────────────────────────────────────────────

/** sha256 over the RFC 8785 canonical JSON of the frozen results (domain/audit). */
export function inputHashOf(results: FrozenResults): string {
  return createHash('sha256').update(canonicalJson(results as unknown as Json), 'utf8').digest('hex')
}

export function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / MS_PER_DAY)
}

/** Undiscounted uncommenced-commitment schedule (16 §8 block 7), pro-rated by calendar days
 *  per calendar year across the term. Fiscal year = calendar year `[EST]` (the corpus's mock
 *  says "FY2027" without defining the year end). Reviewed rows only (Invariant 18). */
export function uncommencedSchedule(rows: { startsOn: string; endsOn: string; amountUsd: string | null }[]): { fiscalYear: string; amountUsd: string }[] {
  const byYear = new Map<string, Decimal>()
  for (const r of rows) {
    if (r.amountUsd === null) continue
    const termDays = dayDiff(r.startsOn, r.endsOn) + 1
    if (termDays <= 0) continue
    const perDay = dec(r.amountUsd).div(termDays)
    const y0 = Number.parseInt(r.startsOn.slice(0, 4), 10)
    const y1 = Number.parseInt(r.endsOn.slice(0, 4), 10)
    for (let y = y0; y <= y1; y++) {
      const from = y === y0 ? r.startsOn : `${y}-01-01`
      const to = y === y1 ? r.endsOn : `${y}-12-31`
      const d = dayDiff(from, to) + 1
      const key = `FY${y}`
      byYear.set(key, (byYear.get(key) ?? ZERO).plus(perDay.times(d)))
    }
  }
  return [...byYear.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([fiscalYear, v]) => ({ fiscalYear, amountUsd: v.toDecimalPlaces(6).toString() }))
}

