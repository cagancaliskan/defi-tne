/* The Simple chart's headline block (charts spec §3.2.1): four fixed lines, so nothing moves under
   the reader's pointer or finger when the slider swaps the day.

     line 1   the shown day's value, a DISPLAY <Figure> — amber on an index day, plain on an
              assessment day (the observation decides, rule 7) — then the change since the range's
              first published day as a solid <BadgeDelta> (never `solidOutline`, which paints a
              ring) and "since {date}". On the first day itself there is no change: the badge's
              slot stays, empty, at its height.
     line 2   the day and its kind — at rest the latest day, so a stale price never reads as today's
              — and "revised" when the day was restated (its latest value is the one shown)
     line 3   the sample line, `index.shared.basedOn`, muted
     line 4   the list-rate sentence (§3.2.5), reserved only when the resting day has one, and
              `visibility: hidden` (never `display: none`) while another day is shown

   On a phone the badge takes its own row at rest as well as while scrubbing. The block never
   repeats the series' name or code: the page header carries both.

   `HeadlineBlock` is pure and has no hooks: the client scrub island renders it with the day it is
   showing, and the server renders the same markup for the resting day (it works with JavaScript
   off). `ListRateLine` is built on the server and handed in as a node. */
import type { ReactNode } from 'react'
import { Figure } from '@/components/figure/figure'
import type { FigureLabels } from '@/components/figure/labels'
import { Stamp } from '@/components/figure/stamp'
import { BadgeDelta } from '@/components/ui/badge-delta'
import { count } from '@/lib/fmt/fmt-v0'
import type { IsoDate } from '@/lib/charts/types'
import type { ListRateCompare, ScrubPoint } from './model'
import { Phrase } from './phrase'
import { kindWord, type SimpleWords } from './words'

/** Direction → BadgeDelta's own vocabulary. */
export const DELTA_TYPE = { up: 'increase', down: 'decrease', flat: 'neutral' } as const

export type HeadlineWords = Pick<SimpleWords, 'since' | 'kindIndex' | 'kindAssessment' | 'basedOn' | 'revised'> & { figure: FigureLabels }

export function HeadlineBlock({
  p,
  since,
  words,
  methodHref,
  listRate,
  listRateHidden = false,
  twoKinds = false,
}: {
  p: ScrubPoint
  /** The range's first published day. */
  since: IsoDate
  words: HeadlineWords
  methodHref: string
  /** Line 4, when the resting day has one; `undefined` reserves no row. */
  listRate?: ReactNode
  /** True while the slider shows a day other than the resting one. */
  listRateHidden?: boolean
  /** The range holds assessment days: reserve the longer kind word's line on a phone. */
  twoKinds?: boolean
}) {
  const change = p.delta !== null && p.dir !== null ? { delta: p.delta, dir: p.dir } : null
  return (
    <div data-chart-headline className="grid gap-y-1">
      <div className="grid grid-cols-1 items-center gap-x-3 md:grid-cols-[auto_minmax(0,1fr)]">
        <div className="flex min-h-9 items-center">
          <Figure o={p.o} size="display" where="series:chart:headline" labels={words.figure} methodHref={methodHref} />
        </div>
        {/* The badge and "since {date}": one row from md up; on a phone two fixed rows, so the
            words never push the badge off a narrow screen and nothing moves when the slider
            reaches the range's first day, which has no change (its row stays, empty; "since"
            stays, hidden). */}
        <div data-chart-change className="flex min-w-0 flex-col items-start gap-y-0.5 md:h-9 md:flex-row md:items-center md:gap-x-2">
          <div className="flex h-7 items-center">
            {change ? <BadgeDelta variant="solid" deltaType={DELTA_TYPE[change.dir]} value={change.delta} data-direction={change.dir} className="whitespace-nowrap" /> : null}
          </div>
          <span className="flex h-5 items-center text-footnote text-muted-foreground" style={change ? undefined : { visibility: 'hidden' }}>
            <span>
              <Phrase template={words.since} nodes={{ date: <Stamp iso={since} mode="dateOnly" /> }} />
            </span>
          </span>
        </div>
      </div>
      {/* The day never breaks inside its date. When the range holds assessment days, a phone
          reserves a second line for the longer kind word, so stepping from an index day to an
          assessment day moves nothing. */}
      <p data-chart-day className={`m-0 flex flex-wrap items-baseline gap-x-1.5 text-footnote ${twoKinds ? 'min-h-10 md:min-h-5' : 'min-h-5'}`}>
        <Stamp iso={p.t} mode="dateOnly" className="whitespace-nowrap" />
        <span aria-hidden>·</span>
        <span>{kindWord(words, p.kind)}</span>
        {p.revised ? (
          <>
            <span aria-hidden>·</span>
            <span className="text-muted-foreground">{words.revised}</span>
          </>
        ) : null}
      </p>
      <p data-sample-line className="m-0 min-h-5 text-footnote text-muted-foreground">
        <Phrase template={words.basedOn} values={{ n: count(p.o.n ?? 0), m: count(p.cp) }} />
      </p>
      {listRate !== undefined ? (
        <div data-list-rate className="min-h-5 text-footnote" style={listRateHidden ? { visibility: 'hidden' } : undefined}>
          {listRate}
        </div>
      ) : null}
    </div>
  )
}

/** Line 4: "2.1% below the list rate" — the percentage a DERIVED <Figure> (no amber: a comparison
 *  is not a transaction) linked to the corridor method, or "At the list rate" when it rounds to
 *  zero at one decimal. */
export function ListRateLine({ c, words, labels, methodHref }: { c: ListRateCompare; words: Pick<SimpleWords, 'vsBelow' | 'vsAbove' | 'vsAt'>; labels: FigureLabels; methodHref: string }) {
  // No wrapper: the figure is a block-level frame (an inline-block <div>), so the sentence sits
  // directly in line 4's <div>, never inside a <span> or a <p>.
  if (c.kind === 'at' || c.o === null) return <>{words.vsAt}</>
  return <Phrase template={c.kind === 'below' ? words.vsBelow : words.vsAbove} nodes={{ pct: <Figure o={c.o} where="series:chart:vsList" labels={labels} methodHref={methodHref} className="font-medium" /> }} />
}
