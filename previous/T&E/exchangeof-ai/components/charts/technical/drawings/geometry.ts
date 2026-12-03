/* Drawing geometry (spec §3.3.7) — pure, engine-free, pinned by tests/unit/charts/drawings.test.ts.

   ANCHORS ARE DATA COORDINATES. A drawing is stored as published days and prices (decimal strings
   in the series' own unit), never as pixels, so it survives zoom, resize, a change of interval, a
   change of scale and a change of theme. Two halves:

     · THE SLOT AXIS maps an anchor's day to the engine's time slot and back. The axis is one slot
       per published day at Day (the union of the primary's and the compared series' days, C16)
       and one per Week/Month bucket otherwise; a day maps to the LAST slot that starts on or
       before it — so at Week and Month an anchor lands on the bucket that contains its day, and
       coming back to Day it lands on the day itself. An anchor may reach `dx` bars into the right
       margin (≤ RIGHT_OFFSET), and no further: there is no day there to anchor to.
     · SHAPES turn one drawing into segments, boxes, arrowheads and text in the price pane's
       pixels, given where a day and a price sit. The canvas primitive paints them and the hit
       test measures against them, so what is clicked is exactly what is drawn.

   A drawing never invents a value: a Fibonacci level is the reader's own proportion of the two
   prices they picked, a measure is the difference of two anchors, and an extended line is never
   labelled with a projected value. Every string on the canvas comes through `Words`, whose
   digits are lib/fmt/plot.ts's (no Intl, EN = TR). */
import { dec } from '@/domain/decimal'
import { diffCalendarDays } from '@/domain/clock/civil'
import type { Anchor, Drawing, DrawingStyle } from '@/lib/charts/layout-schema'
import { plain } from '@/lib/charts/shape'
import { RIGHT_OFFSET, type IsoDate } from '@/lib/charts/types'

// ── the slot axis ─────────────────────────────────────────────────────────────────────────

/** `times[i]` is slot i's engine time (ascending); `days[i]` the published day an anchor on that
 *  slot stores (the day itself at Day; the bucket's last published day at Week and Month). */
export type SlotAxis = { times: readonly IsoDate[]; days: readonly IsoDate[] }

/** The last slot whose time is on or before `t` (0 before the first). */
export function slotOfDay(axis: SlotAxis, t: IsoDate): number {
  let lo = 0
  let hi = axis.times.length - 1
  let best = 0
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (axis.times[mid]! <= t) {
      best = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return best
}

/** An anchor's logical position (the engine's slot index, fractional never). */
export function logicalOf(axis: SlotAxis, a: { t: IsoDate; dx?: number }): number {
  return slotOfDay(axis, a.t) + (a.dx ?? 0)
}

/** The anchor at a logical position: the nearest slot's day, or the last day plus `dx` inside the
 *  right margin. Left of the first slot is the first slot. */
export function anchorAt(axis: SlotAxis, logical: number, p: string): Anchor {
  const last = axis.times.length - 1
  const s = Math.max(0, Math.round(logical))
  if (s > last) {
    const dx = Math.min(s - last, RIGHT_OFFSET)
    return { t: axis.days[last]!, p, dx }
  }
  return { t: axis.days[s]!, p }
}

/** A price moved by `dp`, kept a plain decimal string. */
const plus = (p: string, dp: string) => (dp === '0' ? p : plain(dec(p).plus(dp)))

function shift(axis: SlotAxis, a: Anchor, ds: number, dp: string): Anchor {
  return anchorAt(axis, logicalOf(axis, a) + ds, plus(a.p, dp))
}

/** The whole drawing moved `ds` slots and `dp` in price (a drag of its body, an arrow key). A
 *  horizontal line has no day and a vertical line no price. */
export function moveDrawing(d: Drawing, axis: SlotAxis, ds: number, dp: string): Drawing {
  switch (d.kind) {
    case 'hline':
      return { ...d, p: plus(d.p, dp) }
    case 'vline':
      return { ...d, t: anchorAt(axis, slotOfDay(axis, d.t) + ds, '0').t }
    case 'hray':
    case 'note':
      return { ...d, a: shift(axis, d.a, ds, dp) }
    case 'channel':
    case 'fibExt':
      return { ...d, a: shift(axis, d.a, ds, dp), b: shift(axis, d.b, ds, dp), c: shift(axis, d.c, ds, dp) }
    default:
      return { ...d, a: shift(axis, d.a, ds, dp), b: shift(axis, d.b, ds, dp) }
  }
}

export type HandleKey = 'a' | 'b' | 'c' | 'p' | 't'

/** One anchor of the drawing put somewhere else (a drag of one of its handles). */
export function setHandle(d: Drawing, key: HandleKey, to: Anchor): Drawing {
  if (d.kind === 'hline') return { ...d, p: to.p }
  if (d.kind === 'vline') return { ...d, t: to.t }
  if (key === 'a' && 'a' in d) return { ...d, a: to }
  if (key === 'b' && 'b' in d) return { ...d, b: to }
  if (key === 'c' && 'c' in d) return { ...d, c: to }
  return d
}

// ── shapes ────────────────────────────────────────────────────────────────────────────────

export type Ink = 'fg' | 'muted'
export type Stroke = { w: number; dash: 'solid' | 'dotted'; ink: Ink }
export type Pt = { x: number; y: number }

export type Shape =
  | { k: 'seg'; a: Pt; b: Pt; s: Stroke }
  | { k: 'box'; x: number; y: number; w: number; h: number; s: Stroke; fill: number }
  | { k: 'head'; at: Pt; from: Pt; s: Stroke }
  | { k: 'dot'; at: Pt; r: number; ink: Ink }
  | { k: 'text'; at: Pt; text: string; ink: Ink; align: 'left' | 'right' | 'center'; base: 'top' | 'middle' | 'bottom'; maxW?: number }

export type Handle = { key: HandleKey; at: Pt }

/** Where days and prices sit in the price pane (media pixels), and the pane's size. */
export type Frame = {
  x(a: { t: IsoDate; dx?: number }): number | null
  y(p: string): number | null
  width: number
  height: number
}

/** The canvas's words: every digit through lib/fmt/plot.ts, every word from `charts`. */
export type Words = {
  /** A price at the column's precision, with its unit mark. */
  price(p: string): string
  /** A Fibonacci level as the proportion it is (`61.8%`). */
  level(l: string): string
  /** The Date and price range's readout. */
  readout(a: Anchor, b: Anchor): string
}

/** Retracement and extension levels (spec §3.3.7): constants, never fitted. */
export const FIB_LEVELS = ['0', '0.236', '0.382', '0.5', '0.618', '0.786', '1'] as const
export const FIB_EXT_LEVELS = ['0', '0.618', '1', '1.618', '2.618'] as const

const MUTED_DOTTED: Stroke = { w: 1, dash: 'dotted', ink: 'muted' }

function strokeOf(style: DrawingStyle): Stroke {
  return { w: style.w, dash: style.dash, ink: style.ink }
}

/** A segment extended to the pane's edges: `fromA` beyond a (away from b), `fromB` beyond b. */
export function extend(a: Pt, b: Pt, fromA: boolean, fromB: boolean, width: number, height: number): [Pt, Pt] {
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return [a, b]
  // How far along the line (t, with a at 0 and b at 1) until it leaves the pane.
  const exit = (dir: 1 | -1): number => {
    let t = Infinity
    const ddx = dx * dir
    const ddy = dy * dir
    const from = dir === 1 ? b : a
    if (ddx > 1e-9) t = Math.min(t, (width - from.x) / ddx)
    if (ddx < -1e-9) t = Math.min(t, (0 - from.x) / ddx)
    if (ddy > 1e-9) t = Math.min(t, (height - from.y) / ddy)
    if (ddy < -1e-9) t = Math.min(t, (0 - from.y) / ddy)
    return Number.isFinite(t) ? Math.max(0, t) : 0
  }
  const na = fromA ? { x: a.x - dx * exit(-1), y: a.y - dy * exit(-1) } : a
  const nb = fromB ? { x: b.x + dx * exit(1), y: b.y + dy * exit(1) } : b
  return [na, nb]
}

/** Extend by SCREEN side: `left` extends whichever end is further left, `right` the other. */
function extendSides(a: Pt, b: Pt, left: boolean, right: boolean, width: number, height: number): [Pt, Pt] {
  const aLeft = a.x <= b.x
  return extend(a, b, aLeft ? left : right, aLeft ? right : left, width, height)
}

function pt(f: Frame, a: { t: IsoDate; p: string; dx?: number }): Pt | null {
  const x = f.x(a)
  const y = f.y(a.p)
  return x === null || y === null ? null : { x, y }
}

/** The shapes of one drawing, or [] when it is not on the axis (an anchor off every slot). */
export function shapesOf(d: Drawing, f: Frame, words: Words): Shape[] {
  const s = strokeOf(d.style)
  const out: Shape[] = []
  switch (d.kind) {
    case 'hline': {
      const y = f.y(d.p)
      if (y === null) return []
      out.push({ k: 'seg', a: { x: 0, y }, b: { x: f.width, y }, s })
      return out
    }
    case 'vline': {
      const x = f.x({ t: d.t })
      if (x === null) return []
      out.push({ k: 'seg', a: { x, y: 0 }, b: { x, y: f.height }, s })
      return out
    }
    case 'hray': {
      const a = pt(f, d.a)
      if (!a) return []
      out.push({ k: 'seg', a, b: { x: f.width, y: a.y }, s })
      return out
    }
    case 'note': {
      const a = pt(f, d.a)
      if (!a) return []
      out.push({ k: 'dot', at: a, r: 3, ink: d.style.ink })
      out.push({ k: 'text', at: { x: a.x + 6, y: a.y - 6 }, text: d.text, ink: d.style.ink, align: 'left', base: 'bottom', maxW: 240 })
      return out
    }
    default:
      break
  }
  const a = pt(f, d.a)
  const b = pt(f, d.b)
  if (!a || !b) return []
  switch (d.kind) {
    case 'trend': {
      const [p, q] = extendSides(a, b, !!d.style.extL, !!d.style.extR, f.width, f.height)
      out.push({ k: 'seg', a: p, b: q, s })
      break
    }
    case 'ray': {
      const [p, q] = extend(a, b, false, true, f.width, f.height)
      out.push({ k: 'seg', a: p, b: q, s })
      break
    }
    case 'extended': {
      const [p, q] = extend(a, b, true, true, f.width, f.height)
      out.push({ k: 'seg', a: p, b: q, s })
      break
    }
    case 'arrow':
      out.push({ k: 'seg', a, b, s }, { k: 'head', at: b, from: a, s })
      break
    case 'rect': {
      const x0 = d.style.extL ? 0 : Math.min(a.x, b.x)
      const x1 = d.style.extR ? f.width : Math.max(a.x, b.x)
      out.push({ k: 'box', x: x0, y: Math.min(a.y, b.y), w: x1 - x0, h: Math.abs(b.y - a.y), s, fill: 0.08 })
      break
    }
    case 'range': {
      const box = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) }
      out.push({ k: 'box', ...box, s: { ...s, w: 1 }, fill: 0.1 })
      const midY = box.y + box.h / 2
      const midX = box.x + box.w / 2
      out.push({ k: 'seg', a: { x: a.x, y: midY }, b: { x: b.x, y: midY }, s: { ...s, w: 1 } }, { k: 'head', at: { x: b.x, y: midY }, from: { x: a.x, y: midY }, s: { ...s, w: 1 } })
      out.push({ k: 'seg', a: { x: midX, y: a.y }, b: { x: midX, y: b.y }, s: { ...s, w: 1 } }, { k: 'head', at: { x: midX, y: b.y }, from: { x: midX, y: a.y }, s: { ...s, w: 1 } })
      const below = box.y + box.h + 22 <= f.height
      out.push({ k: 'text', at: { x: midX, y: below ? box.y + box.h + 6 : box.y - 6 }, text: words.readout(d.a, d.b), ink: d.style.ink, align: 'center', base: below ? 'top' : 'bottom' })
      break
    }
    case 'fib': {
      out.push({ k: 'seg', a, b, s: MUTED_DOTTED })
      const x0 = d.style.extL ? 0 : Math.min(a.x, b.x)
      const x1 = d.style.extR ? f.width : Math.max(a.x, b.x)
      // Level 0 at the second point, 1 at the first: the retracement of the move a → b.
      for (const l of FIB_LEVELS) {
        const p = plain(dec(d.b.p).plus(dec(d.a.p).minus(d.b.p).times(l)))
        const y = f.y(p)
        if (y === null) continue
        out.push({ k: 'seg', a: { x: x0, y }, b: { x: x1, y }, s })
        out.push({ k: 'text', at: { x: x0 + 4, y: y - 2 }, text: d.style.labels ? `${words.level(l)} ${words.price(p)}` : words.level(l), ink: d.style.ink, align: 'left', base: 'bottom' })
      }
      break
    }
    case 'channel':
    case 'fibExt': {
      const c = pt(f, d.c)
      if (!c) return []
      if (d.kind === 'channel') {
        const onAb = Math.abs(b.x - a.x) < 1e-9 ? a.y : a.y + ((c.x - a.x) * (b.y - a.y)) / (b.x - a.x)
        const off = c.y - onAb
        const [p, q] = extendSides(a, b, !!d.style.extL, !!d.style.extR, f.width, f.height)
        out.push({ k: 'seg', a: p, b: q, s })
        out.push({ k: 'seg', a: { x: p.x, y: p.y + off }, b: { x: q.x, y: q.y + off }, s })
        out.push({ k: 'seg', a: { x: p.x, y: p.y + off / 2 }, b: { x: q.x, y: q.y + off / 2 }, s: MUTED_DOTTED })
      } else {
        // Trend-based extension: the move a → b, projected from c.
        out.push({ k: 'seg', a, b, s: MUTED_DOTTED }, { k: 'seg', a: b, b: c, s: MUTED_DOTTED })
        const span = Math.max(24, Math.abs(b.x - a.x))
        const x0 = d.style.extL ? 0 : c.x
        const x1 = d.style.extR ? f.width : c.x + span
        for (const l of FIB_EXT_LEVELS) {
          const p = plain(dec(d.c.p).plus(dec(d.b.p).minus(d.a.p).times(l)))
          const y = f.y(p)
          if (y === null) continue
          out.push({ k: 'seg', a: { x: x0, y }, b: { x: x1, y }, s })
          out.push({ k: 'text', at: { x: x0 + 4, y: y - 2 }, text: d.style.labels ? `${words.level(l)} ${words.price(p)}` : words.level(l), ink: d.style.ink, align: 'left', base: 'bottom' })
        }
      }
      break
    }
  }
  return out
}

/** The transient Measure: the same box and arrows as the saved range, with no canvas text (its
 *  readout is DOM, through <Rate>). */
export function measureShapes(m: { a: Anchor; b: Anchor }, f: Frame): Shape[] {
  const d: Drawing = { id: 'measure', kind: 'range', a: m.a, b: m.b, style: { w: 1, dash: 'solid', ink: 'fg' } }
  return shapesOf(d, f, { price: () => '', level: () => '', readout: () => '' }).filter((s) => s.k !== 'text')
}

/** The draggable points of a selected drawing. */
export function handlesOf(d: Drawing, f: Frame): Handle[] {
  switch (d.kind) {
    case 'hline': {
      const y = f.y(d.p)
      return y === null ? [] : [{ key: 'p', at: { x: Math.max(8, f.width - 24), y } }]
    }
    case 'vline': {
      const x = f.x({ t: d.t })
      return x === null ? [] : [{ key: 't', at: { x, y: f.height / 2 } }]
    }
    default: {
      const out: Handle[] = []
      for (const key of ['a', 'b', 'c'] as const) {
        const an = (d as Record<string, unknown>)[key] as Anchor | undefined
        if (!an) continue
        const at = pt(f, an)
        if (at) out.push({ key, at })
      }
      return out
    }
  }
}

// ── hit testing ───────────────────────────────────────────────────────────────────────────

/** Distance from p to the segment ab. */
export function distToSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = dx * dx + dy * dy
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

/** A text's box, estimated without a canvas (6.6 px a character at 12 px, 16 px a line). */
export function textBox(s: Extract<Shape, { k: 'text' }>): { x: number; y: number; w: number; h: number } {
  const full = s.text.length * 6.6
  const w = s.maxW ? Math.min(s.maxW, full) : full
  const lines = s.maxW ? Math.max(1, Math.ceil(full / s.maxW)) : 1
  const h = lines * 16
  const x = s.align === 'left' ? s.at.x : s.align === 'right' ? s.at.x - w : s.at.x - w / 2
  const y = s.base === 'top' ? s.at.y : s.base === 'bottom' ? s.at.y - h : s.at.y - h / 2
  return { x, y, w, h }
}

/** How far p is from what the shapes draw (0 inside a filled box or a text), or null when every
 *  part is further than `tol`. */
export function distanceTo(shapes: readonly Shape[], p: Pt, tol = 6): number | null {
  let best = Infinity
  for (const s of shapes) {
    let d = Infinity
    switch (s.k) {
      case 'seg':
        d = distToSeg(p, s.a, s.b)
        break
      case 'box': {
        const inside = p.x >= s.x && p.x <= s.x + s.w && p.y >= s.y && p.y <= s.y + s.h
        if (inside && s.fill > 0) d = 0
        else {
          const tl = { x: s.x, y: s.y }
          const tr = { x: s.x + s.w, y: s.y }
          const bl = { x: s.x, y: s.y + s.h }
          const br = { x: s.x + s.w, y: s.y + s.h }
          d = Math.min(distToSeg(p, tl, tr), distToSeg(p, tr, br), distToSeg(p, br, bl), distToSeg(p, bl, tl))
        }
        break
      }
      case 'head':
        d = Math.hypot(p.x - s.at.x, p.y - s.at.y)
        break
      case 'dot':
        d = Math.max(0, Math.hypot(p.x - s.at.x, p.y - s.at.y) - s.r)
        break
      case 'text': {
        const r = textBox(s)
        d = p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h ? 0 : Infinity
        break
      }
    }
    if (d < best) best = d
  }
  return best <= tol ? best : null
}

/** The handle under p, if any. */
export function handleAt(handles: readonly Handle[], p: Pt, tol = 8): HandleKey | null {
  let best: { key: HandleKey; d: number } | null = null
  for (const h of handles) {
    const d = Math.hypot(p.x - h.at.x, p.y - h.at.y)
    if (d <= tol && (!best || d < best.d)) best = { key: h.key, d }
  }
  return best?.key ?? null
}

// ── the measure ───────────────────────────────────────────────────────────────────────────

export type MeasureFacts = { change: string; pct: string | null; days: number; published: number }

/** Measure and the Date and price range (spec §3.3.7): the change from a to b in price and in %
 *  of a (null when a ≤ 0: a % of a non-positive price does not exist), the calendar days between
 *  the two days, and the published days after the earlier one up to and including the later —
 *  the steps a reader would take with ←/→. Derived, never a published figure. */
export function measureFacts(a: Anchor, b: Anchor, published: readonly IsoDate[]): MeasureFacts {
  const change = dec(b.p).minus(a.p)
  const base = dec(a.p)
  const lo = a.t <= b.t ? a.t : b.t
  const hi = a.t <= b.t ? b.t : a.t
  let steps = 0
  for (const t of published) if (t > lo && t <= hi) steps++
  return { change: plain(change), pct: base.lte(0) ? null : plain(change.div(base).times(100)), days: Math.abs(diffCalendarDays(a.t, b.t)), published: steps }
}

/** The prices a drawing prints on the price scale when its labels are on: a horizontal level's
 *  price, a line's two anchors. A Fibonacci level prints beside itself instead. */
export function axisPricesOf(d: Drawing): string[] {
  if (!d.style.labels) return []
  switch (d.kind) {
    case 'hline':
      return [d.p]
    case 'hray':
      return [d.a.p]
    case 'trend':
    case 'ray':
    case 'extended':
      return [d.a.p, d.b.p]
    default:
      return []
  }
}
