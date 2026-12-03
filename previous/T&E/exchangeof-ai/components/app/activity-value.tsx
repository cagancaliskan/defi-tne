/* <ActivityValue> — the ONE line under the compact weekly activity chart on /market (plan v4.2
   §9.3; 23 Sep 2026): the latest complete week's value per currency, or why it is not shown.

   The region is ~345×190 at 1440×810 and `overflow-hidden`, so this is one line that
   truncates, with the whole of it in `title`. What it says comes from `valueLine()`
   (lib/queries/market/activity-weeks.ts):

     allWithheld  every value row in the range is withheld — the short sentence, the full
                  one (market-common.activity.allWithheld) in `title`;
     week         "Latest full week · <date> · $1,234.00 · TRY withheld": one <Money> per
                  currency the week traded in, or that currency's withheld words; a week that
                  executed nothing says so in words; a week that executed but has no value row
                  prints the em dash (rule 2); a week whose COUNT is withheld and has no value
                  row prints the em dash too, with `activity.countWithheld` in `title`
                  (SECURITY-R1 SEC-021 — never a zero and never the word "null");
     none         nothing is rendered.

   NEVER A ZERO FOR A VALUE: a withheld cell carries no money, and nothing here makes one up.
   Never added across currencies. Text stays in text ink — no identity hue, no coloured edge.
   Server component. */
import { Fragment } from 'react'

import { Money } from '@/components/figure/money'
import { Stamp } from '@/components/figure/stamp'
import { dateOnly, EM_DASH, money, type Currency } from '@/lib/fmt/fmt-v0'
import type { ValueCell, ValueLine } from '@/lib/queries/market/activity-weeks'
import { cn } from '@/lib/utils'

export type ActivityValueLabels = {
  /** market-common.activity.lastWeek — "Latest full week". */
  lastWeek: string
  /** market-common.activity.withheldIn per currency — "USD withheld". */
  withheldIn: Record<Currency, string>
  /** market-common.activity.noneExecuted — the week executed no transfer. */
  noneExecuted: string
  /** market-common.activity.allWithheldShort — the visible sentence. */
  allWithheldShort: string
  /** market-common.activity.allWithheld — the full sentence, in `title`. */
  allWithheld: string
  /** market-common.activity.withheldWeek — `title` when the whole week is withheld. */
  withheldWeek: string
  /** market-common.activity.countWithheld — `title` when the week's count is withheld and it
   *  has no value cell to show instead. */
  countWithheld: string
}

/** One cell as plain text, for `title` (fmt-v0, the same strings <Money> draws). */
function cellText(c: ValueCell, labels: ActivityValueLabels): string {
  if (c.withheld) return labels.withheldIn[c.currency]
  return c.faceValue !== null ? money(c.faceValue, c.currency, 2) : EM_DASH
}

export function ActivityValue({ line, labels, className }: { line: ValueLine; labels: ActivityValueLabels; className?: string }) {
  if (line.kind === 'none') return null
  const base = cn('m-0 min-w-0 truncate text-caption', className)

  if (line.kind === 'allWithheld') {
    return (
      <p data-activity-value="allWithheld" title={labels.allWithheld} className={cn(base, 'text-muted-foreground')}>
        {labels.allWithheldShort}
      </p>
    )
  }

  const cells = line.values
  const withheld = cells.length > 0 && cells.every((c) => c.withheld)
  // A withheld count with nothing else to say: the em dash, and why in `title`.
  const countWithheld = line.executed === null && cells.length === 0
  const empty = line.executed === 0 ? labels.noneExecuted : EM_DASH
  const title = withheld
    ? labels.withheldWeek
    : countWithheld
      ? labels.countWithheld
      : [labels.lastWeek, dateOnly(line.weekStart), ...(cells.length ? cells.map((c) => cellText(c, labels)) : [empty])].join(' · ')

  return (
    <p data-activity-value={withheld ? 'withheld' : countWithheld ? 'countWithheld' : 'week'} title={title} className={base}>
      <span className="text-muted-foreground">{labels.lastWeek}</span> <Stamp iso={line.weekStart} mode="dateOnly" className="text-muted-foreground" />
      {cells.length === 0 ? (
        <span className="text-muted-foreground"> · {empty}</span>
      ) : (
        cells.map((c) => (
          <Fragment key={c.currency}>
            <span className="text-muted-foreground"> · </span>
            {c.withheld ? (
              <span className="text-muted-foreground">{labels.withheldIn[c.currency]}</span>
            ) : c.faceValue !== null ? (
              <Money v={c.faceValue} currency={c.currency} decimals={2} />
            ) : (
              <span className="text-muted-foreground">{EM_DASH}</span>
            )}
          </Fragment>
        ))
      )}
    </p>
  )
}
