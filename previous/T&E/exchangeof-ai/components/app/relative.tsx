/* <Relative> — a date said relative to now, with the absolute one a hover away.

     <Relative iso={row.transferBy} now={clock().iso()} labels={c.raw('relative') as RelativeLabels} />
       → <time dateTime="2026-10-08" title="8 Oct 2026">in 16 days</time>

   ui-rules §3: "Dates are relative first, absolute in `title` and on the detail page.
   Relative strings are computed from lib/clock.ts, never from Date.now()". So `now` is a
   prop — the caller's `clock().iso()` — and the arithmetic is lib/fmt/relative.ts over
   domain/clock's `diffCalendarDays` (plan v4.1 §1.4, 22 Sep 2026).

   WHY `<time>`. It is the element e2e/fixtures/figures.ts `bareDigits()` exempts — "in 16
   days" carries a digit and is not a figure — and the one a machine reads the instant from.
   The count goes through fmt-v0 `count()` and the sentence through `fill()`, so both locales
   print the same digits (rule 1) and the template is a message, never a string built here.

   `labels` is the whole `common.relative` block passed raw by the caller (a server component
   reads it with `t.raw('relative')` on the `common` namespace). Server component: no hooks. */
import { fill } from '@/components/figure/labels'
import { count, dateOnly, stamp } from '@/lib/fmt/fmt-v0'
import { bucket, relativeDays, type RelativeLabels } from '@/lib/fmt/relative'
import { isIsoDate } from '@/domain/clock/types'

export type { RelativeLabels }

export function Relative({ iso, now, labels, className }: { iso: string; now: string; labels: RelativeLabels; className?: string }) {
  const { key, value } = bucket(relativeDays(iso, now))
  return (
    <time dateTime={iso} title={isIsoDate(iso) ? dateOnly(iso) : stamp(iso)} data-relative={key} className={className}>
      {fill(labels[key], { value: count(value) })}
    </time>
  )
}
