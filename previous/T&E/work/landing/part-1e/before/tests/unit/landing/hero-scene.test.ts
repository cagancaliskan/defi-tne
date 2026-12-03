/* <HeroScene> — the landing's first screen and first scroll (components/landing/hero-scene.tsx; the landing
   rebuild, part 1c, 16 Oct 2026). Rendered to static markup — `createElement`, not JSX: vitest collects *.test.ts,
   and the house renders components in node (tests/unit/charts/workspace-render.test.ts).

     · THE STATIC TREE (reduced motion): the hero content in normal flow, then the five tiles in a plain grid —
       no ContainerScroll track, nothing sticky, no fixed layer — and ONE h1 whose accessible name is the title
       exactly (the letters are aria-hidden, one sr-only copy names it);
     · THE SCROLL TREE: the catalog's ContainerScroll track, the hero layer fixed at first (ContainerScale), the
       sticky bento of five BentoCells, inert and aria-hidden while the stage covers it;
     · BOTH: Request access is the stock Button over the locale Link (`data-slot="button"`,
       `data-variant="default"`, `data-landing-cta`); the figure (part 1d, 16 Oct 2026) is ONE canvas inside the
       one `[data-chart]` wrapper, `role="img"` named by the figure label, the band full-width at the stage's foot
       (38svh from `md`, 30svh below, never under 240 px) with its caption beside it and outside the image (a
       child of `role="img"` is presentational); every letter carries its own `--lit-delay`, and the shuffle is
       the same on every render (server = browser).

   The media queries are mocked at the hook (components/ui/marquee-utils/use-media-query.ts): a static render
   never calls matchMedia — `useSyncExternalStore` takes the hook's server answer — so the hook is the seam a
   node render can turn. The catalog files render for real; the chart's canvas is drawn in an effect, which a
   static render never runs (its geometry is held by tests/unit/landing/chart-geometry.test.ts). */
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
const { litWords, litOrder, LIT_START, LIT_STEP } = await import('@/components/landing/lit-letters')

const ROOT = join(__dirname, '..', '..', '..')
const EN = JSON.parse(readFileSync(join(ROOT, 'messages', 'en', 'landing.json'), 'utf8')) as {
  lede: string
  requestAccess: string
  hero: { title: string; figureLabel: string }
}

function render(): string {
  return renderToStaticMarkup(
    h(HeroScene, {
      title: EN.hero.title,
      description: EN.lede,
      never: 'We are never a party to a transfer, and never hold keys or money.',
      ctaLabel: EN.requestAccess,
      ctaHref: '/signup',
      figureLabel: EN.hero.figureLabel,
      // The page's caption carries digits (the series' name, the value, the day) inside its `[data-landing-data]` block.
      figureCaption: h('div', { 'data-landing-data': '', 'data-probe': 'caption' }, 'D2 · 0.6244'),
      indexValues: [1, 3, 2, 5, 4, 6, 5, 7],
      tiles: TILE_SLUGS.map((slug) => ({ slug, wide: h('p', { 'data-probe': `${slug}-wide` }, slug), narrow: slug === 'consent' || slug === 'audiences' ? null : h('p', { 'data-probe': `${slug}-narrow` }, slug) })),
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

const count = (html: string, re: RegExp) => [...html.matchAll(new RegExp(re.source, 'g'))].length

beforeEach(() => {
  s.reduce = false
  s.md = true
})

describe('the static tree (reduced motion)', () => {
  it('renders the hero in normal flow and five tiles in a plain grid: no track, nothing sticky, nothing fixed', () => {
    s.reduce = true
    const html = render()
    expect(html).toMatch(/data-landing-section="hero"/)
    expect(html).toMatch(/data-landing-hero="static"/)
    expect(count(html, /data-landing-tile="/)).toBe(5)
    expect(TILE_SLUGS.map((t) => html.includes(`data-landing-tile="${t}"`))).toEqual([true, true, true, true, true])
    expect(html).not.toMatch(/\bsticky\b/)
    expect(html).not.toMatch(/position:\s*fixed/)
    expect(html).not.toMatch(/h-\[240vh\]/)
    expect(html, 'the tiles are readable: not inert, not hidden').not.toMatch(/\binert\b|data-landing-tiles=""[^>]*aria-hidden/)
  })

  it('draws exactly one h1, named by the title exactly', () => {
    s.reduce = true
    const html = render()
    expect(count(html, /<h1\b/)).toBe(1)
    expect(accessibleText(element(html, 'h1'))).toBe(EN.hero.title)
  })

  it('shows each cell at the layout the viewport needs', () => {
    s.reduce = true
    expect(render()).toMatch(/data-probe="index-wide"/)
    s.md = false
    const phone = render()
    expect(phone).toMatch(/data-probe="index-narrow"/)
    expect(phone).not.toMatch(/data-probe="consent-/)
  })
})

describe('the scroll tree', () => {
  it('renders the catalog\'s ContainerScroll track, the fixed hero layer and the sticky bento of five cells', () => {
    const html = render()
    expect(html).toMatch(/data-landing-hero="scroll"/)
    expect(html).toMatch(/class="[^"]*relative min-h-screen w-full[^"]*h-\[240vh\][^"]*md:h-\[300vh\]/)
    const layer = /<div[^>]*data-landing-hero-layer=""[^>]*>/.exec(html)
    expect(layer, 'the hero layer').not.toBeNull()
    expect(layer![0], 'ContainerScale is fixed from the first frame').toMatch(/position:\s*fixed/)
    expect(html).toMatch(/class="[^"]*sticky top-0[^"]*"[^>]*data-landing-tiles=""/)
    expect(count(html, /data-landing-tile="/)).toBe(5)
    expect(count(html, /<h1\b/)).toBe(1)
    expect(accessibleText(element(html, 'h1'))).toBe(EN.hero.title)
  })

  it('the bento is inert and hidden while the stage covers it (the first screen holds one control)', () => {
    const html = render()
    const grid = /<div[^>]*data-landing-tiles=""[^>]*>/.exec(html)![0]
    expect(grid).toMatch(/aria-hidden="true"/)
    expect(grid).toMatch(/\binert=""/)
  })

  it('without JavaScript the hero layer goes back into the flow', () => {
    expect(render()).toMatch(/<noscript><style>\[data-landing-hero-layer\]\{position:relative!important/)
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
      expect(figure![1], 'nothing but the canvas inside the image').toMatch(/^<canvas [^>]*><\/canvas>$/)
      expect(figure![0], 'the band: 30svh, 38svh from md, never under 240 px').toMatch(/h-\[max\(240px,30svh\)\] md:h-\[max\(240px,38svh\)\]/)
      expect(html, 'the lede is the line').toContain(`>${EN.lede.replace(/'/g, '&#x27;')}<`)
    })

    it(`${reduce ? 'static' : 'scroll'}: the band is full-width at the foot of the stage, its caption beside it and outside the image`, () => {
      s.reduce = reduce
      const html = render()
      const stage = /<div[^>]*data-landing-stage=""[^>]*>/.exec(html)![0]
      expect(stage, 'the stage has no side padding of its own: the band runs edge to edge').not.toMatch(/\bpx-\d/)
      const band = /<div class="([^"]*)" data-landing-band-figure="">/.exec(html)
      expect(band, 'the band').not.toBeNull()
      expect(band![1]).toMatch(/\bw-full\b/)
      expect(band![1]).not.toMatch(/\b(?:p|px|pl|pr|mx)-/)
      const caption = html.indexOf('data-probe="caption"')
      expect(caption, 'the caption is drawn').toBeGreaterThan(html.indexOf('data-landing-band-figure'))
      expect(caption, 'the caption comes before the image, outside it').toBeLessThan(html.indexOf('role="img"'))
      expect(html.slice(html.indexOf('data-landing-band-figure')), 'the band is the stage\'s last part').not.toMatch(/data-landing-cta|<h1\b/)
      // No digit is drawn outside the caption's [data-landing-data] block.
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
