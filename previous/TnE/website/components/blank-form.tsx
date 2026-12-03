/* The hero. BUILD.md §9.2 and doc 14 §2 W4.

   Four rows the visitor tries to answer and cannot. Diagnosis before claim: a page that
   opens with a claim is forgotten; a page that opens by making the reader fail is not.
   site-plan-v2 §2 lists this under "what survives untouched".

   THIS IS THE SIGNATURE MOMENT, and it always was — it was simply rendered at 13.5px. At
   display scale, in a bitmap terminal face, with a block cursor failing through each row on
   steps(1), it is the thing a reader screenshots. The first pass had the right idea at the
   wrong size, which is the whole story of this redesign.

   These are NOT real inputs. The cursor and the verdict are both server-rendered in their
   FINAL state; public/motion.js animates away from it. No JS, no hiding — the argument is
   in the HTML either way, which is the defect that made the prototype's central sentence
   invisible without JavaScript. */

const ROWS = [
  { n: '1', label: 'Committed AI spend, all providers', blank: '$ ______' },
  { n: '2', label: 'Expiry date of the nearest tranche', blank: '______' },
  { n: '3', label: 'Projected consumption against it', blank: '$ ______' },
  { n: '4', label: 'Projected stranded value, and the date it dies', blank: '$ ______ / ______' },
]

export function BlankForm() {
  return (
    <div
      className="border-t border-[var(--color-line)]"
      aria-label="Four unanswered questions"
      data-blank-form
    >
      {ROWS.map((r, i) => (
        <div
          key={r.n}
          data-row={i}
          className="grid grid-cols-[clamp(34px,4vw,64px)_1fr_auto] items-baseline gap-x-[clamp(12px,2.5vw,32px)] gap-y-2 border-b border-[var(--color-hair)] py-[clamp(16px,2.4vw,30px)] max-[760px]:grid-cols-[clamp(30px,7vw,44px)_1fr] max-[760px]:gap-y-3"
        >
          {/* lint-copy-allow: row ordinals, not figures. The four blank lines are the
              hero's structure (doc 14 §2 W4) and the digits label them. */}
          <span className="font-[family-name:var(--font-display)] text-[clamp(18px,2.4vw,30px)] leading-none text-[var(--color-accent)]">
            {r.n}
          </span>
          <span className="min-w-0 font-[family-name:var(--font-data)] text-[clamp(13px,1.5vw,19px)] leading-[1.4] text-[var(--color-fg)]">
            {r.label}
          </span>
          <span
            className="whitespace-nowrap font-[family-name:var(--font-display)] text-[clamp(16px,2.2vw,28px)] leading-none tracking-[0.04em] text-[var(--color-mut)] max-[760px]:col-span-2 max-[760px]:col-start-2"
            data-blank
          >
            {r.blank}
            <span className="cursor" data-cursor aria-hidden="true" />
          </span>
        </div>
      ))}
    </div>
  )
}
