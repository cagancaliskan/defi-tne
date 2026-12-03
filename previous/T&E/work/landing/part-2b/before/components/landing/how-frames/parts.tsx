/* The small pieces the four rebuilt product screens share (Round 4 · landing part 2, lane L-FRAMES, 17 Oct 2026).

   "How a transfer works" shows each step beside the product's own screen, rebuilt in HTML inside the dark frame
   L-HOW draws (a `bg-card` fill, a top bar with the screen's name, aria-hidden). A screen here is a PICTURE of the
   product, never the product: nothing is a control. So every piece below is a plain element:

     · <FrameScreen>   the screen's root: the frame's content box (its own padding, the card's ink, a container
                       query root), `data-landing-frame` = the step, `aria-hidden` (the step rows beside it already
                       say the words, and an aria-hidden subtree is not prose for landing.spec (f)), the "Sample"
                       footnote at its foot (`landing.tiles.sample`, the hero tiles' <SampleLabel>);
     · <Facts>         label / value rows, as the product's fact list draws them (components/app/key-value-list.tsx):
                       a muted label, the fact in foreground, and a neutral `divide-y` hairline BETWEEN rows — never
                       a box round them;
     · <Field>         a text field as a picture: its label over a muted FILL with the value as text (no input, no
                       border — the stock Input's edge is a control's, and this is not a control);
     · <Tick>          the act's tick, ticked: a small solid `bg-primary` square (a chosen value is the solid fill,
                       CLAUDE.md checklist) and the product's own sentence;
     · <FakeButton>    a `<span data-landing-fake-button>`, styled like the filled Button (bg-primary, h-9, rounded-lg,
                       px-4) and aria-hidden — NO `data-slot`, so e2e (d) still counts ONE filled button in <main>
                       (the hero's) and (f) counts no button here;
     · <StateWord>     the state the press leads to, as a plain word on the light neutral FILL (`bg-accent-ui`, as the
                       hero's ticket tile draws it). Never a <StateChip>, never `[data-state-chip]`. Its code travels
                       in `data-landing-frame-state`, NOT `data-landing-state`: in this section `[data-landing-state]`
                       is the step's gloss, one per `[data-landing-step]` (landing.spec (f)), and a frame never adds a
                       second;
     · <Act>           the press and its result on one line: the fake button, an arrow, the state word;
     · <Data>, <Units>, <PerUnitPrice>  every figure inside `[data-landing-data]` (landing-truth (b), e2e landing (c)):
                       units through <Rate> with the unit's own name beside them (the house idiom of
                       components/market/rfq-form.tsx), money through <Money> in the settlement currency at the
                       sample's precision.

   No border, ring, outline or shadow anywhere (the frame is told from the stage by its fill alone); type roles only;
   no digit in JSX prose. Catalog searched for these pieces: see offer.tsx. */
import type { ReactNode } from 'react'

import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import type { Currency } from '@/lib/fmt/fmt-v0'
import { quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { cn } from '@/lib/utils'

import { SampleLabel } from '../hero-tiles/sample-label'

/** The four screens, in the order of the steps (`landing.how.frames.<key>`). */
export const HOW_FRAMES = ['offer', 'buy', 'consent', 'paid'] as const
export type HowFrameKey = (typeof HOW_FRAMES)[number]
export type FrameProps = { locale: 'en' | 'tr' }

/** The screen's content box: its own padding inside L-HOW's frame, the card's ink, a container root. It fills the
 *  frame's cell (`h-full`) and keeps "Sample" at the foot, so the four screens stacked in one grid cell end alike. */
export const FRAME_ROOT = '@container flex h-full w-full min-w-0 flex-col gap-5 p-5 text-card-foreground md:p-6'

export function FrameScreen({ frame, sample, children }: { frame: HowFrameKey; sample: string; children: ReactNode }) {
  return (
    <div data-landing-frame={frame} aria-hidden="true" className={FRAME_ROOT}>
      {children}
      <div className="mt-auto">
        <SampleLabel label={sample} />
      </div>
    </div>
  )
}

/** A figure's home: every digit on the landing sits inside one. */
export function Data({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span data-landing-data="" className={className}>
      {children}
    </span>
  )
}

/** Units with the unit's own name beside them (`100 PTU-month`); a USD-counted unit carries none. */
export function Units({ units, unitLabel, className }: { units: string; unitLabel: string; className?: string }) {
  return (
    <span className={className}>
      <Data>
        <Rate v={units} unit={quantityUnit(unitLabel)} decimals={quantityDecimals(unitLabel)} />
      </Data>
      {unitLabel !== 'USD' ? <span className="text-muted-foreground"> {unitLabel}</span> : null}
    </span>
  )
}

/** An amount of money, alone in its data span. */
export function Amount({ v, currency, decimals, className }: { v: string; currency: Currency; decimals: number; className?: string }) {
  return (
    <Data className={className}>
      <Money v={v} currency={currency} decimals={decimals} />
    </Data>
  )
}

/** A price with its "per <unit>" word after it (`$118.00 per PTU-month`). */
export function PerUnitPrice({ v, currency, decimals, perUnit }: { v: string; currency: Currency; decimals: number; perUnit: string | null }) {
  return (
    <span>
      <Amount v={v} currency={currency} decimals={decimals} />
      {perUnit !== null ? <span className="text-muted-foreground"> {perUnit}</span> : null}
    </span>
  )
}

export type Fact = { key: string; label: string; value: ReactNode; strong?: boolean }

/** Fact rows: the label muted at the left, the fact at the right, a neutral hairline between rows only. */
export function Facts({ rows }: { rows: readonly Fact[] }) {
  return (
    <dl className="m-0 flex flex-col divide-y divide-border">
      {rows.map((r) => (
        <div key={r.key} data-landing-frame-fact={r.key} className="flex min-w-0 items-baseline justify-between gap-4 py-2">
          <dt className="text-footnote text-muted-foreground">{r.label}</dt>
          <dd className={cn('m-0 min-w-0 text-right', r.strong ? 'text-headline font-medium' : 'text-body')}>{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** A text field as a picture: the label, then the value on a muted fill. */
export function Field({ name, label, children }: { name: string; label: string; children: ReactNode }) {
  return (
    <div data-landing-frame-field={name} className="flex min-w-0 flex-col gap-1.5">
      <span className="text-footnote text-muted-foreground">{label}</span>
      <span className="flex h-9 min-w-0 items-center rounded-lg bg-muted px-3 text-body">{children}</span>
    </div>
  )
}

/** The act's tick, ticked: a solid square with a check, then the product's own sentence. */
export function Tick({ children }: { children: ReactNode }) {
  return (
    <p data-landing-frame-tick="" className="m-0 flex items-start gap-2.5 text-footnote">
      <span className="mt-px inline-flex size-4 shrink-0 items-center justify-center rounded-sm bg-primary text-caption text-primary-foreground">✓</span>
      <span className="min-w-0">{children}</span>
    </p>
  )
}

/** A filled Button, drawn: a span, never a control, with no `data-slot`. */
export function FakeButton({ children }: { children: ReactNode }) {
  return (
    <span
      data-landing-fake-button=""
      aria-hidden="true"
      className="inline-flex h-9 w-fit shrink-0 items-center justify-center rounded-lg bg-primary px-4 text-body font-medium whitespace-nowrap text-primary-foreground"
    >
      {children}
    </span>
  )
}

/** A state as a plain word on the light neutral fill; the code in `data-landing-frame-state`. */
export function StateWord({ code, children }: { code: string; children: ReactNode }) {
  return (
    <span data-landing-frame-state={code} className="w-fit rounded-md bg-accent-ui px-2 py-0.5 text-footnote text-accent-ui-foreground">
      {children}
    </span>
  )
}

/** The press and what it leads to: the button, an arrow, the state word (and anything said after it). */
export function Act({ button, state, after }: { button: ReactNode; state: ReactNode; after?: ReactNode }) {
  return (
    <div data-landing-frame-act="" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {button}
      <span className="text-footnote text-muted-foreground">→</span>
      {state}
      {after}
    </div>
  )
}
