/* <SimpleChart> — the price chart every entitled reader meets first (charts spec §3.2): answer "is
   the price going up?" in three seconds, with one headline number the chart moves.

     ┌ headline ─────────────────────────────────────────────────────────────────────┐
     │ $118.40   ▲ +$4.80 (+4.2%)  since 26 Jun 2026                                   │  line 1
     │ 23 Sep 2026 · Index                                                             │  line 2
     │ Based on 14 transactions from 9 counterparties.                                 │  line 3
     │ 2.1% below the list rate                                                        │  line 4, only when it holds
     ├ plot (220px phone / 260px md+), price labels right, date ticks under ───────────┤
     │ 3M  1Y  All                           ● Index   ○ Assessment (thresholds not met)│
     │ ▸ Every published day                                                           │  the table fold
     └ [the assessment note, when the latest day is an assessment]                     ┘

   Server-rendered: the picture, the words and the table are in the first HTML and work with
   JavaScript off. One small client island (scrub.tsx) makes the plot a slider and moves the
   headline; it receives the range's days and nothing else.

   The mode link is not drawn here: it is the Panel's action (components/charts/chart-link.tsx),
   so the page decides where it sits. Everything this draws is decided by model.ts. */
import { Fold } from '@/components/app/fold'
import type { FigureLabels } from '@/components/figure/labels'
import { publishedOf } from '@/lib/charts/shape'
import type { ChartPayload, ChartView, FixingPoint, IsoDate, StepPoint } from '@/lib/charts/types'
import { ChartTable } from './chart-table'
import { ListRateLine } from './headline'
import { KindLegend } from './legend'
import { simpleModel } from './model'
import { PriceLine } from './price-line'
import { RangeLinks } from './range-links'
import { ScrubHeadline, ScrubLayer, ScrubProvider } from './scrub'
import type { SimpleWords } from './words'

export type SimpleChartProps = {
  payload: ChartPayload<FixingPoint>
  view: ChartView
  /** clock().today() on the server. */
  today: IsoDate
  /** routes.series(code) or routes.index.series(id), locale-less. */
  hrefBase: string
  /** `/${locale}${routes.method}` */
  methodHref: string
  words: SimpleWords
  /** The figure family's words; defaults to `words.figure`. */
  labels?: FigureLabels
  /** The p10–p90 envelope per published day — the Index page only (capabilities.band). */
  band?: readonly { t: IsoDate; lo: string; hi: string }[]
  /** The list rate — licensee tenants only; drawn as line 4 when §3.2.5 holds. */
  listRate?: ChartPayload<StepPoint> | null
}

export function SimpleChart({ payload, view, today, hrefBase, methodHref, words, labels, band, listRate }: SimpleChartProps) {
  const m = simpleModel({ payload, view, today, words, band, listRate })
  const figure = labels ?? words.figure
  const latest = publishedOf(payload.points).at(-1)
  return (
    <ScrubProvider points={m.points} resting={m.resting}>
      <div data-chart-simple data-range={m.range} data-sampled={m.sampled ? '' : undefined} className="flex min-w-0 flex-col gap-4">
        <ScrubHeadline
          since={m.base}
          words={{ since: words.since, kindIndex: words.kindIndex, kindAssessment: words.kindAssessment, basedOn: words.basedOn, revised: words.revised, figure }}
          methodHref={methodHref}
          twoKinds={m.kinds.assessment}
          listRate={m.listRate ? <ListRateLine c={m.listRate} words={words} labels={figure} methodHref={methodHref} /> : undefined}
        />
        <PriceLine
          m={m}
          words={words}
          overlay={<ScrubLayer words={{ sliderLabel: words.sliderLabel, valueText: words.valueText, scrubHint: words.scrubHint, kindIndex: words.kindIndex, kindAssessment: words.kindAssessment }} />}
        />
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <RangeLinks chips={m.chips} hrefBase={hrefBase} view={view} label={words.range.label} />
          <KindLegend kinds={m.kinds} words={words} />
        </div>
        <Fold name="chart-table" summary={m.sampled ? words.weekly : words.tableSummary}>
          <ChartTable
            unit={payload.unit}
            decimals={payload.decimals}
            words={{ colDate: words.colDate, colValue: words.colValue, colKind: words.colKind, kindIndex: words.kindIndex, kindAssessment: words.kindAssessment, table: words.table, region: m.sampled ? words.weekly : words.tableSummary }}
            figureLabels={figure}
            methodHref={methodHref}
          />
          {m.truncated ? <p className="mt-2 mb-0 text-caption text-muted-foreground">{words.historyLicensed}</p> : null}
        </Fold>
        {latest?.flagged ? (
          /* A legal claim about the latest number, not a caption: a tinted box, never a rail
             (founder, 24 Sep 2026), exactly as the page drew it before the chart. */
          <p data-assessment-note className="m-0 max-w-[72ch] rounded-md bg-muted px-3 py-2 text-footnote">
            {words.assessmentNote}
          </p>
        ) : null}
      </div>
    </ScrubProvider>
  )
}
