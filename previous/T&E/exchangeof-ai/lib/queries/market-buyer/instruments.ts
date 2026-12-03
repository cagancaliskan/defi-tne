/* The Market workspace's instrument-level reads (plan v4.1 §1.1 "Instrument selector",
   "Strip", "Activity chart", "Blotter"; §4.3). The shapes are the contract in
   lib/queries/market/workspace-types.ts; nothing here is a translated string, every figure is
   a decimal string or an integer, and a value the database cannot give is null (rule 2).

   WHICH SESSION EACH READ RUNS IN — the whole point of this module is that the session, not
   a WHERE clause alone, is what decides who sees what:

     instrumentBoard(tx, nowIso)         caller's `asMarketReader` (staff-shaped). Market-wide
                                         by nature, like listBrowse: `postedOpen` is listBrowse's
                                         own predicate, aggregated, so it discloses nothing the
                                         board does not already show every eligible buyer.
     myActivityByInstrument(tx, tenant)  caller's `asMarketReader`, the tenant passed explicitly
                                         (listMyMatches' shape) and filtered on in every clause.
     referenceFor(tx, cards)             list rates in the caller's `tx` (reference data, granted
                                         to app_tenant and app_staff alike); the index headline
                                         through publishedSeries(), which opens its OWN
                                         `asPublicReader` session (app_tenant, null tenant) — the
                                         barrier is crossed only by the 0702 view, as on the
                                         signed-out landing.
     weeklyActivity(ctx, provider, n)    opens a TENANT session: app_tenant holds SELECT on
                                         market.v_weekly_activity and ops.matview_refresh and on
                                         nothing behind them, so the grant IS the enforcement.
                                         Nothing under lib/queries/market-* names the staff-only
                                         matview (tests/perimeter/market-weekly-grant.test.ts). */
import type { InstrumentKind, PriceMode, ProviderKind } from '@/domain/enums'
import type { TenantContext } from '@/lib/auth/session'
import { log } from '@/lib/log'
import { DONE_SLICE_STATES, OPEN_LISTING_STATES, type InstrumentCard, type InstrumentReference, type MyActivity, type WeeklyActivity } from '@/lib/queries/market/workspace-types'
import { listRateFor } from '@/lib/queries/market-seller/reference'
import { publishedSeries, type PublicPoint } from '@/lib/queries/index/public'
import { asBuyerTenant, raw, rows, toIso, type Tx } from './sql'

/* ── the instrument selector ─────────────────────────────────────────────────────────── */

/** Every instrument rule in force at the business clock, with the posted book's count over
 *  it. `postedOpen` counts listBrowse's rows — `l.state = 'listed' and ir.price_mode =
 *  'posted' and l.units_available > 0` over the LISTING's own rule (browse.ts), grouped by
 *  the rule's identity (provider, instrument, region, data class), so a listing filed under
 *  an earlier version of the same rule is counted where listBrowse shows it. Refused-in-
 *  writing rules are returned, not dropped: the reader must meet the refusal before a ticket. */
export async function instrumentBoard(tx: Tx, nowIso: string): Promise<InstrumentCard[]> {
  const found = await rows<{
    instrument: InstrumentKind
    provider: ProviderKind
    region: string
    data_class: string
    unit: string
    price_mode: PriceMode
    consent_status: InstrumentCard['consentStatus']
    refused_in_writing: boolean
    posted_open: number
    soonest_transfer_by: string | null
  }>(
    tx,
    raw`select ir.instrument::text as instrument, ir.provider::text as provider, ir.region, ir.data_class, ir.unit,
               ir.price_mode::text as price_mode, ir.consent_status::text as consent_status, ir.refused_in_writing,
               coalesce(p.posted_open, 0)::int as posted_open,
               to_char(p.soonest_transfer_by, 'YYYY-MM-DD') as soonest_transfer_by
          from market.instrument_rule ir
          left join (
            select lr.provider, lr.instrument, lr.region, lr.data_class,
                   count(*) as posted_open, min(l.transfer_by) as soonest_transfer_by
              from market.listing l
              join market.instrument_rule lr on lr.id = l.instrument_rule_id
             where l.state = 'listed' and lr.price_mode = 'posted' and l.units_available > 0
             group by 1, 2, 3, 4
          ) p on p.provider = ir.provider and p.instrument = ir.instrument
             and p.region = ir.region and p.data_class = ir.data_class
         where ir.effective_from <= ops.now() and (ir.effective_to is null or ir.effective_to > ops.now())
         order by ir.instrument::text, ir.region, ir.data_class`,
  )
  return found.map((r) => ({
    instrument: r.instrument,
    provider: r.provider,
    region: r.region,
    dataClass: r.data_class,
    unit: r.unit,
    priceMode: r.price_mode,
    consentStatus: r.consent_status,
    status: r.refused_in_writing ? 'refused_in_writing' : 'open',
    postedOpen: r.posted_open,
    soonestTransferBy: r.soonest_transfer_by,
    observedAt: nowIso,
  }))
}

/* ── the reader's own position, per instrument ───────────────────────────────────────── */

/** One row per instrument this organisation has anything OPEN on, either side — the one
 *  predicate (workspace-types.ts "the one predicate for open"), so that summed over the
 *  instruments `openListings + openTransfers` IS blotterCounts' `transfers` and the Transfers
 *  tab's Open view, and `openRfqs` is the buyer seat's `requests`:
 *
 *    openListings   offers — an open-state listing with no slice that has not exited (a
 *                   listing with a live slice is represented by that slice, never twice);
 *    openTransfers  slices in flight, either side — not exited, not done (settled/printed);
 *    openRfqs       this organisation's requests still taking quotes — open and before the
 *                   quote deadline at the business clock.
 *
 *  Units are summed as numeric in the database and leave it as text — never a JS number. */
export async function myActivityByInstrument(tx: Tx, tenantId: string): Promise<MyActivity[]> {
  const openStates = OPEN_LISTING_STATES.join(',')
  const found = await rows<{
    instrument: InstrumentKind
    open_listings: number
    open_transfers: number
    open_rfqs: number
    buying_units: string
    selling_units: string
  }>(
    tx,
    raw`with l as (
          select ir.instrument, count(*)::int as n
            from market.listing l
            join market.instrument_rule ir on ir.id = l.instrument_rule_id
           where l.tenant_id = ${tenantId}::uuid
             and l.state::text = any(string_to_array(${openStates}, ','))
             and not exists (select 1 from market.slice x where x.listing_id = l.id and x.exited_at is null)
           group by 1
        ), s as (
          select ir.instrument, count(*)::int as n,
                 coalesce(sum(s.units) filter (where s.buyer_tenant_id = ${tenantId}::uuid), 0) as buying,
                 coalesce(sum(s.units) filter (where s.tenant_id = ${tenantId}::uuid), 0) as selling
            from market.slice s
            join market.listing l on l.id = s.listing_id
            join market.instrument_rule ir on ir.id = l.instrument_rule_id
           where (s.tenant_id = ${tenantId}::uuid or s.buyer_tenant_id = ${tenantId}::uuid)
             and s.exited_at is null
             and not (s.state::text = any(string_to_array(${DONE_SLICE_STATES.join(',')}, ',')))
           group by 1
        ), r as (
          select ir.instrument, count(*)::int as n
            from market.rfq r
            join market.instrument_rule ir on ir.id = r.instrument_rule_id
           where r.tenant_id = ${tenantId}::uuid and r.state = 'open' and r.deadline_at > ops.now()
           group by 1
        ), i as (
          select instrument from l union select instrument from s union select instrument from r
        )
        select i.instrument::text as instrument,
               coalesce(l.n, 0)::int as open_listings,
               coalesce(s.n, 0)::int as open_transfers,
               coalesce(r.n, 0)::int as open_rfqs,
               coalesce(s.buying, 0)::text as buying_units,
               coalesce(s.selling, 0)::text as selling_units
          from i
          left join l on l.instrument = i.instrument
          left join s on s.instrument = i.instrument
          left join r on r.instrument = i.instrument
         order by i.instrument::text`,
  )
  return found.map((r) => ({
    instrument: r.instrument,
    openListings: r.open_listings,
    openTransfers: r.open_transfers,
    openRfqs: r.open_rfqs,
    buyingUnits: r.buying_units,
    sellingUnits: r.selling_units,
  }))
}

/* ── the strip's two reference figures ───────────────────────────────────────────────── */

/** A headline qualifies as a reference only when it is a live, unflagged published value:
 *  InstrumentReference carries no flag or series state, so a flagged, suspended or delisted
 *  point would reach the strip without the caveat that makes it honest. */
function usableHeadline(p: PublicPoint): boolean {
  return p.value !== null && !p.flagged && p.suspendedAt === null && p.delistedAt === null
}

/** Per card: the list rate the corridor is built on (listRateFor — the region's own rate
 *  first, as the seller's corridor reads it) and the free-tier published index headline for
 *  the same instrument and region (one publishedSeries() call for all cards; the card's own
 *  data class is preferred, then the lowest series code, publishedSeries' own order).
 *
 *  `headline.seriesId` is the series KEY `/series/[id]` resolves — publishedSeries() exposes
 *  the series code and the POINT id, not series_id, and the route accepts a code or a series
 *  uuid (lib/queries/index/public.ts keyFilter) — so it carries the code. */
export async function referenceFor(tx: Tx, cards: readonly InstrumentCard[]): Promise<Map<InstrumentKind, InstrumentReference>> {
  const [rates, series] = await Promise.all([
    Promise.all(cards.map((c) => listRateFor(tx, c.instrument, c.region))),
    publishedSeries().catch((e: unknown) => {
      // The reference is a courtesy on the strip, never a precondition of the workspace:
      // an unreadable series list is logged with its code and rendered as the em dash.
      log.error('market_buyer.reference.series_unreadable', { error: e })
      return [] as PublicPoint[]
    }),
  ])
  const out = new Map<InstrumentKind, InstrumentReference>()
  cards.forEach((card, i) => {
    if (out.has(card.instrument)) return
    const rate = rates[i]
    const candidates = series.filter((p) => p.instrument === card.instrument && p.region === card.region && usableHeadline(p))
    const point = candidates.find((p) => p.dataClass === card.dataClass) ?? candidates[0] ?? null
    out.set(card.instrument, {
      listRate: rate
        ? { rate: rate.rate, currency: rate.currency.trim(), unit: rate.unit, rateBasis: rate.rateBasis, observedAt: rate.observedAt }
        : null,
      headline:
        point && point.value !== null
          ? { value: point.value, currency: point.currency.trim(), unit: point.unit, nTx: point.nTx, asOf: point.asOf, seriesCode: point.code, seriesId: point.code }
          : null,
    })
  })
  return out
}

/* ── the activity chart ──────────────────────────────────────────────────────────────── */

/** The stamp row the refresh writes for the view this module reads (0042 stamps the view
 *  beside every matview it refreshes, so the tenant path never names the matview). */
const WEEKLY_STAMP = 'market.v_weekly_activity'

/** Executed slices per week for one provider over the last `weeks` weeks — the current
 *  (ISO, Monday-start) week at the business clock and the `weeks − 1` before it. Only the
 *  weeks the view holds are returned: nothing is zero-filled here, so an empty range is an
 *  empty array and the page does not render the panel (ui-rules §7). `refreshedAt` is when
 *  the refresh last materialised it, or null — "not yet refreshed", never a made-up date. */
export async function weeklyActivity(ctx: TenantContext, provider: ProviderKind, weeks: number): Promise<WeeklyActivity> {
  const n = Number.isInteger(weeks) ? Math.min(Math.max(weeks, 1), 520) : 12
  return asBuyerTenant(ctx, async (tx) => {
    // NULL where 0045 withholds the week's count (the k-rule) — carried as null, never as 0.
    const points = await rows<{ week_start: string; slices_executed: number | null }>(
      tx,
      raw`select to_char(week_start, 'YYYY-MM-DD') as week_start, slices_executed
            from market.v_weekly_activity
           where provider = ${provider}::register.provider_kind
             and week_start >= ops.today() - (extract(isodow from ops.today())::int - 1) - (${n}::int - 1) * 7
             and week_start <= ops.today()
           order by week_start`,
    )
    const stamp = await rows<{ refreshed_at: Date | string }>(
      tx,
      raw`select refreshed_at from ops.matview_refresh where relation = ${WEEKLY_STAMP}`,
    )
    return {
      provider,
      points: points.map((p) => ({ weekStart: p.week_start, slicesExecuted: p.slices_executed })),
      refreshedAt: toIso(stamp[0]?.refreshed_at ?? null),
    }
  })
}
