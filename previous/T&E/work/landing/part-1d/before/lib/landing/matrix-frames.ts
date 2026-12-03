/* matrixFrames() — the price index as frames for the hero's LED dot matrix (the landing rebuild,
   part 1c, 16 Oct 2026: the openhome-literal first screen). Pure: numbers in, frames out; no DOM,
   no clock, no randomness. components/landing/index-matrix.tsx draws the result through the
   catalog's `unlumen/matrix` #24868 (components/ui/matrix.tsx), whose `Frame` is the same shape: a
   row-major grid of brightness values in 0..1, row 0 at the TOP.

     · THE COLUMNS. One column a day: the series is resampled to `cols` columns, each the average
       of its bucket (bucket i is values[⌊i·n/cols⌋ .. ⌊(i+1)·n/cols⌋), never empty, so a series
       shorter than the field is stretched rather than padded).
     · THE HEIGHT. Normalised to the drawn columns' own low..high — the figure has no axis and no
       zero line, so the shape of the series fills the field — then rounded to whole pixels, with a
       floor of one lit pixel so the lowest day is still drawn. A flat series stands at half height.
     · THE PIXELS. Each column is lit from the bottom up to its height; its top pixel at full
       brightness (TOP), the ones below it at BODY. The catalog glows and enlarges every pixel ABOVE
       0.5 (`isActive`), so BODY is 0.5 exactly: only a column's cap glows — a faint glow on a data
       mark, never a container — and the body stays a crisp half-bright pixel. (The brief said 0.55;
       at 0.55 every lit pixel, about half the field — some 1,100 SVG blur filters at 1440 — would
       glow and swell, and would be re-drawn on every frame of the first scroll's scaling.)
     · THE DRAW-IN. Frame k (k = 0 … drawInFrames) lights the first ⌈k / drawInFrames · cols⌉ columns:
       frame 0 is the empty field, the last frame is the whole index, and `final` is that last frame
       (the still drawn under reduced motion). At 24 fps, 48 draw-in frames are two seconds.

   No digit is ever drawn from here: the frames are brightness, not figures (CLAUDE.md rule 1 — the
   values themselves are the frozen sample, lib/landing/sample.json, an estimate and never a
   published price). Held by tests/unit/landing/matrix-frames.test.ts. */

export type Frame = number[][]

/** The brightness of a column's top pixel and of the pixels under it. */
export const TOP = 1
export const BODY = 0.5

export type MatrixFramesInput = {
  /** The series, oldest first. Plain numbers: brightness is not money, and nothing here prints them. */
  values: readonly number[]
  rows: number
  cols: number
  /** How many frames the field takes to draw in, column by column (the empty frame is extra). */
  drawInFrames: number
}

/** The series averaged into `cols` buckets, oldest first. */
export function resample(values: readonly number[], cols: number): number[] {
  const n = values.length
  if (n === 0 || cols <= 0) return []
  const out: number[] = []
  for (let i = 0; i < cols; i++) {
    const start = Math.floor((i * n) / cols)
    const end = Math.max(start + 1, Math.floor(((i + 1) * n) / cols))
    let sum = 0
    for (let j = start; j < end; j++) sum += values[j]!
    out.push(sum / (end - start))
  }
  return out
}

/** Each column's lit height in pixels, 1 … rows. */
export function columnHeights(values: readonly number[], rows: number, cols: number): number[] {
  const columns = resample(values, cols)
  if (columns.length === 0 || rows <= 0) return []
  const lo = Math.min(...columns)
  const hi = Math.max(...columns)
  if (hi === lo) return columns.map(() => Math.max(1, Math.round(rows / 2)))
  return columns.map((v) => Math.min(rows, Math.max(1, Math.round(((v - lo) / (hi - lo)) * rows))))
}

/** The field with the first `lit` columns drawn. */
function frameOf(heights: readonly number[], rows: number, cols: number, lit: number): Frame {
  const frame: Frame = Array.from({ length: rows }, () => Array<number>(cols).fill(0))
  for (let c = 0; c < Math.min(lit, heights.length); c++) {
    const h = heights[c]!
    for (let r = rows - h; r < rows; r++) frame[r]![c] = r === rows - h ? TOP : BODY
  }
  return frame
}

/** The draw-in frames and the still they end on. */
export function matrixFrames({ values, rows, cols, drawInFrames }: MatrixFramesInput): { frames: Frame[]; final: Frame } {
  const heights = columnHeights(values, rows, cols)
  const final = frameOf(heights, rows, cols, cols)
  if (drawInFrames <= 0) return { frames: [final], final }
  const frames: Frame[] = []
  for (let k = 0; k < drawInFrames; k++) frames.push(frameOf(heights, rows, cols, Math.ceil((k / drawInFrames) * cols)))
  frames.push(final)
  return { frames, final }
}
