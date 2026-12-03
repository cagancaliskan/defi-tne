/* View-model for `/desk` — the Friday sheet. Three fives, the weekly four, the trailing
   monthly metrics (P5B-desk.md build item 1; 14 §1; 20 §11; 06-v2 §7).

   Sources:
     roadmap five   4 manual rows from desk.manual_metric (this week's) + days-to-filing
                     computed from clock() and content/facts.ts's cftc.target_filing_date
     market five    market.mv_market_five (P1's matview — listings_attested, slices_matched,
                     slices_consented, slices_executed, slices_printed)
     provider five  consent requests sent/received, median days_to_consent, closed slices,
                     providers with a closed slice — computed here from market.consent_request
                     and market.slice/listing (no matview owns this shape)
     weekly four    market.mv_weekly_dashboard, this week's row(s) rolled up
     monthly        fill rate — [EST], the trailing month's cohort from market.listing/slice.
                     Every other monthly figure is an honest `unmeasurable` slot (the em dash,
                     listed under "waiting on their upstream tables") until a table can answer
                     it; nothing is tagged 'estimated' that is not that figure
     last week      the snapshot figures (the market five, the provider five, the fill rate) as
                     the `desk_weekly_snapshot` job saved them for the week before
                     (desk.weekly_figure, migration 0305; debt register #66). A figure the job
                     could not measure has no row and reads as the em dash, never a zero */
import { dateFact } from '@/content/facts'
import { addCalendarDays, dateOfIsoZ, epochDayOf, weekdayOf } from '@/domain/clock'
import { dec } from '@/domain/decimal'
import { fillRatePct } from '@/domain/desk/friday'
import { diffDays } from '@/domain/lifecycle/time'
import type { AppObservation } from '@/lib/fmt/figure'
import { clock } from '@/lib/clock'
import { raw, readAsDesk, readOrNull, rows, toIso, type Tx } from './sql'
import { needOf } from '@/lib/queries/staff-reads'
import type { AppSession } from '@/lib/auth/session'

export type ManualMetricCode = 'roadmap.emails_sent' | 'roadmap.calls_held' | 'roadmap.tenants_connected' | 'roadmap.reports_delivered'
export const MANUAL_METRIC_CODES: readonly ManualMetricCode[] = [
  'roadmap.emails_sent', 'roadmap.calls_held', 'roadmap.tenants_connected', 'roadmap.reports_delivered',
]

function count(n: number, observedAt: string, method: `#${string}` = '#desk-manual-input'): AppObservation {
  return { value: String(n), unit: 'count', decimals: 0, observedAt, quality: 'measured', sourceKind: 'assessment', method }
}

function estCount(n: number | null, observedAt: string, method: `#${string}` = '#desk-friday-v0'): AppObservation {
  return { value: n === null ? null : String(n), unit: 'count', decimals: 0, observedAt, quality: n === null ? 'unmeasurable' : 'estimated', sourceKind: 'derived', method }
}

/** Monday of the ISO week containing `iso`, as `YYYY-MM-DD` — pure epoch-day arithmetic
 *  (`domain/clock`'s Hinnant civil calendar), never `new Date()` (Invariant 9). */
export function mondayOf(iso: string): string {
  const date = dateOfIsoZ(iso as never)
  const day = weekdayOf(epochDayOf(date)) // 0 Sun .. 6 Sat
  const diff = day === 0 ? -6 : 1 - day
  return addCalendarDays(date, diff)
}

export interface RoadmapFive {
  weekStart: string
  emailsSent: AppObservation
  callsHeld: AppObservation
  tenantsConnected: AppObservation
  reportsDelivered: AppObservation
  daysToFiling: AppObservation
  rows: { code: ManualMetricCode; reading: string | null; updatedAt: string | null; note: string | null }[]
  /** The four hand-entered figures of the week before (W6-C0, lease L-reads; w6-staff-merges.md
   *  §0.3 item 3, §6.5): the only figures on the Weekly review that really are per week, so the
   *  only ones with a "Last week" column. Null when nobody entered a figure that week — the page
   *  then draws no column at all, never a column of em dashes. A figure missing from a week that
   *  has others is unmeasurable (the em dash), never a zero (rule 2). */
  lastWeek: LastWeekFour | null
}

export interface LastWeekFour {
  weekStart: string
  emailsSent: AppObservation
  callsHeld: AppObservation
  tenantsConnected: AppObservation
  reportsDelivered: AppObservation
}

export interface MarketFive {
  listingsAttested: AppObservation
  slicesMatched: AppObservation
  slicesConsented: AppObservation
  slicesExecuted: AppObservation
  slicesPrinted: AppObservation
}

export interface ProviderFive {
  consentsSent: AppObservation
  consentsReceived: AppObservation
  medianDaysToConsent: AppObservation
  closedSlices: AppObservation
  providersWithClosedSlice: AppObservation
}

export interface WeeklyFourRow {
  weekStart: string
  provider: string
  slicesExecuted: number
  executedFaceValue: string
  currency: string
  medianDaysToConsent: number | null
  prints: number
}

export interface MonthlyMetrics {
  fillRate: AppObservation
  timeToFillDays: AppObservation
  buySellRatio: AppObservation
  quoteDispersion: AppObservation
  printsPerSeries: AppObservation
  hoursToCloseTrend: AppObservation
  costToOnboardTrend: AppObservation
  membersVsVolume: AppObservation
  twoSidedCoverage: AppObservation
}

/** The two counts the fill rate is made of (T1, 24 Sep 2026; `domain/desk/friday.ts` says
 *  why it once read 157.1%). One population — listings that reached `listed` inside the
 *  trailing month, whatever state they are in now — and the subset of it that carries a
 *  live slice. `null` when the read did not answer, which is not a zero (rule 2). Exported
 *  so tests/db can run the SQL itself rather than a copy of it.
 *
 *  THE WINDOW IS THE PANEL'S (Wave 0 residual, verdict-1 #9). T1 counted every listing
 *  that was EVER listed, and the figure sits in the "Monthly metrics" panel under a page lede
 *  that promises "the trailing monthly metrics" — a lifetime ratio wearing a monthly label.
 *  The population is now the month's cohort: `listed_at` within one calendar month of
 *  `ops.now()` (the database clock `pnpm clock` moves, never the wall clock), so the label
 *  above it is true. `everListed` keeps its name for the callers: it is the cohort that was
 *  listed in the window, and `matched` is still a subset of it, so the rate stays in 0–100. */
export async function fillCounts(tx: Tx): Promise<{ everListed: number; matched: number } | null> {
  const found = await readOrNull('desk.fill_counts', () =>
    rows<{ ever_listed: number; matched: number }>(
      tx,
      raw`select count(*)::int as ever_listed,
                 count(*) filter (
                   where exists (select 1 from market.slice s where s.listing_id = l.id and s.state <> 'withdrawn')
                 )::int as matched
            from market.listing l
           where l.listed_at is not null and l.listed_at > ops.now() - interval '1 month'`,
    ),
  )
  const r = found?.[0]
  return r ? { everListed: r.ever_listed, matched: r.matched } : null
}

/* ── THE FIGURES THAT HAVE A "LAST WEEK" BECAUSE SOMEBODY SAVED THEM (debt register #66) ───────────

   The market five and the provider five are the market as it stands now and totals to date, and
   the fill rate is a trailing month: none has a week of its own to look up. The
   `desk_weekly_snapshot` job (lib/jobs/desk-weekly-snapshot.ts, Mondays 00:05 UTC) therefore reads
   them with the very reads below and saves them once under the Monday of the week that had just
   ended (desk.weekly_figure, migration 0305). The page reads that week back as "Last week".

   `shape` says how the page draws a saved reading, the same way it draws this week's: a count is a
   measured count, the median days to consent and the fill rate are estimates (they were, and stay,
   tagged so). A figure the read could not answer is left out of the snapshot, so it has no row and
   reads as the em dash on the page. Never a zero. */
export const SNAPSHOT_FIGURES = [
  { code: 'market.listings_attested', shape: 'count' },
  { code: 'market.slices_matched', shape: 'count' },
  { code: 'market.slices_consented', shape: 'count' },
  { code: 'market.slices_executed', shape: 'count' },
  { code: 'market.slices_printed', shape: 'count' },
  { code: 'provider.consents_sent', shape: 'count' },
  { code: 'provider.consents_received', shape: 'count' },
  { code: 'provider.median_days_to_consent', shape: 'estimate' },
  { code: 'provider.closed_slices', shape: 'count' },
  { code: 'provider.providers_with_closed_slice', shape: 'count' },
  { code: 'monthly.fill_rate', shape: 'percent' },
] as const
export type SnapshotCode = (typeof SNAPSHOT_FIGURES)[number]['code']
export type SnapshotShape = (typeof SNAPSHOT_FIGURES)[number]['shape']

/** One figure to save: its code and its reading as the decimal text the numeric column takes. */
export interface SnapshotReading {
  code: SnapshotCode
  reading: string
}

/** The week before's saved snapshot, one observation per snapshot figure. A figure the week has no
 *  row for is `unmeasurable` (the em dash). Null when nothing was saved for that week at all, so
 *  the page draws no "Last week" column and says "Last week: not saved". */
export interface LastWeekSnapshot {
  weekStart: string
  figures: Record<SnapshotCode, AppObservation>
}

type MarketFiveRow = {
  listings_attested: number; slices_matched: number; slices_consented: number; slices_executed: number; slices_printed: number; as_of: unknown
}
type ProviderFiveRow = { sent: number; received: number; median_days: number | null; closed_slices: number; providers_with_closed: number }

/** `market.mv_market_five`'s one row. `readOrNull`: a missing schema object is null (logged), anything
 *  else rethrows; `[]` is the matview genuinely empty, which IS a measured zero. */
function marketFiveRead(tx: Tx): Promise<MarketFiveRow[] | null> {
  return readOrNull('desk.mv_market_five', () => rows<MarketFiveRow>(tx, raw`select * from market.mv_market_five limit 1`))
}

/** The provider five, computed from market.consent_request / slice / listing (no matview owns this
 *  shape). Same contract as `marketFiveRead`. */
function providerFiveRead(tx: Tx): Promise<ProviderFiveRow[] | null> {
  return readOrNull('desk.consent_agg', () => rows<ProviderFiveRow>(
    tx,
    raw`
      select
        (select count(*) from market.consent_request) as sent,
        (select count(*) from market.consent_request where responded_at is not null) as received,
        (select percentile_cont(0.5) within group (order by days_to_consent) from market.consent_request where days_to_consent is not null) as median_days,
        (select count(*) from market.slice where state in ('settled','printed')) as closed_slices,
        (select count(distinct r.provider) from market.slice s
           join market.listing l on l.id = s.listing_id
           join market.instrument_rule r on r.id = l.instrument_rule_id
          where s.state in ('settled','printed')) as providers_with_closed
    `,
  ))
}

/** The three reads a snapshot is made of. Each runs inside the caller's transaction (it opens none)
 *  and answers the readings of its figures, `null` when the read could not answer (a missing schema
 *  object, already logged by `readOrNull`) and `[]` when it answered and has nothing to say. A figure
 *  without a reading is left out, so it has no row: never a zero. The job runs each in a transaction
 *  of its own (a failed statement poisons the one it ran in) and fails when any answered `null`. */
export const SNAPSHOT_READERS = {
  market_five: async (tx: Tx): Promise<SnapshotReading[] | null> => {
    const mvRows = await marketFiveRead(tx)
    if (mvRows === null) return null
    // `[]` is the matview genuinely empty, which IS a measured zero (the page says the same).
    const mv = mvRows[0]
    return [
      { code: 'market.listings_attested', reading: String(mv?.listings_attested ?? 0) },
      { code: 'market.slices_matched', reading: String(mv?.slices_matched ?? 0) },
      { code: 'market.slices_consented', reading: String(mv?.slices_consented ?? 0) },
      { code: 'market.slices_executed', reading: String(mv?.slices_executed ?? 0) },
      { code: 'market.slices_printed', reading: String(mv?.slices_printed ?? 0) },
    ]
  },
  provider_five: async (tx: Tx): Promise<SnapshotReading[] | null> => {
    const consentRows = await providerFiveRead(tx)
    if (consentRows === null) return null
    const agg = consentRows[0]
    const out: SnapshotReading[] = [
      { code: 'provider.consents_sent', reading: String(agg?.sent ?? 0) },
      { code: 'provider.consents_received', reading: String(agg?.received ?? 0) },
    ]
    // No answered request has a day count yet: the median is unmeasurable, not zero days.
    if (agg?.median_days != null) out.push({ code: 'provider.median_days_to_consent', reading: String(agg.median_days) })
    out.push(
      { code: 'provider.closed_slices', reading: String(agg?.closed_slices ?? 0) },
      { code: 'provider.providers_with_closed_slice', reading: String(agg?.providers_with_closed ?? 0) },
    )
    return out
  },
  fill_rate: async (tx: Tx): Promise<SnapshotReading[] | null> => {
    const fill = await fillCounts(tx)
    if (fill === null) return null
    // Nothing listed in the window: there is no rate to speak of, so no reading.
    const fillRate = fillRatePct(fill.everListed, fill.matched)
    return fillRate === null ? [] : [{ code: 'monthly.fill_rate', reading: fillRate.toFixed(2) }] // lint-fmt-allow: Decimal#toFixed, not Number#toFixed
  },
} as const
export type SnapshotGroup = keyof typeof SNAPSHOT_READERS

/** A saved reading drawn the way this week's figure of the same shape is drawn. */
function savedObservation(shape: SnapshotShape, saved: { reading: string; recorded_at: unknown } | undefined, now: string): AppObservation {
  if (!saved) {
    return shape === 'percent'
      ? { value: null, unit: '%', decimals: 1, observedAt: now, quality: 'unmeasurable', sourceKind: 'derived', method: '#desk-friday-v0' }
      : estCount(null, now)
  }
  const at = toIso(saved.recorded_at as never) ?? now
  if (shape === 'percent') return { value: dec(saved.reading).toFixed(2), unit: '%', decimals: 1, observedAt: at, quality: 'estimated', sourceKind: 'derived', method: '#desk-friday-v0' } // lint-fmt-allow: Decimal#toFixed, not Number#toFixed
  if (shape === 'estimate') return estCount(Number(saved.reading), at) // lint-fmt-allow: a day count, not money
  return count(Number(saved.reading), at, '#desk-friday-v0') // lint-fmt-allow: integer count, not money
}

/** The week before's saved snapshot (see LastWeekSnapshot). A plain `rows`: a table that cannot be
 *  read is the page's error state, not a "not saved". */
async function lastWeekSnapshotRead(tx: Tx, weekStart: string, now: string): Promise<LastWeekSnapshot | null> {
  const saved = await rows<{ figure_code: string; reading: string; recorded_at: unknown }>(
    tx,
    raw`select figure_code, reading::text, recorded_at from desk.weekly_figure where week_start = ${weekStart}::date`,
  )
  if (saved.length === 0) return null
  const byCode = new Map(saved.map((r) => [r.figure_code, r]))
  const figures = {} as Record<SnapshotCode, AppObservation>
  for (const f of SNAPSHOT_FIGURES) figures[f.code] = savedObservation(f.shape, byCode.get(f.code), now)
  return { weekStart, figures }
}

export async function fridaySheet(session: AppSession): Promise<{
  asOf: string
  roadmap: RoadmapFive
  market: MarketFive
  provider: ProviderFive
  weeklyFour: WeeklyFourRow[]
  monthly: MonthlyMetrics
  lastWeekFigures: LastWeekSnapshot | null
}> {
  const now = clock().iso()
  const today = clock().today()
  const weekStart = mondayOf(now)

  return readAsDesk(session, needOf('desk/friday.fridaySheet'), async (tx) => {
    const manual = await rows<{ metric_code: ManualMetricCode; reading: string; updated_at: unknown; note: string | null }>(
      tx,
      raw`select metric_code, reading::text, updated_at, note from desk.manual_metric where week_start = ${weekStart}::date`,
    )
    const byCode = new Map(manual.map((r) => [r.metric_code, r]))
    const readingOf = (c: ManualMetricCode) => byCode.get(c)?.reading ?? null
    const updatedOf = (c: ManualMetricCode) => toIso(byCode.get(c)?.updated_at as never) ?? now

    /* Last week's hand-entered rows (W6-C0): the same table, the Monday seven days earlier. */
    const lastWeekStart = addCalendarDays(weekStart as never, -7)
    const previous = await rows<{ metric_code: ManualMetricCode; reading: string; updated_at: unknown }>(
      tx,
      raw`select metric_code, reading::text, updated_at from desk.manual_metric where week_start = ${lastWeekStart}::date`,
    )
    const previousByCode = new Map(previous.map((r) => [r.metric_code, r]))
    const lastWeekOf = (c: ManualMetricCode): AppObservation => {
      const r = previousByCode.get(c)
      const at = toIso(r?.updated_at as never) ?? now
      return r ? count(Number(r.reading), at) : { ...count(0, at), value: null, quality: 'unmeasurable' } // lint-fmt-allow: integer count, not money
    }
    const lastWeek: LastWeekFour | null =
      previous.length === 0
        ? null
        : {
            weekStart: lastWeekStart,
            emailsSent: lastWeekOf('roadmap.emails_sent'),
            callsHeld: lastWeekOf('roadmap.calls_held'),
            tenantsConnected: lastWeekOf('roadmap.tenants_connected'),
            reportsDelivered: lastWeekOf('roadmap.reports_delivered'),
          }

    const lastWeekFigures = await lastWeekSnapshotRead(tx, lastWeekStart, now)

    const filingDate = dateFact('cftc.target_filing_date').value
    const daysToFiling = diffDays(today, filingDate)

    const roadmap: RoadmapFive = {
      weekStart,
      emailsSent: count(Number(readingOf('roadmap.emails_sent') ?? 0), updatedOf('roadmap.emails_sent')), // lint-fmt-allow: integer count, not money
      callsHeld: count(Number(readingOf('roadmap.calls_held') ?? 0), updatedOf('roadmap.calls_held')), // lint-fmt-allow: integer count, not money
      tenantsConnected: count(Number(readingOf('roadmap.tenants_connected') ?? 0), updatedOf('roadmap.tenants_connected')), // lint-fmt-allow: integer count, not money
      reportsDelivered: count(Number(readingOf('roadmap.reports_delivered') ?? 0), updatedOf('roadmap.reports_delivered')), // lint-fmt-allow: integer count, not money
      daysToFiling: { value: String(daysToFiling), unit: 'count', decimals: 0, observedAt: now, quality: 'measured', sourceKind: 'assessment', method: '#desk-friday-v0' },
      rows: MANUAL_METRIC_CODES.map((code) => ({ code, reading: readingOf(code), updatedAt: byCode.get(code) ? updatedOf(code) : null, note: byCode.get(code)?.note ?? null })),
      lastWeek,
    }

    /* A READ THAT DID NOT ANSWER IS NOT A ZERO (21 Sep 2026, CLAUDE.md rule 2).

       `.catch(() => [])` turned every failure on `market.mv_market_five` into an absent row,
       and `mv?.listings_attested ?? 0` then stamped five zeros with `quality: 'measured'` and
       `observedAt: now` — the product's own provenance vocabulary asserting "we measured
       this, and the market did nothing this week" over a read that never happened. Rule 2 is
       explicit: if data is missing, render the em dash and leave it.

       `readOrNull` is P2's graded helper: it logs a missing schema object and returns null,
       and RETHROWS anything else rather than hiding it. A null read now produces the
       `unmeasurable` observation that `<Figure>` already renders as an em dash, so the desk
       can tell "nothing happened" from "we could not look". */
    const mvRows = await marketFiveRead(tx)
    const mv = mvRows?.[0]
    const marketAsOf = mv ? (toIso(mv.as_of as never) ?? now) : now
    /* `mvRows === null` is the read failing; `mvRows === []` is the matview genuinely empty,
       which IS a measured zero and stays one. */
    const five = (n: number | undefined): AppObservation =>
      mvRows === null ? estCount(null, marketAsOf, '#desk-friday-v0') : count(n ?? 0, marketAsOf, '#desk-friday-v0')
    const market: MarketFive = {
      listingsAttested: five(mv?.listings_attested),
      slicesMatched: five(mv?.slices_matched),
      slicesConsented: five(mv?.slices_consented),
      slicesExecuted: five(mv?.slices_executed),
      slicesPrinted: five(mv?.slices_printed),
    }

    const consentRows = await providerFiveRead(tx)
    const consentAgg = consentRows?.[0]
    const agg = (n: number | undefined): AppObservation =>
      consentRows === null ? estCount(null, now, '#desk-friday-v0') : count(n ?? 0, now, '#desk-friday-v0')

    const provider: ProviderFive = {
      consentsSent: agg(consentAgg?.sent),
      consentsReceived: agg(consentAgg?.received),
      medianDaysToConsent: estCount(consentAgg?.median_days ?? null, now),
      closedSlices: agg(consentAgg?.closed_slices),
      providersWithClosedSlice: agg(consentAgg?.providers_with_closed),
    }

    /* NO `.catch(() => [])` HERE (debt register #37, Round 4 · Part 2). A week-by-week table that
       could not be read is not an empty one: the read throws, the page shows its error state, and the
       desk is told, instead of being shown a Weekly review with the four weeks quietly missing. */
    const weeklyFourRaw = await rows<{
      week_start: unknown; provider: string; slices_executed: number; executed_face_value: string | null; currency: string | null; median_days_to_consent: string | null; prints: number
    }>(tx, raw`select * from market.mv_weekly_dashboard order by week_start desc, provider limit 12`)
    const weeklyFour: WeeklyFourRow[] = weeklyFourRaw.map((r) => ({
      weekStart: toIso(r.week_start as never)?.slice(0, 10) ?? '',
      provider: r.provider,
      slicesExecuted: r.slices_executed,
      executedFaceValue: r.executed_face_value ?? '0',
      currency: r.currency ?? 'USD',
      medianDaysToConsent: r.median_days_to_consent === null ? null : Math.round(Number(r.median_days_to_consent)), // lint-fmt-allow: a day count, not money
      prints: r.prints,
    }))

    // Monthly metrics: the corpus names these figures (product.md §1.4 / 14 §2) but gives no
    // formula for most of them. The fill rate has a defensible ratio over tables that exist and
    // is rendered 'estimated' so the reader is not told it is measured; every other one is an
    // honest unmeasurable slot until a package owns the table that could answer it.
    const fill = await fillCounts(tx)
    const fillRate = fill ? fillRatePct(fill.everListed, fill.matched) : null

    const monthly: MonthlyMetrics = {
      fillRate: { value: fillRate === null ? null : fillRate.toFixed(2), unit: '%', decimals: 1, observedAt: now, quality: fillRate === null ? 'unmeasurable' : 'estimated', sourceKind: 'derived', method: '#desk-friday-v0' }, // lint-fmt-allow: Decimal#toFixed, not Number#toFixed
      timeToFillDays: { value: null, unit: 'days', decimals: 1, observedAt: now, quality: 'unmeasurable', sourceKind: 'derived', method: '#desk-friday-v0' },
      buySellRatio: { value: null, unit: '×', decimals: 2, observedAt: now, quality: 'unmeasurable', sourceKind: 'derived', method: '#desk-friday-v0' },
      quoteDispersion: { value: null, unit: '%', decimals: 1, observedAt: now, quality: 'unmeasurable', sourceKind: 'derived', method: '#desk-friday-v0' },
      /* PRINTS PER SERIES PER WINDOW IS NOT A NUMBER THIS DESK CAN READ (Wave 0 round 3,
         verdict2-1 #6). The tile carried `mv_market_five.slices_printed` — every slice ever
         printed, all time, all series together (0014_views_rules.sql) — under a label that
         asks for a per-series rate inside a window. Neither half of the ratio is here: a
         print's series lives in `index.*`, which the index barrier keeps from every staff
         role (CLAUDE.md rule 13), and no market table names the series a slice was printed
         to. A month's `printed_at` count over "distinct series" would divide by a number
         the desk cannot see. So it is the em dash, like its siblings, and the page lists it
         under "waiting on their upstream tables"; the lifetime total stays where it is true,
         as the Market five's "slices printed". */
      printsPerSeries: { value: null, unit: 'count', decimals: 0, observedAt: now, quality: 'unmeasurable', sourceKind: 'derived', method: '#desk-friday-v0' },
      hoursToCloseTrend: { value: null, unit: 'days', decimals: 1, observedAt: now, quality: 'unmeasurable', sourceKind: 'derived', method: '#desk-friday-v0' },
      costToOnboardTrend: { value: null, unit: 'USD', decimals: 0, observedAt: now, quality: 'unmeasurable', sourceKind: 'derived', method: '#desk-friday-v0' },
      membersVsVolume: { value: null, unit: '×', decimals: 2, observedAt: now, quality: 'unmeasurable', sourceKind: 'derived', method: '#desk-friday-v0' },
      twoSidedCoverage: { value: null, unit: '%', decimals: 1, observedAt: now, quality: 'unmeasurable', sourceKind: 'derived', method: '#desk-friday-v0' },
    }

    return { asOf: now, roadmap, market, provider, weeklyFour, monthly, lastWeekFigures }
  })
}
