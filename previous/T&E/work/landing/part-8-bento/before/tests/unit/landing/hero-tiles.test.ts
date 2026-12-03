/* The five hero tiles (components/landing/hero-tiles/*; Round 4 · landing part 1c, lane L-TILES, 16 Oct 2026).

   Each tile is rendered to static markup — `createElement`, not JSX (vitest collects *.test.ts), and the async
   server components are awaited by the house helper (tests/unit/components/account/render.ts) — with the REAL
   messages: `getTranslations` is next-intl's own `createTranslator` over messages/<locale>/*.json, and a missing key
   throws, so a tile can never print a key path. Turkish is the TR files with English filling what TR does not have
   yet (the TR keys for `landing.tiles.*` are another lane's), which is what the dev merge does.

   Held, for every tile in every layout it is drawn in:
     · it renders its root (`data-landing-tile`, `data-layout`) with the tile's facts from lib/landing/sample.json;
     · EVERY DIGIT in the text sits inside `[data-landing-data]` (landing-truth (b), e2e landing (c));
     · no state chip (`data-state-chip`), no chart (`data-chart`, `role="img"`, an svg or a canvas) — the LED matrix on
       the first screen is the landing's one chart — and no <table>;
     · no control: no button, link, input or tab stop (the first screen's control budget is the hero's);
     · no border, ring, outline or shadow class anywhere in the tile (a `divide-y` hairline between rows is structure
       and allowed); the root is the contract's flex column with its padding;
     · every data tile carries the one "Sample" footnote; the audiences tile, which shows no data, carries none;
     · the index value is not amber: the sample is synthetic, so its figure is an estimate, never `transacted`;
     · the number strings are identical in English and Turkish;
     · (the audit of 17 Oct 2026, rank 13) the consent tile names the provider by its role, "Your provider", never by
       a provider's name; the quotes board is "Offers and agreed prices". */
import { readdirSync, readFileSync } from 'node:fs'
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
const { ConsentTile } = await import('@/components/landing/hero-tiles/consent')
const { AudiencesTile } = await import('@/components/landing/hero-tiles/audiences')
const { TicketTile } = await import('@/components/landing/hero-tiles/ticket')
const { QuotesTile } = await import('@/components/landing/hero-tiles/quotes')

type Layout = 'wide' | 'square' | 'portrait'
type TileFn = (p: { locale: Locale; layout: Layout }) => Promise<unknown>
const TILES: { name: string; tile: TileFn; layouts: Layout[]; data: boolean }[] = [
  { name: 'index', tile: IndexTile as TileFn, layouts: ['wide', 'portrait'], data: true },
  { name: 'consent', tile: ConsentTile as TileFn, layouts: ['square'], data: true },
  { name: 'audiences', tile: AudiencesTile as TileFn, layouts: ['square'], data: false },
  { name: 'ticket', tile: TicketTile as TileFn, layouts: ['wide', 'portrait'], data: true },
  { name: 'quotes', tile: QuotesTile as TileFn, layouts: ['wide', 'portrait'], data: true },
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

describe('the five hero tiles — the contract every tile keeps', () => {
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
    expect(out).not.toMatch(/<(svg|canvas|table|img)\b/)
    expect(out).not.toMatch(/<(button|a|input|select|textarea|details|summary)\b/)
    expect(out).not.toMatch(/tabindex=|role="(button|link)"/)
  })

  it.each(CASES.map((c) => [c.name, c.layout] as const))('%s (%s): no border, ring, outline or shadow anywhere in the tile (row hairlines are divide-y)', (name, layout) => {
    expect(classTokens(html(name, layout)).filter((t) => EDGE.test(utility(t)))).toEqual([])
  })

  it.each(CASES.map((c) => [c.name, c.layout, c.data] as const))('%s (%s): a data tile carries one "Sample" footnote; the audiences tile none', (name, layout, data) => {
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

describe('each tile draws its one fact from the sample', () => {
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

  it('consent: the line, the provider by its role, what it consented to, the state word and the signed day', () => {
    const out = html('consent', 'square')
    const text = textOf(out)
    expect(text).toContain('Provider consent')
    expect(text).toContain("Nothing moves without the provider's written yes.")
    expect(out).toMatch(/<span class="text-headline font-medium" data-landing-provider-role="">Your provider<\/span>/)
    expect(text).toContain('Azure provisioned throughput')
    expect(out).toMatch(/data-landing-state="consented"[^>]*>Provider approved</)
    expect(text).toContain('Signed 4 Sep 2026')
    expect(html('consent', 'square', 'tr')).toMatch(/data-landing-provider-role="">Sağlayıcınız</)
  })

  it('consent: no provider is named — none of the product\'s provider names, in either language (rank 13)', () => {
    for (const locale of ['en', 'tr'] as const) {
      const names = Object.values(((MESSAGES[locale].common as Tree).provider as Tree)) as string[]
      expect(names.length).toBeGreaterThan(5)
      const text = textOf(html('consent', 'square', locale))
      expect(names.filter((n) => text.includes(n)), locale).toEqual([])
    }
  })

  it('audiences: the three readers, in the founder order, in the landing words, as large words', () => {
    const out = html('audiences', 'square')
    const names = [...out.matchAll(/data-landing-reader="(\w+)"[^>]*>([^<]*)</g)].map((m) => [m[1], decode(m[2]!)])
    expect(names).toEqual([
      ['people', 'People and one-person companies'],
      ['teams', 'Finance and platform teams'],
      ['providers', 'AI providers'],
    ])
    expect(textOf(out)).toContain('Who it is for')
    expect(out).toMatch(/text-title/)
  })

  it('ticket: Seller to Buyer by role, the instrument, units with their unit, the price per unit, and the state on a neutral fill', () => {
    for (const layout of ['wide', 'portrait'] as const) {
      const out = html('ticket', layout)
      const text = textOf(out)
      expect(text).toContain('A transfer')
      expect(text).toMatch(/Seller→Buyer/)
      expect(out).toMatch(/<span aria-hidden="true"[^>]*>→<\/span>/)
      expect(text).toContain('Azure provisioned throughput')
      expect(text).toContain('Units100 PTU-month')
      expect(text).toContain('Price per unit$118.00')
      const state = /<span data-landing-state="consent_requested" class="([^"]*)">Waiting for provider<\/span>/.exec(out)
      expect(state, 'the state word').not.toBeNull()
      expect(state![1]!.split(' ')).toEqual(expect.arrayContaining(['bg-accent-ui', 'rounded-md', 'px-2']))
    }
    // The phone's narrow cell drops the instrument line until the cell is 20 rem wide.
    expect(html('ticket', 'portrait')).toMatch(/class="[^"]*hidden @xs:block[^"]*">Azure provisioned throughput/)
  })

  it('quotes: the instrument and its unit once, then rows of units and price — four when wide, three in portrait, no table', () => {
    const wide = html('quotes', 'wide')
    const portrait = html('quotes', 'portrait')
    for (const out of [wide, portrait]) {
      const text = textOf(out)
      expect(text).toContain('Offers and agreed prices')
      expect(text).toContain('Azure provisioned throughput · per PTU-month')
      expect(out).toMatch(/<ul class="[^"]*divide-y divide-border/)
    }
    expect(wide.match(/<li /g)).toHaveLength(4)
    expect(portrait.match(/<li /g)).toHaveLength(3)
    expect(dataNumbers(wide)).toEqual(['1,000', '95.00', '60', '4,000.00', '100', '4,100.00', '100', '118.00'])
    expect(textOf(wide)).toContain('TRY 4,000.00')
    expect(textOf(wide)).toContain('$95.00')
    for (const word of ['On offer', 'Company verified', 'Buyer found', 'Waiting for provider']) expect(textOf(wide)).toContain(word)
    expect(portrait).not.toMatch(/data-landing-state=/)
  })
})

describe('the tile words (messages/en/landing.json `tiles`)', () => {
  const tiles = (EN.landing as Tree).tiles as Tree
  const leaves = (t: Tree, p = ''): [string, string][] => Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : leaves(v, `${p}${k}.`)))

  it('are the keys the tiles read, each with no digit and at most fifteen words', () => {
    const all = leaves(tiles)
    expect(all.map(([k]) => k).sort()).toEqual(['consent.line', 'consent.title', 'index.title', 'quotes.title', 'sample', 'ticket.title', 'yourProvider'])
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
