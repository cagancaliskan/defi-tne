/* "Who it is for" (components/landing/who-for.tsx; rebuilt in Round 4 · landing part 3, lane L3-WHO, 17 Oct 2026).
   Rendered to static markup — `createElement`, not JSX — with the async server components awaited by the house helper
   (tests/unit/components/account/render.ts) and the REAL messages through next-intl's `createTranslator`, as
   tests/unit/landing/who-frames.test.ts does; the locale Link is a plain anchor here, as in how-scene.test.ts.

   Held:
     · THE SECTION: `id="who"`, `data-landing-section="who"`, `aria-labelledby="landing-who"`, the first LIGHT section
       after the dark island — no `data-theme` and no fixed colour anywhere in it (theme tokens only); `w-full px-6`,
       `pt-24 md:pt-32`, `pb-8`; a <noscript> rule that shows everything without JavaScript;
     · THE H2 is `who.title` at the how section's display size (`whoTitleSize` === how-scene.tsx `howTitleSize`), not
       letter-lit, rising in on its own <LitOnView>;
     · THREE ROWS in the founder's order — people, teams, providers — each a <LitOnView> carrying `data-landing-reader`,
       on the how section's columns from `md` (words left, the screen right, never alternating); each with ONE h3 (its
       name at `WHO_NAME_SIZE`, weight 500), its line (`text-headline` muted), ONE door (the house <InlineLink>, its
       44 px target, its href and `data-landing-link` unchanged), and its screen panel — `aria-hidden`, `inert`, one
       `bg-muted` fill and no edge, nothing to press inside, a bar with the screen's product name and ONE "Sample";
     · THE ENTRANCE: the words and the screen are `.landing-rise`, the screen 150 ms after; app/globals.css holds the
       rule inside `prefers-reduced-motion: no-preference` (so under reduced motion nothing is hidden or moved);
     · THE BUDGETS of landing.spec (f): at most 30 words of prose in English (the three lines are the only prose), no
       button, no chip, no CTA, no chart; every digit inside `[data-landing-data]`;
     · Turkish renders the Turkish names and lines. */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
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

const { WhoFor, WHO_NAME_SIZE, whoTitleSize } = await import('@/components/landing/who-for')
const { howTitleSize } = await import('@/components/landing/how-scene')
const { WHO_FRAMES } = await import('@/components/landing/how-frames/parts')
const { routes } = await import('@/lib/routes')

/* ── a small reader for static markup (how-scene.test.ts's) ───────────────────────────────── */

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
const utility = (token: string) => token.split(':').pop()!.replace(/^!/, '')

/* ── the renders ──────────────────────────────────────────────────────────────────────────── */

const rendered = new Map<Locale, string>()
const html = (locale: Locale = 'en') => rendered.get(locale)!
const row = (key: string, locale: Locale = 'en') => subtree(html(locale), new RegExp(`<div[^>]*data-landing-reader="${key}"[^>]*>`))

beforeAll(async () => {
  for (const locale of ['en', 'tr'] as const) rendered.set(locale, await renderServer(h(WhoFor as never, { locale })))
})

const LINKS = {
  people: { href: routes.auth.signup, data: 'signup', screen: 'auth.signup.title' },
  teams: { href: '#how', data: 'how', screen: 'market-common.views.label' },
  providers: { href: routes.forProviders(), data: 'provider', screen: 'provider.inbox.title' },
} as const

describe('the section', () => {
  it('is "who": its id, its name, the first light section — no data-theme, no fixed colour, theme tokens only', () => {
    const out = html()
    const section = openTag(out)
    expect(section).toMatch(/^<section id="who" data-landing-section="who" aria-labelledby="landing-who" class="w-full px-6 pt-24 pb-8 md:pt-32">$/)
    expect(out, 'the page\'s own theme: never a stamped one').not.toMatch(/data-theme=/)
    expect(out, 'no fixed colour: no stage ink, no hex, no rgb, no palette hue').not.toMatch(/--landing-stage|#[0-9a-f]{3,8}\b|rgb\(|oklch\(|\b(?:bg|text)-(?:white|black|zinc|gray|neutral|slate|stone)\b/i)
    expect(out.endsWith('</section>')).toBe(true)
  })

  it('without JavaScript nothing stays hidden: the <noscript> rule shows every rising part', () => {
    expect(html()).toContain('<noscript><style>[data-landing-section=who] .landing-rise{opacity:1!important;animation:none!important}</style></noscript>')
  })

  it('the h2 is who.title at the how section\'s display size, not letter-lit, rising in on its own trigger', () => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html(locale)
      const title = msg(locale, 'landing.who.title')
      expect(count(out, /<h2\b/)).toBe(1)
      expect(count(out, /<h1\b/)).toBe(0)
      const wrap = subtree(out, /<div[^>]*data-landing-who-title=""[^>]*>/)
      const h2 = subtree(wrap, /<h2\b[^>]*>/, 'h2')
      expect(openTag(h2)).toMatch(/^<h2 id="landing-who" class="landing-rise m-0 mb-12 font-light tracking-tight text-foreground md:mb-16"/)
      expect(textOf(h2)).toBe(title)
      expect(whoTitleSize(title), 'the how h2\'s size, the same formula').toBe(howTitleSize(title))
      expect(openTag(h2)).toContain(`font-size:${whoTitleSize(title)}`)
      expect(h2, 'no lit letters: their ink is the dark stage\'s').not.toMatch(/landing-lit|data-lit-on/)
    }
  })
})

describe('three readers, one grammar: words left, the product right', () => {
  it('three rows in the founder\'s order, each a <LitOnView> on the how section\'s columns', () => {
    const out = html()
    expect([...out.matchAll(/data-landing-reader="([a-z]+)"/g)].map((m) => m[1])).toEqual([...WHO_FRAMES])
    expect(openTag(subtree(out, /<ul\b[^>]*>/, 'ul'))).toBe('<ul role="list" class="m-0 flex list-none flex-col gap-16 p-0 md:gap-24">')
    for (const key of WHO_FRAMES) {
      expect(classesOf(openTag(row(key)))).toEqual(
        'grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:gap-12 xl:grid-cols-[minmax(0,1fr)_minmax(600px,720px)]'.split(' '),
      )
    }
  })

  it.each([...WHO_FRAMES])('%s: the words first (one h3, its line, ONE door), then its screen — never the other side', (key) => {
    for (const locale of ['en', 'tr'] as const) {
      const r = row(key, locale)
      const wordsAt = r.indexOf('data-landing-who-words=""')
      const screenAt = r.indexOf('data-landing-who-screen=')
      expect(wordsAt, 'a words block').toBeGreaterThan(0)
      expect(screenAt, 'the screen after the words').toBeGreaterThan(wordsAt)
      const words = subtree(r, /<div[^>]*data-landing-who-words=""[^>]*>/)
      expect(classesOf(openTag(words))).toEqual(['landing-rise', 'flex', 'min-w-0', 'flex-col', 'gap-5'])

      expect(count(words, /<h3\b/), 'one h3').toBe(1)
      const h3 = subtree(words, /<h3\b[^>]*>/, 'h3')
      expect(textOf(h3), 'its name, word for word').toBe(msg(locale, `landing.who.${key}.name`))
      expect(openTag(h3)).toBe(`<h3 class="m-0 max-w-[18ch] leading-[1.1] font-medium text-foreground" style="font-size:${WHO_NAME_SIZE}">`)

      expect(count(words, /<p\b/), 'one line').toBe(1)
      const p = subtree(words, /<p\b[^>]*>/, 'p')
      expect(p).toBe(`<p class="m-0 max-w-[36ch] text-headline text-muted-foreground">${msg(locale, `landing.who.${key}.line`).replace(/'/g, '&#x27;')}</p>`)

      const links = [...words.matchAll(/<a\b[^>]*>/g)].map((m) => m[0])
      expect(links, 'one door').toHaveLength(1)
      expect(links[0]).toContain(`href="${LINKS[key].href}"`)
      expect(links[0]).toContain(`data-landing-link="${LINKS[key].data}"`)
      expect(classesOf(links[0]!), 'the house link, a 44 px target on the anchor').toEqual(expect.arrayContaining(['inline-flex', 'min-h-11', 'items-center', 'font-medium']))
      expect(textOf(subtree(words, /<a\b[^>]*>/, 'a')), 'the words, a no-break space, the arrow').toBe(`${msg(locale, `landing.who.${key}.link`)}\u00a0→`)
      expect(words, 'the door on its own callout line').toMatch(/<div class="text-callout"><a\b/)
    }
  })

  it('"one-person" never breaks at its hyphen: the hyphenated word is one no-wrap group, the name unchanged', () => {
    const h3 = subtree(row('people'), /<h3\b[^>]*>/, 'h3')
    expect(h3).toContain('<span class="whitespace-nowrap">one-person</span>')
    expect(textOf(h3)).toBe(msg('en', 'landing.who.people.name'))
  })

  it.each([...WHO_FRAMES])('%s: its screen is a picture — aria-hidden, inert, one bg-muted fill, no edge, nothing to press', (key) => {
    for (const locale of ['en', 'tr'] as const) {
      const screen = subtree(row(key, locale), new RegExp(`<div[^>]*data-landing-who-screen="${key}"[^>]*>`))
      const open = openTag(screen)
      expect(open).toMatch(/aria-hidden="true"/)
      expect(open).toMatch(/\binert=""/)
      expect(open, 'it rises a beat after the words').toMatch(/style="--enter-delay:150ms"/)
      expect(classesOf(open)).toEqual(
        'grid min-w-0 grid-rows-[auto_1fr] overflow-hidden rounded-xl bg-muted text-foreground md:min-h-[min(26rem,calc(70svh_-_6rem))] landing-rise'.split(' '),
      )
      const tokens = [...screen.matchAll(/\sclass="([^"]*)"/g)].flatMap((m) => m[1]!.split(/\s+/).filter(Boolean))
      expect(tokens.filter((t) => EDGE.test(utility(t))), 'no border, ring, outline or shadow').toEqual([])
      expect(screen).not.toMatch(/<(a|button|input|select|textarea|details|summary)\b|data-slot=|tabindex=/)
      expect(screen).not.toMatch(/data-chart|<canvas\b|<svg\b|<img\b|role="img"|data-state-chip/)
      // The bar: the screen's product name at the left, the one "Sample" at the right.
      const bar = subtree(screen, /<div[^>]*data-landing-who-screen-bar=""[^>]*>/)
      expect(classesOf(openTag(bar))).toEqual('flex items-baseline justify-between gap-4 px-5 pt-4 text-footnote text-muted-foreground md:px-6 lg:px-8'.split(' '))
      expect(bar).toBe(
        `${openTag(bar)}<span class="min-w-0">${msg(locale, LINKS[key].screen)}</span><span data-landing-sample="" class="shrink-0">${msg(locale, 'landing.tiles.sample')}</span></div>`,
      )
      expect(count(screen, /data-landing-sample=""/), 'one "Sample" a panel').toBe(1)
      // The body takes the rest of the height and holds the reader's rebuilt screen.
      expect(screen).toContain(`<div class="grid min-w-0"><div data-landing-frame="${key}" aria-hidden="true"`)
    }
  })
})

describe('the budgets landing.spec (f) holds', () => {
  it('the prose is the three lines and nothing else: at most 30 words in English', () => {
    const lines = WHO_FRAMES.map((k) => msg('en', `landing.who.${k}.line`))
    expect(prose(html())).toBe(lines.join(' '))
    expect(words(prose(html()))).toBeLessThanOrEqual(30)
  })

  it('no button, no CTA, no chip, no chart; every digit inside [data-landing-data]', () => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html(locale)
      expect(out).not.toMatch(/<button\b|data-slot="button"|data-landing-cta=|data-state-chip|data-chart|<canvas\b/)
      expect(strayDigits(out), locale).toEqual([])
    }
  })

  it('the three screens add three "Sample" words, one a bar, and nothing else from the page\'s contract', () => {
    expect(count(html(), /data-landing-sample=""/)).toBe(3)
    expect(html()).not.toMatch(/data-landing-state=|data-landing-step=/)
  })

  it('reads in Turkish: the Turkish names, lines and doors', () => {
    const text = textOf(html('tr'))
    for (const key of WHO_FRAMES) {
      expect(text).toContain(msg('tr', `landing.who.${key}.name`))
      expect(text).toContain(msg('tr', `landing.who.${key}.line`))
      expect(text).toContain(msg('tr', `landing.who.${key}.link`))
    }
    expect(text).toContain(msg('tr', 'landing.who.title'))
  })
})

describe('the entrance (app/globals.css)', () => {
  const css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')

  it('the rows and the h2 rise on landing-enter once lit — only under prefers-reduced-motion: no-preference', () => {
    const start = css.indexOf('@media (prefers-reduced-motion: no-preference) {')
    const block = css.slice(start, css.indexOf('\n}\n', start) + 2)
    expect(block).toContain('.landing-enter {')
    expect(block).toMatch(
      /\[data-landing-section="who"\] :is\(\[data-landing-reader\], \[data-landing-who-title\]\):not\(\[data-lit\]\) \.landing-rise \{\s*opacity: 0;\s*\}/,
    )
    expect(block).toMatch(
      /\[data-landing-section="who"\] :is\(\[data-landing-reader\], \[data-landing-who-title\]\)\[data-lit\] \.landing-rise \{\s*animation: landing-enter 0\.6s cubic-bezier\(\.2, \.7, \.2, 1\) both;\s*animation-delay: var\(--enter-delay, 0ms\);\s*\}/,
    )
    expect(css.slice(0, start).includes('.landing-rise') || css.slice(start + block.length).includes('.landing-rise'), 'nowhere else').toBe(false)
  })

  it('the h3\'s size is the documented clamp (the landing\'s second inline size after FOCAL_SIZE)', () => {
    expect(WHO_NAME_SIZE).toBe('clamp(1.75rem, 1.15rem + 1.9vw, 2.5rem)')
  })
})
