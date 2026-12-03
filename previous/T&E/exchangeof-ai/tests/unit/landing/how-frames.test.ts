/* The four rebuilt product screens of "How a transfer works" (components/landing/how-frames/*; Round 4 · landing
   part 2, lane L-FRAMES, 17 Oct 2026; recomposed in part 2b, lane L-FRAMES-2, 17 Oct 2026 — the founder: "too small
   and too bad whitespace usage").

   Each screen is rendered to static markup — `createElement`, not JSX (vitest collects *.test.ts), the async server
   components awaited by the house helper (tests/unit/components/account/render.ts) — with the REAL messages:
   `getTranslations` is next-intl's own `createTranslator` over messages/<locale>/*.json, and a missing key throws, so
   a screen can never print a key path. Turkish is the TR files with English filling what TR does not have yet (the TR
   keys for `landing.how.frames.*` are another lane's), which is what the dev merge does.

   Held, for every screen in both locales:
     · its root is `data-landing-frame=<step>`, aria-hidden (a picture of the product: the step rows say the words);
     · PART 2B, THE COMPOSITION: the root is a full-height flex column of exactly two blocks — the FOCAL block
       (`[data-landing-frame-focal]`: a label, then ONE focal figure at the landing's documented display clamp,
       `FOCAL_SIZE` — since part 9 (18 Oct 2026) 40 px in the 720 px frame, a step under the section's words, 52 before —
       the only inline font size) and the FOOT (`[data-landing-frame-foot]`, `flex-1 justify-between`), whose LAST
       block is the action row (the press, an arrow, the state word) — or, on Money where nobody presses anything,
       the transfer's path ending at its state; at most forty elements a screen;
     · NOTHING IS A CONTROL: no <a>, <button>, <input>, <select>, <textarea>, fold, tab stop or button role, and no
       `data-slot` at all — a "button" is `<span data-landing-fake-button>`, so e2e (d) still counts one filled
       button in <main>, the hero's; and since part 7 (17 Oct 2026, the audit's rank 1) it is drawn one tier below the
       page's doors — an eight per cent ink fill and the foreground ink, never `bg-primary` — so no picture outshines
       a real door;
     · no state chip (`data-state-chip`), no chart (`data-chart`, `role="img"`, svg, canvas), no <table>, and no
       `data-landing-state` / `data-landing-step` — those are the step rows' (landing.spec (f): one state word a step);
       a screen's state word carries `data-landing-frame-state`;
     · EVERY DIGIT inside `[data-landing-data]` (landing-truth (b), e2e landing (c)), and the number strings identical
       in English and Turkish;
     · no border, ring, outline, shadow or underline class anywhere (a `divide-y` hairline between rows is structure);
     · the house type roles only; no "Sample" word inside a screen — the frame's top bar carries the one a frame
       (components/landing/how-scene.tsx, tests/unit/landing/how-scene.test.ts);
     · each screen draws the sample's own facts (lib/landing/sample.json): 100 PTU-month at $118.00 per unit, the total
       units × price, signed 4 Sep 2026 — and no payout day, which the sample does not hold; the letter names the
       provider BY ITS ROLE, "Your provider" (TR "Sağlayıcınız", `landing.tiles.yourProvider`; part 7, the audit's
       rank 13: "Azure AI Foundry" before), and no screen prints a named provider;
     · PART 7 (17 Oct 2026, the audit's ranks 5 and 15): the letter's press is "Sign" (`how.frames.consent.button`,
       TR "İmzala"), the verb of step three's line, and the four step lines the screens sit under are pinned here
       verbatim in both locales. */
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
const { HOW_FRAMES, FOCAL_SIZE } = await import('@/components/landing/how-frames/parts')
const { HOW_STATE, HOW_STEPS } = await import('@/components/landing/how-steps')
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
/** The element whose opening tag matches `open`, with everything inside it (nesting of `tag` counted). */
function subtree(html: string, open: RegExp, tag = 'div'): string {
  const m = open.exec(html)
  if (!m) return ''
  let depth = 0
  const re = new RegExp(`<(\\/?)${tag}\\b[^>]*>`, 'g')
  re.lastIndex = m.index
  for (let t = re.exec(html); t; t = re.exec(html)) {
    depth += t[1] ? -1 : 1
    if (depth === 0) return html.slice(m.index, t.index + t[0].length)
  }
  return html.slice(m.index)
}
/** How many elements the markup holds (its opening tags). */
const elements = (html: string) => [...html.matchAll(/<[a-z][\w-]*\b/g)].length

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
      for (const c of ['flex', 'flex-col', 'w-full', 'h-full', 'p-5', 'md:p-6', 'lg:p-8']) expect(cls, c).toContain(c)
      expect(cls.filter((t) => EDGE.test(utility(t)))).toEqual([])
    }
  })

  it.each(FRAMES.map((f) => [f.name, f.buttons] as const))('%s: two blocks — the focal figure at the top, the foot takes the rest of the height (rows under the figure, the action row last at the bottom)', (name, presses) => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html(name, locale)
      const root = rootTag(out)![0]
      const focal = subtree(out, /<div[^>]*data-landing-frame-focal=""[^>]*>/)
      const foot = subtree(out, /<div[^>]*data-landing-frame-foot=""[^>]*>/)
      expect(focal, 'a focal block').not.toBe('')
      expect(foot, 'a foot').not.toBe('')
      expect(out, 'the root holds the focal block, then the foot, and nothing else').toBe(`${root}${focal}${foot}</div>`)
      expect(classesOf(/^<div([^>]*)>/.exec(foot)![1]!), 'the foot is pinned to the bottom').toEqual(expect.arrayContaining(['flex-1', 'justify-between', 'flex', 'flex-col']))

      // One focal figure, at the landing's display clamp, weight 500 — the only inline font size in the screen.
      const figures = tagsWith(focal, 'data-landing-frame-figure')
      expect(figures, 'one focal figure').toHaveLength(1)
      expect(figures[0]!.attrs).toContain(`font-size:${FOCAL_SIZE}`)
      expect(classesOf(figures[0]!.attrs)).toContain('font-medium')
      expect(out.match(/font-size:/g), 'no other inline size').toHaveLength(1)
      expect(focal, 'the focal block holds no row and no press').not.toMatch(/data-landing-frame-(fact|act|fake-button|state|progress)/)

      // The foot ends with the action row (the press → the state) — or, on Money, with the path ending at its state.
      const last = presses > 0 ? subtree(foot, /<div[^>]*data-landing-frame-act=""[^>]*>/) : subtree(foot, /<ol[^>]*data-landing-frame-progress=""[^>]*>/, 'ol')
      expect(last, 'the last block').not.toBe('')
      expect(foot.endsWith(`${last}</div>`), 'the action row is the foot\'s last block').toBe(true)
      expect(last, 'the state word is in the last block').toMatch(/data-landing-frame-state=/)
    }
  })

  it.each(NAMES)('%s: at most forty elements (the page stays under its element budget)', (name) => {
    expect(elements(html(name))).toBeLessThanOrEqual(40)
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

  it('the house type roles only: no text-[N], no named Tailwind size, no uppercase or tracking (the focal clamp is the one documented exception)', () => {
    // Part 9 (18 Oct 2026): a step under the section's words — 40 px in the 720 px frame (52 before), 28.4 in a phone's.
    expect(FOCAL_SIZE, 'the landing display clamp: 1.75rem to 2.5rem on the frame\'s width').toBe('clamp(1.75rem, 0.9rem + 4.4cqi, 2.5rem)')
    const at = (box: number) => Math.round(Math.min(40, Math.max(28, 14.4 + 0.044 * box)) * 10) / 10
    expect([656, 672, 435.5, 318].map(at), 'the 720 px frame (lg:p-8, md:p-6), the md–xl pinned frame at 1000, a 358 px phone frame').toEqual([40, 40, 33.6, 28.4])
    const all = NAMES.flatMap((n) => classTokens(html(n)))
    expect(all.filter((t) => /^text-\[\d/.test(utility(t)) || /^text-(xs|sm|base|lg|xl|\dxl)$/.test(utility(t)))).toEqual([])
    expect(all.filter((t) => /^(uppercase|tracking-)/.test(utility(t)))).toEqual([])
  })

  it.each(NAMES)('%s: no "Sample" word inside the screen — the frame\'s top bar carries the one a frame', (name) => {
    for (const locale of ['en', 'tr'] as const) {
      expect(html(name, locale)).not.toMatch(/data-landing-sample/)
      expect(textOf(html(name, locale))).not.toContain(locale === 'en' ? 'Sample' : 'Örnek')
    }
  })

  it.each(FRAMES.map((f) => [f.name, f.buttons] as const))('%s: its "button" is a drawn span — one tier below the doors, aria-hidden, no data-slot (%i)', (name, n) => {
    const fakes = tagsWith(html(name), 'data-landing-fake-button')
    expect(fakes).toHaveLength(n)
    for (const f of fakes) {
      expect(f.tag).toBe('span')
      expect(f.attrs).toContain('aria-hidden="true"')
      expect(f.attrs).not.toMatch(/data-slot|data-variant/)
      const cls = classesOf(f.attrs)
      expect(cls, 'the stock Button\'s height, the body role').toEqual(expect.arrayContaining(['h-11', 'rounded-lg', 'px-5', 'text-body']))
      // Part 7 (the audit's rank 1): an eight per cent ink fill and the foreground ink — never the primary fill.
      expect(cls).toEqual(expect.arrayContaining(['bg-[color-mix(in_oklch,var(--foreground)_8%,transparent)]', 'text-foreground']))
      expect(cls.filter((t) => /^(?:bg|text)-primary\b/.test(utility(t))), 'never the filled button\'s paint').toEqual([])
    }
  })

  it.each(NAMES)('%s: its state is a plain word on the light neutral fill', (name) => {
    const words = tagsWith(html(name), 'data-landing-frame-state')
    expect(words).toHaveLength(1)
    expect(classesOf(words[0]!.attrs)).toEqual(expect.arrayContaining(['bg-accent-ui', 'rounded-md', 'px-3', 'py-1.5', 'text-body', 'text-accent-ui-foreground']))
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

  it('offer (Sell): your price per unit at display presence; the chosen commitment on the location fill, the tick; Offer it → On offer', () => {
    const out = html('offer')
    const text = textOf(out)
    expect(textOf(subtree(out, /<div[^>]*data-landing-frame-focal=""[^>]*>/)), 'the focal block').toBe('Your price$118.00per PTU-month')
    expect(text).toContain('CommitmentAzure provisioned throughput100 PTU-month')
    expect(out).toMatch(/data-landing-frame-chosen=""[^>]*class="[^"]*bg-accent-ui/)
    expect(text).toContain('✓I sign these transfer terms for myself.')
    expect(text).toMatch(/Offer it→On offer$/)
    expect(out).toMatch(/data-landing-frame-state="listed"[^>]*>On offer</)
    expect(dataNumbers(out)).toEqual(['118.00', '100'])
  })

  it('buy (the Buy sheet): the total units × price at display presence; capacity, units, price per unit, pay with; Buy → Buyer found', () => {
    const out = html('buy')
    const text = textOf(out)
    expect(textOf(subtree(out, /<div[^>]*data-landing-frame-focal=""[^>]*>/)), 'the focal block').toBe('Total$11,800.00')
    expect([...out.matchAll(/data-landing-frame-fact="([a-zA-Z]+)"/g)].map((m) => m[1]), 'the rows, in order').toEqual(['capacity', 'units', 'price', 'payWith'])
    expect(text).toContain('CapacityAzure provisioned throughput')
    expect(text).toContain('Units100 PTU-month')
    expect(text).toContain('Price per unit$118.00')
    expect(text).toContain('Pay withCard')
    expect(out, 'the sheet\'s one choice is a field').toMatch(/data-landing-frame-fact="payWith" data-landing-frame-field="payWith"/)
    expect(text).toMatch(/Buy→Buyer found$/)
    expect(out).toMatch(/data-landing-frame-state="matched"[^>]*>Buyer found</)
    expect(dataNumbers(out)).toEqual(['11,800.00', '100', '118.00'])
  })

  it('consent (the provider portal): the letter, Seller → Buyer by role at display presence, the provider by its role under it; what moves, the units, signed; Sign → Provider approved', () => {
    const out = html('consent')
    const text = textOf(out)
    expect(textOf(subtree(out, /<div[^>]*data-landing-frame-focal=""[^>]*>/)), 'the focal block').toBe('Consent letterSeller→BuyerYour provider')
    expect([...out.matchAll(/data-landing-frame-fact="([a-zA-Z]+)"/g)].map((m) => m[1]), 'the rows, in order').toEqual(['instrument', 'units', 'signed'])
    expect(text).toContain('InstrumentAzure provisioned throughput')
    expect(text).toContain('Units100 PTU-month')
    expect(text).toContain('Signed4 Sep 2026')
    expect(text, 'the press is "Sign" (part 7: the verb of step three\'s line)').toMatch(/Sign→Provider approved$/)
    expect(out).toMatch(/data-landing-frame-state="consented"[^>]*>Provider approved</)
    expect(out).toMatch(/<time dateTime="2026-09-04"/)
    expect(dataNumbers(out)).toEqual(['100', '4', '2026'])
  })

  it('paid (Money): the payout is the total at display presence, the seller receives it, the path ends at Paid to seller — and no day the sample does not hold', () => {
    const out = html('paid')
    const text = textOf(out)
    expect(textOf(subtree(out, /<div[^>]*data-landing-frame-focal=""[^>]*>/)), 'the focal block').toBe('Payout$11,800.00')
    expect(text).toContain('ReceivesSeller')
    expect(out).toMatch(/data-landing-frame-state="settled"[^>]*>Paid to seller</)
    expect(out, 'the sample records no payout day').not.toMatch(/<time\b/)
    expect(dataNumbers(out)).toEqual(['11,800.00'])
  })

  it('paid (Money): the path is the four states the steps name, a filled dot each, the last in foreground on the fill — no line', () => {
    for (const locale of ['en', 'tr'] as const) {
      const path = subtree(html('paid', locale), /<ol[^>]*data-landing-frame-progress=""[^>]*>/, 'ol')
      const lines = tagsWith(path, 'data-landing-frame-progress-step')
      expect(lines.map((x) => /data-landing-frame-progress-step="([a-z_]+)"/.exec(x.attrs)![1])).toEqual(HOW_STEPS.map((k) => HOW_STATE[k].code))
      expect(lines.map((x) => classesOf(x.attrs).includes('text-foreground'))).toEqual([false, false, false, true])
      expect(lines.slice(0, 3).every((x) => classesOf(x.attrs).includes('text-muted-foreground'))).toBe(true)
      const dots = [...path.matchAll(/<span class="([^"]*\bsize-2\b[^"]*)"><\/span>/g)].map((m) => m[1]!.split(/\s+/))
      expect(dots, 'a dot a line').toHaveLength(4)
      for (const d of dots) expect(d).toEqual(expect.arrayContaining(['shrink-0', 'rounded-full']))
      expect(dots.map((d) => d.includes('bg-foreground'))).toEqual([false, false, false, true])
      expect(classTokens(path).filter((t) => /^(?:h-px|w-px|h-0\.5|w-0\.5|border|divide-)/.test(utility(t)) || /(?:^|:)(?:before|after):/.test(t)), 'no line between the dots').toEqual([])
      const states = JSON.parse(readFileSync(join(ROOT, 'messages', locale, 'states.json'), 'utf8')) as Record<string, Record<string, string>>
      const glosses = HOW_STEPS.map((k) => {
        const [kind, code] = HOW_STATE[k].key.split('.') as [string, string]
        return states[kind]![code]!
      })
      expect(textOf(path), 'the glosses, in order').toBe(glosses.join(''))
    }
  })

  it('the Turkish screens draw the same figures in the Turkish words (instrument, states, the letter\'s press)', () => {
    expect(textOf(html('offer', 'tr'))).toContain('Azure ayrılmış işlem kapasitesi')
    expect(html('buy', 'tr')).toMatch(/data-landing-frame-state="matched"[^>]*>Alıcı bulundu</)
    expect(html('consent', 'tr')).toMatch(/data-landing-frame-state="consented"[^>]*>Sağlayıcı onayladı</)
    expect(textOf(html('consent', 'tr'))).toMatch(/İmzala→Sağlayıcı onayladı$/)
    const focal = textOf(subtree(html('consent', 'tr'), /<div[^>]*data-landing-frame-focal=""[^>]*>/))
    expect(focal.endsWith('Sağlayıcınız'), `the letter's provider, by its role: ${focal}`).toBe(true)
  })

  it('part 7 (the audit\'s rank 13): the letter names the provider by its role, and no screen names a provider, in both locales', () => {
    const c = sampleConsent()
    for (const locale of ['en', 'tr'] as const) {
      const role = ((MESSAGES[locale].landing as Tree).tiles as Tree).yourProvider as string
      const named = ((MESSAGES[locale].common as Tree).provider as Tree)[c.provider] as string
      expect(typeof named === 'string' && named.length > 0, `${locale}: the sample's provider has a name, so the guard below is not empty`).toBe(true)
      const focal = textOf(subtree(html('consent', locale), /<div[^>]*data-landing-frame-focal=""[^>]*>/))
      expect(focal.endsWith(role), `${locale}: ${focal}`).toBe(true)
      for (const name of NAMES) expect(textOf(html(name, locale)), `${name} · ${locale}`).not.toContain(named)
    }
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

  it('part 7: the letter\'s press is "Sign" in English and "İmzala" in Turkish — step three\'s verb, no longer "Approve"', () => {
    expect((frames.consent as Tree).button).toBe('Sign')
    expect((((MESSAGES.tr.landing as Tree).how as Tree).frames as Tree).consent).toEqual(expect.objectContaining({ button: 'İmzala' }))
  })

  it('part 7: the four step lines the screens sit under (offer, buy, consent, delivered), verbatim in both locales', () => {
    const lines = (l: Locale) => HOW_STEPS.map((k) => (((MESSAGES[l].landing as Tree).how as Tree)[k] as Tree).line)
    expect(lines('en')).toEqual([
      'Pick the commitment and set your price.',
      'The buyer pays on one screen.',
      'We send the AI provider a letter to sign.',
      'A licensed payment firm pays the seller.',
    ])
    expect(lines('tr')).toEqual([
      'Taahhüdü seçin ve fiyatınızı belirleyin.',
      'Alıcı tek ekranda öder.',
      'Yapay zekâ sağlayıcısına imzalaması için bir mektup göndeririz.',
      'Lisanslı bir ödeme kuruluşu satıcıya öder.',
    ])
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
