/* The drawing tools as data (spec §3.3.7): thirteen saved tools in five rail groups, plus the
   transient Measure. Pure — the rail, the phone's Draw sheet, the keyboard map, the pointer
   controller and the reducer all read this one table, so a tool cannot be offered in one place
   and missing in another.

     Lines      trend line · ray · extended line · horizontal line · horizontal ray ·
                vertical line · parallel channel                   2 · 2 · 2 · 1 · 1 · 1 · 3
     Fibonacci  retracement · extension                            2 · 3
     Shapes     rectangle                                          2
     Notes      text note · arrow                                  1 · 2
     Measure    Measure (transient) · Date and price range (saved) 2 · 2

   Every drawing is the reader's own mark on published days and prices: its ink is foreground or
   muted, never amber, never up or down, and there is no colour picker. */
import type { Anchor, Drawing, DrawingKind, DrawingStyle } from '@/lib/charts/layout-schema'

/** A tool the rail can arm: a saved drawing kind, or the transient Measure. */
export type ToolKind = DrawingKind | 'measure'

export type ToolGroup = { id: 'lines' | 'fib' | 'shapes' | 'notes' | 'measure'; word: string; tools: readonly ToolKind[] }

export const TOOL_GROUPS: readonly ToolGroup[] = [
  { id: 'lines', word: 'draw.groupLines', tools: ['trend', 'ray', 'extended', 'hline', 'hray', 'vline', 'channel'] },
  { id: 'fib', word: 'draw.groupFib', tools: ['fib', 'fibExt'] },
  { id: 'shapes', word: 'draw.groupShapes', tools: ['rect'] },
  { id: 'notes', word: 'draw.groupNotes', tools: ['note', 'arrow'] },
  { id: 'measure', word: 'draw.groupMeasure', tools: ['measure', 'range'] },
]

/** Every tool, in rail order. */
export const TOOLS: readonly ToolKind[] = TOOL_GROUPS.flatMap((g) => g.tools)

/** How many points a tool takes. */
export const CLICKS: Readonly<Record<ToolKind, 1 | 2 | 3>> = {
  trend: 2,
  ray: 2,
  extended: 2,
  hline: 1,
  hray: 1,
  vline: 1,
  channel: 3,
  fib: 2,
  fibExt: 3,
  rect: 2,
  note: 1,
  arrow: 2,
  measure: 2,
  range: 2,
}

/** The tool's name in `charts` (the measure pair has its own words). */
export const TOOL_WORD: Readonly<Record<ToolKind, string>> = {
  trend: 'draw.trend',
  ray: 'draw.ray',
  extended: 'draw.extended',
  hline: 'draw.hline',
  hray: 'draw.hray',
  vline: 'draw.vline',
  channel: 'draw.channel',
  fib: 'draw.fib',
  fibExt: 'draw.fibExt',
  rect: 'draw.rect',
  note: 'draw.note',
  arrow: 'draw.arrow',
  measure: 'draw.measure',
  range: 'draw.dateRange',
}

/** The keyboard shortcut a tooltip shows (keys.ts `TOOL_KEYS` is the map that acts on it). */
export const TOOL_SHORTCUT: Readonly<Partial<Record<ToolKind, string>>> = {
  trend: 'Alt+T',
  ray: 'Alt+Y',
  hline: 'Alt+H',
  hray: 'Alt+J',
  vline: 'Alt+V',
  rect: 'Alt+B',
  fib: 'Alt+F',
  note: 'Alt+N',
  measure: 'Alt+M',
}

export function groupOf(tool: ToolKind): ToolGroup {
  return TOOL_GROUPS.find((g) => g.tools.includes(tool))!
}

/** Kinds whose ends may be extended to the plot's edges by the reader (a ray and an extended line
 *  are already extended by what they are). */
export const EXTENDABLE: ReadonlySet<DrawingKind> = new Set<DrawingKind>(['trend', 'rect', 'channel', 'fib', 'fibExt'])

/** Kinds that can print their prices (on the price scale, or beside a Fibonacci level; a vertical
 *  line prints its day on the time axis). */
export const LABELLED: ReadonlySet<DrawingKind> = new Set<DrawingKind>(['trend', 'ray', 'extended', 'hline', 'hray', 'vline', 'fib', 'fibExt'])

/** Kinds that sit on a price and a day, and so move with the arrow keys both ways. A horizontal
 *  line moves only up and down, a vertical line only left and right. */
export function movesInTime(kind: DrawingKind): boolean {
  return kind !== 'hline'
}
export function movesInPrice(kind: DrawingKind): boolean {
  return kind !== 'vline'
}

/** A new drawing's style: foreground, solid, 1 px; the levels that are read by their price
 *  (horizontal lines, Fibonacci) print it by default. */
export function defaultStyle(kind: DrawingKind): DrawingStyle {
  const style: DrawingStyle = { w: kind === 'hline' || kind === 'hray' ? 1 : 2, dash: 'solid', ink: 'fg' }
  if (kind === 'hline' || kind === 'hray' || kind === 'fib' || kind === 'fibExt') style.labels = true
  return style
}

/** The anchors a finished tool produces, as a drawing. `anchors.length` is the tool's CLICKS
 *  (a preview passes the cursor as the missing ones). `text` is a note's. */
export function drawingFrom(kind: DrawingKind, anchors: readonly Anchor[], id: string, style: DrawingStyle, text = ''): Drawing {
  const [a, b = a!, c = b] = anchors as [Anchor, Anchor?, Anchor?]
  switch (kind) {
    case 'trend':
    case 'ray':
    case 'extended':
    case 'rect':
    case 'fib':
    case 'arrow':
    case 'range':
      return { id, kind, style, a: a!, b: b! }
    case 'channel':
    case 'fibExt':
      return { id, kind, style, a: a!, b: b!, c: c! }
    case 'hline':
      return { id, kind, style, p: a!.p }
    case 'hray':
      return { id, kind, style, a: a! }
    case 'vline':
      return { id, kind, style, t: a!.t }
    case 'note':
      return { id, kind, style, a: a!, text }
  }
}

/** The next free id: `<kind><n>`, n one past the highest number in use. Deterministic — no clock
 *  and no random — so a reload and a test name a drawing the same way. */
export function nextDrawingId(kind: DrawingKind, drawings: readonly { id: string }[]): string {
  let max = 0
  for (const d of drawings) {
    const m = /(\d+)$/.exec(d.id)
    if (m) max = Math.max(max, parseInt(m[1]!, 10))
  }
  return `${kind}${max + 1}`
}

/** The day a drawing is listed by in Objects: its first anchor's day (a vertical line's own day;
 *  a horizontal line has none). */
export function dayOf(d: Drawing): string | null {
  if (d.kind === 'hline') return null
  if (d.kind === 'vline') return d.t
  return d.a.t
}
