/* <Stepper> — URL-addressable steps. Each step is a route; the current one comes from the
   URL, so a refresh, a shared link and the browser's back button all land on a real step,
   and each step's form is its own Server Action.
   Sourced from 21st.dev: sean0205/stepper (id 3734) inspected — its tablist/roving-focus
   pattern is state-in-context and not URL-addressable, so the structure (nav of triggers
   + separators + panel) is kept and the mechanics replaced: triggers are links; a step
   beyond the furthest completed one is not navigable. De-branded: 2px radius, no rings
   beyond focus, no animation. Searched again for the inline tracker (25 Sep 2026, W2-L4):
   3733, 772, 29815, 24864, 6095, 19143, 28558 — numbered circles, check glyphs, coloured
   progress lines, accordions; none is one line of words (docs/ui-rules.md §5).

   Three variants.

     `rail` (default) — the vertical rail beside a panel: the onboarding frame, a register
       source, the dev gallery. Each step shows its number and "Step n · state" in words.

     `inline` (W2 AM-W2-7, DESIGN-DIRECTION T4 — Sell's three screens) — ONE line of words
       under the h1, 13/500: the current step is the `--accent-ui` fill (selection is a fill),
       a step the reader can go back to is a link with a neutral hover, a step ahead is muted
       and not a link. 8 px hairlines between. No numbers in boxes, no ✓, no rail, no heading
       repeating the step's name. Below 640 px it becomes "Step 2 of 3 · Price".

     `count` (W3-L3, 26 Sep 2026; w3-register.md §4.5, §6.2) — the term flow's tracker, where
       the steps are the terms of a commitment (eighteen of them) and a row of eighteen words
       would be the whole screen. ONE line of words at every width, 13/500: the step and what is
       left — "Committed rate · 16 terms not entered yet" — written by the caller (`line`), with
       an optional control at its end (`aside`: the "Go to a term" select), which wraps under it
       below 640 px. No numbers in boxes, no bar, no fill: the reader's place is the words.

   Props
     steps     { key, label, href }[] in order
     current   the key from the URL
     completed the keys already saved (from the server)
     reachable the keys the reader may open now (inline: the only links; rail: overrides the
               "completed or first upcoming" rule when given)
     labels    { step: 'Step {n}', of?: 'of {total}', nav?: the nav's name, completed, current, upcoming }
     line      count: the one line, already in words
     aside     count: the control at the line's end
     children  the current step's panel

   Server component. */
import type { ReactNode } from 'react'
import { Link } from '@/i18n/navigation'
import { count } from '@/lib/fmt/fmt-v0'
import { fill } from '@/components/figure/labels'

export type Step = { key: string; label: string; href: string }

type StepperLabels = { step: string; of?: string; nav?: string; completed: string; current: string; upcoming: string }

export function Stepper({
  steps,
  current,
  completed,
  reachable,
  labels,
  variant = 'rail',
  line,
  aside,
  children,
}: {
  steps: Step[]
  current: string
  completed: ReadonlySet<string>
  reachable?: ReadonlySet<string>
  labels: StepperLabels
  variant?: 'rail' | 'inline' | 'count'
  line?: string
  aside?: ReactNode
  children: ReactNode
}) {
  if (variant === 'count') return <CountStepper label={steps.find((s) => s.key === current)?.label} line={line} aside={aside} nav={labels.nav}>{children}</CountStepper>
  if (variant === 'inline') return <InlineStepper steps={steps} current={current} reachable={reachable ?? completed} labels={labels}>{children}</InlineStepper>
  const idx = steps.findIndex((s) => s.key === current)
  const firstUpcoming = steps.findIndex((s) => s.key !== current && !completed.has(s.key))
  return (
    <div data-slot="stepper" className="grid gap-6 md:grid-cols-[220px_1fr]">
      <nav aria-label={labels.nav ?? 'steps'} className="flex flex-col">
        <ol className="m-0 list-none p-0">
          {/* The FIRST not-yet-started step is navigable too.

              It used to be that only a current or completed step was a link, and everything
              ahead rendered as an `aria-disabled` span. That is right for a progress bar and
              wrong for a rail that is the only navigation on the page: when nothing else
              advanced the reader, a five-step flow had no step two. Each step saves on its
              own and in any order, so walking one ahead is not a state the product cannot
              handle — it is what "this can be left and picked up later" already promised. */}
          {steps.map((s, i) => {
            const state = s.key === current ? 'current' : completed.has(s.key) ? 'completed' : 'upcoming'
            const navigable = reachable ? reachable.has(s.key) || state === 'current' : state !== 'upcoming' || i === firstUpcoming
            const inner = (
              <>
                <span
                  aria-hidden
                  className={`r inline-flex size-5 shrink-0 items-center justify-center border text-caption tabular-nums ${
                    state === 'completed'
                      ? 'border-border text-foreground'
                      : state === 'current'
                        ? 'border-primary bg-primary text-background'
                        : 'border-border text-muted-foreground'
                  }`}
                >
                  {/* The step's number in every state — never a ✓ (no status glyphs, DESIGN-
                      DIRECTION §6). "Completed" is the word on the line beside it. */}
                  {count(i + 1)}
                </span>
                <span className="flex flex-col">
                  <span className={`text-footnote ${state === 'upcoming' ? 'text-muted-foreground' : 'text-foreground'}`}>{s.label}</span>
                  <span className="text-caption text-muted-foreground">
                    {fill(labels.step, { n: count(i + 1) })} · {state === 'completed' ? labels.completed : state === 'current' ? labels.current : labels.upcoming}
                  </span>
                </span>
              </>
            )
            return (
              <li key={s.key} data-state={state} className="relative flex gap-3 pb-4">
                {i < steps.length - 1 && (
                  <span aria-hidden className="absolute top-6 left-[9px] h-[calc(100%-1.5rem)] w-px bg-border" />
                )}
                {navigable ? (
                  <Link
                    href={s.href}
                    aria-current={state === 'current' ? 'step' : undefined}
                    className="plain r -mx-1.5 -my-1 flex gap-3 px-1.5 py-1 transition-colors hover:bg-accent"
                  >
                    {inner}
                  </Link>
                ) : (
                  <span aria-disabled="true" className="flex gap-3">
                    {inner}
                  </span>
                )}
              </li>
            )
          })}
        </ol>
      </nav>
      <section data-slot="stepper-panel" aria-labelledby={`step-${current}`} className="min-w-0">
        <h2 id={`step-${current}`} className="mb-3">
          {fill(labels.step, { n: count(idx + 1) })} · {steps[idx]?.label}
        </h2>
        {children}
      </section>
    </div>
  )
}

function InlineStepper({ steps, current, reachable, labels, children }: { steps: Step[]; current: string; reachable: ReadonlySet<string>; labels: StepperLabels; children: ReactNode }) {
  const idx = steps.findIndex((s) => s.key === current)
  const short = `${fill(labels.step, { n: count(idx + 1) })}${labels.of ? ` ${fill(labels.of, { total: count(steps.length) })}` : ''} · ${steps[idx]?.label ?? ''}`
  return (
    <div data-slot="stepper" data-variant="inline" className="flex min-w-0 flex-col gap-6">
      <nav aria-label={labels.nav ?? 'steps'}>
        <ol className="m-0 flex list-none flex-wrap items-center p-0 max-sm:hidden">
          {steps.map((s, i) => {
            const state = s.key === current ? 'current' : reachable.has(s.key) ? 'completed' : 'upcoming'
            const base = 'inline-flex h-7 items-center rounded-md px-2.5 text-footnote font-medium'
            return (
              <li key={s.key} data-state={state} className="flex items-center">
                {i > 0 ? <span aria-hidden className="mx-1 h-px w-2 shrink-0 bg-border" /> : null}
                {state === 'current' ? (
                  <span aria-current="step" className={`${base} bg-accent-ui text-accent-ui-foreground`}>
                    {s.label}
                  </span>
                ) : state === 'completed' ? (
                  <Link href={s.href} className={`plain ${base} text-foreground transition-colors hover:bg-muted`}>
                    {s.label}
                  </Link>
                ) : (
                  <span aria-disabled="true" className={`${base} text-muted-foreground`}>
                    {s.label}
                  </span>
                )}
              </li>
            )
          })}
        </ol>
        <p className="m-0 text-footnote font-medium sm:hidden" data-stepper-short>
          {short}
        </p>
      </nav>
      <section data-slot="stepper-panel" aria-label={steps[idx]?.label} className="min-w-0">
        {children}
      </section>
    </div>
  )
}

function CountStepper({ label, line, aside, nav, children }: { label?: string; line?: string; aside?: ReactNode; nav?: string; children: ReactNode }) {
  return (
    <div data-slot="stepper" data-variant="count" className="flex min-w-0 flex-col gap-6">
      <nav aria-label={nav ?? 'steps'} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="m-0 min-w-0 text-footnote font-medium" data-stepper-count>
          {line ?? label}
        </p>
        {aside}
      </nav>
      <section data-slot="stepper-panel" aria-label={label} className="min-w-0">
        {children}
      </section>
    </div>
  )
}
