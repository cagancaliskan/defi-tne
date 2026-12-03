/* <HeroScene> — the landing's first screen and first scroll (components/landing/hero-scene.tsx; the landing
   rebuild, part 1c, 16 Oct 2026; the first scroll rebuilt in part 1e, the same day). Rendered to static markup —
   `createElement`, not JSX: vitest collects *.test.ts, and the house renders components in node
   (tests/unit/charts/workspace-render.test.ts).

     · THE STATIC TREE (reduced motion): the stage (the room and the band) in the flow, then the bento in the flow —
       the index cell with its caption and no second chart, then the providers tile (part 8, 18 Oct 2026: two cells) —
       no track, nothing sticky, no `.landing-hero` (so no `--p`), and ONE h1 whose accessible name is the title
       exactly; since the audit of 17 Oct 2026 (rank 11) the bento is laid by its content — no `h-svh`, no fractional
       rows, no row spans (one band from md) — and the index cell holds its value at the landing's value step (part 9);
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
       h1's load letters;
     · THE LANDING EDITORIAL SCALE (part 9, 18 Oct 2026; the founder: "the main texts and titles are fucking small but
       examples and logos and etc. are fucking big"): the five steps on `[data-landing]` and their five `@utility` rules
       exactly as written, the arithmetic's `SCALE` read from them, the room's lede and never line on them (the h1 and
       the button unchanged), and the caption's height that follows from them carried through the layouts above.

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

/** The landing editorial scale (part 9, 18 Oct 2026; app/globals.css `[data-landing]`), in px: each step is
 *  clamp(lo, base + per·vw, hi) — `per` px for every 100 px of the viewport's width, 1rem = 16 px. Pinned against the
 *  stylesheet below, so the arithmetic reads the sizes the page draws. */
const SCALE = {
  lede: [18, 14.4, 0.6, 24],
  name: [20, 16, 0.5, 26],
  line: [16, 13.6, 0.35, 20],
  label: [14, 12.8, 0.2, 17],
  value: [32, 20, 1.5, 48],
} as const
const step = (s: keyof typeof SCALE, vw: number): number => {
  const [lo, base, per, hi] = SCALE[s]
  return Math.min(hi, Math.max(lo, base + (per * vw) / 100))
}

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

  it('the index cell shows the number: the caption\'s value at the landing\'s value step (part 9), the tile no taller than its band', () => {
    s.reduce = true
    const html = render()
    const index = decode(/<div class="([^"]*)"[^>]*data-landing-tile="index"/.exec(html)![1]!).split(/\s+/)
    expect(index, 'the value (the page\'s span) at the landing\'s value step').toContain('[&_[data-landing-index-value]]:landing-t-value')
    expect(index.filter((c) => /text-display/.test(c)), 'no longer the display role (24 px under a 96 px h1)').toEqual([])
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
    // rank 11: laid by its content (the phone's rows and the desk's one row both give way), the value at the landing's
    // value step (part 9: the custom property its utility reads, with the utility's 1.1 leading). Part 8: no row span to
    // undo, and no short-window spacer or layer to put back in the flow.
    expect(html).toMatch(/\[data-landing-tiles\]\{[^}]*height:auto!important;min-height:0!important;grid-template-rows:none!important;grid-auto-rows:min-content!important\}/)
    expect(html).toMatch(/\[data-landing-index-value\]\{font-size:var\(--landing-value\)!important;line-height:1\.1!important\}/)
    expect(html, 'no role size left in the no-JS rule').not.toMatch(/--text-display/)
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

    it(`${reduce ? 'static' : 'scroll'}: the room's words at the landing scale (part 9): the lede and the never line; the h1 and the button keep theirs`, () => {
      s.reduce = reduce
      const room = subtree(render(), /<div[^>]*data-landing-hero-text=""[^>]*>/)
      expect([...room.matchAll(/<p class="([^"]*)"/g)].map((m) => m[1])).toEqual([
        'landing-enter m-0 max-w-3xl landing-t-lede text-muted-foreground',
        'landing-enter m-0 max-w-2xl landing-t-label text-muted-foreground',
      ])
      expect(room, 'no role size left on the room\'s words (17 and 13 px under a 96 px h1)').not.toMatch(/\btext-(?:footnote|headline)\b/)
      // From md on a stage under 700 px tall (the short band, its plot at 42 %) the room is tighter and raised 16 px, so
      // the larger never line clears the candles in the founder's 1000 × 540 pane (chart-geometry.test.ts, the short stage).
      const roomClasses = tagWith(room, 'data-landing-hero-text=""')
      expect(roomClasses).toMatch(/\bgap-6 px-4 pb-16 pt-16 text-center md:px-6 md:\[@media\(max-height:699\.98px\)\]:gap-4 md:\[@media\(max-height:699\.98px\)\]:pb-24\b/)
      expect(room, 'the button keeps its own size (rule 16): 44 px').toMatch(/<a [^>]*class="[^"]*\bh-11\b[^"]*"[^>]*data-landing-cta="request-access"|<a [^>]*data-landing-cta="request-access"[^>]*class="[^"]*\bh-11\b/)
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
     from md (p-5 below), its caption above a gap-4.
       · THE CAPTION (part 9, 18 Oct 2026, the landing editorial scale): no longer a fixed 110 px but four lines at the
         scale's steps, so a function of the window (`caption` below): 165 px at 1728, 156 at 1440, 142 at 1000, 133 at 390.
       · From md (part 8b, 18 Oct 2026, the orchestrator's capture): ONE `auto` row, centred in the grid. The index cell
         is five columns wide and its free area a box of the band's aspect as wide as the cell (`md:aspect-(--band-aspect)`),
         so the cell is 48 + caption + 16 + inner / aspect tall, capped at the stage less its gutters (vh − 32,
         `md:max-h-[calc(100svh-2rem)]`), where the area shrinks. The providers tile needs `providersNeed` — at the title
         role under a 24 rem content box (the cell under 432 px), at display from it — and its rows share the rest (part
         8d). The row is the taller of the two (the index cell stretched to it, never past its cap, its area at its foot),
         and the cells' top is 16 + (vh − 32 − row) / 2. The caption's growth grows the row, never the slot.
       · Below md (the mechanism unchanged): the index over the providers tile, the index taking what the providers tile
         (`providers` px, its content: about 240 since part 9) leaves of the screen; the area fills the cell. */
  /** The index caption (app/[locale]/(landing)/page.tsx `figureCaption`, part 9): the label (1.4 a line), the value (1.1), the day
   *  (1.4) and the last line — two lines of 1.45 in `max-w-sm`: the English line is about 24.6 em, the Turkish 27.6, so
   *  two lines at every window from 16 px (318 px wide at 390) to 19.6 px (384 at 1728) — and three gap-1s. */
  const caption = (vw: number) => 2 * 1.4 * step('label', vw) + 1.1 * step('value', vw) + 2 * 1.45 * step('line', vw) + 3 * 4
  /** The providers tile summed from its classes (part 9; the rows then share the free height, part 8d): from md p-6 48,
   *  the label (1.4 a line), the line mt-2 + two lines of 1.45 in its 30ch (three in a content box under 15 rem — the
   *  768 × 1024 cell, 218 px inside; English "Reserved capacity and minimums at these providers." is about 24 em), the
   *  list's pt-4 16 and six rows of 26 at the title role or 30 at display (from a 24 rem content box), "and others" mt-2
   *  + 1.4 a line; on the phone p-5 40, pt-6 24, three callout rows of 22 in two columns and two gap-1s. */
  function providersNeed(vw: number) {
    const md = vw >= 768
    const col = (vw - 32 - 7 * 16) / 8
    const inner = (md ? 3 * col + 2 * 16 : vw - 32) - (md ? 48 : 40)
    const label = 1.4 * step('label', vw)
    const line = 8 + (inner < 240 ? 3 : 2) * 1.45 * step('line', vw)
    const more = 8 + label
    return md ? 48 + label + line + 16 + 6 * (inner < 384 ? 26 : 30) + more : 40 + label + line + 24 + 3 * 22 + 2 * 4 + more
  }
  function estimate(vw: number, vh: number, providers = providersNeed(vw)) {
    const md = vw >= 768
    const height = md ? Math.max(380, vh * 0.62) : Math.max(280, vh * 0.5)
    const band = { left: 0, top: vh - height, width: vw, height }
    const aspect = band.width / band.height
    const col = (vw - 32 - 7 * 16) / 8
    const pad = md ? 24 : 20
    const cap_ = caption(vw)
    const head = 2 * pad + cap_ + 16
    const width = md ? 5 * col + 4 * 16 : vw - 32
    const inner = width - 2 * pad
    const providersWidth = md ? 3 * col + 2 * 16 : vw - 32
    const providersHeight = providers
    const cap = vh - 32
    /** The index cell's own height from md, uncapped: its padding, caption and gap over an area of the band's aspect. */
    const natural = head + inner / aspect
    const row = md ? Math.max(Math.min(cap, natural), providersHeight) : cap - 16 - providers
    const cellHeight = md ? Math.min(cap, row) : row
    const cell = { left: 16, top: md ? 16 + (cap - row) / 2 : 16, width, height: cellHeight }
    const areaHeight = md ? Math.min(inner / aspect, cellHeight - head) : cellHeight - head
    const area = { left: cell.left + pad, top: cell.top + cellHeight - pad - areaHeight, width: inner, height: areaHeight }
    const slot = fitSlot(area, aspect)
    return { band, cell, area, slot, row, natural, caption: cap_, captionBottom: cell.top + pad + cap_, move: chartMove(band, slot), providersWidth, providersHeight }
  }

  it('the caption, summed at the landing scale (part 9): 165 px at 1728, 156 at 1440, 151 at 1280, 142 at 1000, 137 at 844, 135 at 768, 133 at 390 (110 before)', () => {
    expect(caption(1728)).toBeCloseTo(165.008, 3)
    expect(caption(1440)).toBeCloseTo(155.72, 3)
    expect(caption(1280)).toBeCloseTo(150.56, 3)
    expect(caption(1000)).toBeCloseTo(141.53, 3)
    expect(caption(844)).toBeCloseTo(136.499, 3)
    expect(caption(768)).toBeCloseTo(134.576, 3)
    expect(caption(390)).toBeCloseTo(132.8, 3)
  })

  it('the providers tile, summed at the landing scale (part 9): 327 px at 1000 (title), 358 at 1440 and 362 at 1728 (display), 325 at 844 × 390; about 240 on the phone, its names two a row', () => {
    expect(providersNeed(1000)).toBeCloseTo(327.03, 2)
    expect(providersNeed(1440)).toBeCloseTo(357.96, 2)
    expect(providersNeed(1728)).toBeCloseTo(362.496, 2)
    expect(providersNeed(844)).toBeCloseTo(324.573, 2)
    expect(providersNeed(768), 'the line on three lines in a 218 px box').toBeCloseTo(346.994, 2)
    expect(providersNeed(390)).toBeCloseTo(239.6, 2)
  })

  it('1728 × 975 (the founder\'s window): one band 581 px tall, centred; the 1728 × 604.5 backdrop lands as 1006 × 352 right under the caption', () => {
    const e = estimate(1728, 975)
    expect([e.cell.width, e.area.width]).toEqual([1054, 1006])
    expect(e.cell.height, 'the index cell is its content: 48 + 165 + 16 + 352').toBeCloseTo(580.933, 3)
    expect(e.providersWidth, 'the providers cell 626 wide: the display role').toBe(626)
    expect(e.row).toBeCloseTo(e.cell.height, 6)
    expect(e.cell.top, 'the cells at y 197 …').toBeCloseTo(197.03, 2)
    expect(e.cell.top + e.cell.height, '… 778').toBeCloseTo(777.97, 2)
    expect(e.slot.width).toBeCloseTo(1006, 6)
    expect(e.slot.height, 'the slot as captured before part 9 (1006 × 352): the words grew, the chart did not').toBeCloseTo(351.925, 3)
    expect(e.slot.top).toBeCloseTo(e.captionBottom + 16, 6)
    expect(e.move.ms).toBeCloseTo(0.582, 3)
  })

  it('1440 × 900 (part 8b, part 9): one band 540 px tall, centred; the 1440 × 558 backdrop lands as 826 × 320 right under the caption (scale 0.574)', () => {
    const e = estimate(1440, 900)
    expect(e.band.height).toBeCloseTo(558, 6)
    expect(e.band.top).toBeCloseTo(342, 6)
    expect([e.cell.width, e.area.width]).toEqual([874, 826])
    expect(e.area.height, 'the area: the cell\'s width at the band\'s aspect').toBeCloseTo(320.075, 3)
    expect(e.cell.height, 'the index cell is its content: 48 + 156 + 16 + 320').toBeCloseTo(539.795, 3)
    expect(e.providersWidth, 'the providers cell 518 wide: the display role').toBe(518)
    expect(e.providersHeight).toBeCloseTo(357.96, 2)
    expect(e.row, 'the band is as tall as the index cell').toBeCloseTo(e.cell.height, 6)
    expect(e.cell.width / (e.cell.width + 16 + e.providersWidth), 'the index about 62 % of the row').toBeCloseTo(0.62, 2)
    expect(e.cell.top, 'the cells at y 180 …').toBeCloseTo(180.1, 2)
    expect(e.cell.top + e.cell.height, '… 720').toBeCloseTo(719.9, 2)
    // No dead air: the slot is the whole area, so it starts the gap-4 under the caption (part 8 left 374 px there).
    expect(e.slot.width).toBeCloseTo(826, 6)
    expect(e.slot.height).toBeCloseTo(320.075, 3)
    expect(Math.abs(e.slot.height - e.area.height), 'the slot fills the area').toBeLessThan(0.01)
    expect(e.slot.top, 'the slot\'s top is the caption\'s bottom + 16').toBeCloseTo(e.captionBottom + 16, 6)
    expect(e.slot.left).toBe(40)
    expect(e.slot.top).toBeCloseTo(375.82, 2)
    expect(e.move.ms).toBeCloseTo(0.574, 3)
    // The glide: the chart's top edge ends 34 px under the band's (342; 11 before part 9's caption) and its foot rises
    // 204 px (900 → 696). Part 8 had it settle toward its own foot (`--my` 198); part 1c's rose 160 px.
    expect(e.move.my).toBeCloseTo(33.82, 2)
    expect(e.band.top + e.band.height - (e.slot.top + e.slot.height)).toBeCloseTo(204.1, 1)
  })

  it('1000 × 540 (the founder\'s pane): the band 415 px tall at y 63; the chart lands as 551 × 209, over 180, under the caption', () => {
    const pane = estimate(1000, 540)
    expect(pane.band.height, 'the 380 px floor').toBe(380)
    expect(pane.cell.width).toBe(599)
    expect(pane.caption).toBeCloseTo(141.53, 2)
    expect(pane.cell.height, '48 + 142 + 16 + 209').toBeCloseTo(414.91, 2)
    expect(pane.providersWidth - 48, 'a content box under 24 rem: the names at title size').toBeLessThan(384)
    expect(pane.providersHeight, 'the providers tile fits the band').toBeLessThanOrEqual(pane.row)
    expect(pane.row).toBeCloseTo(pane.cell.height, 6)
    expect(Math.round(pane.slot.width)).toBe(551)
    expect(pane.slot.height, 'the chart lands with room to read it').toBeCloseTo(209.38, 2)
    expect(pane.slot.height).toBeGreaterThanOrEqual(180)
    expect(Math.abs(pane.slot.height - pane.area.height), 'no dead air').toBeLessThan(0.01)
    expect(pane.cell.top, 'the cells at y 63 … (16 + (508 − 415) / 2; 78 before part 9)').toBeCloseTo(62.55, 2)
    expect(pane.cell.top + pane.cell.height, '… 477').toBeCloseTo(477.45, 2)
    expect(pane.slot.top).toBeCloseTo(244.075, 3)
    expect(pane.move.my).toBeCloseTo(84.075, 3)
    expect(pane.move.ms).toBeCloseTo(0.551, 3)
  })

  it('1280 × 700 and 768 × 1024: the band is the index cell, 461 and 534 px tall, centred in the stage', () => {
    const wide = estimate(1280, 700)
    expect([wide.cell.width, wide.band.height]).toEqual([774, 434])
    expect(wide.cell.height).toBeCloseTo(460.72, 2)
    expect(Math.round(wide.slot.width)).toBe(726)
    expect(wide.slot.height).toBeCloseTo(246.16, 2)
    expect(wide.providersWidth, 'a content box from 24 rem (the cell 458, its box 410): the names at display size').toBe(458)
    expect(wide.providersHeight).toBeCloseTo(355.44, 2)
    expect(wide.row).toBeCloseTo(wide.cell.height, 6)
    expect(wide.cell.top).toBeCloseTo(119.64, 2)
    expect(wide.slot.top).toBeCloseTo(310.2, 2)
    expect(wide.move.my).toBeCloseTo(44.2, 2)
    const tablet = estimate(768, 1024)
    expect(tablet.cell.width).toBe(454)
    expect(tablet.band.height).toBeCloseTo(634.88, 2)
    expect(tablet.area.height).toBeCloseTo(335.63, 2)
    expect(tablet.cell.height).toBeCloseTo(534.2, 2)
    expect(tablet.providersWidth, 'the providers cell: 218 px inside, over "Google Vertex AI" at the title role (the name about 158 px, 190 with its mark and gap)').toBe(266)
    expect(tablet.row).toBeCloseTo(tablet.cell.height, 6)
    expect(tablet.cell.top).toBeCloseTo(244.9, 2)
  })

  it('844 × 390, a phone on its side: the index cell meets its cap (358 of a natural 405), the area shrinks to 158 and the slot is height-bound, still over 150 px tall', () => {
    const side = estimate(844, 390)
    expect(side.band.height, 'the 380 px floor').toBe(380)
    expect(side.cell.width).toBe(501.5)
    expect(side.natural, 'the cell\'s own height, over the cap (378 before part 9)').toBeCloseTo(404.68, 2)
    expect(side.cell.height, 'the cap: the stage less its gutters').toBe(358)
    expect(side.area.height).toBeCloseTo(157.5, 2)
    expect(side.slot.height).toBeCloseTo(157.5, 2)
    expect(side.slot.height, 'the chart still readable: over 150 px (184 before part 9)').toBeGreaterThan(150)
    expect(side.slot.width, 'height-bound: narrower than the area').toBeCloseTo(349.82, 2)
    expect(side.slot.width).toBeLessThan(side.area.width)
    expect(side.slot.left, 'at the area\'s left …').toBe(side.area.left)
    expect(side.slot.top + side.slot.height, '… and its foot').toBeCloseTo(side.area.top + side.area.height, 6)
    expect(side.slot.top, 'still the gap-4 under the caption').toBeCloseTo(side.captionBottom + 16, 6)
    expect(side.providersHeight, 'the providers tile fits the cap, about 33 px clear').toBeLessThanOrEqual(358)
    expect(390 - 32 - side.providersHeight).toBeCloseTo(33.43, 2)
    expect(side.row).toBe(358)
    expect(side.cell.top, 'the band fills the stage less its gutters: at y 16').toBe(16)
  })

  it('390 × 844 (below md): the providers tile in two columns (about 240 px since part 9), so the 390 × 422 backdrop still lands as 318 × 344 (scale 0.815)', () => {
    const { band, slot, move, area, cell } = estimate(390, 844)
    expect(band.height).toBeCloseTo(422, 6)
    expect(band.top).toBeCloseTo(422, 6)
    expect([cell.top, cell.width]).toEqual([16, 358])
    expect(cell.height, '812 − 16 − 240').toBeCloseTo(556.4, 2)
    expect(area.width).toBe(318)
    expect(area.height, 'the cell less 40 + 133 + 16').toBeCloseTo(367.6, 2)
    expect(slot.width).toBeCloseTo(318, 6)
    expect(slot.height).toBeCloseTo(344.09, 2)
    expect(slot.height, 'width-limited: the slot fits under the caption').toBeLessThanOrEqual(area.height)
    expect(move.ms).toBeCloseTo(0.815, 3)
    // A list of six names, one a line (a phone under 19.5 rem inside), is about 318 px: the slot would shrink to 268 × 290.
    expect(estimate(390, 844, 317.6).slot.width).toBeCloseTo(267.6, 1)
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

/* ── the landing editorial scale (part 9, 18 Oct 2026), app/globals.css read as text ──────── */

describe('the landing editorial scale (part 9): five steps on [data-landing], five utilities, the seven roles untouched', () => {
  /** `clamp(Arem, Brem + Cvw, Drem)` → [A, B, C, D] in px, C per 100 px of the viewport. */
  const clampPx = (v: string): number[] | null => {
    const m = /^clamp\((\d*\.?\d+)rem, (\d*\.?\d+)rem \+ (\d*\.?\d+)vw, (\d*\.?\d+)rem\)$/.exec(v)
    return m ? [Number(m[1]) * 16, Number(m[2]) * 16, Number(m[3]), Number(m[4]) * 16] : null
  }

  it('the five steps, exactly as written, on the landing\'s <main>; the arithmetic\'s SCALE is theirs', () => {
    const root = block(CSS, /^\[data-landing\]\s*\{/m)
    expect(root, 'one [data-landing] block').not.toBe('')
    const decl = Object.fromEntries([...root.matchAll(/--landing-(\w+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]))
    expect(decl).toEqual({
      lede: 'clamp(1.125rem, 0.9rem + 0.6vw, 1.5rem)',
      name: 'clamp(1.25rem, 1rem + 0.5vw, 1.625rem)',
      line: 'clamp(1rem, 0.85rem + 0.35vw, 1.25rem)',
      label: 'clamp(0.875rem, 0.8rem + 0.2vw, 1.0625rem)',
      value: 'clamp(2rem, 1.25rem + 1.5vw, 3rem)',
    })
    for (const [k, v] of Object.entries(decl)) {
      const px = clampPx(v)
      expect(px, k).not.toBeNull()
      px!.forEach((n, i) => expect(n, `${k}[${i}]`).toBeCloseTo(SCALE[k as keyof typeof SCALE][i]!, 9))
    }
  })

  it('five @utility rules, each a step with its own leading — real utilities, so `[&_…]:` and `before:` reach them', () => {
    const u = Object.fromEntries([...CSS.matchAll(/@utility landing-t-(\w+) \{\s*font-size: var\(--landing-(\w+)\);\s*line-height: (\d*\.?\d+);\s*\}/g)].map((m) => [m[1]!, [m[2], Number(m[3])]]))
    expect(u).toEqual({ lede: ['lede', 1.35], name: ['name', 1.2], line: ['line', 1.45], label: ['label', 1.4], value: ['value', 1.1] })
    expect(count(CSS, /@utility landing-t-/), 'five, each once').toBe(5)
  })

  it('computed: lede 18 · 20.4 · 23.0 · 24, name 20 · 21 · 23.2 · 24.6, line 16 · 17.1 · 18.6 · 19.6, label 14 · 14.8 · 15.7 · 16.3, value 32 · 35 · 41.6 · 45.9 (390 · 1000 · 1440 · 1728)', () => {
    const at = (s: keyof typeof SCALE) => [390, 1000, 1440, 1728].map((vw) => Math.round(step(s, vw) * 10) / 10)
    expect(at('lede')).toEqual([18, 20.4, 23, 24])
    expect(at('name')).toEqual([20, 21, 23.2, 24.6])
    expect(at('line')).toEqual([16, 17.1, 18.6, 19.6])
    expect(at('label')).toEqual([14, 14.8, 15.7, 16.3])
    expect(at('value')).toEqual([32, 35, 41.6, 45.9])
  })

  it('the seven roles are untouched: caption 12 · footnote 13 · body 14 · callout 15 · headline 17 · title 20 · display 24', () => {
    const theme = block(CSS, /@theme static\s*\{/)
    const roles = Object.fromEntries([...theme.matchAll(/--text-(\w+): (\d+)px;/g)].map((m) => [m[1]!, Number(m[2])]))
    expect(roles).toEqual({ caption: 12, footnote: 13, body: 14, callout: 15, headline: 17, title: 20, display: 24 })
  })
})
