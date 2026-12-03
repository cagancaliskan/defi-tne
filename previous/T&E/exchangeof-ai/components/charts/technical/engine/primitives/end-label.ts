/* A direct end label ("MA 20") beside a price-pane indicator's last visible value (spec §3.3.6,
   C13): text in the series' own ink, no box, no tag on the price scale. The legend names the
   line in words; the end label names it where the eye already is, so colour is never the only
   way to tell two grey lines apart.

   Two lines often end at nearly the same level (a moving average inside its Bollinger middle),
   and two labels drawn on each other name neither. The labels of one pane therefore share a
   LabelStack, which keeps them GAP px apart in their natural top-to-bottom order and inside the
   pane; each label still starts from its own line's last visible value. */
import { MismatchDirection, type IChartApi, type ISeriesApi, type ISeriesPrimitive, type IPrimitivePaneRenderer, type IPrimitivePaneView, type SeriesAttachedParameter, type SeriesType, type Time } from 'lightweight-charts'

type Target = Parameters<IPrimitivePaneRenderer['draw']>[0]

/** The vertical room one label needs (12 px text and a little air). */
export const GAP = 14
const EDGE = 8

/** Where a label wants to sit: its pane and the y of its line's last visible value. */
export type Placed = { pane: number; y: number }

/** Keeps the end labels of each pane apart. Every label's wanted position is fixed by the
 *  engine's view update before any label is drawn, so each label can resolve the whole pane's
 *  layout on its own and every label gets the same answer. */
export class LabelStack {
  private readonly labels = new Set<{ placed(): Placed | null }>()

  add(label: { placed(): Placed | null }): void {
    this.labels.add(label)
  }

  delete(label: { placed(): Placed | null }): void {
    this.labels.delete(label)
  }

  /** The y to draw `label` at, in a pane `height` px tall; null when it has nothing to label. */
  yOf(label: { placed(): Placed | null }, height: number): number | null {
    const mine = label.placed()
    if (!mine) return null
    return stackYs([...this.labels].map((l) => ({ l, p: l.placed() })).filter((x): x is { l: typeof label; p: Placed } => x.p !== null && x.p.pane === mine.pane), height).get(label) ?? null
  }
}

/** Spread wanted positions GAP px apart, keeping their order (ties keep insertion order), and
 *  keep them inside [EDGE, height − EDGE] when there is room. Pure, for the unit test. */
export function stackYs<K>(items: readonly { l: K; p: Placed }[], height: number): Map<K, number> {
  const sorted = [...items].sort((a, b) => a.p.y - b.p.y)
  const ys = sorted.map((x) => x.p.y)
  for (let i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i]!, i > 0 ? ys[i - 1]! + GAP : EDGE)
  for (let i = ys.length - 1; i >= 0; i--) ys[i] = Math.max(EDGE, Math.min(ys[i]!, i < ys.length - 1 ? ys[i + 1]! - GAP : height - EDGE))
  return new Map(sorted.map((x, i) => [x.l, ys[i]!]))
}

export class EndLabel implements ISeriesPrimitive<Time> {
  private chart: IChartApi | null = null
  private series: ISeriesApi<SeriesType> | null = null
  private at: { x: number; y: number; pane: number } | null = null
  private readonly view: IPrimitivePaneView

  constructor(
    private text: string,
    private color: string,
    private font: string,
    private readonly stack: LabelStack | null = null,
  ) {
    const renderer: IPrimitivePaneRenderer = {
      draw: (target: Target) => {
        const at = this.at
        if (!at) return
        target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
          ctx.font = `12px ${this.font}`
          const w = ctx.measureText(this.text).width
          const x = Math.min(at.x + 6, mediaSize.width - w - 4)
          const y = this.stack?.yOf(this, mediaSize.height) ?? Math.min(Math.max(at.y, EDGE), mediaSize.height - EDGE)
          ctx.fillStyle = this.color
          ctx.textBaseline = 'middle'
          ctx.fillText(this.text, x, y)
        })
      },
    }
    this.view = { renderer: () => renderer, zOrder: () => 'top' }
  }

  update(text: string, color: string, font: string): void {
    this.text = text
    this.color = color
    this.font = font
  }

  /** Where this label wants to sit, or null when its line has no value on screen. */
  placed(): Placed | null {
    return this.at ? { pane: this.at.pane, y: this.at.y } : null
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.chart = param.chart as IChartApi
    this.series = param.series
    this.stack?.add(this)
  }

  detached(): void {
    this.stack?.delete(this)
    this.chart = null
    this.series = null
    this.at = null
  }

  updateAllViews(): void {
    this.at = null
    const chart = this.chart
    const series = this.series
    if (!chart || !series) return
    const range = chart.timeScale().getVisibleLogicalRange()
    if (!range) return
    const item = series.dataByIndex(Math.floor(range.to), MismatchDirection.NearestLeft) as { time: Time; value?: number } | null
    if (!item || item.value === undefined) return
    const x = chart.timeScale().timeToCoordinate(item.time)
    const y = series.priceToCoordinate(item.value)
    if (x === null || y === null) return
    this.at = { x, y, pane: series.getPane().paneIndex() }
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return [this.view]
  }
}
