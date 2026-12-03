'use client'

/* <HeroScene> — the landing's first screen and its first scroll (the landing rebuild: part 1c, 16 Oct 2026, the
   founder's "openhome-literal" direction; part 1d, the same day, the full-bleed chart; part 1e, the same day, ONE
   dark surface and a first scroll in which nothing scales as a layer). The founder, of part 1c's first scroll: "the
   hero scaling down until it disappears is not a bad idea generally but making the whole page scale down looks like
   a cheap powerpoint design, make the morph more homogeneous." So `youcefbnm/hero-gallery-scroll-animation` #1849
   is retired (docs/ui-rules.md §5, the part 1e records) and the first scroll is openhome's M1
   (work/landing/references/DIGEST.md §3): the hero's one object, the chart, travels into the next view's slot while
   the words hand off around it.

     · ONE DARK SURFACE. The section root carries `data-theme="dark"` in both themes, so the stage AND the bento are
       one dark island: the tiles' `bg-card` resolves to the dark card, and the chart keeps its colours when it lands
       in the index tile. The ground is `--landing-stage-0` everywhere in the section; the bento has no ground of its
       own. The stage palette (app/globals.css `--landing-stage-0..4`) is mapped onto the stock tokens the children
       read — `--foreground`, `--muted-foreground`, `--primary` / `--primary-foreground` (Request access: a light fill
       on the dark ground, the catalog Button untouched) — on the section.
     · THE FIRST SCREEN (part 1g, 17 Oct 2026; the founder: "these text parts can bend into the visual of the part
       much more, currently they look separate from the design itself"): the room — the h1 (<LitLetters>), the lede,
       Request access (the stock Button `asChild` over the locale Link, the page's ONE filled button, 44 px, the
       control radius) and the never line, the same words at the same sizes — centred in the stage as a whole
       (`pt-16 pb-16`: clear of the overlay header, the same room below), OVER the band. The band is <IndexChart>
       (components/landing/index-chart.tsx, one canvas, the landing's one chart) as the stage's BACKDROP: `absolute`
       at the stage's foot, from the left edge of the screen to the right with no gutter, 62svh from `md` (never under
       380 px) and 50svh below it (never under 280 px), under the words (`z-0` under the room's `z-10`). So the room's
       lower half — Request access and the never line — stands on the band, and the chart's right-hand rise climbs
       beside the never line. The series' high sits at 22 % of the band (42 % on a phone or a short band), plotTop in
       lib/landing/chart-geometry.ts (THE BACKDROP): on a wide, tall stage the latest, highest candles at the right
       rise into the room beside the lower text, where the centred words do not reach; on a phone or a stage under
       700 px tall the plot stays lower: under Request access at 390 × 844, under the never line at 1000 × 540 (both
       pinned in tests/unit/landing/chart-geometry.test.ts). The band's top is faded (`.landing-band-fade`,
       app/globals.css: a mask, not a filter) on ONE element, the chart's moving wrapper: inside the move, so the fade
       travels with the chart and never clips it on its way to the tile. It carries no caption on the first screen
       (part 1f, the founder's ask); `figureCaption` (server DOM inside `[data-landing-data]`) lives in the index tile,
       where the chart lands.
     · THE FIRST SCROLL is a track (`h-[180svh]`, `md:h-[190svh]`) holding one sticky stage (`sticky top-0 h-svh`;
       never `fixed`, and no ancestor sets overflow, transform or filter — components/landing/landing-frame.tsx).
       components/landing/use-scroll-progress.ts writes the eased progress `--p` (0 … 1) and the chart's move
       (`--mx`, `--my`, `--ms`) on the section; every visual rule is app/globals.css's `.landing-hero` block:
         – the TEXT (the room) fades out and rises 24 px, gone by 0.4 (TEXT_GONE), then hidden;
         – the CHART's wrapper translates its top-left corner from the band's to the index tile's slot and scales by
           one factor (slot width / band width), so at 1 it sits exactly in the slot — transform only, the canvas is
           never redrawn by the move;
         – the TILES fade in and rise 32 px, one after another (`--i`), from 0.45; the index tile only fades (its slot
           must not move), and its caption is the same `figureCaption` node, over the slot.
       While the tiles have not started (below 0.45) the bento is `inert` and `aria-hidden`, so the first screen holds
       one control (landing.spec (d)). Scrolled back, everything returns: every value is a function of the position.
     · THE SHORT WINDOW (the audit of 17 Oct 2026, rank 7). From `md`, under 700 px tall, the five tiles do not fit one
       screen (at 1000 × 540 every page tile clipped its own foot, "Sample" included). There app/globals.css's
       short-window block lays the bento by its content in two bands and lets it run past the screen's foot: the stage
       grows to the bento (still sticky; its top 100svh is the first screen, the room and the band laid over it), and the
       track becomes the stage plus the 90svh spacer drawn below it (`data-landing-track-spacer`, `hidden` everywhere
       else), so the travel is still 90svh. Taller windows keep the 1 : ½ : ½ : 1 bento above.
     · THE TILES are the page's: app/[locale]/page.tsx renders four tile components (components/landing/hero-tiles/*)
       on the server at their desktop and phone layouts and hands them over; this file shows the one the viewport
       needs. The fifth cell, the index, is the scene's: the chart's caption over the chart's slot. The five-cell layout
       is part 1c's — eight columns, rows 1 : ½ : ½ : 1; the index wide (six columns, three rows), consent and
       audiences two columns by two rows each, ticket and quotes three columns in the last row; below `md` the index
       spans the width, ticket and quotes share the last row, consent and audiences are not drawn. A cell is
       `rounded-xl bg-card overflow-hidden` (the container tier, docs/ui-rules.md §11) and nothing else: no border, ring
       or shadow — a tile is told from the stage by its fill.

   THE BEACON'S TARGET (part 4, 17 Oct 2026): the bento's grid — the element that carries `data-landing-tiles` — also carries
   `data-landing-band`, the hook components/landing/beacon.tsx reads for its `band` event (the old published band, which
   carried it before, is retired). The reduced-motion tree below and the scroll tree each draw ONE such grid and only one
   of the two is ever in the DOM, so `document.querySelector` finds exactly one; were both ever drawn, the first in DOM
   order (the static tree's) would win. The scroll tree's grid is `inert` until the first scroll brings the tiles in; the
   beacon waits for that, see its comment.

   REDUCED MOTION gets the static tree: the stage (the room over the band, the same backdrop, the chart finished at
   once — `still`) in the flow at the screen's height, then the bento in the flow: the index cell with its caption only (no second
   chart: the one-chart rule) and the four tiles. No track, nothing sticky, no `--p`. WITHOUT JAVASCRIPT the track is
   served and a <noscript> rule lays it out the static way.

   THE STATIC BENTO (the audit of 17 Oct 2026, rank 11). It was the scroll tree's grid, a screen tall, so with no chart to
   land in it the index cell was a 1050 × 580 px dark box with four small lines in its corner, which reads as a failed
   load. Now it is laid by its content: no `h-svh`, no fractional rows (`auto-rows-min`) and no row spans, so it is two
   bands — the index and consent; audiences, ticket and quotes — each as tall as its tallest tile (with content rows the
   spans would leave edges 16 px apart, which read as a mistake). The index cell is as tall as its band, and the
   caption's value (`data-landing-index-value`, the page's span) is set at the display role, so the tile shows the
   number. At 1440 × 900 the bands come to about 268 and 312 px (628 with the gutters) instead of 900, and the ticket
   no longer cuts its "Sample". The scroll tree is unchanged, and the page still draws one chart.

   THE HYDRATION FLAG (the audit of 17 Oct 2026, rank 14). The scene's first effect sets `data-hydrated` on <html>; the
   landing's sections hold some parts at nothing until <LitOnView> lights them, and app/globals.css's failsafe shows
   those parts after 6 s if the flag never arrives (JavaScript slow or failed). */
import { useEffect, useRef, type CSSProperties, type ReactNode, type Ref } from 'react'

import { IndexChart, type IndexChartMark } from '@/components/landing/index-chart'
import { LitLetters } from '@/components/landing/lit-letters'
import { useScrollProgress } from '@/components/landing/use-scroll-progress'
import { Button } from '@/components/ui/button'
import { useMediaQuery } from '@/components/ui/marquee-utils/use-media-query'
import { Link } from '@/i18n/navigation'
import { cn } from '@/lib/utils'

export const TILE_SLUGS = ['index', 'consent', 'audiences', 'ticket', 'quotes'] as const
export type TileSlug = (typeof TILE_SLUGS)[number]
/** The cells the page renders; the index cell is the scene's own (the chart's caption over the chart's slot). */
export type PageTileSlug = Exclude<TileSlug, 'index'>
/** One bento cell: its content from `md` up and below it (`null` where the cell is not drawn below `md`). */
export type HeroTile = { slug: PageTileSlug; wide: ReactNode; narrow: ReactNode | null }

export type HeroSceneProps = {
  /** `landing.hero.title` */
  title: string
  /** `landing.hero.lede`, the first screen's own line (the audit of 17 Oct 2026, rank 6: it says what this is for a
   *  seller AND a buyer; `landing.lede` stays the closing's h2, so the two no longer repeat each other) */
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
  /** The sample's dated events the chart marks under their candles, with their words (none by default). */
  indexMarks?: readonly IndexChartMark[]
  /** The chart's caption, rendered by the page on the server inside one `[data-landing-data]` block
   *  (app/[locale]/page.tsx): the index tile's caption (since part 1f the band on the first screen carries none). Its
   *  value carries `data-landing-index-value`, which the static tree sets at the display role. */
  figureCaption: ReactNode
  /** consent, audiences, ticket, quotes — in TILE_SLUGS order. */
  tiles: readonly HeroTile[]
}

const REDUCE = '(prefers-reduced-motion: reduce)'
const MD = '(min-width: 768px)'

/** The stage palette on the section: the ground, the ink, and the stock tokens its children read. */
const STAGE = {
  backgroundColor: 'var(--landing-stage-0)',
  color: 'var(--landing-stage-1)',
  '--foreground': 'var(--landing-stage-1)',
  '--muted-foreground': 'var(--landing-stage-4)',
  '--primary': 'var(--landing-stage-1)',
  '--primary-foreground': 'var(--landing-stage-0)',
} as CSSProperties
const GROUND: CSSProperties = { backgroundColor: 'var(--landing-stage-0)' }

/** The band's height, the stage's backdrop (part 1g): 50svh below `md` (never under 280 px), 62svh from it (never
 *  under 380 px). */
const BAND = 'h-[max(280px,50svh)] md:h-[max(380px,62svh)]'

/** The bento: eight columns, rows 1 : ½ : ½ : 1, the screen's height, a 16 px gutter (the scroll tree). */
const GRID = 'grid h-svh w-full grid-cols-8 grid-rows-[1fr_0.5fr_0.5fr_1fr] gap-4 p-4'
/** The static bento (rank 11): the same eight columns and gutter, laid by its content — no screen height, no
 *  fractional rows. */
const STATIC_GRID = 'grid w-full auto-rows-min grid-cols-8 gap-4 p-4'
/* The load choreography (17 Oct 2026, the founder: nothing may show before the rest — "all must have animation and
   load at the same time"): the header from 0.3 s, the letters from 0.3 s (LIT_START), then the lede, the button and the
   never line rise in 0.6 s each at these delays, and the candles start at 0.9 s (CHART_START_MS). The keyframes live in
   app/globals.css under `prefers-reduced-motion: no-preference`; under reduced motion everything is simply there. */
const ENTER = {
  lede: { '--enter-delay': '800ms' } as CSSProperties,
  cta: { '--enter-delay': '950ms' } as CSSProperties,
  never: { '--enter-delay': '1100ms' } as CSSProperties,
}
const CELL = 'min-w-0 overflow-hidden rounded-xl bg-card'
/** Each cell's place in the grid (part 1c's layout). */
const PLACE: Record<TileSlug, string> = {
  index: 'col-span-8 row-span-3 md:col-span-6',
  consent: 'col-span-2 hidden md:row-span-2 md:block',
  audiences: 'col-span-2 hidden md:row-span-2 md:block',
  ticket: 'col-span-4 md:col-span-3',
  quotes: 'col-span-4 md:col-span-3',
}
/** The static bento's places: the same columns, no row spans, so the cells fall into two bands (the index and consent;
 *  audiences, ticket and quotes) whose edges line up. */
const STATIC_PLACE: Record<TileSlug, string> = {
  index: 'col-span-8 md:col-span-6',
  consent: 'col-span-2 hidden md:block',
  audiences: 'col-span-2 hidden md:block',
  ticket: 'col-span-4 md:col-span-3',
  quotes: 'col-span-4 md:col-span-3',
}
/** The static index cell sets the caption's value at the display role (the page's span carries the attribute). */
const STATIC_VALUE = '[&_[data-landing-index-value]]:text-display'
/** The order the four page tiles fade in, after the index tile (`--i`). */
const STAGGER: Record<PageTileSlug, number> = { consent: 0, audiences: 1, ticket: 2, quotes: 3 }

/** Without JavaScript nothing writes `--p`: lay the track out the static way, every tile shown — and the bento as the
 *  static tree draws it (rank 11): laid by its content in two bands, the index's value at the display role. The
 *  short-window spacer is not drawn and the room's layer stays in the flow. */
const NO_SCRIPT =
  '.landing-hero{height:auto!important}.landing-hero [data-landing-stage]{position:relative!important;height:auto!important}' +
  '.landing-hero [data-landing-hero-layer]{position:relative!important;height:auto!important}.landing-hero [data-landing-track-spacer]{display:none!important}' +
  '.landing-hero [data-landing-tiles]{position:relative!important;inset:auto!important;height:auto!important;min-height:0!important;grid-template-rows:none!important;grid-auto-rows:min-content!important}' +
  '.landing-hero [data-landing-tiles]>[data-landing-tile]{grid-row:auto!important}' +
  '.landing-hero [data-landing-index-value]{font-size:var(--text-display)!important;line-height:var(--text-display--line-height)!important}' +
  '.landing-hero .landing-hero-tile{opacity:1!important;translate:none!important}.landing-hero [data-landing-chart-area]{display:none}'

type StageProps = Omit<HeroSceneProps, 'tiles'>

/** The room: the h1, the line, the one filled button and the never line — centred in the stage, over the band. */
function Room({ title, description, never, ctaLabel, ctaHref, fade }: Pick<StageProps, 'title' | 'description' | 'never' | 'ctaLabel' | 'ctaHref'> & { fade: boolean }) {
  return (
    <div
      className={cn('relative z-10 flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-6 px-4 pb-16 pt-16 text-center md:px-6', fade && 'landing-hero-fade pointer-events-auto')}
      data-landing-hero-text=""
    >
      <LitLetters text={title} />
      <p className="landing-enter m-0 max-w-2xl text-headline text-muted-foreground" style={ENTER.lede}>{description}</p>
      <Button asChild className="landing-enter h-11 rounded-lg px-5" style={ENTER.cta}>
        <Link href={ctaHref} data-landing-cta="request-access">
          {ctaLabel}
        </Link>
      </Button>
      <p className="landing-enter m-0 max-w-xl text-footnote text-muted-foreground" style={ENTER.never}>{never}</p>
    </div>
  )
}

/** The band (named apart from the chart library's band component): the stage's backdrop at its foot, under the room —
 *  the chart in its static frame (what the morph measures) and its moving wrapper (what the morph transforms, and the
 *  one element that carries the top fade). */
function BandFigure({ figureLabel, indexValues, indexMarks, still, frame }: Pick<StageProps, 'figureLabel' | 'indexValues' | 'indexMarks'> & { still: boolean; frame?: Ref<HTMLDivElement> }) {
  const moves = frame !== undefined
  return (
    <div className="absolute inset-x-0 bottom-0 z-0" data-landing-band-figure="">
      {/* No caption on the first screen (the founder, 16 Oct 2026, part 1f: "remove the part shown"); the caption
          lives in the index tile, where the chart lands. */}
      <div ref={frame} className="w-full" data-landing-band-frame="">
        <div className={cn('landing-band-fade', moves && 'landing-hero-chart')} data-landing-chart-move="">
          <IndexChart values={indexValues} marks={indexMarks} label={figureLabel} still={still} className={BAND} />
        </div>
      </div>
    </div>
  )
}

/** The index cell: the chart's caption, then (in the scroll tree) the free area whose slot the chart lands in. In the
 *  static tree it is the caption alone, its value at the display role. */
function IndexCell({ caption, area, slot }: { caption: ReactNode; area?: Ref<HTMLDivElement>; slot?: Ref<HTMLDivElement> }) {
  const moves = area !== undefined
  return (
    <div
      className={cn(CELL, moves ? PLACE.index : STATIC_PLACE.index, 'flex flex-col gap-4 p-5 text-card-foreground md:p-6', moves ? 'landing-hero-tile' : STATIC_VALUE)}
      style={moves ? ({ '--i': 0 } as CSSProperties) : undefined}
      data-landing-tile="index"
    >
      <div className="flex justify-end" data-landing-tile-caption="">
        {caption}
      </div>
      {moves && (
        <div ref={area} className="flex min-h-0 w-full flex-1 items-end" data-landing-chart-area="">
          <div ref={slot} className="h-0 w-full shrink-0" data-landing-chart-slot="" />
        </div>
      )}
    </div>
  )
}

function Cell({ tile, wide, moves }: { tile: HeroTile; wide: boolean; moves: boolean }) {
  return (
    <div
      className={cn(CELL, moves ? PLACE[tile.slug] : STATIC_PLACE[tile.slug], moves && 'landing-hero-tile')}
      style={moves ? ({ '--i': STAGGER[tile.slug] } as CSSProperties) : undefined}
      data-landing-tile={tile.slug}
    >
      {wide ? tile.wide : tile.narrow}
    </div>
  )
}

export function HeroScene({ tiles, ...stage }: HeroSceneProps) {
  const reduced = useMediaQuery(REDUCE)
  const wide = useMediaQuery(MD, { defaultValue: true })
  const section = useRef<HTMLElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const band = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const covered = useScrollProgress(!reduced, { section, stage: pin, band, area, slot })
  // The hydration flag (rank 14): the landing's first client effect. app/globals.css shows the parts the sections hold
  // at nothing after 6 s while <html> lacks it.
  useEffect(() => {
    document.documentElement.dataset.hydrated = ''
  }, [])

  if (reduced) {
    return (
      <section data-landing-section="hero" id="hero" data-theme="dark" data-landing-hero="static" style={STAGE}>
        <div className="relative flex min-h-svh w-full flex-col" style={GROUND} data-landing-stage="" data-landing-hero-layer="">
          <Room {...stage} fade={false} />
          <BandFigure {...stage} still />
        </div>
        <div className={STATIC_GRID} data-landing-tiles="" data-landing-band="">
          <IndexCell caption={stage.figureCaption} />
          {tiles.map((t) => (
            <Cell key={t.slug} tile={t} wide={wide} moves={false} />
          ))}
        </div>
      </section>
    )
  }

  return (
    <section
      ref={section}
      data-landing-section="hero"
      id="hero"
      data-theme="dark"
      data-landing-hero="scroll"
      data-landing-morph="start"
      className="landing-hero relative h-[180svh] md:h-[190svh]"
      style={STAGE}
    >
      <noscript>
        <style>{NO_SCRIPT}</style>
      </noscript>
      <div ref={pin} className="sticky top-0 h-svh w-full" style={GROUND} data-landing-stage="">
        <div className="pointer-events-none relative z-10 flex h-full min-h-svh w-full flex-col" data-landing-hero-layer="">
          <Room {...stage} fade />
          <BandFigure {...stage} still={false} frame={band} />
        </div>
        <div className={cn(GRID, 'absolute inset-0 z-0')} data-landing-tiles="" data-landing-band="" aria-hidden={covered || undefined} inert={covered}>
          <IndexCell caption={stage.figureCaption} area={area} slot={slot} />
          {tiles.map((t) => (
            <Cell key={t.slug} tile={t} wide={wide} moves />
          ))}
        </div>
      </div>
      {/* The short window's spacer (app/globals.css): from `md`, under 700 px tall, the stage holds the whole bento and the
          track is the stage plus this 90svh, so the travel stays 90svh. Not drawn anywhere else. */}
      <div className="hidden" aria-hidden="true" data-landing-track-spacer="" />
    </section>
  )
}
