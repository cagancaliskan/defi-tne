/* <ValidationReport> — checks 1–10 of 16 §5.3, in order, each with its level and result.
   "Validation — the gate, not a warning": a hard failure is rendered as the refusal it is,
   a soft one as a note, and the detail string is the loader's own (identifiers and counts,
   never a value from the file). Server component.

   Plain text since the quiet pass (Wave 1, 24 Sep 2026): the check number and the loader's
   detail were <code>, which set a sentence in a typewriter face.

   Unboxed since Round 4 · Part 1 (lane Y): the `.pnl` box and its header bar are retired (§1.3) —
   a heading, then rows that carry their own rules, on the page's x. */
import { StateChip } from '@/components/figure/state-chip'

export type CheckRow = { n: number; name: string; level: 'hard' | 'soft'; passed: boolean; detail: string }

export function ValidationReport({
  checks,
  labels,
}: {
  checks: CheckRow[]
  labels: { heading: string; pass: string; fail: string; hard: string; soft: string; names: Record<string, string> }
}) {
  return (
    <div>
      <p className="label mb-2">{labels.heading}</p>
      <ol className="m-0 list-none p-0">
        {[...checks].sort((a, b) => a.n - b.n).map((c) => (
          <li key={c.n} data-check={c.n} data-passed={c.passed} className="grid grid-cols-[40px_1fr] gap-2 border-b border-border px-0 py-2 last:border-0">
            <span className="text-muted-foreground tabular-nums">{`#${c.n}`}</span>
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-footnote">{labels.names[String(c.n)] ?? c.name}</span>
                <StateChip code={c.level} gloss={c.level === 'hard' ? labels.hard : labels.soft} />
                <StateChip code={c.passed ? 'pass' : 'fail'} gloss={c.passed ? labels.pass : labels.fail} tone={c.passed ? 'done' : c.level === 'hard' ? 'refused' : 'neutral'} />
              </div>
              <span className="mt-1 block break-words text-caption text-muted-foreground">{c.detail}</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
