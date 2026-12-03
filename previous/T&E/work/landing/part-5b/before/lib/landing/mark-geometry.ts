/* The Open mark, as sticks — the geometry of the closing's set piece (the landing rebuild, part 5, 17 Oct 2026, lane
   L5-CLOSE). The founder, the same day, of what stays below the readers: "only the closing with visual show. it must be
   visually best thing the users see in the landing page of ours". The design is "the market becomes the mark": a tape of
   sticks — the hero chart's vocabulary — stands in a field and, as the reader scrolls, flies into the Open mark, the
   three bars the founder reads as a graph ("our logo looking like a graph … T and E sideways"). Pure: numbers in,
   rectangles and inks out; no DOM, no clock, no Math.random. components/landing/closing-mark.tsx paints the result on
   ONE <canvas> with one fillRect a stick; this file decides where every stick is at a given scroll position.

     · THE MARK is mark-open.svg's three rectangles in its 16 × 14 box (MARK_BARS: 9, 16 and 11 wide, 3.4 tall, 1.9
       apart). markLayout() scales the box UNIFORMLY into the canvas — a unit is the smaller of the box's width (the
       canvas's, at most MARK_MAX_WIDTH) over 16 and the canvas's height over 14, so the mark always fits whole — and
       centres it.
     · THE STICKS. Each bar is cut into quarter-unit columns: 36 + 64 + 44 = 144 sticks (STICK_COUNT). A stick's END
       slot is its column in its bar, a quarter unit wide (STICK_GAP is 0: the landed sticks touch and the bars are solid; a gap is capped at 40 % of the
       quarter), and the bar's full height — so the finished bars read as made of sticks, by fills alone.
     · THE FIELD. Every stick also has a START slot on a tape across the whole canvas: 144 places at an even pitch with a
       little jitter, all standing on one baseline at FIELD_BASELINE of the height, each FIELD_LOW…FIELD_HIGH units tall
       (never as tall as a bar, breathing included). The heights are a seeded walk with a slight rise to the right and
       some noise, so the tape reads as a market and not as static. A field stick is narrower than its end slot (half
       the tape's pitch, never wider than the end slot): 144 end-width sticks would not stand side by side in one canvas,
       so a stick WIDENS as it flies. Which stick takes which place on the tape is a seeded shuffle, so the bars are
       filled from all over the tape.
     · THE INKS. A field stick is painted like a candle of the hero chart (components/landing/index-chart.tsx
       CHART_INKS), by the tape's own direction: the 18 sharpest RISES over the stick to their left are `--up` (green
       means a rise here too, never decoration — CLAUDE.md rule 7), the 37 smallest moves are the faint neutral
       `--landing-stage-3` (the hero's doji), the other 89 the muted ink `--landing-stage-4` — 62 / 26 / 12 % of 144, as
       the brief asks. NEVER `--down`, never red (the founder, 17 Oct 2026, of the hero: "avoid using red candles"). The
       end ink is `--landing-stage-1`, the lockup's white on the dark stage. mixInk() mixes in RGB, from the rgba() that
       lib/ui/oklch.ts makes of a token.
     · THE CHOREOGRAPHY, by p (0 … 1, the share of the closing's track scrolled; closingPhase()):
         FIELD    p < FORM_FROM (0.30): the tape stands, its heights breathing ±BREATH (8 %) over BREATH_MS (4 s), each
                  stick a little out of phase with its neighbour, so a slow swell runs along the tape. The breath fades
                  out between 0.20 and 0.30 (breathLife), so the frame at 0.30 and beyond is a pure function of p.
         FORMING  FORM_FROM … FORM_TO (0.85): stick by stick each leaves the tape — its own window FORM_SPAN (0.40) long,
                  starting between 0.30 and 0.45 by its stagger d — and its x, y, width, height and ink go from the start
                  slot to the end slot on an in-out cubic. Straight lines: no arc, no rotation, nothing scaled as a
                  whole. The stagger leans LEFT TO RIGHT (three quarters the stick's column, one quarter seeded jitter),
                  so the three bars grow from their left edge like a bar chart drawing itself — the shortest first.
         MARK     p > FORM_TO: the mark, white, whole and still: the three bars and nothing else.
       Every frame is the position for the current p (and, in the field, the clock): scrolling back takes the mark apart.

   Units: CSS pixels throughout; the painter rounds to device pixels. Held by tests/unit/landing/mark-geometry.test.ts. */

export type Rect = { x: number; y: number; w: number; h: number }

/** mark-open.svg's box (viewBox 0 0 16 14). */
export const MARK_WIDTH = 16
export const MARK_HEIGHT = 14
/** mark-open.svg's three rectangles, top to bottom, in its own units. */
export const MARK_BARS: readonly Rect[] = [
  { x: 0, y: 0, w: 9, h: 3.4 },
  { x: 0, y: 5.3, w: 16, h: 3.4 },
  { x: 0, y: 10.6, w: 11, h: 3.4 },
]
/** A stick is a quarter of a unit wide. */
export const STICKS_PER_UNIT = 4
/** 36 + 64 + 44. */
export const STICK_COUNT = MARK_BARS.reduce((n, b) => n + b.w * STICKS_PER_UNIT, 0)
/** The dark gap between two sticks of a bar (CSS px), never more than STICK_GAP_SHARE of the quarter. ZERO since the
 *  first capture (the orchestrator, 17 Oct 2026, part 5): with a 2 px gap the finished bars were striped — a barcode,
 *  not the logo. The sticks are half a pitch wide in the field and widen in flight to the full quarter, so the bars
 *  read as made of sticks while forming and FUSE into the solid mark when every stick has landed. */
export const STICK_GAP = 0
export const STICK_GAP_SHARE = 0.4
/** The mark is never drawn wider than this (CSS px). */
export const MARK_MAX_WIDTH = 720
/** The canvas is never drawn at more device pixels than this a CSS pixel (the hero chart's DPR_CAP). */
export const MARK_DPR_CAP = 1.5

/** The tape's baseline, as a share of the canvas's height from its top. */
export const FIELD_BASELINE = 0.78
/** A field stick's height, in units: never under FIELD_LOW, never over FIELD_HIGH (a bar is 3.4). */
export const FIELD_LOW = 0.6
export const FIELD_HIGH = 2.6
/** A field stick is this share of the tape's pitch wide (never wider than its end slot, never under a pixel). */
export const FIELD_FILL = 0.5

/** The scroll's phases: the field until FORM_FROM, the mark after FORM_TO. */
export const FORM_FROM = 0.3
export const FORM_TO = 0.85
/** Each stick's own flight, as a share of p, and the largest stagger. The flights start between FORM_FROM and
 *  FORM_TO − FORM_SPAN, so the first stick leaves at 0.30 and the last lands at 0.85. */
export const FORM_SPAN = 0.4
export const STAGGER_MAX = 0.25
/** The share of the stagger that follows the stick's column (left to right); the rest is seeded jitter. */
export const STAGGER_BY_COLUMN = 0.75

/** The field's breath: ±8 % of a stick's height over four seconds, fading out from 0.20 to FORM_FROM. */
export const BREATH = 0.08
export const BREATH_MS = 4000
export const BREATH_FADE_FROM = 0.2
/** How many sticks one swell of the breath spans along the tape. */
export const BREATH_WAVE = 36

/** The inks, as tokens. NO `--down`: never red (see the header). */
export const CLOSING_INKS = {
  muted: '--landing-stage-4',
  faint: '--landing-stage-3',
  up: '--up',
} as const
export type InkName = keyof typeof CLOSING_INKS
export const END_INK = '--landing-stage-1'
/** How many field sticks take each ink: 62 / 26 / 12 % of 144. */
export const INK_COUNTS: Readonly<Record<InkName, number>> = { muted: 89, faint: 37, up: 18 }

/** The seed of the tape (its heights, its jitter, its inks and the shuffle); every stick seeds its own draws by its index. */
export const MARK_SEED = 0x7e5a11

export type MarkLayout = {
  /** The canvas, CSS px. */
  width: number
  height: number
  /** One unit of mark-open.svg's box, CSS px. */
  unit: number
  /** The mark's box: its top-left corner, CSS px. */
  left: number
  top: number
  /** The three bars, CSS px. */
  bars: Rect[]
}

export type Stick = {
  index: number
  /** 0, 1 or 2: top to bottom. */
  bar: number
  /** Its quarter-unit column in the mark's box, 0 … 63, left to right. */
  column: number
  /** Its place in the mark. */
  end: Rect
  /** Its place on the tape: standing on the baseline (start.y + start.h is the baseline). */
  start: Rect
  /** Its place on the tape, 0 … 143 from the left. */
  place: number
  ink: InkName
  /** Its stagger, 0 … STAGGER_MAX. */
  d: number
  /** Its breath's phase, radians. */
  breath: number
}

export type ClosingPhase = 'field' | 'forming' | 'mark'

export const clamp01 = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x)
/** a → b at t; exact at both ends, so a landed stick is exactly its end slot. */
const lerp = (a: number, b: number, t: number): number => (t <= 0 ? a : t >= 1 ? b : a + (b - a) * t)

/** An in-out cubic. */
export function easeInOutCubic(t: number): number {
  const x = clamp01(t)
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2
}

/** The murmur3 finaliser: a well-mixed 32-bit seed from a small integer. */
function mix32(n: number): number {
  let h = n >>> 0
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b) >>> 0
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35) >>> 0
  h ^= h >>> 16
  return h >>> 0
}

/** A tiny LCG (Numerical Recipes' constants) in 0 … 1, its seed mixed first so neighbouring seeds do not agree. */
export function lcg(seed: number): () => number {
  let s = mix32(seed) || 1
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** The mark scaled uniformly into a `width` × `height` canvas (CSS px) and centred in it. */
export function markLayout(width: number, height: number): MarkLayout {
  const w = Math.max(0, width)
  const h = Math.max(0, height)
  const unit = Math.min(Math.min(w, MARK_MAX_WIDTH) / MARK_WIDTH, h / MARK_HEIGHT)
  const left = (w - unit * MARK_WIDTH) / 2
  const top = (h - unit * MARK_HEIGHT) / 2
  return {
    width: w,
    height: h,
    unit,
    left,
    top,
    bars: MARK_BARS.map((b) => ({ x: left + b.x * unit, y: top + b.y * unit, w: b.w * unit, h: b.h * unit })),
  }
}

/** The dark gap between two sticks of a bar at `unit` (CSS px). */
export const stickGap = (unit: number): number => Math.min(STICK_GAP, (unit / STICKS_PER_UNIT) * STICK_GAP_SHARE)

/** The 144 end slots: bar by bar, top to bottom, each bar's columns left to right. */
export function endSlots(layout: MarkLayout): { bar: number; column: number; rect: Rect }[] {
  const quarter = layout.unit / STICKS_PER_UNIT
  const width = Math.max(0, quarter - stickGap(layout.unit))
  return layout.bars.flatMap((b, bar) =>
    Array.from({ length: MARK_BARS[bar]!.w * STICKS_PER_UNIT }, (_, column) => ({ bar, column, rect: { x: b.x + column * quarter, y: b.y, w: width, h: b.h } })),
  )
}

/** The tape: its 144 places left to right, each a height (units), a jitter (−0.5 … 0.5 of the free pitch) and an ink. */
export function tape(): { height: number; jitter: number; ink: InkName }[] {
  const next = lcg(MARK_SEED)
  let walk = 0.5
  const places = Array.from({ length: STICK_COUNT }, (_, j) => {
    walk += (next() - 0.5) * 0.3
    if (walk < 0) walk = -walk
    if (walk > 1) walk = 2 - walk
    const t = clamp01(0.6 * walk + 0.25 * next() + 0.15 * (j / (STICK_COUNT - 1)))
    return { height: FIELD_LOW + (FIELD_HIGH - FIELD_LOW) * t, jitter: next() - 0.5, ink: 'muted' as InkName }
  })
  // The inks by the tape's own direction: each place's move over the place to its left.
  const moves = places.map((p, j) => ({ j, move: j === 0 ? 0 : p.height - places[j - 1]!.height }))
  const rises = [...moves].sort((a, b) => b.move - a.move || a.j - b.j).slice(0, INK_COUNTS.up)
  for (const r of rises) places[r.j]!.ink = 'up'
  const calm = moves
    .filter((m) => places[m.j]!.ink !== 'up')
    .sort((a, b) => Math.abs(a.move) - Math.abs(b.move) || a.j - b.j)
    .slice(0, INK_COUNTS.faint)
  for (const c of calm) places[c.j]!.ink = 'faint'
  return places
}

/** Which place on the tape each stick takes: a seeded shuffle of 0 … 143. */
export function tapeOrder(): number[] {
  const order = Array.from({ length: STICK_COUNT }, (_, i) => i)
  const next = lcg(MARK_SEED + 1)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    const held = order[i]!
    order[i] = order[j]!
    order[j] = held
  }
  return order
}

/** The 144 sticks for `layout`: their end slots, their places on the tape, their inks, staggers and breaths. */
export function markSticks(layout: MarkLayout): Stick[] {
  const ends = endSlots(layout)
  const places = tape()
  const order = tapeOrder()
  const pitch = layout.width / STICK_COUNT
  const baseline = layout.height * FIELD_BASELINE
  const columns = MARK_WIDTH * STICKS_PER_UNIT - 1
  return ends.map(({ bar, column, rect }, index) => {
    const place = order[index]!
    const at = places[place]!
    const width = Math.max(Math.min(1, rect.w), Math.min(rect.w, pitch * FIELD_FILL))
    const free = Math.max(0, pitch - width)
    const height = at.height * layout.unit
    const own = lcg(index + 1)
    const d = STAGGER_MAX * (STAGGER_BY_COLUMN * (column / columns) + (1 - STAGGER_BY_COLUMN) * own())
    const breath = (2 * Math.PI * place) / BREATH_WAVE + (own() - 0.5) * 1.2
    return {
      index,
      bar,
      column,
      end: rect,
      start: { x: place * pitch + free / 2 + at.jitter * free * 0.8, y: baseline - height, w: width, h: height },
      place,
      ink: at.ink,
      d,
      breath,
    }
  })
}

/** The room the stagger moves a flight in: FORM_TO − FORM_FROM − FORM_SPAN (0.15). */
const SLACK = FORM_TO - FORM_FROM - FORM_SPAN

/** When a stick of stagger `d` leaves the tape (p): FORM_FROM for d = 0, 0.45 for STAGGER_MAX. */
export const departure = (d: number): number => FORM_FROM + clamp01(d / STAGGER_MAX) * SLACK
/** When it lands (p): 0.70 for d = 0, FORM_TO for STAGGER_MAX — written from FORM_TO, so the last one lands exactly
 *  there. A flight is FORM_SPAN long. */
export const arrival = (d: number): number => FORM_TO - (1 - clamp01(d / STAGGER_MAX)) * SLACK

/** A stick's own progress, 0 … 1 (linear; the flight eases it): 0 until it leaves, 1 once it has landed. */
export function formProgress(p: number, d: number): number {
  const from = departure(d)
  return clamp01((p - from) / (arrival(d) - from))
}

/** How much the field breathes at p: whole until BREATH_FADE_FROM, nothing from FORM_FROM. */
export function breathLife(p: number): number {
  return clamp01((FORM_FROM - p) / (FORM_FROM - BREATH_FADE_FROM))
}

/** The phase the scroll is in. */
export function closingPhase(p: number): ClosingPhase {
  return p < FORM_FROM ? 'field' : p <= FORM_TO ? 'forming' : 'mark'
}

/** Where a stick is at p and `now` (ms; it only matters while the field breathes), and how far its ink has gone
 *  from its start ink to the end ink (0 … 1). */
export function stickAt(s: Stick, p: number, now: number): { rect: Rect; mix: number } {
  const e = easeInOutCubic(formProgress(p, s.d))
  const life = breathLife(p)
  const swell = life > 0 ? 1 + BREATH * life * Math.sin((2 * Math.PI * now) / BREATH_MS + s.breath) : 1
  const h0 = s.start.h * swell
  const y0 = s.start.y + s.start.h - h0
  return {
    rect: { x: lerp(s.start.x, s.end.x, e), y: lerp(y0, s.end.y, e), w: lerp(s.start.w, s.end.w, e), h: lerp(h0, s.end.h, e) },
    mix: e,
  }
}

export type Rgba = readonly [number, number, number, number]

/** `rgba(r,g,b,a)` or `rgb(r, g, b)` (what lib/ui/oklch.ts writes, or a browser resolves) → its four numbers. */
export function parseRgba(value: string): Rgba | null {
  const m = /^\s*rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)\s*$/i.exec(value)
  if (!m) return null
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])]
}

/** `from` → `to` at t, mixed in RGB, as an rgba() string. */
export function mixInk(from: Rgba, to: Rgba, t: number): string {
  const k = clamp01(t)
  const c = (i: number) => Math.round(lerp(from[i]!, to[i]!, k))
  const alpha = Math.round(lerp(from[3], to[3], k) * 1000) / 1000
  return `rgba(${c(0)},${c(1)},${c(2)},${alpha})`
}
