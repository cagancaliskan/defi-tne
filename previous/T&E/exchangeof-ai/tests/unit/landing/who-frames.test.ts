/* The three shapes of "Who it is for" (components/landing/who-frames/*; Round 4 · landing part 3, lane L3-WHO,
   17 Oct 2026; REDRAWN in part 3b, lane L3B-WHO, 17 Oct 2026 — docs/ui-rules.md §5 "Round 4 · landing part 3b
   records"; reworked after the landing audit in part 7, lane C, 17 Oct 2026 — work/landing/audit/AUDIT.md ranks 1
   and 13): the PHONE (people, the sign-up's first question), the DESK (teams, "Your transfers" alone at the full width
   — the board went in part 7: it appears once, in the hero's bento), the LETTER (providers, the consent letter, to
   "Your provider").

   The founder, on part 3: the readers "cannot be easily visibly seperated" and the section was "repeating itself on
   each part". So each reader has its own shape, its own composition and its own animation; this file holds the shapes.

   Read the way tests/unit/landing/how-frames.test.ts reads the how section's screens: each shape rendered to static
   markup — `createElement`, not JSX (vitest collects *.test.ts), the async server components awaited by the house helper
   (tests/unit/components/account/render.ts) — with the REAL messages through next-intl's own `createTranslator` (a
   missing key throws, so a shape can never print a key path). Turkish is the TR files with English filling what TR does
   not have yet.

   Held, for every shape in both locales:
     · its root is the screen panel: `data-landing-who-screen=<reader>` and `data-landing-who-shape=phone|desk|letter`,
       aria-hidden, inert, rising a beat after the words (`.landing-rise`, `--enter-delay:150ms`);
     · ITS OWN SHAPE, fills only — the phone's shell a `bg-foreground` fill with its screen inside, the desk a wide
       `bg-muted` panel, the letter a portrait `bg-muted` sheet (no desk under it — the founder, 17 Oct 2026); no border, ring, outline, shadow or underline
       class anywhere (a `divide-y` hairline between rows is structure);
     · THE DRAWN PRESS a tier BELOW the doors (part 7, the audit's rank 1): <FakeButton> is an eight per cent ink wash
       with the foreground ink, never `bg-primary`; the phone's chosen answer keeps the solid `bg-primary` (a value);
     · NOTHING IS A CONTROL: no <a>, <button>, <input>, fold, tab stop, button role or `data-slot`; no chip, chart,
       table, image or svg; none of the section's own hooks (`data-landing-state`, `-step`, `-cta`, `-section`,
       `-reader`, `-link`);
     · ONE "Sample" word, in its bar; EVERY DIGIT inside `[data-landing-data]`, the number strings identical in English
       and Turkish; the house type roles only, and at most ONE inline font size (the phone's question at
       `PHONE_FOCAL_SIZE`; the desk and the letter none);
     · its element cap: the phone 40, the desk 32 (64 until part 7 took the board out), the letter 44;
     · and it says what its reader meets, in the product's own words, with the sample's own figures
       (lib/landing/sample.json). */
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
/** A message by its full path (`auth.signup.kindLabel`), in a locale. */
const msg = (locale: Locale, path: string): string => {
  const v = path.split('.').reduce<string | Tree | undefined>((t, k) => (typeof t === 'object' ? t[k] : undefined), MESSAGES[locale])
  if (typeof v !== 'string') throw new Error(`no message ${path}`)
  return v
}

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

const { PeopleFrame, PHONE_FOCAL_SIZE } = await import('@/components/landing/who-frames/people')
const { TeamsFrame } = await import('@/components/landing/who-frames/teams')
const { ProvidersFrame } = await import('@/components/landing/who-frames/providers')
const { WHO_FRAMES, FOCAL_SIZE, FakeButton, Progress } = await import('@/components/landing/how-frames/parts')
const { sampleTicket, sampleQuotes } = await import('@/components/landing/hero-tiles/sample-data')

type FrameFn = (p: { locale: Locale }) => Promise<unknown>
/** Each shape: its reader, its shape word, its element cap, its drawn presses, the state words it draws (codes, in
 *  order), and its one inline font size (or none). */
const FRAMES: { name: (typeof WHO_FRAMES)[number]; shape: string; frame: FrameFn; cap: number; buttons: number; states: string[]; size: string | null }[] = [
  { name: 'people', shape: 'phone', frame: PeopleFrame as FrameFn, cap: 40, buttons: 1, states: [], size: PHONE_FOCAL_SIZE },
  { name: 'teams', shape: 'desk', frame: TeamsFrame as FrameFn, cap: 32, buttons: 0, states: ['consent_requested'], size: null },
  { name: 'providers', shape: 'letter', frame: ProvidersFrame as FrameFn, cap: 44, buttons: 1, states: ['consented'], size: null },
]
const NAMES = FRAMES.map((f) => f.name)

/* ── a small reader for static markup (how-frames.test.ts's) ─────────────────────────────── */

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
const barOf = (html: string) => subtree(html, /<div[^>]*data-landing-who-screen-bar=""[^>]*>/)

/* ── the renders ──────────────────────────────────────────────────────────────────────────── */

const markup = new Map<string, string>()
const html = (name: string, locale: Locale = 'en') => markup.get(`${name}:${locale}`)!

beforeAll(async () => {
  for (const f of FRAMES) for (const locale of ['en', 'tr'] as const) markup.set(`${f.name}:${locale}`, await renderServer(h(f.frame as never, { locale })))
})

describe('the three shapes — the contract every shape keeps', () => {
  it('are the three readers, in the founder\'s order', () => {
    expect(NAMES).toEqual([...WHO_FRAMES])
    expect([...WHO_FRAMES]).toEqual(['people', 'teams', 'providers'])
  })

  it.each(FRAMES.map((f) => [f.name, f.shape] as const))('%s: its root is the screen panel — the %s, a picture: aria-hidden, inert, rising a beat after the words', (name, shape) => {
    for (const locale of ['en', 'tr'] as const) {
      const root = rootTag(html(name, locale))
      expect(root, 'a root element').not.toBeNull()
      expect(root![1]).toBe('div')
      const attrs = root![2]
      expect(attrs).toContain(`data-landing-who-screen="${name}"`)
      expect(attrs).toContain(`data-landing-who-shape="${shape}"`)
      expect(attrs).toContain('aria-hidden="true"')
      expect(attrs).toMatch(/\binert=""/)
      expect(attrs).toContain('style="--enter-delay:150ms"')
      expect(classesOf(attrs)).toContain('landing-rise')
    }
  })

  it.each(NAMES)('%s: no border, ring, outline, shadow or underline class anywhere (fills only; row hairlines are divide-y)', (name) => {
    for (const locale of ['en', 'tr'] as const) expect(classTokens(html(name, locale)).filter((t) => EDGE.test(utility(t)))).toEqual([])
  })

  it.each(FRAMES.map((f) => [f.name, f.cap] as const))('%s: at most %i elements (the page stays light)', (name, cap) => {
    for (const locale of ['en', 'tr'] as const) expect(elements(html(name, locale))).toBeLessThanOrEqual(cap)
  })

  it.each(NAMES)('%s: nothing is a control — no link, button, input, fold, tab stop or data-slot', (name) => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html(name, locale)
      expect(out).not.toMatch(/<(button|a|input|select|textarea|details|summary|form|label)\b/)
      expect(out).not.toMatch(/tabindex=|role="(button|link|checkbox|radio|radiogroup|tab|switch)"/)
      expect(out).not.toMatch(/data-slot=/)
    }
  })

  it.each(NAMES)('%s: no chip, no chart, no table, no image or svg, and none of the section\'s own hooks', (name) => {
    const out = html(name)
    expect(out).not.toMatch(/data-state-chip|data-chart|role="img"/)
    expect(out).not.toMatch(/<(svg|canvas|table|img|picture|video)\b/)
    expect(out).not.toMatch(/data-landing-(state|step|cta|section|reader|link)=/)
  })

  it.each(NAMES)('%s: ONE "Sample" word, at the right of its bar; the bar names the screen at the left', (name) => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html(name, locale)
      expect(tagsWith(out, 'data-landing-sample'), 'one Sample a shape').toHaveLength(1)
      expect(textOf(out).split(msg(locale, 'landing.tiles.sample')).length - 1, 'the word once').toBe(1)
      const bar = barOf(out)
      expect(bar, 'a bar').not.toBe('')
      expect(bar).toMatch(new RegExp(`<span data-landing-sample="" class="shrink-0">${msg(locale, 'landing.tiles.sample')}</span></div>$`))
      expect(classesOf(/^<div([^>]*)>/.exec(bar)![1]!)).toEqual(expect.arrayContaining(['flex', 'justify-between', 'text-footnote', 'text-muted-foreground']))
    }
  })

  it.each(NAMES)('%s: every digit sits inside [data-landing-data], in both locales', (name) => {
    for (const locale of ['en', 'tr'] as const) expect(strayDigits(html(name, locale)), locale).toEqual([])
  })

  it.each(NAMES)('%s: the number strings are the same in English and Turkish', (name) => {
    expect(dataNumbers(html(name, 'tr'))).toEqual(dataNumbers(html(name, 'en')))
  })

  it('the house type roles only: no text-[N], no named Tailwind size, no uppercase or tracking', () => {
    const all = NAMES.flatMap((n) => classTokens(html(n)))
    expect(all.filter((t) => /^text-\[\d/.test(utility(t)) || /^text-(xs|sm|base|lg|xl|\dxl)$/.test(utility(t)))).toEqual([])
    expect(all.filter((t) => /^(uppercase|tracking-)/.test(utility(t)))).toEqual([])
  })

  it.each(FRAMES.map((f) => [f.name, f.size] as const))('%s: at most one inline font size — the phone\'s question clamp, nothing else', (name, size) => {
    for (const locale of ['en', 'tr'] as const) {
      const sizes = [...html(name, locale).matchAll(/font-size:([^;"]+)/g)].map((m) => m[1])
      expect(sizes).toEqual(size === null ? [] : [size])
    }
    expect(html(name), 'never the how frames\' display clamp').not.toContain(FOCAL_SIZE)
  })

  it.each(FRAMES.map((f) => [f.name, f.buttons] as const))('%s: its "button" is a drawn span — a quiet ink wash a tier below the doors, aria-hidden, no data-slot (%i)', (name, n) => {
    const fakes = tagsWith(html(name), 'data-landing-fake-button')
    expect(fakes).toHaveLength(n)
    for (const f of fakes) {
      expect(f.tag).toBe('span')
      expect(f.attrs).toContain('aria-hidden="true"')
      expect(f.attrs).not.toMatch(/data-slot|data-variant/)
      expect(classesOf(f.attrs)).toEqual(
        expect.arrayContaining(['bg-[color-mix(in_oklch,var(--foreground)_8%,transparent)]', 'text-foreground', 'h-11', 'rounded-lg', 'px-5', 'text-body']),
      )
      expect(
        classesOf(f.attrs).filter((c) => /^(?:bg-primary|text-primary-foreground)$/.test(c)),
        'never the solid fill: the drawn press must not outshine the real door (part 7, rank 1)',
      ).toEqual([])
    }
  })

  it.each(FRAMES.map((f) => [f.name, f.states] as const))('%s: its states are plain words on the light neutral fill', (name, codes) => {
    const words = tagsWith(html(name), 'data-landing-frame-state')
    expect(words.map((w) => /data-landing-frame-state="([a-z_]+)"/.exec(w.attrs)![1])).toEqual(codes)
    for (const w of words) expect(classesOf(w.attrs)).toEqual(expect.arrayContaining(['bg-accent-ui', 'rounded-md', 'px-3', 'py-1.5', 'text-body', 'text-accent-ui-foreground']))
  })
})

describe('the shapes are different on sight', () => {
  it('the PHONE: a portrait device, its shell a dark fill with the screen inside — never a border — no notch, no bars', () => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html('people', locale)
      const shell = classesOf(rootTag(out)![2])
      expect(shell).toEqual(expect.arrayContaining(['w-[300px]', 'md:w-[320px]', 'rounded-[2.25rem]', 'bg-foreground', 'p-2.5', 'justify-self-center']))
      const screen = tagsWith(out, 'data-landing-phone-screen')
      expect(screen).toHaveLength(1)
      expect(classesOf(screen[0]!.attrs)).toEqual(
        expect.arrayContaining(['@container', 'rounded-[1.75rem]', 'bg-background', 'text-foreground', 'min-h-[520px]', 'md:min-h-[540px]', 'overflow-hidden', 'flex', 'flex-col']),
      )
      expect(out, 'the screen is the shell\'s one child').toMatch(/^<div[^>]*><div data-landing-phone-screen=""/)
    }
  })

  it('the DESK: a wide muted panel, its bar, then ONE block at the full width — "Your transfers"; no board, no columns', () => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html('teams', locale)
      expect(classesOf(rootTag(out)![2])).toEqual(expect.arrayContaining(['rounded-xl', 'bg-muted', 'text-foreground', 'p-5', 'md:p-6', 'lg:p-8']))
      expect(classesOf(rootTag(out)![2]), 'part 8c: as tall as its content, no floor').not.toContain('min-h-[24rem]')
      expect([...out.matchAll(/data-landing-desk-block="([a-z]+)"/g)].map((m) => m[1]), 'the board appears once, in the bento (part 7, rank 13)').toEqual(['transfers'])
      // The path's own three columns (part 8c, `across`) are the one grid: outside the <ol> the block is a single column.
      expect(out.replace(/<ol[\s\S]*?<\/ol>/, ''), 'no second column: the block takes the full width').not.toMatch(/grid-cols-|\bgrid\b/)
      const bar = barOf(out)
      const block = subtree(out, /<div[^>]*data-landing-desk-block="transfers"[^>]*>/)
      expect(out, 'the panel holds the bar, then the block, and nothing else').toBe(`${rootTag(out)![0]}${bar}${block}</div>`)
    }
  })

  it('the LETTER: a portrait muted sheet (one fill, no desk under it, no shadow), at most 560 px wide', () => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html('providers', locale)
      const sheet = tagsWith(out, 'data-landing-letter-sheet')
      expect(sheet, 'the root is the sheet').toHaveLength(1)
      expect(out.startsWith('<div'), 'one container').toBe(true)
      expect(classesOf(rootTag(out)![2])).toEqual(expect.arrayContaining(['w-full', 'max-w-[560px]', 'rounded-xl', 'bg-muted', 'text-foreground', 'p-7', 'md:p-9', 'flex', 'flex-col', 'gap-6', 'md:order-first']))
      expect(out, 'no second ground under the sheet').not.toMatch(/bg-card/)
    }
  })

  it('three different grounds: the phone\'s dark shell, the desk\'s wide muted panel, the letter\'s portrait muted sheet', () => {
    const grounds = NAMES.map((n) => classesOf(rootTag(html(n))![2]).filter((c) => c.startsWith('bg-')))
    expect(grounds).toEqual([['bg-foreground'], ['bg-muted'], ['bg-muted']])
    expect(html('providers')).toMatch(/data-landing-letter-sheet=""[^>]*\bbg-muted\b/)
  })
})

describe('each shape says what its reader meets, in the product\'s own words', () => {
  const k = sampleTicket()

  it('the sample is what the shapes say it is: the ticket 100 PTU-month at $118.00, waiting for the provider (its four quotes are the bento\'s; no shape draws them since part 7)', () => {
    expect([k.units, k.unitLabel, k.pricePerUnit, k.currency, k.decimals]).toEqual(['100.000000', 'PTU-month', '118.0000000000', 'USD', 2])
    expect([k.state.kind, k.state.code]).toEqual(['slice', 'consent_requested'])
    expect([k.instrument, k.provider]).toEqual(['azure_ptu', 'azure_foundry'])
    expect(sampleQuotes().map((q) => [q.kind, q.state.code, q.currency])).toEqual([
      ['ask', 'listed', 'USD'],
      ['ask', 'kyb_cleared', 'TRY'],
      ['matched_price', 'matched', 'TRY'],
      ['matched_price', 'consent_requested', 'USD'],
    ])
  })

  it('people (the phone): the question at the phone\'s clamp; two answers, "Just me" chosen on the solid fill; the Email field; the full-width press docked at the foot', () => {
    const out = html('people')
    expect(textOf(barOf(out))).toBe('Request accessSample')
    const figure = tagsWith(out, 'data-landing-frame-figure')
    expect(figure).toHaveLength(1)
    expect(figure[0]!.attrs).toContain(`font-size:${PHONE_FOCAL_SIZE}`)
    expect(PHONE_FOCAL_SIZE).toBe('clamp(1.5rem, 1rem + 2.2cqi, 1.75rem)')
    expect(textOf(subtree(out, /<p[^>]*data-landing-frame-figure=""[^>]*>/, 'p'))).toBe('Who is this account for?')
    expect(textOf(out)).toContain('Who is this account for?A companyYour company buys or sells. Colleagues can join later.Just meYou use AI services for your own work or business.')

    const choices = tagsWith(out, 'data-landing-frame-choice')
    expect(choices.map((c) => /data-landing-frame-choice="([a-z]+)"/.exec(c.attrs)![1]), 'the product\'s order').toEqual(['company', 'personal'])
    const [company, personal] = choices
    expect(personal!.attrs, 'Just me is the chosen answer').toContain('data-landing-frame-chosen=""')
    expect(classesOf(personal!.attrs), 'a chosen value is the solid fill (CLAUDE.md checklist)').toEqual(expect.arrayContaining(['bg-primary', 'text-primary-foreground', 'rounded-lg', 'px-4', 'py-3']))
    expect(out.split('bg-primary').length - 1, 'the solid fill is the chosen answer\'s alone: the press is a tier quieter (part 7)').toBe(1)
    expect(company!.attrs, 'the other answer is plain').not.toContain('data-landing-frame-chosen')
    expect(classesOf(company!.attrs).filter((c) => c.startsWith('bg-')), 'no fill on the other answer').toEqual([])
    expect(classesOf(company!.attrs), 'at the same inset, so the two answers align').toEqual(expect.arrayContaining(['px-4', 'py-3']))

    const field = subtree(out, /<div[^>]*data-landing-frame-field="email"[^>]*>/)
    expect(textOf(field), 'the label, the empty box, the hint').toBe('EmailThe address we write to about this account.')
    expect(tagsWith(field, 'data-landing-phone-input')).toHaveLength(1)
    expect(classesOf(tagsWith(field, 'data-landing-phone-input')[0]!.attrs)).toEqual(['h-11', 'rounded-lg', 'bg-muted'])

    const press = subtree(out, /<div[^>]*data-landing-phone-press=""[^>]*>/)
    expect(classesOf(/^<div([^>]*)>/.exec(press)![1]!), 'docked at the foot, rising after the choice').toEqual(expect.arrayContaining(['landing-rise', 'mt-auto', 'p-5']))
    expect(press).toContain('style="--enter-delay:900ms"')
    const fake = tagsWith(press, 'data-landing-fake-button')
    expect(fake).toHaveLength(1)
    expect(classesOf(fake[0]!.attrs), 'full width (FakeButton block)').toContain('w-full')
    expect(classesOf(fake[0]!.attrs)).not.toContain('w-fit')
    expect(textOf(press)).toBe('Request access')
    expect(out.endsWith(`${press}</div></div>`), 'the press is the screen\'s last block').toBe(true)

    expect(out, 'no figure: nothing the sample does not hold').not.toMatch(/data-landing-data/)
    expect(textOf(out), 'no address').not.toContain('@')
  })

  it('teams (the desk): "Market"; "Your transfers" alone — the ticket\'s one row and its path, the state said once, at the path\'s end; no board', () => {
    const out = html('teams')
    expect(textOf(barOf(out))).toBe('MarketSample')

    expect(out, 'no board: part 7 took it out (the audit\'s rank 13)').not.toMatch(/data-landing-desk-quote|data-landing-desk-block="board"|divide-y/)
    for (const locale of ['en', 'tr'] as const) expect(textOf(html('teams', locale)), `${locale}: the board's title is the bento's alone`).not.toContain(msg(locale, 'landing.tiles.quotes.title'))

    const mine = subtree(out, /<div[^>]*data-landing-desk-block="transfers"[^>]*>/)
    expect(textOf(mine)).toMatch(/^Your transfersAzure provisioned throughput · per PTU-month100 PTU-month\$118\.00/)
    const ticket = subtree(mine, /<div[^>]*data-landing-desk-ticket=""[^>]*>/)
    expect(textOf(ticket), 'one row: the units at the left, the price per unit pushed right').toBe('100 PTU-month$118.00')
    expect(ticket).toMatch(/<span data-landing-data="" class="ml-auto shrink-0 pl-4 font-medium">/)
    const path = subtree(mine, /<ol[^>]*data-landing-frame-progress=""[^>]*>/, 'ol')
    const lines = tagsWith(path, 'data-landing-frame-progress-step')
    expect(lines.map((x) => /data-landing-frame-progress-step="([a-z_]+)"/.exec(x.attrs)![1]), 'the path so far').toEqual(['listed', 'matched', 'consent_requested'])
    expect(lines.map((x) => /style="--i:(\d)"/.exec(x.attrs)?.[1]), 'each line its index, for the one-by-one entrance').toEqual(['0', '1', '2'])
    expect(lines.map((x) => classesOf(x.attrs).includes('text-foreground')), 'where it stands, last, in foreground').toEqual([false, false, true])
    expect(textOf(path)).toBe('On offerBuyer foundWaiting for provider')
    expect(mine.endsWith(`${path}</div>`), 'the path closes the block').toBe(true)
    expect(classesOf(decode(/^<div([^>]*)>/.exec(mine)![1]!)), 'set below the ticket').toContain('[&>ol]:mt-8')
    // Part 8c (18 Oct 2026; the founder: "the space usage here is also terrible"): the row at the display role, the path
    // ACROSS from md — one column a state at the title role, the last on its fill — so the desk's width carries the content.
    expect(classesOf(decode(/<div[^>]*data-landing-desk-ticket=""([^>]*)>/.exec(mine)![1]!)), 'the row at the display role').toContain('text-display')
    expect(path, 'the path runs across the desk from md').toMatch(/<ol[^>]*data-landing-frame-progress-across=""[^>]*class="[^"]*\bmd:grid md:grid-cols-3 md:gap-x-6\b/)
    expect(lines.map((x) => classesOf(x.attrs).includes('md:text-title')), 'each state at the title role from md').toEqual([true, true, true])
    expect(path).toMatch(/data-landing-frame-state="consent_requested" class="[^"]*\bmd:px-4 md:py-2 md:text-title\b/)
    expect(textOf(out), 'no "Status" focal line: the state is said at the path\'s end').not.toContain(msg('en', 'market-common.rows.col.status'))
    expect(out).not.toContain('data-landing-frame-figure')
    expect(dataNumbers(out), 'the ticket\'s two figures, nothing else').toEqual(['100', '118.00'])
  })

  it('providers (the letter): "Consent requests"; Consent letter to "Your provider" — by role, never a named provider; Seller → Buyer; Instrument, Units; the scope sentence; Consent → Provider approved', () => {
    const out = html('providers')
    expect(textOf(barOf(out))).toBe('Consent requestsSample')
    expect(out).toMatch(/<p data-landing-letter-title="" class="m-0 text-title font-medium">Consent letter<\/p><p data-landing-letter-to="" class="m-0 text-headline text-muted-foreground">Your provider<\/p>/)
    for (const locale of ['en', 'tr'] as const) {
      const letter = textOf(html('providers', locale))
      expect(letter, `${locale}: addressed by role (part 7, the audit's rank 13)`).toContain(msg(locale, 'landing.tiles.yourProvider'))
      expect(letter, `${locale}: no named provider's signed approval`).not.toContain(msg(locale, `common.provider.${k.provider}`))
    }
    expect(textOf(subtree(out, /<p[^>]*data-landing-letter-parties=""[^>]*>/, 'p'))).toBe('Seller→Buyer')
    expect([...out.matchAll(/data-landing-frame-fact="([a-zA-Z]+)"/g)].map((m) => m[1]), 'the letter\'s own fields, in order').toEqual(['instrument', 'units'])
    const text = textOf(out)
    expect(text).toContain('InstrumentAzure provisioned throughput')
    expect(text).toContain('Units100 PTU-month')
    expect(text, 'never "Seller Seller": the sample names no company').not.toMatch(/Seller\s*Seller|Buyer\s*Buyer/)
    const scope = subtree(out, /<p[^>]*data-landing-letter-scope=""[^>]*>/, 'p')
    expect(textOf(scope)).toBe('This transfer only. Consent is given per transaction.')
    expect(scope, 'not prose for landing.spec (f)').toContain('aria-hidden="true"')
    const act = subtree(out, /<div[^>]*data-landing-frame-act=""[^>]*>/)
    expect(textOf(act)).toBe('Consent→Provider approved')
    expect(out.endsWith(`${act}</div>`), 'the act closes the sheet').toBe(true)
    expect(out).toMatch(/data-landing-frame-state="consented"[^>]*>Provider approved</)
    expect(dataNumbers(out)).toEqual(['100'])
    expect(out, 'no day: the letter is signed in front of the reader').not.toMatch(/<time\b/)
    expect(text, 'the portal\'s own press word, not the how frame\'s').not.toContain(msg('en', 'landing.how.frames.consent.button'))
  })

  it('the Turkish shapes draw the same figures in the Turkish words', () => {
    expect(textOf(barOf(html('people', 'tr')))).toBe(`${msg('tr', 'auth.signup.title')}${msg('tr', 'landing.tiles.sample')}`)
    expect(textOf(subtree(html('people', 'tr'), /<p[^>]*data-landing-frame-figure=""[^>]*>/, 'p'))).toBe(msg('tr', 'auth.signup.kindLabel'))
    expect(html('people', 'tr')).toMatch(new RegExp(`data-landing-frame-chosen=""[^>]*><span class="text-body font-medium">${msg('tr', 'auth.signup.kindPersonal')}</span>`))
    expect(textOf(barOf(html('teams', 'tr')))).toBe(`${msg('tr', 'market-common.workspace.title')}${msg('tr', 'landing.tiles.sample')}`)
    expect(textOf(html('teams', 'tr'))).not.toContain(msg('tr', 'landing.tiles.quotes.title'))
    expect(textOf(html('teams', 'tr'))).toContain(msg('tr', 'market-common.views.label'))
    expect(textOf(html('teams', 'tr'))).toContain(msg('tr', 'states.slice.consent_requested'))
    expect(textOf(html('providers', 'tr'))).toContain(msg('tr', 'provider.consents.documents.letter'))
    expect(textOf(html('providers', 'tr'))).toContain(msg('tr', 'landing.tiles.yourProvider'))
    expect(textOf(html('providers', 'tr'))).toContain(msg('tr', 'provider.consents.documents.perTransaction'))
    expect(html('providers', 'tr')).toMatch(new RegExp(`data-landing-frame-state="consented"[^>]*>${msg('tr', 'states.slice.consented')}<`))
  })
})

describe('the two widenings of the shared pieces (how-frames/parts.tsx), the how screens unchanged', () => {
  it('<FakeButton> fits its words by default and spans its container with `block`', async () => {
    const plain = await renderServer(h(FakeButton, { children: 'x' }))
    const block = await renderServer(h(FakeButton, { block: true, children: 'x' }))
    expect(classesOf(rootTag(plain)![2])).toContain('w-fit')
    expect(classesOf(rootTag(plain)![2])).not.toContain('w-full')
    expect(classesOf(rootTag(block)![2])).toContain('w-full')
    expect(classesOf(rootTag(block)![2])).not.toContain('w-fit')
  })

  it('<Progress> writes no index by default and `--i` on each line with `stagger`', async () => {
    const steps = [
      { code: 'a', gloss: 'A' },
      { code: 'b', gloss: 'B' },
    ]
    expect(await renderServer(h(Progress, { steps }))).not.toContain('--i')
    expect([...(await renderServer(h(Progress, { steps, stagger: true }))).matchAll(/style="--i:(\d)"/g)].map((m) => m[1])).toEqual(['0', '1'])
  })
})
