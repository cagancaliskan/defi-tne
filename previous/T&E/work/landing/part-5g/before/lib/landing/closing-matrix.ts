/* The closing's matrix — the chart that writes the name (the landing rebuild, part 5f, 17 Oct 2026, lane L5F-CLOSE).
   Pure: no DOM, no React, no clock. components/landing/closing-matrix.tsx measures, rasterises the lockup, reads the
   tokens and paints; this file is the grid, the lockup's fit and mask, the live chart's walk, the loop's timeline and
   the cell-by-cell morph between the chart and the name. Held by tests/unit/landing/closing-matrix.test.ts.

   THE FOUNDER (17 Oct 2026), of part 5e's Pixel Flow Field: "the animation is great but the location and placement of
   assets is terrible … Instead of making the animation responsive to our mouse, make it automatically repeating
   animation which represents the trading graphs but writing exchangeof.ai with themselves." So the band is a dot-matrix
   CHART — every column a bar of a live price walk, scrolling like a tape — that, on its own clock, rises into the lockup
   (the Open mark and "exchangeof.ai"), stands, and falls back into the chart, forever while it is on screen. Nothing
   answers the pointer.

   THE GRID. Square cells across the band: the step is clamp(width / MATRIX_COLUMNS, STEP_MIN, STEP_MAX) CSS px — 170
   columns across the band, so the lockup (80 % of the band: its source has a 40-unit margin each side of its 320) gets
   136 columns and its x-height (21.28 of 400 units) 9.0 cells — the cell two thirds of the step and the gap the rest;
   cols = ⌈width / step⌉, rows = ⌈height / step⌉; over MAX_CELLS (14 000) the step coarsens until it fits. The rows stand
   on the band's foot (the bars' floor); a top row cut by the band's edge sits in its faded top.

     window       band (from md: max(340px, 56svh); below: max(300px, 52svh))
                            step   cell / gap    cols × rows = cells    x-height (cells)
     1920 × 1080  1920×604.8  9.18  6.12 / 3.06   210 ×  66 = 13 860     10.2   (14 552 at step 9: coarsened)
     1440 × 900   1440×504    8.47  5.65 / 2.82   170 ×  60 = 10 200      9.0
     1280 × 800   1280×448    7.53  5.02 / 2.51   170 ×  60 = 10 200      9.0
     1000 × 540   1000×340    5.88  3.92 / 1.96   170 ×  58 =  9 860      9.0
      768 × 1024   768×573.4  5.60  3.73 / 1.87   137 × 103 = 14 111 → 136 × 102 = 13 872   7.3   (coarsened)
      390 × 844    390×438.9  4     2.67 / 1.33    98 × 110 = 10 780      5.2

   THE MASK. The lockup (LOCKUP_SRC, 400 × 49 with its margins) is drawn ONCE per grid size into an offscreen canvas of
   cols × rows pixels — contained and centred (fitLockup: min(cols / 400, rows / 49) cells a unit, the fit the catalog
   field used) — and read back: a pixel's coverage is its luminance × its alpha (white on transparent: full), and a cell
   is lit at MASK_THRESHOLD (0.5) — maskFromCoverage. Each column's lit rows, bottom-up, are its letters.

   THE CHART. Each column is a bar standing on the band's foot, its height in cells from a seeded walk (createWalk): a
   smooth, price-like line — a velocity with momentum, never more than one cell a column, pulled back toward the middle
   past WALK_REACH of the rows, held to [2, rows − 2]. Once a TICK_MS (90 ms) the walk advances one column: a value
   enters at the right, the oldest leaves at the left, so the chart scrolls left like a tape (only in CHART). A column
   whose price rose is UP and is the hero's one green (`--up`); every other is grey: `--landing-stage-4` its body and
   `--landing-stage-3` its top cell, a cap. Never red: the founder bans it on the landing's chart (part 1g).

   THE LOOP (cycleMs = 11 300 ms, from the band's reach): CHART 5 000 (the tape runs) → WRITE 1 600 (the chart's cells
   travel into the lockup) → HOLD 3 500 (the lockup stands, white, still) → DISSOLVE 1 200 (back into the chart as it
   was: the walk is held from WRITE to the end of DISSOLVE, so the return is the same chart) → CHART again. In WRITE a
   column c starts (c / cols) × STAGGER of the way in and moves over the rest (columnMorph): the name writes itself left
   to right, and DISSOLVE lets it go in the same direction. The cells of one column pair bottom-up (cellAt): the bar's
   i-th cell from the floor travels to the letters' i-th, its row eased in-out cubic and its ink to the stage's white;
   a bar cell with no partner shrinks away where it stands; a letter cell with no partner grows where it stands. So the
   chart literally rises into the letters and falls back out of them. */

/** The lockup the matrix writes: the header's white lockup with a 40-unit margin each side (public/brand/
 *  lockup-open-field.svg, derived 17 Oct 2026, part 5e), same origin. The no-script picture is the same file. */
export const LOCKUP_SRC = '/brand/lockup-open-field.svg'
/** Its intrinsic size: the file's `width` / `height` attributes and its viewBox. */
export const LOCKUP_SIZE = { width: 400, height: 49 } as const
/** Its x-height, in its own units (the "e": y 17.18 … 38.46). */
export const LOCKUP_X_HEIGHT = 21.28

/** Columns across the band: the lockup's x-height becomes nine cells. */
export const MATRIX_COLUMNS = 170
/** The step's floor and ceiling (CSS px). */
export const STEP_MIN = 4
export const STEP_MAX = 9
/** Cells a frame at most: over it the step coarsens. */
export const MAX_CELLS = 14_000
/** The canvas is never drawn at more device pixels than this a CSS pixel (the hero chart's cap). */
export const DPR_CAP = 1.5
/** A cell is lit when its coverage reaches this. */
export const MASK_THRESHOLD = 0.5

/** The inks, as tokens: the rising bar, the grey bar's body and cap, the lockup. No `--down`, ever. */
export const MATRIX_INKS = {
  up: '--up',
  body: '--landing-stage-4',
  cap: '--landing-stage-3',
  ink: '--landing-stage-1',
} as const
export type BarInk = 'up' | 'body' | 'cap'

/* ── the grid ─────────────────────────────────────────────────────────────────────────────────── */

/** The cell step (CSS px) for a band `width` px wide, before the cell cap. */
export function matrixStep(width: number): number {
  return Math.min(STEP_MAX, Math.max(STEP_MIN, width / MATRIX_COLUMNS))
}

export type MatrixGrid = { step: number; cell: number; gap: number; cols: number; rows: number }

/** The grid for a `width` × `height` band: the step, the cell (two thirds) and the gap, the columns and rows. */
export function matrixGrid(width: number, height: number): MatrixGrid {
  // A hair under the ceiling, so 1000 / (1000 / 170) is 170 columns and not 171.
  const count = (s: number) => [Math.max(1, Math.ceil(width / s - 1e-9)), Math.max(1, Math.ceil(height / s - 1e-9))] as const
  let step = matrixStep(width)
  let [cols, rows] = count(step)
  if (cols * rows > MAX_CELLS) {
    step *= Math.sqrt((cols * rows) / MAX_CELLS)
    ;[cols, rows] = count(step)
    while (cols * rows > MAX_CELLS) {
      step *= 1.01
      ;[cols, rows] = count(step)
    }
  }
  return { step, cell: (step * 2) / 3, gap: step / 3, cols, rows }
}

/* ── the lockup ───────────────────────────────────────────────────────────────────────────────── */

export type LockupBox = { x: number; y: number; width: number; height: number; scale: number }

/** Where the lockup is drawn on a cols × rows grid, in cells: contained and centred (the smaller of the two scales). */
export function fitLockup(cols: number, rows: number): LockupBox {
  const scale = Math.min(cols / LOCKUP_SIZE.width, rows / LOCKUP_SIZE.height)
  const width = LOCKUP_SIZE.width * scale
  const height = LOCKUP_SIZE.height * scale
  return { x: (cols - width) / 2, y: (rows - height) / 2, width, height, scale }
}

/** Coverage a pixel from RGBA bytes: luminance × alpha, 0 … 1 (white on transparent is full). */
export function coverageFromRgba(rgba: ArrayLike<number>, cols: number, rows: number): Float32Array {
  const out = new Float32Array(cols * rows)
  for (let i = 0; i < out.length; i++) {
    const p = i * 4
    const lum = (0.2126 * rgba[p]! + 0.7152 * rgba[p + 1]! + 0.0722 * rgba[p + 2]!) / 255
    out[i] = lum * (rgba[p + 3]! / 255)
  }
  return out
}

export type LockupMask = {
  /** 1 where a cell is lit, row-major (`row * cols + col`). */
  lit: Uint8Array
  /** Each column's lit rows, bottom-up (row 0 is the band's top). */
  columns: number[][]
  /** Lit cells in all. */
  count: number
}

/** The lockup's cells from a cols × rows coverage: lit at MASK_THRESHOLD. */
export function maskFromCoverage(coverage: ArrayLike<number>, cols: number, rows: number): LockupMask {
  const lit = new Uint8Array(cols * rows)
  const columns: number[][] = Array.from({ length: cols }, () => [])
  let count = 0
  for (let c = 0; c < cols; c++) {
    for (let r = rows - 1; r >= 0; r--) {
      if ((coverage[r * cols + c] ?? 0) < MASK_THRESHOLD) continue
      lit[r * cols + c] = 1
      columns[c]!.push(r)
      count++
    }
  }
  return { lit, columns, count }
}

/* ── the chart ────────────────────────────────────────────────────────────────────────────────── */

/** The walk's seed: the same chart on every visit. */
export const WALK_SEED = 0x5f17
/** How much of its velocity the walk keeps from one column to the next. */
export const MOMENTUM = 0.8
/** The largest kick a column gives the velocity (cells). */
export const KICK = 0.6
/** Past this share of the rows from the middle, the walk is pulled back toward it. */
export const WALK_REACH = 0.25
/** The pull, a column, per row of overshoot as a share of WALK_REACH. */
export const PULL = 0.08

/** mulberry32: a small seeded generator in [0, 1). */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type WalkPoint = { height: number; up: boolean }

/** The live chart's price, one column at a time: its bar height in whole cells and whether it rose. Starts at the
 *  middle of the rows; moves at most one cell a column; never leaves [2, rows − 2]. */
export function createWalk(rows: number, seed: number = WALK_SEED): () => WalkPoint {
  const random = seeded(seed)
  const lo = Math.min(2, rows)
  const hi = Math.max(lo, rows - 2)
  const mid = (lo + hi) / 2
  const reach = Math.max(1, rows * WALK_REACH)
  let price = mid
  let velocity = 0
  return () => {
    const before = price
    // Two uniforms: a kick that is mostly small, now and then large.
    const kick = (random() + random() - 1) * KICK
    const over = Math.abs(price - mid) - reach
    const pull = over > 0 ? -Math.sign(price - mid) * PULL * (over / reach + 1) : 0
    velocity = Math.max(-1, Math.min(1, velocity * MOMENTUM + kick + pull))
    price = Math.max(lo, Math.min(hi, price + velocity))
    if (price === lo || price === hi) velocity = 0
    return { height: Math.round(price), up: price > before }
  }
}

/** The first `n` columns of the walk for `rows` (the chart a grid starts with). */
export function walkHeights(rows: number, n: number, seed: number = WALK_SEED): WalkPoint[] {
  const next = createWalk(rows, seed)
  return Array.from({ length: n }, () => next())
}

/** A bar's ink a cell: up bars are the one green; a grey bar is its body and, on its top cell, its cap. */
export function barInk(up: boolean, index: number, height: number): BarInk {
  if (up) return 'up'
  return index === height - 1 ? 'cap' : 'body'
}

/** A bar's lit rows, bottom-up, for a bar `height` cells tall on a grid of `rows`. */
export function barRows(height: number, rows: number): number[] {
  return Array.from({ length: Math.max(0, Math.min(height, rows)) }, (_, i) => rows - 1 - i)
}

/* ── the loop ─────────────────────────────────────────────────────────────────────────────────── */

/** The tape advances one column this often, in CHART. */
export const TICK_MS = 90
export const CHART_MS = 5_000
export const WRITE_MS = 1_600
export const HOLD_MS = 3_500
export const DISSOLVE_MS = 1_200
/** How far across the band the write's start travels: column c starts at (c / cols) × STAGGER. */
export const STAGGER = 0.35

export const PHASES = ['chart', 'write', 'hold', 'dissolve'] as const
export type LoopPhase = (typeof PHASES)[number]
export const PHASE_MS: Readonly<Record<LoopPhase, number>> = { chart: CHART_MS, write: WRITE_MS, hold: HOLD_MS, dissolve: DISSOLVE_MS }
/** One cycle: 11 300 ms. */
export const cycleMs = CHART_MS + WRITE_MS + HOLD_MS + DISSOLVE_MS

/** The phase `elapsedMs` into the loop (from the band's reach), and how far into it (0 ≤ t < 1). */
export function phaseAt(elapsedMs: number): { phase: LoopPhase; t: number } {
  let at = ((Math.max(0, elapsedMs) % cycleMs) + cycleMs) % cycleMs
  for (const phase of PHASES) {
    const span = PHASE_MS[phase]
    if (at < span) return { phase, t: at / span }
    at -= span
  }
  return { phase: 'chart', t: 0 }
}

/** In-out cubic. */
export function easeInOutCubic(x: number): number {
  const t = Math.min(1, Math.max(0, x))
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
}

/** A column's progress through a write that is `p` of the way along: column c starts at (c / cols) × STAGGER and
 *  takes the rest. */
export function columnProgress(p: number, column: number, cols: number): number {
  const start = (column / Math.max(1, cols)) * STAGGER
  return Math.min(1, Math.max(0, (p - start) / (1 - STAGGER)))
}

/** How far a column is from its bar (0) to its letters (1) in a phase: nothing in CHART, all in HOLD, the stagger in
 *  WRITE, and in DISSOLVE the same stagger undoing it, left to right. */
export function columnMorph(phase: LoopPhase, t: number, column: number, cols: number): number {
  if (phase === 'chart') return 0
  if (phase === 'hold') return 1
  const p = columnProgress(t, column, cols)
  return phase === 'write' ? p : 1 - p
}

export type MorphCell = {
  /** The cell's row (fractional while it travels). */
  row: number
  /** Its size, 0 … 1 of a full cell. */
  scale: number
  /** How far its ink has gone from the bar's to the lockup's white, 0 … 1. */
  white: number
  /** A pair travelling, a bar cell with no letter (shrinks), a letter cell with no bar (grows). */
  from: 'pair' | 'bar' | 'mask'
}

/** The `index`-th cell of a column's morph at its progress `t` (0 = the chart, 1 = the lockup): `a` the bar's rows and
 *  `b` the letters' rows, both bottom-up, paired in order. Written into `out` when given (the painter's one scratch
 *  cell); null past both lists. */
export function cellAt(index: number, a: readonly number[], b: readonly number[], t: number, out?: MorphCell): MorphCell | null {
  const e = easeInOutCubic(t)
  const from = a[index]
  const to = b[index]
  const cell: MorphCell = out ?? { row: 0, scale: 0, white: 0, from: 'pair' }
  if (from !== undefined && to !== undefined) {
    cell.row = from + (to - from) * e
    cell.scale = 1
    cell.white = e
    cell.from = 'pair'
  } else if (from !== undefined) {
    cell.row = from
    cell.scale = 1 - e
    cell.white = 0
    cell.from = 'bar'
  } else if (to !== undefined) {
    cell.row = to
    cell.scale = e
    cell.white = 1
    cell.from = 'mask'
  } else return null
  return cell
}
