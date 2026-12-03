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
       control radius) and the never line, the same words at the same sizes (since part 9, 18 Oct 2026, the lede and the
       never line at the landing editorial scale, app/globals.css: `landing-t-lede` in `max-w-3xl` and `landing-t-label`
       in `max-w-2xl`; the h1 and the button unchanged) — centred in the stage as a whole
       (`pt-16 pb-16`: clear of the overlay header, the same room below), OVER the band. ONE EXCEPTION (part 9): from
       `md` on a stage under 700 px tall — the founder's 1000 × 540 pane, where the band is short and its plot sits at
       42 % (lib/landing/chart-geometry.ts SHORT_BAND) — the larger lede and never line pushed the never line's foot to
       y 391 (405 with the Turkish lede on two lines) over candles that start at 392 under its now 438 px span, so
       there the room is tighter and raised 16 px (SHORT_ROOM: `gap-4`, `pb-24`): the foot at 363 (377), clear of the
       candles by 29 (15) px (tests/unit/landing/chart-geometry.test.ts, the short stage). The band is <IndexChart>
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
     · THE TILES ARE TWO (part 8, 18 Oct 2026). The founder, shown part 1c's five: "what's this screen for, maybe we can
       change it because we already explain all those on our landing page later on". He chose "index + what changes
       hands", and added: "we target from all providers like openai, anthropic, elevenlabs and etc. all". The INDEX cell
       is the scene's own: the chart's caption over the chart's slot. The PROVIDERS tile is the page's
       (components/landing/hero-tiles/providers.tsx): rendered on the server at its desktop and phone layouts and handed
       over, and this file shows the one the viewport needs. The transfer, quotes, consent and audiences tiles are
       retired (their files deleted): the how and who sections tell each of them. From `md` the bento is ONE BAND of
       eight columns, the index five of them (about 62 %) and the providers three, as tall as the index cell's content
       (its caption over a chart area of the band's aspect) and centred in the stage (part 8b, below); below `md` the
       index takes what the providers tile, as tall as its content, leaves of the screen. A cell is `rounded-xl bg-card
       overflow-hidden` (the container tier, docs/ui-rules.md §11) and nothing else: no border, ring or shadow — a tile
       is told from the stage by its fill.
     · WHERE THE CHART LANDS (part 8; part 8b, 18 Oct 2026, the orchestrator's capture). The mechanism is part 1e's,
       untouched: the slot is the largest box of the band's aspect at the foot of the index cell's free area, measured
       by the hook. Part 8 made the bento one row a screen tall, so at 1440 × 900 the index cell was 874 × 868, its slot
       width-bound (826 × 320) at the cell's foot, and 374 px of dead air stood between the caption and the chart; the
       providers tile held its label at the top and its names at the foot with about 500 px of nothing between. The
       founder had rejected exactly that twice: "too bad whitespace usage" (part 2b) and "it looks like you randomly
       placed assets" (the closing, 5d). So from `md` the grid (still `h-svh`, the stage's height) holds one `auto`
       row centred in it (`md:grid-rows-[auto] md:content-center`), and the free area is a box of the band's own
       aspect as wide as the cell (`md:aspect-(--band-aspect)`, the number the hook writes; `md:flex-initial`, so it
       neither grows nor keeps air): the slot fills it, and the chart sits under the caption with only the gap-4
       between them. From the classes (`p-6` from `md`, `p-5` below; the band vw × max(380, 0.62 vh); the index cell
       48 + the caption + 16 + the area's height; the hook measures the real boxes). THE CAPTION (part 9, 18 Oct 2026, the
       landing editorial scale) is no longer a fixed 110 px: its label and its day line `landing-t-label` (1.4 a line),
       its value `landing-t-value` (1.1), its last line `landing-t-line` (1.45) in `max-w-sm` (384 px) — "Sell what you
       won't use, or buy what others can spare." is about 24.6 em, the Turkish line 27.6, so two lines at every window —
       and three gap-1s: 2 × 1.4 label + 1.1 value + 2 × 1.45 line + 12 = 165 px at 1728, 156 at 1440, 151 at 1280, 142
       at 1000, 137 at 844, 135 at 768, 133 at 390. Its words grew, the slot did not: the area is the cell's width at the
       band's aspect, so the band grows by the caption's growth and stays centred:
         – 1728 × 975 (the founder's window): the index 1054 × 581, the area 1006 × 352; the providers tile (626 wide: the
           display role) needs 362; the cells at y 197 … 778.
         – 1440 × 900: the index cell 874 × 540, the area 826 × 320; the providers tile needs 358 (518 wide: the display
           role) and its rows share the rest (part 8d); the cells at y 180 … 720. The 1440 × 558 band lands as 826 × 320
           at (40, 376), scale 0.574: its top edge ends 34 px under the band's (342) and its foot rises 204 px (900 → 696).
         – 1280 × 700: the index 774 × 461, the slot 726 × 246 at (40, 310); the cells at y 120.
         – 1000 × 540: the index 599 × 415; the 1000 × 380 band lands as 551 × 209 at (40, 244). The providers tile
           (353 px wide, the title role) needs about 327 px of the band's 415; the cells at y 63 … 477.
         – 768 × 1024: the index 454 × 534 (the area 406 × 336), the providers cell 266 wide; the cells at y 245.
         – 390 × 844: below `md` the providers tile, its names in two columns at the callout role with their marks, is
           about 240 px tall (one column under a 19.5 rem content box); the index is 358 × 556, its area 318 × 368, and the
           390 × 422 band lands as 318 × 344, part 1g's size.
     · THE SHORT WINDOW (the audit of 17 Oct 2026, rank 7) IS RETIRED (part 8). From `md` and under 700 px tall the five
       tiles did not fit one screen, so app/globals.css laid them in two bands that ran past the screen's foot, and the
       track added a 90svh spacer under the stage. Two tiles fit: at 1000 × 540 the slot is 209 px tall (over 180) and
       the providers tile needs 327 of the band's 415 px. So that block, the spacer and their no-JavaScript rules are
       deleted, and every window keeps its one bento on one screen and a 90svh travel. A phone on its side, 844 × 390,
       is the tightest: the providers tile needs about 325 px there (357 with the grid's 32), about 33 px clear. It is
       also what meets the index cell's cap (part 8b), `md:max-h-[calc(100svh-2rem)]`, the stage less its gutters: its
       natural cell would be 405 px (378 before part 9's caption), the cap is 358, so the area shrinks to 158 px and the
       slot is height-bound, 349.8 × 157.5, at the area's bottom-left — still over 150 px tall; the band is the cap's
       height, at y 16.

   THE BEACON'S TARGET (part 4, 17 Oct 2026): the bento's grid — the element that carries `data-landing-tiles` — also carries
   `data-landing-band`, the hook components/landing/beacon.tsx reads for its `band` event (the old published band, which
   carried it before, is retired). The reduced-motion tree below and the scroll tree each draw ONE such grid and only one
   of the two is ever in the DOM, so `document.querySelector` finds exactly one; were both ever drawn, the first in DOM
   order (the static tree's) would win. The scroll tree's grid is `inert` until the first scroll brings the tiles in; the
   beacon waits for that, see its comment.

   REDUCED MOTION gets the static tree: the stage (the room over the band, the same backdrop, the chart finished at
   once — `still`) in the flow at the screen's height, then the bento in the flow: the index cell with its caption only (no second
   chart: the one-chart rule) and the providers tile. No track, nothing sticky, no `--p`. WITHOUT JAVASCRIPT the track
   is served and a <noscript> rule lays it out the static way.

   THE STATIC BENTO (the audit of 17 Oct 2026, rank 11; two tiles since part 8). It was the scroll tree's grid, a screen
   tall, so with no chart to land in it the index cell was a 1050 × 580 px dark box with four small lines in its corner,
   which reads as a failed load. So it is laid by its content: no `h-svh` and no fractional rows (`auto-rows-min`). From
   `md` it is one band, the index and the providers side by side, as tall as the providers tile; below `md` the index,
   then the providers. The caption's value (`data-landing-index-value`, the page's span) is held at the landing's value
   step (`landing-t-value`, part 9; the page sets it there in both trees, and this tree holds it whatever the page's
   class), so the tile shows the number. At 1440 × 900 the band comes to about 358 px, the providers tile's (the index
   cell 48 + 156; 390 with the gutters; the five tiles' two bands came to 628). The page still draws one chart.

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

export const TILE_SLUGS = ['index', 'providers'] as const
export type TileSlug = (typeof TILE_SLUGS)[number]
/** The cells the page renders; the index cell is the scene's own (the chart's caption over the chart's slot). */
export type PageTileSlug = Exclude<TileSlug, 'index'>
/** One bento cell: its content from `md` up and below it. */
export type HeroTile = { slug: PageTileSlug; wide: ReactNode; narrow: ReactNode }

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
   *  (app/[locale]/(landing)/page.tsx): the index tile's caption (since part 1f the band on the first screen carries none). Its
   *  value carries `data-landing-index-value`, which the static tree holds at the landing's value step (part 9). */
  figureCaption: ReactNode
  /** The page's cells — the providers tile since part 8 — in TILE_SLUGS order. */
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

/** The bento (the scroll tree, part 8; part 8b): eight columns in a grid the screen's height, a 16 px gutter; from `md`
 *  one `auto` row — a band as tall as its content — centred in it (`align-content: center`); below it the index over
 *  the providers tile, which is as tall as its content. */
const GRID = 'grid h-svh w-full grid-cols-8 grid-rows-[minmax(0,1fr)_auto] gap-4 p-4 md:grid-rows-[auto] md:content-center'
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
/** Each cell's place in the grid, in both trees (part 8): from `md` the index five columns of eight and the providers
 *  three, one row; below `md` each the whole width, the index first. No row spans. */
const PLACE: Record<TileSlug, string> = {
  index: 'col-span-8 md:col-span-5',
  providers: 'col-span-8 md:col-span-3',
}
/** The static index cell holds the caption's value at the landing's value step (part 9, app/globals.css
 *  `landing-t-value`; the page's span carries the attribute and the same class). */
const STATIC_VALUE = '[&_[data-landing-index-value]]:landing-t-value'
/** The order the page's tiles fade in, after the index tile (`--i` 0): the providers tile next. */
const STAGGER: Record<PageTileSlug, number> = { providers: 1 }

/** Without JavaScript nothing writes `--p`: lay the track out the static way, every tile shown — and the bento as the
 *  static tree draws it (rank 11): laid by its content, the index's value at the landing's value step (part 9:
 *  `--landing-value`, the custom property the `landing-t-value` utility reads, with the utility's 1.1 leading). */
const NO_SCRIPT =
  '.landing-hero{height:auto!important}.landing-hero [data-landing-stage]{position:relative!important;height:auto!important}' +
  '.landing-hero [data-landing-tiles]{position:relative!important;inset:auto!important;height:auto!important;min-height:0!important;grid-template-rows:none!important;grid-auto-rows:min-content!important}' +
  '.landing-hero [data-landing-index-value]{font-size:var(--landing-value)!important;line-height:1.1!important}' +
  '.landing-hero .landing-hero-tile{opacity:1!important;translate:none!important}.landing-hero [data-landing-chart-area]{display:none}'

type StageProps = Omit<HeroSceneProps, 'tiles'>

/** From `md` on a stage under 700 px tall (the short band, its plot at 42 %), the room is tighter and raised 16 px, so
 *  part 9's never line clears the candles under it (see THE FIRST SCREEN above). */
const SHORT_ROOM = 'md:[@media(max-height:699.98px)]:gap-4 md:[@media(max-height:699.98px)]:pb-24'

/** The room: the h1, the line, the one filled button and the never line — centred in the stage, over the band. */
function Room({ title, description, never, ctaLabel, ctaHref, fade }: Pick<StageProps, 'title' | 'description' | 'never' | 'ctaLabel' | 'ctaHref'> & { fade: boolean }) {
  return (
    <div
      className={cn('relative z-10 flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-6 px-4 pb-16 pt-16 text-center md:px-6', SHORT_ROOM, fade && 'landing-hero-fade pointer-events-auto')}
      data-landing-hero-text=""
    >
      <LitLetters text={title} />
      <p className="landing-enter m-0 max-w-3xl landing-t-lede text-muted-foreground" style={ENTER.lede}>{description}</p>
      <Button asChild className="landing-enter h-11 rounded-lg px-5" style={ENTER.cta}>
        <Link href={ctaHref} data-landing-cta="request-access">
          {ctaLabel}
        </Link>
      </Button>
      <p className="landing-enter m-0 max-w-2xl landing-t-label text-muted-foreground" style={ENTER.never}>{never}</p>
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

/** The scroll tree's index cell from `md` (part 8b): never taller than the stage less its gutters. */
const INDEX_CAP = 'md:max-h-[calc(100svh-2rem)]'
/** The free area (part 8b): below `md` it fills the cell (`flex-1`); from `md` it is a box of the band's aspect as wide
 *  as the cell (`--band-aspect`, written by the hook), shrinkable under the cap and never grown (`flex: 0 1 auto`); the
 *  hook-sized slot at its foot (`items-end`), the area at the cell's foot should the row outgrow it (`mt-auto`). */
const AREA = 'mt-auto flex min-h-0 w-full flex-1 items-end md:flex-initial md:aspect-(--band-aspect)'

/** The index cell: the chart's caption, then (in the scroll tree) the free area whose slot the chart lands in. In the
 *  static tree it is the caption alone, its value at the landing's value step. */
function IndexCell({ caption, area, slot }: { caption: ReactNode; area?: Ref<HTMLDivElement>; slot?: Ref<HTMLDivElement> }) {
  const moves = area !== undefined
  return (
    <div
      className={cn(CELL, PLACE.index, 'flex flex-col gap-4 p-5 text-card-foreground md:p-6', moves ? `landing-hero-tile ${INDEX_CAP}` : STATIC_VALUE)}
      style={moves ? ({ '--i': 0 } as CSSProperties) : undefined}
      data-landing-tile="index"
    >
      <div className="flex justify-end" data-landing-tile-caption="">
        {caption}
      </div>
      {moves && (
        <div ref={area} className={AREA} data-landing-chart-area="">
          <div ref={slot} className="h-0 w-full shrink-0" data-landing-chart-slot="" />
        </div>
      )}
    </div>
  )
}

function Cell({ tile, wide, moves }: { tile: HeroTile; wide: boolean; moves: boolean }) {
  return (
    <div
      className={cn(CELL, PLACE[tile.slug], moves && 'landing-hero-tile')}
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
    </section>
  )
}
