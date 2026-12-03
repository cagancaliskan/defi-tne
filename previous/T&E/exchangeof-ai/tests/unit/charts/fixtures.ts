/* Test fixtures for the chart contract. A fixture lives in tests only (CLAUDE.md rule 2): nothing
   here is a figure anyone reads, it is the shape of a stored row. Not a *.test.ts file, so vitest
   does not collect it. */
import { addCalendarDays } from '@/domain/clock/civil'
import type { FixingPoint } from '@/lib/charts/types'

/** One published day: n = 5 from 3 counterparties, an index day (unflagged) under `ref-v0.1`. */
export function pt(t: string, v: string, o: Partial<FixingPoint> = {}): FixingPoint {
  return { t, v, n: 5, cp: 3, pairs: 3, flagged: false, publishedAt: `${t}T16:00:00.000Z`, revisedAt: null, mv: 'ref-v0.1', ...o }
}

/** One point per consecutive calendar day from `from`, one per value. */
export function run(from: string, values: readonly string[], o: Partial<FixingPoint> = {}): FixingPoint[] {
  return values.map((v, i) => pt(addCalendarDays(from, i), v, o))
}

/** `n` points, every `step` days, ending on or before `to`, with values 100, 101, … */
export function every(to: string, n: number, step: number): FixingPoint[] {
  const out: FixingPoint[] = []
  for (let i = n - 1; i >= 0; i--) out.push(pt(addCalendarDays(to, -i * step), String(100 + (n - 1 - i))))
  return out
}
