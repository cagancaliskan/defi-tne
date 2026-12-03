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
   in the DOM), and the Request access door on step four only (`data-landing-cta="request-access-outline"`, the shared
   <Door> of components/landing/door.tsx — 44 px, the control radius, the landing's door fill — over the locale Link to
   routes.auth.signup). The words are the approved `landing.how.*`.

     · THE PINNED TREE (from `md`, motion allowed). The section is a TRACK `h-[300svh]` holding ONE sticky stage
       (`sticky top-0 h-svh`, never `fixed`), so the TRAVEL is 200svh (part 7, 17 Oct 2026, the audit's rank 2: it was
       400svh, four screens for three crossfades). components/landing/use-section-progress.ts writes `--p` (the share
       of the travel scrolled, clamped, linear — see the hook) and `data-landing-how-step` 0 … 3 on the section, from
       the step STARTS on `--p`, HOW_STARTS (components/landing/how-steps.ts): step one from 0, two from .2, three
       from .4, four from .6 to the end — the first three a fifth of the travel each (360 px at 900 tall), step four
       the long end (720 px), so its door opens at 60 % instead of 75 %: at 1440 × 900 the track's top is 1710 and the
       door opens at scrollY 1710 + 0.6 × 1800 = 2790, where it was 1710 + 0.75 × 2700 = 3735 — 945 px, about a
       screen, earlier. The stage is two columns (max-w-7xl, px-6, gap-12): LEFT the words — the h2 (<LitLetters
       trigger="view">: unlit until the block is reached, then the shuffled glow-to-solid run) and the four rows;
       RIGHT the FRAME — a dark product frame (`rounded-xl bg-card`, a fill: no border, ring or shadow), 600–720 px
       from `xl` (part 2b; 560–640 before), a top bar naming the screen in plain words at the left and the "Sample"
       word at the right, and the four rebuilt screens stacked in one grid cell. PART 2B (the founder, 17 Oct 2026:
       the screens were "too small and too bad whitespace usage"): the cell takes the height the stage allows — its
       minimum height, `SCREENS_HEIGHT`, is the stage's height under part 2b's 18svh top padding less the bar and the
       stage's foot (82svh − 6rem), capped at 29 rem from `md` and 30 rem from `xl` (a 720 × 522 px frame on a 1440 ×
       900 window) — a cap that still fits under part 9's top padding at every height (THE STAGE'S TOP); a screen
       taller than that grows the frame and is never clipped — and each screen fills it (its figure at the top, its rows
       and its press at the foot, components/landing/how-frames/parts.tsx).
       Everything that changes is app/globals.css's `.landing-how` block, keyed on the step: the ACTIVE row is raised
       (the light location fill `--accent-ui`, rounded-lg, px-4 py-3) and its line open (`grid-template-rows` 0fr →
       1fr, 0.4 s); the others show the title and the state word only; the active screen is at opacity 1 / translate
       0, the others at 0 / 12 px down (0.35 s ease-out). State by fill and expansion — never a line, a border or a
       marker. Scrolled back, everything runs back. A row whose door has the keyboard's focus opens too
       (`:focus-within`), so Request access is never focused while folded away.
     · THE WORDS AT THE LANDING'S SCALE (part 9, 18 Oct 2026; the founder, at his 1728 × 975 window: "the main texts and
       titles are fucking small but examples and logos and etc. are fucking big"). The step's name is `landing-t-name`
       (its counter `landing-t-label`), the state word `landing-t-label`, the line `landing-t-line` — app/globals.css's
       editorial scale (`[data-landing]`); the weights, the muted inks, the lit row's fill, the door and the step links
       are unchanged, and the frame's focal figure went a step down (how-frames/parts.tsx FOCAL_SIZE: 40 px in the 720
       px frame, 52 before). THE ROWS' ARITHMETIC — a row is py-3 (24) + its title line (the name's 1.2 leading; the
       state word, baseline-aligned beside it, is shorter) and, lit, pt-2 8 + the line's 1.45 leading + pb-1 4 (step
       four adds the door: mt-3 12 + 44); the rows are gap-1 apart; the words column is 464 px from `xl` (432 inside a
       row), (the window − 96) / 2.15 below it. Widths by Geist's advances, calibrated on the audit's own measures
       (work/landing/audit-type: 249 px for step three's title at 17 px):
         1728 × 975  name 24.6, label 16.3, line 19.6. A folded row 53.6 (48 before). Row three's state word (136 px) no
                     longer fits beside its 384 px title and takes its own line under it: 53.6 + 4 + 22.8 = 80.3. A lit
                     line adds 40.5, step four 96.5. The stack 3 × 53.6 + 80.3 + 12 + 40.5 = 293.5 (step four 349.5;
                     236 / 292 before); the words block, the h2's 2 × 74.9 + 32 + the stack, 475.3 (531.3) beside the
                     522 px frame — the two columns now about one height.
         1440 × 900  name 23.2, label 15.7, line 18.6: folded 51.8, row three 77.8, a lit line + 39.0 (step four
                     + 95.0); the stack 284.3 (340.3); the block 136.4 + 32 + the stack = 452.8 (508.8) — the frame
                     (522) still the taller.
         1000 × 560  the lowest pinned window at that width (1000 × 540, the founder's pane, is under TALL's 560 px and
                     gets the STATIC tree): name 21, label 14.8, line 17.1; folded 49.2, row three 73.9 (its state word
                     dropped below the title there before too), step four + 92.8; the block 99.8 + 32 + 326.3 = 458.2.
       The lit row's line holds ONE line in English at every width from 1000 (the longest, step one's, 361 px of 440 at
       1728); in Turkish step three's takes two. Row three's state word takes its own line at every pinned width (and
       Turkish row four's at 1728, 1000 and 768 — at 1440 it fits by 2 px); at 768 English rows three and four both do,
       and three of the lines wrap.
     · THE STAGE'S TOP (part 9): `pt-[max(3rem, 50svh − 16.5rem)]` (STAGE_TOP), part 2b's `pt-[18svh]` before — the
       padding that centres a 33 rem block (the frame's 32.6 rem from `xl`; the words' 33.2 at 1728 with step four
       open) in the stage, never under 3 rem. A padding, not `align-content: center`: the row that opens changes the
       words' height, and a centred grid would glide the h2 and the frame each time. 1728 × 975: 223.5 (175.5 before),
       the frame 223.5–745.5 and the words to 698.8 (754.8 with step four) — 229.5 px of foot under the frame, 277.5
       before; 1440 × 900: 186 (162), foot 192 (216); 1440 × 810: 141 (145.8); under 624 px tall: 3 rem, so the taller
       rows still fit a low window — 1000 × 560 ends at 506.2 with step four open (546.6 before), 768 × 560 at 527.9
       (527.3 before), both inside the window.
     · THE STEP LINKS AND THE JUMP (part 7, the audit's rank 10: "the steps look like tabs but can't be clicked, and
       keyboard focus splits row from frame"). Each row's title is a plain in-page anchor inside its h3 (`<a
       href="#how-step-<key>" data-landing-step-link=<key>>`: no class, so it inherits the title's ink and weight — no
       underline, no arrow, no hover fill; the house focus ring), the counter staying the h3's. Its target is a
       zero-height MARK on the track (`id="how-step-<key>"`, `data-landing-how-mark`, absolute, aria-hidden, inert),
       one per step, before the stage, at the MIDDLE of the step's share of the travel: `calc((100% − 100svh) × m)`
       for m = .1, .3, .5, .8 (`stepMiddles(HOW_STARTS)`; 180, 540, 900 and 1440 px below the track's top at 900
       tall). Clicked (or Enter), the link jumps the window there at once — `toStep`, the hook's instant jump to the
       same middle, never a smooth scroll; the hash is not followed, so the focus stays on the link and Tab goes on to
       the next row. A pointer press does not take the focus (a focused row stays open after the window scrolls on);
       a modified click (a new tab …) is the browser's. When a row takes the focus — its title link, or step four's
       door, Tab or Shift+Tab — the window jumps to that row's step the same way (step four: the track's top + the
       travel × 0.8), unless the stage is already pinned on it; so the raised row, the frame and the focus agree. The
       step is still written only from the scroll position. A deep link (`/#how-step-consent`) lands on the mark.
     · THE STATIC TREE (below `md`, at every width under reduced motion, and in a window under 560 px tall — a phone on
       its side, where the pinned stage could not hold the words and the frame): no track, nothing sticky, no `--p`:
       the h2, then each row with ITS frame right under it, in the flow; every line shown, no active row — so nothing
       looks like a tab: the titles are plain headings, no mark, no jump.
     · THE ENTRANCE: the stage (pinned) or each block (static) is a <LitOnView>; when it reaches 35 % of the viewport
       it gets `data-lit`, the letters light and the frame and the rows rise in (`landing-enter`, the hero's 0.6 s
       idiom). Under reduced motion none of the motion rules apply: the letters are solid, everything is simply there.
     · THE FRAMES are the page's: app/[locale]/(landing)/page.tsx renders the four rebuilt screens (components/landing/
       how-frames/*, lane L-FRAMES) on the server and hands them over, like the hero's tiles. Each frame here is
       `aria-hidden` and `inert`: a picture of the product, never a control (a "button" drawn inside one is a span
       without `data-slot`). The screen's name in the top bar is `landing.how.frames.<frame>.screen` (L-FRAMES' words);
       the "Sample" word beside it (`landing.tiles.sample`, `data-landing-sample`) is the frame's, once a frame (part
       2b: it was each screen's foot).

   WITHOUT JAVASCRIPT the pinned tree is served and a <noscript> rule lays it out the static way (no track height,
   the stage in the flow, every line open, the letters and the frame solid, the four marks at the section's top, so a
   step link lands on the section). House code under components/landing/** never imports `motion`. */
import { useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react'

import { Door } from '@/components/landing/door'
import { HOW_DOOR, HOW_STARTS, HOW_STATE, HOW_STEP_ATTR, howMarkId, type HowStep } from '@/components/landing/how-steps'
import { LETTER_EM, LitLetters } from '@/components/landing/lit-letters'
import { LitOnView } from '@/components/landing/lit-on-view'
import { stepMiddles, useSectionProgress } from '@/components/landing/use-section-progress'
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

/** Without JavaScript nothing writes the step or `data-lit`: lay the track out the static way, everything solid, the
 *  marks at the section's top (the track's travel is gone, so a step link lands on the section). */
const NO_SCRIPT =
  '.landing-how{height:auto!important}.landing-how [data-landing-how-stage]{position:relative!important;height:auto!important}' +
  '.landing-how .landing-how-line{grid-template-rows:1fr!important}' +
  '.landing-how .landing-lit>span>span,.landing-how .landing-how-enter{opacity:1!important;animation:none!important}' +
  '.landing-how [data-landing-how-mark]{top:0!important}'

/** Where each step's mark sits and where its jump lands: the middle of its share of the travel (.1, .3, .5, .8). */
const MIDDLES = stepMiddles(HOW_STARTS)

/** A step's mark on the track: `m` of the travel (the track's height less the stage's 100svh) below the track's top. */
const markTop = (m: number): CSSProperties => ({ top: `calc((100% - 100svh) * ${m})` })

const ROW = 'rounded-lg px-4 py-3'
/** The step's name at the landing's name step, its number (the CSS counter) at the label step (part 9). */
const TITLE =
  'm-0 flex items-baseline gap-3 landing-t-name font-medium before:landing-t-label before:font-normal before:text-muted-foreground before:tabular-nums before:content-[counter(landing-step)]'
const FRAME = 'w-full min-w-0 overflow-hidden rounded-xl bg-card text-card-foreground'
/** The frame's top bar: the screen's name at the left, "Sample" at the right; its sides are the screens' own padding. */
const BAR = 'flex items-baseline justify-between gap-4 px-5 pt-4 text-footnote text-muted-foreground md:px-6 md:pt-5 lg:px-8 lg:pt-6'
/** The pinned frame's screen cell (part 2b): as tall as the stage allows below its top padding (82svh, less the bar and
 *  the stage's foot: 6rem), capped; a minimum, so a taller screen grows the frame rather than being clipped. */
const SCREENS_HEIGHT = 'md:min-h-[min(29rem,calc(82svh_-_6rem))] xl:min-h-[min(30rem,calc(82svh_-_6rem))]'
/** The stage's top padding (part 9): what centres a 33 rem block — the frame's 32.6 rem from `xl`, the words' 33.2 at
 *  1728 with step four open — in the stage, and never less than 3 rem. A padding, not `align-content: center`, so
 *  nothing moves when a row opens. */
const STAGE_TOP = 'pt-[max(3rem,calc(50svh_-_16.5rem))]'

/** The frame's "Sample" word: the frame shows the frozen sample, never the live record. */
function SampleWord({ label }: { label: string }) {
  return (
    <span data-landing-sample="" className="shrink-0">
      {label}
    </span>
  )
}

/** The section's one door: the shared landing door (components/landing/door.tsx — the stock `secondary` Button with the
 *  landing's door fill; on this section's lit row the stage ground, a step apart from the row) over the locale Link. */
function HowDoor({ label, href }: { label: string; href: string }) {
  return (
    <Door className="mt-3">
      <Link href={href} data-landing-cta="request-access-outline">
        {label}
      </Link>
    </Door>
  )
}

/** A pointer press on a step's title does not take the focus: a focused row stays open (`:focus-within`), and it
 *  would stay open after the window has scrolled on to another step. Tab still focuses the link. */
const keepFocus = (e: MouseEvent) => e.preventDefault()

/** A plain click (or Enter) on a step's title jumps the window to that step; a modified one stays the browser's. */
function follow(e: MouseEvent<HTMLAnchorElement>, go: () => void) {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  go()
}

/** One step: the number (CSS counter) and the title, the state word, then the line (and, on step four, the door). In
 *  the pinned tree `go` jumps the window to the step: the title is an in-page link to its mark, and the row jumps
 *  when it takes the focus. */
function Row({ step, at, door, go }: { step: HowStep; at: number; door: ReactNode; go?: () => void }) {
  const state = HOW_STATE[step.key]
  const pinned = go !== undefined
  return (
    <div className={cn(ROW, pinned ? 'landing-how-row' : 'landing-how-enter')} data-landing-step={step.key} data-how-at={pinned ? at : undefined} onFocus={go}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className={TITLE}>
          {go ? (
            <a href={`#${howMarkId(step.key)}`} data-landing-step-link={step.key} onMouseDown={keepFocus} onClick={(e) => follow(e, go)}>
              {step.title}
            </a>
          ) : (
            step.title
          )}
        </h3>
        <span data-landing-state={state.code} className="landing-t-label text-muted-foreground">
          {step.gloss}
        </span>
      </div>
      {/* The line folds in the pinned tree (0fr ↔ 1fr). The fold's box has no vertical padding, so folded it is
          0 px tall; its sides and the inner foot keep the door's focus ring inside it. */}
      <div className={cn(pinned && 'landing-how-line')} data-landing-how-line="">
        <div className={cn('-mx-1 px-1', pinned && 'min-h-0 overflow-hidden')}>
          <div className="pb-1">
            <p className="m-0 pt-2 landing-t-line text-muted-foreground">{step.line}</p>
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
  const toStep = useSectionProgress(pinned, { section, stage }, { starts: HOW_STARTS, attr: HOW_STEP_ATTR })

  const door = (s: HowStep) => (s.key === HOW_DOOR ? <HowDoor label={ctaLabel} href={ctaHref} /> : null)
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
                  <Row step={s} at={i} door={door(s)} />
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
      className="landing-how relative h-[300svh] w-full"
      style={GROUND}
    >
      <noscript>
        <style>{NO_SCRIPT}</style>
      </noscript>
      {steps.map((s, i) => (
        <span key={s.key} id={howMarkId(s.key)} data-landing-how-mark={s.key} aria-hidden="true" inert className="absolute inset-x-0 h-0" style={markTop(MIDDLES[i] ?? 0)} />
      ))}
      <div ref={stage} className="sticky top-0 h-svh w-full" data-landing-how-stage="">
        <LitOnView
          className={cn(
            'mx-auto grid h-full w-full max-w-7xl content-start items-start gap-12 px-6 pb-12 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] xl:grid-cols-[minmax(0,1fr)_minmax(600px,720px)]',
            STAGE_TOP,
          )}
          data-landing-how-lit=""
        >
          <div className="flex min-w-0 flex-col gap-8" data-landing-how-words="">
            {heading}
            <ol role="list" className="landing-how-enter m-0 flex list-none flex-col gap-1 p-0 [counter-reset:landing-step]" style={ENTER.rows}>
              {steps.map((s, i) => (
                <li key={s.key} className="[counter-increment:landing-step]">
                  <Row step={s} at={i} door={door(s)} go={() => toStep(i)} />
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
