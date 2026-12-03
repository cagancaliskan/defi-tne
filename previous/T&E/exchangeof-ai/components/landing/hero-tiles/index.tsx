/* Hero tile 1 · the price index, as a typographic fact (Round 4 · landing part 1c, lane L-TILES, 16 Oct 2026).

   ONE FACT: the latest value of the series the first screen draws (OpenAI GC · US-East · 6 to 12 months), with the
   series' name above it and, under it, the kind word the product prints for that day ("Index", or "Assessment (few
   trades)" — `index.public.indexGloss` / `assessmentGloss`, the words Prices uses) and the day through the house date
   formatter (<Stamp mode="dateOnly">). NO CHART: the canvas chart on the first screen is the landing's one chart
   (e2e/budgets.ts counts `[data-chart]` and any `[role=img]` wider than 120 px), so this tile draws none.

   THE VALUE is a <FigureCell> in the column's unit and precision — what /series draws for the same series
   (components/index/published-table.tsx), the value alone with its facts in `title`, and no control (the tiles sit
   under the first screen, whose control budget is the hero's). ITS PROVENANCE IS THE SAMPLE'S, NOT A PUBLICATION'S:
   lib/landing/sample.json is the seed's synthetic fixture ("estimates, never published prices"), so the observation
   is `estimate` / `estimated` / EST and never `transacted` — amber means we saw the transactions (ADR-07, rule 7), and
   a sample on the front door is not a transaction anyone saw. The tile says "Sample" at its foot.

   Every digit — the value, the day, and the digits in the series' name ("D2", "6-12") — sits inside the one
   `[data-landing-data]` block (landing-truth (b), e2e landing (c)).

   LAYOUT. `wide` (the bento's 2:1 cell): the name and the kind line at the left, the value at the right, on one
   baseline; below 32 rem of cell width it stacks as `portrait` does. `portrait` / `square`: name, value, kind line.

   TYPE (part 9, 18 Oct 2026; the founder: "the main texts and titles are fucking small but examples and logos and etc.
   are fucking big"): the landing editorial scale (app/globals.css), as the scene's own caption has it — the label and
   the kind line `landing-t-label`, the series' name `landing-t-line`, the value `landing-t-value` (32 px on a phone,
   41.6 at 1440, 45.9 at 1728). "Sample" stays at the caption role: a footnote to the figure, not a word of the page.

   CATALOG SEARCH (16 Oct 2026, `mcp__plugin_21st_21st__search`): "stat tile big number bento cell typographic",
   "large words audience list typography bento". #25311 Stats Bento (pulled): hard-coded copy and numbers, `border
   border-border` cells, uppercase tracked labels and a bar sparkline (a second chart); #18898 Feature Bento, #26904
   Bento Grid Hero, #9594, #4517, #6541, #622, #1197: whole grids with their own cells, icons and shadows, where #1849
   already owns the grid; #9658 Analytics Bento: a chart card. Nothing fits one figure in a given cell, so the tile is
   hand-written from house type roles and the figure family. */
import { getTranslations } from 'next-intl/server'

import { FigureCell } from '@/components/figure/figure-cell'
import { Stamp } from '@/components/figure/stamp'
import type { AppObservation } from '@/lib/fmt/figure'
import { seriesUnit } from '@/lib/index/observations'
import { cn } from '@/lib/utils'

import { HERO_SERIES_CODE, sampleSeries } from './sample-data'
import { SampleLabel, TILE_ROOT, type TileProps } from './sample-label'

export async function IndexTile({ locale, layout }: TileProps) {
  const [l, ix] = await Promise.all([getTranslations({ locale, namespace: 'landing' }), getTranslations({ locale, namespace: 'index' })])
  const s = sampleSeries(HERO_SERIES_CODE)
  const unit = seriesUnit(s.unit)
  const o: AppObservation = {
    value: s.latest.value,
    unit,
    decimals: s.decimals,
    observedAt: s.latest.publishedAt,
    quality: 'estimated',
    sourceKind: 'estimate',
    provenanceTag: 'EST',
    methodologyVersion: s.methodologyVersion,
    method: '#ref-v0',
  }
  const kind = s.latest.kind === 'assessment' ? ix('public.assessmentGloss') : ix('public.indexGloss')
  const wide = layout === 'wide'

  return (
    <div data-landing-tile="index" data-layout={layout} className={TILE_ROOT}>
      <p className="m-0 landing-t-label text-muted-foreground">{l('tiles.index.title')}</p>
      <div className="mt-auto flex flex-col gap-4 pt-6">
        <div
          data-landing-data=""
          className={cn('grid gap-2', wide && '@lg:grid-cols-[minmax(0,1fr)_auto] @lg:items-end @lg:gap-x-8')}
        >
          <span className={cn('min-w-0 landing-t-line font-medium', wide && '@lg:col-start-1 @lg:row-start-1')}>{s.displayName}</span>
          <span className={cn('landing-t-value font-medium', wide && '@lg:col-start-2 @lg:row-span-2 @lg:row-start-1 @lg:self-end @lg:text-right')}>
            <FigureCell o={o} column={{ unit: o.unit, decimals: o.decimals }} where="landing:tile:index" />
          </span>
          <span className={cn('landing-t-label text-muted-foreground', wide && '@lg:col-start-1 @lg:row-start-2')}>
            {kind}
            {' · '}
            <Stamp iso={s.latest.day} mode="dateOnly" />
          </span>
        </div>
        <SampleLabel label={l('tiles.sample')} />
      </div>
    </div>
  )
}
