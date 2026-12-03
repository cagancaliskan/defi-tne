/* <ActivityChart> — the house wrapper around 21st.dev #29474 "Stacked Activity Bars"
   (components/ui/stacked-activity.tsx, eugeneshilow / vizcn) for the weekly activity sheet
   (plan v4.2 §9.3; 23 Sep 2026). The founder: "worth doing — use more colour theory and
   21st.dev assets".

   WHAT THIS FILE DOES, AND ALL IT DOES (rule 16 — the component is installed unmodified but
   for its recorded edits, docs/ui-rules.md §5):
     · THEME. The component draws its structure in `var(--vz-*)` with LIGHT hex fallbacks, so
       left alone it is a light chart in a dark product. The seven properties are set here, on
       this wrapper's own element, to the stock theme tokens — so dark mode follows the theme
       and nothing in components/ui/** is touched. Every one of them is neutral (ADR-0010).
     · `.catalog` (ADR-0007): the page's `@layer base` rules (bare `p`, headings, the numeric
       variant) stop at this wrapper, so the component keeps the typography it was written with.
     · the y-axis tick label: fmt-v0 `count()`, the one formatter for a count. A tick between
       two integers (a range whose busiest week is one transfer steps by a quarter) is left
       unlabelled rather than printed as a fraction of a transfer. It is defined HERE because
       a function cannot cross from the server sheet into this client component.
     · ONE SIDEWAYS SCROLLER. The plot has a 380px floor beside a 220px legend; at 390 the
       sheet body is ~342px, so the chart pans inside a focusable, named region instead of
       making the document scroll sideways (ui-rules §2).

   COLOUR FOLLOWS THE ENTITY. The one segment's colour is the provider's identity hue
   (`identityVar`), and it reaches only the data marks: the bars and the legend's dot. Text
   stays in text ink; there is no coloured edge anywhere (founder, 23 Sep 2026).

   Numbers: the legend's per-week value arrives pre-formatted (`display`, <Rate>/<Money>
   nodes rendered on the server); the dates arrive as fmt-v0 strings, identical in EN and TR.

   A WITHHELD WEEK IS A GAP (SECURITY-R1 SEC-021, 25 Sep 2026). A week whose count the view
   withholds arrives as `null`. The component takes numbers only, so it is handed a zero-height
   bar — nothing is drawn, the week keeps its place on the axis — and the week's `display`
   says "withheld" in words. The zero never reaches a label: the y ticks come from the shown
   weeks' heights and the legend reads `display`, never the value. */
'use client'

import type { CSSProperties, ReactNode } from 'react'

import { StackedActivityBars } from '@/components/ui/stacked-activity'
import { count } from '@/lib/fmt/fmt-v0'

/** The component's structural tones, pointed at the stock theme (light and dark). */
const VZ = {
  '--vz-ink': 'var(--foreground)',
  '--vz-text2': 'var(--foreground)',
  '--vz-text3': 'var(--muted-foreground)',
  '--vz-muted': 'var(--muted-foreground)',
  '--vz-grid': 'var(--border)',
  '--vz-axis': 'var(--input)',
  '--vz-track': 'var(--muted)',
} as CSSProperties

/** A tick is a count of transfers: an integer through fmt-v0, or no label at all. */
function yTick(t: number): string {
  return Number.isInteger(t) ? count(t) : ''
}

export function ActivityChart({
  weeks,
  dayLabels,
  tickLabels,
  values,
  display,
  color,
  label,
  ariaLabel,
  regionLabel,
  note,
  partialLast,
  partialNote,
}: {
  /** Monday of each ISO week, `YYYY-MM-DD`, oldest first — gap-filled over the range. */
  weeks: string[]
  /** The legend's heading for each week ("Week of 14 Sep 2026"), from messages + fmt-v0. */
  dayLabels: string[]
  /** The x-axis label for each week ("14 Sep"), fmt-v0. */
  tickLabels: string[]
  /** Executed transfers per week (a count; the bars' heights); null for a withheld week,
   *  drawn as a gap. */
  values: (number | null)[]
  /** The legend's value for each week: the count and, per currency, the value or the
   *  withheld word — server-rendered figure nodes. */
  display: ReactNode[]
  /** `identityVar(instrument)` — the provider's identity hue. */
  color: string
  /** The series name (market-common.chart.series). */
  label: string
  /** The chart's accessible name (market-common.chart.svgTitle). */
  ariaLabel: string
  /** The sideways scroller's accessible name. */
  regionLabel: string
  /** The line under the legend: the k-rule, or the all-withheld sentence. */
  note: string
  /** The last week has not ended at the business clock. */
  partialLast: boolean
  /** Beside the open week's date (market-common.chart.partialWeek). */
  partialNote: string
}) {
  return (
    <div data-activity-chart="" className="catalog min-w-0" style={VZ}>
      <div role="region" tabIndex={0} aria-label={regionLabel} className="overflow-x-auto">
        <StackedActivityBars
          days={weeks}
          segments={[{ key: 'executed', label, color, values: values.map((v) => v ?? 0), display }]}
          note={note}
          partialLast={partialLast}
          partialNote={partialNote}
          dayLabels={dayLabels}
          tickLabels={tickLabels}
          yTick={yTick}
          ariaLabel={ariaLabel}
        />
      </div>
    </div>
  )
}
