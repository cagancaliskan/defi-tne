/* The closing (components/landing/closing.tsx; REBUILT in Round 4 · landing part 5, lane L5-CLOSE, 17 Oct 2026, as the
   page's set piece; redrawn, recomposed and refigured in parts 5b, 5d, 5e and 5f the same day; MADE STILL in part 5g,
   lane L5G-CLOSE, after the founder, shown part 5f's loop: "remove the animations from that part. just put that
   exchangeof.ai logo on top and place the "transfer the AI commitment you wont use" and other things below it in a good
   design manner, no animation"); the shared door, "Not ready to apply?" and the fees line added in part 7, lane C,
   17 Oct 2026 — work/landing/audit/AUDIT.md ranks 1, 5 and 9).
   Rendered to static markup — `createElement`, not JSX — with the async server component awaited by the house helper
   (tests/unit/components/account/render.ts) and the REAL messages through next-intl's `createTranslator`, as
   tests/unit/landing/who-for.test.ts does; the locale Link is a plain anchor.

   Held:
     · THE SECTION: `id="closing"`, `data-landing-section="closing"`, `aria-labelledby="landing-closing"`, the third dark
       island (`data-theme="dark"`, the stage's ground and ink), `mt-24 md:mt-32` of page ground above it, at least
       80svh tall with ONE column centred in it; IN THE FLOW and STILL — no track, nothing sticky or fixed, no canvas, no
       <noscript>, no <LitLetters>, no <LitOnView>, no `data-lit`, no `.landing-rise`, no entrance delay, no animation
       class;
     · THE COLUMN, in this order: the LOCKUP on top (the header's white Open lockup, same origin, `alt=""`, 320 × 49,
       no role, no chart), the MESSAGE (the h2: `landing.lede` as plain text, the lit h2s' look, at `closingTitleSize`
       === who-for.tsx `whoTitleSize`, `max-w-[22ch]`), then the ROW — the shared <Door> and the waitlist line — then
       THE FEES LINE (part 7): one still line, "Sellers pay a share only when a transfer completes.", and a plain
       <InlineLink> "Fees" to `/method#fees` (`data-landing-link="fees"`);
     · THE ARITHMETIC: at 1000 × 540 the section (`py-18` + the column) still fits the window — part 7 took the fees
       line's height out of part 5g's `py-24`;
     · PART 9 (18 Oct 2026; the founder, at 1728 × 975: "the main texts and titles are fucking small but examples and
       logos and etc. are fucking big"): the waitlist line is the landing editorial scale's LINE step (`landing-t-line`,
       its link inheriting it; `text-footnote/5` before) and the fees line its LABEL step (`landing-t-label`;
       `text-footnote` before) — the scale read from app/globals.css; the lockup, the h2 and the door unchanged. At
       1000 × 540 the column is 382.6 px (379.8 before), the section 526.6 — still inside the window;
     · THE BUDGETS of landing.spec (f): the prose is "Not ready to apply?" and the fees sentence — thirteen words in
       English — one button, no form, no chip, no digit outside attributes, no hue and no edge class of ours;
     · THE RETIREMENT: part 5f's loop (the scene, the matrix, its pure module and its test) and the derived lockup are
       deleted, nothing refers to them, and the closing's two rise rules are gone from app/globals.css. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { createElement as h, type ReactNode } from 'react'
import { createTranslator } from 'next-intl'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { renderServer } from '../components/account/render'

type Locale = 'en' | 'tr'
const s = vi.hoisted(() => ({ locale: 'en' as 'en' | 'tr' }))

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

const { Closing, closingTitleSize, COLUMN, FEES, LOCKUP, LOCKUP_SIZE, LOCKUP_SRC, ROW, SECTION, TITLE } = await import('@/components/landing/closing')
const { whoTitleSize } = await import('@/components/landing/who-for')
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
/** Text runs (never an attribute) that carry a digit. */
function strayDigits(html: string): string[] {
  return [...html.matchAll(/>([^<]+)</g)].map((m) => decode(m[1]!).trim()).filter((t) => /\p{Nd}/u.test(t))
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
const EDGE = /^(?:border(?:-|$)|ring(?:-|$)|inset-ring|outline(?:-|$)|shadow(?:-|$)|inset-shadow|drop-shadow|underline|decoration-|line-through)/
const HUE = /^(?:text|bg|fill|stroke)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|up|down|signal|destructive)\b/
const utility = (token: string) => token.split(':').pop()!.replace(/^!/, '')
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
const nameOf = (tag: string) => /^<([a-z0-9]+)/.exec(tag)![1]!

/** The section's markup. React 19 hoists a `<link rel="preload" as="image">` for the lockup ahead of it (in the page it
 *  goes to <head>, and the header loads the same file); the section is what follows. */
async function render(locale: Locale = 'en'): Promise<string> {
  s.locale = locale
  const html = await renderServer(h(Closing as never))
  return html.replace(/^(?:<link\b[^>]*>)+/, '')
}

const column = (html: string) => subtree(html, /<div[^>]*data-landing-closing-words=""[^>]*>/)
const rowOf = (html: string) => subtree(html, /<div[^>]*data-landing-closing-row=""[^>]*>/)
const feesOf = (html: string) => subtree(html, /<p[^>]*data-landing-closing-fees=""[^>]*>/, 'p')
const h2Of = (html: string) => subtree(html, /<h2\b[^>]*>/, 'h2')
const imgOf = (html: string) => /<img\b[^>]*>/.exec(html)?.[0] ?? ''

beforeEach(() => {
  s.locale = 'en'
})

describe('the section: a still sign-off on the third and last dark island', () => {
  it.each(['en', 'tr'] as const)('%s: "closing", named by its h2, dark in both themes, at least 80svh, its one column centred', async (locale) => {
    const out = await render(locale)
    const tag = openTag(out)
    expect(tag).toMatch(/^<section\b/)
    expect(tag).toContain('id="closing"')
    expect(tag).toContain('data-landing-section="closing"')
    expect(tag).toContain('aria-labelledby="landing-closing"')
    expect(tag).toContain('data-theme="dark"')
    expect(tag, 'the how section\'s ground and ink, nothing else in the style').toContain('style="background-color:var(--landing-stage-0);color:var(--landing-stage-1)"')
    expect(classesOf(tag)).toEqual(SECTION.split(' '))
    expect(SECTION).toBe('mt-24 flex min-h-[80svh] w-full flex-col items-center justify-center px-6 py-18 md:mt-32')
    expect(out.endsWith('</section>')).toBe(true)
    expect(count(out, /<section\b/)).toBe(1)
    expect(children(out).map(nameOf), 'one column, nothing beside it').toEqual(['div'])
    expect(children(out)[0]).toContain('data-landing-closing-words=""')
  })

  it.each(['en', 'tr'] as const)('%s: STILL — no track, nothing sticky or fixed, no canvas, no <noscript>, no lit letters, no reach, no rise, no delay, no animation class', async (locale) => {
    const out = await render(locale)
    expect(out, 'no track: the only height is the section\'s floor').not.toMatch(/\bsticky\b|class="[^"]*\bfixed\b|(?<![\w-])h-\[\d+svh\]|--p\b/)
    expect(out).not.toMatch(/<canvas\b|<noscript\b|<style\b|<svg\b/)
    expect(out, 'no <LitLetters>: one plain h2, no letter spans').not.toMatch(/landing-lit|data-lit-on|sr-only/)
    expect(out, 'no <LitOnView>: nothing is lit or waits to be').not.toMatch(/data-lit\b/)
    expect(out, 'nothing rises in').not.toMatch(/landing-rise|landing-enter|--enter-delay|--lit-delay|animation/)
    expect(out, 'no band, no matrix, no loop').not.toMatch(/landing-band-fade|data-loop|data-landing-closing-(?:figure|canvas|stage|phase)/)
    // Ours: every element but the stock Button and the house link, whose hover transitions are their own.
    const ours = [...out.matchAll(/<[a-z0-9]+\b([^>]*)>/g)].map((m) => m[1]!).filter((a) => !/data-slot=|data-landing-link=/.test(a))
    const tokens = ours.flatMap((a) => classesOf(a))
    expect(tokens.filter((t) => /^(?:animate-|motion-safe:|motion-reduce:|transition|duration-|delay-|ease-|fade-in|slide-in|will-change)/.test(t)), 'no animation of ours').toEqual([])
    expect(count(out, /\sstyle="/), 'two styles: the section\'s ground and the h2\'s size').toBe(2)
  })

  it('closing.tsx is one server component: no client hook, no media query, no lit or reach component, no motion', () => {
    const src = source('components', 'landing', 'closing.tsx')
    expect(src).not.toMatch(/^'use client'/m)
    expect(src).not.toMatch(/<LitLetters\b|<LitOnView\b|import \{[^}]*\bLitLetters\b|lit-on-view|useMediaQuery|use-media-query|useEffect|useState|useSyncExternalStore/)
    expect(src).not.toMatch(/from 'motion|from 'framer-motion|next\/dynamic|<noscript|<canvas|addEventListener|requestAnimationFrame/)
    expect(src).toMatch(/import \{ LETTER_EM \} from '@\/components\/landing\/lit-letters'/)
    expect(src, 'the door is the landing\'s shared one (part 7)').toMatch(/import \{ Door \} from '@\/components\/landing\/door'/)
    expect(src, 'no Button of its own').not.toMatch(/<Button\b|from '@\/components\/ui\/button'/)
    expect(source('app', '[locale]', '(landing)', 'page.tsx'), 'the page hands the closing nothing').toMatch(/<Closing \/>/)
  })
})

describe('the column: the lockup on top, then the message, then the row, then the fees line', () => {
  it.each(['en', 'tr'] as const)('%s: ONE centred column — the lockup, the h2, the row, the fees line, in that order, and nothing else', async (locale) => {
    const out = await render(locale)
    const col = column(out)
    expect(classesOf(openTag(col))).toEqual(COLUMN.split(' '))
    expect(COLUMN).toBe('flex w-full max-w-4xl flex-col items-center text-center')
    const kids = children(col)
    expect(kids.map(nameOf)).toEqual(['img', 'h2', 'div', 'p'])
    expect(kids[0]).toContain('data-landing-closing-lockup=""')
    expect(kids[1]).toContain('id="landing-closing"')
    expect(kids[2]).toContain('data-landing-closing-row=""')
    expect(kids[3]).toContain('data-landing-closing-fees=""')
  })

  it('THE LOCKUP: the header\'s white Open lockup, same origin, alt="", 320 × 49, no role, no chart; 640 px at most', async () => {
    const out = await render()
    expect(count(out, /<img\b/), 'one picture').toBe(1)
    const img = imgOf(out)
    expect(LOCKUP_SRC).toBe('/brand/lockup-open-white.svg')
    expect(img).toContain(`src="${LOCKUP_SRC}"`)
    expect(img).toContain('alt=""')
    expect(LOCKUP_SIZE).toEqual({ width: 320, height: 49 })
    expect(img).toContain('width="320"')
    expect(img).toContain('height="49"')
    expect(img).toContain('data-landing-closing-lockup=""')
    expect(img, 'measure.ts counts [role="img"] as a chart: never a role here').not.toMatch(/\srole=/)
    expect(img).not.toMatch(/data-chart|data-landing-figure|aria-|loading=|srcset=/)
    expect(classesOf(img)).toEqual(LOCKUP.split(' '))
    expect(LOCKUP).toBe('h-auto w-[min(100%,640px)]')
    // The file is the header's, at its own size.
    const svg = readFileSync(join(ROOT, 'public', 'brand', 'lockup-open-white.svg'), 'utf8')
    const head = /^<svg\b[^>]*>/.exec(svg)![0]
    expect(head).toContain(`width="${LOCKUP_SIZE.width}"`)
    expect(head).toContain(`height="${LOCKUP_SIZE.height}"`)
    expect(head).toContain(`viewBox="0 0 ${LOCKUP_SIZE.width} ${LOCKUP_SIZE.height}"`)
    expect(svg, 'same origin: no external reference').not.toMatch(/href="https?:|url\(https?:|@import/)
    expect(readFileSync(join(ROOT, 'components', 'landing', 'landing-header.tsx'), 'utf8'), 'the header draws the same file').toContain(`src="${LOCKUP_SRC}"`)
  })

  it.each(['en', 'tr'] as const)('%s: THE MESSAGE — landing.lede as plain text, the lit h2s\' look, at the who section\'s display size, 22ch, balanced, 56 px under the lockup', async (locale) => {
    const out = await render(locale)
    const lede = msg(locale, 'landing.lede')
    expect(count(out, /<h2\b/)).toBe(1)
    expect(count(out, /<h1\b/)).toBe(0)
    const h2 = h2Of(out)
    const tag = openTag(h2)
    expect(tag).toContain('id="landing-closing"')
    expect(classesOf(tag)).toEqual(TITLE.split(' '))
    expect(TITLE).toBe('m-0 mt-14 max-w-[22ch] text-balance font-light tracking-tight text-foreground')
    expect(tag, 'the display clamp as an inline size, the lit h2s\' leading').toContain(`style="font-size:${closingTitleSize(lede)};line-height:1.04"`)
    const inner = h2.slice(tag.length, -'</h2>'.length)
    expect(inner, 'plain text: no letter spans').not.toContain('<')
    expect(decode(inner), 'the lede, verbatim').toBe(lede)
    expect(tag).not.toMatch(/aria-|data-lit/)
  })

  it('the look is the lit h2s\' own: lit-letters.tsx draws Geist light, tight, the foreground ink, at a 1.04 leading', () => {
    const lit = source('components', 'landing', 'lit-letters.tsx')
    expect(lit).toContain("cn('font-light tracking-tight text-foreground', className)")
    expect(lit).toContain('lineHeight: 1.04')
    for (const c of ['font-light', 'tracking-tight', 'text-foreground']) expect(TITLE.split(' ')).toContain(c)
  })

  it('closingTitleSize is whoTitleSize, the same formula', () => {
    for (const t of ['Transfer the AI commitment you won\'t use.', 'Kullanmayacağınız yapay zekâ taahhüdünü devredin.', 'a', 'Who it is for']) expect(closingTitleSize(t)).toBe(whoTitleSize(t))
    expect(closingTitleSize('Transfer the AI commitment you won\'t use.')).toBe('min(clamp(2.25rem, 0.5rem + 4vw, 4.5rem), calc((100vw - 2rem) / 5))')
  })

  it.each(['en', 'tr'] as const)('%s: THE ROW — 40 px under the h2, centred: the door, then the waitlist line; nothing else in it', async (locale) => {
    const out = await render(locale)
    const row = rowOf(column(out))
    expect(classesOf(openTag(row))).toEqual(ROW.split(' '))
    expect(ROW).toBe('mt-10 flex flex-wrap items-center justify-center gap-x-8 gap-y-3')
    const kids = children(row)
    expect(kids).toHaveLength(2)
    expect(kids[0]).toMatch(/^<a\b[^>]*data-landing-cta="request-access-outline"/)
    expect(kids[1]).toMatch(/^<p\b[^>]*data-join-waitlist=""/)
  })

  it.each(['en', 'tr'] as const)('%s: ONE outline Request access — the shared Door over the locale Link, the landing fill, 44 px, the control radius — no rise, no style', async (locale) => {
    const out = await render(locale)
    expect(count(out, /data-landing-cta="request-access-outline"/)).toBe(1)
    expect(out).not.toMatch(/data-landing-cta="request-access"/)
    const a = /<a\b[^>]*data-landing-cta="request-access-outline"[^>]*>/.exec(out)![0]
    expect(a).toContain(`href="${routes.auth.signup}"`)
    expect(a).toContain('data-slot="button"')
    expect(a, 'a fill, no border (17 Oct 2026)').toContain('data-variant="secondary"')
    expect(a).toContain('data-size="lg"')
    expect(classesOf(a), 'components/landing/door.tsx DOOR').toEqual(expect.arrayContaining(['landing-door', 'h-11', 'w-fit', 'rounded-lg', 'px-4']))
    expect(classesOf(a)).not.toContain('landing-rise')
    expect(a, 'no entrance delay').not.toMatch(/\sstyle=/)
    expect(textOf(subtree(out, /<a\b[^>]*data-landing-cta="request-access-outline"[^>]*>/, 'a'))).toBe(msg(locale, 'landing.requestAccess'))
    expect(out, 'the page\'s one filled button is the hero\'s').not.toMatch(/data-variant="default"/)
  })

  it.each(['en', 'tr'] as const)('%s: the waitlist line beside the door — "Not ready to apply?" and the link to the waitlist — no rise', async (locale) => {
    const out = await render(locale)
    const p = subtree(out, /<p class="m-0 landing-t-line text-muted-foreground" data-join-waitlist="">/, 'p')
    expect(p).not.toBe('')
    expect(textOf(p).startsWith(msg(locale, 'landing.notReady'))).toBe(true)
    const a = /<a\b[^>]*data-landing-link="waitlist"[^>]*>/.exec(p)![0]
    expect(a).toContain(`href="${routes.joinWaitlist().replace(/&/g, '&amp;')}"`)
    expect(classesOf(a), '44 px tall: it centres on the door\'s line').toEqual(expect.arrayContaining(['inline-flex', 'min-h-11', 'items-center']))
    expect(classesOf(a).filter((c) => /^(?:text-(?:caption|footnote|body|callout|headline|title|display)|landing-t-)/.test(c)), 'part 9: no size of its own — it inherits the line\'s step').toEqual([])
    expect(textOf(subtree(p, /<a\b[^>]*>/, 'a'))).toContain(msg(locale, 'landing.joinWaitlist'))
    expect([...out.matchAll(/data-landing-link="([^"]*)"/g)].map((m) => m[1]), 'the section\'s two link names: the waitlist, then the fees').toEqual(['waitlist', 'fees'])
    expect(msg('en', 'landing.notReady'), 'the heavy path named with the product\'s own word (part 7, rank 9)').toBe('Not ready to apply?')
  })

  it.each(['en', 'tr'] as const)('%s: THE FEES LINE — one still line, 24 px under the row: the sentence, then a plain "Fees" link to /method#fees', async (locale) => {
    const out = await render(locale)
    const p = feesOf(column(out))
    expect(p, 'drawn').not.toBe('')
    expect(classesOf(openTag(p))).toEqual(FEES.split(' '))
    expect(FEES).toBe('m-0 mt-6 landing-t-label text-muted-foreground')
    expect(openTag(p), 'still: no style, no rise').not.toMatch(/\sstyle=|landing-rise|data-lit/)
    expect(textOf(p).startsWith(`${msg(locale, 'landing.closing.fees')} `), 'the sentence first').toBe(true)
    const kids = children(p)
    expect(kids.map(nameOf), 'one link and nothing else').toEqual(['a'])
    const a = kids[0]!
    expect(a).toContain(`href="${routes.method}#fees"`)
    expect(`${routes.method}#fees`).toBe('/method#fees')
    expect(a).toContain('data-landing-link="fees"')
    expect(a, 'a plain link: never a button, never a CTA').not.toMatch(/data-slot=|data-landing-cta=/)
    expect(classesOf(a), 'the house link: weight and an arrow, no line').toEqual(expect.arrayContaining(['font-medium', 'text-foreground', 'hover:bg-muted']))
    expect(classesOf(a), 'plain: no 44 px box of its own (an inline link in a sentence)').not.toContain('min-h-11')
    const link = subtree(p, /<a\b[^>]*>/, 'a')
    expect(textOf(link)).toBe(`${msg(locale, 'landing.closing.feesLink')}\u00a0→`)
    expect(link).toContain('<span aria-hidden="true">→</span>')
  })

  it('THE ARITHMETIC: at 1000 × 540 the section still fits the window with the fees line — part 7 took its height out of py-24; part 9\'s label step keeps it inside', () => {
    const px = (cls: string, prefix: string) => Number(new RegExp(`(?:^|\\s)${prefix}-(\\d+)(?:\\s|$)`).exec(cls)![1]) * 4
    const css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')
    // The fees line's box: the landing editorial scale's label step (app/globals.css, part 9) at 1000 px, one line.
    const label = /--landing-label: clamp\(([\d.]+)rem, ([\d.]+)rem \+ ([\d.]+)vw, ([\d.]+)rem\);/.exec(css)
    const leading = /@utility landing-t-label \{\s*font-size: var\(--landing-label\);\s*line-height: ([\d.]+);/.exec(css)
    expect(label, '--landing-label on [data-landing]').not.toBeNull()
    expect(leading, '@utility landing-t-label').not.toBeNull()
    const [min, base, vw, max] = label!.slice(1, 5).map(Number) as [number, number, number, number]
    const labelSize = Math.min(max * 16, Math.max(min * 16, base * 16 + (vw / 100) * 1000))
    expect(Math.round(labelSize * 10) / 10, 'the label step at 1000 px').toBe(14.8)
    const footLine = labelSize * Number(leading![1])
    expect(Math.round(footLine * 100) / 100, 'its 1.4 leading').toBe(20.72)
    const py = px(SECTION, 'py')
    expect(py, 'py-18').toBe(72)
    const lockup = (640 * LOCKUP_SIZE.height) / LOCKUP_SIZE.width // 98
    const h2Size = Math.min(72, Math.max(36, 8 + 0.04 * 1000)) // clamp(2.25rem, 0.5rem + 4vw, 4.5rem) at 1000 px: 48
    const h2 = 2 * h2Size * 1.04 // two lines at 1000 (the header's measure)
    const row = 44 // the door's h-11; the waitlist line's link is min-h-11
    const column = lockup + px(TITLE, 'mt') + h2 + px(ROW, 'mt') + row + px(FEES, 'mt') + footLine
    expect(Math.round(column * 10) / 10, 'the column (379.8 before part 9)').toBe(382.6)
    const section = py + column + py
    expect(Math.round(section * 10) / 10, 'the section (523.8 before part 9)').toBe(526.6)
    expect(column, 'the column fits inside py-18 (landing.spec\'s pane check)').toBeLessThanOrEqual(540 - 2 * py)
    expect(section, 'it fits the founder\'s 540 px pane').toBeLessThanOrEqual(540)
    expect(section, 'and is no taller than part 5g\'s 529.8 px').toBeLessThanOrEqual(96 + 337.8 + 96)
  })
})

describe('the budgets landing.spec (f) holds', () => {
  it('the prose: "Not ready to apply?" and the fees sentence — thirteen words in English, nothing else', async () => {
    const out = await render()
    expect(prose(out)).toBe(`${msg('en', 'landing.notReady')} ${msg('en', 'landing.closing.fees')}`)
    expect(words(prose(out)), '4 + 9').toBe(13)
    expect(words(prose(out))).toBeLessThanOrEqual(30)
    expect(prose(await render('tr'))).toBe(`${msg('tr', 'landing.notReady')} ${msg('tr', 'landing.closing.fees')}`)
  })

  it.each(['en', 'tr'] as const)('%s: exactly one button (the door); no form; no chip; no digit outside attributes; no hue and no edge class of ours', async (locale) => {
    const out = await render(locale)
    expect(count(out, /data-slot="button"/), 'one button, the door').toBe(1)
    expect(count(out, /<button\b/)).toBe(0)
    expect(out).not.toMatch(/<form\b|<input\b|<label\b|type="submit"|data-landing-closing-prices|data-prices-subscribe/)
    for (const key of ['sentence', 'emailLabel', 'submit', 'note']) expect(textOf(out), key).not.toContain(msg(locale, `landing.closing.prices.${key}`))
    expect(out).not.toMatch(/data-state-chip|data-landing-state=|data-landing-step=|data-chart|role="img"/)
    expect(strayDigits(out), locale).toEqual([])
    expect(out, 'no direction ink and no red token in the markup').not.toMatch(/--up\b|--down\b|--destructive/)
    const ours = [...out.matchAll(/<[a-z0-9]+\b([^>]*)>/g)].map((m) => m[1]!).filter((a) => !/data-slot=/.test(a))
    const tokens = ours.flatMap((a) => classesOf(a))
    expect(tokens.filter((t) => EDGE.test(utility(t))), 'no border, ring, outline, shadow or underline of ours').toEqual([])
    expect(tokens.filter((t) => HUE.test(utility(t))), 'no hue class').toEqual([])
  })
})

describe('what was retired (part 5g): the loop, its files, the derived lockup and the closing\'s rise rules', () => {
  it('the scene, the matrix, its pure module, its test and the derived lockup are deleted', () => {
    const landing = readdirSync(join(ROOT, 'components', 'landing'))
    expect(landing).not.toContain('closing-scene.tsx')
    expect(landing).not.toContain('closing-matrix.tsx')
    expect(readdirSync(join(ROOT, 'lib', 'landing'))).not.toContain('closing-matrix.ts')
    expect(readdirSync(join(ROOT, 'tests', 'unit', 'landing'))).not.toContain('closing-matrix.test.ts')
    expect(readdirSync(join(ROOT, 'public', 'brand')), 'the header\'s lockup is the closing\'s too').toEqual(expect.not.arrayContaining(['lockup-open-field.svg']))
    expect(existsSync(join(ROOT, 'public', 'brand', 'lockup-open-white.svg'))).toBe(true)
    // And what parts 5–5e retired before it stays retired.
    expect(readdirSync(join(ROOT, 'components', 'ui'))).not.toContain('pixel-flow-field.tsx')
    for (const f of ['closing-mark.tsx', 'use-track-progress.ts']) expect(landing).not.toContain(f)
    for (const f of ['closing-field.ts', 'mark-geometry.ts', 'closing-clock.ts']) expect(readdirSync(join(ROOT, 'lib', 'landing'))).not.toContain(f)
  })

  it('nothing in app, components, lib, scripts, tests or e2e refers to the retired loop', () => {
    const RETIRED = /closing-scene|closing-matrix|ClosingScene|ClosingMatrix|data-landing-closing-(?:figure|canvas|stage|phase)|data-loop|lockup-open-field/
    const self = join('tests', 'unit', 'landing', 'closing.test.ts')
    const hits: string[] = []
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        if (name === 'node_modules' || name.startsWith('.')) continue
        const path = join(dir, name)
        if (statSync(path).isDirectory()) walk(path)
        else if (/\.(?:tsx?|css|mjs|js|json)$/.test(name) && relative(ROOT, path) !== self && RETIRED.test(readFileSync(path, 'utf8'))) hits.push(relative(ROOT, path))
      }
    }
    for (const top of ['app', 'components', 'lib', 'scripts', 'tests', 'e2e']) walk(join(ROOT, top))
    expect(hits).toEqual([])
  })

  it('app/globals.css holds no closing rule: the two rise rules are gone; the hero\'s band fade is untouched', () => {
    const css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(rules).not.toMatch(/data-landing-closing|\[data-landing-section="closing"\]|\[data-landing-section=closing\]/)
    const hero = /\n\.landing-band-fade \{\s*-webkit-mask-image: linear-gradient\(to bottom, transparent 0%, black 30%\);\s*mask-image: linear-gradient\(to bottom, transparent 0%, black 30%\);\s*\}/
    expect(css, 'the hero\'s rule, untouched').toMatch(hero)
  })
})
