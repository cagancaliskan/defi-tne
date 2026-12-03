/* Shared dashboard plumbing (P5I brief build item 4): the market five and the weekly four,
   read straight off P1's matviews (`market.mv_market_five`, `market.mv_weekly_dashboard`)
   so `/regulator` and any future cross-area consumer share one query rather than each
   re-deriving it the way `lib/queries/desk/friday.ts` (P5-B, page-owned) already does for
   the desk's own Friday sheet — that file is NOT rewired to this one (it works and is
   tested; duplicating its exact view-model shape here would be gratuitous churn on
   another package's file), but a later page can call these instead of copying its SQL.

   The "provider five", 06 §6's twelve numbers, two-sided coverage and members-vs-volume
   have no backing table or matview anywhere in the tree — `desk/friday.ts`'s own report
   already flagged this (no formula, no owning table for most of them) and nothing built
   since has changed that. `dashboardTwelve()` below returns them as honest `unmeasurable`
   slots rather than inventing a query against data that does not exist, matching
   `lib/queries/desk/friday.ts`'s own convention for the same numbers. */
import type { Tx } from '@/lib/db/withSession'
import type { AppObservation } from '@/lib/fmt/figure'
import type { AppSession } from '@/lib/auth/session'
import { asAdminJob, asRegulator, countObs, raw, rows, toIso, toIsoDate } from '@/lib/queries/admin/sql'

/* Every count below is an `AppObservation`, not a bare number (CLAUDE.md rule 1; wave-2
   review P5-I#1) — `observedAt` is the matview's own `as_of` (a full ISO instant via
   `toIso`, never the date-only `toIsoDate` a <Figure>'s `observedAt` would throw on), and
   `completeness` is the matview's `completeness_pct` as a 0..1 fraction, carried on every
   figure rather than as a separate, unused top-level field. */
export type MarketFive = {
  asOf: string | null
  listingsAttested: AppObservation
  slicesMatched: AppObservation
  slicesConsented: AppObservation
  slicesExecuted: AppObservation
  slicesPrinted: AppObservation
}

async function marketFiveRow(tx: Tx): Promise<MarketFive> {
  const found = await rows<{
    as_of: string
    listings_attested: string
    slices_matched: string
    slices_consented: string
    slices_executed: string
    slices_printed: string
    completeness_pct: string
  }>(
    tx,
    raw`select as_of::text, listings_attested::text, slices_matched::text, slices_consented::text, slices_executed::text, slices_printed::text, completeness_pct::text
        from market.mv_market_five limit 1`,
  )
  const r = found[0]
  const asOfIso = r ? toIso(r.as_of) : null
  const now = asOfIso ?? undefined // countObs() defaults to clock().iso() when this is undefined
  const completeness = r ? Number(r.completeness_pct) / 100 : undefined // lint-fmt-allow: a display-only percentage (numeric(5,2)), not money
  const withCompleteness = (o: AppObservation): AppObservation => (completeness === undefined ? o : { ...o, completeness })
  if (!r) {
    return {
      asOf: null,
      listingsAttested: withCompleteness(countObs(0, now)),
      slicesMatched: withCompleteness(countObs(0, now)),
      slicesConsented: withCompleteness(countObs(0, now)),
      slicesExecuted: withCompleteness(countObs(0, now)),
      slicesPrinted: withCompleteness(countObs(0, now)),
    }
  }
  return {
    asOf: toIsoDate(r.as_of),
    listingsAttested: withCompleteness(countObs(parseInt(r.listings_attested, 10), now)),
    slicesMatched: withCompleteness(countObs(parseInt(r.slices_matched, 10), now)),
    slicesConsented: withCompleteness(countObs(parseInt(r.slices_consented, 10), now)),
    slicesExecuted: withCompleteness(countObs(parseInt(r.slices_executed, 10), now)),
    slicesPrinted: withCompleteness(countObs(parseInt(r.slices_printed, 10), now)),
  }
}

export type WeeklyRow = {
  weekStart: string | null
  provider: string
  slicesExecuted: AppObservation
  executedFaceValue: string
  currency: string
  medianDaysToConsent: number | null
  prints: AppObservation
}

async function weeklyFourRows(tx: Tx): Promise<WeeklyRow[]> {
  const found = await rows<{
    week_start: string
    provider: string
    slices_executed: string
    executed_face_value: string | null
    currency: string
    median_days_to_consent: string | null
    prints: string
  }>(
    tx,
    raw`select week_start::text, provider::text, slices_executed::text, executed_face_value::text, currency, median_days_to_consent::text, prints::text
        from market.mv_weekly_dashboard order by week_start desc, provider limit 20`,
  )
  return found.map((r) => {
    const weekStartIso = toIso(r.week_start) // the week's own date, not "now" — a real observedAt
    return {
      weekStart: toIsoDate(r.week_start),
      provider: r.provider,
      slicesExecuted: countObs(parseInt(r.slices_executed, 10), weekStartIso ?? undefined),
      executedFaceValue: r.executed_face_value ?? '0',
      currency: r.currency,
      medianDaysToConsent: r.median_days_to_consent === null ? null : Number(r.median_days_to_consent), // lint-fmt-allow: a day count read from percentile_cont(), not money
      prints: countObs(parseInt(r.prints, 10), weekStartIso ?? undefined),
    }
  })
}

/** As `te_staff` — every admin/desk consumer. */
export function marketFiveForStaff(): Promise<MarketFive> {
  return asAdminJob(marketFiveRow)
}
export function weeklyFourForStaff(): Promise<WeeklyRow[]> {
  return asAdminJob(weeklyFourRows)
}

/** As `regulator_readonly` — /regulator's own session, RLS-scoped to what that role may
 *  see (the matview carries no tenant_id, so the row set is identical; the ROLE differs,
 *  which is what proves the read-only grant rather than an app_staff shortcut). */
export function marketFiveForRegulator(session: AppSession): Promise<MarketFive> {
  return asRegulator(session, marketFiveRow)
}
export function weeklyFourForRegulator(session: AppSession): Promise<WeeklyRow[]> {
  return asRegulator(session, weeklyFourRows)
}

export type UnmeasurableFigure = { quality: 'unmeasurable'; reason: string }
export type DashboardTwelve = Record<
  | 'timeToFillDays'
  | 'buySellRatio'
  | 'quoteDispersion'
  | 'hoursToCloseTrend'
  | 'costToOnboardTrend'
  | 'membersVsVolume'
  | 'twoSidedCoverage'
  | 'fillRate'
  | 'printsPerSeries'
  | 'providerFive'
  | 'friday06Six',
  UnmeasurableFigure
>

const NO_TABLE_REASON = 'no owning table or matview built for this figure in this wave — see this package’s report'

/** 06 §6's twelve numbers, provider five, two-sided coverage, members-vs-volume: no
 *  backing table anywhere in the build (see this file's header). Named here, honestly
 *  unmeasurable, so a page that wants them renders `<Figure suppressed>` rather than a
 *  fabricated zero. */
export function dashboardTwelve(): DashboardTwelve {
  const slot: UnmeasurableFigure = { quality: 'unmeasurable', reason: NO_TABLE_REASON }
  return {
    timeToFillDays: slot,
    buySellRatio: slot,
    quoteDispersion: slot,
    hoursToCloseTrend: slot,
    costToOnboardTrend: slot,
    membersVsVolume: slot,
    twoSidedCoverage: slot,
    fillRate: slot,
    printsPerSeries: slot,
    providerFive: slot,
    friday06Six: slot,
  }
}
