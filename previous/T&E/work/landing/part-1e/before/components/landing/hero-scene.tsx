'use client'

/* <HeroScene> — the landing's first screen and its first scroll (the landing rebuild, part 1c, 16 Oct 2026: the
   founder's "openhome-literal" direction, which replaced the glass hero of the part-1 shortlist; part 1d, the same
   day: the figure became a full-bleed price chart grown from the Open mark, because the LED matrix lagged). Two
   catalog pieces and three house pieces:

     · THE FIRST SCREEN, on a dark stage in both themes (openhome measured: one centred h1, one line under it, one
       call to action, an animated figure). Two parts, top to bottom, filling the screen:
         – THE ROOM: the text column centred in the space above the band — the h1 is <LitLetters>
           (components/landing/lit-letters.tsx, CSS only); the line is `landing.lede`; Request access is the stock
           Button `asChild` over the locale Link — the page's ONE filled button (`data-slot="button"`
           `data-variant="default"`, e2e/budgets.ts P01), 44 px, the control radius; under it the never line.
           It clears the overlay header (`pt-16`).
         – THE BAND: <IndexChart> (components/landing/index-chart.tsx, one <canvas>), the landing's one chart, from
           the left edge of the screen to the right edge with no gutter, touching the stage's bottom edge: 38svh from
           `md`, 30svh below it, never under 240 px. Its caption — the series' name, its latest value and the kind
           word with the day — is DOM the page renders on the server (`figureCaption`, inside `[data-landing-data]`)
           and sits beside the band's top-right corner: in the flow just above the band below `xl`, and from `xl`
           laid over the bottom of the room (absolute, `bottom-full`), so the text column keeps the whole room.
     · THE FIRST SCROLL is `youcefbnm/hero-gallery-scroll-animation` #1849
       (components/ui/hero-gallery-scroll-animation.tsx, written verbatim — docs/ui-rules.md §5),
       composed as the part-1 shortlist §3 describes: a ContainerScroll track (240 vh, 300 vh from
       `md`), the hero layer in ContainerScale (scales 1 → 0 and fades over progress 0–0.5, fixed
       until 0.6), and a sticky BentoGrid of five BentoCells that grow from half size into the
       full-screen bento by 0.9. Native scroll; every value is a function of the scroll position.
       The chart's canvas is one bitmap inside the scaled layer: the scaling never redraws it.
     · THE TILES are the page's: app/[locale]/page.tsx renders the five tile components
       (components/landing/hero-tiles/*, the L-TILES lane) on the server and hands them over, each
       at its desktop layout and its phone one; this file shows the one the viewport needs. Cell 1
       wide (portrait below `md`), cells 2–3 square (the catalog hides them below `md`), cells 4–5
       wide (portrait below `md`). A cell is `rounded-2xl bg-card overflow-hidden` and nothing
       else: no border, ring or shadow — a tile is told from the stage by its fill.
     · WHILE THE STAGE COVERS THE TILES (progress under 0.5, where the hero layer is still drawn)
       the bento is `inert` and `aria-hidden`: the tiles are behind an opaque stage, so nothing in
       them may take focus or count as a control of the first screen (landing.spec (d): one control,
       Request access). A passive scroll listener reads the same progress the catalog's useScroll
       reads (the track's top against its travel) and flips one boolean; it imports no `motion`.

   THE STAGE PALETTE is app/globals.css `--landing-stage-0..4`, defined once: ground, ink, the
   brand's light tint, a faint neutral, muted ink. The stage maps the stock tokens its children read
   onto them — `--foreground` (the h1, the house focus outline, the caption's value), `--muted-foreground`
   (the line, the caption's words), `--primary` / `--primary-foreground` (the filled button: a light fill on
   the dark ground) — on its own element, so the catalog Button is untouched and the bento below keeps the
   page's theme. The chart reads the ink and the tint itself.

   REDUCED MOTION gets the static tree: the hero content in normal flow at the height of the screen,
   then the five tiles in a plain grid — the catalog's BentoGrid (a plain div with its class
   strings) holding plain divs, because BentoCell and ContainerScale throw outside ContainerScroll.
   No sticky, no fixed layer, and the chart finished at once (`still`). WITHOUT JAVASCRIPT the scroll
   tree is served, and a <noscript> rule puts the hero layer back in the flow so the page under it can
   still be read (the band is empty then; its caption is not).

   No ancestor of the track sets `overflow` (other than visible), `transform` or `filter`: the
   frame's root and <main> are plain flex columns (components/landing/landing-frame.tsx). */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'

import { IndexChart } from '@/components/landing/index-chart'
import { LitLetters } from '@/components/landing/lit-letters'
import { Button } from '@/components/ui/button'
import { BentoCell, BentoGrid, ContainerScale, ContainerScroll } from '@/components/ui/hero-gallery-scroll-animation'
import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'
import { Link } from '@/i18n/navigation'

export const TILE_SLUGS = ['index', 'consent', 'audiences', 'ticket', 'quotes'] as const
export type TileSlug = (typeof TILE_SLUGS)[number]
/** One bento cell: its content from `md` up and below it (`null` where the catalog hides the cell). */
export type HeroTile = { slug: TileSlug; wide: ReactNode; narrow: ReactNode | null }

export type HeroSceneProps = {
  /** `landing.hero.title` */
  title: string
  /** `landing.lede`, the page's one intro (tests/perimeter/quiet-pass.test.ts ALLOW '/') */
  description: string
  /** `landing.never` — the front door carries the never-a-party sentence (auth-card.tsx contract, auth.spec) */
  never: string
  /** `landing.requestAccess` */
  ctaLabel: string
  /** routes.auth.signup */
  ctaHref: string
  /** `landing.hero.figureLabel`, the chart's accessible name */
  figureLabel: string
  /** The index series the chart draws, oldest first (heights, never printed). */
  indexValues: readonly number[]
  /** The chart's caption, rendered by the page on the server: the series' name, its latest value and the kind word
   *  with the day, inside one `[data-landing-data]` block (app/[locale]/page.tsx). */
  figureCaption: ReactNode
  /** The five cells, in TILE_SLUGS order. */
  tiles: readonly HeroTile[]
}

/** The hero layer stops being drawn here (ContainerScale: opacity and scale reach 0 at 0.5). */
export const COVER_UNTIL = 0.5

const REDUCE = '(prefers-reduced-motion: reduce)'
const MD = '(min-width: 768px)'

const STAGE: CSSProperties = {
  backgroundColor: 'var(--landing-stage-0)',
  color: 'var(--landing-stage-1)',
  '--foreground': 'var(--landing-stage-1)',
  '--muted-foreground': 'var(--landing-stage-4)',
  '--primary': 'var(--landing-stage-1)',
  '--primary-foreground': 'var(--landing-stage-0)',
} as CSSProperties

/** The hero layer in the scroll tree: the whole screen. ContainerScale keeps its own translate,
 *  scale, position and opacity; its `size-fit` is overridden by these (the caller's style goes last). */
const LAYER: CSSProperties = { width: '100%', height: '100svh' }

const CELL = 'overflow-hidden rounded-2xl bg-card'
const GRID = 'h-svh w-full gap-4 p-4'

/** Without JavaScript the layer would stay fixed over the page: put it back in the flow. */
const NO_SCRIPT = '[data-landing-hero-layer]{position:relative!important;left:auto!important;top:auto!important;translate:none!important}'

/** The band's height: 30svh below `md`, 38svh from it, never under 240 px. */
const BAND = 'h-[max(240px,30svh)] md:h-[max(240px,38svh)]'

function Stage({ title, description, never, ctaLabel, ctaHref, figureLabel, figureCaption, indexValues, still }: Omit<HeroSceneProps, 'tiles'> & { still: boolean }) {
  return (
    <div className="flex size-full min-h-svh flex-col" style={STAGE} data-landing-stage="" data-theme="dark">
      <div className="flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-6 px-4 pb-6 pt-16 text-center md:px-6">
        <LitLetters text={title} />
        <p className="m-0 max-w-2xl text-headline text-muted-foreground">{description}</p>
        <Button asChild className="h-11 rounded-lg px-5">
          <Link href={ctaHref} data-landing-cta="request-access">
            {ctaLabel}
          </Link>
        </Button>
        <p className="m-0 max-w-xl text-footnote text-muted-foreground">{never}</p>
      </div>
      <div className="relative w-full shrink-0" data-landing-band-figure="">
        <div className="flex justify-end px-4 pb-3 md:px-6 xl:absolute xl:bottom-full xl:right-0 xl:pb-4" data-landing-figure-caption="">
          {figureCaption}
        </div>
        <IndexChart values={indexValues} label={figureLabel} still={still} className={BAND} />
      </div>
    </div>
  )
}

/** The scroll progress the catalog's useScroll reads (offset start-start → end-end), as "is the stage still drawn?". */
function useCovered(track: RefObject<HTMLElement | null>, active: boolean): boolean {
  const [covered, setCovered] = useState(true)
  useEffect(() => {
    const el = track.current
    if (!active || !el) return
    let frame = 0
    const read = () => {
      frame = 0
      const r = el.getBoundingClientRect()
      const travel = r.height - window.innerHeight
      const progress = travel > 0 ? -r.top / travel : 1
      setCovered(progress < COVER_UNTIL)
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(read)
    }
    read()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [track, active])
  return covered
}

export function HeroScene({ tiles, ...stage }: HeroSceneProps) {
  const reduced = useMediaQuery(REDUCE)
  const wide = useMediaQuery(MD, { defaultValue: true })
  const track = useRef<HTMLElement>(null)
  const covered = useCovered(track, !reduced)
  const content = <Stage {...stage} still={reduced} />

  if (reduced) {
    return (
      <section data-landing-section="hero" id="hero" data-landing-hero="static">
        <div className="flex min-h-svh w-full" data-landing-hero-layer="">
          {content}
        </div>
        <BentoGrid className={GRID} data-landing-tiles="">
          {tiles.map((t) => (
            <div key={t.slug} className={CELL} data-landing-tile={t.slug}>
              {wide ? t.wide : t.narrow}
            </div>
          ))}
        </BentoGrid>
      </section>
    )
  }

  return (
    <section ref={track} data-landing-section="hero" id="hero" data-landing-hero="scroll">
      <noscript>
        <style>{NO_SCRIPT}</style>
      </noscript>
      <ContainerScroll className="h-[240vh] md:h-[300vh]">
        <ContainerScale className="z-10" style={LAYER} data-landing-hero-layer="">
          {content}
        </ContainerScale>
        <BentoGrid className={`sticky top-0 ${GRID}`} data-landing-tiles="" aria-hidden={covered || undefined} inert={covered}>
          {tiles.map((t) => (
            <BentoCell key={t.slug} className={CELL} data-landing-tile={t.slug}>
              {wide ? t.wide : t.narrow}
            </BentoCell>
          ))}
        </BentoGrid>
      </ContainerScroll>
    </section>
  )
}
