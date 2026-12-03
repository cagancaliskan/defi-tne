/* The closing (components/landing/closing.tsx + closing-scene.tsx + closing-matrix.tsx; REBUILT in Round 4 · landing
   part 5, lane L5-CLOSE, 17 Oct 2026, as the page's set piece; REDRAWN in part 5b the same day; RECOMPOSED in part 5d;
   its figure REPLACED in part 5e; RECOMPOSED AGAIN in part 5f, lane L5F-CLOSE, after the founder's "the location and
   placement of assets is terrible … make it automatically repeating animation which represents the trading graphs but
   writing exchangeof.ai with themselves … that placement of the title and button and call to action must be remaked"
   and, of the prices row, "remove that"). The matrix's own arithmetic, walk, loop and pairing are held by
   tests/unit/landing/closing-matrix.test.ts.
   Rendered to static markup — `createElement`, not JSX — with the async server component awaited by the house helper
   (tests/unit/components/account/render.ts) and the REAL messages through next-intl's `createTranslator`, as
   tests/unit/landing/who-for.test.ts does; the locale Link is a plain anchor and the media queries are mocked at the
   hook (as hero-scene.test.ts and how-scene.test.ts do). The matrix's canvas mounts in the browser only, once the band
   is reached: a static render holds its wrapper and nothing in it.

   Held:
     · THE SECTION: `id="closing"`, `data-landing-section="closing"`, `aria-labelledby="landing-closing"`, the third dark
       island (`data-theme="dark"`, the stage's ground and ink), `mt-24 md:mt-32` of page ground above it; IN THE FLOW —
       no track, nothing sticky or fixed, no `--p`, no phase, drawn or reveal attribute, no `data-loop` in the server's
       markup (the matrix writes it in the browser);
     · ONE COMPOSITION: the same markup on a phone and under reduced motion as from md;
     · THE STAGE: one `min-h-svh` child holding the WORDS — a block LEFT at the content edge (`max-w-7xl px-6`, never
       centred) that is a <LitOnView>: the h2 (`landing.lede`, lit on view, at `closingTitleSize` === who-for.tsx
       `whoTitleSize`, `max-w-[24ch]`), then ONE ROW (`mt-8 flex flex-wrap items-center gap-x-8 gap-y-3`) holding the
       door (rising at 600 ms) and the waitlist line beside it (750 ms) — then the BAND at its foot (`absolute inset-x-0
       bottom-0 z-0`, `max(300px,52svh)` / `max(340px,56svh)`), the matrix's wrapper under the hero's
       `.landing-band-fade`; the padding under the words is the band less 64 px;
     · NO FORM: the weekly prices row is gone — no `<form>`, no `data-landing-closing-prices`, one button in all;
     · THE MATRIX: its wrapper (`data-landing-closing-canvas`) empty on the server — no canvas, no role, no chart, no
       picture outside <noscript>; closing-scene.tsx imports the house matrix (no catalog file, no dynamic import);
       the no-script lockup, an <img> with its width and height, contained in the band's box, outside the fade;
     · THE BUDGETS of landing.spec (f): the prose is "Not ready for an account?" — five words in English — one button,
       no chip, no digit outside data, no hue and no edge class of ours;
     · THE CSS: the closing's two `.landing-rise` rules inside `prefers-reduced-motion: no-preference`; the hero's band
       fade untouched;
     · THE RETIREMENT: part 5e's catalog field (components/ui/pixel-flow-field.tsx), its install test and
       lib/landing/closing-field.ts are deleted, and the candle-to-mark files before them; nothing in the closing imports
       the hero's chart, a catalog component of motion, or reads the scroll. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { createTranslator } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '../components/account/render'

type Locale = 'en' | 'tr'
const s = vi.hoisted(() => ({ reduce: false, md: true, locale: 'en' as 'en' | 'tr' }))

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

const { Closing, closingTitleSize, LOCKUP, RISE, ROW, WORDS } = await import('@/components/landing/closing')
const { BAND, RESERVE, RESERVE_LIFT, STAGE } = await import('@/components/landing/closing-scene')
const { LIT_LINE, LIT_ROOT_MARGIN } = await import('@/components/landing/lit-on-view')
const { whoTitleSize } = await import('@/components/landing/who-for')
const matrix = await import('@/lib/landing/closing-matrix')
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
 *  an aria-hidden subtree, data, <noscript> or <style>. */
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

async function render(locale: Locale = 'en', tree: Partial<{ reduce: boolean; md: boolean }> = {}): Promise<string> {
  s.locale = locale
  s.reduce = tree.reduce ?? false
  s.md = tree.md ?? true
  return renderServer(h(Closing as never))
}

const wordsBlock = (html: string) => subtree(html, /<div[^>]*data-landing-closing-words=""[^>]*>/)
const rowOf = (html: string) => subtree(html, /<div[^>]*data-landing-closing-row=""[^>]*>/)
const stageOf = (html: string) => subtree(html, /<div[^>]*data-landing-closing-stage=""[^>]*>/)
const band = (html: string) => subtree(html, /<div[^>]*data-landing-closing-figure=""[^>]*>/)
/** The markup without any <noscript> (what a reader with JavaScript gets as elements). */
const withScript = (html: string) => html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '')
/** A source file with its comments blanked. */
const source = (...path: string[]) =>
  readFileSync(join(ROOT, ...path), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
/** The direct children's opening tags of an element's markup (one level down). */
function children(html: string): string[] {
  const inner = html.slice(openTag(html).length)
  const out: string[] = []
  let depth = 0
  for (const m of inner.matchAll(/<(\/?)([a-z][\w-]*)\b[^>]*?(\/?)>/g)) {
    const [tag, close, name, self] = m
    if (VOID.has(name!)) {
      if (depth === 0) out.push(tag)
      continue
    }
    if (close) {
      depth--
      continue
    }
    if (depth === 0) out.push(tag)
    if (!self) depth++
  }
  return out.filter((t) => !t.startsWith('</'))
}

beforeEach(() => {
  s.reduce = false
  s.md = true
  s.locale = 'en'
})

describe('the section: the third and last dark island, in the flow', () => {
  it.each(['en', 'tr'] as const)('%s: "closing", named by its h2, dark in both themes, page ground above it', async (locale) => {
    const out = await render(locale)
    const tag = openTag(out)
    expect(tag).toContain('id="closing"')
    expect(tag).toContain('data-landing-section="closing"')
    expect(tag).toContain('aria-labelledby="landing-closing"')
    expect(tag).toContain('data-theme="dark"')
    expect(tag, 'the how section\'s ground and ink, nothing else in the style').toContain('style="background-color:var(--landing-stage-0);color:var(--landing-stage-1)"')
    expect(classesOf(tag)).toEqual('relative mt-24 flex w-full flex-col md:mt-32'.split(' '))
    expect(out.endsWith('</section>')).toBe(true)
    expect(count(out, /<section\b/)).toBe(1)
  })

  it('no track, nothing pinned, no scroll clock: no 220svh, no sticky, no fixed, no --p, no phase, drawn, reveal or loop attribute', async () => {
    const out = await render()
    expect(out).not.toMatch(/h-\[220svh\]|\bsticky\b|class="[^"]*\bfixed\b|--p\b|data-landing-closing="/)
    expect(out).not.toMatch(/data-landing-closing-phase|data-drawn|data-reveal/)
    expect(out, 'the matrix writes data-loop in the browser, never on the server').not.toContain('data-loop')
    expect(out).toContain(`<noscript><style>${NO_SCRIPT}</style></noscript>`)
  })

  it.each([
    ['below md', { md: false }],
    ['under reduced motion', { reduce: true }],
  ] as const)('ONE composition: %s the markup is the same as from md', async (_name, tree) => {
    const wide = await render('en')
    expect(await render('en', tree)).toBe(wide)
  })

  it('the stage: one `min-h-svh` child, the words first, the band at its foot; nothing after it', async () => {
    const out = await render()
    expect(count(out, /data-landing-closing-stage=""/)).toBe(1)
    const stage = stageOf(out)
    expect(classesOf(openTag(stage))).toEqual(STAGE.split(' '))
    expect(STAGE).toBe(`relative flex min-h-svh w-full flex-col ${RESERVE}`)
    expect(stage.indexOf('data-landing-closing-words'), 'the words first in reading order').toBeLessThan(stage.indexOf('data-landing-closing-figure'))
    expect(out.slice(out.indexOf(stage) + stage.length), 'nothing after the stage but the section\'s end').toBe('</section>')
    const figure = band(stage)
    expect(classesOf(openTag(figure)), 'the hero\'s BandFigure idiom: absolute at the foot, edge to edge, under the words').toEqual(['absolute', 'inset-x-0', 'bottom-0', 'z-0', ...BAND.split(' ')])
    expect(BAND, 'taller than part 5e\'s: the loop is the show').toBe('h-[max(300px,52svh)] md:h-[max(340px,56svh)]')
    expect(count(out, /data-landing-closing-figure=""/), 'one band').toBe(1)
    const wrapper = /<div[^>]*data-landing-closing-canvas=""[^>]*>/.exec(figure)![0]
    expect(classesOf(wrapper), 'the matrix fills the band; the hero\'s top fade on it').toEqual(['relative', 'h-full', 'w-full', 'landing-band-fade'])
    expect(count(out, /landing-band-fade/), 'one faded element').toBe(1)
    expect(out, 'nothing of part 5b\'s corners: no two-column grid, no message or form column').not.toMatch(/data-landing-closing-(?:message|form|layer)=|grid-cols|justify-self-end/)
  })

  it('the padding under the words is the band less 64 px: the words run at most into the band\'s faded top', () => {
    expect(RESERVE_LIFT).toBe(64)
    expect(RESERVE).toBe(`pb-[calc(max(300px,52svh)_-_${RESERVE_LIFT}px)] md:pb-[calc(max(340px,56svh)_-_${RESERVE_LIFT}px)]`)
    // The band's two heights, read from BAND, are the padding's two bases.
    expect([...BAND.matchAll(/max\(\d+px,\d+svh\)/g)].map((m) => m[0])).toEqual([...RESERVE.matchAll(/max\(\d+px,\d+svh\)/g)].map((m) => m[0]))
  })
})

describe('the words: at the content edge — the house message, lit; then one row: the door and the waitlist line', () => {
  it.each(['en', 'tr'] as const)('%s: the words are a block LEFT at the content edge; the h2 is landing.lede, lit on view, at the who section\'s display size', async (locale) => {
    const out = await render(locale)
    const lede = msg(locale, 'landing.lede')
    expect(count(out, /<h2\b/)).toBe(1)
    expect(count(out, /<h1\b/)).toBe(0)
    const block = wordsBlock(out)
    expect(classesOf(openTag(block)), 'the page\'s content column, from the top').toEqual(WORDS.split(' '))
    expect(WORDS).toBe('relative z-10 mx-auto w-full max-w-7xl px-6 pt-[max(3rem,12svh)]')
    for (const c of ['text-center', 'items-center', 'flex', 'max-w-3xl']) expect(classesOf(openTag(block)), `nothing centred: the hero's grammar, words at one edge (${c})`).not.toContain(c)
    const h2 = subtree(block, /<h2\b[^>]*>/, 'h2')
    expect(openTag(h2)).toContain('id="landing-closing"')
    expect(openTag(h2)).toContain(`font-size:${closingTitleSize(lede)}`)
    expect(classesOf(openTag(h2))).toEqual(expect.arrayContaining(['m-0', 'max-w-[24ch]', 'text-balance']))
    expect(classesOf(openTag(h2)), 'left, as the block').not.toContain('text-center')
    expect(textOf(/<span class="sr-only">([\s\S]*?)<\/span>/.exec(h2)![1]!), 'its accessible name is the lede exactly').toBe(lede)
    expect(h2, 'it waits for the reach: lit on view, not at load').toContain('<span class="landing-lit" aria-hidden="true" data-lit-on="view">')
    expect(count(h2, /<span class="inline-block whitespace-nowrap">/), 'one no-wrap group a word').toBe(lede.split(' ').length)
    expect(closingTitleSize(lede)).toBe(whoTitleSize(lede))
    expect(block, 'nothing is lit at render').not.toContain('data-lit=""')
    expect(children(block).map((t) => (/^<(\w+)/.exec(t)![1])), 'the h2, then the row — nothing else above the band').toEqual(['h2', 'div'])
  })

  it('the block is a <LitOnView> — the how and who sections\' reach, at 65 % of the screen, once', () => {
    const src = source('components', 'landing', 'closing.tsx')
    expect(src).toMatch(/<LitOnView className=\{WORDS\} data-landing-closing-words="">/)
    expect(src).toMatch(/import \{ LitOnView \} from '@\/components\/landing\/lit-on-view'/)
    expect(LIT_LINE).toBe(0.65)
    expect(LIT_ROOT_MARGIN).toBe('0px 0px -35% 0px')
  })

  it('closingTitleSize is whoTitleSize, the same formula', () => {
    for (const t of ['Transfer the AI commitment you won\'t use.', 'Kullanmayacağınız yapay zekâ taahhüdünü devredin.', 'a', 'Who it is for']) expect(closingTitleSize(t)).toBe(whoTitleSize(t))
  })

  it.each(['en', 'tr'] as const)('%s: ONE row under the h2 — the door, then the waitlist line beside it; nothing else in it', async (locale) => {
    const out = await render(locale)
    const block = wordsBlock(out)
    const row = rowOf(block)
    expect(row).not.toBe('')
    expect(classesOf(openTag(row))).toEqual(ROW.split(' '))
    expect(ROW, 'one line, wrapping on a phone; the door and the line centred on it').toBe('mt-8 flex flex-wrap items-center gap-x-8 gap-y-3')
    const kids = children(row)
    expect(kids, 'the door, then the line').toHaveLength(2)
    expect(kids[0]).toMatch(/^<a\b[^>]*data-landing-cta="request-access-outline"/)
    expect(kids[1]).toMatch(/^<p\b[^>]*data-join-waitlist=""/)
    expect(block.indexOf('<h2'), 'the h2, then the row').toBeLessThan(block.indexOf('data-landing-closing-row'))
  })

  it.each(['en', 'tr'] as const)('%s: ONE outline Request access — the stock Button over the locale Link, 44 px, the control radius — rising at 600 ms', async (locale) => {
    const out = await render(locale)
    expect(count(out, /data-landing-cta="request-access-outline"/)).toBe(1)
    expect(out).not.toMatch(/data-landing-cta="request-access"/)
    const a = /<a\b[^>]*data-landing-cta="request-access-outline"[^>]*>/.exec(out)![0]
    expect(a).toContain(`href="${routes.auth.signup}"`)
    expect(a).toContain('data-slot="button"')
    expect(a).toContain('data-variant="outline"')
    expect(a).toContain('data-size="lg"')
    expect(classesOf(a)).toEqual(expect.arrayContaining(['landing-rise', 'h-11', 'rounded-lg', 'px-4']))
    expect(classesOf(a), 'the row carries the space above it').not.toContain('mt-8')
    expect(a).toContain('style="--enter-delay:600ms"')
    expect(textOf(subtree(out, /<a\b[^>]*data-landing-cta="request-access-outline"[^>]*>/, 'a'))).toBe(msg(locale, 'landing.requestAccess'))
    expect(out, 'the page\'s one filled button is the hero\'s').not.toMatch(/data-variant="default"/)
  })

  it.each(['en', 'tr'] as const)('%s: the waitlist line beside the door — "Not ready for an account?" and the link to the waitlist — rising at 750 ms', async (locale) => {
    const out = await render(locale)
    const p = subtree(out, /<p class="landing-rise m-0 text-footnote\/5 text-muted-foreground" style="--enter-delay:750ms" data-join-waitlist="">/, 'p')
    expect(p).not.toBe('')
    expect(textOf(p).startsWith(msg(locale, 'landing.notReady'))).toBe(true)
    const a = /<a\b[^>]*data-landing-link="waitlist"[^>]*>/.exec(p)![0]
    expect(a).toContain(`href="${routes.joinWaitlist().replace(/&/g, '&amp;')}"`)
    expect(classesOf(a), '44 px tall: it centres on the door\'s line').toEqual(expect.arrayContaining(['inline-flex', 'min-h-11', 'items-center', 'text-footnote']))
    expect(textOf(subtree(p, /<a\b[^>]*>/, 'a'))).toContain(msg(locale, 'landing.joinWaitlist'))
    expect(count(out, /data-landing-link=/), 'the waitlist link is the section\'s one link name').toBe(1)
    const block = wordsBlock(out)
    expect(block.indexOf('data-landing-cta="request-access-outline"'), 'the door, then the line').toBeLessThan(block.indexOf('data-join-waitlist'))
    expect(RISE).toEqual({ door: { '--enter-delay': '600ms' }, line: { '--enter-delay': '750ms' } })
    expect(count(block, /class="[^"]*\blanding-rise\b/), 'two parts rise: the door, the line').toBe(2)
  })
})

describe('the prices row is gone (the founder, 17 Oct 2026: "remove that")', () => {
  it.each(['en', 'tr'] as const)('%s: no form, no prices row, no field, no prices words', async (locale) => {
    const out = await render(locale)
    expect(out).not.toMatch(/<form\b|<input\b|<label\b|data-landing-closing-prices|data-prices-subscribe|type="submit"/)
    for (const key of ['sentence', 'emailLabel', 'submit', 'note']) expect(textOf(out), key).not.toContain(msg(locale, `landing.closing.prices.${key}`))
    const closing = source('components', 'landing', 'closing.tsx')
    expect(closing).not.toMatch(/PricesSubscribe|prices-subscribe|PRICES_ROW|getLocale|'auth'|'common'/)
    expect(source('components', 'landing', 'closing-scene.tsx'), 'the scene takes no prices').not.toMatch(/\bprices\b/)
    // The form's file stays for its two link pages and a later entry point (CONNECT LIST row 34).
    expect(existsSync(join(ROOT, 'components', 'landing', 'prices-subscribe.tsx'))).toBe(true)
  })
})

describe('the matrix: the house canvas, mounted in the browser only', () => {
  it.each([
    ['from md', {}],
    ['on a phone', { md: false }],
    ['under reduced motion', { reduce: true }],
  ] as const)('%s: the wrapper is there and empty on the server — no canvas, no role, no chart, no picture outside <noscript>', async (_name, tree) => {
    const out = await render('en', tree)
    const figure = band(out)
    expect(figure).not.toBe('')
    expect(figure).toContain('<div class="relative h-full w-full landing-band-fade" data-landing-closing-canvas=""></div>')
    const live = withScript(out)
    expect(count(live, /<canvas\b/), 'the canvas mounts on the reach, in the browser').toBe(0)
    expect(live, 'a decoration: the landing\'s one chart is the hero\'s').not.toMatch(/role="img"|data-chart|data-landing-figure|<svg\b|<img\b|data-state-chip/)
    const wrapper = /<div[^>]*data-landing-closing-canvas=""[^>]*>/.exec(figure)![0]
    expect(wrapper, 'the wrapper is plain: no role, no name').not.toMatch(/role=|aria-label/)
  })

  it('closing-scene.tsx draws the house matrix — a plain import, no catalog file, no dynamic chunk — and hands it reduced motion', () => {
    const src = source('components', 'landing', 'closing-scene.tsx')
    expect(src).toMatch(/^'use client'/)
    expect(src).toContain("import { ClosingMatrix } from '@/components/landing/closing-matrix'")
    expect(src).toContain('<ClosingMatrix still={still} />')
    expect(src).not.toMatch(/pixel-flow-field|PixelFlowField|next\/dynamic|@\/components\/ui\/(?!marquee-utils\/use-media-query)/)
  })

  it('without JavaScript: the lockup itself, an <img> with its width and height, contained in the band\'s box, outside the fade', async () => {
    const out = await render()
    const figure = band(out)
    const ns = /<noscript>([\s\S]*?)<\/noscript>/.exec(figure)
    expect(ns, 'inside the band').not.toBeNull()
    const img = /<img\b[^>]*>/.exec(ns![1]!)![0]
    expect(img).toContain(`src="${matrix.LOCKUP_SRC}"`)
    expect(img).toContain('alt=""')
    expect(img).toContain(`width="${matrix.LOCKUP_SIZE.width}"`)
    expect(img).toContain(`height="${matrix.LOCKUP_SIZE.height}"`)
    expect(img).toContain('data-landing-closing-lockup=""')
    expect(classesOf(img)).toEqual(LOCKUP.split(' '))
    expect(LOCKUP).toBe('absolute inset-0 size-full object-contain')
    expect(count(out, /<img\b/), 'the one picture, inside <noscript>').toBe(1)
    const wrapper = subtree(figure, /<div[^>]*data-landing-closing-canvas=""[^>]*>/)
    expect(wrapper, 'not under the fade').not.toContain('<noscript>')
    expect(out, 'nothing of part 5d\'s three fills').not.toMatch(/data-landing-closing-bars/)
  })
})

describe('the budgets landing.spec (f) holds', () => {
  it('the prose: "Not ready for an account?" — five words in English, nothing else', async () => {
    const out = await render()
    expect(prose(out)).toBe(msg('en', 'landing.notReady'))
    expect(words(prose(out))).toBe(5)
    expect(words(prose(out))).toBeLessThanOrEqual(30)
    expect(prose(await render('tr'))).toBe(msg('tr', 'landing.notReady'))
  })

  it.each(['en', 'tr'] as const)('%s: exactly one button (the door); no form; no chip; no digit outside data; no hue and no edge class of ours', async (locale) => {
    const out = await render(locale)
    expect(count(out, /data-slot="button"/), 'one button, the door').toBe(1)
    expect(count(out, /<button\b/)).toBe(0)
    expect(count(out, /<form\b/)).toBe(0)
    expect(out).not.toMatch(/data-state-chip|data-landing-state=|data-landing-step=/)
    expect(strayDigits(markup(out)), locale).toEqual([])
    expect(out, 'no direction ink and no red token in the markup').not.toMatch(/--up\b|--down\b|--destructive/)
    const ours = [...markup(out).matchAll(/<[a-z]+\b([^>]*)>/g)].map((m) => m[1]!).filter((a) => !/data-slot=/.test(a))
    const tokens = ours.flatMap((a) => classesOf(a))
    expect(tokens.filter((t) => EDGE.test(utility(t))), 'no border, ring, outline, shadow or underline of ours').toEqual([])
    expect(tokens.filter((t) => HUE.test(utility(t))), 'no hue class').toEqual([])
  })
})

describe('the entrance (app/globals.css), the band\'s fade, and what was retired', () => {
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

  it('the band\'s top fade is the hero\'s, untouched; no closing lift', () => {
    const hero = /\n\.landing-band-fade \{\s*-webkit-mask-image: linear-gradient\(to bottom, transparent 0%, black 30%\);\s*mask-image: linear-gradient\(to bottom, transparent 0%, black 30%\);\s*\}/
    expect(css, 'the hero\'s rule, untouched').toMatch(hero)
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(rules).not.toMatch(/\[data-landing-section="closing"\] \.landing-band-fade/)
    expect(rules).not.toMatch(/--landing-lift/)
  })

  it('part 5e\'s catalog field is retired: the file, its install test and its props file deleted; nothing imports it', () => {
    expect(readdirSync(join(ROOT, 'components', 'ui')), 'the catalog file').not.toContain('pixel-flow-field.tsx')
    expect(readdirSync(join(ROOT, 'tests', 'unit', 'landing'))).not.toContain('pixel-flow-field-install.test.ts')
    expect(readdirSync(join(ROOT, 'lib', 'landing'))).not.toContain('closing-field.ts')
    expect(readFileSync(join(ROOT, 'tests', 'perimeter', 'inv-09-gates.test.ts'), 'utf8'), 'its fence row is gone').not.toContain('pixel-flow-field')
  })

  it('the candle-to-mark machinery stays deleted, and nothing in the closing imports the hero\'s chart, a catalog file, motion, or reads the scroll', () => {
    expect(readdirSync(join(ROOT, 'components', 'landing'))).not.toContain('closing-mark.tsx')
    const lib = readdirSync(join(ROOT, 'lib', 'landing'))
    expect(lib).not.toContain('mark-geometry.ts')
    expect(lib).not.toContain('closing-clock.ts')
    const tests = readdirSync(join(ROOT, 'tests', 'unit', 'landing'))
    expect(tests).not.toContain('mark-geometry.test.ts')
    expect(tests).not.toContain('closing-clock.test.ts')
    expect(readdirSync(join(ROOT, 'components', 'landing')), 'the track hook is deleted').not.toContain('use-track-progress.ts')
    const files = [
      join('components', 'landing', 'closing.tsx'),
      join('components', 'landing', 'closing-scene.tsx'),
      join('components', 'landing', 'closing-matrix.tsx'),
      join('lib', 'landing', 'closing-matrix.ts'),
    ]
    for (const f of files) {
      const src = source(f)
      expect(src, f).not.toMatch(/mark-geometry|closing-clock|closing-mark|closing-field|chart-geometry|index-chart|CHART_INKS|\bvalues\b/)
      expect(src, f).not.toMatch(/addEventListener\(\s*'scroll'|scrollY|use-track-progress|useTrackProgress|\bsticky\b|220svh/)
      expect(src, f).not.toMatch(/from 'motion|from 'framer-motion|pixel-flow-field/)
    }
    expect(source('app', '[locale]', 'page.tsx'), 'the page hands the closing nothing').toMatch(/<Closing \/>/)
  })
})
