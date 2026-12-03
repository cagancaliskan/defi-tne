/* The small pieces the four rebuilt product screens share (Round 4 · landing part 2, lane L-FRAMES, 17 Oct 2026;
   recomposed in part 2b, lane L-FRAMES-2, 17 Oct 2026).

   "How a transfer works" shows each step beside the product's own screen, rebuilt in HTML inside the dark frame
   L-HOW draws (a `bg-card` fill, a top bar with the screen's name at the left and the "Sample" word at the right,
   aria-hidden). A screen here is a PICTURE of the product, never the product: nothing is a control.

   PART 2B (the founder, 17 Oct 2026, on part 2's frames: "this simplicity is perfect but they are too small and too
   bad whitespace usage. enhance it"). The same four screens, the same words and figures, recomposed to FILL the frame:
   every screen is one flex column — the FOCAL block at the top (a label, then the screen's one figure at display
   presence), then the FOOT, which takes the rest of the height (`flex-1 justify-between`): the supporting rows right
   under the figure and, last, the action row pinned to the bottom (the press,
   an arrow, the state it leads to). When L-HOW's frame is taller than the screen (the pinned tree gives the frame the
   height the stage allows), the room opens between the figure and the rows: the figure keeps the top, the rows and
   the press keep the foot, and the four screens stacked in one grid cell keep their figure and their press in the
   same place as they cross-fade. Below `md` the frame has its natural height and the same column reads top to bottom.

     · <FrameScreen>   the screen's root: the frame's content box (`p-5`, `md:p-6`, `lg:p-8`; the card's ink; a
                       container query root), `data-landing-frame` = the step, `aria-hidden` (the step rows beside it
                       already say the words, and an aria-hidden subtree is not prose for landing.spec (f)); its two
                       blocks are `[data-landing-frame-focal]` and `[data-landing-frame-foot]`. The "Sample" word is
                       the frame's (L-HOW's top bar), once a frame — no longer once a screen;
     · <Focal>         the label (`text-body`, muted), then the FOCAL FIGURE (`[data-landing-frame-figure]`) at
                       display presence, weight 500, its unit words beside it at `text-headline` muted, and an
                       optional line under it at `text-headline` muted. THE SIZE IS THE LANDING'S EXCEPTION, as the
                       h1 and the h2 (components/landing/lit-letters.tsx `litSize`, how-scene.tsx `howTitleSize`): an
                       inline clamp, `FOCAL_SIZE`, never a `text-[Npx]` class. The house's `text-display` (24/30) is
                       too small for the ask. It reads the FRAME's width, not the window's (`cqi`, the screen root is
                       the container): 28 px in a phone's frame to 40 px in the 720 px frame (PART 9, 18 Oct 2026:
                       33 to 52 before — the founder, at 1728 × 975: "the main texts and titles are fucking small but
                       examples and logos and etc. are fucking big". The example's one figure now sits a step under
                       the section's words — the step name at 24.6 px, the h2 at 72 — instead of outranking them;
                       app/globals.css THE LANDING EDITORIAL SCALE);
     · <Facts>         label / value rows at `text-body`, as the product's fact list draws them (components/app/
                       key-value-list.tsx): a muted label, the fact in foreground, a neutral `divide-y` hairline
                       BETWEEN rows — never a box round them — and a 14 px rhythm (`py-3.5`). A row the product asks
                       the reader to fill carries `data-landing-frame-field` too (Buy's "Pay with");
     · <Tick>          the act's tick, ticked: a small solid `bg-primary` square (a chosen value is the solid fill,
                       CLAUDE.md checklist) and the product's own sentence;
     · <FakeButton>    a `<span data-landing-fake-button>`, drawn at the stock Button's `h-11` with `text-body`
                       (bg-primary, rounded-lg, px-5) and aria-hidden — NO `data-slot`, so e2e (d) still counts ONE
                       filled button in <main> (the hero's) and (f) counts no button here;
     · <StateWord>     the state the press leads to, as a plain word on the light neutral FILL (`bg-accent-ui
                       rounded-md px-3 py-1.5 text-body`). Never a <StateChip>, never `[data-state-chip]`. Its code
                       travels in `data-landing-frame-state`, NOT `data-landing-state`: in this section
                       `[data-landing-state]` is the step's gloss, one per `[data-landing-step]` (landing.spec (f)),
                       and a frame never adds a second;
     · <Act>           the action row: the fake button, an arrow, the state word;
     · <Progress>      the transfer's path as four lines (Money's foot): a small filled dot (`size-2 rounded-full`,
                       the house marker) and the state's gloss each, the earlier ones muted, the last one in
                       foreground and on the light fill — fills only, no line between the dots;
     · <Data>, <Units>, <Amount>  every figure inside `[data-landing-data]` (landing-truth (b), e2e landing (c)):
                       units through <Rate> with the unit's own name beside them (the house idiom of
                       components/market/rfq-form.tsx), money through <Money> in the settlement currency at the
                       sample's precision.

   No border, ring, outline or shadow anywhere (the frame is told from the stage by its fill alone); type roles only
   but for the focal figure's documented clamp; no digit in JSX prose. Catalog searched for these pieces: see
   offer.tsx (part 2's searches and part 2b's).

   PART 3 (Round 4 · landing part 3, lane L3-WHO, 17 Oct 2026): "Who it is for" draws three more screens with the same
   pieces (components/landing/who-frames/*, one a reader: people, teams, providers), on the LIGHT page inside a
   `bg-muted` panel where these sit inside the how section's dark `bg-card` frame — the ink here is the theme's own, so
   every piece reads on either ground. Three small widenings, each optional, so the four how screens are unchanged:
   <FrameScreen> takes a who screen's key too (`WHO_FRAMES`); <Focal>'s label may be left out (the sign-up screen's
   focal line is its question, drawn at `FOCAL_SIZE`, with no label over it); <Act>'s state may be left out (the
   sign-up's press leads to nothing on offer yet, so no arrow and no state word follow it).

   PART 3B (Round 4 · landing part 3b, lane L3B-WHO, 17 Oct 2026; docs/ui-rules.md §5 "part 3b records"): the founder
   found the three who rows alike, so each reader now has its own shape (a phone, a desk, a letter) and its own small
   animation. Two more optional widenings, the how screens' markup unchanged: <FakeButton block> spans its container
   (`w-full` — the phone's press, docked full width at the screen's foot, as a phone form draws its submit); <Progress
   stagger> gives each line its index as `--i` (0, 1, 2 …), which app/globals.css reads to light the desk's path one
   line after another. */
import type { CSSProperties, ReactNode } from 'react'

import { Money } from '@/components/figure/money'
import { Rate } from '@/components/figure/rate'
import type { Currency } from '@/lib/fmt/fmt-v0'
import { quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { cn } from '@/lib/utils'

/** The four screens, in the order of the steps (`landing.how.frames.<key>`). */
export const HOW_FRAMES = ['offer', 'buy', 'consent', 'paid'] as const
export type HowFrameKey = (typeof HOW_FRAMES)[number]
/** The three screens of "Who it is for" (part 3, components/landing/who-frames/*), in the founder's order. */
export const WHO_FRAMES = ['people', 'teams', 'providers'] as const
export type WhoFrameKey = (typeof WHO_FRAMES)[number]
export type FrameProps = { locale: 'en' | 'tr' }

/** The screen's content box: its own padding inside L-HOW's frame, the card's ink, a container root. It fills the
 *  frame's cell (`h-full`), so the foot sits at the frame's foot whatever height L-HOW gives the cell. */
export const FRAME_ROOT = '@container flex h-full w-full min-w-0 flex-col p-5 text-card-foreground md:p-6 lg:p-8'

/** The focal figure's size — the landing's display exception (see the header): 1.75rem in a phone's frame, 2.5rem in
 *  the widest, scaled on the frame's own width (part 9: a step under the section's words; 2rem to 3.25rem before). In
 *  the 720 px frame (pinned from `xl`; the static tree's from 768 wide, the founder's 1000 × 540 pane included) the
 *  content box is 656–672 px and 0.9rem + 4.4cqi 43–44 px, so the cap holds: 40 px (52 before); about 33.5 px in the
 *  pinned frame between `md` and `xl` (484–496 px wide at 1000–1024; 39.5 before); 28.4 in a 358 px phone frame (33). */
export const FOCAL_SIZE = 'clamp(1.75rem, 0.9rem + 4.4cqi, 2.5rem)'
const FOCAL_STYLE: CSSProperties = { fontSize: FOCAL_SIZE, lineHeight: 1.08 }

export function FrameScreen({ frame, focal, foot }: { frame: HowFrameKey | WhoFrameKey; focal: ReactNode; foot: ReactNode }) {
  return (
    <div data-landing-frame={frame} aria-hidden="true" className={FRAME_ROOT}>
      <div data-landing-frame-focal="" className="flex min-w-0 flex-col gap-2">
        {focal}
      </div>
      <div data-landing-frame-foot="" className="flex min-w-0 flex-1 flex-col justify-between gap-6 pt-8 md:gap-8">
        {foot}
      </div>
    </div>
  )
}

/** The focal block: the label, the figure at display presence (its unit words beside it), a line under it. The label
 *  may be left out (part 3: the sign-up's question is its own focal line). */
export function Focal({ label, figure, unit, under }: { label?: string; figure: ReactNode; unit?: ReactNode; under?: ReactNode }) {
  return (
    <>
      {label !== undefined ? <span className="text-body text-muted-foreground">{label}</span> : null}
      <p data-landing-frame-figure="" className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 font-medium" style={FOCAL_STYLE}>
        {figure}
        {unit !== undefined ? <span className="text-headline font-normal text-muted-foreground">{unit}</span> : null}
      </p>
      {under !== undefined ? <span className="text-headline text-muted-foreground">{under}</span> : null}
    </>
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

export type Fact = { key: string; label: string; value: ReactNode; field?: boolean }

/** Fact rows: the label muted at the left, the fact at the right, a neutral hairline between rows only. */
export function Facts({ rows }: { rows: readonly Fact[] }) {
  return (
    <dl className="m-0 flex flex-col divide-y divide-border">
      {rows.map((r) => (
        <div
          key={r.key}
          data-landing-frame-fact={r.key}
          data-landing-frame-field={r.field ? r.key : undefined}
          className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3.5 text-body first:pt-0 last:pb-0"
        >
          <dt className="text-muted-foreground">{r.label}</dt>
          <dd className="m-0 min-w-0 text-right">{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** The act's tick, ticked: a solid square with a check, then the product's own sentence. */
export function Tick({ children }: { children: ReactNode }) {
  return (
    <p data-landing-frame-tick="" className="m-0 flex items-start gap-3 text-body">
      <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-sm bg-primary text-footnote text-primary-foreground">✓</span>
      <span className="min-w-0">{children}</span>
    </p>
  )
}

/** A filled Button, drawn at the stock Button's height: a span, never a control, with no `data-slot`. `block` spans
 *  its container (part 3b: the phone's full-width press). */
export function FakeButton({ children, block = false }: { children: ReactNode; block?: boolean }) {
  return (
    <span
      data-landing-fake-button=""
      aria-hidden="true"
      className={cn(
        'inline-flex h-11 shrink-0 items-center justify-center rounded-lg bg-[color-mix(in_oklch,var(--foreground)_8%,transparent)] px-5 text-body font-medium whitespace-nowrap text-foreground',
        block ? 'w-full' : 'w-fit',
      )}
    >
      {children}
    </span>
  )
}

/** A state as a plain word on the light neutral fill; the code in `data-landing-frame-state`. */
export function StateWord({ code, children, className }: { code: string; children: ReactNode; className?: string }) {
  return (
    <span data-landing-frame-state={code} className={cn('w-fit rounded-md bg-accent-ui px-3 py-1.5 text-body text-accent-ui-foreground', className)}>
      {children}
    </span>
  )
}

/** The action row: the press and what it leads to — the button, an arrow, the state word. With no state (part 3: the
 *  sign-up's Request access), the press alone. */
export function Act({ button, state }: { button: ReactNode; state?: ReactNode }) {
  return (
    <div data-landing-frame-act="" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {button}
      {state !== undefined ? (
        <>
          <span className="text-body text-muted-foreground">→</span>
          {state}
        </>
      ) : null}
    </div>
  )
}

export type ProgressStep = { code: string; gloss: string }

/** The transfer's path, one line a state: a small filled dot and the gloss; the last line is where it stands — in
 *  foreground, on the light fill (its code in `data-landing-frame-state`), the earlier ones muted. No line between.
 *  `stagger` (part 3b) puts each line's index in `--i`, for the desk's one-line-after-another entrance.
 *  Each line sits at the fact rows' rhythm (`py-3.5`, the first and last flush), so the path fills the height the
 *  tallest screen (Buy, four rows and a press) gives every frame instead of leaving a hole above it.
 *  `across` (part 8c, 18 Oct 2026 — the founder, of the desk: "the space usage here is also terrible"): from `md` the
 *  path runs LEFT TO RIGHT across its container — one column a state (`md:grid-cols-3`), the words at the title role,
 *  the dot a little larger and the state's fill a little taller to match — so a wide desk reads as a timeline; below
 *  `md`, and everywhere without the prop, the lines stack as before. The four how screens never pass it. */
export function Progress({ steps, stagger = false, across = false }: { steps: readonly ProgressStep[]; stagger?: boolean; across?: boolean }) {
  return (
    <ol data-landing-frame-progress="" data-landing-frame-progress-across={across ? '' : undefined} className={cn('m-0 flex list-none flex-col p-0', across && 'md:grid md:grid-cols-3 md:gap-x-6')}>
      {steps.map((s, i) => {
        const last = i === steps.length - 1
        return (
          <li
            key={s.code}
            data-landing-frame-progress-step={s.code}
            className={cn('flex min-w-0 items-center gap-3 py-3.5 text-body first:pt-0 last:pb-0', across && 'md:gap-4 md:py-0 md:text-title', last ? 'text-foreground' : 'text-muted-foreground')}
            style={stagger ? ({ '--i': i } as CSSProperties) : undefined}
          >
            <span className={cn('size-2 shrink-0 rounded-full', across && 'md:size-2.5', last ? 'bg-foreground' : 'bg-muted-foreground')} />
            {last ? (
              <StateWord code={s.code} className={across ? 'md:px-4 md:py-2 md:text-title' : undefined}>
                {s.gloss}
              </StateWord>
            ) : (
              <span>{s.gloss}</span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
