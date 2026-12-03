/* The hero's tiles (components/landing/hero-tiles/*; Round 4 · landing part 1c, lane L-TILES, 16 Oct 2026; part 8,
   lane L8-BENTO, 18 Oct 2026: the bento is two cells, the index and the providers tile).

   Each tile is rendered to static markup — `createElement`, not JSX (vitest collects *.test.ts), and the async
   server components are awaited by the house helper (tests/unit/components/account/render.ts) — with the REAL
   messages: `getTranslations` is next-intl's own `createTranslator` over messages/<locale>/*.json, and a missing key
   throws, so a tile can never print a key path. Turkish is the TR files with English filling what TR does not have
   yet, which is what the dev merge does.

   Held, for every tile in every layout it is drawn in:
     · it renders its root (`data-landing-tile`, `data-layout`), the contract's flex column with its padding;
     · EVERY DIGIT in the text sits inside `[data-landing-data]` (landing-truth (b), e2e landing (c));
     · no state chip (`data-state-chip`), no chart (`data-chart`, `role="img"`, an svg or a canvas) — the hero's canvas
       chart is the landing's one chart — no image element (the providers' marks are CSS masks, part 8c) and no <table>;
     · no control: no button, link, input or tab stop (the first screen's control budget is the hero's);
     · no border, ring, outline or shadow class anywhere in the tile;
     · a data tile carries the one "Sample" footnote; the providers tile, which shows no data, carries none;
     · the number strings are identical in English and Turkish.
   The index tile (index.tsx, not drawn on the landing since part 1e; its value the sample's estimate, never amber) is
   unchanged. The providers tile (part 8; the founder: "we target from all providers like openai, anthropic, elevenlabs
   and etc. all"): the label, the line, the six names in the founder's order from the messages (the same strings in both
   locales), "and others"; no digit, no link, no image element, no "Sample" and no `[data-landing-data]` — nothing on it is data.
   The consent, audiences, ticket and quotes tiles are retired in part 8, their files deleted. Part 8b (18 Oct 2026):
   on the phone the marks and names stand in two columns at the callout role (one under a 19.5 rem content box); from `md`
   the rows share the tile's free height (part 8d). Part 9 (18 Oct 2026; the founder: "the main texts and titles are
   fucking small but examples and logos and etc. are fucking big"): the tiles' words are the landing editorial scale
   (app/globals.css `landing-t-*`) — the providers' label and "and others" `landing-t-label`, its line `landing-t-line`;
   the index tile's label and kind line `landing-t-label`, its name `landing-t-line`, its value `landing-t-value` — and
   the marks stand at text height (`size-[1em]`, part 8d's 1.2em before). */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h } from 'react'
import { createTranslator } from 'next-intl'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { renderServer } from '../components/account/render'

const ROOT = join(__dirname, '..', '..', '..')
type Tree = { [k: string]: string | Tree }
type Locale = 'en' | 'tr'

function loadAll(locale: Locale): Tree {
  const dir = join(ROOT, 'messages', locale)
  const out: Tree = {}
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) out[f.replace(/\.json$/, '')] = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Tree
  return out
}
/** `over` wins; `base` fills what `over` lacks. */
function fill(base: Tree, over: Tree): Tree {
  const out: Tree = { ...base }
  for (const [k, v] of Object.entries(over)) {
    const b = out[k]
    out[k] = typeof v === 'object' && typeof b === 'object' ? fill(b, v) : v
  }
  return out
}
const EN = loadAll('en')
const MESSAGES: Record<Locale, Tree> = { en: EN, tr: fill(EN, loadAll('tr')) }

vi.mock('next-intl/server', () => ({
  getTranslations: async (arg?: string | { locale?: Locale; namespace?: string }) => {
    const locale: Locale = typeof arg === 'object' && arg.locale ? arg.locale : 'en'
    const namespace = typeof arg === 'string' ? arg : arg?.namespace
    return createTranslator({
      locale,
      messages: MESSAGES[locale] as never,
      ...(namespace ? { namespace: namespace as never } : {}),
      onError: (e) => {
        throw e
      },
    })
  },
}))

const { IndexTile } = await import('@/components/landing/hero-tiles/index')
const { ProvidersTile, PROVIDERS } = await import('@/components/landing/hero-tiles/providers')

type Layout = 'wide' | 'square' | 'portrait'
type TileFn = (p: { locale: Locale; layout: Layout }) => Promise<unknown>
const TILES: { name: string; tile: TileFn; layouts: Layout[]; data: boolean }[] = [
  { name: 'index', tile: IndexTile as TileFn, layouts: ['wide', 'portrait'], data: true },
  // The page draws it `square` from md and `portrait` below (app/[locale]/(landing)/page.tsx).
  { name: 'providers', tile: ProvidersTile as TileFn, layouts: ['square', 'portrait'], data: false },
]
const CASES = TILES.flatMap((t) => t.layouts.map((layout) => ({ ...t, layout })))

const render = (tile: TileFn, locale: Locale, layout: Layout) => renderServer(h(tile as never, { locale, layout }))

/* ── a small reader for static markup ─────────────────────────────────────────────────────── */

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
const decode = (t: string): string =>
  t
    .replace(/&#x([0-9a-f]+);/gi, (_m, x: string) => String.fromCodePoint(parseInt(x, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')

type Run = { text: string; inData: boolean }
/** Every text run, and whether an element on its path carries `data-landing-data`. */
function runs(html: string): Run[] {
  const stack: boolean[] = [false]
  const out: Run[] = []
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, close, tag, attrs, self, text] = m
    if (text !== undefined) {
      out.push({ text: decode(text), inData: stack[stack.length - 1]! })
      continue
    }
    if (!tag) continue
    if (close) {
      if (stack.length > 1) stack.pop()
      continue
    }
    if (self || VOID.has(tag.toLowerCase())) continue
    stack.push(stack[stack.length - 1]! || /\sdata-landing-data(=|\s|$)/.test(attrs ?? ''))
  }
  return out
}
const textOf = (html: string) => runs(html).map((r) => r.text).join('')
const strayDigits = (html: string) => runs(html).filter((r) => !r.inData && /\p{Nd}/u.test(r.text)).map((r) => r.text.trim())
const dataNumbers = (html: string) => runs(html).filter((r) => r.inData).flatMap((r) => r.text.match(/\p{Nd}[\p{Nd}.,]*/gu) ?? [])
const classTokens = (html: string) => [...html.matchAll(/\sclass="([^"]*)"/g)].flatMap((m) => m[1]!.split(/\s+/).filter(Boolean))
const rootTag = (html: string) => /^<([a-z]+)([^>]*)>/.exec(html)
/** The utility a token names, without its variants (`@lg:md:hover:ring-2` → `ring-2`). */
const utility = (token: string) => token.split(':').pop()!.replace(/^!/, '')
const EDGE = /^(?:border(?:-|$)|ring(?:-|$)|inset-ring|outline(?:-|$)|shadow(?:-|$)|inset-shadow|drop-shadow)/

/* ── the renders ──────────────────────────────────────────────────────────────────────────── */

const markup = new Map<string, string>()
const key = (name: string, locale: Locale, layout: Layout) => `${name}:${locale}:${layout}`
const html = (name: string, layout: Layout, locale: Locale = 'en') => markup.get(key(name, locale, layout))!

beforeAll(async () => {
  for (const c of CASES) for (const locale of ['en', 'tr'] as const) markup.set(key(c.name, locale, c.layout), await render(c.tile, locale, c.layout))
})

describe('the hero tiles — the contract every tile keeps', () => {
  it.each(CASES.map((c) => [c.name, c.layout] as const))('%s (%s): its root is the contract flex column, in the cell, with no edge', (name, layout) => {
    const out = html(name, layout)
    const root = rootTag(out)
    expect(root, 'a root element').not.toBeNull()
    expect(root![2]).toContain(`data-landing-tile="${name}"`)
    expect(root![2]).toContain(`data-layout="${layout}"`)
    const rootClasses = /class="([^"]*)"/.exec(root![2])![1]!.split(/\s+/)
    for (const c of ['flex', 'flex-col', 'h-full', 'w-full', 'p-5', 'md:p-6']) expect(rootClasses, c).toContain(c)
    expect(rootClasses.filter((t) => EDGE.test(utility(t))), 'no border, ring, outline or shadow on the root').toEqual([])
  })

  it.each(CASES.map((c) => [c.name, c.layout] as const))('%s (%s): every digit sits inside [data-landing-data]', (name, layout) => {
    for (const locale of ['en', 'tr'] as const) expect(strayDigits(html(name, layout, locale)), locale).toEqual([])
  })

  it.each(CASES.map((c) => [c.name, c.layout] as const))('%s (%s): no state chip, no chart, no table, no control', (name, layout) => {
    const out = html(name, layout)
    expect(out).not.toMatch(/data-state-chip/)
    expect(out).not.toMatch(/data-chart/)
    expect(out).not.toMatch(/role="img"/)
    expect(out).not.toMatch(/<(svg|canvas|table|img|picture)\b/)
    expect(out).not.toMatch(/<(button|a|input|select|textarea|details|summary)\b/)
    expect(out).not.toMatch(/tabindex=|role="(button|link)"/)
  })

  it.each(CASES.map((c) => [c.name, c.layout] as const))('%s (%s): no border, ring, outline or shadow anywhere in the tile (row hairlines are divide-y)', (name, layout) => {
    expect(classTokens(html(name, layout)).filter((t) => EDGE.test(utility(t)))).toEqual([])
  })

  it.each(CASES.map((c) => [c.name, c.layout, c.data] as const))('%s (%s): a data tile carries one "Sample" footnote; the providers tile none', (name, layout, data) => {
    const out = html(name, layout)
    const n = out.match(/data-landing-sample=""/g)?.length ?? 0
    expect(n).toBe(data ? 1 : 0)
    if (data) expect(out).toMatch(/data-landing-sample=""[^>]*>Sample</)
  })

  it.each(CASES.map((c) => [c.name, c.layout] as const))('%s (%s): the number strings are the same in English and Turkish', (name, layout) => {
    const en = dataNumbers(html(name, layout, 'en'))
    expect(dataNumbers(html(name, layout, 'tr'))).toEqual(en)
  })

  it('the house type roles only: no text-[Npx] and no named Tailwind size', () => {
    const all = CASES.flatMap((c) => classTokens(html(c.name, c.layout)))
    expect(all.filter((t) => /^text-\[\d/.test(utility(t)) || /^text-(xs|sm|base|lg|xl|\dxl)$/.test(utility(t)))).toEqual([])
    expect(all.filter((t) => /^(uppercase|tracking-)/.test(utility(t)))).toEqual([])
  })
})

describe('the index tile draws its one fact from the sample (unchanged)', () => {
  it('index: the series, its latest value in the column unit, the kind word and the day — and the value is not amber', () => {
    for (const layout of ['wide', 'portrait'] as const) {
      const out = html('index', layout)
      const text = textOf(out)
      expect(text).toContain('Price index')
      expect(text).toContain('OpenAI GC · US-East · D2 · 6-12 months')
      expect(text).toContain('0.6244 per unit')
      expect(text).toContain('Index · 13 Sep 2026')
      expect(out).toMatch(/<time dateTime="2026-09-13"/)
      expect(out).toMatch(/data-figure-cell="landing:tile:index"/)
      expect(out, 'a synthetic sample is never a transaction anyone saw (ADR-07)').not.toMatch(/data-tone="signal"/)
      expect(out).toMatch(/title="ESTIMATE · /)
    }
  })

  it('index: its words on the landing editorial scale (part 9) — the label and the kind line `landing-t-label`, the name `landing-t-line`, the value `landing-t-value`; "Sample" stays at the caption role', () => {
    for (const layout of ['wide', 'portrait'] as const) {
      const out = html('index', layout)
      expect(out).toMatch(/<p class="m-0 landing-t-label text-muted-foreground">Price index<\/p>/)
      const spans = [...out.matchAll(/<span class="([^"]*)"/g)].map((m) => m[1]!.split(' '))
      expect(spans.filter((c) => c.includes('landing-t-line')), `${layout}: the name`).toHaveLength(1)
      expect(spans.filter((c) => c.includes('landing-t-value')), `${layout}: the value`).toHaveLength(1)
      expect(spans.filter((c) => c.includes('landing-t-label')), `${layout}: the kind line`).toHaveLength(1)
      expect(out, 'no display or callout role left on the words').not.toMatch(/\btext-(?:display|callout|footnote)\b/)
      expect(out).toMatch(/<p data-landing-sample="" class="m-0 text-caption text-muted-foreground">Sample<\/p>/)
    }
  })
})

describe('the providers tile (part 8): what changes hands, as names in type', () => {
  const names = (locale: Locale) => (((MESSAGES[locale].landing as Tree).tiles as Tree).providers as Tree).names as Tree
  const words = (locale: Locale, k: string) => (((MESSAGES[locale].landing as Tree).tiles as Tree).providers as Tree)[k] as string
  /** Each row: its key and its name — the mark (a masked span, part 8c) sits before the name's span. */
  const drawn = (out: string) => [...out.matchAll(/<li data-landing-provider="(\w+)"[^>]*><span aria-hidden="true" data-landing-provider-mark="\1"[^>]*><\/span><span>([^<]*)<\/span><\/li>/g)].map((m) => [m[1], decode(m[2]!)])

  it('names six providers in the founder\'s order, the keys of the messages in the same order', () => {
    expect([...PROVIDERS]).toEqual(['openai', 'anthropic', 'azure', 'bedrock', 'vertex', 'elevenlabs'])
    for (const locale of ['en', 'tr'] as const) expect(Object.keys(names(locale)), locale).toEqual([...PROVIDERS])
  })

  it.each(['square', 'portrait'] as const)('%s: the six names, from the messages, as one list in order — in both locales', (layout) => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html('providers', layout, locale)
      expect(out.match(/<ul\b/g), `${locale}: one list`).toHaveLength(1)
      expect(out.match(/<li\b/g), `${locale}: six items`).toHaveLength(6)
      expect(drawn(out), locale).toEqual(PROVIDERS.map((k) => [k, names(locale)[k]]))
    }
    expect(drawn(html('providers', layout, 'en')).map(([, n]) => n)).toEqual(['OpenAI', 'Anthropic', 'Microsoft Azure', 'Amazon Bedrock', 'Google Vertex AI', 'ElevenLabs'])
  })

  it('the names are the same strings in English and Turkish', () => {
    expect(names('tr')).toEqual(names('en'))
  })

  it.each(['square', 'portrait'] as const)('%s: the label, the line, the names, then "and others" — in that order, in both locales', (layout) => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html('providers', layout, locale)
      const text = textOf(out)
      const at = [words(locale, 'title'), words(locale, 'line'), names(locale).openai as string, names(locale).elevenlabs as string, words(locale, 'more')].map((w) => text.indexOf(w))
      expect(at.every((i) => i >= 0), `${locale}: every word drawn`).toBe(true)
      expect([...at].sort((x, y) => x - y), `${locale}: in order`).toEqual(at)
      expect(text.endsWith(words(locale, 'more')), `${locale}: "and others" closes the tile`).toBe(true)
    }
    const en = html('providers', layout)
    // Part 9: the words on the landing editorial scale (app/globals.css), never a role under the names' title/display.
    expect(en).toMatch(/<p class="m-0 landing-t-label text-muted-foreground">What changes hands<\/p>/)
    expect(en).toMatch(/<p class="m-0 mt-2 max-w-\[30ch\] landing-t-line text-muted-foreground">Reserved capacity and minimums at these providers\.<\/p>/)
    expect(en).toMatch(/<p class="m-0 mt-2 landing-t-label text-muted-foreground">and others<\/p>/)
    expect([...en.matchAll(/<p class="([^"]*)"/g)].flatMap((m) => m[1]!.split(' ')).filter((c) => /^text-(?:caption|footnote|body|callout|headline|title|display)$/.test(c)), 'no house role on the tile\'s words').toEqual([])
  })

  it.each(['square', 'portrait'] as const)('%s: no digit, no link, no image element, no "Sample" and no [data-landing-data] — nothing on it is data', (layout) => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html('providers', layout, locale)
      expect(textOf(out), locale).not.toMatch(/\p{Nd}/u)
      expect(out).not.toMatch(/<a\b|href=/)
      // Part 8c (the founder: "you can use maybe their logo too"): the marks are CSS masks on spans filled with the current
      // ink — never an <img>, an <svg> or a background image, and always this origin's file (no third-party request).
      expect(out, 'no image, svg, picture or background image').not.toMatch(/<(img|svg|picture)\b|background-image|bg-\[url/)
      const marks = [...out.matchAll(/<span aria-hidden="true" data-landing-provider-mark="(\w+)" class="([^"]*)" style="([^"]*)"><\/span>/g)]
      expect(marks.map((m) => m[1]), `${locale}: six marks, one a provider, in order`).toEqual([...PROVIDERS])
      for (const [, key, cls, style] of marks) {
        // Part 9 ("logos … are fucking big"): the mark at text height, 1em — 20 px beside a 20 px name, 24 beside 24.
        expect(cls!.split(' ')).toEqual(['inline-block', 'size-[1em]', 'shrink-0', 'bg-current', 'mask-center', 'mask-contain', 'mask-no-repeat'])
        expect(style, 'the mark is this origin\'s file').toBe(`mask-image:url(/brand/providers/${key}.svg)`)
        expect(existsSync(join(process.cwd(), 'public/brand/providers', `${key}.svg`)), `public/brand/providers/${key}.svg is on disk`).toBe(true)
      }
      expect(out).not.toMatch(/data-landing-data|data-landing-sample/)
      expect(textOf(out)).not.toContain(((MESSAGES[locale].landing as Tree).tiles as Tree).sample as string)
    }
  })

  /* Part 8c (18 Oct 2026; the founder, shown the tile at his full window: "the space usage here is terrible. fix it"):
     the tile was first filled by SCALING the names to it (a width-and-height clamp, 44 to 50 px); then — "logos and
     texts are fucking stacked. looking absurdly big. fix this as an UX UI expert" — part 8d fills it by RHYTHM: the
     names at the title role (display from a 24 rem content box, `@sm`), the mark 1.2em (1em since part 9), and the list
     `flex-1` with `auto-rows-fr`, so the six rows share the cell's free height evenly (60 px a row at 1440 × 900, 41 in
     the pane, since part 9's larger caption and words). */
  it('square (from md): the six marks and names one a row, sharing the free height evenly, at the title role (display from 24 rem)', () => {
    const out = html('providers', 'square')
    expect(/<div data-landing-tile="providers" data-layout="square" class="([^"]*)"/.exec(out)![1]!.split(' '), 'an inline-size container, no size containment (part 8d)').not.toContain('md:[container-type:size]')
    expect(/<ul class="([^"]*)">/.exec(out)![1]).toBe('m-0 grid list-none p-0 font-medium min-h-0 flex-1 auto-rows-fr grid-cols-1 pt-4 text-title @sm:text-display')
    expect(out, 'no inline size on the list (part 8d: the roles, not a clamp)').not.toMatch(/<ul[^>]*style=/)
    for (const [, cls] of out.matchAll(/<li data-landing-provider="\w+" class="([^"]*)"/g)) expect(cls!.split(' ')).toEqual(['flex', 'min-w-0', 'items-center', 'gap-3', 'whitespace-nowrap'])
  })

  /* Part 8b (18 Oct 2026): two columns, in order — three rows, OpenAI · Anthropic / Microsoft Azure · Amazon Bedrock /
     Google Vertex AI · ElevenLabs. Part 8c: each row gains its mark (1.2em, a 12 px gap), so the role drops from headline
     to callout: at 390 wide a column is (318 − 16) / 2 = 151 px and the longest row ("Amazon Bedrock", about 120 px at
     15 px, plus 30) about 150 px, so no row breaks. Part 9: the mark is 1em, so that row is about 147; the tile, its
     label and line on the landing scale, is about 240 px tall (232 before). */
  it('portrait (the phone): the marks and names in two columns at the callout role, in order, never broken inside a name', () => {
    const out = html('providers', 'portrait')
    const list = /<ul class="([^"]*)">/.exec(out)![1]!
    expect(list).toBe('m-0 grid list-none p-0 font-medium mt-auto grid-cols-1 gap-x-4 gap-y-1 pt-6 text-callout @min-[19.5rem]:grid-cols-2')
    expect(list.split(' '), 'two columns from a 19.5 rem content box (312 px: a 390 phone), one under it (375, 360)').toEqual(expect.arrayContaining(['grid', 'grid-cols-1', '@min-[19.5rem]:grid-cols-2', 'gap-x-4', 'gap-y-1']))
    expect(list, 'no longer flowing in rows (part 8)').not.toMatch(/\bflex-wrap\b/)
    const items = [...out.matchAll(/<li data-landing-provider="(\w+)" class="([^"]*)"/g)]
    expect(items.map((m) => m[1])).toEqual([...PROVIDERS])
    for (const [, , cls] of items) expect(cls!).toBe('flex min-w-0 items-center gap-3 whitespace-nowrap')
    expect(list, 'the callout role (part 8c; a 1em mark beside each name since part 9: at 390 wide a column is 151 px and the longest row about 147)').toContain('text-callout')
  })
})

describe('the tile words (messages/en/landing.json `tiles`)', () => {
  const tiles = (EN.landing as Tree).tiles as Tree
  const leaves = (t: Tree, p = ''): [string, string][] => Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : leaves(v, `${p}${k}.`)))

  /* The index's and the providers' words, the frames' "Sample" and "Your provider", and four left by the tiles retired in
     part 8 (consent.title, consent.line, ticket.title, quotes.title): the copy is the copy lane's, kept in both locales. */
  it('are the keys under `tiles`, each with no digit and at most fifteen words', () => {
    const all = leaves(tiles)
    expect(all.map(([k]) => k).sort()).toEqual([
      'consent.line',
      'consent.title',
      'index.title',
      'providers.line',
      'providers.more',
      'providers.names.anthropic',
      'providers.names.azure',
      'providers.names.bedrock',
      'providers.names.elevenlabs',
      'providers.names.openai',
      'providers.names.vertex',
      'providers.title',
      'quotes.title',
      'sample',
      'ticket.title',
      'yourProvider',
    ])
    for (const [k, v] of all) {
      expect(v, k).not.toMatch(/\p{Nd}/u)
      expect(v.split(/\s+/).length, k).toBeLessThanOrEqual(15)
    }
  })
})

describe('negative controls: the readers above report what they are for', () => {
  it('a digit outside [data-landing-data] is reported; inside, or in an attribute, it is not', () => {
    expect(strayDigits('<p>Step 1 of the flow</p>')).toEqual(['Step 1 of the flow'])
    expect(strayDigits('<p data-landing-data=""><span>$1.00</span></p><p class="p-5">words</p>')).toEqual([])
    expect(strayDigits('<div data-landing-data=""><br/><span>2</span></div><span>3</span>')).toEqual(['3'])
  })

  it('an edge class is caught under any variant; a row hairline (divide-y) and a fill are not', () => {
    const tokens = classTokens('<div class="border md:ring-1 @lg:hover:shadow-sm outline-2 divide-y divide-border bg-accent-ui rounded-md"></div>')
    expect(tokens.filter((t) => EDGE.test(utility(t)))).toEqual(['border', 'md:ring-1', '@lg:hover:shadow-sm', 'outline-2'])
  })

  it('the numbers inside [data-landing-data] are read whole', () => {
    expect(dataNumbers('<span data-landing-data="">TRY 4,000.00 and 60</span><span>7</span>')).toEqual(['4,000.00', '60'])
  })
})
