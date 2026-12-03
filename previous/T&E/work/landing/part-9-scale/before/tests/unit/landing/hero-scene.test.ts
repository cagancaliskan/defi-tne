/* <HeroScene> — the landing's first screen and first scroll (components/landing/hero-scene.tsx; the landing
   rebuild, part 1c, 16 Oct 2026; the first scroll rebuilt in part 1e, the same day). Rendered to static markup —
   `createElement`, not JSX: vitest collects *.test.ts, and the house renders components in node
   (tests/unit/charts/workspace-render.test.ts).

     · THE STATIC TREE (reduced motion): the stage (the room and the band) in the flow, then the bento in the flow —
       the index cell with its caption and no second chart, then the providers tile (part 8, 18 Oct 2026: two cells) —
       no track, nothing sticky, no `.landing-hero` (so no `--p`), and ONE h1 whose accessible name is the title
       exactly; since the audit of 17 Oct 2026 (rank 11) the bento is laid by its content — no `h-svh`, no fractional
       rows, no row spans (one band from md) — and the index cell sets its value at the display role;
     · THE SCROLL TREE (part 1e, the founder: "making the whole page scale down looks like a cheap powerpoint design,
       make the morph more homogeneous"): one dark section (`data-theme="dark"`) that is the track, one sticky stage
       (never `fixed`), the text fading (`.landing-hero-fade`; the band carries no caption since part 1f), the chart's wrapper moving
       (`.landing-hero-chart`), the bento behind them `absolute`, inert and aria-hidden at the start, a grid the screen's
       height that holds, from md, one band centred in it (part 8: the index five columns of eight, the providers three;
       part 8b, 18 Oct 2026: the band as tall as its content, the index cell capped at the stage less its gutters, its
       free area of the band's aspect), the index cell first, holding the caption and the chart's slot, the providers
       tile after it by `--i`; `data-landing-morph="start"`; no short-window
       spacer (rank 7's two bands are retired in part 8: two tiles fit one screen at 1000 × 540); the no-JS rule lays
       the bento out as the static tree does;
     · BOTH: Request access is the stock Button over the locale Link (`data-slot="button"`,
       `data-variant="default"`, `data-landing-cta`); the figure is ONE canvas inside the one `[data-chart]`
       wrapper, `role="img"` named by the figure label; the band is the stage's BACKDROP (part 1g, 17 Oct 2026):
       `absolute` at the stage's foot, edge to edge, 62svh from `md` (never under 380 px), 50svh below (never under
       280 px), under the room (`z-0` under `z-10`), the room centred in the stage (`pt-16 pb-16`), the top fade on
       ONE element (the chart's moving wrapper), with no caption beside it (the caption lives in the index tile);
       the chart's inks carry no red (`CHART_INKS`: a fall is the muted ink, never `--down`); every letter carries
       its own `--lit-delay`, and the shuffle is the same on every render (server = browser);
     · THE MORPH'S MATHS (components/landing/use-scroll-progress.ts): a quadratic ease-out (the audit, rank 8: the
       cubic hid the hero's one button after 127 px), the start / moving / end thresholds, the track's progress, the
       slot fitted to the band's aspect and the chart's move (one uniform scale, the top-left corner's travel) — with
       the layouts worked through (part 8b's centred band: at 1440 × 900 the backdrop lands as 826 × 320 right under
       the caption; the 1000 × 540, 1280 × 700, 768 × 1024 and 844 × 390 bands, the last at the cell's cap; and, the
       phone's names in two columns, 318 × 344 at 390 × 844 as in part 1g), and the hook's one new number,
       `--band-aspect`, written before the area is measured;
     · THE STYLESHEET (app/globals.css, read as text): no short-window block (retired in part 8), and the hydration
       failsafe (rank 14) — which holds exactly the rules that keep parts at nothing until <LitOnView>, and not the
       h1's load letters.

   The media queries are mocked at the hook (components/ui/marquee-utils/use-media-query.ts): a static render
   never calls matchMedia — `useSyncExternalStore` takes the hook's server answer — so the hook is the seam a
   node render can turn. The chart's canvas is drawn in an effect, which a static render never runs (its geometry
   is held by tests/unit/landing/chart-geometry.test.ts); so are the scroll hook's measurements. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const s = vi.hoisted(() => ({ reduce: false, md: true }))

vi.mock('@/components/ui/marquee-utils/use-media-query', () => ({
  useMediaQuery: (query: string) => (query === '(prefers-reduced-motion: reduce)' ? s.reduce : query === '(min-width: 768px)' ? s.md : false),
}))

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
}))

const { HeroScene, TILE_SLUGS } = await import('@/components/landing/hero-scene')
const { CHART_INKS } = await import('@/components/landing/index-chart')
const { litWords, litOrder, LIT_START, LIT_STEP } = await import('@/components/landing/lit-letters')
const { chartMove, easeOutQuad, fitSlot, morphState, trackProgress, MORPH_EDGE, TEXT_GONE, TILES_FROM } = await import('@/components/landing/use-scroll-progress')

const ROOT = join(__dirname, '..', '..', '..')
const EN = JSON.parse(readFileSync(join(ROOT, 'messages', 'en', 'landing.json'), 'utf8')) as {
  lede: string
  requestAccess: string
  hero: { title: string; figureLabel: string; lede: string }
}
const CSS = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')
const PAGE_TILES = TILE_SLUGS.filter((t) => t !== 'index')

function render(): string {
  return renderToStaticMarkup(
    h(HeroScene, {
      title: EN.hero.title,
      description: EN.hero.lede,
      never: 'We are never a party to a transfer, and never hold keys or money.',
      ctaLabel: EN.requestAccess,
      ctaHref: '/signup',
      figureLabel: EN.hero.figureLabel,
      // The page's caption carries digits (the value, the day) inside its `[data-landing-data]` block.
      figureCaption: h('div', { 'data-landing-data': '', 'data-probe': 'caption' }, h('span', { 'data-landing-index-value': '' }, 'D2 · 0.6244')),
      indexValues: [1, 3, 2, 5, 4, 6, 5, 7],
      tiles: PAGE_TILES.map((slug) => ({ slug, wide: h('p', { 'data-probe': `${slug}-wide` }, slug), narrow: h('p', { 'data-probe': `${slug}-narrow` }, slug) })),
    }),
  )
}

/* ── a small reader for static markup ─────────────────────────────────────────────────────── */

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])

function decode(t: string): string {
  return t.replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}

/** What assistive technology reads of `html`: no `aria-hidden="true"` subtree, no style. */
function accessibleText(html: string): string {
  const hidden: boolean[] = [false]
  let out = ''
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, close, tag, attrs, self, text] = m
    if (text !== undefined) {
      if (!hidden[hidden.length - 1]) out += decode(text)
      continue
    }
    if (close) {
      hidden.pop()
      continue
    }
    const hide = hidden[hidden.length - 1]! || /aria-hidden="true"/.test(attrs!) || tag === 'style'
    if (!self && !VOID.has(tag!.toLowerCase())) hidden.push(hide)
  }
  return out.replace(/\s+/g, ' ').trim()
}

/** The first `<tag …>…</tag>` in `html` (no nesting of the same tag). */
function element(html: string, tag: string): string {
  const m = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?</${tag}>`).exec(html)
  return m ? m[0] : ''
}

/** The element whose opening tag matches `open`, with everything inside it (div nesting counted). */
function subtree(html: string, open: RegExp): string {
  const m = open.exec(html)
  if (!m) return ''
  let depth = 0
  const re = /<(\/?)div\b[^>]*>/g
  re.lastIndex = m.index
  for (let t = re.exec(html); t; t = re.exec(html)) {
    depth += t[1] ? -1 : 1
    if (depth === 0) return html.slice(m.index, t.index + t[0].length)
  }
  return html.slice(m.index)
}

/** The opening tag of the first element carrying `attr`. */
const tagWith = (html: string, attr: string): string => new RegExp(`<[a-z]+[^>]*${attr}[^>]*>`).exec(html)?.[0] ?? ''

const count = (html: string, re: RegExp) => [...html.matchAll(new RegExp(re.source, 'g'))].length

beforeEach(() => {
  s.reduce = false
  s.md = true
})

describe('the static tree (reduced motion)', () => {
  it('lays the stage and then the bento in the flow: no track, nothing sticky, nothing fixed, no --p', () => {
    s.reduce = true
    const html = render()
    const section = tagWith(html, 'data-landing-section="hero"')
    expect(section).toMatch(/data-landing-hero="static"/)
    expect(section, 'one dark surface in both themes').toMatch(/data-theme="dark"/)
    expect(section, 'no .landing-hero class: no --p').not.toMatch(/class="[^"]*\blanding-hero\b/)
    expect(count(html, /data-landing-tile="/)).toBe(2)
    expect([...TILE_SLUGS]).toEqual(['index', 'providers'])
    expect(TILE_SLUGS.map((t) => html.includes(`data-landing-tile="${t}"`))).toEqual([true, true])
    expect(html).not.toMatch(/\bsticky\b/)
    expect(html).not.toMatch(/position:\s*fixed/)
    expect(html).not.toMatch(/h-\[2[24]0svh\]|landing-hero-(?:fade|chart|tile)|data-landing-morph/)
    expect(html, 'the tiles are readable: not inert, not hidden').not.toMatch(/\binert\b|data-landing-tiles=""[^>]*aria-hidden/)
    expect(html, 'no track, so no spacer').not.toMatch(/data-landing-track-spacer/)
    expect(html.indexOf('data-landing-tiles=""'), 'the bento follows the stage').toBeGreaterThan(html.indexOf('data-landing-band-figure'))
    expect(html, 'the beacon\'s band target is the bento grid (part 4, 17 Oct 2026)').toMatch(/data-landing-tiles=""[^>]*data-landing-band=""|data-landing-band=""[^>]*data-landing-tiles=""/)
  })

  it('the index cell shows the caption only: no second chart and no slot (the one-chart rule)', () => {
    s.reduce = true
    const html = render()
    const index = subtree(html, /<div[^>]*data-landing-tile="index"[^>]*>/)
    expect(index).toMatch(/data-landing-tile-caption=""/)
    expect(index).toContain('data-probe="caption"')
    expect(index).not.toMatch(/data-chart|<canvas|data-landing-chart-slot/)
    expect(index, 'no free area, so no aspect box (part 8b: the scroll tree\'s alone)').not.toMatch(/data-landing-chart-area|band-aspect/)
    expect(count(html, /data-chart=""/)).toBe(1)
  })

  it('the bento is laid by its content (rank 11): no screen height, no fractional rows, no row spans — one band from md', () => {
    s.reduce = true
    const html = render()
    const grid = /<div class="([^"]*)" data-landing-tiles=""/.exec(html)
    expect(grid, 'the bento grid').not.toBeNull()
    const cls = grid![1]!.split(/\s+/)
    expect(cls).toEqual(expect.arrayContaining(['grid', 'w-full', 'grid-cols-8', 'auto-rows-min', 'gap-4', 'p-4']))
    expect(cls.filter((c) => /^h-svh$|^min-h-svh$|^grid-rows-|^absolute$/.test(c)), 'not a screen tall, no fractional rows').toEqual([])
    const cells = [...html.matchAll(/<div class="([^"]*)"[^>]*data-landing-tile="([a-z]+)"/g)].map((m) => [m[2], m[1]!])
    expect(cells.map(([slug]) => slug)).toEqual([...TILE_SLUGS])
    for (const [slug, c] of cells) expect(c!.split(/\s+/).filter((t) => /(?:^|:)row-span-/.test(t)), `${slug}: no row span`).toEqual([])
    // The columns are the scroll tree's (part 8): the index five of eight from md and the providers three — one band,
    // the index first, their edges lined up — and each the whole width below md, the index over the providers.
    const cols = Object.fromEntries(cells.map(([slug, c]) => [slug, c!.split(/\s+/).filter((t) => /(?:^|:)col-span-|^hidden$|^md:block$/.test(t)).join(' ')]))
    expect(cols).toEqual({
      index: 'col-span-8 md:col-span-5',
      providers: 'col-span-8 md:col-span-3',
    })
  })

  it('the index cell shows the number: the caption\'s value at the display role, the tile no taller than its band', () => {
    s.reduce = true
    const html = render()
    const index = decode(/<div class="([^"]*)"[^>]*data-landing-tile="index"/.exec(html)![1]!).split(/\s+/)
    expect(index, 'the value (the page\'s span) at the display role').toContain('[&_[data-landing-index-value]]:text-display')
    expect(index.filter((c) => /^(?:md:)?(?:h-|min-h-|max-h-)|^flex-1$/.test(c)), 'no height of its own and no cap: its band\'s').toEqual([])
    expect(subtree(html, /<div[^>]*data-landing-tile="index"[^>]*>/)).toContain('data-landing-index-value=""')
  })

  it('draws exactly one h1, named by the title exactly', () => {
    s.reduce = true
    const html = render()
    expect(count(html, /<h1\b/)).toBe(1)
    expect(accessibleText(element(html, 'h1'))).toBe(EN.hero.title)
  })

  it('shows the providers tile at the layout the viewport needs, in both trees', () => {
    for (const reduce of [true, false]) {
      s.reduce = reduce
      s.md = true
      const desk = render()
      expect(desk).toMatch(/data-probe="providers-wide"/)
      expect(desk).not.toMatch(/data-probe="providers-narrow"/)
      s.md = false
      const phone = render()
      expect(phone).toMatch(/data-probe="providers-narrow"/)
      expect(phone).not.toMatch(/data-probe="providers-wide"/)
    }
  })

  it('the retired tiles are gone from both trees: no consent, audiences, ticket or quotes cell (part 8)', () => {
    for (const reduce of [true, false]) {
      s.reduce = reduce
      expect(render()).not.toMatch(/data-landing-tile="(?:consent|audiences|ticket|quotes)"/)
    }
  })
})

describe('the scroll tree', () => {
  it('one dark section is the track; inside it one sticky stage, never fixed; it starts at "start"', () => {
    const html = render()
    const section = tagWith(html, 'data-landing-section="hero"')
    expect(section).toMatch(/data-landing-hero="scroll"/)
    expect(section).toMatch(/data-theme="dark"/)
    expect(section).toMatch(/data-landing-morph="start"/)
    expect(section).toMatch(/class="landing-hero relative h-\[180svh\] md:h-\[190svh\]"/)
    expect(section, 'the stage ground on the section').toMatch(/background-color:var\(--landing-stage-0\)/)
    expect(tagWith(html, 'data-landing-stage=""')).toMatch(/class="sticky top-0 h-svh w-full"/)
    expect(html).not.toMatch(/position:\s*fixed|\bfixed\b/)
    expect(count(html, /data-landing-tile="/)).toBe(2)
    expect(count(html, /<h1\b/)).toBe(1)
    expect(accessibleText(element(html, 'h1'))).toBe(EN.hero.title)
  })

  it('nothing scales as a layer: the text fades, the chart\'s wrapper alone moves', () => {
    const html = render()
    expect(tagWith(html, 'data-landing-hero-text=""')).toMatch(/\blanding-hero-fade\b/)
    expect(count(html, /\blanding-hero-fade\b/), 'only the text block fades (the band carries no caption since part 1f)').toBe(1)
    const move = subtree(html, /<div[^>]*data-landing-chart-move=""[^>]*>/)
    expect(move).toMatch(/^<div class="landing-band-fade landing-hero-chart"/)
    expect(count(move, /data-chart=""/), 'the chart is inside the moving wrapper').toBe(1)
    expect(count(html, /\blanding-hero-chart\b/)).toBe(1)
    expect(html, 'the layer is not scaled by anyone: no scale or translate inline').not.toMatch(/style="[^"]*(?:scale|translate)/)
  })

  it('no short-window spacer (part 8): the track holds the stage alone', () => {
    const html = render()
    expect(html).not.toMatch(/data-landing-track-spacer/)
    const section = subtree(html.replace(/<section\b/, '<div').replace(/<\/section>/, '</div>'), /<div[^>]*data-landing-section="hero"[^>]*>/)
    const stage = subtree(section, /<div[^>]*data-landing-stage=""[^>]*>/)
    expect(section.endsWith(`${stage}</div>`), 'the stage is the track\'s last child').toBe(true)
  })

  it('the scroll tree\'s bento is part 8b\'s: a grid the screen\'s height holding, from md, one content-sized band centred in it (index five columns, providers three); the index over the providers below md', () => {
    const html = render()
    expect(/<div class="([^"]*)" data-landing-tiles=""/.exec(html)![1]).toBe('grid h-svh w-full grid-cols-8 grid-rows-[minmax(0,1fr)_auto] gap-4 p-4 md:grid-rows-[auto] md:content-center absolute inset-0 z-0')
    const index = /<div class="([^"]*)"[^>]*data-landing-tile="index"/.exec(html)![1]!
    const providers = /<div class="([^"]*)"[^>]*data-landing-tile="providers"/.exec(html)![1]!
    expect(index).toMatch(/\bcol-span-8 md:col-span-5\b/)
    expect(providers).toMatch(/\bcol-span-8 md:col-span-3\b/)
    for (const c of [index, providers]) expect(c.split(/\s+/).filter((t) => /(?:^|:)row-span-/.test(t)), 'no row span').toEqual([])
    expect(html.indexOf('data-landing-tile="index"'), 'the index first: the phone\'s top cell, the desk\'s left one').toBeLessThan(html.indexOf('data-landing-tile="providers"'))
    expect(index, 'the value keeps its caption size while the chart lands').not.toMatch(/index-value/)
  })

  /* Part 8b (18 Oct 2026, the orchestrator's capture: at 1440 × 900 part 8's screen-tall index cell left 374 px of air
     between the caption and the chart). From md the free area is a box of the band's aspect (`--band-aspect`, the hook's
     number) as wide as the cell, so the slot fills it; the cell is capped at the stage less its gutters. Below md the
     area fills the cell as before (`flex-1`). */
  it('the index cell is capped at the stage less its gutters from md, and its free area takes the band\'s aspect there (part 8b)', () => {
    const html = render()
    const index = /<div class="([^"]*)"[^>]*data-landing-tile="index"/.exec(html)![1]!.split(/\s+/)
    expect(index).toContain('md:max-h-[calc(100svh-2rem)]')
    expect(index, 'the cell stays a flex column: caption, gap-4, area').toEqual(expect.arrayContaining(['flex', 'flex-col', 'gap-4', 'p-5', 'md:p-6']))
    const area = /<div class="([^"]*)" data-landing-chart-area="">/.exec(html)
    expect(area, 'the free area').not.toBeNull()
    expect(area![1]).toBe('mt-auto flex min-h-0 w-full flex-1 items-end md:flex-initial md:aspect-(--band-aspect)')
    expect(tagWith(html, 'data-landing-chart-slot=""'), 'the slot is unchanged: sized by the hook').toMatch(/^<div class="h-0 w-full shrink-0"/)
    // The providers cell carries no cap: the row is the taller of the two cells.
    expect(/<div class="([^"]*)"[^>]*data-landing-tile="providers"/.exec(html)![1]).not.toMatch(/max-h-/)
  })

  it('the bento sits behind the stage, inert and hidden at the start (the first screen holds one control)', () => {
    const html = render()
    const grid = tagWith(html, 'data-landing-tiles=""')
    expect(grid).toMatch(/\babsolute inset-0 z-0\b/)
    expect(grid).toMatch(/aria-hidden="true"/)
    expect(grid).toMatch(/\binert=""/)
    expect(html.indexOf('data-landing-tiles=""'), 'after the stage\'s content in reading order').toBeGreaterThan(html.indexOf('data-landing-band-figure'))
    expect(html, 'the beacon\'s band target is the bento grid in this tree too (part 4, 17 Oct 2026)').toMatch(/data-landing-tiles=""[^>]*data-landing-band=""|data-landing-band=""[^>]*data-landing-tiles=""/)
  })

  it('the index cell holds the caption over the chart\'s slot, and no chart: one [data-chart] in the tree', () => {
    const html = render()
    const index = subtree(html, /<div[^>]*data-landing-tile="index"[^>]*>/)
    expect(index).toMatch(/data-landing-tile-caption=""/)
    expect(index).toContain('data-probe="caption"')
    expect(index).toMatch(/data-landing-chart-area=""[\s\S]*data-landing-chart-slot=""/)
    expect(index.indexOf('data-landing-tile-caption'), 'the caption above the slot').toBeLessThan(index.indexOf('data-landing-chart-slot'))
    expect(index).not.toMatch(/data-chart|<canvas/)
    expect(count(html, /data-chart=""/)).toBe(1)
    expect(count(html, /data-landing-chart-slot=""/)).toBe(1)
  })

  it('the tiles fade in one after another: the index at 0, the providers tile at 1', () => {
    const html = render()
    const order = [...html.matchAll(/<div class="([^"]*)" style="--i:(\d)" data-landing-tile="([a-z]+)"/g)].map((m) => [m[3], Number(m[2]), /\blanding-hero-tile\b/.test(m[1]!)])
    expect(order).toEqual([
      ['index', 0, true],
      ['providers', 1, true],
    ])
  })

  it('each cell is a filled container and nothing else: the container radius, no border, ring or shadow', () => {
    const cells = [...render().matchAll(/<div class="([^"]*)"[^>]*data-landing-tile="/g)].map((m) => m[1]!)
    expect(cells).toHaveLength(2)
    for (const c of cells) {
      expect(c).toMatch(/\brounded-xl\b/)
      expect(c).toMatch(/\bbg-card\b/)
      expect(c).not.toMatch(/\b(?:border|ring|shadow|outline)(?:-|\b)/)
    }
  })

  it('without JavaScript the track is laid out the static way, the bento as the static tree draws it', () => {
    const html = render()
    expect(html).toMatch(/<noscript><style>\.landing-hero\{height:auto!important\}/)
    expect(html).toMatch(/\[data-landing-stage\]\{position:relative!important/)
    expect(html).toMatch(/\.landing-hero-tile\{opacity:1!important/)
    // rank 11: laid by its content (the phone's rows and the desk's one row both give way), the value at the display
    // role. Part 8: no row span to undo, and no short-window spacer or layer to put back in the flow.
    expect(html).toMatch(/\[data-landing-tiles\]\{[^}]*height:auto!important;min-height:0!important;grid-template-rows:none!important;grid-auto-rows:min-content!important\}/)
    expect(html).toMatch(/\[data-landing-index-value\]\{font-size:var\(--text-display\)!important;line-height:var\(--text-display--line-height\)!important\}/)
    expect(html).not.toMatch(/grid-row:auto|data-landing-track-spacer|\[data-landing-hero-layer\]\{/)
  })
})

describe('both trees: the call to action, the figure, the letters', () => {
  for (const reduce of [false, true]) {
    it(`${reduce ? 'static' : 'scroll'}: Request access is the one filled button, through the locale Link`, () => {
      s.reduce = reduce
      const html = render()
      const cta = /<a [^>]*data-landing-cta="request-access"[^>]*>([^<]*)<\/a>/.exec(html)
      expect(cta, 'the CTA is an anchor').not.toBeNull()
      expect(cta![0]).toMatch(/data-slot="button"/)
      expect(cta![0]).toMatch(/data-variant="default"/)
      expect(cta![0]).toMatch(/href="\/signup"/)
      expect(cta![0]).toMatch(/\bh-11\b/)
      expect(cta![0]).toMatch(/\brounded-lg\b/)
      expect(cta![1]).toBe(EN.requestAccess)
      expect(count(html, /data-variant="default"/)).toBe(1)
    })

    it(`${reduce ? 'static' : 'scroll'}: the chart is the one chart — one canvas in one role=img wrapper named by the label`, () => {
      s.reduce = reduce
      const html = render()
      expect(count(html, /data-chart=""/)).toBe(1)
      expect(count(html, /<canvas\b/)).toBe(1)
      expect(count(html, /role="img"/)).toBe(1)
      const figure = /<div[^>]*role="img"[^>]*>([\s\S]*?)<\/div>/.exec(html)
      expect(figure, 'the figure wrapper').not.toBeNull()
      expect(figure![0]).toMatch(/data-chart=""/)
      expect(figure![0]).toMatch(/data-landing-figure=""/)
      expect(figure![0]).toContain(`aria-label="${EN.hero.figureLabel.replace(/'/g, '&#x27;')}"`)
      expect(figure![1], 'no marks given: nothing but the canvas inside the image').toMatch(/^<canvas [^>]*><\/canvas>$/)
      expect(figure![0], 'the band: 50svh (never under 280 px), 62svh from md (never under 380 px)').toMatch(/h-\[max\(280px,50svh\)\] md:h-\[max\(380px,62svh\)\]/)
      expect(html, 'the line is the hero\'s own (rank 6), not the closing\'s h2').toContain(`>${EN.hero.lede.replace(/'/g, '&#x27;')}<`)
      expect(html, 'the closing\'s h2 is not repeated on the first screen').not.toContain(`>${EN.lede.replace(/'/g, '&#x27;')}<`)
    })

    it(`${reduce ? 'static' : 'scroll'}: the band is the stage's backdrop, edge to edge at its foot and under the room; the caption lives in the index tile`, () => {
      s.reduce = reduce
      const html = render()
      const stage = /<div[^>]*data-landing-stage=""[^>]*>/.exec(html)![0]
      expect(stage, 'the stage has no side padding of its own: the band runs edge to edge').not.toMatch(/\bpx-\d/)
      expect(stage, 'the stage ground').toMatch(/background-color:var\(--landing-stage-0\)/)
      const layer = /<div class="([^"]*)"[^>]*data-landing-hero-layer=""[^>]*>/.exec(html)
      expect(layer![1], 'the band is placed against the layer that holds it').toMatch(/\brelative\b/)
      const band = /<div class="([^"]*)" data-landing-band-figure="">/.exec(html)
      expect(band, 'the band').not.toBeNull()
      expect(band![1], 'the backdrop: absolute, edge to edge, at the foot, under the room').toBe('absolute inset-x-0 bottom-0 z-0')
      const room = tagWith(html, 'data-landing-hero-text=""')
      expect(room, 'the room stands over the band').toMatch(/\brelative z-10\b/)
      expect(room, 'centred in the stage as a whole: the same room above and below').toMatch(/\bpb-16 pt-16\b/)
      expect(html.indexOf('data-landing-hero-text'), 'the words first in reading order, then the chart').toBeLessThan(html.indexOf('data-landing-band-figure'))
      expect(count(html, /\blanding-band-fade\b/), 'the top fade on ONE element').toBe(1)
      expect(tagWith(html, 'data-landing-chart-move=""'), 'the fade is on the chart\'s moving wrapper, so it travels with the chart').toMatch(/\blanding-band-fade\b/)
      expect(tagWith(html, 'data-landing-band-frame=""'), 'the measured frame carries no mask: the morph\'s maths are unchanged').not.toMatch(/\blanding-band-fade\b/)
      const start = html.indexOf('data-landing-band-figure')
      expect(html.slice(start, html.indexOf('role="img"')), 'no caption between the band and its image (part 1f)').not.toContain('data-probe="caption"')
      const tileCaption = html.indexOf('data-probe="caption"', html.indexOf('data-landing-tile-caption=""'))
      expect(tileCaption, 'the caption is drawn in the index tile').toBeGreaterThan(-1)
      const bandTree = html.slice(start, html.indexOf('data-landing-tiles=""'))
      expect(bandTree.length, 'the bento comes after the band').toBeGreaterThan(0)
      expect(bandTree, 'the band comes after the room in the stage').not.toMatch(/data-landing-cta|<h1\b/)
      // No digit is drawn outside the caption's [data-landing-data] blocks.
      expect(accessibleText(html.replace(/<div data-landing-data=""[^>]*>(?:<span[^>]*>)?[^<]*(?:<\/span>)?<\/div>/g, ''))).not.toMatch(/\p{Nd}/u)
    })
  }

  it('every letter carries its own delay, from the shuffle, 1.2 s on and 0.02 s apart', () => {
    const html = render()
    const delays = [...element(html, 'h1').matchAll(/--lit-delay:\s*(\d+)ms/g)].map((m) => Number(m[1]))
    const letters = Array.from(EN.hero.title.replace(/ /g, ''))
    expect(delays).toHaveLength(letters.length)
    expect([...delays].sort((a, b) => a - b)).toEqual(letters.map((_, i) => Math.round((LIT_START + i * LIT_STEP) * 1000)))
    expect(delays, 'shuffled, not left to right').not.toEqual([...delays].sort((a, b) => a - b))
  })

  it('the shuffle is a permutation and the same on every render (server = browser)', () => {
    const place = litOrder(EN.hero.title, 24)
    expect([...place].sort((a, b) => a - b)).toEqual(Array.from({ length: 24 }, (_, i) => i))
    expect(litOrder(EN.hero.title, 24)).toEqual(place)
    expect(render()).toBe(render())
    expect(litWords('Kullanmayacağınızı devredin.').map((w) => w.letters.length)).toEqual([18, 9])
  })

  it('one no-wrap group a word, so a line breaks only between words', () => {
    const h1 = element(render(), 'h1')
    expect(count(h1, /class="inline-block whitespace-nowrap"/)).toBe(EN.hero.title.split(' ').length)
  })
})

/* ── the chart's inks (part 1g) ───────────────────────────────────────────────────────────── */

describe('the chart\'s inks: no red candle (the founder, 17 Oct 2026)', () => {
  it('a rise is --up; a fall the muted ink, a doji the faint neutral; the end dot and the triangles the stage\'s ink', () => {
    expect(CHART_INKS).toEqual({ up: '--up', down: '--landing-stage-4', flat: '--landing-stage-3', ink: '--landing-stage-1' })
  })

  it('the chart\'s code never names --down (comments aside), so no red reaches the canvas', () => {
    const code = readFileSync(join(ROOT, 'components', 'landing', 'index-chart.tsx'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
    expect(code).not.toMatch(/--down\b/)
    expect(code).toMatch(/read\(CHART_INKS\.down\)/)
  })
})

/* ── the morph's maths ────────────────────────────────────────────────────────────────────── */

describe('the morph\'s maths (use-scroll-progress.ts)', () => {
  it('a quadratic ease-out, clamped', () => {
    expect(easeOutQuad(0)).toBe(0)
    expect(easeOutQuad(1)).toBe(1)
    expect(easeOutQuad(0.5)).toBeCloseTo(0.75, 10)
    expect(easeOutQuad(-1)).toBe(0)
    expect(easeOutQuad(2)).toBe(1)
    // Monotone: the morph never runs backwards while the page scrolls forwards.
    const xs = Array.from({ length: 101 }, (_, i) => easeOutQuad(i / 100))
    expect(xs.every((x, i) => i === 0 || x >= xs[i - 1]!)).toBe(true)
  })

  /* The audit of 17 Oct 2026, rank 8, worked through at 1440 × 900 (the track 190svh, the stage 100svh: a travel of
     810 px) and at 1000 × 540 (486 px). The words' opacity is 1 − e / TEXT_GONE; the last tile — since part 8 the
     providers tile, `--i` 1 — is whole at e = 0.45 + 1 × 0.06 + 0.35 = 0.86 (app/globals.css `.landing-hero-tile`;
     part 1c's fifth tile, `--i` 3, at 0.98). */
  it('one wheel notch leaves the words readable; they are gone at 183 px, the providers tile whole at 507 px (1440 × 900)', () => {
    const travel = 0.9 * 900
    const opacity = (px: number) => Math.max(0, 1 - easeOutQuad(trackProgress(px, 0, travel)) / TEXT_GONE)
    /** The scroll (px) at which the eased progress reaches `e`, by bisection on the real curve. */
    const at = (e: number, t: number) => {
      let lo = 0
      let hi = t
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2
        if (easeOutQuad(trackProgress(mid, 0, t)) < e) lo = mid
        else hi = mid
      }
      return lo
    }
    expect(opacity(100), 'a 100 px notch: the words at 42 % (the cubic left 18 %)').toBeCloseTo(0.42, 2)
    expect(at(TEXT_GONE, travel), 'the words, and Request access, go at 183 px (the cubic: 127)').toBeCloseTo(182.6, 1)
    expect(at(0.45 + 1 * 0.06 + 0.35, travel), 'the providers tile is whole at 507 px; the chart lands at the track\'s end').toBeCloseTo(506.9, 1)
    expect(at(0.98, travel), 'part 1c\'s fifth tile was whole at 695 px').toBeCloseTo(695.4, 1)
    expect(at(TEXT_GONE, 0.9 * 540), 'at 540 tall: 110 px (the cubic: 76)').toBeCloseTo(109.5, 1)
    // The cubic, for the record: what the audit measured.
    const cubic = (p: number) => 1 - (1 - p) ** 3
    expect(1 - cubic(100 / travel) / TEXT_GONE).toBeCloseTo(0.18, 2)
    expect((1 - Math.cbrt(1 - TEXT_GONE)) * travel).toBeCloseTo(126.8, 1)
  })

  it('start below 0.02, end above 0.98, moving between; the text goes before the tiles come', () => {
    expect(morphState(0)).toBe('start')
    expect(morphState(MORPH_EDGE - 0.001)).toBe('start')
    expect(morphState(0.5)).toBe('moving')
    expect(morphState(1 - MORPH_EDGE + 0.001)).toBe('end')
    expect(morphState(1)).toBe('end')
    expect(TEXT_GONE).toBeLessThan(TILES_FROM)
  })

  it('the track\'s progress: past its top over its travel, clamped; a track with no travel is done', () => {
    expect(trackProgress(0, 0, 1080)).toBe(0)
    expect(trackProgress(540, 0, 1080)).toBe(0.5)
    expect(trackProgress(2000, 0, 1080)).toBe(1)
    expect(trackProgress(100, 200, 1080)).toBe(0)
    expect(trackProgress(10, 0, 0)).toBe(1)
  })

  it('the slot: the band\'s aspect, as wide as the area allows, at its bottom-left corner', () => {
    // Width-limited: a wide, tall area.
    expect(fitSlot({ left: 40, top: 100, width: 1000, height: 400 }, 4)).toEqual({ left: 40, top: 250, width: 1000, height: 250 })
    // Height-limited: a short area keeps the aspect and gives up width.
    expect(fitSlot({ left: 40, top: 100, width: 1000, height: 100 }, 4)).toEqual({ left: 40, top: 100, width: 400, height: 100 })
    expect(fitSlot({ left: 0, top: 0, width: 0, height: 100 }, 4).width).toBe(0)
  })

  it('the move: the top-left corner\'s travel and one uniform scale, so the chart lands exactly in the slot', () => {
    const band = { left: 0, top: 342, width: 1440, height: 558 }
    const slot = fitSlot({ left: 40, top: 166, width: 1004, height: 404 }, band.width / band.height)
    const m = chartMove(band, slot)
    // At p = 1 the transform maps the band onto the slot: corner, width and (the same scale) height.
    expect(band.left + m.mx).toBeCloseTo(slot.left, 6)
    expect(band.top + m.my).toBeCloseTo(slot.top, 6)
    expect(band.width * m.ms).toBeCloseTo(slot.width, 6)
    expect(band.height * m.ms).toBeCloseTo(slot.height, 6)
  })

  /* The layouts worked through, from the scene's classes (a static estimate; the hook measures the real boxes): the
     band is the stage's backdrop (part 1g), 62svh from md (never under 380 px), 50svh below (never under 280 px), at the
     stage's foot; the bento is p-4 gap-4 in a grid the screen's height, eight columns (part 8). The index cell is p-6
     from md (p-5 below), its caption (four lines) about 110 px above a gap-4.
       · From md (part 8b, 18 Oct 2026, the orchestrator's capture): ONE `auto` row, centred in the grid. The index cell
         is five columns wide and its free area a box of the band's aspect as wide as the cell (`md:aspect-(--band-aspect)`),
         so the cell is 48 + 110 + 16 + inner / aspect tall, capped at the stage less its gutters (vh − 32,
         `md:max-h-[calc(100svh-2rem)]`), where the area shrinks. The providers tile needs about 314 px at the title role (a
         content box under 24 rem: the cell under 432 px) or 338 at display, and its rows share the rest (part 8d). The row is the taller of the two (the index cell stretched to it, never
         past its cap, its area at its foot), and the cells' top is 16 + (vh − 32 − row) / 2.
       · Below md (the mechanism unchanged): the index over the providers tile, the index taking what the providers tile
         (`providers` px, its content: about 232 since part 8c's two columns of marks and names) leaves of the screen; the area fills the
         cell. */
  /** The providers tile from md, summed from its type roles (part 8d): p-6 (24 + 24), the label 18, the line mt-2 + two
   *  body lines 48, the list pt-4 + six title rows of 26 with no gap (the rows then share the free height), "and others"
   *  mt-2 + 20 — about 314 px (EN; the TR line also takes two lines in a 305 px column). From a 384 px content box
   *  (`@sm` reads the `@container`'s content box inside p-6: the cell at 432 px) the names are display rows (30): 338. */
  /* From md the providers tile's rows share the cell's free height (part 8d: `flex-1 auto-rows-fr`), so these two are
     what the tile NEEDS — at the title role (26 a row) and at the display role (30, from a 24 rem content box) — and the
     row, which the taller cell sets, must hold at least that; the rows then spread over what is left. */
  const PROVIDERS_TITLE = 48 + 18 + 48 + 16 + 6 * 26 + 28
  const PROVIDERS_DISPLAY = 48 + 18 + 48 + 16 + 6 * 30 + 28
  /** The phone's providers tile (parts 8c/8d): p-5 40, the label 18, the line 48, pt-6 24, three callout rows of 22 (two
   *  columns from a 19.5 rem content box, each row a 1.2em mark and a name) and two gap-1s, "and others" 28. */
  /** The phone's tile (part 8c): three rows of marks and names at the callout role (22) in two columns. */
  const PROVIDERS_PHONE = 40 + 18 + 48 + 24 + 3 * 22 + 2 * 4 + 28
  function estimate(vw: number, vh: number, providers = PROVIDERS_PHONE) {
    const md = vw >= 768
    const height = md ? Math.max(380, vh * 0.62) : Math.max(280, vh * 0.5)
    const band = { left: 0, top: vh - height, width: vw, height }
    const aspect = band.width / band.height
    const col = (vw - 32 - 7 * 16) / 8
    const pad = md ? 24 : 20
    const caption = 110
    const head = 2 * pad + caption + 16
    const width = md ? 5 * col + 4 * 16 : vw - 32
    const inner = width - 2 * pad
    const providersWidth = md ? 3 * col + 2 * 16 : vw - 32
    const providersHeight = md ? (providersWidth - 2 * pad < 384 ? PROVIDERS_TITLE : PROVIDERS_DISPLAY) : providers
    const cap = vh - 32
    /** The index cell's own height from md, uncapped: its padding, caption and gap over an area of the band's aspect. */
    const natural = head + inner / aspect
    const row = md ? Math.max(Math.min(cap, natural), providersHeight) : cap - 16 - providers
    const cellHeight = md ? Math.min(cap, row) : row
    const cell = { left: 16, top: md ? 16 + (cap - row) / 2 : 16, width, height: cellHeight }
    const areaHeight = md ? Math.min(inner / aspect, cellHeight - head) : cellHeight - head
    const area = { left: cell.left + pad, top: cell.top + cellHeight - pad - areaHeight, width: inner, height: areaHeight }
    const slot = fitSlot(area, aspect)
    return { band, cell, area, slot, row, natural, captionBottom: cell.top + pad + caption, move: chartMove(band, slot), providersWidth, providersHeight }
  }

  it('the providers tile, summed: 314 px at the title role and 338 at display from md; 232 on the phone, its names two a row', () => {
    expect([PROVIDERS_TITLE, PROVIDERS_DISPLAY, PROVIDERS_PHONE]).toEqual([314, 338, 232])
  })

  it('1440 × 900 (part 8b): one band 494 px tall, centred; the 1440 × 558 backdrop lands as 826 × 320 right under the caption (scale 0.574)', () => {
    const e = estimate(1440, 900)
    expect(e.band.height).toBeCloseTo(558, 6)
    expect(e.band.top).toBeCloseTo(342, 6)
    expect([e.cell.width, e.area.width]).toEqual([874, 826])
    expect(e.area.height, 'the area: the cell\'s width at the band\'s aspect').toBeCloseTo(320.075, 3)
    expect(e.cell.height, 'the index cell is its content: 48 + 110 + 16 + 320').toBeCloseTo(494.075, 3)
    expect(e.providersWidth, 'the providers cell 518 wide: the display role').toBe(518)
    expect(e.providersHeight).toBe(338)
    expect(e.row, 'the band is as tall as the index cell').toBeCloseTo(e.cell.height, 6)
    expect(e.cell.width / (e.cell.width + 16 + e.providersWidth), 'the index about 62 % of the row').toBeCloseTo(0.62, 2)
    expect(e.cell.top, 'the cells at y 203 …').toBeCloseTo(202.96, 2)
    expect(e.cell.top + e.cell.height, '… 697').toBeCloseTo(697.04, 2)
    // No dead air: the slot is the whole area, so it starts the gap-4 under the caption (part 8 left 374 px there).
    expect(e.slot.width).toBeCloseTo(826, 6)
    expect(e.slot.height).toBeCloseTo(320.075, 3)
    expect(Math.abs(e.slot.height - e.area.height), 'the slot fills the area').toBeLessThan(0.01)
    expect(e.slot.top, 'the slot\'s top is the caption\'s bottom + 16').toBeCloseTo(e.captionBottom + 16, 6)
    expect(e.slot.left).toBe(40)
    expect(e.slot.top).toBeCloseTo(352.96, 2)
    expect(e.move.ms).toBeCloseTo(0.574, 3)
    // The glide (pending the founder's look): the chart's top edge holds, 11 px under the band's (342), and its foot
    // rises 227 px (900 → 673). Part 8 had it settle toward its own foot (`--my` 198); part 1c's rose 160 px.
    expect(e.move.my).toBeCloseTo(10.96, 2)
    expect(e.band.top + e.band.height - (e.slot.top + e.slot.height)).toBeCloseTo(226.96, 2)
  })

  it('1000 × 540 (the founder\'s pane): the band 383 px tall at y 78; the chart lands as 551 × 209, over 180, under the caption', () => {
    const pane = estimate(1000, 540)
    expect(pane.band.height, 'the 380 px floor').toBe(380)
    expect(pane.cell.width).toBe(599)
    expect(pane.cell.height).toBeCloseTo(383.38, 2)
    expect(pane.providersWidth - 48, 'a content box under 24 rem: the names at title size').toBeLessThan(384)
    expect(pane.providersHeight, 'the providers tile fits the band').toBeLessThanOrEqual(pane.row)
    expect(pane.row).toBeCloseTo(pane.cell.height, 6)
    expect(Math.round(pane.slot.width)).toBe(551)
    expect(pane.slot.height, 'the chart lands with room to read it').toBeCloseTo(209.38, 2)
    expect(pane.slot.height).toBeGreaterThanOrEqual(180)
    expect(Math.abs(pane.slot.height - pane.area.height), 'no dead air').toBeLessThan(0.01)
    expect(pane.cell.top, 'the cells at y 78 …').toBeCloseTo(78.31, 2)
    expect(pane.cell.top + pane.cell.height, '… 462').toBeCloseTo(461.69, 2)
    expect(pane.slot.top).toBeCloseTo(228.31, 2)
    expect(pane.move.my).toBeCloseTo(68.31, 2)
    expect(pane.move.ms).toBeCloseTo(0.551, 3)
  })

  it('1280 × 700 and 768 × 1024: the band is the index cell, 420 and 510 px tall, centred in the stage', () => {
    const wide = estimate(1280, 700)
    expect([wide.cell.width, wide.band.height]).toEqual([774, 434])
    expect(wide.cell.height).toBeCloseTo(420.16, 2)
    expect(Math.round(wide.slot.width)).toBe(726)
    expect(wide.slot.height).toBeCloseTo(246.16, 2)
    expect(wide.providersWidth, 'a content box from 24 rem (the cell 458, its box 410): the names at display size').toBe(458)
    expect(wide.providersHeight).toBe(338)
    expect(wide.row).toBeCloseTo(wide.cell.height, 6)
    expect(wide.cell.top).toBeCloseTo(139.92, 2)
    expect(wide.slot.top).toBeCloseTo(289.92, 2)
    expect(wide.move.my).toBeCloseTo(23.92, 2)
    const tablet = estimate(768, 1024)
    expect(tablet.cell.width).toBe(454)
    expect(tablet.band.height).toBeCloseTo(634.88, 2)
    expect(tablet.area.height).toBeCloseTo(335.63, 2)
    expect(tablet.cell.height).toBeCloseTo(509.63, 2)
    expect(tablet.providersWidth, 'the providers cell: 218 px inside, over "Google Vertex AI" at the title role (about 157)').toBe(266)
    expect(tablet.row).toBeCloseTo(tablet.cell.height, 6)
    expect(tablet.cell.top).toBeCloseTo(257.19, 2)
  })

  it('844 × 390, a phone on its side: the index cell meets its cap (358 of a natural 378), the area shrinks to 184 and the slot is height-bound', () => {
    const side = estimate(844, 390)
    expect(side.band.height, 'the 380 px floor').toBe(380)
    expect(side.cell.width).toBe(501.5)
    expect(side.natural, 'the cell\'s own height, over the cap').toBeCloseTo(378.18, 2)
    expect(side.cell.height, 'the cap: the stage less its gutters').toBe(358)
    expect(side.area.height).toBe(184)
    expect(side.slot.height).toBeCloseTo(184, 6)
    expect(side.slot.width, 'height-bound: narrower than the area').toBeCloseTo(408.67, 2)
    expect(side.slot.width).toBeLessThan(side.area.width)
    expect(side.slot.left, 'at the area\'s left …').toBe(side.area.left)
    expect(side.slot.top + side.slot.height, '… and its foot').toBeCloseTo(side.area.top + side.area.height, 6)
    expect(side.slot.top, 'still the gap-4 under the caption').toBeCloseTo(side.captionBottom + 16, 6)
    expect(side.providersHeight, 'the providers tile fits the cap').toBeLessThanOrEqual(358)
    expect(side.row).toBe(358)
    expect(side.cell.top, 'the band fills the stage less its gutters: at y 16').toBe(16)
  })

  it('390 × 844 (below md, unchanged): the providers tile in two columns (about 232 px, part 8c), so the 390 × 422 backdrop lands as 318 × 344 (scale 0.815)', () => {
    const { band, slot, move, area, cell } = estimate(390, 844)
    expect(band.height).toBeCloseTo(422, 6)
    expect(band.top).toBeCloseTo(422, 6)
    expect([cell.top, cell.width, cell.height]).toEqual([16, 358, 564])
    expect([area.width, area.height]).toEqual([318, 398])
    expect(slot.width).toBeCloseTo(318, 6)
    expect(slot.height).toBeCloseTo(344.09, 2)
    expect(slot.height, 'width-limited: the slot fits under the caption').toBeLessThanOrEqual(area.height)
    expect(move.ms).toBeCloseTo(0.815, 3)
    // A list of six names, one a line, would be about 334 px: the slot would shrink to 274 × 296.
    expect(estimate(390, 844, 334).slot.width).toBeCloseTo(273.6, 1)
  })

  it('the floors: a short screen keeps a 380 px band from md and a 280 px one below it', () => {
    expect(estimate(1440, 560).band.height).toBe(380)
    expect(estimate(390, 520).band.height).toBe(280)
  })

  it('from md the band is centred: the same air above and below it, both tiles inside it, in every window worked through', () => {
    for (const [vw, vh] of [[1440, 900], [1440, 810], [1280, 700], [1000, 540], [768, 1024], [844, 390]] as const) {
      const e = estimate(vw, vh)
      const above = e.cell.top
      const below = vh - (e.cell.top + e.row)
      expect(Math.abs(above - below), `${vw} × ${vh}: centred`).toBeLessThan(1e-9)
      expect(above, `${vw} × ${vh}: inside the gutter`).toBeGreaterThanOrEqual(16)
      expect(e.row, `${vw} × ${vh}: the band fits the stage less its gutters`).toBeLessThanOrEqual(vh - 32)
      expect(e.providersHeight, `${vw} × ${vh}: the providers tile inside the band`).toBeLessThanOrEqual(e.row)
      expect(e.slot.top, `${vw} × ${vh}: the slot the gap-4 under the caption`).toBeCloseTo(e.captionBottom + 16, 6)
    }
  })

  it('the hook writes the band\'s aspect (`--band-aspect`, four places) after the band is checked and before the area is measured; the scene reads it, the stylesheet does not', () => {
    // The pure parts take no element, so the write is read from the source: its place in measure() is what matters.
    const src = readFileSync(join(ROOT, 'components', 'landing', 'use-scroll-progress.ts'), 'utf8')
    const measure = /const measure = \(\) => \{([\s\S]*?)\n {4}\}\n/.exec(src)?.[1] ?? ''
    const write = measure.indexOf("root.style.setProperty('--band-aspect', String(Math.round((b.width / b.height) * 10000) / 10000))")
    expect(write, 'the hook writes the number').toBeGreaterThan(-1)
    expect(write, 'after the band is read and checked').toBeGreaterThan(measure.indexOf('if (b.width <= 0 || b.height <= 0) return'))
    expect(write, 'before the area is measured: its height comes from it').toBeLessThan(measure.indexOf('room.getBoundingClientRect()'))
    expect(count(src, /--band-aspect'/), 'one written number').toBe(1)
    const scene = readFileSync(join(ROOT, 'components', 'landing', 'hero-scene.tsx'), 'utf8')
    expect(scene).toContain('md:aspect-(--band-aspect)')
    expect(CSS, 'app/globals.css reads nothing new').not.toMatch(/--band-aspect/)
  })
})

/* ── the stylesheet's landing rules (app/globals.css), read as text ───────────────────────── */

/** The body of the first top-level block whose prelude matches `open` (braces counted). */
function block(css: string, open: RegExp): string {
  const m = open.exec(css)
  if (!m) return ''
  let depth = 0
  for (let i = css.indexOf('{', m.index); i < css.length; i++) {
    if (css[i] === '{') depth++
    else if (css[i] === '}' && --depth === 0) return css.slice(m.index, i + 1)
  }
  return ''
}

describe('the short window (rank 7) is retired (part 8): two tiles fit one screen', () => {
  it('no media block for it, and no rule reaches the spacer or lays the bento in bands', () => {
    expect(block(CSS, /@media \(min-width: 48rem\) and \(max-height: 699\.98px\)\s*\{/)).toBe('')
    expect(CSS).not.toMatch(/data-landing-track-spacer/)
    expect(CSS).not.toMatch(/\.landing-hero \[data-landing-(?:tiles|stage|hero-layer|chart-slot|chart-area)\]/)
  })

  it('the tiles\' stagger rule is unchanged: 0.45 on, 0.06 apart, 0.35 long, rising 32 px', () => {
    expect(CSS).toMatch(/\.landing-hero-tile \{\s*--tile: clamp\(0, \(var\(--p\) - 0\.45 - var\(--i, 0\) \* 0\.06\) \/ 0\.35, 1\);\s*opacity: var\(--tile\);\s*translate: 0 calc\(\(1 - var\(--tile\)\) \* 32px\);\s*\}/)
  })
})

describe('the failsafe (rank 14): without the hydration flag, the held parts show at 6 s', () => {
  it('the scene\'s first effect sets the flag on <html>', () => {
    const src = readFileSync(join(ROOT, 'components', 'landing', 'hero-scene.tsx'), 'utf8')
    expect(src).toMatch(/useEffect\(\(\) => \{\s*document\.documentElement\.dataset\.hydrated = ''\s*\}, \[\]\)/)
  })

  it('a zero-length animation at 6 s that lands on the visible state', () => {
    expect(block(CSS, /@keyframes landing-failsafe\s*\{/)).toMatch(/to \{\s*opacity: 1;\s*translate: 0 0;\s*\}/)
    expect(CSS).toMatch(/\) \{\s*animation: landing-failsafe 0s linear 6s both;\s*\}/)
  })

  it('targets exactly the rules that hold a part at nothing until <LitOnView>, and never the h1\'s load letters', () => {
    const rule = /html:not\(\[data-hydrated\]\) :is\(([\s\S]*?)\n\s*\) \{\s*animation: landing-failsafe/.exec(CSS)
    expect(rule, 'the failsafe rule').not.toBeNull()
    const targets = rule![1]!.split(/,\n/).map((t) => t.trim()).filter(Boolean)
    expect(targets).toEqual([
      '[data-landing-how-lit]:not([data-lit]) .landing-how-enter',
      '[data-landing-section="who"] :is([data-landing-reader], [data-landing-who-title]):not([data-lit]) .landing-rise',
      '.landing-lit[data-lit-on="view"]:not([data-lit]) > span > span',
      '[data-landing-who-anim="path"]:not([data-lit]) [data-landing-frame-progress-step]',
      '[data-landing-who-anim="sign"]:not([data-lit]) [data-landing-frame-act] > :not(:first-child)',
    ])
    // Each is a hold rule the stylesheet already has (opacity 0 until lit) — so the failsafe undoes those and nothing else.
    for (const t of targets) {
      const esc = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      expect(CSS, t).toMatch(new RegExp(`${esc} \\{\\s*opacity: 0;\\s*\\}`))
    }
    expect(rule![1], 'the h1 lights on load in CSS and needs no flag').not.toMatch(/:not\(\[data-lit-on="view"\]\)/)
  })
})
