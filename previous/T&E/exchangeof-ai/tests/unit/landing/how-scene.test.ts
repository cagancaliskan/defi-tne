/* <HowScene> — "How a transfer works" (components/landing/how-scene.tsx; the landing rebuild, part 2, 17 Oct 2026, lane
   L-HOW). Rendered to static markup — `createElement`, not JSX, as tests/unit/landing/hero-scene.test.ts does.

     · THE PINNED TREE (from `md`, motion allowed): one dark section (`data-theme="dark"`) that is a 300svh track (part
       7, 17 Oct 2026, the audit's rank 2; 400svh before), one sticky stage (never `fixed`), `data-landing-how-step="0"`
       on the section, the four rows (`[data-landing-step]` with the right state code and gloss, the counter number,
       never a digit), ONE frame holding the four screens, `aria-hidden` and `inert`, no control and no `data-slot`
       inside it, the shared landing door on step four only, the h2 a <LitLetters trigger="view">, and the <noscript>
       fallback; since part 7 (the audit's rank 10) each row's title an in-page link inside its h3 to a zero-height,
       inert mark on the track, at the middle of the step's share of the travel;
     · THE STATIC TREE (below `md`, under reduced motion at any width, and in a window under 560 px tall): no track,
       nothing sticky, no step, each row followed by ITS frame (four frames), every frame `aria-hidden`; no step link
       and no mark;
     · THE MATHS (components/landing/use-section-progress.ts): the step from its starts on `--p` — HOW_STARTS 0, .2, .4,
       .6 (step four the long end), equal shares by default — no curve; where a jump lands (the middle of a step's
       share: .1, .3, .5, .8) and when it does not move the window; the hook's `toStep`, an instant jump;
     · THE VIEW TRIGGER (components/landing/lit-letters.tsx, lit-on-view.tsx): the run starts at 0 s, the wrapper waits
       for `data-lit`, a block scrolled past counts as reached; and the CSS that keys it all (app/globals.css).

   The media queries are mocked at the hook (components/ui/marquee-utils/use-media-query.ts), as in hero-scene.test.ts.
   The frames are placeholders here: the real ones are async server components (components/landing/how-frames/*, lane
   L-FRAMES), which a static render cannot run; each placeholder carries a drawn "button" (a span without `data-slot`)
   and a figure inside `[data-landing-data]`, like the real screens.

   PART 2B (17 Oct 2026, lane L-FRAMES-2; the founder: the screens were "too small and too bad whitespace usage"): the
   frame is 600–720 px from `xl` (560–640 before), the pinned screen cell takes the height the stage allows (a capped
   minimum from `md`), and the frame's top bar carries the one "Sample" word (`landing.tiles.sample`) at the right of
   the screen's name — once a frame, in both trees.

   PART 9 (18 Oct 2026, lane B; the founder, at 1728 × 975: "the main texts and titles are fucking small but examples
   and logos and etc. are fucking big"): the rows' words are the landing editorial scale's (app/globals.css
   `[data-landing]`) — the name `landing-t-name` (its counter `landing-t-label`), the state word `landing-t-label`, the
   line `landing-t-line` — in both trees; THE ROWS' ARITHMETIC (how-scene.tsx's header) is held here from the scale
   globals.css declares and the classes the rows render, and the stage's top padding centres a 33 rem block, never
   under 3 rem, so the taller rows still fit the lowest pinned window. */
import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const s = vi.hoisted(() => ({ reduce: false, md: true, tall: true }))

vi.mock('@/components/ui/marquee-utils/use-media-query', () => ({
  useMediaQuery: (query: string) =>
    query === '(prefers-reduced-motion: reduce)' ? s.reduce : query === '(min-width: 768px)' ? s.md : query === '(min-height: 560px)' ? s.tall : false,
}))

vi.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => h('a', { href, ...rest }, children),
}))

const { HowScene, howTitleSize } = await import('@/components/landing/how-scene')
const { HOW_STARTS, HOW_STATE, HOW_STEPS, HOW_STEP_ATTR, howMarkId } = await import('@/components/landing/how-steps')
const { evenStarts, jumpFor, linear, stepAt, stepMiddles, useSectionProgress } = await import('@/components/landing/use-section-progress')
const { litWords, LIT_START, LIT_STEP } = await import('@/components/landing/lit-letters')
const { reached, LIT_LINE, LIT_ROOT_MARGIN } = await import('@/components/landing/lit-on-view')

const ROOT = join(__dirname, '..', '..', '..')
type Locale = 'en' | 'tr'
type HowWords = { title: string } & Record<(typeof HOW_STEPS)[number], { title: string; line: string }>
const landing = (l: Locale) =>
  JSON.parse(readFileSync(join(ROOT, 'messages', l, 'landing.json'), 'utf8')) as { requestAccess: string; how: HowWords; tiles: { sample: string } }
/** The words of a sentence, as e2e (f) counts them: runs with a letter or a digit. */
const wordsOf = (t: string) => t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
const states = (l: Locale) => JSON.parse(readFileSync(join(ROOT, 'messages', l, 'states.json'), 'utf8')) as Record<string, Record<string, string>>
const gloss = (l: Locale, key: string) => {
  const [kind, code] = key.split('.') as [string, string]
  return states(l)[kind]![code]!
}
/** The top bar's names (the page passes `landing.how.frames.<frame>.screen`; any words do here). */
const SCREEN: Record<(typeof HOW_STEPS)[number], string> = { offer: 'Sell', buy: 'Buy', consent: 'Provider portal', delivered: 'Money' }

function render(locale: Locale = 'en'): string {
  const L = landing(locale)
  return renderToStaticMarkup(
    h(HowScene, {
      title: L.how.title,
      ctaLabel: L.requestAccess,
      ctaHref: '/signup',
      sample: L.tiles.sample,
      steps: HOW_STEPS.map((key) => ({
        key,
        title: L.how[key].title,
        line: L.how[key].line,
        gloss: gloss(locale, HOW_STATE[key].key),
        screen: SCREEN[key],
        frame: h(
          'div',
          { 'data-probe': `frame-${key}` },
          h('span', { 'data-landing-fake-button': '' }, 'Press'),
          h('span', { 'data-landing-data': '' }, '118.00'),
        ),
      })),
    }),
  )
}

/* ── a small reader for static markup (as hero-scene.test.ts) ──────────────────────────────── */

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])

function decode(t: string): string {
  return t.replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
}

/** What assistive technology reads of `html`: no `aria-hidden="true"` subtree, no style. */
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
      hidden.pop()
      continue
    }
    const hide = hidden[hidden.length - 1]! || /aria-hidden="true"/.test(attrs!) || tag === 'style' || tag === 'noscript'
    if (!self && !VOID.has(tag!.toLowerCase())) hidden.push(hide)
  }
  return out.replace(/\s+/g, ' ').trim()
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

/** Every element whose opening tag matches `open`, with its subtree. */
function subtrees(html: string, open: RegExp, tag = 'div'): string[] {
  const out: string[] = []
  const re = new RegExp(open.source, 'g')
  for (let m = re.exec(html); m; m = re.exec(html)) out.push(subtree(html.slice(m.index), new RegExp(open.source), tag))
  return out
}

/** The opening tag of the first element carrying `attr`. */
const tagWith = (html: string, attr: string): string => new RegExp(`<[a-z]+[^>]*${attr}[^>]*>`).exec(html)?.[0] ?? ''
const count = (html: string, re: RegExp) => [...html.matchAll(new RegExp(re.source, 'g'))].length
/** The page's own markup, without the <noscript> fallback's CSS text. */
const markup = (html: string) => html.replace(/<noscript>[\s\S]*?<\/noscript>/g, '')

beforeEach(() => {
  s.reduce = false
  s.md = true
  s.tall = true
})

/** What both trees hold: the contract of the old section, unchanged. */
function expectContract(html: string, locale: Locale = 'en') {
  const L = landing(locale)
  const section = tagWith(html, 'data-landing-section="how"')
  expect(section).toMatch(/\bid="how"/)
  expect(section, 'the same dark island as the hero').toMatch(/data-theme="dark"/)
  expect(section).toMatch(/aria-labelledby="landing-how"/)
  expect(section, 'the stage ground').toMatch(/background-color:var\(--landing-stage-0\)/)

  // Four steps, in order, each with ONE state word: the code in the attribute, the gloss as its text.
  const steps = subtrees(html, /<div[^>]*data-landing-step="[a-z]+"[^>]*>/)
  expect(steps.map((st) => /data-landing-step="([a-z]+)"/.exec(st)![1])).toEqual([...HOW_STEPS])
  steps.forEach((st, i) => {
    const key = HOW_STEPS[i]!
    expect(count(st, /data-landing-state="/), `${key}: one state word`).toBe(1)
    expect(st).toContain(`data-landing-state="${HOW_STATE[key].code}"`)
    expect(st).toContain(`>${gloss(locale, HOW_STATE[key].key)}</span>`)
    expect(st, `${key}: no chip`).not.toMatch(/data-state-chip/)
    expect(accessibleText(st), `${key}: no digit on the step (the number is the CSS counter)`).not.toMatch(/\p{Nd}/u)
    expect(st, `${key}: the number is the counter`).toMatch(/before:content-\[counter\(landing-step\)\]/)
    // Part 9: the words at the landing's editorial scale — never an app role — in both trees.
    expect(st, `${key}: the name at the name step, its counter at the label step`).toMatch(/<h3 class="[^"]*\blanding-t-name\b[^"]*\bbefore:landing-t-label\b/)
    expect(tagWith(st, `data-landing-state="${HOW_STATE[key].code}"`), `${key}: the state word at the label step`).toMatch(/class="landing-t-label text-muted-foreground"/)
    expect(st, `${key}: the line at the line step`).toContain(`<p class="m-0 pt-2 landing-t-line text-muted-foreground">${L.how[key].line.replace(/'/g, '&#x27;')}</p>`)
    expect(st, `${key}: no app role on the row's words`).not.toMatch(/class="[^"]*(?<![\w-])(?:before:)?text-(?:caption|footnote|body|callout|headline|title|display)\b/)
    expect(st, `${key}: no frame inside the step`).not.toMatch(/data-landing-how-frame/)
  })
  expect(html, 'the counter is reset on the list').toMatch(/<ol[^>]*\[counter-reset:landing-step\]/)
  expect(count(html, /\[counter-increment:landing-step\]/)).toBe(4)

  // The one door: the shared landing door (components/landing/door.tsx) over the locale Link, on step four only.
  expect(count(html, /data-landing-cta="request-access-outline"/)).toBe(1)
  const door = tagWith(html, 'data-landing-cta="request-access-outline"')
  expect(door).toMatch(/href="\/signup"/)
  expect(door).toMatch(/data-slot="button"/)
  expect(door, 'a fill, no border (17 Oct 2026)').toMatch(/data-variant="secondary"/)
  const doorClasses = (/class="([^"]*)"/.exec(door)?.[1] ?? '').split(/\s+/)
  expect(doorClasses, 'the shared door (part 7, the audit\'s rank 1): the landing fill, 44 px, the control radius').toEqual(
    expect.arrayContaining(['landing-door', 'h-11', 'w-fit', 'rounded-lg', 'px-4', 'mt-3']),
  )
  expect(steps[3]).toContain('data-landing-cta="request-access-outline"')
  expect(html, 'never a filled button here: the page has one, the hero\'s').not.toMatch(/data-variant="default"/)

  // The h2 is the letters, named by the title exactly, lit when in view.
  expect(count(html, /<h2\b/)).toBe(1)
  expect(count(html, /<h1\b/)).toBe(0)
  const h2 = subtree(html, /<h2\b[^>]*>/, 'h2')
  expect(h2).toMatch(/<h2 id="landing-how"/)
  expect(accessibleText(h2)).toBe(L.how.title)
  expect(h2).toMatch(/<span class="landing-lit" aria-hidden="true" data-lit-on="view">/)

  // Frames are pictures: aria-hidden, inert, nothing to press, no data-slot; the drawn "button" is a span.
  const frames = subtrees(html, /<div[^>]*data-landing-how-frame=""[^>]*>/)
  expect(frames.length).toBeGreaterThan(0)
  for (const f of frames) {
    const open = /^<div[^>]*>/.exec(f)![0]
    expect(open).toMatch(/aria-hidden="true"/)
    expect(open).toMatch(/\binert\b/)
    expect(open, 'a fill, no edge').toMatch(/\brounded-xl\b[^"]*\bbg-card\b/)
    expect(open).not.toMatch(/\b(border|ring|shadow|outline)(-|\b)/)
    expect(f).not.toMatch(/data-slot=|<a\b|<button\b|<input\b|tabindex/)
    expect(f).toMatch(/data-landing-fake-button=""/)
    // The top bar: the screen's name at the left, the frame's one "Sample" word at the right (part 2b).
    const bar = subtree(f, /<div[^>]*data-landing-how-frame-bar=""[^>]*>/)
    expect(/^<div[^>]*>/.exec(bar)![0]).toMatch(/class="flex items-baseline justify-between\b[^"]*\btext-footnote text-muted-foreground\b/)
    expect(count(f, /data-landing-sample=""/), 'one "Sample" a frame, in its bar').toBe(1)
    expect(bar).toMatch(new RegExp(`<span data-landing-sample="" class="shrink-0">${L.tiles.sample}</span></div>$`))
  }
  // The section's prose is the four lines (the frames are aria-hidden; titles, state words and the door are not prose).
  for (const key of HOW_STEPS) expect(accessibleText(markup(html))).toContain(L.how[key].line)
  if (locale === 'en') expect(HOW_STEPS.reduce((n, key) => n + wordsOf(L.how[key].line), 0), 'the section\'s prose: thirty words at most (e2e (f))').toBeLessThanOrEqual(30)
  expect(html).not.toMatch(/data-state-chip|data-chart|role="img"|<table\b|<canvas\b/)
}

describe('the pinned tree (from md, motion allowed)', () => {
  it('one dark section is a 300svh track (part 7; 400svh before); inside it one sticky stage, never fixed; it starts at step 0', () => {
    const html = render()
    const section = tagWith(html, 'data-landing-section="how"')
    expect(section).toMatch(/data-landing-how="pinned"/)
    expect(section).toMatch(new RegExp(`data-${HOW_STEP_ATTR}="0"`))
    expect(section).toMatch(/class="landing-how relative h-\[300svh\] w-full"/)
    expect(html, 'no other track height').not.toMatch(/h-\[400svh\]/)
    expect(tagWith(html, 'data-landing-how-stage=""')).toMatch(/class="sticky top-0 h-svh w-full"/)
    expect(markup(html)).not.toMatch(/\bfixed\b|position:\s*fixed/)
    expect(html, 'without JavaScript the track is laid out the static way').toMatch(/<noscript><style>\.landing-how\{height:auto!important\}/)
    expect(html, 'without JavaScript the marks sit at the section\'s top').toMatch(/\.landing-how \[data-landing-how-mark\]\{top:0!important\}<\/style><\/noscript>/)
    expectContract(html)
  })

  it('part 7 (the audit\'s rank 10): a zero-height, inert mark a step on the track, at the middle of its share of the travel', () => {
    const html = render()
    const marks = [...html.matchAll(/<span[^>]*data-landing-how-mark="([a-z]+)"[^>]*><\/span>/g)]
    expect(marks.map((m) => m[1]), 'one mark a step, in order').toEqual([...HOW_STEPS])
    expect(stepMiddles(HOW_STARTS), 'the middles: .1, .3, .5 and step four\'s .8').toEqual([0.1, 0.3, 0.5, 0.8])
    marks.forEach((m, i) => {
      const key = HOW_STEPS[i]!
      const tag = m[0]
      expect(tag).toContain(`id="${howMarkId(key)}"`)
      expect(howMarkId(key)).toBe(`how-step-${key}`)
      expect(tag).toMatch(/aria-hidden="true"/)
      expect(tag).toMatch(/\binert\b/)
      expect(tag, 'absolute, zero height, no fill').toMatch(/class="absolute inset-x-0 h-0"/)
      expect(tag, 'the middle of the step\'s share of the travel (the track less the stage\'s 100svh)').toContain(`style="top:calc((100% - 100svh) * ${stepMiddles(HOW_STARTS)[i]})"`)
    })
    // On the section itself (its containing block is the track), before the sticky stage; none inside the stage.
    const stageAt = html.indexOf('data-landing-how-stage=""')
    for (const m of marks) expect(m.index!).toBeLessThan(stageAt)
    expect(subtree(html, /<div[^>]*data-landing-how-stage=""[^>]*>/)).not.toMatch(/data-landing-how-mark/)
    expect(count(html, /\sid="how-step-/), 'one id a step on the page').toBe(4)
  })

  it('part 7 (the audit\'s rank 10): each row\'s title is a plain in-page link inside its h3 — no class, no arrow, nothing visual changes', () => {
    const L = landing('en')
    const html = render()
    const rows = subtrees(html, /<div[^>]*data-landing-step="[a-z]+"[^>]*>/)
    expect(rows).toHaveLength(4)
    rows.forEach((r, i) => {
      const key = HOW_STEPS[i]!
      const h3 = subtree(r, /<h3\b[^>]*>/, 'h3')
      expect(/^<h3[^>]*>/.exec(h3)![0], 'the h3 keeps the title role and the counter').toMatch(
        /^<h3 class="m-0 flex items-baseline gap-3 landing-t-name font-medium before:landing-t-label before:font-normal before:text-muted-foreground before:tabular-nums before:content-\[counter\(landing-step\)\]">$/,
      )
      expect(h3, `${key}: the h3 holds exactly the link, named by the title`).toBe(
        `${/^<h3[^>]*>/.exec(h3)![0]}<a href="#${howMarkId(key)}" data-landing-step-link="${key}">${L.how[key].title.replace(/'/g, '&#x27;')}</a></h3>`,
      )
      expect(count(r, /<a\b/), `${key}: its link (and on step four the door)`).toBe(key === 'delivered' ? 2 : 1)
    })
    // A link, not a button: no data-slot, no class, no underline, no arrow; the door stays the only Button here.
    expect(count(html, /data-landing-step-link="/)).toBe(4)
    for (const a of html.matchAll(/<a\b[^>]*data-landing-step-link="[a-z]+"[^>]*>/g)) expect(a[0]).not.toMatch(/\sclass=|data-slot|data-variant|role=/)
    expect(accessibleText(html)).not.toMatch(/[→↗↓]/)
    expect(count(html, /data-slot="button"/), 'one Button in the section, the door').toBe(1)
  })

  it('stays light: the section\'s own elements plus four screens at their forty-element cap stay under e2e (i)\'s 400', () => {
    // The placeholders here are three elements a screen (a div and two spans); how-frames.test.ts holds each real screen to forty.
    const html = render()
    const own = (html.match(/<[a-z][\w-]*\b/g) ?? []).length - 4 * 3
    expect(own + 4 * 40).toBeLessThan(400)
  })
  it('two columns: the words (the h2 and the rows) on the left, ONE frame with the four screens on the right', () => {
    const html = render()
    const grid = tagWith(html, 'data-landing-how-lit=""')
    expect(grid).toMatch(/max-w-7xl/)
    expect(grid).toMatch(/\bpx-6\b/)
    expect(grid).toMatch(/\bgap-12\b/)
    expect(grid, 'the frame column: 600–720 px from xl (part 2b)').toMatch(/xl:grid-cols-\[minmax\(0,1fr\)_minmax\(600px,720px\)\]/)
    expect(count(html, /data-landing-how-frame=""/), 'one frame').toBe(1)
    expect(html.indexOf('data-landing-how-frame=""'), 'the frame after the words').toBeGreaterThan(html.indexOf('data-landing-how-words=""'))
    const frame = subtree(html, /<div[^>]*data-landing-how-frame=""[^>]*>/)
    // The four screens and their four names, each tagged with its step, stacked in one grid cell.
    expect([...frame.matchAll(/data-how-at="(\d)" data-landing-how-screen="([a-z]+)"/g)].map((m) => [m[1], m[2]])).toEqual(HOW_STEPS.map((k, i) => [String(i), k]))
    expect(count(frame, /class="landing-how-screen min-w-0 \[grid-area:1\/1\]"/)).toBe(4)
    expect(count(frame, /class="landing-how-name \[grid-area:1\/1\]"/)).toBe(4)
    // The screen cell takes the height the stage allows (a minimum, capped), so each screen can fill the frame.
    expect(tagWith(frame, 'data-landing-how-screens=""')).toMatch(/class="grid md:min-h-\[min\(29rem,calc\(82svh_-_6rem\)\)\] xl:min-h-\[min\(30rem,calc\(82svh_-_6rem\)\)\]"/)
    for (const k of HOW_STEPS) expect(frame).toContain(`data-probe="frame-${k}"`)
    for (const k of HOW_STEPS) expect(frame).toContain(`>${SCREEN[k]}</span>`)
    // Each row is tagged with its step too, and folds its line.
    const rows = subtrees(html, /<div[^>]*data-landing-step="[a-z]+"[^>]*>/)
    rows.forEach((r, i) => {
      expect(/^<div[^>]*>/.exec(r)![0]).toMatch(new RegExp(`class="rounded-lg px-4 py-3 landing-how-row" data-landing-step="${HOW_STEPS[i]}" data-how-at="${i}"`))
      expect(r).toMatch(/class="landing-how-line" data-landing-how-line=""/)
      expect(r).toMatch(/class="-mx-1 px-1 min-h-0 overflow-hidden"/)
    })
  })

  it('the entrance: the stage is a <LitOnView>, the frame and the rows enter on it (the frame with the letters)', () => {
    const html = render()
    expect(tagWith(html, 'data-landing-how-frame=""')).toMatch(/landing-how-enter[^"]*"[^>]*style="--enter-delay:0ms"/)
    expect(tagWith(html, 'counter-reset:landing-step')).toMatch(/landing-how-enter[^"]*"[^>]*style="--enter-delay:300ms"/)
  })

  it('reads the same in Turkish: the glosses and the title from messages/tr', () => {
    expectContract(render('tr'), 'tr')
  })
})

describe('the static tree (below md, and under reduced motion)', () => {
  for (const [name, set] of [
    ['below md', () => (s.md = false)],
    ['reduced motion at any width', () => (s.reduce = true)],
    ['a window under 560 px tall (a phone on its side)', () => (s.tall = false)],
  ] as const) {
    it(`${name}: no track, nothing sticky, no step; each row followed by its own frame`, () => {
      set()
      const html = render()
      const section = tagWith(html, 'data-landing-section="how"')
      expect(section).toMatch(/data-landing-how="static"/)
      expect(section).not.toMatch(/data-landing-how-step|h-\[400svh\]|class="[^"]*\blanding-how\b/)
      expect(html).not.toMatch(/\bsticky\b|\bfixed\b|<noscript>/)
      expect(html, 'none of the pinned rules\' classes').not.toMatch(/class="[^"]*\blanding-how-(?:row|line|screen|name)\b/)
      expect(html, 'no step link and no mark: nothing looks like a tab here, and there is no track to jump in').not.toMatch(/data-landing-step-link|data-landing-how-mark|\sid="how-step-/)
      for (const h3 of subtrees(html, /<h3\b[^>]*>/, 'h3')) expect(h3, 'a plain heading').not.toMatch(/<a\b/)
      expectContract(html)
      // Four frames, in the flow, each after its own row and before the next.
      const frames = subtrees(html, /<div[^>]*data-landing-how-frame=""[^>]*>/)
      expect(frames).toHaveLength(4)
      HOW_STEPS.forEach((k, i) => {
        expect(frames[i]).toContain(`data-probe="frame-${k}"`)
        expect(frames[i]).toContain(`data-landing-how-screen="${k}"`)
        expect(frames[i]).toContain(`>${SCREEN[k]}</div>`)
        const at = html.indexOf(`data-landing-step="${k}"`)
        const frame = html.indexOf(`data-probe="frame-${k}"`)
        expect(frame, `${k}: its frame follows it`).toBeGreaterThan(at)
        if (i < 3) expect(frame, `${k}: before the next step`).toBeLessThan(html.indexOf(`data-landing-step="${HOW_STEPS[i + 1]}"`))
      })
      // Every block enters when reached: the h2's and each step's own <LitOnView>.
      expect(count(html, /data-landing-how-lit=""/)).toBe(5)
    })
  }
})

describe('the step from the progress (components/landing/use-section-progress.ts)', () => {
  it('the how section\'s starts (part 7, the audit\'s rank 2): 0–.2, .2–.4, .4–.6, then step four the long end .6–1', () => {
    expect([...HOW_STARTS]).toEqual([0, 0.2, 0.4, 0.6])
    const at = (p: number) => stepAt(p, HOW_STARTS)
    expect([0, 0.1, 0.1999].map(at)).toEqual([0, 0, 0])
    expect([0.2, 0.3, 0.3999].map(at)).toEqual([1, 1, 1])
    expect([0.4, 0.5, 0.5999].map(at)).toEqual([2, 2, 2])
    expect([0.6, 0.8, 1, 1.5].map(at)).toEqual([3, 3, 3, 3])
    expect([-1, Number.NaN].map(at)).toEqual([0, 0])
    expect(stepAt(0.5, []), 'no steps').toBe(0)
  })

  it('the door opens about a screen earlier: at 1440 × 900 (the track\'s top 1710) at scrollY 2790, where it was 3735', () => {
    const vh = 900
    const top = 1710
    const travel = { before: 4 * vh - vh, now: 3 * vh - vh }
    const opens = { before: top + 0.75 * travel.before, now: top + HOW_STARTS[3] * travel.now }
    expect(opens).toEqual({ before: 3735, now: 2790 })
    expect(opens.before - opens.now, 'about a screen').toBe(945)
    // Each of the first three steps gets a fifth of the travel (360 px), step four two fifths (720 px).
    expect([0, 1, 2, 3].map((i) => Math.round(((HOW_STARTS[i + 1] ?? 1) - HOW_STARTS[i]!) * travel.now))).toEqual([360, 360, 360, 720])
  })

  it('equal shares by default: evenStarts(4) is the old quarters, 0–.25, .25–.5, .5–.75, .75–1', () => {
    expect(evenStarts(4)).toEqual([0, 0.25, 0.5, 0.75])
    expect(evenStarts(0)).toEqual([])
    const at = (p: number) => stepAt(p, evenStarts(4))
    expect([0, 0.2499, 0.25, 0.4999, 0.5, 0.74, 0.75, 1].map(at)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
  })

  it('no curve: --p is the share of the travel scrolled (the hero\'s square ease-out would give step four 63 % of the travel, not 40 %)', () => {
    expect([0, 0.25, 0.5, 1].map(linear)).toEqual([0, 0.25, 0.5, 1])
    expect([-0.5, 1.5].map(linear)).toEqual([0, 1])
  })

  it('a jump lands in the middle of the step\'s share — step four at the track\'s top + the travel × 0.8 — and never moves a stage already pinned on that step', () => {
    const track = { top: 1710, travel: 1800 }
    expect([0, 1, 2, 3].map((i) => jumpFor(i, 0, track, HOW_STARTS)), 'from the hero').toEqual([1890, 2250, 2610, 3150])
    expect(jumpFor(3, 0, track, HOW_STARTS)).toBe(1710 + 1800 * 0.8)
    // Pinned on the step already (0 ≤ raw progress ≤ 1): no jump, whatever the place inside the step's share.
    expect(jumpFor(0, 1710, track, HOW_STARTS), 'pinned on step one at its very start').toBeNull()
    expect(jumpFor(1, 2100, track, HOW_STARTS)).toBeNull()
    expect(jumpFor(3, 2800, track, HOW_STARTS)).toBeNull()
    expect(jumpFor(3, 1710 + 1800, track, HOW_STARTS), 'at the very end, still pinned').toBeNull()
    // On another step, or with the stage not pinned (above the track or past it): jump.
    expect(jumpFor(1, 2800, track, HOW_STARTS), 'back from step four to step two').toBe(2250)
    expect(jumpFor(3, 1710 + 1800 + 1, track, HOW_STARTS), 'Shift+Tab from below: the stage scrolled away').toBe(3150)
    expect(jumpFor(0, 1709, track, HOW_STARTS), 'Tab from above: the stage not pinned yet').toBe(1890)
    // Nothing to do: no travel, no such step.
    expect(jumpFor(0, 0, { top: 1710, travel: 0 }, HOW_STARTS)).toBeNull()
    expect([-1, 4, Number.NaN].map((i) => jumpFor(i, 0, track, HOW_STARTS))).toEqual([null, null, null])
  })

  it('the hook\'s toStep: measures the track afresh, jumps at once (never smooth), checks once more on the next frame, and does nothing while inactive', () => {
    const calls: ScrollToOptions[] = []
    const frames: FrameRequestCallback[] = []
    // The window moves where it is sent; the frames wait for `paint()`, as a browser runs them before its next paint.
    const win: { scrollY: number; scrollTo: (o: ScrollToOptions) => void; requestAnimationFrame: (f: FrameRequestCallback) => number } = {
      scrollY: 0,
      scrollTo: (o) => {
        calls.push(o)
        win.scrollY = o.top ?? win.scrollY
      },
      requestAnimationFrame: (f) => frames.push(f),
    }
    const paint = () => frames.splice(0).forEach((f) => f(0))
    // A track 2700 px tall (300svh at 900) whose top is at 1710, its stage 900 px: a travel of 1800 px.
    const root = { getBoundingClientRect: () => ({ top: 1710 - win.scrollY }), offsetHeight: 2700 } as unknown as HTMLElement
    const pin = { offsetHeight: 900 } as unknown as HTMLElement
    const got: Record<string, (i: number) => void> = {}
    const Probe = ({ active, name }: { active: boolean; name: string }) => {
      got[name] = useSectionProgress(active, { section: { current: root }, stage: { current: pin } }, { starts: HOW_STARTS, attr: HOW_STEP_ATTR })
      return null
    }
    renderToStaticMarkup(h('div', null, h(Probe, { active: true, name: 'on' }), h(Probe, { active: false, name: 'off' })))
    vi.stubGlobal('window', win)
    try {
      got.off!(3)
      expect(calls, 'inactive (the static tree): no jump').toEqual([])
      expect(frames, 'and nothing waits for a frame').toEqual([])
      got.on!(3)
      expect(calls).toEqual([{ top: 1710 + 1800 * 0.8, behavior: 'instant' }])
      paint()
      expect(calls, 'the next frame finds the stage pinned on step four: nothing moves').toHaveLength(1)
      // Shift+Tab from below onto the door (the gate fix, 18 Oct 2026): the jump, then the browser's own scroll of the
      // focused door into view carries the window past the track again — the next frame puts it back on step four.
      win.scrollY = 1710 + 2700 + 10
      got.on!(3)
      expect(calls[1]).toEqual({ top: 1710 + 1800 * 0.8, behavior: 'instant' })
      win.scrollY = 1710 + 1800 * 1.127
      paint()
      expect(calls[2], 'carried off the step after the event: back on it before the paint').toEqual({ top: 1710 + 1800 * 0.8, behavior: 'instant' })
      win.scrollY = 3000
      got.on!(3)
      paint()
      expect(calls, 'already pinned on step four: no jump, now or on the next frame').toHaveLength(3)
      got.on!(0)
      expect(calls[3]).toEqual({ top: 1710 + 180, behavior: 'instant' })
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('the h2\'s size: a display line for a column, capped so the longest word fits a phone line', () => {
    expect(howTitleSize('How a transfer works')).toBe('min(clamp(2.25rem, 0.5rem + 4vw, 4.5rem), calc((100vw - 2rem) / 4))')
  })
})

describe('the view trigger (lit-letters.tsx, lit-on-view.tsx, app/globals.css)', () => {
  it('a view-triggered run starts at 0 s (the trigger is the start); the load run keeps LIT_START', () => {
    const title = landing('en').how.title
    const view = litWords(title, 0).flatMap((w) => w.letters.map((x) => x.delayMs))
    const load = litWords(title).flatMap((w) => w.letters.map((x) => x.delayMs))
    expect(Math.min(...view)).toBe(0)
    expect(Math.max(...view)).toBe(Math.round((view.length - 1) * LIT_STEP * 1000))
    expect(Math.min(...load)).toBe(Math.round(LIT_START * 1000))
    expect(load.map((d) => d - Math.round(LIT_START * 1000)), 'the same shuffle').toEqual(view)
  })

  it('reached at 35 % of the viewport (openhome\'s "top 65%"), or once scrolled past', () => {
    expect(LIT_LINE).toBe(0.65)
    expect(LIT_ROOT_MARGIN).toBe('0px 0px -35% 0px')
    expect(reached({ isIntersecting: true, boundingClientRect: { top: 500, bottom: 3000 }, rootBounds: { top: 0 } })).toBe(true)
    expect(reached({ isIntersecting: false, boundingClientRect: { top: 900, bottom: 3000 }, rootBounds: { top: 0 } }), 'still below the line').toBe(false)
    expect(reached({ isIntersecting: false, boundingClientRect: { top: -4000, bottom: -10 }, rootBounds: { top: 0 } }), 'scrolled past').toBe(true)
    expect(reached({ isIntersecting: false, boundingClientRect: { top: 900, bottom: 3000 }, rootBounds: null })).toBe(false)
  })

  it('app/globals.css keys the rows, the screens and the letters on the step and on data-lit — motion only under no-preference', () => {
    const css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')
    for (const n of [0, 1, 2, 3]) expect(css).toContain(`.landing-how[data-landing-how-step="${n}"] [data-how-at="${n}"]`)
    expect(css).toMatch(/\.landing-how \.landing-how-row:focus-within \{\s*--how-on: 1;\s*--how-row: 1fr;/)
    expect(css).toMatch(/\.landing-how \.landing-how-row \{\s*background-color: color-mix\(in oklch, var\(--accent-ui\)/)
    expect(css).toMatch(/\.landing-how \.landing-how-line \{\s*display: grid;\s*grid-template-rows: var\(--how-row, 0fr\);/)
    expect(css).toMatch(/translate: 0 calc\(\(1 - var\(--how-on, 0\)\) \* 12px\);/)
    expect(css).toContain('.landing-lit[data-lit] > span > span')
    expect(css).toContain('.landing-lit[data-lit-on="view"]:not([data-lit]) > span > span')
    // Every transition and animation of the section sits inside the no-preference block.
    const block = css.slice(css.indexOf('"How a transfer works" (components/landing/how-scene.tsx'), css.indexOf('PRINT. The buyer'))
    const motion = block.slice(block.indexOf('@media (prefers-reduced-motion: no-preference)'))
    expect(block.slice(0, block.indexOf('@media (prefers-reduced-motion: no-preference)'))).not.toMatch(/\b(transition|animation)\s*:/)
    expect(motion).toMatch(/transition: grid-template-rows 0\.4s/)
    expect(motion).toMatch(/transition: opacity 0\.35s ease-out, translate 0\.35s ease-out/)
    expect(motion).toMatch(/animation: landing-enter 0\.6s/)
    // No line, no edge, no filter anywhere in it.
    expect(block).not.toMatch(/\b(border|outline|box-shadow|text-decoration|filter)\s*:/)
  })
})

describe('part 9: the rows\' arithmetic at the landing\'s editorial scale, and the stage\'s top (how-scene.tsx\'s header)', () => {
  const css = readFileSync(join(ROOT, 'app', 'globals.css'), 'utf8')
  /** A step of the scale as app/globals.css declares it — its clamp on `[data-landing]`, its utility's leading — at a
   *  window `w` px wide: the size and the line box, in px. */
  function scale(name: 'name' | 'label' | 'line') {
    const m = new RegExp(`--landing-${name}: clamp\\(([\\d.]+)rem, ([\\d.]+)rem \\+ ([\\d.]+)vw, ([\\d.]+)rem\\);`).exec(css)
    const lh = new RegExp(`@utility landing-t-${name} \\{\\s*font-size: var\\(--landing-${name}\\);\\s*line-height: ([\\d.]+);`).exec(css)
    if (!m || !lh) throw new Error(`app/globals.css: --landing-${name} on [data-landing] and @utility landing-t-${name}`)
    const [min, base, vw, max] = m.slice(1, 5).map(Number) as [number, number, number, number]
    return (w: number) => {
      const size = Math.min(max * 16, Math.max(min * 16, base * 16 + (vw / 100) * w))
      return { size, box: size * Number(lh[1]) }
    }
  }
  const NAME = scale('name')
  const LABEL = scale('label')
  const LINE = scale('line')
  const r1 = (n: number) => Math.round(n * 10) / 10
  /** A spacing class's px (Tailwind's 4 px step), read off the markup the rows render. */
  const px = (cls: string, prefix: string) => Number(new RegExp(`(?:^|\\s)${prefix}-(\\d+)(?:\\s|$)`).exec(cls)![1]) * 4

  const html = render()
  const row = /^<div class="([^"]*)"/.exec(subtree(html, /<div[^>]*data-landing-step="offer"[^>]*>/))![1]!
  const titleRow = /<div class="(flex flex-wrap items-baseline justify-between [^"]*)"/.exec(html)![1]!
  const lineP = /<p class="([^"]*landing-t-line[^"]*)"/.exec(html)![1]!
  const lineFoot = /<div class="(pb-\d+)"><p class="m-0 pt-2 landing-t-line/.exec(html)![1]!
  const door = /class="([^"]*)"/.exec(tagWith(html, 'data-landing-cta="request-access-outline"'))![1]!
  const list = /<ol role="list" class="([^"]*)"/.exec(html)![1]!
  const words = /<div class="([^"]*)" data-landing-how-words=""/.exec(html)![1]!
  const SPACE = {
    rowY: px(row, 'py'), // 12, top and foot
    wrapGap: px(titleRow, 'gap-y'), // 4: a state word on its own line
    linePad: px(lineP, 'pt') + px(lineFoot, 'pb'), // 8 + 4
    door: px(door, 'mt') + 44, // mt-3 + the door's h-11
    rowsGap: px(list, 'gap'), // 4
    h2Gap: px(words, 'gap'), // 32
  }

  /** The words block at a window (w × h): the h2's lines (`clamp(2.25rem, 0.5rem + 4vw, 4.5rem)` at a 1.04 leading,
   *  capped by the longest word, howTitleSize), the gap, the four rows — `wraps`: the rows whose state word takes its
   *  own line; `lines`: each row's line count when lit. A row's title line is the name's line box (the state word and
   *  the counter, baseline-aligned beside it, sit inside it). */
  function block(w: number, h2Lines: number, wraps: readonly number[], lines: readonly number[] = [1, 1, 1, 1]) {
    const h2 = h2Lines * Math.min(Math.max(36, 8 + 0.04 * w), 72, (w - 32) / 4) * 1.04
    const folded = (i: number) => 2 * SPACE.rowY + NAME(w).box + (wraps.includes(i) ? SPACE.wrapGap + LABEL(w).box : 0)
    const opened = (i: number) => SPACE.linePad + lines[i]! * LINE(w).box + (i === 3 ? SPACE.door : 0)
    const stack = (lit: number) => [0, 1, 2, 3].reduce((n, i) => n + folded(i) + (i === lit ? opened(i) : 0), 0) + 3 * SPACE.rowsGap
    return { h2, folded: folded(0), wrapped: folded(2), lit: opened(0), litFour: opened(3), stack: [0, 1, 2, 3].map(stack), words: [0, 1, 2, 3].map((n) => h2 + SPACE.h2Gap + stack(n)) }
  }
  /** The stage's top padding, `pt-[max(3rem,calc(50svh_-_16.5rem))]`: what centres a 33 rem block, never under 3 rem. */
  const top = (h: number) => Math.max(48, h / 2 - 16.5 * 16)
  /** The pinned frame from `xl`: its bar (`lg:pt-6` + the footnote's 18 px line) and the screen cell's capped minimum. */
  const frame = (h: number) => 24 + 18 + Math.min(30 * 16, 0.82 * h - 6 * 16)

  it('the spacing the arithmetic reads is the markup\'s: py-3 rows gap-1 apart, a wrapped state word gap-y-1 under, the line pt-2 + pb-1, the door mt-3 + 44, the h2 gap-8 above', () => {
    expect(SPACE).toEqual({ rowY: 12, wrapGap: 4, linePad: 12, door: 56, rowsGap: 4, h2Gap: 32 })
    expect(row).toBe('rounded-lg px-4 py-3 landing-how-row')
  })

  it('the scale\'s computed steps (globals.css, lane A): name 24.6 · 23.2 · 21, label 16.3 · 15.7 · 14.8, line 19.6 · 18.6 · 17.1 at 1728 · 1440 · 1000', () => {
    expect([1728, 1440, 1000].map((w) => r1(NAME(w).size))).toEqual([24.6, 23.2, 21])
    expect([1728, 1440, 1000].map((w) => r1(LABEL(w).size))).toEqual([16.3, 15.7, 14.8])
    expect([1728, 1440, 1000].map((w) => r1(LINE(w).size))).toEqual([19.6, 18.6, 17.1])
  })

  it('1728 × 975 (the founder\'s window): folded 53.6, row three 80.3 (its state word on its own line), the stack 293.5 / 349.5 — the words block about the frame\'s height', () => {
    const b = block(1728, 2, [2])
    expect([b.folded, b.wrapped, b.lit, b.litFour].map(r1)).toEqual([53.6, 80.3, 40.5, 96.5])
    expect(b.stack.map(r1)).toEqual([293.5, 293.5, 293.5, 349.5])
    expect(b.words.map(r1)).toEqual([475.3, 475.3, 475.3, 531.3])
    expect(frame(975)).toBe(522)
    expect(Math.abs(b.words[3]! - frame(975)), 'the two columns within 10 px of one height').toBeLessThan(10)
    // The stage's top centres the 33 rem block: 223.5 above the frame, 229.5 under it (175.5 / 277.5 before).
    expect(top(975)).toBe(223.5)
    expect(r1(975 - top(975) - frame(975))).toBe(229.5)
    expect(r1(top(975) + b.words[3]!), 'step four\'s door row ends inside the stage\'s pb-12').toBe(754.8)
    expect(top(975) + b.words[3]!).toBeLessThanOrEqual(975 - 48)
  })

  it('1440 × 900: folded 51.8, row three 77.8, the stack 284.3 / 340.3; the frame (522) still the taller; the top 186, the foot 192', () => {
    const b = block(1440, 2, [2])
    expect([b.folded, b.wrapped, b.lit, b.litFour].map(r1)).toEqual([51.8, 77.8, 39, 95])
    expect(b.stack.map(r1)).toEqual([284.3, 284.3, 284.3, 340.3])
    expect(b.words.map(r1)).toEqual([452.8, 452.8, 452.8, 508.8])
    expect(frame(900)).toBe(522)
    expect(b.words[3]).toBeLessThan(frame(900))
    expect([top(900), 900 - top(900) - frame(900)]).toEqual([186, 192])
    expect(top(810), 'the e2e window: about part 2b\'s 18svh (145.8)').toBe(141)
  })

  it('the lowest pinned windows (under 624 px tall the top is 3 rem): 1000 × 560 ends at 506.2 with step four open, 768 × 560 at 527.9 — both inside the window', () => {
    expect(top(560)).toBe(48)
    expect(top(624), 'where the centring takes over').toBe(48)
    const pane = block(1000, 2, [2])
    expect([pane.folded, pane.wrapped, pane.litFour].map(r1)).toEqual([49.2, 73.9, 92.8])
    expect(pane.stack.map(r1)).toEqual([270.3, 270.3, 270.3, 326.3])
    expect(r1(top(560) + pane.words[3]!)).toBe(506.2)
    expect(top(560) + pane.words[3]!, '1000 × 560: inside the stage\'s pb-12').toBeLessThanOrEqual(560 - 48)
    // 768 × 560: rows three and four drop their state word; the lines of steps one, three and four take two lines.
    const narrow = block(768, 2, [2, 3], [2, 1, 2, 2])
    expect(r1(top(560) + narrow.words[3]!)).toBe(527.9)
    expect(top(560) + narrow.words[3]!, '768 × 560: inside the window').toBeLessThanOrEqual(560)
    // Part 2b's 18svh top would have put step four's door row past the window there (580.7).
    expect(0.18 * 560 + narrow.words[3]!).toBeGreaterThan(560)
  })

  it('the stage carries the centring top, and nothing else of part 2b\'s placing changed', () => {
    const grid = tagWith(html, 'data-landing-how-lit=""')
    expect(grid).toMatch(/\bpt-\[max\(3rem,calc\(50svh_-_16\.5rem\)\)\]/)
    expect(grid).not.toMatch(/pt-\[18svh\]/)
    expect(grid, 'a padding, not a centred grid: nothing glides when a row opens').toMatch(/\bcontent-start items-start\b/)
    expect(grid).toMatch(/\bpb-12\b/)
  })
})
