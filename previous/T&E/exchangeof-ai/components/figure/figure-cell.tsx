/* <FigureCell> — the table-cell form of the figure contract.

   Props
     o        AppObservation; `unit` and `decimals` are OVERRIDDEN by the column so precision
              is a property of the column, never the value (fmt-v0 rule 2)
     column   { unit, decimals } from the DataTable column definition
     where    "route:table:column" for the render-time throw
     labels   optional chip labels (title attribute carries the provenance chip)
     density  'quiet' (the default, every screen) | 'full' (the report, which is printed)

   Renders the value in tabular figures (Geist Sans on a screen, mono on paper — AM-W1-1),
   right-aligned by the `.num` cell class the table
   applies, with the whole chip as its `title`, and the tone as data-tone (only transacted is
   amber). The stamp lives in the table caption, once, not in every cell. Server component.

   A CELL IS ITS VALUE AND NOTHING ELSE (24 Sep 2026, ADR-0005 amendment). The quality glyph
   that sat beside every number is gone from the screen — the founder: "these gray dots …
   are looking bad and useless". It was a bare <span> that could not be focused, whose
   `aria-label` ARIA 1.2 does not allow on a span, and on the instrument cards it sat under
   the card link's stretched `::after`, so even its `title` could not be reached. The per-row
   facts still ride in `title`, byte for byte as before, and the column's in its header.

   `density="full"` draws the glyph, and only the report uses it: paper cannot be hovered, so
   the printed cell keeps the mark beside its number (tests/perimeter/inv-17-figures.test.ts
   pins that no other caller passes it). */
import { display } from '@/lib/fmt/fmt-v0'
import { assertObservation, figureTone, QUALITY_GLYPH, type AppObservation } from '@/lib/fmt/figure'
import type { Unit } from '@/lib/fmt/fmt-v0'
import { chipParts, FounderInputBadge, NotFinal } from './figure'
import { DEFAULT_FIGURE_LABELS, type FigureLabels } from './labels'

export type ColumnSpec = { unit: Unit; decimals: number }

export function FigureCell({
  o,
  column,
  where,
  labels: partial,
  density = 'quiet',
}: {
  o: AppObservation
  column: ColumnSpec
  where: string
  labels?: Partial<FigureLabels>
  /** `full` keeps the quality glyph beside the value — for the printed report only. */
  density?: 'quiet' | 'full'
}) {
  const merged: AppObservation = { ...o, unit: column.unit, decimals: column.decimals }
  assertObservation(merged, where)
  const labels = { ...DEFAULT_FIGURE_LABELS, ...partial }
  const tone = figureTone(merged)
  const title = [merged.sourceKind.toUpperCase(), ...chipParts(merged, labels), ...(merged.founderInput ? [`[${labels.founderInput}]`] : [])].join(' · ')
  return (
    /* Sans with tabular figures on a screen; mono only on paper (AM-W1-1, 24 Sep 2026). */
    <span data-tone={tone} data-figure-cell={where} className={`inline-flex items-baseline gap-2 ${density === 'full' ? 'font-mono ' : ''}tabular-nums`} title={title}>
      <span>{display(merged)}</span>
      {density === 'full' && (
        /* On paper only (24 Sep 2026): the report's web page (/r/<id>) is a screen too, and on a
           screen no dot sits beside a number; the quality stays in `title` there. */
        <span aria-label={merged.quality} className="hidden text-caption text-muted-foreground print:inline">
          {QUALITY_GLYPH[merged.quality]}
        </span>
      )}
      {/* The open-founder-input mark is VISIBLE in the cell, not only in the title: a tooltip
          is not a rendering (plan "Before P0 starts" #3). On a screen it is the words "Not
          final" (F4, 24 Sep 2026); the report keeps the bracketed badge. */}
      {merged.founderInput ? density === 'full' ? <FounderInputBadge label={labels.founderInput} /> : <NotFinal label={labels.founderInput} /> : null}
    </span>
  )
}
