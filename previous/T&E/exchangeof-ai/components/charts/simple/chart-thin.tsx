/* <ChartThin> — fewer than six published days: no chart (charts spec C11, §6; plan rule 8).

   Five points are a picture of five numbers, so the days are a short list — date · value · kind,
   newest first — and one sentence says when a chart starts: "A chart starts at 6 published days.
   This series has 3 so far." No ranges and no mode link: there is nothing to range over and
   Technical is not offered. Every value is a quiet <Figure> of the day's observation (its
   provenance one Tab away), amber exactly when the day is an index day. */
import { Figure } from '@/components/figure/figure'
import type { FigureLabels } from '@/components/figure/labels'
import { Stamp } from '@/components/figure/stamp'
import { count } from '@/lib/fmt/fmt-v0'
import { kindOf, MIN_OBSERVATIONS, publishedOf } from '@/lib/charts/shape'
import type { ChartPayload, FixingPoint } from '@/lib/charts/types'
import { dayObservation } from '../technical/observation'
import { Phrase } from './phrase'
import { kindWord, type SimpleWords } from './words'

export function ChartThin({ payload, words, labels, methodHref }: { payload: ChartPayload<FixingPoint>; words: SimpleWords; labels?: FigureLabels; methodHref: string }) {
  const days = publishedOf(payload.points).reverse()
  return (
    <div data-chart-thin className="flex flex-col gap-3">
      {days.length ? (
        <ul className="m-0 flex flex-col gap-1.5 p-0 text-footnote">
          {days.map((d) => (
            <li key={d.t} data-chart-day className="flex list-none flex-wrap items-baseline gap-x-2">
              <Stamp iso={d.t} mode="dateOnly" />
              <span aria-hidden className="text-muted-foreground">
                ·
              </span>
              <Figure o={dayObservation(d, payload.unit, payload.decimals, words.nTransactions)} where={`series:chart:thin:${d.t}`} labels={labels ?? words.figure} methodHref={methodHref} />
              <span aria-hidden className="text-muted-foreground">
                ·
              </span>
              <span className="text-muted-foreground">{kindWord(words, kindOf(d))}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="m-0 text-footnote text-muted-foreground">
        <Phrase template={words.thin} values={{ n: count(MIN_OBSERVATIONS), m: count(days.length) }} />
      </p>
    </div>
  )
}
