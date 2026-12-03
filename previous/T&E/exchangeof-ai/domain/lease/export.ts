/* uncommencedSchedule — 05 §2.7: "Every machine verdict is a draft until reviewed_by is
   set; nothing exports to a disclosure schedule unreviewed." Refuses the whole export
   (throws, naming the offending row) if any not-yet-commenced row lacks a reviewer, rather
   than silently dropping it: a row missing from a 59(b)(iv) disclosure schedule is a worse
   failure than a loud one. */
import type { UncommencedRow } from './types'

export class UnreviewedRowError extends Error {
  constructor(index: number) {
    super(
      `uncommencedSchedule: row ${index} has reviewedBy=null — a machine-only draft cannot export to the 59(b)(iv) disclosure schedule`,
    )
    this.name = 'UnreviewedRowError'
  }
}

export function uncommencedSchedule(rows: readonly UncommencedRow[]): readonly UncommencedRow[] {
  const relevant = rows.filter((r) => r.notYetCommenced)
  relevant.forEach((r, i) => {
    if (r.reviewedBy == null) throw new UnreviewedRowError(i)
  })
  return relevant
}
