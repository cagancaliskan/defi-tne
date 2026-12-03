/* <HeroTitle> — the rolling headline (components/landing/hero-title.tsx; the landing rebuild,
   14 Oct 2026). Rendered to static markup — `createElement`, not JSX: vitest collects *.test.ts, and
   the house renders components in node (tests/unit/charts/workspace-render.test.ts).

     · ONE GROUP A WORD: each word of the lede is an `inline-block whitespace-nowrap` span holding one
       <TextRoll>, and a literal space stands between groups — so a line breaks only between words;
     · THE NAME: TextRoll's letters are `aria-hidden` and it carries an `sr-only` copy of its word, so
       the text a screen reader reads — and the h1's accessible name inside hero-05 (C5) — is the
       lede EXACTLY; the full textContent is each letter three times (the catalog's enter, exit and
       spacer spans) and then the word;
     · THE TIMING: letters step on across word boundaries, at most 0.02 s apart, and the last one has
       finished at about 1.5 s;
     · REDUCED MOTION: the plain string, no span at all.

   The media query is mocked at the hook (components/ui/marquee-utils/use-media-query.ts) rather
   than at `window.matchMedia`: a static render never calls matchMedia — `useSyncExternalStore` takes
   the hook's server answer (`false`) — so the hook is the seam a node render can turn. The real
   TextRoll renders inside a recording pass-through, so the markup is the catalog's own. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const s = vi.hoisted(() => ({
  reduce: false,
  queries: [] as string[],
  rolls: [] as { children: string; duration?: number; getEnterDelay?: (i: number) => number; getExitDelay?: (i: number) => number }[],
}))

vi.mock('@/components/ui/marquee-utils/use-media-query', () => ({
  useMediaQuery: (query: string) => {
    s.queries.push(query)
    return query === '(prefers-reduced-motion: reduce)' ? s.reduce : false
  },
}))

vi.mock('@/components/ui/text-roll', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/ui/text-roll')>()
  return {
    TextRoll: (p: (typeof s.rolls)[number]) => {
      s.rolls.push(p)
      return h(actual.TextRoll, p as never)
    },
  }
})

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
}))

const { HeroTitle, wordGroups, rollStep, ROLL_TOTAL, ROLL_DURATION, ROLL_EXIT_LAG, ROLL_STEP_MAX } = await import('@/components/landing/hero-title')
const { Hero05 } = await import('@/components/ui/hero-05')

const ROOT = join(__dirname, '..', '..', '..')
const LEDE = (JSON.parse(readFileSync(join(ROOT, 'messages', 'en', 'landing.json'), 'utf8')) as { lede: string }).lede

/* ── a small reader for static markup ─────────────────────────────────────────────────────── */

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])

function decode(t: string): string {
  return t
    .replace(/&#x([0-9a-f]+);/gi, (_m, x: string) => String.fromCodePoint(parseInt(x, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/** The text of `html`: all of it (`textContent`), or only what assistive technology reads — no
 *  `aria-hidden="true"` subtree, no script or style. */
function textOf(html: string, mode: 'all' | 'accessible'): string {
  const hidden: boolean[] = [false]
  let out = ''
  for (const m of html.matchAll(/<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, close, tag, attrs, self, text] = m
    if (text !== undefined) {
      if (mode === 'all' || !hidden[hidden.length - 1]) out += decode(text)
      continue
    }
    if (!tag) continue
    const name = tag.toLowerCase()
    if (close) {
      hidden.pop()
      continue
    }
    if (self || VOID.has(name)) continue
    const parent = hidden[hidden.length - 1] ?? false
    hidden.push(parent || /\saria-hidden="true"/.test(attrs ?? '') || name === 'script' || name === 'style')
  }
  return out
}

/** The inner markup of the first `<tag …>` whose opening tag matches `open`, balanced. */
function inner(html: string, tag: string, open: RegExp): string {
  const start = html.search(open)
  expect(start, `${open}`).toBeGreaterThanOrEqual(0)
  const body = html.indexOf('>', start) + 1
  let depth = 1
  const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g')
  re.lastIndex = body
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[1] ? -1 : 1
    if (depth === 0) return html.slice(body, m.index)
  }
  throw new Error(`unbalanced <${tag}>`)
}

const GROUP = '<span class="inline-block whitespace-nowrap">'

beforeEach(() => {
  s.reduce = false
  s.queries.length = 0
  s.rolls.length = 0
})

describe('wordGroups and rollStep — the arithmetic', () => {
  it('splits on spaces and numbers each word by its first letter in the whole line', () => {
    expect(wordGroups('Offer it now.')).toEqual([
      { word: 'Offer', start: 0 },
      { word: 'it', start: 5 },
      { word: 'now.', start: 7 },
    ])
    expect(wordGroups('  two   spaces ')).toEqual([
      { word: 'two', start: 0 },
      { word: 'spaces', start: 3 },
    ])
  })

  it('a short line steps 0.02 s a letter; a long one is squeezed so the last letter ends at 1.5 s', () => {
    expect(rollStep(1)).toBe(ROLL_STEP_MAX)
    expect(rollStep(10)).toBe(ROLL_STEP_MAX)
    const letters = 80
    const step = rollStep(letters)
    expect(step).toBeLessThan(ROLL_STEP_MAX)
    expect((letters - 1) * step + ROLL_EXIT_LAG + ROLL_DURATION).toBeCloseTo(ROLL_TOTAL, 9)
  })
})

describe('<HeroTitle> — the lede, rolled', () => {
  it('reads the reduced-motion query', () => {
    renderToStaticMarkup(h(HeroTitle, { text: LEDE }))
    expect(s.queries).toContain('(prefers-reduced-motion: reduce)')
  })

  it('one inline-block, no-wrap group a word, a literal space between groups, nothing else at the top', () => {
    const html = renderToStaticMarkup(h(HeroTitle, { text: LEDE }))
    const words = LEDE.split(' ')
    expect(html.split(GROUP).length - 1, 'one group a word').toBe(words.length)
    expect(html.startsWith(GROUP), 'the first group opens the line').toBe(true)
    // Between two groups: the group closes, a space, the next group opens — the only break opportunity.
    expect(html.split(`</span> ${GROUP}`).length - 1, 'a literal space between every two groups').toBe(words.length - 1)
  })

  it('the text a screen reader reads is the lede exactly; every letter is aria-hidden', () => {
    const html = renderToStaticMarkup(h(HeroTitle, { text: LEDE }))
    expect(textOf(html, 'accessible')).toBe(LEDE)
    // Each group's own copy is its word, in an sr-only span.
    const copies = [...html.matchAll(/<span class="sr-only">([^<]*)<\/span>/g)].map((m) => decode(m[1] ?? ''))
    expect(copies).toEqual(LEDE.split(' '))
  })

  it('the full textContent: each letter three times (enter, exit, spacer), then the word, words joined by a space', () => {
    const html = renderToStaticMarkup(h(HeroTitle, { text: LEDE }))
    const want = LEDE.split(' ')
      .map((w) => [...w].map((c) => c + c + c).join('') + w)
      .join(' ')
    expect(textOf(html, 'all')).toBe(want)
  })

  it('the roll runs left to right across the whole line, ≤ 0.02 s a letter, and has finished at about 1.5 s', () => {
    renderToStaticMarkup(h(HeroTitle, { text: LEDE }))
    const words = LEDE.split(' ')
    expect(s.rolls.map((r) => r.children)).toEqual(words)
    const enters: number[] = []
    const exits: number[] = []
    for (const r of s.rolls) {
      expect(r.duration).toBe(ROLL_DURATION)
      for (let k = 0; k < r.children.length; k++) {
        enters.push(r.getEnterDelay!(k))
        exits.push(r.getExitDelay!(k))
      }
    }
    expect(enters[0]).toBe(0)
    const step = enters[1]! - enters[0]!
    expect(step).toBeGreaterThan(0)
    expect(step).toBeLessThanOrEqual(ROLL_STEP_MAX)
    // One even step from the first letter to the last, across every word boundary.
    for (let i = 1; i < enters.length; i++) expect(enters[i]! - enters[i - 1]!).toBeCloseTo(step, 9)
    // The exit half keeps the catalog's lag behind its entry.
    for (let i = 0; i < enters.length; i++) expect(exits[i]! - enters[i]!).toBeCloseTo(ROLL_EXIT_LAG, 9)
    const done = exits[exits.length - 1]! + ROLL_DURATION
    expect(done).toBeLessThanOrEqual(ROLL_TOTAL + 1e-9)
    expect(done).toBeGreaterThan(ROLL_TOTAL - 0.25)
  })

  it('under reduced motion it is the plain string: no span, no roll', () => {
    s.reduce = true
    const html = renderToStaticMarkup(h(HeroTitle, { text: LEDE }))
    expect(html).not.toContain('<span')
    expect(decode(html)).toBe(LEDE)
    expect(s.rolls).toHaveLength(0)
  })
})

describe('C5 — the rolling title is the h1 inside the catalog hero', () => {
  const hero = () =>
    renderToStaticMarkup(
      h(Hero05, {
        variant: 'compact',
        animation: 'none',
        landscapeImage: '',
        tagline: 'Tagline',
        title: h(HeroTitle, { text: LEDE }),
        description: 'Description',
      }),
    )

  it('one h1, whose accessible text is the lede exactly, holding one group a word', () => {
    const html = hero()
    expect(html.match(/<h1\b/g)).toHaveLength(1)
    const h1 = inner(html, 'h1', /<h1\b/)
    expect(textOf(h1, 'accessible')).toBe(LEDE)
    expect(h1.split(GROUP).length - 1).toBe(LEDE.split(' ').length)
  })

  it('under reduced motion the h1 holds the plain lede', () => {
    s.reduce = true
    const h1 = inner(hero(), 'h1', /<h1\b/)
    expect(h1).not.toContain(GROUP)
    expect(textOf(h1, 'accessible')).toBe(LEDE)
  })
})
