/* The four rebuilt product screens of "How a transfer works" (components/landing/how-frames/*; Round 4 · landing
   part 2, lane L-FRAMES, 17 Oct 2026).

   Each screen is rendered to static markup — `createElement`, not JSX (vitest collects *.test.ts), the async server
   components awaited by the house helper (tests/unit/components/account/render.ts) — with the REAL messages:
   `getTranslations` is next-intl's own `createTranslator` over messages/<locale>/*.json, and a missing key throws, so
   a screen can never print a key path. Turkish is the TR files with English filling what TR does not have yet (the TR
   keys for `landing.how.frames.*` are another lane's), which is what the dev merge does.

   Held, for every screen in both locales:
     · its root is `data-landing-frame=<step>`, aria-hidden (a picture of the product: the step rows say the words);
     · NOTHING IS A CONTROL: no <a>, <button>, <input>, <select>, <textarea>, fold, tab stop or button role, and no
       `data-slot` at all — a "button" is `<span data-landing-fake-button>`, so e2e (d) still counts one filled
       button in <main>, the hero's;
     · no state chip (`data-state-chip`), no chart (`data-chart`, `role="img"`, svg, canvas), no <table>, and no
       `data-landing-state` / `data-landing-step` — those are the step rows' (landing.spec (f): one state word a step);
       a screen's state word carries `data-landing-frame-state`;
     · EVERY DIGIT inside `[data-landing-data]` (landing-truth (b), e2e landing (c)), and the number strings identical
       in English and Turkish;
     · no border, ring, outline, shadow or underline class anywhere (a `divide-y` hairline between rows is structure);
     · the house type roles only; one "Sample" footnote;
     · each screen draws the sample's own facts (lib/landing/sample.json): 100 PTU-month at $118.00 per unit, the total
       units × price, Azure AI Foundry, signed 4 Sep 2026 — and no payout day, which the sample does not hold. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h } from 'react'
import { createTranslator } from 'next-intl'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { dec } from '@/domain/decimal'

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

const { OfferFrame } = await import('@/components/landing/how-frames/offer')
const { BuyFrame } = await import('@/components/landing/how-frames/buy')
const { ConsentFrame } = await import('@/components/landing/how-frames/consent')
const { PaidFrame } = await import('@/components/landing/how-frames/paid')
const { HOW_FRAMES } = await import('@/components/landing/how-frames/parts')
const { sampleConsent, sampleTicket } = await import('@/components/landing/hero-tiles/sample-data')

type FrameFn = (p: { locale: Locale }) => Promise<unknown>
const FRAMES: { name: (typeof HOW_FRAMES)[number]; frame: FrameFn; buttons: number }[] = [
  { name: 'offer', frame: OfferFrame as FrameFn, buttons: 1 },
  { name: 'buy', frame: BuyFrame as FrameFn, buttons: 1 },
  { name: 'consent', frame: ConsentFrame as FrameFn, buttons: 1 },
  { name: 'paid', frame: PaidFrame as FrameFn, buttons: 0 },
]
const NAMES = FRAMES.map((f) => f.name)

/* ── a small reader for static markup (the hero tiles' test reads the same way) ──────────────── */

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
const EDGE = /^(?:border(?:-|$)|ring(?:-|$)|inset-ring|outline(?:-|$)|shadow(?:-|$)|inset-shadow|drop-shadow|underline|decoration-|line-through)/
/** The opening tags carrying `attr`, with their attributes. */
const tagsWith = (html: string, attr: string) => [...html.matchAll(new RegExp(`<([a-z]+)([^>]*\\s${attr}(?=[=\\s/>])[^>]*)>`, 'g'))].map((m) => ({ tag: m[1]!, attrs: m[2]! }))
const classesOf = (attrs: string) => (/class="([^"]*)"/.exec(attrs)?.[1] ?? '').split(/\s+/).filter(Boolean)

/* ── the renders ──────────────────────────────────────────────────────────────────────────── */

const markup = new Map<string, string>()
const html = (name: string, locale: Locale = 'en') => markup.get(`${name}:${locale}`)!

beforeAll(async () => {
  for (const f of FRAMES) for (const locale of ['en', 'tr'] as const) markup.set(`${f.name}:${locale}`, await renderServer(h(f.frame as never, { locale })))
})

describe('the four rebuilt screens — the contract every screen keeps', () => {
  it('are the four steps, in order', () => {
    expect(NAMES).toEqual([...HOW_FRAMES])
  })

  it.each(NAMES)('%s: its root names the step, is hidden from assistive tech, and has no edge', (name) => {
    for (const locale of ['en', 'tr'] as const) {
      const root = rootTag(html(name, locale))
      expect(root, 'a root element').not.toBeNull()
      expect(root![2]).toContain(`data-landing-frame="${name}"`)
      expect(root![2]).toContain('aria-hidden="true"')
      const cls = classesOf(root![2])
      for (const c of ['flex', 'flex-col', 'w-full', 'p-5', 'md:p-6']) expect(cls, c).toContain(c)
      expect(cls.filter((t) => EDGE.test(utility(t)))).toEqual([])
    }
  })

  it.each(NAMES)('%s: nothing is a control — no link, button, input, fold, tab stop or data-slot', (name) => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html(name, locale)
      expect(out).not.toMatch(/<(button|a|input|select|textarea|details|summary|form|label)\b/)
      expect(out).not.toMatch(/tabindex=|role="(button|link|checkbox|radio|tab|switch)"/)
      expect(out).not.toMatch(/data-slot=/)
    }
  })

  it.each(NAMES)('%s: no state chip, no chart, no table, and none of the step rows\' own hooks', (name) => {
    const out = html(name)
    expect(out).not.toMatch(/data-state-chip/)
    expect(out).not.toMatch(/data-chart/)
    expect(out).not.toMatch(/role="img"/)
    expect(out).not.toMatch(/<(svg|canvas|table|img)\b/)
    expect(out, 'a step row carries the one [data-landing-state] of its step').not.toMatch(/data-landing-state=/)
    expect(out).not.toMatch(/data-landing-step|data-landing-cta|data-landing-section/)
  })

  it.each(NAMES)('%s: every digit sits inside [data-landing-data], in both locales', (name) => {
    for (const locale of ['en', 'tr'] as const) expect(strayDigits(html(name, locale)), locale).toEqual([])
  })

  it.each(NAMES)('%s: the number strings are the same in English and Turkish', (name) => {
    expect(dataNumbers(html(name, 'tr'))).toEqual(dataNumbers(html(name, 'en')))
  })

  it.each(NAMES)('%s: no border, ring, outline, shadow or underline class anywhere (row hairlines are divide-y)', (name) => {
    expect(classTokens(html(name)).filter((t) => EDGE.test(utility(t)))).toEqual([])
  })

  it('the house type roles only: no text-[N], no named Tailwind size, no uppercase or tracking', () => {
    const all = NAMES.flatMap((n) => classTokens(html(n)))
    expect(all.filter((t) => /^text-\[\d/.test(utility(t)) || /^text-(xs|sm|base|lg|xl|\dxl)$/.test(utility(t)))).toEqual([])
    expect(all.filter((t) => /^(uppercase|tracking-)/.test(utility(t)))).toEqual([])
  })

  it.each(NAMES)('%s: one "Sample" footnote', (name) => {
    const out = html(name)
    expect(out.match(/data-landing-sample=""/g)).toHaveLength(1)
    expect(out).toMatch(/data-landing-sample=""[^>]*>Sample</)
  })

  it.each(FRAMES.map((f) => [f.name, f.buttons] as const))('%s: its "button" is a drawn span — filled, aria-hidden, no data-slot (%i)', (name, n) => {
    const fakes = tagsWith(html(name), 'data-landing-fake-button')
    expect(fakes).toHaveLength(n)
    for (const f of fakes) {
      expect(f.tag).toBe('span')
      expect(f.attrs).toContain('aria-hidden="true"')
      expect(f.attrs).not.toMatch(/data-slot|data-variant/)
      expect(classesOf(f.attrs)).toEqual(expect.arrayContaining(['bg-primary', 'text-primary-foreground', 'h-9', 'rounded-lg', 'px-4']))
    }
  })

  it.each(NAMES)('%s: its state is a plain word on the light neutral fill', (name) => {
    const words = tagsWith(html(name), 'data-landing-frame-state')
    expect(words).toHaveLength(1)
    expect(classesOf(words[0]!.attrs)).toEqual(expect.arrayContaining(['bg-accent-ui', 'rounded-md', 'px-2', 'text-accent-ui-foreground']))
  })
})

describe('each screen draws the sample transfer in the product\'s own words', () => {
  const k = sampleTicket()
  /** units × price, taken here on its own (Decimal, rule 3) and printed as fmt-v0 prints USD at two places. */
  const total = dec(k.units).times(k.pricePerUnit)

  it('the sample is what the screens say it is: 100 PTU-month at $118.00, USD, and a consent for the same instrument', () => {
    expect([k.units, k.unitLabel, k.pricePerUnit, k.currency, k.decimals]).toEqual(['100.000000', 'PTU-month', '118.0000000000', 'USD', 2])
    expect(total.toFixed(2)).toBe('11800.00')
    expect(sampleConsent().instrument, 'the letter and the transfer are for the same instrument').toBe(k.instrument)
  })

  it('offer (Sell): the chosen commitment on the location fill, your price per unit, the tick, Offer it → On offer', () => {
    const out = html('offer')
    const text = textOf(out)
    expect(text).toContain('Commitment')
    expect(out).toMatch(/data-landing-frame-chosen=""[^>]*class="[^"]*bg-accent-ui/)
    expect(text).toContain('Azure provisioned throughput100 PTU-month')
    expect(text).toContain('Your price$118.00 per PTU-month')
    expect(text).toContain('✓I sign these transfer terms for myself.')
    expect(text).toMatch(/Offer it→On offer/)
    expect(out).toMatch(/data-landing-frame-state="listed"[^>]*>On offer</)
    expect(dataNumbers(out)).toEqual(['100', '118.00'])
  })

  it('buy (the Buy sheet): capacity, units, price per unit, the total units × price, pay with, Buy → Buyer found', () => {
    const out = html('buy')
    const text = textOf(out)
    expect(text).toContain('CapacityAzure provisioned throughput')
    expect(text).toContain('Units100 PTU-month')
    expect(text).toContain('Price per unit$118.00')
    expect(text).toContain('Total$11,800.00')
    expect(out).toMatch(/data-landing-frame-fact="total"[\s\S]*?text-headline/)
    expect(text).toContain('Pay withCard')
    expect(text).toMatch(/Buy→Buyer found/)
    expect(out).toMatch(/data-landing-frame-state="matched"[^>]*>Buyer found</)
    expect(dataNumbers(out)).toEqual(['100', '118.00', '11,800.00'])
  })

  it('consent (the provider portal): the letter, Seller → Buyer by role, the provider, what moves, the units, Approve → Provider approved, signed', () => {
    const out = html('consent')
    const text = textOf(out)
    expect(text).toContain('Consent letterSeller→Buyer')
    expect(text).toContain('ProviderAzure AI Foundry')
    expect(text).toContain('InstrumentAzure provisioned throughput')
    expect(text).toContain('Units100 PTU-month')
    expect(text).toMatch(/Approve→Provider approvedSigned 4 Sep 2026/)
    expect(out).toMatch(/data-landing-frame-state="consented"[^>]*>Provider approved</)
    expect(out).toMatch(/<time dateTime="2026-09-04"/)
    expect(dataNumbers(out)).toEqual(['100', '4', '2026'])
  })

  it('paid (Money): the payout is the total, the seller receives it, Paid to seller — and no day the sample does not hold', () => {
    const out = html('paid')
    const text = textOf(out)
    expect(text).toContain('Payout$11,800.00')
    expect(text).toContain('ReceivesSeller')
    expect(out).toMatch(/data-landing-frame-state="settled"[^>]*>Paid to seller</)
    expect(out, 'the sample records no payout day').not.toMatch(/<time\b/)
    expect(dataNumbers(out)).toEqual(['11,800.00'])
  })

  it('the Turkish screens draw the same figures in the Turkish words (instrument, states)', () => {
    expect(textOf(html('offer', 'tr'))).toContain('Azure ayrılmış işlem kapasitesi')
    expect(html('buy', 'tr')).toMatch(/data-landing-frame-state="matched"[^>]*>Alıcı bulundu</)
    expect(html('consent', 'tr')).toMatch(/data-landing-frame-state="consented"[^>]*>Sağlayıcı onayladı</)
  })
})

describe('the screen words (messages/en/landing.json `how.frames`)', () => {
  const frames = ((EN.landing as Tree).how as Tree).frames as Tree
  const leaves = (t: Tree, p = ''): [string, string][] => Object.entries(t).flatMap(([key, v]) => (typeof v === 'string' ? [[`${p}${key}`, v] as [string, string]] : leaves(v, `${p}${key}.`)))

  it('are the keys the screens and the frame read, each with no digit and at most fifteen words', () => {
    const all = leaves(frames)
    expect(all.map(([key]) => key).sort()).toEqual(
      ['buy.button', 'buy.card', 'buy.payWith', 'buy.screen', 'consent.button', 'consent.screen', 'offer.button', 'offer.screen', 'paid.payout', 'paid.screen'].sort(),
    )
    for (const [key, v] of all) {
      expect(v, key).not.toMatch(/\p{Nd}/u)
      expect(v.split(/\s+/).length, key).toBeLessThanOrEqual(15)
    }
  })

  it('every screen has its name for the frame\'s top bar', () => {
    for (const name of HOW_FRAMES) expect(typeof (frames[name] as Tree).screen, name).toBe('string')
  })
})

describe('negative controls: the readers above report what they are for', () => {
  it('a digit outside [data-landing-data] is reported; inside, or in an attribute, it is not', () => {
    expect(strayDigits('<p>Step 1 of the flow</p>')).toEqual(['Step 1 of the flow'])
    expect(strayDigits('<p data-landing-data=""><span>$1.00</span></p><p class="p-5">words</p>')).toEqual([])
  })

  it('an edge or underline class is caught under any variant; a row hairline (divide-y) and a fill are not', () => {
    const tokens = classTokens('<div class="border md:ring-1 @lg:hover:shadow-sm underline decoration-2 divide-y divide-border bg-accent-ui rounded-md"></div>')
    expect(tokens.filter((t) => EDGE.test(utility(t)))).toEqual(['border', 'md:ring-1', '@lg:hover:shadow-sm', 'underline', 'decoration-2'])
  })

  it('the tag reader finds an attribute however it is written', () => {
    expect(tagsWith('<span data-landing-fake-button="" aria-hidden="true">x</span><span data-landing-fake-button>y</span><i>z</i>', 'data-landing-fake-button')).toHaveLength(2)
  })
})
