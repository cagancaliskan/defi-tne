/* <HeroScene> — the landing's first screen and first scroll (components/landing/hero-scene.tsx; the landing
   rebuild, part 1c, 16 Oct 2026; the first scroll rebuilt in part 1e, the same day). Rendered to static markup —
   `createElement`, not JSX: vitest collects *.test.ts, and the house renders components in node
   (tests/unit/charts/workspace-render.test.ts).

     · THE STATIC TREE (reduced motion): the stage (the room and the band) in the flow, then the bento in the flow —
       the index cell with its caption and no second chart, the four page tiles — no track, nothing sticky, no
       `.landing-hero` (so no `--p`), and ONE h1 whose accessible name is the title exactly;
     · THE SCROLL TREE (part 1e, the founder: "making the whole page scale down looks like a cheap powerpoint design,
       make the morph more homogeneous"): one dark section (`data-theme="dark"`) that is the track, one sticky stage
       (never `fixed`), the text fading (`.landing-hero-fade`; the band carries no caption since part 1f), the chart's wrapper moving
       (`.landing-hero-chart`), the bento behind them `absolute`, inert and aria-hidden at the start, the index cell
       holding the caption and the chart's slot, the four tiles staggered by `--i`; `data-landing-morph="start"`;
     · BOTH: Request access is the stock Button over the locale Link (`data-slot="button"`,
       `data-variant="default"`, `data-landing-cta`); the figure is ONE canvas inside the one `[data-chart]`
       wrapper, `role="img"` named by the figure label; the band is the stage's BACKDROP (part 1g, 17 Oct 2026):
       `absolute` at the stage's foot, edge to edge, 62svh from `md` (never under 380 px), 50svh below (never under
       280 px), under the room (`z-0` under `z-10`), the room centred in the stage (`pt-16 pb-16`), the top fade on
       ONE element (the chart's moving wrapper), with no caption beside it (the caption lives in the index tile);
       the chart's inks carry no red (`CHART_INKS`: a fall is the muted ink, never `--down`); every letter carries
       its own `--lit-delay`, and the shuffle is the same on every render (server = browser);
     · THE MORPH'S MATHS (components/landing/use-scroll-progress.ts): a cubic ease-out, the start / moving /
       end thresholds, the track's progress, the slot fitted to the band's aspect and the chart's move (one uniform
       scale, the top-left corner's travel) — with the 1440 × 900 and 390 × 844 layouts worked through (part 1g: the
       taller backdrop band lands as 1004 × 389 and 318 × 344).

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
const { chartMove, easeOutQuart, fitSlot, morphState, trackProgress, MORPH_EDGE, TEXT_GONE, TILES_FROM } = await import('@/components/landing/use-scroll-progress')

const ROOT = join(__dirname, '..', '..', '..')
const EN = JSON.parse(readFileSync(join(ROOT, 'messages', 'en', 'landing.json'), 'utf8')) as {
  lede: string
  requestAccess: string
  hero: { title: string; figureLabel: string }
}
const PAGE_TILES = TILE_SLUGS.filter((t) => t !== 'index')

function render(): string {
  return renderToStaticMarkup(
    h(HeroScene, {
      title: EN.hero.title,
      description: EN.lede,
      never: 'We are never a party to a transfer, and never hold keys or money.',
      ctaLabel: EN.requestAccess,
      ctaHref: '/signup',
      figureLabel: EN.hero.figureLabel,
      // The page's caption carries digits (the value, the day) inside its `[data-landing-data]` block.
      figureCaption: h('div', { 'data-landing-data': '', 'data-probe': 'caption' }, 'D2 · 0.6244'),
      indexValues: [1, 3, 2, 5, 4, 6, 5, 7],
      tiles: PAGE_TILES.map((slug) => ({ slug, wide: h('p', { 'data-probe': `${slug}-wide` }, slug), narrow: slug === 'consent' || slug === 'audiences' ? null : h('p', { 'data-probe': `${slug}-narrow` }, slug) })),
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
    expect(count(html, /data-landing-tile="/)).toBe(5)
    expect(TILE_SLUGS.map((t) => html.includes(`data-landing-tile="${t}"`))).toEqual([true, true, true, true, true])
    expect(html).not.toMatch(/\bsticky\b/)
    expect(html).not.toMatch(/position:\s*fixed/)
    expect(html).not.toMatch(/h-\[2[24]0svh\]|landing-hero-(?:fade|chart|tile)|data-landing-morph/)
    expect(html, 'the tiles are readable: not inert, not hidden').not.toMatch(/\binert\b|data-landing-tiles=""[^>]*aria-hidden/)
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
    expect(count(html, /data-chart=""/)).toBe(1)
  })

  it('draws exactly one h1, named by the title exactly', () => {
    s.reduce = true
    const html = render()
    expect(count(html, /<h1\b/)).toBe(1)
    expect(accessibleText(element(html, 'h1'))).toBe(EN.hero.title)
  })

  it('shows each page tile at the layout the viewport needs', () => {
    s.reduce = true
    expect(render()).toMatch(/data-probe="ticket-wide"/)
    s.md = false
    const phone = render()
    expect(phone).toMatch(/data-probe="ticket-narrow"/)
    expect(phone).not.toMatch(/data-probe="consent-/)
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
    expect(count(html, /data-landing-tile="/)).toBe(5)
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

  it('the tiles fade in one after another: the index and consent at 0, audiences 1, ticket 2, quotes 3', () => {
    const html = render()
    const order = [...html.matchAll(/<div class="([^"]*)" style="--i:(\d)" data-landing-tile="([a-z]+)"/g)].map((m) => [m[3], Number(m[2]), /\blanding-hero-tile\b/.test(m[1]!)])
    expect(order).toEqual([
      ['index', 0, true],
      ['consent', 0, true],
      ['audiences', 1, true],
      ['ticket', 2, true],
      ['quotes', 3, true],
    ])
  })

  it('each cell is a filled container and nothing else: the container radius, no border, ring or shadow', () => {
    const cells = [...render().matchAll(/<div class="([^"]*)"[^>]*data-landing-tile="/g)].map((m) => m[1]!)
    expect(cells).toHaveLength(5)
    for (const c of cells) {
      expect(c).toMatch(/\brounded-xl\b/)
      expect(c).toMatch(/\bbg-card\b/)
      expect(c).not.toMatch(/\b(?:border|ring|shadow|outline)(?:-|\b)/)
    }
  })

  it('without JavaScript the track is laid out the static way', () => {
    const html = render()
    expect(html).toMatch(/<noscript><style>\.landing-hero\{height:auto!important\}/)
    expect(html).toMatch(/\[data-landing-stage\]\{position:relative!important/)
    expect(html).toMatch(/\.landing-hero-tile\{opacity:1!important/)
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
      expect(html, 'the lede is the line').toContain(`>${EN.lede.replace(/'/g, '&#x27;')}<`)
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
      expect(accessibleText(html.replace(/<div data-landing-data=""[^>]*>[^<]*<\/div>/g, ''))).not.toMatch(/\p{Nd}/u)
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
  it('a cubic ease-out, clamped', () => {
    expect(easeOutQuart(0)).toBe(0)
    expect(easeOutQuart(1)).toBe(1)
    expect(easeOutQuart(0.5)).toBeCloseTo(0.875, 10)
    expect(easeOutQuart(-1)).toBe(0)
    expect(easeOutQuart(2)).toBe(1)
    // Monotone: the morph never runs backwards while the page scrolls forwards.
    const xs = Array.from({ length: 101 }, (_, i) => easeOutQuart(i / 100))
    expect(xs.every((x, i) => i === 0 || x >= xs[i - 1]!)).toBe(true)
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

  /* The layouts worked through, from the scene's classes (a static estimate; the hook measures the real boxes):
     the band is the stage's backdrop (part 1g), 62svh from md (never under 380 px), 50svh below (never under 280 px),
     at the stage's foot; the bento is p-4 gap-4 in an svh-tall stage, eight columns, rows 1 : ½ : ½ : 1; the index
     cell spans six columns and three rows from md (all eight below), p-6 from md (p-5 below), its caption (four lines)
     about 110 px above a gap-4. */
  function estimate(vw: number, vh: number) {
    const md = vw >= 768
    const height = md ? Math.max(380, vh * 0.62) : Math.max(280, vh * 0.5)
    const band = { left: 0, top: vh - height, width: vw, height }
    const col = (vw - 32 - 7 * 16) / 8
    const fr = (vh - 32 - 3 * 16) / 3
    const cell = { left: 16, top: 16, width: md ? 6 * col + 5 * 16 : vw - 32, height: fr + fr / 2 + fr / 2 + 2 * 16 }
    const pad = md ? 24 : 20
    const caption = 110
    const area = { left: cell.left + pad, top: cell.top + pad + caption + 16, width: cell.width - 2 * pad, height: cell.height - 2 * pad - caption - 16 }
    const slot = fitSlot(area, band.width / band.height)
    return { band, area, slot, move: chartMove(band, slot) }
  }

  it('1440 × 900: a 1440 × 558 backdrop at (0, 342) lands as 1004 × 389 in the index tile (scale 0.70), inside its free area', () => {
    const { band, slot, move, area } = estimate(1440, 900)
    expect(band.height).toBeCloseTo(558, 6)
    expect(band.top).toBeCloseTo(342, 6)
    expect(slot.width).toBeCloseTo(1004, 6)
    expect(slot.height).toBeCloseTo(389.05, 2)
    expect(slot.height, 'width-limited: the slot fits under the caption').toBeLessThanOrEqual(area.height)
    expect(move.ms).toBeCloseTo(0.697, 3)
    expect(move.my).toBeCloseTo(-160.4, 1)
  })

  it('390 × 844: a 390 × 422 backdrop at (0, 422) lands as 318 × 344 in the index tile (scale 0.82), inside its free area', () => {
    const { band, slot, move, area } = estimate(390, 844)
    expect(band.height).toBeCloseTo(422, 6)
    expect(band.top).toBeCloseTo(422, 6)
    expect(slot.width).toBeCloseTo(318, 6)
    expect(slot.height).toBeCloseTo(344.09, 2)
    expect(slot.height, 'width-limited: the slot fits under the caption').toBeLessThanOrEqual(area.height)
    expect(move.ms).toBeCloseTo(0.815, 3)
  })

  it('the floors: a short screen keeps a 380 px band from md and a 280 px one below it', () => {
    expect(estimate(1440, 560).band.height).toBe(380)
    expect(estimate(390, 520).band.height).toBe(280)
  })
})
