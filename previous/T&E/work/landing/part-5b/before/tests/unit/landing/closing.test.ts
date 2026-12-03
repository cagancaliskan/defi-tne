/* The closing (components/landing/closing.tsx + closing-scene.tsx + closing-mark.tsx; REBUILT in Round 4 · landing part 5,
   lane L5-CLOSE, 17 Oct 2026, as the page's set piece: "the market becomes the mark"). Rendered to static markup —
   `createElement`, not JSX — with the async server component awaited by the house helper
   (tests/unit/components/account/render.ts) and the REAL messages through next-intl's `createTranslator`, as
   tests/unit/landing/who-for.test.ts does; the locale Link is a plain anchor, the media queries are mocked at the hook
   (as hero-scene.test.ts and how-scene.test.ts do), and <PricesSubscribe> is a placeholder that records its props (its
   own file is held by tests/perimeter/landing-truth.test.ts, and its form posts to a Server Action a node render
   cannot import). The canvas is painted in an effect a static render never runs; its geometry is
   tests/unit/landing/mark-geometry.test.ts.

   Held:
     · THE SECTION: `id="closing"`, `data-landing-section="closing"`, `aria-labelledby="landing-closing"`, the third dark
       island (`data-theme="dark"`, the stage's ground and ink), `mt-24 md:mt-32` of page ground above it;
     · THE SCROLL TREE (from md, motion allowed, a window at least 640 px tall): a `h-[220svh]` track, ONE sticky stage
       (never `fixed`), the phase `field` at the start, the words LEFT and the mark RIGHT (`1fr` / `1.2fr`), the
       <noscript> rule that lays it out the static way;
     · THE STATIC TREE (below md, under reduced motion, in a short window): no track, nothing sticky, the phase `mark`,
       the words then the mark, `py-20`, `gap-10`, the canvas `h-[40svh] min-h-[220px]` on a phone;
     · THE WORDS: the h2 is `landing.lede`, lit letter by letter when reached (`trigger="view"`), at `closingTitleSize`
       (=== who-for.tsx `whoTitleSize`); the door, the waitlist line and <PricesSubscribe> exactly as before — attributes,
       href, classes and the labels object key for key; the door and the form rise in (`.landing-rise`);
     · THE MARK: ONE canvas, `aria-hidden="true"`, no role, no chart or figure attribute; the no-script drawing — three
       fills with the bars' proportions — inside the mark's column; no picture, no SVG;
     · THE BUDGETS of landing.spec (f): one button and the form's one submit, at most 30 words of prose in English, no
       chip, no digit outside data, no hue and no edge class of ours;
     · THE CSS: the closing's two `.landing-rise` rules inside `prefers-reduced-motion: no-preference`;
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

const { Closing, closingTitleSize } = await import('@/components/landing/closing')
const { CLOSING_PHASE_ATTR, CLOSING_TALL, MARK_BOX } = await import('@/components/landing/closing-scene')
const { whoTitleSize } = await import('@/components/landing/who-for')
const { progressStore, roundProgress } = await import('@/components/landing/use-track-progress')
const { MARK_BARS } = await import('@/lib/landing/mark-geometry')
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
  '.landing-closing [data-landing-closing-canvas]{display:none!important}' +
  '[data-landing-section=closing] :is(.landing-rise,.landing-lit>span>span){opacity:1!important;animation:none!important}'

async function render(locale: Locale = 'en', tree: Partial<{ reduce: boolean; md: boolean; tall: boolean }> = {}): Promise<string> {
  s.locale = locale
  s.reduce = tree.reduce ?? false
  s.md = tree.md ?? true
  s.tall = tree.tall ?? true
  s.subscribe.length = 0
  return renderServer(h(Closing as never))
}

const wordsBlock = (html: string) => subtree(html, /<div[^>]*data-landing-closing-words=""[^>]*>/)
const markColumn = (html: string) => subtree(html, /<div[^>]*data-landing-closing-mark=""[^>]*>/)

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
    expect(classesOf(stage)).toEqual(expect.arrayContaining(['sticky', 'top-0', 'h-svh', 'w-full']))
    expect(count(out, /data-landing-closing-stage=""/)).toBe(1)
    expect(out, 'never fixed').not.toMatch(/class="[^"]*\bfixed\b/)
    expect(out).toContain(`<noscript><style>${NO_SCRIPT}</style></noscript>`)
  })

  it('the scroll tree\'s grid: the words LEFT, the mark RIGHT (1fr / 1.2fr), centred on the row, max-w-7xl', async () => {
    const out = await render()
    const stage = subtree(out, /<div[^>]*data-landing-closing-stage=""[^>]*>/)
    const grid = openTag(stage.slice(openTag(stage).length))
    expect(classesOf(grid)).toEqual(expect.arrayContaining(['mx-auto', 'grid', 'max-w-7xl', 'items-center', 'md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]', 'md:gap-12']))
    expect(out.indexOf('data-landing-closing-words'), 'the words first').toBeLessThan(out.indexOf('data-landing-closing-mark'))
  })

  it.each([
    ['below md', { md: false }],
    ['under reduced motion', { reduce: true }],
    ['in a window under 640 px tall', { tall: false }],
  ] as const)('the static tree %s: no track, nothing sticky, the mark finished, the words first', async (_name, tree) => {
    const out = await render('en', tree)
    const tag = openTag(out)
    expect(tag).toContain('data-landing-closing="static"')
    expect(tag, 'the mark is drawn at once').toContain(`data-${CLOSING_PHASE_ATTR}="mark"`)
    expect(classesOf(tag)).toEqual('mt-24 w-full px-4 py-20 md:mt-32 md:px-6'.split(' '))
    expect(out).not.toMatch(/h-\[220svh\]|\bsticky\b|data-landing-closing-stage/)
    expect(out, 'no noscript layout rule: nothing to lay out').not.toContain('<noscript><style>')
    const grid = openTag(out.slice(tag.length))
    expect(classesOf(grid)).toEqual(expect.arrayContaining(['grid-cols-1', 'gap-10']))
    expect(out.indexOf('data-landing-closing-words'), 'words, then the mark').toBeLessThan(out.indexOf('data-landing-closing-mark'))
    const canvasBox = /<div[^>]*data-landing-closing-canvas=""[^>]*>/.exec(out)![0]
    expect(classesOf(canvasBox)).toEqual(['relative', 'w-full', ...MARK_BOX.still.split(' ')])
    expect(MARK_BOX.still).toBe('h-[40svh] min-h-[220px] md:h-[min(56svh,520px)]')
  })

  it('the short-window guard and the phase attribute are named once', () => {
    expect(CLOSING_TALL).toBe('(min-height: 640px)')
    expect(CLOSING_PHASE_ATTR).toBe('landing-closing-phase')
  })
})

describe('the words: the house message, lit; the door, the waitlist line and the prices form as they were', () => {
  it.each(['en', 'tr'] as const)('%s: the h2 is landing.lede, its letters lit when reached, at the who section\'s display size', async (locale) => {
    const out = await render(locale)
    const lede = msg(locale, 'landing.lede')
    expect(count(out, /<h2\b/)).toBe(1)
    expect(count(out, /<h1\b/)).toBe(0)
    const block = wordsBlock(out)
    expect(classesOf(openTag(block))).toEqual(['flex', 'min-w-0', 'flex-col', 'items-start'])
    const h2 = subtree(block, /<h2\b[^>]*>/, 'h2')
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
    const rise = /<div class="landing-rise mt-8 flex flex-col items-start gap-3" style="--enter-delay:350ms">/.exec(wordsBlock(out))
    expect(rise, 'the door and the waitlist line rise together, 350 ms after the trigger').not.toBeNull()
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

  it.each(['en', 'tr'] as const)('%s: <PricesSubscribe> once, its labels object key for key, rising in after the door', async (locale) => {
    const out = await render(locale)
    expect(s.subscribe).toHaveLength(1)
    expect(s.subscribe[0]).toEqual({ locale, labels: LABELS(locale) })
    expect(count(out, /data-prices-subscribe=""/)).toBe(1)
    expect(count(out, /<form\b/)).toBe(1)
    expect(out).toMatch(/<div class="landing-rise mt-10 w-full" style="--enter-delay:500ms"><div data-prices-subscribe="">/)
    expect(out.indexOf('data-prices-subscribe'), 'under the door').toBeGreaterThan(out.indexOf('request-access-outline'))
  })
})

describe('the mark: one decorative canvas, and three fills without JavaScript', () => {
  it.each([
    ['the scroll tree', {}],
    ['the static tree', { md: false }],
  ] as const)('%s: ONE canvas, aria-hidden, no role, no chart, no figure, no picture', async (_name, tree) => {
    const out = await render('en', tree)
    const col = markColumn(out)
    expect(col).not.toBe('')
    expect(count(out, /<canvas\b/)).toBe(1)
    expect(col).toContain('<canvas aria-hidden="true" class="absolute inset-0 block size-full"></canvas>')
    const box = /<div[^>]*data-landing-closing-canvas=""[^>]*>/.exec(col)![0]
    expect(box, 'the wrapper is plain: no role, no name').not.toMatch(/role=|aria-label/)
    expect(out).not.toMatch(/role="img"|data-chart|data-landing-figure|<svg\b|<img\b|data-state-chip/)
  })

  it('the scroll tree\'s canvas is min(56svh, 520px) tall and its column\'s width', async () => {
    const out = await render()
    const box = /<div[^>]*data-landing-closing-canvas=""[^>]*>/.exec(markColumn(out))![0]
    expect(classesOf(box)).toEqual(['relative', 'w-full', 'h-[min(56svh,520px)]'])
    expect(MARK_BOX.pinned).toBe('h-[min(56svh,520px)]')
  })

  it('without JavaScript: three fills with the bars\' proportions (9, 16, 11 of 16; 3.4 of 14; 1.9 apart), the stage\'s ink', async () => {
    const out = await render()
    const col = markColumn(out)
    const ns = /<noscript>([\s\S]*?)<\/noscript>/.exec(col)
    expect(ns, 'in the mark\'s column').not.toBeNull()
    const box = /<div[^>]*data-landing-closing-bars=""[^>]*>/.exec(ns![1]!)![0]
    expect(classesOf(box)).toEqual(['relative', 'mx-auto', 'aspect-[16/14]', 'w-[min(100%,720px,calc(min(56svh,520px)*16/14))]'])
    const bars = [...ns![1]!.matchAll(/<div class="absolute bg-\(--landing-stage-1\)" style="([^"]*)"><\/div>/g)].map((m) => m[1])
    expect(bars).toEqual(
      MARK_BARS.map((b) => `left:${(b.x / 16) * 100}%;top:${(b.y / 14) * 100}%;width:${(b.w / 16) * 100}%;height:${(b.h / 14) * 100}%`),
    )
    expect(bars[0]).toContain('width:56.25%')
    expect(bars[1]).toContain('width:100%')
    expect(bars[2]).toContain('width:68.75%')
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
