'use client'

/* <HowScene> — "How a transfer works" (the landing rebuild, part 2, 17 Oct 2026, lane L-HOW). The founder's choice:
   "openhome's SDK-section idea with our subject: a dark band, a big letter-reveal headline, and the four steps
   (offer → Buy → the provider signs → paid) shown with the product's own screens rebuilt in HTML inside a dark frame
   that changes state as you scroll — pinned, scrubbed, reversible." The first section after the hero, so the page is
   one dark surface from the top through this section.

   THE DATA CONTRACT is the old section's (components/landing/how-it-works.tsx, retired with its <StepStack> and the
   catalog's `danielpetho/stacking-cards` #25275): `id="how"`, `data-landing-section="how"`, four `[data-landing-step]`
   (offer, buy, consent, delivered), each naming the state the reader will meet as ONE word — the gloss of
   `listing.listed`, `slice.matched`, `slice.consented`, `slice.settled` (messages/<locale>/states.json), in
   `[data-landing-state=<code>]`, never a chip — the step's number as the CSS counter (generated content, never a digit
   in the DOM), and the outline Request access on step four only (`data-landing-cta="request-access-outline"`,
   44 px, the control radius, routes.auth.signup). The words are the approved `landing.how.*`.

     · THE PINNED TREE (from `md`, motion allowed). The section is a TRACK `h-[400svh]` holding ONE sticky stage
       (`sticky top-0 h-svh`, never `fixed`). components/landing/use-section-progress.ts writes `--p` (the share of
       the track scrolled, clamped, no curve — see the hook) and `data-landing-how-step` 0 … 3 on the section (the
       quarters of `--p`). The stage is two columns (max-w-7xl, px-6, gap-12): LEFT the words — the h2 (<LitLetters
       trigger="view">: unlit until the block is reached, then the shuffled glow-to-solid run) and the four rows;
       RIGHT the FRAME — a dark product frame (`rounded-xl bg-card`, a fill: no border, ring or shadow), 600–720 px
       from `xl` (part 2b; 560–640 before), a top bar naming the screen in plain words at the left and the "Sample"
       word at the right, and the four rebuilt screens stacked in one grid cell. PART 2B (the founder, 17 Oct 2026:
       the screens were "too small and too bad whitespace usage"): the cell takes the height the stage allows — its
       minimum height, `SCREENS_HEIGHT`, is the stage's height under its top padding less the bar and the stage's foot
       (82svh − 6rem), capped at 33 rem from `md` and 35 rem from `xl` (a 720 × 600 px frame on a 1440 × 900 window);
       a screen taller than that grows the frame and is never clipped — and each screen fills it (its figure at the
       top, its rows and its press at the foot, components/landing/how-frames/parts.tsx).
       Everything that changes is app/globals.css's `.landing-how` block, keyed on the step: the ACTIVE row is raised
       (the light location fill `--accent-ui`, rounded-lg, px-4 py-3) and its line open (`grid-template-rows` 0fr →
       1fr, 0.4 s); the others show the title and the state word only; the active screen is at opacity 1 / translate
       0, the others at 0 / 12 px down (0.35 s ease-out). State by fill and expansion — never a line, a border or a
       marker. Scrolled back, everything runs back. A row whose door has the keyboard's focus opens too
       (`:focus-within`), so Request access is never focused while folded away.
     · THE STATIC TREE (below `md`, at every width under reduced motion, and in a window under 560 px tall — a phone on
       its side, where the pinned stage could not hold the words and the frame): no track, nothing sticky, no `--p`:
       the h2, then each row with ITS frame right under it, in the flow; every line shown, no active row.
     · THE ENTRANCE: the stage (pinned) or each block (static) is a <LitOnView>; when it reaches 35 % of the viewport
       it gets `data-lit`, the letters light and the frame and the rows rise in (`landing-enter`, the hero's 0.6 s
       idiom). Under reduced motion none of the motion rules apply: the letters are solid, everything is simply there.
     · THE FRAMES are the page's: app/[locale]/page.tsx renders the four rebuilt screens (components/landing/
       how-frames/*, lane L-FRAMES) on the server and hands them over, like the hero's tiles. Each frame here is
       `aria-hidden` and `inert`: a picture of the product, never a control (a "button" drawn inside one is a span
       without `data-slot`). The screen's name in the top bar is `landing.how.frames.<frame>.screen` (L-FRAMES' words);
       the "Sample" word beside it (`landing.tiles.sample`, `data-landing-sample`) is the frame's, once a frame (part
       2b: it was each screen's foot).

   WITHOUT JAVASCRIPT the pinned tree is served and a <noscript> rule lays it out the static way (no track height,
   the stage in the flow, every line open, the letters and the frame solid). House code under components/landing/**
   never imports `motion`. */
import { useRef, type CSSProperties, type ReactNode } from 'react'

import { HOW_DOOR, HOW_STATE, HOW_STEP_ATTR, type HowStep } from '@/components/landing/how-steps'
import { LETTER_EM, LitLetters } from '@/components/landing/lit-letters'
import { LitOnView } from '@/components/landing/lit-on-view'
import { useSectionProgress } from '@/components/landing/use-section-progress'
import { Button } from '@/components/ui/button'
import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils'

export type HowSceneProps = {
  /** `landing.how.title` */
  title: string
  /** The four steps, in HOW_STEPS order. */
  steps: readonly HowStep[]
  /** `landing.requestAccess` */
  ctaLabel: string
  /** `landing.tiles.sample` — the frame's "Sample" word, at the right of its top bar. */
  sample: string
  /** routes.auth.signup */
  ctaHref: string
}

const REDUCE = '(prefers-reduced-motion: reduce)'
const MD = '(min-width: 768px)'
/** A pinned stage must hold the words and the frame on one screen; a window lower than this (a phone on its side,
 *  844 × 390) gets the static tree, whatever its width. */
const TALL = '(min-height: 560px)'

/** The dark island, as the hero's: the stage ground and ink on a `data-theme="dark"` section. */
const GROUND: CSSProperties = { backgroundColor: 'var(--landing-stage-0)', color: 'var(--landing-stage-1)' }

/** The h2's size: a display line for a column, 36 px on a phone to 72 px on a wide screen, and never more than lets
 *  the longest word fit a phone's line (the h1's rule, components/landing/lit-letters.tsx `litSize`). */
export function howTitleSize(text: string): string {
  const longest = Math.max(1, ...text.split(' ').map((w) => Array.from(w).length))
  return `min(clamp(2.25rem, 0.5rem + 4vw, 4.5rem), calc((100vw - 2rem) / ${longest * LETTER_EM}))`
}

/** The entrance delays (the hero's `--enter-delay` idiom): the frame with the letters, the rows a beat after. */
const ENTER = {
  frame: { '--enter-delay': '0ms' } as CSSProperties,
  rows: { '--enter-delay': '300ms' } as CSSProperties,
}

/** Without JavaScript nothing writes the step or `data-lit`: lay the track out the static way, everything solid. */
const NO_SCRIPT =
  '.landing-how{height:auto!important}.landing-how [data-landing-how-stage]{position:relative!important;height:auto!important}' +
  '.landing-how .landing-how-line{grid-template-rows:1fr!important}' +
  '.landing-how .landing-lit>span>span,.landing-how .landing-how-enter{opacity:1!important;animation:none!important}'

const ROW = 'rounded-lg px-4 py-3'
const TITLE =
  'm-0 flex items-baseline gap-3 text-headline font-medium before:text-footnote before:font-normal before:text-muted-foreground before:tabular-nums before:content-[counter(landing-step)]'
const FRAME = 'w-full min-w-0 overflow-hidden rounded-xl bg-card text-card-foreground'
/** The frame's top bar: the screen's name at the left, "Sample" at the right; its sides are the screens' own padding. */
const BAR = 'flex items-baseline justify-between gap-4 px-5 pt-4 text-footnote text-muted-foreground md:px-6 md:pt-5 lg:px-8 lg:pt-6'
/** The pinned frame's screen cell (part 2b): as tall as the stage allows below its top padding (82svh, less the bar and
 *  the stage's foot: 6rem), capped; a minimum, so a taller screen grows the frame rather than being clipped. */
const SCREENS_HEIGHT = 'md:min-h-[min(29rem,calc(82svh_-_6rem))] xl:min-h-[min(30rem,calc(82svh_-_6rem))]'

/** The frame's "Sample" word: the frame shows the frozen sample, never the live record. */
function SampleWord({ label }: { label: string }) {
  return (
    <span data-landing-sample="" className="shrink-0">
      {label}
    </span>
  )
}

/** The section's one door: the stock `secondary` Button — a fill, no border (the founder, 17 Oct 2026: "unnecessary background borders"; the outline's hairline and translucent box are gone; the page's one filled button is still the hero's) over the locale Link. */
function Door({ label, href }: { label: string; href: string }) {
  return (
    <Button asChild variant="secondary" size="lg" className="mt-3 h-11 w-fit rounded-lg px-4">
      <Link href={href} data-landing-cta="request-access-outline">
        {label}
      </Link>
    </Button>
  )
}

/** One step: the number (CSS counter) and the title, the state word, then the line (and, on step four, the door). */
function Row({ step, at, door, pinned }: { step: HowStep; at: number; door: ReactNode; pinned: boolean }) {
  const state = HOW_STATE[step.key]
  return (
    <div className={cn(ROW, pinned ? 'landing-how-row' : 'landing-how-enter')} data-landing-step={step.key} data-how-at={pinned ? at : undefined}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className={TITLE}>{step.title}</h3>
        <span data-landing-state={state.code} className="text-footnote text-muted-foreground">
          {step.gloss}
        </span>
      </div>
      {/* The line folds in the pinned tree (0fr ↔ 1fr). The fold's box has no vertical padding, so folded it is
          0 px tall; its sides and the inner foot keep the door's focus ring inside it. */}
      <div className={cn(pinned && 'landing-how-line')} data-landing-how-line="">
        <div className={cn('-mx-1 px-1', pinned && 'min-h-0 overflow-hidden')}>
          <div className="pb-1">
            <p className="m-0 pt-2 text-body text-muted-foreground">{step.line}</p>
            {door}
          </div>
        </div>
      </div>
    </div>
  )
}

/** The pinned frame: one chrome, the four screens' names and the four screens each stacked in one grid cell. */
function PinnedFrame({ steps, sample }: { steps: readonly HowStep[]; sample: string }) {
  return (
    <div className={cn(FRAME, 'landing-how-enter')} style={ENTER.frame} aria-hidden="true" inert data-landing-how-frame="">
      <div className={BAR} data-landing-how-frame-bar="">
        <span className="grid min-w-0">
          {steps.map((s, i) => (
            <span key={s.key} className="landing-how-name [grid-area:1/1]" data-how-at={i}>
              {s.screen}
            </span>
          ))}
        </span>
        <SampleWord label={sample} />
      </div>
      <div className={cn('grid', SCREENS_HEIGHT)} data-landing-how-screens="">
        {steps.map((s, i) => (
          <div key={s.key} className="landing-how-screen min-w-0 [grid-area:1/1]" data-how-at={i} data-landing-how-screen={s.key}>
            {s.frame}
          </div>
        ))}
      </div>
    </div>
  )
}

/** The static frame: one screen in its own chrome, in the flow under its row. */
function SoloFrame({ step, sample }: { step: HowStep; sample: string }) {
  return (
    <div className={cn(FRAME, 'landing-how-enter mt-3 max-w-[720px]')} style={ENTER.frame} aria-hidden="true" inert data-landing-how-frame="">
      <div className={BAR} data-landing-how-frame-bar="">
        <div className="min-w-0">{step.screen}</div>
        <SampleWord label={sample} />
      </div>
      <div className="min-w-0" data-landing-how-screen={step.key}>
        {step.frame}
      </div>
    </div>
  )
}

export function HowScene({ title, steps, ctaLabel, ctaHref, sample }: HowSceneProps) {
  const reduced = useMediaQuery(REDUCE)
  const wide = useMediaQuery(MD, { defaultValue: true })
  const tall = useMediaQuery(TALL, { defaultValue: true })
  const pinned = !reduced && wide && tall
  const section = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  useSectionProgress(pinned, { section, stage }, { steps: steps.length, attr: HOW_STEP_ATTR })

  const door = (s: HowStep) => (s.key === HOW_DOOR ? <Door label={ctaLabel} href={ctaHref} /> : null)
  const heading = <LitLetters as="h2" id="landing-how" text={title} trigger="view" size={howTitleSize(title)} className="m-0" />

  if (!pinned) {
    return (
      <section
        id="how"
        data-landing-section="how"
        data-theme="dark"
        data-landing-how="static"
        aria-labelledby="landing-how"
        className="w-full px-4 py-20 md:px-6"
        style={GROUND}
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-8">
          <LitOnView data-landing-how-lit="">{heading}</LitOnView>
          <ol role="list" className="m-0 flex list-none flex-col gap-10 p-0 [counter-reset:landing-step]">
            {steps.map((s, i) => (
              <li key={s.key} className="[counter-increment:landing-step]">
                <LitOnView data-landing-how-lit="">
                  <Row step={s} at={i} door={door(s)} pinned={false} />
                  <SoloFrame step={s} sample={sample} />
                </LitOnView>
              </li>
            ))}
          </ol>
        </div>
      </section>
    )
  }

  return (
    <section
      ref={section}
      id="how"
      data-landing-section="how"
      data-theme="dark"
      data-landing-how="pinned"
      data-landing-how-step="0"
      aria-labelledby="landing-how"
      className="landing-how relative h-[400svh] w-full"
      style={GROUND}
    >
      <noscript>
        <style>{NO_SCRIPT}</style>
      </noscript>
      <div ref={stage} className="sticky top-0 h-svh w-full" data-landing-how-stage="">
        <LitOnView
          className="mx-auto grid h-full w-full max-w-7xl content-start items-start gap-12 px-6 pb-12 pt-[18svh] md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] xl:grid-cols-[minmax(0,1fr)_minmax(600px,720px)]"
          data-landing-how-lit=""
        >
          <div className="flex min-w-0 flex-col gap-8" data-landing-how-words="">
            {heading}
            <ol role="list" className="landing-how-enter m-0 flex list-none flex-col gap-1 p-0 [counter-reset:landing-step]" style={ENTER.rows}>
              {steps.map((s, i) => (
                <li key={s.key} className="[counter-increment:landing-step]">
                  <Row step={s} at={i} door={door(s)} pinned />
                </li>
              ))}
            </ol>
          </div>
          <PinnedFrame steps={steps} sample={sample} />
        </LitOnView>
      </div>
    </section>
  )
}
