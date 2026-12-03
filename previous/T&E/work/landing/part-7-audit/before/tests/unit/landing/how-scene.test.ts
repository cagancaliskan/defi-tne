/* <HowScene> — "How a transfer works" (components/landing/how-scene.tsx; the landing rebuild, part 2, 17 Oct 2026, lane
   L-HOW). Rendered to static markup — `createElement`, not JSX, as tests/unit/landing/hero-scene.test.ts does.

     · THE PINNED TREE (from `md`, motion allowed): one dark section (`data-theme="dark"`) that is a 400svh track, one
       sticky stage (never `fixed`), `data-landing-how-step="0"` on the section, the four rows (`[data-landing-step]`
       with the right state code and gloss, the counter number, never a digit), ONE frame holding the four screens,
       `aria-hidden` and `inert`, no control and no `data-slot` inside it, the outline door on step four only, the h2
       a <LitLetters trigger="view">, and the <noscript> fallback;
     · THE STATIC TREE (below `md`, under reduced motion at any width, and in a window under 560 px tall): no track,
       nothing sticky, no step, each row followed by ITS frame (four frames), every frame `aria-hidden`;
     · THE MATHS (components/landing/use-section-progress.ts): the quarters of `--p`, no curve by default;
     · THE VIEW TRIGGER (components/landing/lit-letters.tsx, lit-on-view.tsx): the run starts at 0 s, the wrapper waits
       for `data-lit`, a block scrolled past counts as reached; and the CSS that keys it all (app/globals.css).

   The media queries are mocked at the hook (components/ui/marquee-utils/use-media-query.ts), as in hero-scene.test.ts.
   The frames are placeholders here: the real ones are async server components (components/landing/how-frames/*, lane
   L-FRAMES), which a static render cannot run; each placeholder carries a drawn "button" (a span without `data-slot`)
   and a figure inside `[data-landing-data]`, like the real screens.

   PART 2B (17 Oct 2026, lane L-FRAMES-2; the founder: the screens were "too small and too bad whitespace usage"): the
   frame is 600–720 px from `xl` (560–640 before), the pinned screen cell takes the height the stage allows (a capped
   minimum from `md`), and the frame's top bar carries the one "Sample" word (`landing.tiles.sample`) at the right of
   the screen's name — once a frame, in both trees. */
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
const { HOW_STATE, HOW_STEPS, HOW_STEP_ATTR } = await import('@/components/landing/how-steps')
const { stepAt, linear } = await import('@/components/landing/use-section-progress')
const { litWords, LIT_START, LIT_STEP } = await import('@/components/landing/lit-letters')
const { reached, LIT_LINE, LIT_ROOT_MARGIN } = await import('@/components/landing/lit-on-view')

const ROOT = join(__dirname, '..', '..', '..')
type Locale = 'en' | 'tr'
type HowWords = { title: string } & Record<(typeof HOW_STEPS)[number], { title: string; line: string }>
const landing = (l: Locale) =>
  JSON.parse(readFileSync(join(ROOT, 'messages', l, 'landing.json'), 'utf8')) as { requestAccess: string; how: HowWords; tiles: { sample: string } }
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
    expect(st, `${key}: no frame inside the step`).not.toMatch(/data-landing-how-frame/)
  })
  expect(html, 'the counter is reset on the list').toMatch(/<ol[^>]*\[counter-reset:landing-step\]/)
  expect(count(html, /\[counter-increment:landing-step\]/)).toBe(4)

  // The one door: the stock outline Button over the locale Link, on step four only.
  expect(count(html, /data-landing-cta="request-access-outline"/)).toBe(1)
  const door = tagWith(html, 'data-landing-cta="request-access-outline"')
  expect(door).toMatch(/href="\/signup"/)
  expect(door).toMatch(/data-slot="button"/)
  expect(door, 'a fill, no border (17 Oct 2026)').toMatch(/data-variant="secondary"/)
  expect(door).toMatch(/\bh-11\b/)
  expect(door).toMatch(/\brounded-lg\b/)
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
  expect(html).not.toMatch(/data-state-chip|data-chart|role="img"|<table\b|<canvas\b/)
}

describe('the pinned tree (from md, motion allowed)', () => {
  it('one dark section is a 400svh track; inside it one sticky stage, never fixed; it starts at step 0', () => {
    const html = render()
    const section = tagWith(html, 'data-landing-section="how"')
    expect(section).toMatch(/data-landing-how="pinned"/)
    expect(section).toMatch(new RegExp(`data-${HOW_STEP_ATTR}="0"`))
    expect(section).toMatch(/class="landing-how relative h-\[400svh\] w-full"/)
    expect(tagWith(html, 'data-landing-how-stage=""')).toMatch(/class="sticky top-0 h-svh w-full"/)
    expect(markup(html)).not.toMatch(/\bfixed\b|position:\s*fixed/)
    expect(html, 'without JavaScript the track is laid out the static way').toMatch(/<noscript><style>\.landing-how\{height:auto!important\}/)
    expectContract(html)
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
  it('the quarters of --p: 0–.25, .25–.5, .5–.75, .75–1, held to the last step at the end', () => {
    const at = (p: number) => stepAt(p, 4)
    expect([0, 0.1, 0.2499].map(at)).toEqual([0, 0, 0])
    expect([0.25, 0.4, 0.4999].map(at)).toEqual([1, 1, 1])
    expect([0.5, 0.74].map(at)).toEqual([2, 2])
    expect([0.75, 0.9, 1, 1.5].map(at)).toEqual([3, 3, 3, 3])
    expect([-1, Number.NaN].map(at)).toEqual([0, 0])
    expect(stepAt(0.5, 0)).toBe(0)
  })

  it('no curve by default: each step gets a quarter of the track (an ease-out would give the last one most of it)', () => {
    expect([0, 0.25, 0.5, 1].map(linear)).toEqual([0, 0.25, 0.5, 1])
    expect([-0.5, 1.5].map(linear)).toEqual([0, 1])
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
