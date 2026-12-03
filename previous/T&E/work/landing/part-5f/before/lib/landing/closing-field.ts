/* The closing's field — what the band's Pixel Flow Field is given (the landing rebuild, part 5e, 17 Oct 2026, lane
   L5E-CLOSE). Pure: no DOM, no React; components/landing/closing-scene.tsx passes these to the catalog component
   (components/ui/pixel-flow-field.tsx, 21st.dev #30145, installed byte for byte) and components/landing/closing.tsx draws
   the no-script lockup from the same source. Held by tests/unit/landing/closing.test.ts.

   THE SOURCE is the header's white lockup, public/brand/lockup-open-white.svg: the Open mark and "exchangeof.ai", #FAFAFA
   on transparent, `width="320" height="49" viewBox="0 0 320 49"` — so an <img> of it has an intrinsic size (an SVG
   without one has naturalWidth 0 and the component would fall back to its text) and is same origin (the component reads
   its pixels back; a cross-origin image would taint the sampler). The component samples luminance × alpha: white on
   transparent is full coverage. In its 320 × 49 units: the mark's three bars x 0 … 44 (25, 44 and 30 wide, 9 tall, 6
   apart, y 5 … 44); the wordmark x 65.4 … 316.3, its x-height 21.28 (y 17.18 … 38.46), its ascenders from y 11.02, its
   stems 5.7 wide, the counter of its h 6.8 wide.

   THE FIT is the component's: the source drawn at min(cols / 320, rows / 49) cells a unit, centred. On every ordinary
   window the band (`max(240px, 46svh)` / `max(260px, 50svh)` tall, the screen's width) is narrower than 320 / 49 = 6.5
   times its height — 3.2 at 1440 × 900, 3.7 at 1000 × 540, 5.3 at 1440 × 540, 3.6 at 1920 × 1080 — so the lockup spans
   the band's width — 1440 px wide × 220 px at 1440, 1000 × 153 at 1000, 390 × 60 at 390 — and stands in the middle of
   its height.

   THE CELLS follow the band's width so the letters read at every width: LOCKUP_COLUMNS (170: 135 for the bare lockup, raised by the margins' 400/320) cells across the band put
   the x-height at 135 × 21.28 / 320 = 8.98 cells. The step is width / 135, held between STEP_MIN (4 px) and STEP_MAX
   (9 px); the cell is two thirds of it and the gap the rest (the brief's 6 + 3 at the ceiling), the cell never under
   3 px (the component raises a smaller one to its MIN_STEP, which would move the step). The arithmetic
   (cols = ⌈width / step⌉, rows = ⌈height / step⌉; the component densifies only under 44 columns and coarsens over
   14 000 cells):

     window       band      step   cell / gap    cols × rows = cells    x-height   mark: wide · bar · gap (cells)
     1440 × 900   1440×450  9      6 / 3         160 × 50 =  8 000      10.6       22.0 · 4.5 · 3.0
     1280 × 700   1280×350  9      6 / 3         143 × 39 =  5 577       9.5       19.7 · 4.0 · 2.7
     1000 × 540   1000×270  7.41   4.94 / 2.47   135 × 37 =  4 995       9.0       18.6 · 3.8 · 2.5
      768 × 1024   768×512  5.69   3.79 / 1.90   135 × 90 = 12 150       9.0       18.6 · 3.8 · 2.5
      390 × 844    390×388  4      3 / 1          98 × 98 =  9 604       6.5       13.5 · 2.8 · 1.8
     1920 × 1080  1920×540  9      6 / 3         214 × 60 = 12 840      14.2       29.4 · 6.0 · 4.0

   With the brief's fixed 6 + 3 the x-height at 1000 is 7.45 cells (marginal: neighbouring letters merge) and at 390
   3.7 (a texture); a step of 7.41 there reads "exchangeof.ai" letter by letter (simulated: the lockup rasterised at the
   cell grid and box-filtered, as the component's sampler draws it — work/landing/part-5e/sim.py and its sim-*.txt). The
   phone's floor is
   the frame's cost: a step of 3 would ask for 16 900 cells and be coarsened to the component's 14 000 anyway.

   THE INKS are three of the stage's own neutrals, dim to bright (the component's `[field, accent, ink]`): the uncovered
   cells `--landing-stage-4` (which the component draws at 0.24 alpha), the accent `--landing-stage-3`, the ink
   `--landing-stage-1`, white — monochrome on the dark island, never the component's pink default. They are defined once
   on `:root` (app/globals.css, the landing stage) and no theme block redefines them, so the component's probe span inside
   its host resolves them in either theme. */

/** The field's source and the no-script picture: the header's white lockup (same origin). */
/** The header's white lockup with a 40-unit margin each side (public/brand/lockup-open-field.svg, derived 17 Oct 2026):
 *  the field fits its source to the band's full width and centres it, so the margins keep the mark and the last letters
 *  off the canvas edge — the first capture showed both cropped. The brand file itself is untouched. */
export const LOCKUP_SRC = '/brand/lockup-open-field.svg'
/** The lockup's intrinsic size: its `width` / `height` attributes and its viewBox. */
export const LOCKUP_SIZE = { width: 400, height: 49 } as const
/** The lockup's x-height, in its own units (the "e": y 17.18 … 38.46). */
export const LOCKUP_X_HEIGHT = 21.28

/** The field's three ramp stops, dim to bright: the uncovered cells, the accent, the ink. */
export const FIELD_INKS = ['--landing-stage-4', '--landing-stage-3', '--landing-stage-1']
/** The field's motion (the component's prop names): a slow flow, a soft wake. */
export const FIELD_MOTION = { speed: 0.6, pointerRadius: 140, pointerStrength: 0.8 } as const

/** Cells across the band — the lockup's width — so its x-height is nine cells. */
export const LOCKUP_COLUMNS = 170
/** The step's ceiling (px): the brief's 6 + 3, reached at 1 215 px and held above. */
export const STEP_MAX = 9
/** The step's floor (px): a phone's band stays under ten thousand cells a frame. */
export const STEP_MIN = 4

/** The cell step (px) for a band `width` px wide. */
export function fieldStep(width: number): number {
  return Math.min(STEP_MAX, Math.max(STEP_MIN, width / LOCKUP_COLUMNS))
}

/** The component's smallest cell (px): it raises a smaller `cellSize` to this (its MIN_STEP). */
export const CELL_MIN = 3

/** The component's `cellSize` and `gap` for a step: the cell two thirds of it (never under CELL_MIN), the gap the rest,
 *  to the hundredth — so the two always add up to the step. */
export function fieldCells(step: number): { cellSize: number; gap: number } {
  const hundredth = (n: number) => Math.round(n * 100) / 100
  const cellSize = Math.max(CELL_MIN, hundredth((step * 2) / 3))
  return { cellSize, gap: hundredth(step - cellSize) }
}

/** The grid the component builds for a `width` × `height` band at `step` (its buildGrid: densified under MIN_COLS
 *  columns, coarsened over MAX_CELLS cells), and the lockup's x-height in cells on it. */
export function fieldGrid(width: number, height: number, step: number): { step: number; cols: number; rows: number; xHeight: number } {
  const MIN_STEP = 3
  const MIN_COLS = 44
  const MAX_CELLS = 14_000
  let s = Math.max(step, MIN_STEP)
  let cols = Math.max(1, Math.ceil(width / s))
  let rows = Math.max(1, Math.ceil(height / s))
  const legible = Math.max(width / MIN_COLS, MIN_STEP)
  if (width >= MIN_COLS && legible < s) {
    s = legible
    cols = Math.max(1, Math.ceil(width / s))
    rows = Math.max(1, Math.ceil(height / s))
  }
  if (cols * rows > MAX_CELLS) {
    s *= Math.sqrt((cols * rows) / MAX_CELLS)
    cols = Math.max(1, Math.ceil(width / s))
    rows = Math.max(1, Math.ceil(height / s))
  }
  const fit = Math.min(cols / LOCKUP_SIZE.width, rows / LOCKUP_SIZE.height)
  return { step: s, cols, rows, xHeight: LOCKUP_X_HEIGHT * fit }
}
