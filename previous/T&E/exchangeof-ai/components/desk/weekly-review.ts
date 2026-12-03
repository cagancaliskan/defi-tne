/* The Weekly review as one table in three groups (Wave 6, W6-L1, 26 Sep 2026; w6-staff-merges.md §0.3
   item 3, §6.5; DECISIONS-SPEC §8 Q-F1; BUILD-SPEC-W3-7 V34).

     Getting to the filing (entered by hand)   This week · Last week
       Emails sent · Calls held · Customers connected · Reports delivered
     Transfers now                             Now
       On offer · Buyer found · Provider approved · Delivered or later · Complete
     Provider consent to date                  To date
       Requests sent · Answers received · Median days to consent · Transfers paid out ·
       Providers with a paid-out transfer

   "LAST WEEK" BESIDE EVERY GROUP (Round 4 · Part 2, debt register #66). The four hand-entered
   figures are per week (`desk.manual_metric.week_start`): `roadmap.lastWeek`. The transfer figures
   are the market as it stands (`market.mv_market_five`) and the consent figures are totals to date,
   so neither has a week of its own to look up; the `desk_weekly_snapshot` job saves them every
   Monday into `desk.weekly_figure` and `fridaySheet().lastWeekFigures` carries last week's saved
   readings. Each group gets its "Last week" column only when something was saved for that week —
   never a column of em dashes (CLAUDE.md rule 2) — and inside the column a figure with no saved
   reading is the em dash, never a zero. The week-by-week comparison is the "Last four weeks" table
   under this one.

   The labels are message KEYS from the root, resolved by the page: the transfer words are the ones
   the customer's transfer sheet uses (`states.*`), and no label is "Friday" anywhere a person
   reads (V34, tests/unit/desk/weekly-review.test.ts). Pure: no I/O, no translation, no clock. */
import type { AppObservation } from '@/lib/fmt/figure'
import type { LastWeekFour, LastWeekSnapshot, MarketFive, ProviderFive, RoadmapFive, SnapshotCode } from '@/lib/queries/desk/friday'

export type WeeklyRow = {
  /** A stable name for the row: `data-weekly-row`, and the figure's `where`. */
  id: string
  /** The root message key of its label. */
  labelKey: string
  /** One figure per column of its group, in column order. */
  values: AppObservation[]
}

export type WeeklyGroup = {
  id: 'filing' | 'transfers' | 'consent'
  /** The root message key of the group's name. */
  nameKey: string
  /** The root message keys of its columns after the label. */
  columnKeys: string[]
  rows: WeeklyRow[]
}

export type WeeklyData = { roadmap: RoadmapFive; market: MarketFive; provider: ProviderFive; lastWeekFigures?: LastWeekSnapshot | null }

const K = 'desk.reports.weekly'

/** The three groups, in order. Each draws "Last week" only when last week's figures exist: the
 *  hand-entered ones (`roadmap.lastWeek`) for the first group, the saved snapshot
 *  (`lastWeekFigures`) for the other two. */
export function weeklyGroups({ roadmap, market, provider, lastWeekFigures }: WeeklyData): WeeklyGroup[] {
  const last: LastWeekFour | null = roadmap.lastWeek
  const snap = lastWeekFigures ?? null
  /** One figure per row after "Now"/"To date": last week's saved reading of the same figure. */
  const withLast = (now: AppObservation, code: SnapshotCode): AppObservation[] => (snap ? [now, snap.figures[code]] : [now])
  const manual = (id: string, labelKey: string, now: AppObservation, before: AppObservation | undefined): WeeklyRow => ({
    id,
    labelKey,
    values: last && before ? [now, before] : [now],
  })
  return [
    {
      id: 'filing',
      nameKey: `${K}.groupFiling`,
      columnKeys: last ? [`${K}.col.thisWeek`, `${K}.col.lastWeek`] : [`${K}.col.thisWeek`],
      rows: [
        manual('emails', `${K}.emailsSent`, roadmap.emailsSent, last?.emailsSent),
        manual('calls', `${K}.callsHeld`, roadmap.callsHeld, last?.callsHeld),
        manual('customers', `${K}.customersConnected`, roadmap.tenantsConnected, last?.tenantsConnected),
        manual('reports', `${K}.reportsDelivered`, roadmap.reportsDelivered, last?.reportsDelivered),
      ],
    },
    {
      id: 'transfers',
      nameKey: `${K}.groupTransfers`,
      columnKeys: snap ? [`${K}.col.now`, `${K}.col.lastWeek`] : [`${K}.col.now`],
      rows: [
        { id: 'on-offer', labelKey: 'states.listing.listed', values: withLast(market.listingsAttested, 'market.listings_attested') },
        { id: 'buyer-found', labelKey: 'states.slice.matched', values: withLast(market.slicesMatched, 'market.slices_matched') },
        { id: 'approved', labelKey: 'states.slice.consented', values: withLast(market.slicesConsented, 'market.slices_consented') },
        { id: 'delivered', labelKey: `${K}.deliveredOrLater`, values: withLast(market.slicesExecuted, 'market.slices_executed') },
        { id: 'complete', labelKey: 'states.slice.printed', values: withLast(market.slicesPrinted, 'market.slices_printed') },
      ],
    },
    {
      id: 'consent',
      nameKey: `${K}.groupConsent`,
      columnKeys: snap ? [`${K}.col.toDate`, `${K}.col.lastWeek`] : [`${K}.col.toDate`],
      rows: [
        { id: 'requests', labelKey: `${K}.requestsSent`, values: withLast(provider.consentsSent, 'provider.consents_sent') },
        { id: 'answers', labelKey: `${K}.answersReceived`, values: withLast(provider.consentsReceived, 'provider.consents_received') },
        { id: 'median', labelKey: `${K}.medianDays`, values: withLast(provider.medianDaysToConsent, 'provider.median_days_to_consent') },
        { id: 'paid', labelKey: `${K}.paidTransfers`, values: withLast(provider.closedSlices, 'provider.closed_slices') },
        { id: 'providers-paid', labelKey: `${K}.providersPaid`, values: withLast(provider.providersWithClosedSlice, 'provider.providers_with_closed_slice') },
      ],
    },
  ]
}
