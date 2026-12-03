/* The Technical island's props (spec §3.3.1). Type-only, so the server component that renders
   the island (components/charts/series-chart.tsx, lane B) and the workspace share one contract.

   The island receives NO session, tenant, raw row or id beyond the series code, and nothing the
   payload types do not name (§7.2): everything here is published in the flight payload.
   `capabilities.stamp.licensedTo` is the reader's own organisation, present only when
   `capabilities.snapshot` is true. */
import type { ReactNode } from 'react'
import type { FigureLabels } from '@/components/figure/labels'
import type { Locale } from '@/i18n/routing'
import type { ChartCapabilities, ChartPayload, ChartView, ComparableSeries, CountPoint, FixingPoint, IsoDate, StaffPoint, StepPoint } from '@/lib/charts/types'

/** `common.figure.*` and two `index.shared.*` templates, read on the server with `t.raw`. */
export type TechnicalLabels = FigureLabels & {
  /** index.shared.basedOn — "Based on {n} transactions from {m} counterparties." */
  basedOn: string
  /** index.shared.nTransactions — "{n} transactions" (an observation's nLabel). */
  nTransactions: string
}

export type TechnicalProps = {
  /** The full entitled window (≤ 1,830 published days). */
  primary: ChartPayload<FixingPoint>
  /** Index page only: band, drafts, revisions (C-M3 draws the band). Its presence refuses a snapshot. */
  staff?: ChartPayload<StaffPoint>
  /** Index page only: prints in window. Its presence refuses a snapshot. */
  sample?: ChartPayload<CountPoint>
  /** Compared series (C-M2), ≤ 3. */
  compare: ChartPayload<FixingPoint>[]
  /** Series the viewer may open or compare, server-filtered (§7.3). */
  comparable: ComparableSeries[]
  /** The list rate (licensee tenants): an Indicators › More data row. */
  listRate?: ChartPayload<StepPoint>
  /** All <provider> transfers per week (C-M2). */
  activity?: ChartPayload<CountPoint>
  view: ChartView
  /** clock().today() on the server: the chart never reads a clock. */
  today: IsoDate
  locale: Locale
  capabilities: ChartCapabilities
  labels: TechnicalLabels
  /** `/${locale}${routes.method}` — the method link every figure carries. */
  methodHref: string
  /** routes.series(code) or routes.index.series(id), locale-less. */
  hrefBase: string
  /** Server-rendered content for the Details panel (the page's mix, lane D1). */
  details?: ReactNode
}
