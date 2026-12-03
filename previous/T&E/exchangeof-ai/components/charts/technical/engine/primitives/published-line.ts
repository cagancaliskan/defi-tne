/* The primary series in the line types: a custom series that draws the index and the
   assessment days as one line with two inks, and breaks only where a stored fact says so.

   Lightweight Charts' own line series cannot do this honestly: a whitespace point does not break
   its line (it joins the points on either side), and one series has one dash pattern. So:
     · a segment into a bar is drawn in the LATER bar's kind (shape.ts `segmentsOf`: the joining
       step takes the later point's kind): index amber, solid; assessment muted, dashed;
     · no segment is drawn into a bar that carries `brk` (a methodology change, a suspension);
     · Step line is step-after: the published value stands until the next publication, so the
       flat run carries the earlier day's kind and the riser the later day's;
     · a bar standing alone between two breaks gets a dot, so a one-day run is never invisible;
     · Line with markers puts a filled amber disc on an index day and a hollow muted ring on an
       assessment day (the hollow is the second cue beside the ink).
   Each item's `color` is its kind's ink, which is what the price-scale tag paints: amber when the
   latest published day is an index day, grey when it is an assessment (C5). */
import type { CustomData, CustomSeriesOptions, CustomSeriesPricePlotValues, CustomSeriesWhitespaceData, ICustomSeriesPaneRenderer, ICustomSeriesPaneView, PaneRendererCustomData, PriceToCoordinateConverter, Time } from 'lightweight-charts'
import { customSeriesDefaultOptions } from 'lightweight-charts'

export type PublishedItem = CustomData<Time> & { value: number; kind: 'index' | 'assessment'; brk: boolean }

export type PublishedLineOptions = CustomSeriesOptions & {
  indexColor: string
  assessmentColor: string
  /** The page ground: a hollow ring is filled with it. */
  background: string
  lineWidth: number
  step: boolean
  markers: boolean
}

type Target = Parameters<ICustomSeriesPaneRenderer['draw']>[0]

const DASH = [4, 3]

class Renderer implements ICustomSeriesPaneRenderer {
  data: PaneRendererCustomData<Time, PublishedItem> | null = null
  options: PublishedLineOptions | null = null

  draw(target: Target, priceToCoordinate: PriceToCoordinateConverter): void {
    const data = this.data
    const opts = this.options
    if (!data || !opts || !data.visibleRange || data.bars.length === 0) return
    const bars = data.bars
    const from = Math.max(0, data.visibleRange.from - 1)
    const to = Math.min(bars.length, data.visibleRange.to + 1)
    target.useBitmapCoordinateSpace(({ context: ctx, horizontalPixelRatio: hr, verticalPixelRatio: vr }) => {
      const px = Math.max(hr, vr)
      const pts: ({ x: number; y: number } | null)[] = []
      for (let i = from; i < to; i++) {
        const y = priceToCoordinate(bars[i]!.originalData.value)
        pts[i - from] = y === null ? null : { x: bars[i]!.x * hr, y: y * vr }
      }
      const kindAt = (i: number) => bars[i]!.originalData.kind
      const paths = { index: new Path2D(), assessment: new Path2D() }
      for (let i = from + 1; i < to; i++) {
        const a = pts[i - 1 - from]
        const b = pts[i - from]
        if (!a || !b || bars[i]!.originalData.brk) continue
        if (opts.step) {
          const flat = paths[kindAt(i - 1)]
          flat.moveTo(a.x, a.y)
          flat.lineTo(b.x, a.y)
          const riser = paths[kindAt(i)]
          riser.moveTo(b.x, a.y)
          riser.lineTo(b.x, b.y)
        } else {
          const p = paths[kindAt(i)]
          p.moveTo(a.x, a.y)
          p.lineTo(b.x, b.y)
        }
      }
      ctx.lineWidth = opts.lineWidth * px
      ctx.lineJoin = 'round'
      ctx.lineCap = 'butt'
      ctx.setLineDash(DASH.map((d) => d * px))
      ctx.strokeStyle = opts.assessmentColor
      ctx.stroke(paths.assessment)
      ctx.setLineDash([])
      ctx.strokeStyle = opts.indexColor
      ctx.stroke(paths.index)

      const r = 3 * px
      for (let i = from; i < to; i++) {
        const p = pts[i - from]
        if (!p) continue
        // A bar with no segment on either side (a one-day run between two breaks, or a series of
        // one) is a dot, or it would not be drawn at all.
        const lonely = (i === 0 || bars[i]!.originalData.brk) && (i + 1 >= bars.length || bars[i + 1]!.originalData.brk)
        if (!opts.markers && !lonely) continue
        ctx.beginPath()
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2)
        if (kindAt(i) === 'index') {
          ctx.fillStyle = opts.indexColor
          ctx.fill()
        } else {
          ctx.fillStyle = opts.background
          ctx.fill()
          ctx.lineWidth = 1.5 * px
          ctx.strokeStyle = opts.assessmentColor
          ctx.stroke()
        }
      }
    })
  }
}

/** The pane view Lightweight Charts drives (`chart.addCustomSeries(new PublishedLine(), …)`). */
export class PublishedLine implements ICustomSeriesPaneView<Time, PublishedItem, PublishedLineOptions> {
  private readonly r = new Renderer()

  renderer(): Renderer {
    return this.r
  }

  update(data: PaneRendererCustomData<Time, PublishedItem>, options: PublishedLineOptions): void {
    this.r.data = data
    this.r.options = options
  }

  priceValueBuilder(item: PublishedItem): CustomSeriesPricePlotValues {
    return [item.value]
  }

  isWhitespace(item: PublishedItem | CustomSeriesWhitespaceData<Time>): item is CustomSeriesWhitespaceData<Time> {
    return (item as Partial<PublishedItem>).value === undefined
  }

  defaultOptions(): PublishedLineOptions {
    return { ...customSeriesDefaultOptions, indexColor: 'rgba(0,0,0,0)', assessmentColor: 'rgba(0,0,0,0)', background: 'rgba(0,0,0,0)', lineWidth: 2, step: false, markers: false }
  }
}
