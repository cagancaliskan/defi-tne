/* The closing (components/landing/closing.tsx + closing-scene.tsx + closing-mark.tsx; REBUILT in Round 4 · landing part 5,
   lane L5-CLOSE, 17 Oct 2026, as the page's set piece; REDRAWN in part 5b the same day; RECOMPOSED in part 5d, lane
   L5D-CLOSE, after the founder's "it looks like you randomly places assets here, and also that morph into the T&E logo
   from candle graph is requiring too much scroll, it can be a one time only animation which happens automatically
   maybe": ONE composed screen on one centred axis — message → door → logo — and the event played once by a clock).
   Rendered to static markup — `createElement`, not JSX — with the async server component awaited by the house helper
   (tests/unit/components/account/render.ts) and the REAL messages through next-intl's `createTranslator`, as
   tests/unit/landing/who-for.test.ts does; the locale Link is a plain anchor, the media queries are mocked at the hook
   (as hero-scene.test.ts and how-scene.test.ts do), and <PricesSubscribe> is a placeholder that records its props (its
   own file is held by tests/perimeter/landing-truth.test.ts, and its form posts to a Server Action a node render cannot
   import). The canvas is painted in an effect a static render never runs; its geometry is
   tests/unit/landing/mark-geometry.test.ts, its clock tests/unit/landing/closing-clock.test.ts.

   Held:
     · THE SECTION: `id="closing"`, `data-landing-section="closing"`, `aria-labelledby="landing-closing"`, the third dark
       island (`data-theme="dark"`, the stage's ground and ink), `mt-24 md:mt-32` of page ground above it; IN THE FLOW —
       no track (`h-[220svh]`), nothing sticky or fixed, no `--p` at render, the phase `field`;
     · ONE COMPOSITION: the same markup on a phone and under reduced motion as from md;
     · THE STAGE: one `min-h-svh` child holding the WORDS — a centred column (`max-w-3xl`, `items-center`, `text-center`),
       the h2 (`landing.lede`, lit on the clock, at `closingTitleSize` === who-for.tsx `whoTitleSize`, `max-w-[20ch]`),
       the door (`mt-8`, rising at 600 ms) and the waitlist line (`mt-4`, 750 ms) — then the BAND at its foot, the hero's
       BandFigure idiom (`absolute inset-x-0 bottom-0 z-0`, `max(240px,46svh)` / `max(260px,50svh)`), its canvas under
       the hero's `.landing-band-fade`; the padding under the words is the band less 64 px (MARK_AIR − WORDS_GAP);
     · THE PRICES ROW after the stage, inside the section: the form once, its labels object key for key, at the content
       edge;
     · THE CANVAS: ONE, `aria-hidden="true"`, no role, no chart or figure attribute — though it draws candles; the
       no-script drawing — three fills with the bars' proportions — inside the band, in the mark's CENTRED box; no
       picture, no SVG;
     · THE BUDGETS of landing.spec (f): one button and the form's one submit, at most 30 words of prose in English, no
       chip, no digit outside data, no hue and no edge class of ours;
     · THE CSS: the closing's two `.landing-rise` rules inside `prefers-reduced-motion: no-preference`, and the band's
       fade lifting with `--p` (lib/landing/mark-geometry.ts FORM_FROM, FADE_LIFTED) outside it;
     · THE REACH: the stage is reached at half the screen (REACH_LINE), the clock's step capped. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { createTranslator } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '../components/account/render'

type Locale = 'en' | 'tr'
const s = vi.hoisted(() => ({ reduce: false, md: true, locale: 'en' as 'en' | 'tr', subscribe: [] as Record<string, unknown>[] }))

const ROOT = join(__dirname, '..', '..', '..')
type Tree = { [k: string]: string | Tree }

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
const msg = (locale: Locale, path: string): string => {
  const v = path.split('.').reduce<string | Tree | undefined>((t, k) => (typeof t === 'object' ? t[k] : undefined), MESSAGES[locale])
  if (typeof v !== 'string') throw new Error(`no message ${path}`)
  return v
}

vi.mock('next-intl/server', () => ({
  getLocale: async () => s.locale,
  getTranslations: async (namespace?: string) =>
    createTranslator({
      locale: s.locale,
      messages: MESSAGES[s.locale] as never,
      ...(namespace ? { namespace: namespace as never } : {}),
      onError: (e) => {
        throw e
      },
    }),
}))

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
}))

vi.mock('@/components/ui/marquee-utils/use-media-query', () => ({
  useMediaQuery: (query: string) =>
    query === '(prefers-reduced-motion: reduce)' ? s.reduce : query === '(min-width: 768px)' ? s.md : false,
}))

/* The weekly prices form, as a placeholder of the same shape: its sentence, a form with the label, the field and the one
   submit, and its note. It records what the closing hands it. */
vi.mock('@/components/landing/prices-subscribe', () => ({
  PricesSubscribe: (props: { locale: string; labels: Record<string, string> }) => {
    s.subscribe.push(props)
    return h(
      'div',
      { 'data-prices-subscribe': '' },
      h('p', null, props.labels.sentence),
      h(
        'form',
        null,
        h('label', { htmlFor: 'prices-email' }, props.labels.emailLabel),
        h('input', { id: 'prices-email', type: 'email', name: 'email' }),
        h('button', { type: 'submit', 'data-slot': 'button', 'data-variant': 'outline' }, props.labels.submit),
        h('p', null, props.labels.note),
      ),
    )
  },
}))

const { BARS_BOX, Closing, closingTitleSize, PRICES_ROW, RISE, WORDS } = await import('@/components/landing/closing')
const { BAND, RESERVE, STAGE } = await import('@/components/landing/closing-scene')
const { CLOSING_PHASE_ATTR, MAX_STEP_MS, REACH_LINE, REACH_ROOT_MARGIN } = await import('@/components/landing/closing-mark')
const { HERO_SERIES_CODE, sampleSeries } = await import('@/components/landing/hero-tiles/sample-data')
const { whoTitleSize } = await import('@/components/landing/who-for')
const { FADE_LIFTED, FORM_FROM, MARK_AIR, MARK_BARS, MARK_BOX_SHARE, MARK_FOOT, MARK_MAX_WIDTH, MARK_ROOM, RESERVE_LIFT, WORDS_GAP } = await import('@/lib/landing/mark-geometry')
const { routes } = await import('@/lib/routes')

/* ── a small reader for static markup (who-for.test.ts's) ─────────────────────────────────── */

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

/** The text a reader of `html` meets as PROSE, as landing.spec (f) counts it: not inside a heading, a link, a control,
 *  an aria-hidden subtree, data, <noscript> or <style>. (A label is prose to the spec, so it is here.) */
function prose(html: string): string {
  const skip: boolean[] = [false]
  let out = ''
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, close, tag, attrs, self, text] = m
    if (text !== undefined) {
      if (!skip[skip.length - 1]) out += ` ${decode(text)}`
      continue
    }
    if (close) {
      if (skip.length > 1) skip.pop()
      continue
    }
    if (self || VOID.has(tag!.toLowerCase())) continue
    const not = /^(h[1-6]|a|button|summary|noscript|style|script)$/.test(tag!) || /aria-hidden="true"|data-landing-data|data-slot="button"/.test(attrs!)
    skip.push(skip[skip.length - 1]! || not)
  }
  return out.replace(/\s+/g, ' ').trim()
}
const words = (t: string) => t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
const textOf = (html: string) => decode(html.replace(/<[^>]*>/g, ''))
/** Text runs outside `[data-landing-data]` that carry a digit. */
function strayDigits(html: string): string[] {
  const stack: boolean[] = [false]
  const out: string[] = []
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, close, tag, attrs, self, text] = m
    if (text !== undefined) {
      if (!stack[stack.length - 1] && /\p{Nd}/u.test(decode(text))) out.push(decode(text).trim())
      continue
    }
    if (close) {
      if (stack.length > 1) stack.pop()
      continue
    }
    if (self || VOID.has(tag!.toLowerCase())) continue
    stack.push(stack[stack.length - 1]! || /\sdata-landing-data(=|\s|$)/.test(attrs!) || tag === 'style')
  }
  return out
}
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
const openTag = (html: string) => /^<[a-z]+[^>]*>/.exec(html)?.[0] ?? ''
const classesOf = (tag: string) => (/class="([^"]*)"/.exec(tag)?.[1] ?? '').split(/\s+/).filter(Boolean)
const count = (html: string, re: RegExp) => [...html.matchAll(new RegExp(re.source, 'g'))].length
const EDGE = /^(?:border(?:-|$)|ring(?:-|$)|inset-ring|outline(?:-|$)|shadow(?:-|$)|inset-shadow|drop-shadow|underline|decoration-|line-through)/
const HUE = /^(?:text|bg|fill|stroke)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|up|down|signal|destructive)\b/
const utility = (token: string) => token.split(':').pop()!.replace(/^!/, '')
/** The section's markup without its <noscript> style (the CSS text, not markup). */
const markup = (html: string) => html.replace(/<noscript><style>[\s\S]*?<\/style><\/noscript>/g, '')

const NO_SCRIPT = '[data-landing-section=closing] :is(.landing-rise,.landing-lit>span>span){opacity:1!important;animation:none!important}'

/** The closes the hero draws, as the page hands them to the closing (plain numbers). */
const VALUES = sampleSeries(HERO_SERIES_CODE).history.map((p) => Number(p.value))

async function render(locale: Locale = 'en', tree: Partial<{ reduce: boolean; md: boolean }> = {}): Promise<string> {
  s.locale = locale
  s.reduce = tree.reduce ?? false
  s.md = tree.md ?? true
  s.subscribe.length = 0
  return renderServer(h(Closing as never, { values: VALUES } as never))
}

const wordsBlock = (html: string) => subtree(html, /<div[^>]*data-landing-closing-words=""[^>]*>/)
const stageOf = (html: string) => subtree(html, /<div[^>]*data-landing-closing-stage=""[^>]*>/)
const band = (html: string) => subtree(html, /<div[^>]*data-landing-closing-figure=""[^>]*>/)
const pricesRow = (html: string) => subtree(html, /<div[^>]*data-landing-closing-prices=""[^>]*>/)

/** The labels the closing has always handed the prices form, key for key. */
const LABELS = (locale: Locale) => ({
  sentence: msg(locale, 'landing.closing.prices.sentence'),
  emailLabel: msg(locale, 'landing.closing.prices.emailLabel'),
  submit: msg(locale, 'landing.closing.prices.submit'),
  working: msg(locale, 'landing.closing.prices.working'),
  invalid: msg(locale, 'landing.closing.prices.invalid'),
  checkInbox: msg(locale, 'landing.closing.prices.checkInbox'),
  checkInboxBody: msg(locale, 'landing.closing.prices.checkInboxBody'),
  note: msg(locale, 'landing.closing.prices.note'),
  fallback: msg(locale, 'auth.shared.genericError'),
  refusal: { label: msg(locale, 'common.refusal.label'), rule: msg(locale, 'common.refusal.rule'), audited: msg(locale, 'common.refusal.audited') },
})

beforeEach(() => {
  s.reduce = false
  s.md = true
  s.locale = 'en'
})

describe('the section: the third and last dark island, in the flow', () => {
  it.each(['en', 'tr'] as const)('%s: "closing", named by its h2, dark in both themes, page ground above it, the phase "field"', async (locale) => {
    const out = await render(locale)
    const tag = openTag(out)
    expect(tag).toContain('id="closing"')
    expect(tag).toContain('data-landing-section="closing"')
    expect(tag).toContain('aria-labelledby="landing-closing"')
    expect(tag).toContain('data-theme="dark"')
    expect(tag).toContain(`data-${CLOSING_PHASE_ATTR}="field"`)
    expect(tag, 'the how section\'s ground and ink, and no --p at render').toContain('style="background-color:var(--landing-stage-0);color:var(--landing-stage-1)"')
    expect(classesOf(tag)).toEqual('relative mt-24 flex w-full flex-col md:mt-32'.split(' '))
    expect(out.endsWith('</section>')).toBe(true)
    expect(count(out, /<section\b/)).toBe(1)
  })

  it('no track and nothing pinned: no 220svh, no sticky, no fixed, no --p, no scroll-tree attribute', async () => {
    const out = await render()
    expect(out).not.toMatch(/h-\[220svh\]|\bsticky\b|class="[^"]*\bfixed\b|--p\b|data-landing-closing="/)
    expect(out).toContain(`<noscript><style>${NO_SCRIPT}</style></noscript>`)
  })

  it.each([
    ['below md', { md: false }],
    ['under reduced motion', { reduce: true }],
  ] as const)('ONE composition: %s the markup is the same as from md', async (_name, tree) => {
    const wide = await render('en')
    expect(await render('en', tree)).toBe(wide)
  })

  it('the stage: one `min-h-svh` child, the words first, the band at its foot; the prices row its sibling after it', async () => {
    const out = await render()
    expect(count(out, /data-landing-closing-stage=""/)).toBe(1)
    const stage = stageOf(out)
    expect(classesOf(openTag(stage))).toEqual(STAGE.split(' '))
    expect(STAGE).toBe(`relative flex min-h-svh w-full flex-col ${RESERVE}`)
    expect(stage.indexOf('data-landing-closing-words'), 'the words first in reading order').toBeLessThan(stage.indexOf('data-landing-closing-figure'))
    expect(stage, 'the prices row is not on the stage').not.toContain('data-landing-closing-prices')
    expect(out.indexOf('data-landing-closing-prices'), 'after the stage').toBeGreaterThan(out.indexOf(stage) + stage.length - 1)
    const figure = band(stage)
    expect(classesOf(openTag(figure)), 'the hero\'s BandFigure idiom: absolute at the foot, edge to edge, under the words').toEqual(['absolute', 'inset-x-0', 'bottom-0', 'z-0', ...BAND.split(' ')])
    expect(BAND).toBe('h-[max(240px,46svh)] md:h-[max(260px,50svh)]')
    expect(count(out, /data-landing-closing-figure=""/), 'one band').toBe(1)
    const canvasBox = /<div[^>]*data-landing-closing-canvas=""[^>]*>/.exec(figure)![0]
    expect(classesOf(canvasBox), 'the canvas fills the band; the hero\'s top fade on it').toEqual(['relative', 'w-full', 'h-full', 'landing-band-fade'])
    expect(count(out, /landing-band-fade/), 'one faded element').toBe(1)
    expect(out, 'nothing of part 5b\'s corners: no two-column grid, no message or form column').not.toMatch(/data-landing-closing-(?:message|form|layer)=|grid-cols|justify-self-end/)
  })

  it('the padding under the words is the band less 64 px — MARK_AIR less WORDS_GAP — so the mark never comes within 32 px of the words', () => {
    expect([MARK_AIR, MARK_FOOT, MARK_ROOM, WORDS_GAP, RESERVE_LIFT]).toEqual([96, 12, 108, 32, 64])
    expect(RESERVE).toBe(`pb-[calc(max(240px,46svh)_-_${RESERVE_LIFT}px)] md:pb-[calc(max(260px,50svh)_-_${RESERVE_LIFT}px)]`)
    // The band's two heights, read from BAND, are the padding's two bases.
    expect([...BAND.matchAll(/max\(\d+px,\d+svh\)/g)].map((m) => m[0])).toEqual([...RESERVE.matchAll(/max\(\d+px,\d+svh\)/g)].map((m) => m[0]))
  })

  it('the reach and the clock\'s step: half the screen, a step of at most 250 ms; the phase attribute named once', () => {
    expect(REACH_LINE).toBe(0.5)
    expect(REACH_ROOT_MARGIN).toBe('0px 0px -50% 0px')
    expect(MAX_STEP_MS).toBe(250)
    expect(CLOSING_PHASE_ATTR).toBe('landing-closing-phase')
  })
})

describe('the words: one centred column — the house message, lit; the door; the waitlist line', () => {
  it.each(['en', 'tr'] as const)('%s: the words are a centred column; the h2 is landing.lede, lit on the clock, at the who section\'s display size', async (locale) => {
    const out = await render(locale)
    const lede = msg(locale, 'landing.lede')
    expect(count(out, /<h2\b/)).toBe(1)
    expect(count(out, /<h1\b/)).toBe(0)
    const block = wordsBlock(out)
    expect(classesOf(openTag(block)), 'centred: the column, its items and its text').toEqual(WORDS.split(' '))
    expect(WORDS).toBe('relative z-10 mx-auto flex w-full max-w-3xl flex-col items-center px-6 text-center pt-[max(2rem,7svh)]')
    const h2 = subtree(block, /<h2\b[^>]*>/, 'h2')
    expect(openTag(h2)).toContain('id="landing-closing"')
    expect(openTag(h2)).toContain(`font-size:${closingTitleSize(lede)}`)
    expect(classesOf(openTag(h2))).toEqual(expect.arrayContaining(['m-0', 'max-w-[20ch]', 'text-balance']))
    expect(textOf(/<span class="sr-only">([\s\S]*?)<\/span>/.exec(h2)![1]!), 'its accessible name is the lede exactly').toBe(lede)
    expect(h2, 'it waits for the clock: lit on view, not at load').toContain('<span class="landing-lit" aria-hidden="true" data-lit-on="view">')
    expect(count(h2, /<span class="inline-block whitespace-nowrap">/), 'one no-wrap group a word').toBe(lede.split(' ').length)
    expect(closingTitleSize(lede)).toBe(whoTitleSize(lede))
    expect(block, 'the words are not a LitOnView of their own: the clock lights them').not.toContain('data-lit=')
  })

  it('closingTitleSize is whoTitleSize, the same formula', () => {
    for (const t of ['Transfer the AI commitment you won\'t use.', 'Kullanmayacağınız yapay zekâ taahhüdünü devredin.', 'a', 'Who it is for']) expect(closingTitleSize(t)).toBe(whoTitleSize(t))
  })

  it.each(['en', 'tr'] as const)('%s: ONE outline Request access under the h2 — the stock Button over the locale Link, 44 px, the control radius — rising at 600 ms', async (locale) => {
    const out = await render(locale)
    expect(count(out, /data-landing-cta="request-access-outline"/)).toBe(1)
    expect(out).not.toMatch(/data-landing-cta="request-access"/)
    const a = /<a\b[^>]*data-landing-cta="request-access-outline"[^>]*>/.exec(out)![0]
    expect(a).toContain(`href="${routes.auth.signup}"`)
    expect(a).toContain('data-slot="button"')
    expect(a).toContain('data-variant="outline"')
    expect(a).toContain('data-size="lg"')
    expect(classesOf(a)).toEqual(expect.arrayContaining(['landing-rise', 'mt-8', 'h-11', 'rounded-lg', 'px-4']))
    expect(a).toContain('style="--enter-delay:600ms"')
    expect(textOf(subtree(out, /<a\b[^>]*data-landing-cta="request-access-outline"[^>]*>/, 'a'))).toBe(msg(locale, 'landing.requestAccess'))
    const block = wordsBlock(out)
    expect(block.indexOf('<h2'), 'the h2, then the door').toBeLessThan(block.indexOf('data-landing-cta="request-access-outline"'))
    expect(out, 'the page\'s one filled button is the hero\'s').not.toMatch(/data-variant="default"/)
  })

  it.each(['en', 'tr'] as const)('%s: the waitlist line under the door — "Not ready for an account?" and the link to the waitlist — rising at 750 ms', async (locale) => {
    const out = await render(locale)
    const p = subtree(out, /<p class="landing-rise m-0 mt-4 text-footnote\/5 text-muted-foreground" style="--enter-delay:750ms" data-join-waitlist="">/, 'p')
    expect(p).not.toBe('')
    expect(textOf(p).startsWith(msg(locale, 'landing.notReady'))).toBe(true)
    const a = /<a\b[^>]*data-landing-link="waitlist"[^>]*>/.exec(p)![0]
    expect(a).toContain(`href="${routes.joinWaitlist().replace(/&/g, '&amp;')}"`)
    expect(classesOf(a)).toEqual(expect.arrayContaining(['inline-flex', 'min-h-11', 'items-center', 'text-footnote']))
    expect(textOf(subtree(p, /<a\b[^>]*>/, 'a'))).toContain(msg(locale, 'landing.joinWaitlist'))
    expect(count(out, /data-landing-link=/), 'the waitlist link is the section\'s one link name').toBe(1)
    const block = wordsBlock(out)
    expect(block.indexOf('data-landing-cta="request-access-outline"'), 'the door, then the line').toBeLessThan(block.indexOf('data-join-waitlist'))
    expect(RISE).toEqual({ door: { '--enter-delay': '600ms' }, line: { '--enter-delay': '750ms' } })
    expect(count(block, /class="[^"]*\blanding-rise\b/), 'two parts rise: the door, the line').toBe(2)
  })
})

describe('the prices row: a quiet row under the stage, the form as it was', () => {
  it.each(['en', 'tr'] as const)('%s: <PricesSubscribe> once, its labels object key for key, in the row at the content edge, not rising', async (locale) => {
    const out = await render(locale)
    expect(s.subscribe).toHaveLength(1)
    expect(s.subscribe[0]).toEqual({ locale, labels: LABELS(locale) })
    expect(count(out, /data-prices-subscribe=""/)).toBe(1)
    expect(count(out, /<form\b/)).toBe(1)
    const row = pricesRow(out)
    expect(classesOf(openTag(row)), 'the page\'s content column, the form at its left edge').toEqual(PRICES_ROW.split(' '))
    expect(PRICES_ROW).toBe('relative z-10 mx-auto w-full max-w-7xl px-6 py-10 md:py-12')
    expect(row).toContain('<div data-prices-subscribe="">')
    expect(row, 'the quiet last thing: it does not rise').not.toContain('landing-rise')
    expect(wordsBlock(out), 'the words are a message and a door: no form').not.toContain('data-prices-subscribe')
    expect(out.indexOf('data-landing-closing-prices'), 'the last thing in the section').toBeGreaterThan(out.indexOf('data-landing-closing-figure'))
  })
})

describe('the canvas: one decoration that draws the hero\'s candles, and three fills without JavaScript', () => {
  it.each([
    ['from md', {}],
    ['on a phone', { md: false }],
  ] as const)('%s: ONE canvas, in the band, aria-hidden, no role, no chart, no figure, no picture', async (_name, tree) => {
    const out = await render('en', tree)
    const figure = band(out)
    expect(figure).not.toBe('')
    expect(count(out, /<canvas\b/)).toBe(1)
    expect(figure).toContain('<canvas aria-hidden="true" class="absolute inset-0 block size-full"></canvas>')
    const box = /<div[^>]*data-landing-closing-canvas=""[^>]*>/.exec(figure)![0]
    expect(box, 'the wrapper is plain: no role, no name').not.toMatch(/role=|aria-label/)
    expect(out, 'though it draws candles, the landing\'s one chart is the hero\'s').not.toMatch(/role="img"|data-chart|data-landing-figure|<svg\b|<img\b|data-state-chip/)
  })

  it('without JavaScript: three fills with the bars\' proportions (9, 16, 11 of 16; 3.4 of 14; 1.9 apart), in the band, in the mark\'s CENTRED box', async () => {
    const out = await render()
    const figure = band(out)
    const ns = /<noscript>([\s\S]*?)<\/noscript>/.exec(figure)
    expect(ns, 'inside the band').not.toBeNull()
    const box = /<div[^>]*data-landing-closing-bars=""[^>]*>/.exec(ns![1]!)![0]
    expect(classesOf(box)).toEqual(BARS_BOX.split(' '))
    // The box is mark-geometry.ts markLayout's, in CSS: 12 px above the foot (bottom-3), centred (inset-x-0 mx-auto),
    // 60 % from md (the content column below), 560 px at most, the band less MARK_ROOM (108 px) tall.
    expect(classesOf(box)).toEqual([
      'absolute',
      'inset-x-0',
      'bottom-3',
      'mx-auto',
      'aspect-[16/14]',
      `w-[min(calc(100%_-_48px),${MARK_MAX_WIDTH}px,calc((max(240px,46svh)_-_${MARK_ROOM}px)*16/14))]`,
      `md:w-[min(${MARK_BOX_SHARE * 100}%,${MARK_MAX_WIDTH}px,calc((max(260px,50svh)_-_${MARK_ROOM}px)*16/14))]`,
    ])
    expect(box, 'never the right inset of part 5b').not.toMatch(/right-\[/)
    const bars = [...ns![1]!.matchAll(/<div class="absolute bg-\(--landing-stage-1\)" style="([^"]*)"><\/div>/g)].map((m) => m[1])
    expect(bars).toEqual(MARK_BARS.map((b) => `left:${(b.x / 16) * 100}%;top:${(b.y / 14) * 100}%;width:${(b.w / 16) * 100}%;height:${(b.h / 14) * 100}%`))
    expect(bars[0]).toContain('width:56.25%')
    expect(bars[1]).toContain('width:100%')
    expect(bars[2]).toContain('width:68.75%')
    const fade = /<div[^>]*class="[^"]*landing-band-fade[^"]*"[^>]*>/.exec(figure)![0]
    expect(subtree(figure, new RegExp(fade.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))), 'the fills are not under the fade').not.toContain('data-landing-closing-bars')
  })
})

describe('the budgets landing.spec (f) holds', () => {
  it('the prose: "Not ready for an account?", the form\'s sentence, label and note — at most 30 words in English', async () => {
    const out = await render()
    const want = [msg('en', 'landing.notReady'), msg('en', 'landing.closing.prices.sentence'), msg('en', 'landing.closing.prices.emailLabel'), msg('en', 'landing.closing.prices.note')]
    expect(prose(out)).toBe(want.join(' '))
    expect(words(prose(out))).toBeLessThanOrEqual(30)
  })

  it.each(['en', 'tr'] as const)('%s: one button and the form\'s one submit; no chip; no digit outside data; no hue or edge class of ours', async (locale) => {
    const out = await render(locale)
    const form = subtree(out, /<form\b[^>]*>/, 'form')
    expect(count(out, /data-slot="button"/) - count(form, /data-slot="button"/), 'one button outside the form').toBe(1)
    expect(count(form, /type="submit"/), 'the form\'s one submit').toBe(1)
    expect(out).not.toMatch(/data-state-chip|data-landing-state=|data-landing-step=/)
    expect(strayDigits(markup(out)), locale).toEqual([])
    expect(out, 'no direction ink and no red token').not.toMatch(/--up\b|--down\b|--destructive/)
    const ours = [...markup(out).matchAll(/<[a-z]+\b([^>]*)>/g)].map((m) => m[1]!).filter((a) => !/data-slot=/.test(a))
    const tokens = ours.flatMap((a) => classesOf(a))
    expect(tokens.filter((t) => EDGE.test(utility(t))), 'no border, ring, outline, shadow or underline of ours').toEqual([])
    expect(tokens.filter((t) => HUE.test(utility(t))), 'no hue class').toEqual([])
  })
})

describe('the entrance (app/globals.css) and the band\'s fade', () => {
  const css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')
  const start = css.indexOf('@media (prefers-reduced-motion: no-preference) {')
  const block = css.slice(start, css.indexOf('\n}\n', start) + 2)

  it('the door and the waitlist line wait at nothing until the words are lit, then rise on landing-enter — only without reduced motion', () => {
    expect(block).toMatch(/\[data-landing-section="closing"\] \[data-landing-closing-words\]:not\(\[data-lit\]\) \.landing-rise \{\s*opacity: 0;\s*\}/)
    expect(block).toMatch(
      /\[data-landing-section="closing"\] \[data-landing-closing-words\]\[data-lit\] \.landing-rise \{\s*animation: landing-enter 0\.6s cubic-bezier\(\.2, \.7, \.2, 1\) both;\s*animation-delay: var\(--enter-delay, 0ms\);\s*\}/,
    )
    const outside = css.slice(0, start) + css.slice(start + block.length)
    expect(outside.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/data-landing-closing/)
  })

  it('the band\'s top fade is the hero\'s, and it lifts as the mark forms: whole under 0.30, gone by 0.70, a function of the clock\'s --p', () => {
    const hero = /\n\.landing-band-fade \{\s*-webkit-mask-image: linear-gradient\(to bottom, transparent 0%, black 30%\);\s*mask-image: linear-gradient\(to bottom, transparent 0%, black 30%\);\s*\}/
    expect(css, 'the hero\'s rule, untouched').toMatch(hero)
    const rule = /\[data-landing-section="closing"\] \.landing-band-fade \{([^}]*)\}/.exec(css)
    expect(rule, 'the closing\'s rule').not.toBeNull()
    const body = rule![1]!
    expect(body).toContain(`--landing-lift: clamp(0, (var(--p, 0) - ${FORM_FROM}) / ${Math.round((FADE_LIFTED - FORM_FROM) * 100) / 100}, 1);`)
    expect(body).toContain('-webkit-mask-image: linear-gradient(to bottom, transparent 0%, black calc(30% * (1 - var(--landing-lift))));')
    expect(body).toContain('mask-image: linear-gradient(to bottom, transparent 0%, black calc(30% * (1 - var(--landing-lift))));')
    expect(body, 'a mask, never a filter').not.toMatch(/filter/)
    expect(block, 'outside the motion block: under reduced motion the clock writes --p 1 at once').not.toContain('[data-landing-section="closing"] .landing-band-fade')
  })

  it('nothing in the closing\'s code reads the scroll: no scroll listener, no track, no sticky', () => {
    const code = (...path: string[]) =>
      readFileSync(join(ROOT, ...path), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
    for (const f of ['closing.tsx', 'closing-scene.tsx', 'closing-mark.tsx']) {
      const src = code('components', 'landing', f)
      expect(src, f).not.toMatch(/addEventListener\(\s*'scroll'|scrollY|use-track-progress|useTrackProgress|\bsticky\b|220svh/)
    }
    expect(readdirSync(join(ROOT, 'components', 'landing')), 'the track hook is deleted').not.toContain('use-track-progress.ts')
  })
})
