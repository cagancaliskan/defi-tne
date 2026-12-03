/* The landing's "Published today" band (Round 3 · Stage 10, lane A; landing plan §3 row 2, §4 "Band").

   ITS ONE JOB is to prove the page is live: today's real values, read by the page through
   `publishedSeries()` — the same view, role and values as Prices (`/series`) and every
   `/series/[id]`. No count, no claim, no invented number (CLAUDE.md rules 1–2).

     · THE HEADING names the day: "Published {date}", the date from `latestAsOf(series)` through the
       house date formatter (<Stamp mode="dateOnly">), never a digit in a message.
     · THE STRIP is the catalog marquee (<BandMarquee>, kevingirelli/marquee #35200). Each item is ONE
       link to its series holding one `[data-landing-data]` span: the identity dot (<IdentityMark>,
       ADR-0010 — the only hue besides the amber), the series name, and a quiet <FigureCell> whose
       sample and method ride in its `title` (rule 1). No button inside a link. An item is one line,
       44 px tall, inside the plan's 56 px.
     · THE DOORS are two <InlineLink>s: See all prices (`routes.prices`) and How prices are built
       (`routes.method`), each a 44 px target (plan §4, phone first).
     · THE GROUND is full bleed `--surface-band` with its top edge cut at about two degrees by
       `clip-path` on a background layer of its own — geometry, not a border or a line (§4). Neutral
       in both themes.

   Server component: every cell is built here; the client wrapper only moves them. */
import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { IdentityMark, isInstrumentKind } from '@/components/app/identity'
import { InlineLink } from '@/components/app/inline-link'
import { FigureCell } from '@/components/figure/figure-cell'
import { Stamp } from '@/components/figure/stamp'
import type { PublishedTableLabels } from '@/components/index/published-table'
import { Link } from '@/i18n/navigation'
import { pointObservation } from '@/lib/index/observations'
import type { PublicPoint } from '@/lib/queries/index/public'
import { routes } from '@/lib/routes'

import { BandMarquee } from './band-marquee'

export async function PublishedBand({
  series,
  latest,
  labels,
}: {
  series: readonly PublicPoint[]
  /** The newest publication day among the rows (`latestAsOf`), or null for none. */
  latest: string | null
  /** The figure words, from `publishedTableLabels` — the same the Prices table prints. */
  labels: Pick<PublishedTableLabels, 'figure' | 'nTransactions'>
}) {
  const l = await getTranslations('landing')

  const items: ReactNode[] = series.map((p) => {
    const o = pointObservation(p, p.unit, labels.nTransactions, p.publishedAt)
    return (
      <Link
        key={p.id}
        href={routes.series(p.code)}
        data-landing-series={p.code}
        className="inline-flex h-11 shrink-0 items-center rounded-md px-2 text-body whitespace-nowrap text-foreground transition-colors hover:bg-muted"
      >
        <span data-landing-data="" className="inline-flex items-center gap-2">
          {isInstrumentKind(p.instrument) ? <IdentityMark instrument={p.instrument} /> : null}
          <span className="font-medium">{p.displayName}</span>
          <FigureCell o={o} column={{ unit: o.unit, decimals: o.decimals }} where={`landing:band:${p.code}`} labels={labels.figure} />
        </span>
      </Link>
    )
  })

  return (
    <section data-landing-section="published" aria-labelledby="landing-published" className="relative isolate w-full pt-14 pb-8 md:pt-16">
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-surface-band [clip-path:polygon(0_3.5vw,100%_0,100%_100%,0_100%)]" />
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-baseline justify-between gap-x-6 gap-y-2 px-6">
        <h2 id="landing-published" className="m-0 text-callout font-medium">
          {latest ? l.rich('published', { date: () => <Stamp iso={latest} mode="dateOnly" /> }) : l('bandLabel')}
        </h2>
        <p className="m-0 flex flex-wrap gap-x-5 gap-y-1 text-footnote">
          <InlineLink href={routes.prices} data-landing-link="prices" className="inline-flex min-h-11 items-center">
            {l('seeAllPrices')}
          </InlineLink>
          <InlineLink href={routes.method} data-landing-link="method" className="inline-flex min-h-11 items-center">
            {l('howBuilt')}
          </InlineLink>
        </p>
      </div>
      <div className="mt-3">
        {items.length === 0 ? (
          <div className="mx-auto w-full max-w-7xl px-6">
            <EmptyState sentence={l('publishedEmpty')} />
          </div>
        ) : (
          <BandMarquee label={l('bandLabel')}>{items}</BandMarquee>
        )}
      </div>
    </section>
  )
}
