/* "What we never do" (components/landing/never-band.tsx; REBUILT in Round 4 · landing part 4, lane L4-NEVER, 17 Oct 2026 —
   docs/ui-rules.md §5 "Round 4 · landing part 4 records"). Rendered to static markup with the async server component
   awaited by the house helper (tests/unit/components/account/render.ts) and the REAL messages through next-intl's
   `createTranslator`, as tests/unit/landing/who-for.test.ts does; the locale Link is a plain anchor here.

   Held:
     · THE SECTION: `id="never"`, `data-landing-section="never"`, `aria-labelledby="landing-never"`, the page's second
       DARK ISLAND — `data-theme="dark"` on the stage ground and ink of the how island (the same object as how-scene.tsx
       `GROUND`) — with straight edges: no ellipse, no clip-path, no inverted `bg-foreground` band; a <noscript> rule that
       shows every letter and the door without JavaScript;
     · ONE <LitOnView> (`data-landing-never-lit`) holding the h2, the four lines and the door;
     · THE H2 is `neverDo.title` as <LitLetters trigger="view">, at the how section's display size
       (`neverTitleSize` === how-scene.tsx `howTitleSize`);
     · THE FOUR LINES in the order money → keys → consent → price, each a <LitLetters as="p" trigger="view"> at
       `NEVER_LINE_SIZE` (=== who-for.tsx `WHO_NAME_SIZE`), weight 500, leading 1.15, its run offset 0 / 350 / 700 /
       1050 ms in `--lit-offset`, the sentence word for word in both locales;
     · THE DOOR: one outline anchor (how-scene.tsx's `Door`), to the method page's fees, `data-landing-link="fees"`,
       never `data-landing-cta`, rising in at 1300 ms;
     · THE BUDGETS of landing.spec (f): one button, the four lines the only prose (29 words in English, at most 30), no
       digit, no chip, no chart, no control but the door;
     · <LitLetters> without `offsetMs` and `lineHeight` draws what it always drew (the hero's h1, the how h2); the CSS
       adds `--lit-offset` (0 ms when unset) to every letter's delay, inside the motion block only. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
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

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
}))

const { NeverBand, NEVER_LINES, NEVER_LINE_SIZE, NEVER_DOOR_DELAY_MS, neverTitleSize } = await import('@/components/landing/never-band')
const { LitLetters, litSize } = await import('@/components/landing/lit-letters')
const { howTitleSize } = await import('@/components/landing/how-scene')
const { WHO_NAME_SIZE } = await import('@/components/landing/who-for')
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

/** The text a reader of `html` meets as PROSE, as landing.spec (f) counts it: not inside a heading, a link, an
 *  aria-hidden subtree, data, <noscript> or <style>. */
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
    const not = /^(h[1-6]|a|button|summary|noscript|style|script)$/.test(tag!) || /aria-hidden="true"|data-landing-data/.test(attrs!)
    skip.push(skip[skip.length - 1]! || not)
  }
  return out.replace(/\s+/g, ' ').trim()
}
const words = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
const textOf = (html: string) => decode(html.replace(/<[^>]*>/g, ''))
/** What assistive technology reads: no aria-hidden subtree, no style or noscript. */
function accessibleText(html: string): string {
  const hidden: boolean[] = [false]
  let out = ''
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, close, tag, attrs, self, text] = m
    if (text !== undefined) {
      if (!hidden[hidden.length - 1]) out += decode(text)
      continue
    }
    if (close) {
      if (hidden.length > 1) hidden.pop()
      continue
    }
    if (self || VOID.has(tag!.toLowerCase())) continue
    hidden.push(hidden[hidden.length - 1]! || /aria-hidden="true"/.test(attrs!) || tag === 'style' || tag === 'noscript')
  }
  return out.replace(/\s+/g, ' ').trim()
}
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
const openTag = (html: string) => /^<[a-z0-9]+[^>]*>/.exec(html)?.[0] ?? ''
const classesOf = (tag: string) => (/class="([^"]*)"/.exec(tag)?.[1] ?? '').split(/\s+/).filter(Boolean)
const count = (html: string, re: RegExp) => [...html.matchAll(new RegExp(re.source, 'g'))].length
const anchors = (html: string) => [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0])
const EDGE = /^(?:border(?:-|$)|ring(?:-|$)|inset-ring|outline(?:-|$)|shadow(?:-|$)|inset-shadow|drop-shadow|underline|decoration-|line-through)/
const utility = (token: string) => token.split(':').pop()!.replace(/^!/, '')
/** The letters a <LitLetters> draws for `text`: every character but the spaces. */
const letterCount = (text: string) => Array.from(text.replace(/ /g, '')).length

/* ── the renders ──────────────────────────────────────────────────────────────────────────── */

const rendered = new Map<Locale, string>()
const html = (locale: Locale = 'en') => rendered.get(locale)!
const lit = (locale: Locale = 'en') => subtree(html(locale), /<div[^>]*data-landing-never-lit=""[^>]*>/)
const line = (key: string, locale: Locale = 'en') => subtree(html(locale), new RegExp(`<li data-landing-never-line="${key}">`), 'li')
const door = (locale: Locale = 'en') => subtree(html(locale), /<div[^>]*data-landing-never-door=""[^>]*>/)

beforeAll(async () => {
  for (const locale of ['en', 'tr'] as const) rendered.set(locale, await renderServer(h(NeverBand as never, { locale })))
})

const KEYS = ['money', 'keys', 'consent', 'price'] as const
const ISLAND_SOURCE = "{ backgroundColor: 'var(--landing-stage-0)', color: 'var(--landing-stage-1)' }"

describe('the section: the page\'s second dark island', () => {
  it('is "never": its id, its name, data-theme="dark" on the stage ground and ink, straight edges', () => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html(locale)
      expect(openTag(out)).toBe(
        '<section id="never" data-landing-section="never" aria-labelledby="landing-never" data-theme="dark" class="mt-24 w-full md:mt-32" style="background-color:var(--landing-stage-0);color:var(--landing-stage-1)">',
      )
      expect(out.endsWith('</section>')).toBe(true)
      expect(count(out, /data-theme=/), 'one stamp, the section\'s').toBe(1)
      expect(out, 'no ellipse, no clip-path, no inverted band').not.toMatch(/ellipse|clip-path|\bbg-foreground\b|\btext-background\b|-z-10/)
    }
  })

  it('its ground is the how island\'s: the same stage ground and ink object as how-scene.tsx GROUND', () => {
    const how = readFileSync(join(ROOT, 'components', 'landing', 'how-scene.tsx'), 'utf8')
    const never = readFileSync(join(ROOT, 'components', 'landing', 'never-band.tsx'), 'utf8')
    expect(how).toContain(`const GROUND: CSSProperties = ${ISLAND_SOURCE}`)
    expect(never).toContain(`const ISLAND: CSSProperties = ${ISLAND_SOURCE}`)
  })

  it('without JavaScript nothing stays hidden: the <noscript> rule shows every letter and the door', () => {
    expect(html()).toContain(
      '<noscript><style>[data-landing-section=never] .landing-lit>span>span,[data-landing-section=never] .landing-rise{opacity:1!important;animation:none!important}</style></noscript>',
    )
  })

  it('ONE <LitOnView> holds the h2, the four lines and the door, on the 7xl measure', () => {
    const out = html()
    expect(count(out, /data-landing-never-lit=""/)).toBe(1)
    const block = lit()
    expect(openTag(block)).toBe('<div class="mx-auto w-full max-w-7xl px-6 py-28 md:py-36" data-landing-never-lit="">')
    expect(out.endsWith(`${block}</section>`), 'the block is the section\'s last child, after the noscript').toBe(true)
    expect(block).toMatch(/<h2\b/)
    expect(count(block, /data-landing-never-line="/)).toBe(4)
    expect(block).toContain('data-landing-never-door=""')
  })
})

describe('the h2: letter-lit, at the how section\'s display size', () => {
  it.each(['en', 'tr'] as const)('%s: neverDo.title, named exactly, its letters waiting for the view', (locale) => {
    const title = msg(locale, 'landing.neverDo.title')
    const out = html(locale)
    expect(count(out, /<h2\b/)).toBe(1)
    expect(count(out, /<h1\b/)).toBe(0)
    const h2 = subtree(out, /<h2\b[^>]*>/, 'h2')
    expect(openTag(h2)).toBe(`<h2 id="landing-never" class="font-light tracking-tight text-foreground m-0 mb-12 md:mb-16" style="font-size:${neverTitleSize(title)};line-height:1.04">`)
    expect(accessibleText(h2)).toBe(title)
    expect(h2).toContain(`<span class="sr-only">${title}</span>`)
    expect(h2).toContain('<span class="landing-lit" aria-hidden="true" data-lit-on="view">')
    expect(count(h2, /--lit-delay:/)).toBe(letterCount(title))
    expect(h2, 'the title starts with the trigger').not.toContain('--lit-offset')
  })

  it('neverTitleSize is howTitleSize, the same formula, in both locales', () => {
    for (const locale of ['en', 'tr'] as const) {
      const title = msg(locale, 'landing.neverDo.title')
      expect(neverTitleSize(title)).toBe(howTitleSize(title))
    }
    expect(neverTitleSize('What we never do')).toBe('min(clamp(2.25rem, 0.5rem + 4vw, 4.5rem), calc((100vw - 2rem) / 2.5))')
  })
})

describe('the four lines: a litany, lit one after the other', () => {
  it('in the order money → keys → consent → price, each run later than the last', () => {
    expect(NEVER_LINES.map((x) => x.key)).toEqual([...KEYS])
    expect(NEVER_LINES.map((x) => x.offsetMs)).toEqual([0, 350, 700, 1050])
    expect(NEVER_DOOR_DELAY_MS).toBe(1300)
    for (const locale of ['en', 'tr'] as const) {
      expect([...html(locale).matchAll(/data-landing-never-line="([a-z]+)"/g)].map((m) => m[1])).toEqual([...KEYS])
      expect([...html(locale).matchAll(/--lit-offset:(\d+)ms/g)].map((m) => Number(m[1])), 'one offset a line, none on the h2').toEqual([0, 350, 700, 1050])
    }
    expect(openTag(subtree(html(), /<ul\b[^>]*>/, 'ul'))).toBe('<ul role="list" class="m-0 flex list-none flex-col gap-6 p-0 md:gap-8">')
  })

  it.each(KEYS.map((k, i) => [k, i] as const))('%s: one lit line at the landing\'s line size, weight 500, the sentence word for word', (key, i) => {
    for (const locale of ['en', 'tr'] as const) {
      const text = msg(locale, `landing.neverDo.${key}`)
      const li = line(key, locale)
      expect(li, 'drawn').not.toBe('')
      expect(count(li, /<p\b/), 'one line').toBe(1)
      const p = subtree(li, /<p\b[^>]*>/, 'p')
      expect(li).toBe(`<li data-landing-never-line="${key}">${p}</li>`)
      expect(openTag(p)).toBe(
        `<p class="tracking-tight text-foreground m-0 max-w-[26ch] font-medium" style="font-size:${NEVER_LINE_SIZE};line-height:1.15;--lit-offset:${NEVER_LINES[i]!.offsetMs}ms">`,
      )
      expect(classesOf(openTag(p)), 'weight 500, not the display line\'s 300').not.toContain('font-light')
      expect(accessibleText(p), 'named by the sentence exactly').toBe(text)
      expect(textOf(subtree(p, /<span class="sr-only">/, 'span'))).toBe(text)
      expect(p).toContain('<span class="landing-lit" aria-hidden="true" data-lit-on="view">')
      expect(count(p, /--lit-delay:/), 'one span a letter').toBe(letterCount(text))
    }
  })

  it('NEVER_LINE_SIZE is WHO_NAME_SIZE: the landing\'s line size, one named deviation', () => {
    expect(NEVER_LINE_SIZE).toBe(WHO_NAME_SIZE)
    expect(NEVER_LINE_SIZE).toBe('clamp(1.75rem, 1.15rem + 1.9vw, 2.5rem)')
  })
})

describe('the door: the landing\'s outline Button, to the fees', () => {
  it.each(['en', 'tr'] as const)('%s: one outline anchor, 44 px, the control radius, through routes, never a request-access door', (locale) => {
    const out = html(locale)
    expect(anchors(out)).toHaveLength(1)
    const wrap = door(locale)
    expect(openTag(wrap)).toBe(`<div data-landing-never-door="" class="landing-rise mt-12" style="--enter-delay:${NEVER_DOOR_DELAY_MS}ms">`)
    const a = anchors(wrap)[0]!
    expect(a).toContain(`href="${routes.method}#fees"`)
    expect(/href="([^"]*)"/.exec(a)![1]!.endsWith('/method#fees')).toBe(true)
    expect(a).toContain('data-landing-link="fees"')
    expect(a).toContain('data-slot="button"')
    expect(a).toContain('data-variant="outline"')
    expect(a).toContain('data-size="lg"')
    expect(a, 'the page keeps two request-access doors').not.toContain('data-landing-cta')
    expect(classesOf(a)).toEqual(expect.arrayContaining(['h-11', 'w-fit', 'rounded-lg', 'px-4']))
    expect(textOf(subtree(wrap, /<a\b[^>]*>/, 'a'))).toBe(msg(locale, 'landing.neverDo.fees'))
    expect(lit(locale).indexOf('data-landing-never-door'), 'after the four lines').toBeGreaterThan(lit(locale).lastIndexOf('data-landing-never-line'))
  })
})

describe('the budgets landing.spec (f) holds', () => {
  it('the prose is the four sentences and nothing else: 29 words in English, at most 30', () => {
    const lines = KEYS.map((k) => msg('en', `landing.neverDo.${k}`))
    expect(prose(html())).toBe(lines.join(' '))
    expect(words(prose(html()))).toBe(29)
    expect(words(prose(html()))).toBeLessThanOrEqual(30)
    expect(prose(html('tr'))).toBe(KEYS.map((k) => msg('tr', `landing.neverDo.${k}`)).join(' '))
  })

  it('one button, outline; no other control, no chip, no chart, no digit, no edge outside the stock Button', () => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html(locale)
      expect(count(out, /data-slot="button"/), 'BUTTONS default in landing.spec (f)').toBe(1)
      expect(out, 'the page\'s one filled button is the hero\'s').not.toMatch(/data-variant="default"/)
      expect(out).not.toMatch(/<(button|input|select|textarea|details|summary)\b|tabindex=|data-landing-cta=|data-state-chip|data-chart|<canvas\b|<svg\b|<img\b/)
      expect(strayDigits(out), locale).toEqual([])
      const withoutDoor = out.replace(/<a\b[^>]*>/g, '')
      const tokens = [...withoutDoor.matchAll(/\sclass="([^"]*)"/g)].flatMap((m) => m[1]!.split(/\s+/).filter(Boolean))
      expect(tokens.filter((t) => EDGE.test(utility(t))), 'no border, ring, outline, shadow or underline').toEqual([])
    }
  })

  it('reads in Turkish: the Turkish title, sentences and door', () => {
    const text = accessibleText(html('tr'))
    for (const key of ['title', ...KEYS, 'fees']) expect(text).toContain(msg('tr', `landing.neverDo.${key}`))
  })
})

describe('<LitLetters> (lit-letters.tsx): the litany\'s two props, and nothing changed without them', () => {
  const title = 'Liquidity for committed AI capacity'

  it('without offsetMs and lineHeight: the h1 as it always was — no custom property, leading 1.04', () => {
    const out = renderToStaticMarkup(h(LitLetters, { text: title }))
    expect(openTag(out)).toBe(`<h1 class="font-light tracking-tight text-foreground" style="font-size:${litSize(title)};line-height:1.04">`)
    expect(out).not.toContain('--lit-offset')
    const h2 = renderToStaticMarkup(h(LitLetters, { text: title, as: 'h2', id: 'x', trigger: 'view', size: '3rem', className: 'm-0' }))
    expect(openTag(h2)).toBe('<h2 id="x" class="font-light tracking-tight text-foreground m-0" style="font-size:3rem;line-height:1.04">')
    expect(h2).not.toContain('--lit-offset')
  })

  it('with them: --lit-offset on the root (0 ms included), the leading given, a <p> when asked', () => {
    const p = renderToStaticMarkup(h(LitLetters, { text: title, as: 'p', trigger: 'view', size: '2rem', lineHeight: 1.15, offsetMs: 0 }))
    expect(openTag(p)).toBe('<p class="font-light tracking-tight text-foreground" style="font-size:2rem;line-height:1.15;--lit-offset:0ms">')
    const later = renderToStaticMarkup(h(LitLetters, { text: title, as: 'p', trigger: 'view', size: '2rem', offsetMs: 700 }))
    expect(openTag(later)).toBe('<p class="font-light tracking-tight text-foreground" style="font-size:2rem;line-height:1.04;--lit-offset:700ms">')
    expect(count(later, /--lit-offset/), 'written once, on the root; the letters inherit it').toBe(1)
  })
})

describe('the CSS (app/globals.css)', () => {
  const css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')
  const start = css.indexOf('@media (prefers-reduced-motion: no-preference) {')
  const block = css.slice(start, css.indexOf('\n}\n', start) + 2)
  const flat = (s: string) => s.replace(/\s+/g, ' ')

  it('every letter\'s delay is its run\'s offset (0 ms when unset) plus its own place, only under no-preference', () => {
    expect(flat(block)).toContain(
      '.landing-lit:not([data-lit-on="view"]) > span > span, .landing-lit[data-lit] > span > span { animation: landing-lit 0.5s cubic-bezier(.55, .085, .68, .53) both; animation-delay: calc(var(--lit-offset, 0ms) + var(--lit-delay)); }',
    )
    expect(css, 'the old delay is gone').not.toMatch(/animation-delay: var\(--lit-delay\);/)
  })

  it('the door waits unlit and rises on landing-enter once the block is lit — inside the motion block, nowhere else', () => {
    const b = flat(block)
    expect(b).toContain('[data-landing-section="never"] [data-landing-never-lit]:not([data-lit]) .landing-rise { opacity: 0; }')
    expect(b).toContain(
      '[data-landing-section="never"] [data-landing-never-lit][data-lit] .landing-rise { animation: landing-enter 0.6s cubic-bezier(.2, .7, .2, 1) both; animation-delay: var(--enter-delay, 0ms); }',
    )
    const outside = css.slice(0, start) + css.slice(start + block.length)
    expect(outside).not.toMatch(/data-landing-section="never"|data-landing-never/)
  })
})
