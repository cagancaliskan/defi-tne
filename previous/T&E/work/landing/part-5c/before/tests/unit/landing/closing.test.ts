/* The closing (components/landing/closing.tsx + closing-scene.tsx + closing-mark.tsx; REBUILT in Round 4 · landing part 5,
   lane L5-CLOSE, 17 Oct 2026, as the page's set piece; REDRAWN in part 5b the same day, lane L5B-CLOSE, after the
   founder's "the graph you created looks independent from the part it belongs … in the hero section we made this graph
   thing a "candle graph"": the chart you met first becomes the mark). Rendered to static markup — `createElement`, not
   JSX — with the async server component awaited by the house helper (tests/unit/components/account/render.ts) and the
   REAL messages through next-intl's `createTranslator`, as tests/unit/landing/who-for.test.ts does; the locale Link is
   a plain anchor, the media queries are mocked at the hook (as hero-scene.test.ts and how-scene.test.ts do), and
   <PricesSubscribe> is a placeholder that records its props (its own file is held by tests/perimeter/landing-truth.test.ts,
   and its form posts to a Server Action a node render cannot import). The canvas is painted in an effect a static
   render never runs; its geometry is tests/unit/landing/mark-geometry.test.ts.

   Held:
     · THE SECTION: `id="closing"`, `data-landing-section="closing"`, `aria-labelledby="landing-closing"`, the third dark
       island (`data-theme="dark"`, the stage's ground and ink), `mt-24 md:mt-32` of page ground above it;
     · THE SCROLL TREE (from md, motion allowed, a window at least 640 px tall): a `h-[220svh]` track, ONE sticky stage
       (never `fixed`), the phase `field` at the start, the <noscript> rule that lays it out the static way; on the stage
       the WORDS as the `relative z-10` layer, top-anchored (`pt-[14svh]`), and the BAND as the stage's backdrop — the
       hero's BandFigure idiom: `absolute inset-x-0 bottom-0 z-0` (`data-landing-closing-figure`), `max(340px, 50svh)`
       from md, the hero's `.landing-band-fade` on the canvas's wrapper;
     · THE WORDS: one `max-w-7xl px-6` grid, two equal columns from md, top-aligned — at the left the h2 (`landing.lede`,
       lit when reached, at `closingTitleSize` === who-for.tsx `whoTitleSize`), the door and the waitlist line exactly as
       before; at the right the prices form (`md:max-w-[26rem] md:justify-self-end md:pt-2`), its labels object key for
       key; the door and the form rise in (`.landing-rise`);
     · THE STATIC TREE (below md, under reduced motion, in a short window): no track, nothing sticky, the phase `mark`, a
       `min-h-[80svh]` column — the words, then the same band in the flow at the foot (`max(260px, 40svh)` on a phone),
       still, unfaded;
     · THE CANVAS: ONE, `aria-hidden="true"`, no role, no chart or figure attribute — though it draws candles; the
       no-script drawing — three fills with the bars' proportions — inside the band, at the canvas's bottom-right box;
       no picture, no SVG;
     · THE BUDGETS of landing.spec (f): one button and the form's one submit, at most 30 words of prose in English, no
       chip, no digit outside data, no hue and no edge class of ours;
     · THE CSS: the closing's two `.landing-rise` rules inside `prefers-reduced-motion: no-preference`, and the band's
       fade lifting with `--p` (lib/landing/mark-geometry.ts FORM_FROM, FADE_LIFTED) outside it;
     · THE TRACK's pure parts (components/landing/use-track-progress.ts). */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { createTranslator } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '../components/account/render'

type Locale = 'en' | 'tr'
const s = vi.hoisted(() => ({ reduce: false, md: true, tall: true, locale: 'en' as 'en' | 'tr', subscribe: [] as Record<string, unknown>[] }))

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
    query === '(prefers-reduced-motion: reduce)' ? s.reduce : query === '(min-width: 768px)' ? s.md : query === '(min-height: 640px)' ? s.tall : false,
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

const { Closing, closingTitleSize, WORDS_GRID } = await import('@/components/landing/closing')
const { BAND, CLOSING_PHASE_ATTR, CLOSING_TALL } = await import('@/components/landing/closing-scene')
const { REVEAL_SHARE } = await import('@/components/landing/closing-mark')
const { HERO_SERIES_CODE, sampleSeries } = await import('@/components/landing/hero-tiles/sample-data')
const { whoTitleSize } = await import('@/components/landing/who-for')
const { progressStore, roundProgress } = await import('@/components/landing/use-track-progress')
const { FADE_LIFTED, FORM_FROM, MARK_BARS } = await import('@/lib/landing/mark-geometry')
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

const NO_SCRIPT =
  '.landing-closing{height:auto!important}.landing-closing [data-landing-closing-stage]{position:relative!important;height:auto!important}' +
  '.landing-closing [data-landing-closing-layer]{padding-bottom:3rem}.landing-closing [data-landing-closing-figure]{position:relative!important}' +
  '.landing-closing [data-landing-closing-canvas]{display:none!important}' +
  '[data-landing-section=closing] :is(.landing-rise,.landing-lit>span>span){opacity:1!important;animation:none!important}'

/** The closes the hero draws, as the page hands them to the closing (plain numbers). */
const VALUES = sampleSeries(HERO_SERIES_CODE).history.map((p) => Number(p.value))

async function render(locale: Locale = 'en', tree: Partial<{ reduce: boolean; md: boolean; tall: boolean }> = {}): Promise<string> {
  s.locale = locale
  s.reduce = tree.reduce ?? false
  s.md = tree.md ?? true
  s.tall = tree.tall ?? true
  s.subscribe.length = 0
  return renderServer(h(Closing as never, { values: VALUES } as never))
}

const wordsBlock = (html: string) => subtree(html, /<div[^>]*data-landing-closing-words=""[^>]*>/)
const band = (html: string) => subtree(html, /<div[^>]*data-landing-closing-figure=""[^>]*>/)
const layer = (html: string) => subtree(html, /<div[^>]*data-landing-closing-layer=""[^>]*>/)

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
  s.tall = true
  s.locale = 'en'
})

describe('the section: the third and last dark island', () => {
  it.each(['en', 'tr'] as const)('%s: "closing", named by its h2, dark in both themes, page ground above it', async (locale) => {
    const out = await render(locale)
    const tag = openTag(out)
    expect(tag).toContain('id="closing"')
    expect(tag).toContain('data-landing-section="closing"')
    expect(tag).toContain('aria-labelledby="landing-closing"')
    expect(tag).toContain('data-theme="dark"')
    expect(tag, 'the how section\'s ground and ink').toContain('style="background-color:var(--landing-stage-0);color:var(--landing-stage-1)"')
    expect(classesOf(tag)).toEqual(expect.arrayContaining(['mt-24', 'md:mt-32']))
    expect(out.endsWith('</section>')).toBe(true)
    expect(count(out, /<section\b/)).toBe(1)
  })

  it('the scroll tree: a 220svh track, ONE sticky stage (never fixed), the phase "field" at the start, the noscript rule', async () => {
    const out = await render()
    const tag = openTag(out)
    expect(tag).toContain('data-landing-closing="scroll"')
    expect(tag).toContain(`data-${CLOSING_PHASE_ATTR}="field"`)
    expect(classesOf(tag)).toEqual('landing-closing relative mt-24 h-[220svh] w-full md:mt-32'.split(' '))
    const stage = /<div[^>]*data-landing-closing-stage=""[^>]*>/.exec(out)![0]
    expect(classesOf(stage)).toEqual(['sticky', 'top-0', 'h-svh', 'w-full'])
    expect(count(out, /data-landing-closing-stage=""/)).toBe(1)
    expect(out, 'never fixed').not.toMatch(/class="[^"]*\bfixed\b/)
    expect(out).toContain(`<noscript><style>${NO_SCRIPT}</style></noscript>`)
  })

  it('the stage holds two layers: the words on top (`z-10`, top-anchored) and the band as its backdrop, at its foot, full-bleed (`z-0`)', async () => {
    const out = await render()
    const stage = subtree(out, /<div[^>]*data-landing-closing-stage=""[^>]*>/)
    const words = layer(stage)
    expect(classesOf(openTag(words)), 'the words: relative, above the band, from 14svh down').toEqual(['relative', 'z-10', 'w-full', 'pt-[14svh]'])
    const figure = band(stage)
    expect(figure, 'the band is on the stage').not.toBe('')
    expect(classesOf(openTag(figure)), 'the hero\'s BandFigure idiom: absolute at the foot, edge to edge, under the words').toEqual([
      'absolute',
      'inset-x-0',
      'bottom-0',
      'z-0',
      ...BAND.pinned.split(' '),
    ])
    expect(BAND.pinned).toBe('h-[max(300px,46svh)] md:h-[max(340px,50svh)]')
    expect(stage.indexOf('data-landing-closing-layer'), 'the words first in reading order').toBeLessThan(stage.indexOf('data-landing-closing-figure'))
    expect(words, 'the band is not inside the words').not.toContain('data-landing-closing-figure')
    expect(count(out, /data-landing-closing-figure=""/), 'one band').toBe(1)
    const canvasBox = /<div[^>]*data-landing-closing-canvas=""[^>]*>/.exec(figure)![0]
    expect(classesOf(canvasBox), 'the canvas fills the band; the hero\'s top fade on this, the moving layer').toEqual(['relative', 'w-full', 'h-full', 'landing-band-fade'])
    expect(count(out, /landing-band-fade/), 'one faded element').toBe(1)
    expect(out, 'nothing of part 5\'s side-by-side grid: no mark column').not.toMatch(/data-landing-closing-mark=|minmax\(0,1\.2fr\)/)
  })

  it.each([
    ['below md', { md: false }],
    ['under reduced motion', { reduce: true }],
    ['in a window under 640 px tall', { tall: false }],
  ] as const)('the static tree %s: no track, nothing sticky, the mark finished; the words, then the same band in the flow at the foot', async (_name, tree) => {
    const out = await render('en', tree)
    const tag = openTag(out)
    expect(tag).toContain('data-landing-closing="static"')
    expect(tag, 'the mark is drawn at once').toContain(`data-${CLOSING_PHASE_ATTR}="mark"`)
    expect(classesOf(tag)).toEqual('mt-24 flex min-h-[80svh] w-full flex-col md:mt-32'.split(' '))
    expect(out).not.toMatch(/h-\[220svh\]|\bsticky\b|data-landing-closing-stage/)
    expect(out, 'no noscript layout rule: nothing to lay out').not.toContain('<noscript><style>')
    expect(classesOf(openTag(layer(out)))).toEqual(['relative', 'z-10', 'w-full', 'pb-12', 'pt-20', 'md:pt-[14svh]'])
    const figure = band(out)
    expect(classesOf(openTag(figure)), 'in the flow, pushed to the section\'s foot').toEqual(['relative', 'mt-auto', 'w-full', ...BAND.still.split(' ')])
    expect(BAND.still).toBe('h-[max(260px,40svh)] md:h-[max(340px,50svh)]')
    expect(out.indexOf('data-landing-closing-words'), 'the words, then the band').toBeLessThan(out.indexOf('data-landing-closing-figure'))
    const canvasBox = /<div[^>]*data-landing-closing-canvas=""[^>]*>/.exec(figure)![0]
    expect(classesOf(canvasBox), 'the finished mark alone: no fade to dim its top bar').toEqual(['relative', 'w-full', 'h-full'])
    expect(out).not.toContain('landing-band-fade')
  })

  it('the short-window guard, the phase attribute and the reveal\'s reach are named once', () => {
    expect(CLOSING_TALL).toBe('(min-height: 640px)')
    expect(CLOSING_PHASE_ATTR).toBe('landing-closing-phase')
    expect(REVEAL_SHARE, 'the chart grows when nine tenths of the band are on screen').toBe(0.9)
  })
})

describe('the words: the house message, lit; the door, the waitlist line and the prices form as they were', () => {
  it.each(['en', 'tr'] as const)('%s: the h2 is landing.lede, its letters lit when reached, at the who section\'s display size', async (locale) => {
    const out = await render(locale)
    const lede = msg(locale, 'landing.lede')
    expect(count(out, /<h2\b/)).toBe(1)
    expect(count(out, /<h1\b/)).toBe(0)
    const block = wordsBlock(out)
    expect(classesOf(openTag(block)), 'the page\'s content column, two equal columns from md, top-aligned').toEqual(WORDS_GRID.split(' '))
    expect(WORDS_GRID).toBe('mx-auto grid w-full max-w-7xl grid-cols-1 items-start gap-12 px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]')
    const message = subtree(block, /<div[^>]*data-landing-closing-message=""[^>]*>/)
    expect(classesOf(openTag(message))).toEqual(['flex', 'min-w-0', 'flex-col', 'items-start'])
    const h2 = subtree(message, /<h2\b[^>]*>/, 'h2')
    expect(openTag(h2)).toContain('id="landing-closing"')
    expect(openTag(h2)).toContain(`font-size:${closingTitleSize(lede)}`)
    expect(textOf(/<span class="sr-only">([\s\S]*?)<\/span>/.exec(h2)![1]!), 'its accessible name is the lede exactly').toBe(lede)
    expect(h2).toContain('<span class="landing-lit" aria-hidden="true" data-lit-on="view">')
    expect(closingTitleSize(lede)).toBe(whoTitleSize(lede))
  })

  it('closingTitleSize is whoTitleSize, the same formula', () => {
    for (const t of ['Transfer the AI commitment you won\'t use.', 'Kullanmayacağınız yapay zekâ taahhüdünü devredin.', 'a', 'Who it is for']) expect(closingTitleSize(t)).toBe(whoTitleSize(t))
  })

  it.each(['en', 'tr'] as const)('%s: ONE outline Request access — the stock Button over the locale Link, 44 px, the control radius — rising in', async (locale) => {
    const out = await render(locale)
    expect(count(out, /data-landing-cta="request-access-outline"/)).toBe(1)
    expect(out).not.toMatch(/data-landing-cta="request-access"/)
    const a = /<a\b[^>]*data-landing-cta="request-access-outline"[^>]*>/.exec(out)![0]
    expect(a).toContain(`href="${routes.auth.signup}"`)
    expect(a).toContain('data-slot="button"')
    expect(a).toContain('data-variant="outline"')
    expect(a).toContain('data-size="lg"')
    expect(classesOf(a)).toEqual(expect.arrayContaining(['h-11', 'rounded-lg', 'px-4']))
    expect(textOf(subtree(out, /<a\b[^>]*data-landing-cta="request-access-outline"[^>]*>/, 'a'))).toBe(msg(locale, 'landing.requestAccess'))
    const message = subtree(wordsBlock(out), /<div[^>]*data-landing-closing-message=""[^>]*>/)
    const rise = /<div class="landing-rise mt-8 flex flex-col items-start gap-3" style="--enter-delay:350ms">/.exec(message)
    expect(rise, 'the door and the waitlist line rise together, 350 ms after the trigger, in the left column').not.toBeNull()
    expect(out, 'the page\'s one filled button is the hero\'s').not.toMatch(/data-variant="default"/)
  })

  it.each(['en', 'tr'] as const)('%s: the waitlist line as before — "Not ready for an account?" and the link to the waitlist', async (locale) => {
    const out = await render(locale)
    const p = subtree(out, /<p class="m-0 text-footnote\/5 text-muted-foreground" data-join-waitlist="">/, 'p')
    expect(p).not.toBe('')
    expect(textOf(p).startsWith(msg(locale, 'landing.notReady'))).toBe(true)
    const a = /<a\b[^>]*data-landing-link="waitlist"[^>]*>/.exec(p)![0]
    expect(a).toContain(`href="${routes.joinWaitlist().replace(/&/g, '&amp;')}"`)
    expect(classesOf(a)).toEqual(expect.arrayContaining(['inline-flex', 'min-h-11', 'items-center', 'text-footnote']))
    expect(textOf(subtree(p, /<a\b[^>]*>/, 'a'))).toContain(msg(locale, 'landing.joinWaitlist'))
    expect(count(out, /data-landing-link=/), 'the waitlist link is the section\'s one link name').toBe(1)
  })

  it.each(['en', 'tr'] as const)('%s: <PricesSubscribe> once, its labels object key for key, in the RIGHT column, rising in after the door', async (locale) => {
    const out = await render(locale)
    expect(s.subscribe).toHaveLength(1)
    expect(s.subscribe[0]).toEqual({ locale, labels: LABELS(locale) })
    expect(count(out, /data-prices-subscribe=""/)).toBe(1)
    expect(count(out, /<form\b/)).toBe(1)
    const block = wordsBlock(out)
    const message = subtree(block, /<div[^>]*data-landing-closing-message=""[^>]*>/)
    const form = subtree(block, /<div[^>]*data-landing-closing-form=""[^>]*>/)
    expect(message, 'the left column is a clean message and a door: no form').not.toContain('data-prices-subscribe')
    expect(form).toContain('<div data-prices-subscribe="">')
    expect(openTag(form)).toContain('style="--enter-delay:500ms"')
    expect(classesOf(openTag(form)), 'the right column\'s top: near the h2\'s first line, flush with the content edge').toEqual([
      'landing-rise',
      'flex',
      'w-full',
      'min-w-0',
      'md:max-w-[26rem]',
      'md:justify-self-end',
      'md:justify-end',
      'md:pt-2',
    ])
    expect(block.indexOf('data-landing-closing-form'), 'the second column').toBeGreaterThan(block.indexOf('data-landing-closing-message'))
  })
})

describe('the canvas: one decoration that draws the hero\'s candles, and three fills without JavaScript', () => {
  it.each([
    ['the scroll tree', {}],
    ['the static tree', { md: false }],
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

  it('without JavaScript: three fills with the bars\' proportions (9, 16, 11 of 16; 3.4 of 14; 1.9 apart), in the band, at the canvas\'s bottom-right box', async () => {
    const out = await render()
    const figure = band(out)
    const ns = /<noscript>([\s\S]*?)<\/noscript>/.exec(figure)
    expect(ns, 'inside the band').not.toBeNull()
    const box = /<div[^>]*data-landing-closing-bars=""[^>]*>/.exec(ns![1]!)![0]
    expect(classesOf(box)).toEqual([
      'absolute',
      'bottom-3',
      'right-[calc((100%_-_min(100%,1280px))/2_+_24px)]',
      'aspect-[16/14]',
      'w-[min(calc(100%_-_48px),520px,calc((max(300px,46svh)_-_24px)*16/14))]',
      'md:w-[min(44%,520px,calc((max(340px,50svh)_-_24px)*16/14))]',
    ])
    // The box is mark-geometry.ts markLayout's, in CSS: 12 px above the foot (bottom-3), the content column's right inset
    // (CONTENT_MAX 1280, CONTENT_GUTTER 24), 44 % from md (the column below), 520 px at most, the band less 24 px tall.
    const bars = [...ns![1]!.matchAll(/<div class="absolute bg-\(--landing-stage-1\)" style="([^"]*)"><\/div>/g)].map((m) => m[1])
    expect(bars).toEqual(
      MARK_BARS.map((b) => `left:${(b.x / 16) * 100}%;top:${(b.y / 14) * 100}%;width:${(b.w / 16) * 100}%;height:${(b.h / 14) * 100}%`),
    )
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

describe('the entrance (app/globals.css) and the track', () => {
  const css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')
  const start = css.indexOf('@media (prefers-reduced-motion: no-preference) {')
  const block = css.slice(start, css.indexOf('\n}\n', start) + 2)

  it('the door and the form wait at nothing until the words are reached, then rise on landing-enter — only without reduced motion', () => {
    expect(block).toMatch(/\[data-landing-section="closing"\] \[data-landing-closing-words\]:not\(\[data-lit\]\) \.landing-rise \{\s*opacity: 0;\s*\}/)
    expect(block).toMatch(
      /\[data-landing-section="closing"\] \[data-landing-closing-words\]\[data-lit\] \.landing-rise \{\s*animation: landing-enter 0\.6s cubic-bezier\(\.2, \.7, \.2, 1\) both;\s*animation-delay: var\(--enter-delay, 0ms\);\s*\}/,
    )
    const outside = css.slice(0, start) + css.slice(start + block.length)
    expect(outside).not.toMatch(/data-landing-closing/)
  })

  it('the band\'s top fade is the hero\'s, and it lifts as the mark forms: whole under 0.30, gone by 0.70, a function of --p', () => {
    const hero = /\n\.landing-band-fade \{\s*-webkit-mask-image: linear-gradient\(to bottom, transparent 0%, black 30%\);\s*mask-image: linear-gradient\(to bottom, transparent 0%, black 30%\);\s*\}/
    expect(css, 'the hero\'s rule, untouched').toMatch(hero)
    const rule = /\[data-landing-section="closing"\] \.landing-band-fade \{([^}]*)\}/.exec(css)
    expect(rule, 'the closing\'s rule').not.toBeNull()
    const body = rule![1]!
    expect(body).toContain(`--landing-lift: clamp(0, (var(--p, 0) - ${FORM_FROM}) / ${Math.round((FADE_LIFTED - FORM_FROM) * 100) / 100}, 1);`)
    expect(body).toContain('-webkit-mask-image: linear-gradient(to bottom, transparent 0%, black calc(30% * (1 - var(--landing-lift))));')
    expect(body).toContain('mask-image: linear-gradient(to bottom, transparent 0%, black calc(30% * (1 - var(--landing-lift))));')
    expect(body, 'a mask, never a filter').not.toMatch(/filter/)
    expect(block, 'outside the motion block: the scroll tree alone carries the class').not.toContain('[data-landing-section="closing"] .landing-band-fade')
  })

  it('the track\'s p is rounded to four places; the store tells its listeners only when p moves', () => {
    expect(roundProgress(0.123456)).toBe(0.1235)
    expect(roundProgress(1)).toBe(1)
    const store = progressStore()
    expect(store.value).toBe(0)
    let calls = 0
    const off = store.subscribe(() => calls++)
    store.set(0.5)
    store.set(0.5)
    store.set(0.6)
    expect([store.value, calls]).toEqual([0.6, 2])
    off()
    store.set(0.7)
    expect(calls, 'unsubscribed').toBe(2)
  })
})
