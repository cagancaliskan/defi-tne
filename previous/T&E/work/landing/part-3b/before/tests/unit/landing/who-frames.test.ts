/* The three rebuilt product screens of "Who it is for" (components/landing/who-frames/*; Round 4 · landing part 3,
   lane L3-WHO, 17 Oct 2026): the sign-up's first question (people), a transfer in "Your transfers" (teams), a consent
   request in the provider's inbox (providers).

   Read the way tests/unit/landing/how-frames.test.ts reads the how section's four screens, whose pieces these are
   (components/landing/how-frames/parts.tsx): each screen rendered to static markup — `createElement`, not JSX (vitest
   collects *.test.ts), the async server components awaited by the house helper (tests/unit/components/account/
   render.ts) — with the REAL messages through next-intl's own `createTranslator` (a missing key throws, so a screen can
   never print a key path). Turkish is the TR files with English filling what TR does not have yet.

   Held, for every screen in both locales:
     · its root is `data-landing-frame=<reader>`, aria-hidden, the frame's content box, no edge;
     · THE COMPOSITION, the how screens' own: exactly two blocks — the FOCAL block (ONE focal line at the landing's
       display clamp, `FOCAL_SIZE`, weight 500, the only inline font size) and the FOOT (`flex-1 justify-between`), whose
       LAST block is the action row (people: the press alone, no arrow, no state — a request leads to no state yet;
       providers: the press → the state) or, on teams where nobody presses anything, the transfer's path ending at the
       state it stands at; at most forty elements a screen;
     · NOTHING IS A CONTROL: no <a>, <button>, <input>, fold, tab stop, button role or `data-slot`;
     · no chip, no chart, no table, no image, and none of the page's own hooks (`data-landing-state`, `-step`, `-cta`,
       `-section`, `-reader`, `-who-screen`): those belong to the section around the screen;
     · EVERY DIGIT inside `[data-landing-data]`, the number strings identical in English and Turkish;
     · no border, ring, outline, shadow or underline class (a `divide-y` hairline between rows is structure); the house
       type roles only; no "Sample" word inside a screen (the panel's bar carries the one a panel, who-for.tsx);
     · each screen says what its reader meets, in the product's own words, with the sample's own figures
       (lib/landing/sample.json): the sign-up's question and its two answers with "Just me" chosen on the solid fill;
       the ticket waiting for the provider, 100 PTU-month at $118.00, matched 12 Sep 2026, and its path so far; the
       provider's open request, Seller → Buyer for Azure AI Foundry, waiting for an answer, Consent → Provider approved. */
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

const { PeopleFrame } = await import('@/components/landing/who-frames/people')
const { TeamsFrame } = await import('@/components/landing/who-frames/teams')
const { ProvidersFrame } = await import('@/components/landing/who-frames/providers')
const { WHO_FRAMES, FOCAL_SIZE } = await import('@/components/landing/how-frames/parts')
const { sampleTicket } = await import('@/components/landing/hero-tiles/sample-data')

type FrameFn = (p: { locale: Locale }) => Promise<unknown>
/** Each screen, how many drawn presses it holds, and the state words it draws (their codes, in order). */
const FRAMES: { name: (typeof WHO_FRAMES)[number]; frame: FrameFn; buttons: number; states: string[] }[] = [
  { name: 'people', frame: PeopleFrame as FrameFn, buttons: 1, states: [] },
  { name: 'teams', frame: TeamsFrame as FrameFn, buttons: 0, states: ['consent_requested'] },
  { name: 'providers', frame: ProvidersFrame as FrameFn, buttons: 1, states: ['sent', 'consented'] },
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
const focalOf = (html: string) => subtree(html, /<div[^>]*data-landing-frame-focal=""[^>]*>/)
const footOf = (html: string) => subtree(html, /<div[^>]*data-landing-frame-foot=""[^>]*>/)

/* ── the renders ──────────────────────────────────────────────────────────────────────────── */

const markup = new Map<string, string>()
const html = (name: string, locale: Locale = 'en') => markup.get(`${name}:${locale}`)!

beforeAll(async () => {
  for (const f of FRAMES) for (const locale of ['en', 'tr'] as const) markup.set(`${f.name}:${locale}`, await renderServer(h(f.frame as never, { locale })))
})

describe('the three rebuilt screens — the contract every screen keeps', () => {
  it('are the three readers, in the founder\'s order', () => {
    expect(NAMES).toEqual([...WHO_FRAMES])
    expect([...WHO_FRAMES]).toEqual(['people', 'teams', 'providers'])
  })

  it.each(NAMES)('%s: its root names the reader, is hidden from assistive tech, and has no edge', (name) => {
    for (const locale of ['en', 'tr'] as const) {
      const root = rootTag(html(name, locale))
      expect(root, 'a root element').not.toBeNull()
      expect(root![2]).toContain(`data-landing-frame="${name}"`)
      expect(root![2]).toContain('aria-hidden="true"')
      const cls = classesOf(root![2])
      for (const c of ['flex', 'flex-col', 'w-full', 'h-full', 'p-5', 'md:p-6', 'lg:p-8', 'text-card-foreground']) expect(cls, c).toContain(c)
      expect(cls.filter((t) => EDGE.test(utility(t)))).toEqual([])
    }
  })

  it.each(FRAMES.map((f) => [f.name, f.buttons] as const))('%s: two blocks — one focal line at the top, the foot takes the rest (rows under it, the last block docked)', (name, presses) => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html(name, locale)
      const root = rootTag(out)![0]
      const focal = focalOf(out)
      const foot = footOf(out)
      expect(focal, 'a focal block').not.toBe('')
      expect(foot, 'a foot').not.toBe('')
      expect(out, 'the root holds the focal block, then the foot, and nothing else').toBe(`${root}${focal}${foot}</div>`)
      expect(classesOf(/^<div([^>]*)>/.exec(foot)![1]!), 'the foot takes the rest of the height').toEqual(expect.arrayContaining(['flex-1', 'justify-between', 'flex', 'flex-col']))

      const figures = tagsWith(focal, 'data-landing-frame-figure')
      expect(figures, 'one focal line').toHaveLength(1)
      expect(figures[0]!.attrs).toContain(`font-size:${FOCAL_SIZE}`)
      expect(classesOf(figures[0]!.attrs)).toContain('font-medium')
      expect(out.match(/font-size:/g), 'no other inline size').toHaveLength(1)
      expect(focal, 'the focal block holds no row and no press').not.toMatch(/data-landing-frame-(fact|act|fake-button|state|progress|choice)/)

      const last = presses > 0 ? subtree(foot, /<div[^>]*data-landing-frame-act=""[^>]*>/) : subtree(foot, /<ol[^>]*data-landing-frame-progress=""[^>]*>/, 'ol')
      expect(last, 'the last block').not.toBe('')
      expect(foot.endsWith(`${last}</div>`), 'the docked block is the foot\'s last').toBe(true)
    }
  })

  it.each(NAMES)('%s: at most forty elements (the page stays under its element budget)', (name) => {
    for (const locale of ['en', 'tr'] as const) expect(elements(html(name, locale))).toBeLessThanOrEqual(40)
  })

  it.each(NAMES)('%s: nothing is a control — no link, button, input, fold, tab stop or data-slot', (name) => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html(name, locale)
      expect(out).not.toMatch(/<(button|a|input|select|textarea|details|summary|form|label)\b/)
      expect(out).not.toMatch(/tabindex=|role="(button|link|checkbox|radio|radiogroup|tab|switch)"/)
      expect(out).not.toMatch(/data-slot=/)
    }
  })

  it.each(NAMES)('%s: no chip, no chart, no table, no image, and none of the section\'s own hooks', (name) => {
    const out = html(name)
    expect(out).not.toMatch(/data-state-chip|data-chart|role="img"/)
    expect(out).not.toMatch(/<(svg|canvas|table|img|picture|video)\b/)
    expect(out).not.toMatch(/data-landing-(state|step|cta|section|reader|who-screen|link|sample)=/)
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

  it('the house type roles only: no text-[N], no named Tailwind size, no uppercase or tracking (the focal clamp is the one exception)', () => {
    const all = NAMES.flatMap((n) => classTokens(html(n)))
    expect(all.filter((t) => /^text-\[\d/.test(utility(t)) || /^text-(xs|sm|base|lg|xl|\dxl)$/.test(utility(t)))).toEqual([])
    expect(all.filter((t) => /^(uppercase|tracking-)/.test(utility(t)))).toEqual([])
  })

  it.each(NAMES)('%s: no "Sample" word inside the screen — the panel\'s bar carries the one a panel', (name) => {
    for (const locale of ['en', 'tr'] as const) expect(textOf(html(name, locale))).not.toContain(msg(locale, 'landing.tiles.sample'))
  })

  it.each(FRAMES.map((f) => [f.name, f.buttons] as const))('%s: its "button" is a drawn span — filled, aria-hidden, no data-slot (%i)', (name, n) => {
    const fakes = tagsWith(html(name), 'data-landing-fake-button')
    expect(fakes).toHaveLength(n)
    for (const f of fakes) {
      expect(f.tag).toBe('span')
      expect(f.attrs).toContain('aria-hidden="true"')
      expect(f.attrs).not.toMatch(/data-slot|data-variant/)
      expect(classesOf(f.attrs)).toEqual(expect.arrayContaining(['bg-primary', 'text-primary-foreground', 'h-11', 'rounded-lg', 'px-5', 'text-body']))
    }
  })

  it.each(FRAMES.map((f) => [f.name, f.states] as const))('%s: its states are plain words on the light neutral fill', (name, codes) => {
    const words = tagsWith(html(name), 'data-landing-frame-state')
    expect(words.map((w) => /data-landing-frame-state="([a-z_]+)"/.exec(w.attrs)![1])).toEqual(codes)
    for (const w of words) expect(classesOf(w.attrs)).toEqual(expect.arrayContaining(['bg-accent-ui', 'rounded-md', 'px-3', 'py-1.5', 'text-body', 'text-accent-ui-foreground']))
  })
})

describe('each screen says what its reader meets, in the product\'s own words', () => {
  const k = sampleTicket()

  it('the sample is what the screens say it is: 100 PTU-month at $118.00, matched 12 Sep 2026, waiting for the provider', () => {
    expect([k.units, k.unitLabel, k.pricePerUnit, k.currency, k.decimals]).toEqual(['100.000000', 'PTU-month', '118.0000000000', 'USD', 2])
    expect(k.matchedAt).toBe('2026-09-12T09:00:00.000Z')
    expect([k.state.kind, k.state.code]).toEqual(['slice', 'consent_requested'])
    expect([k.instrument, k.provider]).toEqual(['azure_ptu', 'azure_foundry'])
  })

  it('people (Sign-up): the question at display presence; two answers, "Just me" chosen on the solid fill; the Email field; Request access alone', () => {
    const out = html('people')
    expect(textOf(focalOf(out)), 'the focal block is the question, with no label').toBe('Who is this account for?')
    expect(textOf(out)).toContain('Who is this account for?A companyYour company buys or sells. Colleagues can join later.Just meYou use AI services for your own work or business.')
    const choices = tagsWith(out, 'data-landing-frame-choice')
    expect(choices.map((c) => /data-landing-frame-choice="([a-z]+)"/.exec(c.attrs)![1]), 'the product\'s order').toEqual(['company', 'personal'])
    const [company, personal] = choices
    expect(personal!.attrs, 'Just me is the chosen answer').toContain('data-landing-frame-chosen=""')
    expect(classesOf(personal!.attrs), 'a chosen value is the solid fill (CLAUDE.md checklist)').toEqual(expect.arrayContaining(['bg-primary', 'text-primary-foreground', 'rounded-lg', 'px-4', 'py-3.5']))
    expect(company!.attrs, 'the other answer is plain').not.toContain('data-landing-frame-chosen')
    expect(classesOf(company!.attrs).filter((c) => c.startsWith('bg-')), 'no fill on the other answer').toEqual([])
    expect(classesOf(company!.attrs), 'at the same inset, so the two answers align').toEqual(expect.arrayContaining(['px-4', 'py-3.5']))
    expect(out, 'the one field is a fact row, marked as a field').toMatch(/data-landing-frame-fact="email" data-landing-frame-field="email"/)
    expect(textOf(out)).toContain('EmailThe address we write to about this account.')
    expect(textOf(subtree(out, /<div[^>]*data-landing-frame-act=""[^>]*>/)), 'the press alone: no arrow, no state').toBe('Request access')
    expect(out, 'no figure: nothing the sample does not hold').not.toMatch(/data-landing-data/)
    expect(textOf(out), 'no address').not.toContain('@')
  })

  it('teams (Your transfers): the state at display presence under "Status"; capacity, units, price per unit, matched; the path ends where it stands', () => {
    const out = html('teams')
    expect(textOf(focalOf(out)), 'the focal block').toBe('StatusWaiting for provider')
    expect([...out.matchAll(/data-landing-frame-fact="([a-zA-Z]+)"/g)].map((m) => m[1]), 'the rows, in order').toEqual(['capacity', 'units', 'price', 'matched'])
    const text = textOf(out)
    expect(text).toContain('CapacityAzure provisioned throughput')
    expect(text).toContain('Units100 PTU-month')
    expect(text).toContain('Price per unit$118.00')
    expect(text).toContain('Matched12 Sep 2026')
    expect(out, 'the day the sample records, as a date').toMatch(/<time dateTime="2026-09-12T09:00:00.000Z"/)
    const path = subtree(out, /<ol[^>]*data-landing-frame-progress=""[^>]*>/, 'ol')
    const lines = tagsWith(path, 'data-landing-frame-progress-step')
    expect(lines.map((x) => /data-landing-frame-progress-step="([a-z_]+)"/.exec(x.attrs)![1]), 'the path so far').toEqual(['listed', 'matched', 'consent_requested'])
    expect(lines.map((x) => classesOf(x.attrs).includes('text-foreground')), 'where it stands, last, in foreground').toEqual([false, false, true])
    expect(textOf(path)).toBe('On offerBuyer foundWaiting for provider')
    expect(out).toMatch(/data-landing-frame-state="consent_requested"[^>]*>Waiting for provider</)
    expect(dataNumbers(out)).toEqual(['100', '118.00', '12', '2026'])
  })

  it('providers (Consent requests): the request, Seller → Buyer, the provider under it; instrument, units, status; Consent → Provider approved', () => {
    const out = html('providers')
    expect(textOf(focalOf(out)), 'the focal block').toBe('Consent requestSeller→BuyerAzure AI Foundry')
    expect([...out.matchAll(/data-landing-frame-fact="([a-zA-Z]+)"/g)].map((m) => m[1]), 'the rows, in order').toEqual(['instrument', 'units', 'status'])
    const text = textOf(out)
    expect(text).toContain('InstrumentAzure provisioned throughput')
    expect(text).toContain('Units100 PTU-month')
    expect(text).toContain('StatusWaiting for an answer')
    expect(out).toMatch(/data-landing-frame-state="sent"[^>]*>Waiting for an answer</)
    expect(text).toMatch(/Consent→Provider approved$/)
    expect(out).toMatch(/data-landing-frame-state="consented"[^>]*>Provider approved</)
    expect(dataNumbers(out)).toEqual(['100'])
  })

  it('providers is the INBOX, not part 2\'s signed letter: no "Consent letter", no signed day, the portal\'s own press word', () => {
    const text = textOf(html('providers'))
    expect(text).not.toContain(msg('en', 'provider.consents.documents.letter'))
    expect(text).not.toContain(msg('en', 'transfers.documents.col.signed'))
    expect(text).not.toContain(msg('en', 'landing.how.frames.consent.button'))
    expect(html('providers')).not.toMatch(/<time\b/)
  })

  it('the Turkish screens draw the same figures in the Turkish words', () => {
    expect(textOf(focalOf(html('people', 'tr')))).toBe(msg('tr', 'auth.signup.kindLabel'))
    expect(html('people', 'tr')).toMatch(new RegExp(`data-landing-frame-chosen=""[^>]*><span class="font-medium">${msg('tr', 'auth.signup.kindPersonal')}</span>`))
    expect(textOf(focalOf(html('teams', 'tr')))).toBe(`${msg('tr', 'market-common.rows.col.status')}${msg('tr', 'states.slice.consent_requested')}`)
    expect(textOf(html('teams', 'tr'))).toContain(msg('tr', 'market-common.instrument.azure_ptu'))
    expect(textOf(focalOf(html('providers', 'tr')))).toContain(msg('tr', 'provider.consents.detailTitle'))
    expect(html('providers', 'tr')).toMatch(new RegExp(`data-landing-frame-state="sent"[^>]*>${msg('tr', 'provider.states.consentRequestState.sent')}<`))
    expect(html('providers', 'tr')).toMatch(new RegExp(`data-landing-frame-state="consented"[^>]*>${msg('tr', 'states.slice.consented')}<`))
  })
})
