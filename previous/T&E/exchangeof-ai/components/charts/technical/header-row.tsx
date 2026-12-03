'use client'
/* The header row (spec §3.3.2, 48 px): the series' name, its code in muted mono, a QUIET figure of
   the latest published day (its provenance button), the change since the start of the selected
   range as a solid BadgeDelta, and — at the right, from md up — the one mode link, "Simple
   chart". Below md the link is the "‹" at the start of the top bar (§3.3.3).

   The mix, the series state, notices, key facts and `index.public.never` all live in Details:
   the header is the name and the number, and nothing else (radical simplicity). */
import { Figure } from '@/components/figure/figure'
import { InlineLink } from '@/components/app/inline-link'
import { BadgeDelta } from '@/components/ui/badge-delta'
import { seriesChartHref } from '@/lib/charts/url'
import { changeOver, inWindow, rangeWindow } from '@/lib/charts/shape'
import { withUnit } from '@/lib/fmt/fmt-v0'
import { useWorkspace } from './context'
import { viewOf } from './state'
import { Day } from './text'
import { Phrase } from './words'

export const DELTA_TYPE = { up: 'increase', down: 'decrease', flat: 'neutral' } as const

/** "+$4.80 (+4.2%)": the signed difference at the column's precision, and the percentage at 1 dp
 *  when the base is above zero. fmt-v0 only. */
export function deltaText(diff: string, pct: string | null, unit: Parameters<typeof withUnit>[1], decimals: number): string {
  return pct === null ? withUnit(diff, unit, decimals, true) : `${withUnit(diff, unit, decimals, true)} (${withUnit(pct, '%', 1, true)})`
}

export function HeaderRow() {
  const { props, state, published, obs, t } = useWorkspace()
  const p = props.primary
  const latest = published[published.length - 1]
  const first = published[0]
  const change = latest && first ? changeOver(inWindow(published, rangeWindow(state.baseRange, props.today, first.t)), p.decimals) : null
  // What survives a mode switch lives in the URL (§3.3.4): the Simple page keeps the Technical
  // view in its link back, and reads only the range itself.
  const simpleHref = seriesChartHref(props.hrefBase, { ...viewOf(state, props.view), chart: 'simple' })
  return (
    <div data-chart-header className="flex h-12 min-w-0 shrink-0 items-center gap-3 border-b px-3 max-md:h-auto max-md:min-h-12 max-md:flex-wrap max-md:gap-y-1 max-md:py-2">
      {/* Below md the name takes its own line and the figure and the change the next, so a
          narrow phone never pushes the change off the screen. */}
      <div className="flex min-w-0 items-baseline gap-2 max-md:basis-full">
        <h1 className="truncate text-callout font-medium">{p.name}</h1>
        <code className="shrink-0 font-mono text-caption text-muted-foreground max-md:hidden">{p.code}</code>
      </div>
      {latest ? <Figure o={obs(latest)} where="chart:technical:header" methodHref={props.methodHref} labels={props.labels} className="shrink-0 text-callout font-semibold" /> : null}
      {change ? (
        <span className="flex shrink-0 items-center gap-2">
          <BadgeDelta variant="solid" deltaType={DELTA_TYPE[change.direction]} value={deltaText(change.diff, change.pct, p.unit, p.decimals)} data-direction={change.direction} />
          <span className="text-caption text-muted-foreground max-lg:hidden">
            <Phrase t={t} k="legend.since" nodes={{ date: <Day t={change.first.t} /> }} />
          </span>
        </span>
      ) : null}
      <div className="ml-auto shrink-0 text-footnote max-md:hidden">
        <InlineLink href={simpleHref} data-chart-mode-link="simple">
          {t('mode.toSimple')}
        </InlineLink>
      </div>
    </div>
  )
}
