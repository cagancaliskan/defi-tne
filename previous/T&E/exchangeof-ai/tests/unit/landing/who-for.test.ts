/* "Who it is for" (components/landing/who-for.tsx; rebuilt in Round 4 · landing part 3, lane L3-WHO, 17 Oct 2026;
   REDESIGNED in part 3b, lane L3B-WHO, 17 Oct 2026 — docs/ui-rules.md §5 "Round 4 · landing part 3b records"; its
   doors reworked after the landing audit in part 7, lane C, 17 Oct 2026 — work/landing/audit/AUDIT.md ranks 1, 3, 4
   and 15).
   Rendered to static markup — `createElement`, not JSX — with the async server components awaited by the house helper
   (tests/unit/components/account/render.ts) and the REAL messages through next-intl's `createTranslator`, as
   tests/unit/landing/who-frames.test.ts does; the locale Link is a plain anchor here, as in how-scene.test.ts.

   The founder, on part 3 (17 Oct 2026): "different kind of users cannot be easily visibly seperated … "call to action"
   buttons are hard to notice … it must be easier to understand and not repeating itself on each part". Held:
     · THE SECTION: `id="who"`, `data-landing-section="who"`, `aria-labelledby="landing-who"`, the first LIGHT section
       after the dark island — no `data-theme` and no fixed colour anywhere in it (theme tokens only); `w-full px-6`,
       `pt-24 md:pt-32`, `pb-8`; a <noscript> rule that shows everything — every animation's end included — without
       JavaScript;
     · THE H2 is `who.title` at the how section's display size (`whoTitleSize` === how-scene.tsx `howTitleSize`), not
       letter-lit, rising in on its own <LitOnView>;
     · THREE ROWS in the founder's order — people, teams, providers — each a <LitOnView> carrying `data-landing-reader`
       and its own animation (`data-landing-who-anim` choose · path · sign), each its OWN COMPOSITION and its OWN SHAPE:
       people words left and the PHONE right; teams the words a band ABOVE the full-width DESK, the door at the band's
       right end; providers mirrored, the LETTER left (`md:order-first`) and the words right — never one grammar;
     · each row: ONE h3 (its name at `WHO_NAME_SIZE`, weight 500), its line (since part 9, 18 Oct 2026, the landing
       editorial scale's LEDE, `landing-t-lede`, muted — `text-headline` before: the founder found the words small
       beside the shapes), ONE DOOR — the
       landing's shared <Door> (components/landing/door.tsx: the stock secondary Button with `.landing-door`, a fill,
       no border, `data-slot="button"`, `data-variant="secondary"`, 44 px, the control radius) over the locale Link,
       never `data-landing-cta="request-access-outline"`;
     · THE DOORS GO FORWARD (part 7, the audit's ranks 3 and 4): people → `/signup?kind=personal`, teams →
       `/signup?kind=company` ("Join as a company"; no `#how` door any more), providers → `/contact?about=provider`;
       `data-landing-link` signup · signup · provider;
     · THE ANIMATIONS (app/globals.css): the entrance rise and the three readers' own runs, all inside
       `prefers-reduced-motion: no-preference` (so under reduced motion nothing is hidden or moved), `landing-press`
       defined beside `landing-enter`;
     · THE BUDGETS of landing.spec (f): at most 30 words of prose in English (the three lines are the only prose, 29
       words since part 7), three
       buttons — the three outline doors, one a reader, none filled (`BUTTONS.who`, the founder's line of 17 Oct 2026),
       no chip, no chart; every digit inside `[data-landing-data]`;
     · Turkish renders the Turkish names, lines and doors. */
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

const { WhoFor, WHO_NAME_SIZE, WHO_ANIM, WHO_DOORS, whoTitleSize } = await import('@/components/landing/who-for')
const { howTitleSize } = await import('@/components/landing/how-scene')
const { WHO_FRAMES } = await import('@/components/landing/how-frames/parts')
const { routes, withQuery } = await import('@/lib/routes')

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
const wordsOf = (r: string) => subtree(r, /<div[^>]*data-landing-who-words=""[^>]*>/)
const screenOf = (r: string, key: string) => subtree(r, new RegExp(`<div[^>]*data-landing-who-screen="${key}"[^>]*>`))
/** The anchors (opening tags) inside `html`. */
const anchors = (html: string) => [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0])

beforeAll(async () => {
  for (const locale of ['en', 'tr'] as const) rendered.set(locale, await renderServer(h(WhoFor as never, { locale })))
})

/** Each reader's door, written out (part 7: all three forward; the two sign-up doors open on the reader's answer). */
const READERS = {
  people: { href: '/signup?kind=personal', data: 'signup', anim: 'choose', shape: 'phone' },
  teams: { href: '/signup?kind=company', data: 'signup', anim: 'path', shape: 'desk' },
  providers: { href: '/contact?about=provider', data: 'provider', anim: 'sign', shape: 'letter' },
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

  it('without JavaScript nothing stays hidden: the <noscript> rule shows every rising part and every animation\'s end', () => {
    expect(html()).toContain(
      '<noscript><style>' +
        '[data-landing-section=who] .landing-rise{opacity:1!important;animation:none!important}' +
        '[data-landing-section=who] [data-landing-frame-chosen]{background-color:var(--primary)!important;color:var(--primary-foreground)!important}' +
        '[data-landing-section=who] :is([data-landing-frame-progress-step],[data-landing-frame-act]>*){opacity:1!important;animation:none!important}' +
        '</style></noscript>',
    )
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

describe('three readers, three shapes, three compositions — never one grammar', () => {
  it('three rows in the founder\'s order, each its own animation, the rows well apart', () => {
    const out = html()
    expect([...out.matchAll(/data-landing-reader="([a-z]+)"/g)].map((m) => m[1])).toEqual([...WHO_FRAMES])
    expect([...out.matchAll(/data-landing-reader="[a-z]+" data-landing-who-anim="([a-z]+)"/g)].map((m) => m[1])).toEqual(['choose', 'path', 'sign'])
    expect(WHO_ANIM).toEqual({ people: 'choose', teams: 'path', providers: 'sign' })
    expect(openTag(subtree(out, /<ul\b[^>]*>/, 'ul'))).toBe('<ul role="list" class="m-0 flex list-none flex-col gap-20 p-0 md:gap-28">')
    expect([...out.matchAll(/data-landing-who-shape="([a-z]+)"/g)].map((m) => m[1]), 'a phone, a desk, a letter').toEqual(['phone', 'desk', 'letter'])
  })

  it('people: words left, the phone right (the wider column), centred on the row\'s middle', () => {
    expect(classesOf(openTag(row('people')))).toEqual('grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:gap-12'.split(' '))
  })

  it('teams: no side by side — the words a band above (the door at its right end), the desk the full width below', () => {
    const r = row('teams')
    expect(classesOf(openTag(r))).toEqual('flex flex-col gap-6 md:gap-10'.split(' '))
    const band = wordsOf(r)
    expect(classesOf(openTag(band))).toEqual('landing-rise grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-end md:gap-8'.split(' '))
    expect(r.indexOf('data-landing-who-screen="teams"'), 'the desk after the band').toBeGreaterThan(r.indexOf('data-landing-who-words'))
    expect(r.startsWith(`${openTag(r)}${band}<div data-landing-who-screen="teams"`), 'the band, then the desk, and nothing else').toBe(true)
    expect(classesOf(anchors(band)[0]!), 'the door at the band\'s right end').toContain('md:justify-self-end')
  })

  it('providers: mirrored — the letter takes the wider LEFT column from md, the words the right; words first in reading order', () => {
    const r = row('providers')
    expect(classesOf(openTag(r))).toEqual('grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-12'.split(' '))
    expect(r.indexOf('data-landing-who-screen="providers"')).toBeGreaterThan(r.indexOf('data-landing-who-words'))
    expect(classesOf(openTag(screenOf(r, 'providers'))), 'placed first from md').toContain('md:order-first')
  })

  it.each([...WHO_FRAMES])('%s: the words — one h3, its line, ONE door — then its own shape', (key) => {
    for (const locale of ['en', 'tr'] as const) {
      const r = row(key, locale)
      const words = wordsOf(r)
      expect(words, 'a words block').not.toBe('')
      if (key !== 'teams') expect(classesOf(openTag(words))).toEqual(['landing-rise', 'flex', 'min-w-0', 'flex-col', 'gap-5'])

      expect(count(words, /<h3\b/), 'one h3').toBe(1)
      const h3 = subtree(words, /<h3\b[^>]*>/, 'h3')
      expect(textOf(h3), 'its name, word for word').toBe(msg(locale, `landing.who.${key}.name`))
      expect(openTag(h3)).toBe(`<h3 class="m-0 max-w-[18ch] leading-[1.1] font-medium text-foreground" style="font-size:${WHO_NAME_SIZE}">`)

      expect(count(words, /<p\b/), 'one line').toBe(1)
      const p = subtree(words, /<p\b[^>]*>/, 'p')
      expect(p).toBe(`<p class="m-0 max-w-[36ch] landing-t-lede text-muted-foreground">${msg(locale, `landing.who.${key}.line`).replace(/'/g, '&#x27;')}</p>`)
      expect(words, 'part 9: the reader\'s words at the landing scale, never an app role').not.toMatch(/class="[^"]*(?<![\w-])text-(?:caption|footnote|body|callout|headline|title|display)\b/)

      expect(anchors(r), 'one door in the row, in the words').toEqual(anchors(words))
      expect(anchors(words)).toHaveLength(1)
      expect(r, 'its shape').toContain(`data-landing-who-shape="${READERS[key].shape}"`)
      expect(count(r, /data-landing-who-screen="/), 'one shape a row').toBe(1)
    }
  })

  it.each([...WHO_FRAMES])('%s: its door is the landing\'s shared Door — the landing fill, 44 px, the control radius, forward, no arrow', (key) => {
    for (const locale of ['en', 'tr'] as const) {
      const words = wordsOf(row(key, locale))
      const a = anchors(words)[0]!
      expect(a).toContain(`href="${READERS[key].href}"`)
      expect(a).toContain(`data-landing-link="${READERS[key].data}"`)
      expect(a).toContain('data-slot="button"')
      expect(a, 'a fill, no border (17 Oct 2026)').toContain('data-variant="secondary"')
      expect(a).toContain('data-size="lg"')
      expect(a, 'not the request-access door: that count stays two').not.toContain('data-landing-cta')
      expect(classesOf(a), 'components/landing/door.tsx DOOR').toEqual(expect.arrayContaining(['landing-door', 'h-11', 'w-fit', 'rounded-lg', 'px-4']))
      if (key !== 'teams') expect(classesOf(a), 'on its own line under the words').toContain('mt-2')
      expect(textOf(subtree(words, /<a\b[^>]*>/, 'a')), 'the words alone').toBe(msg(locale, `landing.who.${key}.link`))
    }
  })

  it('the doors go forward: the sign-up opened on the reader\'s own answer, the provider page; no in-page door, no back door', () => {
    expect(WHO_DOORS).toEqual({
      people: { href: withQuery(routes.auth.signup, { kind: 'personal' }), link: 'signup' },
      teams: { href: withQuery(routes.auth.signup, { kind: 'company' }), link: 'signup' },
      providers: { href: routes.forProviders(), link: 'provider' },
    })
    for (const key of WHO_FRAMES) expect(WHO_DOORS[key].href, key).toBe(READERS[key].href)
    for (const locale of ['en', 'tr'] as const) {
      const out = html(locale)
      expect(anchors(out).map((a) => /href="([^"]*)"/.exec(a)![1]), 'three doors, in the readers\' order').toEqual(WHO_FRAMES.map((k) => READERS[k].href))
      expect(anchors(out).map((a) => /data-landing-link="([^"]*)"/.exec(a)![1])).toEqual(['signup', 'signup', 'provider'])
      expect(out, 'no in-page door: the #how door sent the finance lead back up the page (the audit\'s rank 3)').not.toMatch(/href="#|data-landing-link="how"/)
    }
    expect(msg('en', 'landing.who.teams.link')).toBe('Join as a company')
    expect(msg('tr', 'landing.who.teams.link')).toBe('Şirket olarak katılın')
  })

  it('who-for.tsx draws its doors through the shared <Door> only: no Button, no anchor and no `native` of its own', () => {
    const src = readFileSync(join(ROOT, 'components', 'landing', 'who-for.tsx'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(src).toMatch(/import \{ Door \} from '@\/components\/landing\/door'/)
    expect(src).not.toMatch(/<Button\b|from '@\/components\/ui\/button'|<a\b|\bnative\b/)
    expect(count(src, /<Door\b/), 'one door helper, used three times').toBe(1)
  })

  it('"one-person" never breaks at its hyphen: the hyphenated word is one no-wrap group, the name unchanged', () => {
    const h3 = subtree(row('people'), /<h3\b[^>]*>/, 'h3')
    expect(h3).toContain('<span class="whitespace-nowrap">one-person</span>')
    expect(textOf(h3)).toBe(msg('en', 'landing.who.people.name'))
  })

  it.each([...WHO_FRAMES])('%s: its shape is a picture — aria-hidden, inert, no edge, nothing to press, one Sample', (key) => {
    for (const locale of ['en', 'tr'] as const) {
      const screen = screenOf(row(key, locale), key)
      const open = openTag(screen)
      expect(open).toMatch(/aria-hidden="true"/)
      expect(open).toMatch(/\binert=""/)
      expect(open).toContain(`data-landing-who-shape="${READERS[key].shape}"`)
      const tokens = [...screen.matchAll(/\sclass="([^"]*)"/g)].flatMap((m) => m[1]!.split(/\s+/).filter(Boolean))
      expect(tokens.filter((t) => EDGE.test(utility(t))), 'no border, ring, outline or shadow').toEqual([])
      expect(screen).not.toMatch(/<(a|button|input|select|textarea|details|summary)\b|data-slot=|tabindex=/)
      expect(screen).not.toMatch(/data-chart|<canvas\b|<svg\b|<img\b|role="img"|data-state-chip/)
      expect(count(screen, /data-landing-sample=""/), 'one "Sample" a shape').toBe(1)
    }
  })
})

describe('the budgets landing.spec (f) holds', () => {
  it('the prose is the three lines and nothing else: at most 30 words in English', () => {
    const lines = WHO_FRAMES.map((k) => msg('en', `landing.who.${k}.line`))
    expect(prose(html())).toBe(lines.join(' '))
    expect(words(prose(html())), 'part 7\'s three outcome lines: 11 + 10 + 8').toBe(29)
    expect(words(prose(html()))).toBeLessThanOrEqual(30)
  })

  it('three buttons — the three outline doors, one a reader, none filled; no CTA, no chip, no chart; every digit inside [data-landing-data]', () => {
    for (const locale of ['en', 'tr'] as const) {
      const out = html(locale)
      expect(count(out, /data-slot="button"/), 'BUTTONS.who in landing.spec (f)').toBe(3)
      expect(count(out, /data-slot="button" data-variant="secondary"/)).toBe(3)
      expect(out, 'the page\'s one filled button is the hero\'s').not.toMatch(/data-variant="default"/)
      expect(out).not.toMatch(/<button\b|data-landing-cta=|data-state-chip|data-chart|<canvas\b/)
      expect(strayDigits(out), locale).toEqual([])
    }
  })

  it('the three shapes add three "Sample" words, one a bar, and nothing else from the page\'s contract', () => {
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

describe('the entrance and the three animations (app/globals.css)', () => {
  const css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')
  const MOTION = '@media (prefers-reduced-motion: no-preference) {'
  const start = css.indexOf(MOTION)
  const block = css.slice(start, css.indexOf('\n}\n', start) + 2)
  /* The hydration failsafe (the audit of 17 Oct 2026, rank 14) is a SECOND no-preference block, after `@keyframes
     landing-failsafe`: it names the who rows' hold rules to show them after 6 s when the page never hydrated. Under
     reduced motion nothing is held, so it sits inside no-preference too — it is part of the motion, not a rule outside it. */
  const failStart = css.indexOf(MOTION, css.indexOf('@keyframes landing-failsafe'))
  const failsafe = css.slice(failStart, css.indexOf('\n}\n', failStart) + 2)
  /** The stylesheet's rules outside the who block and the failsafe (comments left out: they are not rules). */
  const outside = (css.slice(0, start) + css.slice(start + block.length)).replace(failsafe, '').replace(/\/\*[\s\S]*?\*\//g, '')
  const flat = (s: string) => s.replace(/\s+/g, ' ')

  it('the rows and the h2 rise on landing-enter once lit — only under prefers-reduced-motion: no-preference', () => {
    expect(block).toContain('.landing-enter {')
    expect(block).toMatch(
      /\[data-landing-section="who"\] :is\(\[data-landing-reader\], \[data-landing-who-title\]\):not\(\[data-lit\]\) \.landing-rise \{\s*opacity: 0;\s*\}/,
    )
    expect(block).toMatch(
      /\[data-landing-section="who"\] :is\(\[data-landing-reader\], \[data-landing-who-title\]\)\[data-lit\] \.landing-rise \{\s*animation: landing-enter 0\.6s cubic-bezier\(\.2, \.7, \.2, 1\) both;\s*animation-delay: var\(--enter-delay, 0ms\);\s*\}/,
    )
    expect(outside.includes('.landing-rise'), 'nowhere else').toBe(false)
    /* Part 5 (17 Oct 2026, lane L5-CLOSE) gave the closing's words two rise rules of their own beside these; part 5g
       (the same day, lane L5G-CLOSE; the founder: "no animation") made the closing still and deleted them. So the
       motion block names `.landing-rise` in exactly two rules — the who section's — and in no other. */
    const rules = block.replace(/\/\*[\s\S]*?\*\//g, '')
    expect([...rules.matchAll(/^\s*(\S[^{\n]*\.landing-rise) \{/gm)].map((m) => m[1]!.replace(/\s+/g, ' ')), 'two rules: the who section\'s').toEqual([
      '[data-landing-section="who"] :is([data-landing-reader], [data-landing-who-title]):not([data-lit]) .landing-rise',
      '[data-landing-section="who"] :is([data-landing-reader], [data-landing-who-title])[data-lit] .landing-rise',
    ])
    expect(count(rules, /\.landing-rise/), 'and nowhere else in the block').toBe(2)
    expect(rules, 'nothing of the closing in the motion block').not.toMatch(/data-landing-closing/)
  })

  it('"choose": unlit, the chosen answer has no fill; lit, its fill and ink arrive over 320 ms after 600 ms', () => {
    const b = flat(block)
    expect(b).toContain('[data-landing-who-anim="choose"] [data-landing-frame-chosen] { transition: background-color 320ms 600ms, color 320ms 600ms; }')
    expect(b).toContain('[data-landing-who-anim="choose"]:not([data-lit]) [data-landing-frame-chosen] { background-color: transparent; color: var(--foreground); }')
  })

  it('"path": unlit, the path\'s lines wait at nothing; lit, each enters at 500 ms + its index × 260 ms', () => {
    const b = flat(block)
    expect(b).toContain('[data-landing-who-anim="path"]:not([data-lit]) [data-landing-frame-progress-step] { opacity: 0; }')
    expect(b).toContain(
      '[data-landing-who-anim="path"][data-lit] [data-landing-frame-progress-step] { animation: landing-enter 0.45s cubic-bezier(.2, .7, .2, 1) both; animation-delay: calc(500ms + var(--i, 0) * 260ms); }',
    )
  })

  it('"sign": lit, the press is pressed at 700 ms, then the arrow and the state appear at 950 ms', () => {
    const b = flat(block)
    expect(b).toContain('[data-landing-who-anim="sign"][data-lit] [data-landing-fake-button] { animation: landing-press 0.35s ease-out 700ms both; }')
    expect(b).toContain('[data-landing-who-anim="sign"]:not([data-lit]) [data-landing-frame-act] > :not(:first-child) { opacity: 0; }')
    expect(b).toContain('[data-landing-who-anim="sign"][data-lit] [data-landing-frame-act] > :not(:first-child) { animation: landing-enter 0.45s cubic-bezier(.2, .7, .2, 1) 950ms both; }')
    expect(flat(css)).toContain('@keyframes landing-press { 0% { transform: scale(1); } 50% { transform: scale(0.96); } 100% { transform: scale(1); } }')
  })

  it('every who animation rule lives inside the motion block, so reduced motion shows the end state at once', () => {
    expect(outside).not.toMatch(/data-landing-who-anim/)
    expect(count(block, /data-landing-who-anim="(choose|path|sign)"/)).toBe(7)
  })

  it('the hydration failsafe is its own no-preference block: it lands the who rows\' hold rules on their visible state, never while hydrated', () => {
    expect(failStart, 'a no-preference block after the failsafe keyframes').toBeGreaterThan(start)
    expect(failsafe.startsWith(MOTION)).toBe(true)
    const f = flat(failsafe)
    expect(f).toContain('html:not([data-hydrated]) :is(')
    expect(f).toContain('[data-landing-section="who"] :is([data-landing-reader], [data-landing-who-title]):not([data-lit]) .landing-rise')
    expect(f).toContain('[data-landing-who-anim="path"]:not([data-lit]) [data-landing-frame-progress-step]')
    expect(f).toContain('[data-landing-who-anim="sign"]:not([data-lit]) [data-landing-frame-act] > :not(:first-child)')
    expect(f).toContain('animation: landing-failsafe 0s linear 6s both;')
    expect(flat(css)).toContain('@keyframes landing-failsafe { to { opacity: 1; translate: 0 0; } }')
    // Each target is a part the who block holds at nothing until it is lit (the same selectors as its hold rules).
    expect(flat(block)).toContain('[data-landing-who-anim="path"]:not([data-lit]) [data-landing-frame-progress-step] { opacity: 0; }')
    expect(flat(block)).toContain('[data-landing-who-anim="sign"]:not([data-lit]) [data-landing-frame-act] > :not(:first-child) { opacity: 0; }')
  })

  it('the h3\'s size is the documented clamp (the landing\'s second inline size after FOCAL_SIZE)', () => {
    expect(WHO_NAME_SIZE).toBe('clamp(1.75rem, 1.15rem + 1.9vw, 2.5rem)')
  })
})
