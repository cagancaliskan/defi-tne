/* <Timeline> — a date axis with 30/60/90/180/365-day bands from `today` and marker lines
   (a cliff, a lock date, T−n), plus row spans (commitments, engagements). Server component,
   no animation. Dates are YYYY-MM-DD strings; geometry from components/charts/paths.ts.
   Sourced from 21st.dev: preetsuthar17/timeline (id 5157) inspected and rejected — a
   vertical event list that formats with new Date()/toLocaleDateString; wrong shape and
   banned calls. Hand-written.

   Props
     start, end   axis range (YYYY-MM-DD)
     today        the clock's date (from clock().today(), passed in — never read here)
     rows         { label, from, to, tone? }[]
     markers      { date, label, tone? }[]
     labels       { today, band: '{days}-day band' } — strings with placeholders
     dateLabel    (isoDate) => string — the caller passes fmt-v0 dateOnly

   DRAWN IN REAL PIXELS (Wave 1 quiet pass, 24 Sep 2026; AM-W1-2). Row names are HTML in their
   own column and WRAP instead of being cut to a character budget; each row's span is a 5 px
   block in real pixels on its own row; the bands, today's rule and the markers are the one SVG
   behind every row (non-scaling strokes); every caption is HTML at 12 px sans. Captions that would collide are
   dropped, not overlapped: they are placed left to right at a nominal plot width, and below a
   32rem container only today's caption and the axis ends are drawn. The data is a visually
   hidden table as well. A marker is a reference, so it is a dashed neutral rule by default
   (X4: red never marks a reference); a caller may still pass a tone.

   Fewer than six spans, or spans that are all the same, and it draws nothing
   (lib/ui/observations.ts); the caller drops the titled region.

   <StateRail> — the horizontal lifecycle variant: the states in order, the current one
   marked, the legal exits from the current state rendered as a legend, in plain ink.

   GLOSS ONLY, CODE IN THE ATTRIBUTES (Wave 0, T5 — 24 Sep 2026). Every step printed
   `<code>{s}</code>` and then its gloss, and the English gloss of most slice states IS the
   code, so the provider's rail read "matched matched · consented consented". CLAUDE.md rule 10
   has led with the gloss since 19 Sep: the visible text is the translated gloss, the code
   travels in `title` and `data-code` (what a test, an export or a curious reader reads), the
   same contract as <StateChip>. The exits legend follows the same rule. One change fixes the
   provider consent and execution rails, the desk consent rail and the carve-out rail. */
import { Card } from '@/components/ui/card'
import { count } from '@/lib/fmt/fmt-v0'
import { enoughObservations, varies } from '@/lib/ui/observations'
import { fill } from '@/components/figure/labels'
import { ChartRoot, ChartTable, PLOT_W } from '@/components/charts/axis'
import { bandEdges, dayIndex, scaleLinear } from '@/components/charts/paths'

type Tone = 'accent' | 'signal' | 'mut' | 'ok' | 'critical'
const TONE: Record<Tone, string> = {
  accent: 'var(--primary)',
  signal: 'var(--signal)',
  mut: 'var(--muted-foreground)',
  ok: 'var(--foreground)',
  critical: 'var(--destructive)',
}

/* Caption collision is decided at a nominal plot width — about what the plot column is at 1440
   — with the advance of a 12 px Geist Sans character. Wider screens have more room than this
   assumes, and narrow ones lose every caption but today's (container query, below). */
const NOMINAL_PX = 720
const CH_PX = 6.6
const CAPTION = 'absolute top-0 whitespace-nowrap text-caption'

export function Timeline({
  start,
  end,
  today,
  rows,
  markers,
  labels,
  dateLabel,
}: {
  start: string
  end: string
  today: string
  rows: { label: string; from: string; to: string; tone?: Tone }[]
  markers: { date: string; label: string; tone?: Tone }[]
  labels: { today: string; band: string }
  dateLabel: (isoDate: string) => string
  /** Unused since the marks moved to a fixed geometry space; kept so no caller changes. */
  width?: number
}) {
  if (!enoughObservations(rows.length) || !varies(rows.map((r) => `${r.from}/${r.to}`))) return null

  const x = scaleLinear([dayIndex(start), dayIndex(end)], [0, PLOT_W])
  const pct = (v: number) => (Math.min(PLOT_W, Math.max(0, v)) / PLOT_W) * 100
  const px = (v: number) => (v / PLOT_W) * NOMINAL_PX
  const t = dayIndex(today)
  const bands = bandEdges(today).filter((b) => b.day <= dayIndex(end))

  /* Captions above the plot: today's first, then each band's, right-aligned to its rule and
     dropped when it would run into what is already there. */
  const todayText = `${labels.today} · ${dateLabel(today)}`
  const bandCaptions = bands.reduce<{ taken: number; out: { text: string; show: boolean }[] }>(
    (acc, b) => {
      const text = fill(labels.band, { days: count(b.days) })
      const show = px(x(b.day)) - text.length * CH_PX > acc.taken + 8
      return { taken: show ? px(x(b.day)) : acc.taken, out: [...acc.out, { text, show }] }
    },
    { taken: px(x(t)) + 4 + todayText.length * CH_PX, out: [] },
  ).out

  /* Marker captions under the plot, centred on their rule, dropped on collision. */
  const markerCaptions = markers.reduce<{ taken: number; out: { m: (typeof markers)[number]; text: string; at: number; show: boolean }[] }>(
    (acc, m) => {
      const text = `${m.label} · ${dateLabel(m.date)}`
      const at = x(dayIndex(m.date))
      const w = text.length * CH_PX
      const show = px(at) - w / 2 > acc.taken + 8
      return { taken: show ? px(at) + w / 2 : acc.taken, out: [...acc.out, { m, text, at, show }] }
    },
    { taken: Number.NEGATIVE_INFINITY, out: [] },
  ).out

  const n = rows.length
  return (
    <ChartRoot kind="timeline">
      <div className="grid grid-cols-[fit-content(min(10rem,40%))_minmax(0,1fr)] gap-x-3" role="img" aria-label={`${dateLabel(start)} – ${dateLabel(end)}`}>
        {/* Captions above the plot. */}
        <div aria-hidden className="relative h-5 text-muted-foreground" style={{ gridColumn: 2, gridRow: 1 }}>
          <span className={`${CAPTION} text-foreground`} style={{ left: `${pct(x(t))}%`, transform: `translateX(-${pct(x(t))}%)` }}>
            {todayText}
          </span>
          {bands.map((b, i) =>
            bandCaptions[i]!.show ? (
              <span key={b.days} className={`${CAPTION} hidden @lg:block`} style={{ right: `${100 - pct(x(b.day))}%` }}>
                {bandCaptions[i]!.text}
              </span>
            ) : null,
          )}
        </div>

        {/* The bands, today's rule and the markers: one picture behind every row. */}
        <div aria-hidden className="relative" style={{ gridColumn: 2, gridRow: `2 / span ${n}` }}>
          <svg viewBox={`0 0 ${PLOT_W} 100`} preserveAspectRatio="none" className="absolute inset-0 block size-full overflow-visible">
            {bands.map((b, i) => {
              const from = i === 0 ? t : bands[i - 1]!.day
              return (
                <g key={b.days}>
                  <rect x={x(from)} y={0} width={Math.max(0, x(b.day) - x(from))} height={100} fill="var(--foreground)" fillOpacity={0.03 + i * 0.015} />
                  <line x1={x(b.day)} x2={x(b.day)} y1={0} y2={100} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
                </g>
              )
            })}
            <line x1={x(t)} x2={x(t)} y1={0} y2={100} stroke="var(--foreground)" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
            {markerCaptions.map(({ m, at }, i) => (
              <line key={`m${i}`} x1={at} x2={at} y1={0} y2={100} stroke={TONE[m.tone ?? 'mut']} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
            ))}
            <line x1={0} x2={PLOT_W} y1={100} y2={100} stroke="var(--border)" vectorEffect="non-scaling-stroke" />
          </svg>
        </div>

        {rows.map((r, i) => {
          const from = x(dayIndex(r.from))
          const to = x(dayIndex(r.to))
          return [
            <div key={`n${i}`} aria-hidden title={r.label} className="py-1 text-caption text-foreground [overflow-wrap:anywhere]" style={{ gridColumn: 1, gridRow: i + 2, minHeight: 22 }}>
              {r.label}
            </div>,
            <div key={`s${i}`} aria-hidden className="relative" style={{ gridColumn: 2, gridRow: i + 2, minHeight: 22 }}>
              {/* The span is a 5px block in real pixels — HTML, so the timeline stays ONE picture
                  (e2e/journeys/register.spec.ts reads the single <svg> behind the rows). */}
              <span
                data-span
                className="absolute top-1/2 block h-[5px] -translate-y-1/2"
                style={{ left: `${pct(Math.min(from, to))}%`, width: `max(2px, ${pct(Math.abs(to - from))}%)`, backgroundColor: TONE[r.tone ?? 'accent'] }}
              />
            </div>,
          ]
        })}

        {/* Marker captions, then the axis ends. */}
        <div aria-hidden className="relative mt-1 h-4" style={{ gridColumn: 2, gridRow: n + 2 }}>
          {markerCaptions.map(({ m, text, at, show }, i) =>
            show ? (
              <span key={`c${i}`} title={text} className={`${CAPTION} ${i === 0 ? '' : 'hidden @lg:block'}`} style={{ left: `${pct(at)}%`, transform: `translateX(-${pct(at)}%)`, color: TONE[m.tone ?? 'mut'] }}>
                {text}
              </span>
            ) : null,
          )}
        </div>
        <div aria-hidden className="mt-1 flex h-4 justify-between text-caption text-muted-foreground tabular-nums" style={{ gridColumn: 2, gridRow: n + 3 }}>
          <span>{dateLabel(start)}</span>
          <span>{dateLabel(end)}</span>
        </div>
      </div>
      <ChartTable
        caption={`${dateLabel(start)} – ${dateLabel(end)}`}
        columns={[dateLabel(start), dateLabel(end)]}
        rows={[
          ...rows.map((r) => ({ head: r.label, cells: [dateLabel(r.from), dateLabel(r.to)] })),
          ...markers.map((m) => ({ head: m.label, cells: [dateLabel(m.date), null] })),
        ]}
      />
    </ChartRoot>
  )
}

export function StateRail({
  states,
  current,
  exits,
  gloss,
  labels,
}: {
  /** The happy path in order (enum codes). */
  states: readonly string[]
  current: string
  /** Legal exits from the current state (enum codes). */
  exits: readonly string[]
  /** code → translated gloss */
  gloss: (code: string) => string
  labels: { legend: string }
}) {
  const idx = states.indexOf(current)
  return (
    <Card className="gap-0 py-0">
      <ol className="m-0 flex list-none flex-wrap items-center gap-0 p-3">
        {states.map((s, i) => {
          const state = i < idx ? 'done' : i === idx ? 'current' : 'next'
          return (
            <li key={s} className="flex items-center">
              <span
                data-state={state}
                data-code={s}
                title={s}
                aria-current={state === 'current' ? 'step' : undefined}
                className={`r inline-flex items-baseline border px-2 py-1 text-caption ${
                  state === 'current'
                    ? 'border-primary bg-primary text-background'
                    : state === 'done'
                      ? 'border-border text-foreground'
                      : 'border-border text-muted-foreground'
                }`}
              >
                {gloss(s)}
              </span>
              {i < states.length - 1 && <span aria-hidden className="mx-1 h-px w-4 bg-border" />}
            </li>
          )
        })}
      </ol>
      {exits.length > 0 && (
        <div className="border-t border-border px-3 py-2 text-caption text-muted-foreground">
          <span>{labels.legend}</span>
          {/* Plain ink, every exit. They used to be red, all of them — `withdrawn` and `expired`
              too, whose group is neutral — so the rail claimed "refused" for states that are
              not. A state's group is painted by <StateChip> alone (ADR-0010 §7); here the gloss
              is foreground and the legend's label its muted ink. */}
          {exits.map((e) => (
            <span key={e} className="ml-3 text-foreground" data-code={e} title={e}>
              {gloss(e)}
            </span>
          ))}
        </div>
      )}
    </Card>
  )
}
