/* THE LANDING PAGE, SIGNED OUT, in both locales (Round 3 · Stage 10, lane B, 10 Oct 2026;
   LANDING-PLAN.md §3–§6; STAGE10-SPEC "The DOM contract" and lane B item 2).

   `/` is no longer one screen (that was W4-L3, front-door.spec.ts's first describe). It is a
   hero, the four steps of a transfer (since part 2, 17 Oct 2026, the first section after the hero), who it is for
   (since part 3, 17 Oct 2026, right after the steps: the first light section) and a closing door. (The published band
   that followed "who" is retired, 17 Oct 2026, part 4: the hero's bento shows the index and the header's Prices link goes
   to /series. "What we never do" is removed, 17 Oct 2026, part 4: the founder, not a necessary part of a landing page; the
   hero's never line under its button carries the promise. The five questions are removed, 17 Oct 2026, part 5: the founder,
   below the readers only the closing; the header's third link goes to the readers, `#who`.) The hero is
   the page's FIRST SCREEN and holds the T6 budget
   (e2e/budgets.ts P01 — `fold: 'title'`, measured by budgets.spec.ts); everything below it is
   held HERE, not by the template formula (founder, 10 Oct 2026: landing plan approved as planned,
   D1). Read from the DOM contract the page is built to:

     main[data-landing]                         wraps the content inside the signed-out frame
     section[data-landing-section=…]            hero · how · who · closing
     a[data-landing-cta="request-access"]       the page's ONE filled button, in the hero
     a[data-landing-cta="request-access-outline"]   the outline repeats ("how" card 4, "closing")
     a[data-landing-link=…]                     signup · how · provider · waitlist
     [data-landing-band]                        the hero's bento grid (the element that carries [data-landing-tiles]): the
                                                beacon's "band" target since part 4, 17 Oct 2026; `inert` until the first
                                                scroll brings the tiles in
     [data-landing-step=…] + one [data-landing-state]  the four steps of "how", each naming its state
                                                in one word (Round 4, D4/D5: no chip anywhere on the page)
     [data-landing-how=pinned|static]           "how" (part 2, 17 Oct 2026): the pinned tree (from md, motion allowed)
                                                — a 400svh track, one sticky [data-landing-how-stage], the step 0 … 3 in
                                                `data-landing-how-step` on the section, the active row raised and open,
                                                the matching [data-landing-how-screen] shown in the one
                                                [data-landing-how-frame]; or the static tree (below md, reduced motion)
                                                — each step followed by its own frame, in the flow
     [data-landing-reader=…]                    "who" (part 3, 17 Oct 2026; redesigned in part 3b, the same day): one row
                                                a reader (people · teams · providers), each its OWN shape
                                                ([data-landing-who-screen] + `data-landing-who-shape` phone · desk ·
                                                letter, aria-hidden and inert), its own composition (phone right, desk
                                                below a band, letter left) and its own animation (`data-landing-who-anim`
                                                choose · path · sign); one outline door a reader (a[data-landing-link]);
                                                `.landing-rise` parts rise in when the row gets `data-lit`
     section[data-landing-section="closing"]    the closing (part 5, 17 Oct 2026: the page's set piece; part 5d, the
                                                same day: the sign-off; part 5e: a pixel field of our lockup; part 5f,
                                                the same day: the hero's grammar mirrored and the house matrix): IN THE
                                                FLOW (no track, nothing sticky, no `--p`); ONE
                                                [data-landing-closing-stage] (at least one screen) holding the words
                                                ([data-landing-closing-words]: a <LitOnView> at the content edge — the
                                                lit h2, then ONE row [data-landing-closing-row]: the outline door and the
                                                waitlist line beside it) over the band ([data-landing-closing-figure]:
                                                the stage's backdrop at its foot, full-bleed, holding
                                                [data-landing-closing-canvas], empty until the band is reached, then
                                                ONE canvas in an aria-hidden box — a dot-matrix chart that writes the
                                                lockup and goes back, on a loop; `data-loop` chart · write · hold ·
                                                dissolve, or `still`); no form (the prices row is removed, part 5f)
     [data-landing-hero=scroll|static]          the hero (part 1c, 16 Oct 2026, the openhome-literal first
                                                screen): the scroll tree, or the static tree under reduced motion;
                                                one dark surface (`data-theme="dark"`) in both themes (part 1e)
     [data-landing-morph=start|moving|end]      the first scroll's position (part 1e): the scroll tree's section
     [data-landing-stage]                       the dark stage: sticky through the track, in the flow when static
     [data-landing-hero-layer]                  the hero layer on it: h1 + lede + Request access + the band
     [data-landing-hero-text]                   the room: h1, lede, Request access, the never line (it fades out);
                                                centred in the stage, over the band (part 1g)
     [data-landing-band-figure]                 the band, the stage's backdrop (part 1g): absolute at its foot, under
                                                the room; [data-landing-chart-move] inside it is the one masked element
     .landing-lit > span > span                 the h1's letters, lighting up in a shuffled order
     [data-chart][data-landing-figure]          the figure: the price index as a full-bleed chart, one canvas,
                                                role=img, the page's one chart; it travels into the index tile
     [data-landing-tile-caption]                the chart's caption, in the index tile only: the series, the latest value, the day
     [data-landing-tiles] > [data-landing-tile=…]   the five bento cells the first scroll brings in
     [data-landing-chart-slot]                  the index tile's place for the chart at the end of the track
     header[data-landing-header] a[data-wordmark] + img[data-brand-mark="dark"]   the overlay header, the
                                                reversed Open lockup in both themes (part 1e)
     header a[data-landing-nav-link=…]          how · prices · who (from md)

   What is held:
     (a) zero requests off the app's own origin while the page loads and is read to the bottom;
         the first-party beacon posts a "view", and a "band" once the hero's bento is half seen and shown (after the
         first scroll);
     (b) retired with the published band (17 Oct 2026, part 4);
     (c) the number strings of every figure on the page are identical in EN and TR;
     (d) the first screen: exactly one filled button, at most five controls;
     (e) at 390 the page never scrolls sideways, and the one filled button is on the first screen;
     (f) every section below the hero: at most one button (the who section three, one outline door a reader — the
         founder, 17 Oct 2026, part 3b), at most 30 words of running prose
         (English; headings, controls, the state words and [data-landing-data] are not
         prose — the same reading as measure.ts §Prose, plus the section titles), and no section holds
         a chip (Round 4, D4: the steps name their states as words);
     (g) the doors point where they say: provider → /contact?about=provider, prices (the header) → /series, …;
     (h) the words the page must never say (plan §5 "Never say"; both locales);
     (i) the landing rebuild, part 1c (16 Oct 2026): one h1 in the hero, named by `landing.hero.title`
         exactly, its letters lighting up; one chart on the page, the hero's canvas chart (part 1d), named by
         `landing.hero.figureLabel`, full-bleed at the foot of the stage, drawn and then still, and a
         hero light enough to scroll (fewer than 400 elements, none with a filter, one canvas); five tiles;
         part 1g (17 Oct 2026): the band is the stage's backdrop — 62svh from md (380 px floor), 50svh at 390
         (280 px floor), under the room, which is centred in the stage and stands on it; no candle and not the
         end dot above Request access's bottom edge; no red pixel on the chart; one masked element, the chart's
         moving wrapper; the same backdrop in the static tree;
         the first scroll (part 1e: nothing scales as a layer) — at the top `start`, the words whole, the
         tiles behind the stage; at the end of the track `end`, the words gone, the chart inside the index
         tile's slot (4 px), every tile shown and inside the screen, still one chart; scrolled back, `start`
         again; under reduced motion no sticky or fixed layer, the tiles in the flow, one chart and every
         letter solid; at 390 no sideways scroll and the h1 inside the screen; the overlay header draws the
         reversed Open lockup, 32 px tall, its three links and one door, on the same dark stage in either
         theme; a stranger with no cookie follows the operating system (no `data-theme` on <html>);
         part 2 (17 Oct 2026), "How a transfer works": pinned, never fixed; scrolled to each quarter of its track the
         step is 0 … 3, the matching screen is the one shown and the matching row the raised one; scrolled back, the
         same; the heading's letters lit once the section is reached; below md and under reduced motion no pin and
         four frames in the flow; the section lighter than 400 elements, none with a filter;
         part 3 (17 Oct 2026), "Who it is for": right after the how section, in the page's own theme (no
         `data-theme`); three reader rows in the founder's order; part 3b (the same day, the founder: the readers
         "cannot be easily visibly seperated", the doors "hard to notice"): three SHAPES in order — a phone, a desk, a
         letter — each a picture (aria-hidden, inert, nothing to press, no chart or picture); the phone RIGHT of its
         words, the desk BELOW its words at the row's full width, the letter LEFT of its words (every shape below its
         words at 390); three outline doors, one a reader, 44 px, never a request-access door; a row reached rises in
         and runs its own animation — the chosen answer reaches the primary fill, every path line opacity 1, the
         letter's state opacity 1, within 2.5 s; under reduced motion everything is there at once;
         part 5 (17 Oct 2026), the closing: the last section, the third dark island, the lede as its h2; ONE
         aria-hidden canvas that is no chart; until part 5e it ended on the mark — the three bars white, the ground
         between them, drawn at once and still under reduced motion (part 5's pinned 220svh track, which part 5b
         kept with the message at the left, the form at the right and the mark at the band's bottom right, is retired
         in part 5d); part 5b (the same day, the founder: "the graph you created looks independent from the part it
         belongs … in the hero section we made this graph thing a "candle graph""): the canvas is the stage's BACKDROP
         — the band at its foot, absolute, from the left edge of the screen to the right, max(260px, 50svh), under the
         words; until part 5e, once revealed, the band showed the hero's candles (green rises, no white bar);
         part 5d (the same day, the founder: "it looks like you randomly places assets here, and also that morph into
         the T&E logo from candle graph is requiring too much scroll, it can be a one time only animation which happens
         automatically maybe"): no track and no `position: sticky` in the section; the words a centred column (the h2,
         the door, the waitlist line, each centred on the screen's axis) over the band, the mark (until part 5e)
         CENTRED under them with at least 32 px of air, the prices row after the stage at the content edge (part 5d's
         clock — field → forming → mark — is retired in part 5e); part 5e (the same day, the founder, shown the
         catalog's candidates: "pixel flow field may be good"): the band's figure is the catalog's Pixel Flow Field
         shaped from our lockup — nothing mounted in the band until it is reached; then ONE canvas in an aria-hidden
         box, and within 4 s, with no further scroll, near-white pixels in the canvas's middle rows at 15 / 35 / 50 /
         65 / 85 % of its width (±5 %: the mark, then the wordmark) and none above or below the lockup's place; no
         pixel with a hue; the lockup under the words with at least 24 px of air; scrolled away and back, the lockup
         standing at once (the re-form plays once); under reduced motion the lockup painted at once and still; at 390
         the words, then the band with the lockup across it, inside the screen; part 5f (the same day, the founder:
         "the location and placement of assets is terrible … make it automatically repeating animation which represents
         the trading graphs but writing exchangeof.ai with themselves … that placement of the title and button and call
         to action must be remaked", and of the prices row: "remove that"): the words a block LEFT at the content edge —
         the h2, then the door and the waitlist line on ONE row (the same top from md); no form in the section; the band
         `max(340px, 56svh)` from md (`max(300px, 52svh)` below); the field replaced by the house matrix: reached, with
         no further scroll and no pointer, `data-loop` runs chart → write → hold within 8 s — in CHART no near-white
         pixel and no red one (the up bars the hero's green), in HOLD near-white pixels in the canvas's middle rows at
         15 / 35 / 50 / 65 / 85 % of its width and none above or below the lockup's place, no green — then dissolve →
         chart; off screen the canvas is not redrawn, and back on screen the tape runs again; under reduced motion
         `data-loop="still"` and the lockup painted at once and still; at 390 the words, then the band.

   Not run here: it needs the production build on :3100 (playwright.config.ts). Verified with
   `npx playwright test --list`. Every string it compares to is read from the messages files. */
import { expect, test, type Locator, type Page } from '@playwright/test'

import { LOCKUP_SIZE, matrixGrid } from '../../lib/landing/closing-matrix'
import { routes } from '../../lib/routes'
import { baseURL } from '../fixtures/auth'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'

isolateJourney(test)

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

/** The sections of the page, in the order it draws them. */
const SECTIONS = ['hero', 'how', 'who', 'closing'] as const
const BELOW_THE_HERO = SECTIONS.slice(1)
const STEPS = ['offer', 'buy', 'consent', 'delivered'] as const
/** The state each step names, as its code and its gloss key in `messages/<locale>/states.json`. */
const STEP_STATE: Record<(typeof STEPS)[number], { code: string; key: string }> = {
  offer: { code: 'listed', key: 'listing.listed' },
  buy: { code: 'matched', key: 'slice.matched' },
  consent: { code: 'consented', key: 'slice.consented' },
  delivered: { code: 'settled', key: 'slice.settled' },
}

const section = (page: Page, name: (typeof SECTIONS)[number]): Locator => page.locator(`main[data-landing] section[data-landing-section="${name}"]`)

/** Open `/<locale>` and wait until the page is the landing page, not the shell around it. */
async function openLanding(page: Page, locale: Locale): Promise<void> {
  await page.goto(`/${locale}`)
  await expect(page.locator('main[data-landing]')).toBeVisible()
  await expect(section(page, 'hero')).toBeVisible()
}

/** Read the page top to bottom, so anything that loads on scroll has loaded. */
async function readToTheBottom(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const step = Math.max(300, Math.floor(window.innerHeight * 0.8))
    for (let y = 0; y < document.documentElement.scrollHeight + step; y += step) {
      window.scrollTo(0, y)
      await new Promise((r) => setTimeout(r, 120))
    }
    window.scrollTo(0, 0)
  })
}

/** The first screen once the chart has finished drawing (part 1g: the band is the stage's backdrop, the room over it):
 *  the band's box and stacking, the room's stacking and middle, Request access's and the h1's bottom edges, the
 *  topmost painted row of the canvas in CSS px, the canvas's red pixels, and which elements in the hero carry a mask. */
async function firstScreen(page: Page) {
  const hero = section(page, 'hero')
  await expect(hero.locator('[data-chart][data-landing-figure]')).toHaveAttribute('data-reveal', 'done', { timeout: 10_000 })
  return hero.evaluate((root) => {
    const stage = root.querySelector('[data-landing-stage]')!.getBoundingClientRect()
    const bandEl = root.querySelector<HTMLElement>('[data-landing-band-figure]')!
    const band = bandEl.getBoundingClientRect()
    const text = root.querySelector<HTMLElement>('[data-landing-hero-text]')!
    const first = text.firstElementChild!.getBoundingClientRect()
    const last = text.lastElementChild!.getBoundingClientRect()
    const canvas = root.querySelector('canvas')!
    const box = canvas.getBoundingClientRect()
    const d = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let row = -1
    let rowCentre = -1
    let red = 0
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue
      const px = i / 4
      const r = Math.floor(px / canvas.width)
      const col = px % canvas.width
      if (row < 0) row = r
      // the middle half of the columns: the part of the band under the centred text
      if (rowCentre < 0 && col >= canvas.width * 0.25 && col <= canvas.width * 0.75) rowCentre = r
      if (d[i]! - Math.max(d[i + 1]!, d[i + 2]!) > 32) red++
    }
    const masked = [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))].filter((el) => {
      const cs = getComputedStyle(el)
      return [cs.maskImage, cs.getPropertyValue('-webkit-mask-image')].some((m) => m && m !== 'none')
    })
    return {
      vw: document.documentElement.clientWidth,
      vh: window.innerHeight,
      stage: { top: stage.top, bottom: stage.bottom },
      band: { top: band.top, bottom: band.bottom, left: band.left, right: band.right, height: band.height, position: getComputedStyle(bandEl).position, z: getComputedStyle(bandEl).zIndex },
      room: { z: getComputedStyle(text).zIndex, middle: (first.top + last.bottom) / 2 },
      ctaBottom: root.querySelector('a[data-landing-cta="request-access"]')!.getBoundingClientRect().bottom,
      h1Bottom: root.querySelector('h1')!.getBoundingClientRect().bottom,
      candleTop: row < 0 ? null : box.top + row * (box.height / canvas.height),
      candleTopCentre: rowCentre < 0 ? null : box.top + rowCentre * (box.height / canvas.height),
      red,
      masked: masked.map((el) => Object.keys(el.dataset).join(' ')),
    }
  })
}

/** What every tree holds of the backdrop (part 1g), at a band `share` of the screen's height with a `floor` in px. */
function expectBackdrop(at: Awaited<ReturnType<typeof firstScreen>>, share: number, floor: number): void {
  expect(at.band.position, 'the band is the stage\'s backdrop, out of the flow').toBe('absolute')
  expect(Math.round(at.band.left), 'from the left edge').toBe(0)
  expect(Math.round(at.band.right), 'to the right edge').toBe(at.vw)
  expect(Math.round(at.band.bottom), 'touching the stage\'s bottom edge').toBe(Math.round(at.stage.bottom))
  expect(Math.abs(at.band.height - Math.max(floor, at.vh * share)), `${share * 100}svh, never under ${floor} px`).toBeLessThan(1)
  expect(Number(at.band.z), 'the band under the room').toBeLessThan(Number(at.room.z))
  expect(Math.abs(at.room.middle - (at.stage.top + Math.min(at.stage.bottom, at.stage.top + at.vh)) / 2), 'the room centred in the stage').toBeLessThanOrEqual(2)
  expect(at.band.top, 'the room\'s lower part stands on the band').toBeLessThan(at.ctaBottom)
  expect(at.candleTop, 'the chart is drawn').not.toBeNull()
  if (at.vw >= 768) {
    // Since part 1g the text bends into the visual: under the centred text columns the candles stay below Request
    // access; the latest, highest candles at the right rise into the room, but never into the h1.
    expect(at.candleTopCentre ?? at.candleTop!, 'under the text columns no candle reaches above Request access').toBeGreaterThan(at.ctaBottom)
    expect(at.candleTop!, 'the rising right side stays below the h1').toBeGreaterThan(at.h1Bottom)
    expect(at.candleTop!, 'and does rise into the room: the blend').toBeLessThan(at.ctaBottom)
  } else {
    expect(at.candleTop!, 'on a phone the text spans the width: no candle above Request access\'s bottom edge').toBeGreaterThan(at.ctaBottom)
  }
  expect(at.red, 'no red on the chart (the founder, 17 Oct 2026)').toBe(0)
  expect(at.masked, 'one masked element: the chart\'s moving wrapper').toEqual(['landingChartMove'])
}

/** "How a transfer works" laid out the static way (below md, and at every width under reduced motion): no track, nothing
 *  sticky or fixed, no step attribute, and each of the four steps followed in the flow by its own frame. */
async function expectStaticHow(page: Page): Promise<void> {
  const how = section(page, 'how')
  await expect(how).toHaveAttribute('data-landing-how', 'static')
  await expect(how, 'the same dark island as the hero').toHaveAttribute('data-theme', 'dark')
  await expect(how, 'no step: nothing reads a position').not.toHaveAttribute('data-landing-how-step')
  const laid = await how.evaluate((root) => {
    const pinned = [root, ...Array.from(root.querySelectorAll('*'))]
      .filter((el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position))
      .map((el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el).position}`)
    const steps = Array.from(root.querySelectorAll<HTMLElement>('[data-landing-step]'))
    const frames = Array.from(root.querySelectorAll<HTMLElement>('[data-landing-how-frame]'))
    const order = steps.map((step, i) => {
      const frame = frames[i]
      if (!frame) return `${step.dataset.landingStep}: no frame`
      const a = step.getBoundingClientRect()
      const b = frame.getBoundingClientRect()
      const next = steps[i + 1]?.getBoundingClientRect()
      if (b.top < a.bottom - 0.5) return `${step.dataset.landingStep}: its frame is not under it`
      if (next && next.top < b.bottom - 0.5) return `${step.dataset.landingStep}: the next step starts before its frame ends`
      if (frame.contains(step) || step.contains(frame)) return `${step.dataset.landingStep}: the frame and the step are nested`
      return ''
    })
    return {
      pinned,
      steps: steps.length,
      frames: frames.length,
      screens: frames.map((f) => f.querySelector('[data-landing-how-screen]')?.getAttribute('data-landing-how-screen') ?? null),
      hidden: frames.map((f) => f.getAttribute('aria-hidden')),
      order: order.filter(Boolean),
      height: (root as HTMLElement).offsetHeight,
    }
  })
  expect(laid.pinned, 'nothing pinned').toEqual([])
  expect(laid.steps).toBe(4)
  expect(laid.frames, 'four frames in the flow').toBe(4)
  expect(laid.screens, 'each frame shows its own step\'s screen').toEqual([...STEPS])
  expect(laid.hidden, 'every frame is a picture: aria-hidden').toEqual(['true', 'true', 'true', 'true'])
  expect(laid.order, 'each step, then its frame, in the flow').toEqual([])
}

/* The closing's matrix (part 5f, 17 Oct 2026: a dot-matrix chart that writes our lockup and goes back, on a loop, at the
   stage's foot): where the lockup stands on its canvas — the 400 × 49 lockup (the header's, with 40-unit margins)
   contained and centred in the band (lib/landing/closing-matrix.ts fitLockup) — and what the canvas has painted, read
   back from its pixels in the SAME evaluate as the loop's phase (`data-loop`), so no frame can paint between the two. */

/** The five windows the lockup is read in, as shares of the canvas's width: the mark (15 %), then the wordmark. Each
 *  window is ±5 % wide, so it holds glyphs whatever the gaps between letters and cells. */
const LOCKUP_WINDOWS = [0.15, 0.35, 0.5, 0.65, 0.85] as const

type MatrixRead = {
  /** The wrapper's `data-loop`, read in the same task as the pixels. */
  loop: string | null
  /** Near-white pixels in each of LOCKUP_WINDOWS, in the canvas's middle rows (40 … 60 % of its height). */
  windows: number[]
  /** Near-white pixels anywhere (alpha ≥ 230, every channel ≥ 200: the lockup's white, never a bar's grey). */
  white: number
  /** Near-white pixels more than two cell steps above or below the lockup's box. */
  outside: number
  /** Pixels whose green leads by more than 40 (the up bars), and whose red does (never). */
  green: number
  red: number
  painted: number
}

/** The matrix's canvas, its painted pixels read with the loop's phase. */
async function matrixPixels(page: Page): Promise<MatrixRead> {
  const canvas = section(page, 'closing').locator('[data-landing-closing-canvas] canvas')
  const box = await canvas.evaluate((c: HTMLCanvasElement) => ({ w: c.clientWidth, h: c.clientHeight }))
  const step = matrixGrid(box.w, box.h).step
  return canvas.evaluate(
    (c: HTMLCanvasElement, a: { windows: readonly number[]; step: number; ratio: number }) => {
      const loop = c.closest('[data-landing-closing-canvas]')?.getAttribute('data-loop') ?? null
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
      const k = c.width / Math.max(1, c.clientWidth)
      const tall = Math.min(c.width * a.ratio, c.height)
      const top = (c.height - tall) / 2 - 2 * a.step * k
      const bottom = (c.height + tall) / 2 + 2 * a.step * k
      const windows = a.windows.map(() => 0)
      let white = 0
      let outside = 0
      let green = 0
      let red = 0
      let painted = 0
      for (let y = 0; y < c.height; y++) {
        for (let x = 0; x < c.width; x++) {
          const i = (y * c.width + x) * 4
          if (!d[i + 3]) continue
          painted++
          if (d[i + 1]! - Math.max(d[i]!, d[i + 2]!) > 40) green++
          if (d[i]! - Math.max(d[i + 1]!, d[i + 2]!) > 40) red++
          if (d[i + 3]! < 230 || Math.min(d[i]!, d[i + 1]!, d[i + 2]!) < 200) continue
          white++
          if (y < top || y > bottom) outside++
          if (y < c.height * 0.4 || y > c.height * 0.6) continue
          a.windows.forEach((share, n) => {
            if (Math.abs(x / c.width - share) <= 0.05) windows[n] = windows[n]! + 1
          })
        }
      }
      return { loop, windows, white, outside, green, red, painted }
    },
    { windows: LOCKUP_WINDOWS, step, ratio: LOCKUP_SIZE.height / LOCKUP_SIZE.width },
  )
}
/** The lockup stands, white: near-white in every window, none away from its place, no green (every cell home). */
function lockupStands(r: MatrixRead): boolean {
  return r.windows.every((n) => n > 0) && r.outside === 0 && r.green === 0 && r.red === 0
}
/** The chart runs: bars painted, the up bars green, no white and no red. */
function chartRuns(r: MatrixRead): boolean {
  return r.painted > 0 && r.green > 0 && r.white === 0 && r.red === 0
}
/** The lockup's box on the screen (CSS px, the viewport's): the band's width × 49 / 400, centred in its height; and the
 *  top of its first glyph row (the mark's top bar, 5 of its 49 units down). */
async function lockupOnScreen(page: Page): Promise<{ top: number; bottom: number; firstGlyph: number }> {
  const r = await section(page, 'closing')
    .locator('[data-landing-closing-canvas] canvas')
    .evaluate((c: HTMLCanvasElement) => {
      const b = c.getBoundingClientRect()
      return { top: b.top, width: b.width, height: b.height }
    })
  const tall = Math.min((r.width * LOCKUP_SIZE.height) / LOCKUP_SIZE.width, r.height)
  const top = r.top + (r.height - tall) / 2
  return { top, bottom: top + tall, firstGlyph: top + (tall * 5) / LOCKUP_SIZE.height }
}
/** A hash of the canvas's pixels: unchanged means nothing was redrawn differently. */
async function matrixHash(page: Page): Promise<number> {
  return section(page, 'closing')
    .locator('[data-landing-closing-canvas] canvas')
    .evaluate((c: HTMLCanvasElement) => {
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
      let sum = 0
      for (let i = 3; i < d.length; i += 4) if (d[i]) sum = (sum + d[i]! * ((i >> 2) % 9973) + d[i - 1]!) % 1_000_003
      return sum
    })
}
/** Start writing down every `data-loop` the matrix's wrapper takes (before the reach: the wrapper is there already). */
async function recordLoop(page: Page): Promise<void> {
  await section(page, 'closing')
    .locator('[data-landing-closing-canvas]')
    .evaluate((el) => {
      const w = window as unknown as { __closingLoop: string[] }
      w.__closingLoop = []
      const note = () => {
        const state = el.getAttribute('data-loop')
        if (state && w.__closingLoop[w.__closingLoop.length - 1] !== state) w.__closingLoop.push(state)
      }
      note()
      new MutationObserver(note).observe(el, { attributes: true, attributeFilter: ['data-loop'] })
    })
}
/** The phases the matrix has shown since recordLoop, in order (a repeat collapsed). */
async function loopSeen(page: Page): Promise<string[]> {
  return page.evaluate(() => [...((window as unknown as { __closingLoop?: string[] }).__closingLoop ?? [])])
}
/** Put the closing's stage at the top of the screen, once (the reach: the words' and then the band's top past 65 %). */
async function reachClosing(page: Page): Promise<number> {
  return section(page, 'closing').evaluate((root) => {
    const stage = root.querySelector('[data-landing-closing-stage]')!
    window.scrollTo(0, Math.round(stage.getBoundingClientRect().top + window.scrollY))
    return window.scrollY
  })
}

// ── the structure ────────────────────────────────────────────────────────────────────────────────

test.describe('/ — the landing page, signed out', () => {
  test.use({ viewport: { width: 1440, height: 810 } })

  test('four sections in order, and the hero is an h1', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)

    const names = await page.locator('main[data-landing] section[data-landing-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-section')))
    expect(names, 'the sections, in the order the plan draws them').toEqual([...SECTIONS])
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(section(page, 'hero').getByRole('heading', { level: 1 })).toBeVisible()
    // The frame is the signed-out frame: the legal line is in the footer, outside <main>.
    await expect(page.getByRole('contentinfo').getByText(msg(locale, 'auth', 'shared.legalLine'), { exact: true })).toBeVisible()
  })

  // ── (a) nothing from anyone else ───────────────────────────────────────────────────────────────

  test('(a) every request while it loads and is read goes to the app\'s own origin', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const seen: string[] = []
    page.on('request', (req) => {
      const url = req.url()
      if (!/^(data|blob|about):/.test(url)) seen.push(`${req.method()} ${url}`)
    })
    await openLanding(page, locale)
    await readToTheBottom(page)
    await page.waitForLoadState('networkidle')
    const origin = new URL(page.url()).origin
    const offOrigin = seen.filter((r) => new URL(r.slice(r.indexOf(' ') + 1)).origin !== origin)
    expect(seen.length, 'the page made requests at all').toBeGreaterThan(0)
    expect(offOrigin, 'CSP is strict: no CDN image, font, script or beacon').toEqual([])
  })

  test('(a) the first-party beacon: one "view" when it opens, one "band" when the hero\'s bento is half seen and shown', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const isBeacon = (r: { method(): string; url(): string }) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/v1/landing/beacon'
    const isEvent = (event: 'view' | 'band') => (r: { method(): string; url(): string; postData(): string | null }) => isBeacon(r) && (r.postData() ?? '').includes(`"${event}"`)
    const posts: { url: string; body: string }[] = []
    page.on('request', (r) => {
      if (isBeacon(r)) posts.push({ url: r.url(), body: r.postData() ?? '' })
    })
    const view = page.waitForRequest(isEvent('view'))
    await openLanding(page, locale)
    expect(JSON.parse((await view).postData() ?? '{}'), 'the body is the event and the language, nothing else').toEqual({ event: 'view', locale })

    // At the top the bento is on screen behind the words, but inert and unseen: it is not a "band" yet.
    const band = page.locator('[data-landing-band]')
    await expect(band, 'one target: the hero\'s bento grid').toHaveCount(1)
    await expect(band).toHaveAttribute('data-landing-tiles', '')
    await expect(band).toHaveAttribute('inert', '')
    await page.waitForTimeout(1_000)
    expect(posts.filter((p) => p.body.includes('"band"')), 'no band before the first scroll').toHaveLength(0)

    // The first scroll: to the end of the hero's track, where the tiles are all in and the bento is not inert.
    const seen = page.waitForRequest(isEvent('band'))
    await page.locator('main[data-landing] section[data-landing-section="hero"]').evaluate((el) => {
      const stage = el.querySelector<HTMLElement>('[data-landing-stage]')!
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + (el as HTMLElement).offsetHeight - stage.offsetHeight)
    })
    expect(JSON.parse((await seen).postData() ?? '{}')).toEqual({ event: 'band', locale })
    await expect(band, 'it was posted once the bento was shown').not.toHaveAttribute('inert')

    for (const p of posts) expect(new URL(p.url).search, 'the beacon URL carries no query, no id').toBe('')
    expect(posts.filter((p) => p.body.includes('"view"')), 'one view').toHaveLength(1)
    expect(posts.filter((p) => p.body.includes('"band"')).length, 'the band, the first time only').toBeLessThanOrEqual(1)
  })

  // ── (d) the first screen ───────────────────────────────────────────────────────────────────────

  test('(d) the first screen: exactly one filled button, in the hero, and at most five controls', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)

    // The page's ONE filled button — measure.ts' selector — counted in <main> and in the header.
    const FILLED = '[data-slot="button"][data-variant="default"]'
    await expect(page.locator(`main ${FILLED}`)).toHaveCount(1)
    await expect(page.locator(`header ${FILLED}`), 'T6: "Request access" is the page\'s one filled button, and the header does not add a second').toHaveCount(0)
    const cta = section(page, 'hero').locator('a[data-landing-cta="request-access"]')
    await expect(cta).toHaveCount(1)
    await expect(cta).toHaveText(msg(locale, 'landing', 'requestAccess'))
    await expect(cta).toHaveAttribute('href', `/${locale}${routes.auth.signup}`)
    await expect(cta).toHaveAttribute('data-variant', 'default')

    // Every other call to action is an outline Button or a link.
    const outlines = page.locator('main a[data-landing-cta="request-access-outline"]')
    expect(await outlines.count(), 'card 4 of "how", and "closing"').toBe(2)
    for (const o of await outlines.all()) {
      await expect(o).toHaveAttribute('data-variant', 'outline')
      await expect(o).toHaveAttribute('href', `/${locale}${routes.auth.signup}`)
    }

    // Controls on the first screen of the hero (measure.ts CONTROL, visible, top above the fold).
    const controls = await section(page, 'hero').evaluate((root) => {
      const CONTROL = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="tab"], [role="combobox"], [role="radio"], [role="checkbox"], [role="switch"], [role="menuitem"]'
      const vh = window.innerHeight
      const shown = (el: Element) => {
        const r = el.getBoundingClientRect()
        const cs = getComputedStyle(el)
        return r.width >= 2 && r.height >= 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('[hidden], [aria-hidden="true"]')
      }
      return Array.from(root.querySelectorAll(CONTROL))
        .filter(shown)
        .filter((el) => el.getBoundingClientRect().top < vh)
        .map((el) => `${el.tagName.toLowerCase()}:${(el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 30)}`)
    })
    expect(controls.length, `controls on the first screen: ${controls.join(' | ')}`).toBeLessThanOrEqual(5)
    /* Part 1c (16 Oct 2026): the openhome-literal first screen holds ONE control, Request access. The
       bento behind the stage is inert and aria-hidden until the tiles start to show (part 1e, hero-scene.tsx). */
    expect(controls, 'Request access, nothing else').toEqual([`a:${msg(locale, 'landing', 'requestAccess')}`])
  })

  // ── (f) below the hero ─────────────────────────────────────────────────────────────────────────

  /* Buttons a section may hold (outside a form). One by default; the who section three — founder, 17 Oct 2026 (part
     3b): the three readers' doors must be seen — one outline door a reader, three in the who section. */
  const BUTTONS: Record<string, number> = { who: 3 }

  test('(f) each section below the hero holds at most one button (the who section three, one door a reader), no form submit, at most 30 words of prose, and no chip', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)

    const report = await page.evaluate((names) => {
      const words = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
      /* Not prose: headings, controls, chips, a step's state word, the published data. (The questions' folds, whose summary
         and closed body were also left out, are removed, 17 Oct 2026, part 5: no `details` is drawn on the page.) */
      const NOT_PROSE = 'h1, h2, h3, h4, h5, h6, a, button, [data-slot="button"], [data-state-chip], [data-landing-state], [data-landing-data], [data-figure-cell], footer, script, style, noscript, [aria-hidden="true"]'
      const visible = (el: Element) => {
        const r = el.getBoundingClientRect()
        const cs = getComputedStyle(el)
        return r.width >= 1 && r.height >= 1 && cs.visibility !== 'hidden' && cs.display !== 'none'
      }
      return names.map((name) => {
        const root = document.querySelector(`main[data-landing] section[data-landing-section="${name}"]`)
        if (!root) return { name, found: false, buttons: 0, submits: 0, words: 0, chips: 0 }
        /* A form's submit is counted on its own — a form's submit is the form's, not a second door. Round 4 · Part 2
           (L-PRICES) put the weekly prices form in the closing; since 17 Oct 2026 (part 5f; the founder, shown the
           row: "remove that") the landing holds NO form, so every section's count is zero. */
        const controls = Array.from(root.querySelectorAll('[data-slot="button"], button')).filter(visible)
        const submits = controls.filter((el) => el.closest('form') !== null).length
        const buttons = controls.length - submits
        let n = 0
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
        for (let t = walk.nextNode(); t; t = walk.nextNode()) {
          const el = t.parentElement
          if (!el || el.closest(NOT_PROSE) || !visible(el)) continue
          n += words(t.textContent ?? '')
        }
        return { name, found: true, buttons, submits, words: n, chips: root.querySelectorAll('[data-state-chip]').length }
      })
    }, [...BELOW_THE_HERO])

    for (const r of report) {
      expect(r.found, `section ${r.name} is drawn`).toBe(true)
      expect(r.buttons, `section ${r.name}: buttons`).toBeLessThanOrEqual(BUTTONS[r.name] ?? 1)
      expect(r.submits, `section ${r.name}: no form on the landing since 17 Oct 2026 (part 5f)`).toBe(0)
      if (locale === 'en') expect(r.words, `section ${r.name}: words of prose`).toBeLessThanOrEqual(30)
      expect(r.chips, `section ${r.name}: no chip (a state is named in words)`).toBe(0)
    }
    await expect(section(page, 'hero').locator('[data-state-chip]'), 'no chip in the hero').toHaveCount(0)
    await expect(page.locator('main[data-landing] [data-state-chip]'), 'no chip anywhere on the page').toHaveCount(0)
  })

  test('(f) "how": four steps, each naming its state in one word, with no chip and no number', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    for (const step of STEPS) {
      const card = section(page, 'how').locator(`[data-landing-step="${step}"]`)
      await expect(card, `step ${step}`).toHaveCount(1)
      const word = card.locator('[data-landing-state]')
      await expect(word, `step ${step}: one state word`).toHaveCount(1)
      await expect(word, `step ${step}: the code travels in the attribute`).toHaveAttribute('data-landing-state', STEP_STATE[step].code)
      await expect(word, `step ${step}: the gloss the Market's chip carries`).toHaveText(msg(locale, 'states', STEP_STATE[step].key))
      await expect(card.locator('[data-state-chip]'), `step ${step}: no chip`).toHaveCount(0)
      const text = (await card.textContent()) ?? ''
      expect(text, `step ${step}: no digit anywhere on the card`).not.toMatch(/\p{Nd}/u)
    }
    // Only the last card carries a door (outline).
    await expect(section(page, 'how').locator('a[data-landing-cta="request-access-outline"]')).toHaveCount(1)
    await expect(section(page, 'how').locator('[data-landing-step="delivered"] a[data-landing-cta="request-access-outline"]')).toHaveCount(1)
  })

  // ── (g) the doors ──────────────────────────────────────────────────────────────────────────────

  test('(g) the provider door points at the contact page\'s provider state; prices at /series; the method at the method', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)

    const provider = page.locator('main a[data-landing-link="provider"]')
    await expect(provider).toHaveCount(1)
    await expect(provider).toHaveAttribute('href', `/${locale}${routes.forProviders()}`)
    expect(`/${locale}${routes.forProviders()}`).toBe(`/${locale}/contact?about=provider`)

    // Prices: the header's link, the page's one door to /series since part 4 (17 Oct 2026) retired the band.
    const prices = page.locator('header a[data-landing-nav-link="prices"]')
    await expect(prices, 'one door to Prices, in the header').toHaveCount(1)
    await expect(prices).toHaveAttribute('href', `/${locale}${routes.prices}`)
    expect(routes.prices).toBe('/series')

    // The method: the footer's link (the fees door went with "What we never do", 17 Oct 2026, part 4).
    const method = page.locator(`footer a[href$="${routes.method}"]`)
    expect(await method.count(), 'at least one door to the method, in the footer').toBeGreaterThan(0)
    for (const a of await method.all()) await expect(a).toHaveAttribute('href', `/${locale}${routes.method}`)

    // The existing line for a person not ready for an account is still there, and still goes to the waitlist form.
    await expect(page.locator('main a[data-landing-link="waitlist"]')).toHaveAttribute('href', `/${locale}${routes.joinWaitlist()}`)
  })

  test('(g) the provider door opens the provider page', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    await page.locator('main a[data-landing-link="provider"]').click()
    await page.waitForURL((u) => u.pathname === `/${locale}${routes.contact}` && u.searchParams.get('about') === 'provider')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(msg(locale, 'auth', 'contact.titleProvider'))
  })

  // ── (h) the words it never says ────────────────────────────────────────────────────────────────

  test('(h) the page never says what the plan forbids', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)

    /* Every text node on the page (they are in the markup and in the accessibility tree); script, style
       and noscript are not text. `credits` is one of the three things we never hold (invariant 14); it was
       allowed where it is negated — first in "What we never do" (removed 17 Oct 2026, part 4), then in the
       questions' folds (removed 17 Oct 2026, part 5) — and no sentence on the page negates it now, so every
       word here is held with no allowance. The footer is not the page's copy: it is the signed-out frame's
       legal line on every signed-out page ("…not investment advice", a required disclaimer that lint:copy
       already holds), so it is not read here. */
    const all = await page.evaluate(() => {
      const skip = 'script, style, noscript, template, footer'
      const parts: string[] = []
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      for (let t = walk.nextNode(); t; t = walk.nextNode()) {
        const el = t.parentElement
        if (!el || el.closest(skip)) continue
        parts.push(t.textContent ?? '')
      }
      return parts.join(' ').replace(/\s+/g, ' ')
    })

    const lower = (s: string) => (locale === 'tr' ? s.toLocaleLowerCase('tr') : s.toLowerCase())
    const EN: { word: string; re: RegExp }[] = [
      { word: 'demo', re: /\bdemos?\b/ },
      { word: 'Friday', re: /\bfridays?\b/ },
      { word: 'officer', re: /\bofficers?\b/ },
      { word: 'marketplace', re: /\bmarketplaces?\b/ },
      { word: 'credits', re: /\bcredits?\b/ },
      { word: 'discount', re: /\bdiscount(s|ed)?\b/ },
      { word: 'guaranteed', re: /\bguarantee[sd]?\b/ },
      { word: 'investment', re: /\binvest(ment|ments|ing|ors?)?\b/ },
    ]
    /* Turkish: whole words in Unicode letters (JS `\b` is ASCII-only), as lint:copy bounds them.
       `getiri` (a return) is held with its noun endings and never as a bare prefix, because the
       verb `getir-` (bring) shares it: "taahhüdü getirin", "getirir", "geri getirilemez". */
    const L = '[\\p{L}\\p{N}_]'
    const word = (body: string) => new RegExp(`(?<!${L})(?:${body})(?!${L})`, 'u')
    const TR: { word: string; re: RegExp }[] = [
      { word: 'getiri', re: word('getiri(?:si|sini|sinin|ler|leri|lerin|lerini|ye|yi|nin|de|den)?') },
      { word: 'yatırım', re: word('yatırım\\p{L}*') },
      { word: 'indirim', re: word('indirim\\p{L}*') },
      { word: 'ikinci el', re: word('ikinci\\s+el(?:de|den|e|i|in)?') },
      { word: 'tasarruf', re: word('tasarruf\\p{L}*') },
      { word: 'garantili', re: word('garantili\\p{L}*') },
    ]
    const found: string[] = []
    const text = lower(all)
    for (const { word, re } of locale === 'tr' ? TR : EN) {
      const m = re.exec(text)
      if (m) found.push(`${word} («${text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30)}»)`)
    }
    expect(found, 'plan §5 "Never say"').toEqual([])
  })

  // ── (i) the landing rebuild, part 1c: the overlay header, the lit title, the figure, the tiles ──

  test('(i) the overlay header: the reversed Open lockup goes home, three links, one door, no fill and no hairline', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const header = page.getByRole('banner')
    await expect(header).toHaveCount(1)

    const home = header.locator('a[data-wordmark]')
    await expect(home).toHaveCount(1)
    await expect(home).toHaveAttribute('href', new RegExp(`^/${locale}/?$`))
    await expect(home).toHaveAccessibleName(msg(locale, 'landing', 'header.home'))

    /* One lockup, the reversed Open one (part 1e, the founder: "use that logo on navbar and make our logo a bit
       bigger"): the ground under the header is the dark stage in both themes, and the page shows no other mark. */
    const marks = header.locator('img[data-brand-mark]')
    await expect(marks).toHaveCount(1)
    await expect(marks).toHaveAttribute('data-brand-mark', 'dark')
    await expect(marks).toHaveAttribute('alt', '')
    await expect(marks).toHaveAttribute('src', '/brand/lockup-open-white.svg')
    await expect(page.locator('img[src*="/brand/"]'), 'the one brand element on the page').toHaveCount(1)
    const box = await marks.boundingBox()
    expect(Math.round(box!.height), 'the lockup at 32 px tall').toBe(32)
    expect(Math.round(box!.width), 'at the file\'s own 320 : 49').toBe(209)

    // An overlay: laid over the stage, no fill of its own and no hairline under it.
    const look = await header.evaluate((el) => {
      const cs = getComputedStyle(el)
      return { position: cs.position, top: el.getBoundingClientRect().top, bg: cs.backgroundColor, border: cs.borderBottomWidth }
    })
    expect(look.position).toBe('absolute')
    expect(look.top).toBe(0)
    expect(look.bg, 'no fill').toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/)
    expect(look.border, 'no hairline').toBe('0px')

    // The three links (from md), in the house idiom: no underline, an in-page anchor or Prices.
    const nav = header.locator('a[data-landing-nav-link]')
    expect(await nav.evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-nav-link')))).toEqual(['how', 'prices', 'who'])
    await expect(header.locator('a[data-landing-nav-link="how"]')).toHaveAttribute('href', '#how')
    await expect(header.locator('a[data-landing-nav-link="how"]')).toHaveText(msg(locale, 'landing', 'how.title'))
    await expect(header.locator('a[data-landing-nav-link="prices"]')).toHaveAttribute('href', `/${locale}${routes.prices}`)
    await expect(header.locator('a[data-landing-nav-link="prices"]')).toHaveText(msg(locale, 'landing', 'header.nav.prices'))
    await expect(header.locator('a[data-landing-nav-link="who"]')).toHaveAttribute('href', '#who')
    await expect(header.locator('a[data-landing-nav-link="who"]')).toHaveText(msg(locale, 'landing', 'who.title'))
    await expect(page.locator('#how'), 'the anchor lands on the steps').toHaveCount(1)
    await expect(page.locator('#who'), 'the anchor lands on the readers').toHaveCount(1)
    for (const a of await nav.all()) expect(await a.evaluate((e) => getComputedStyle(e).textDecorationLine)).toBe('none')

    // One door, the ghost Sign in; nothing filled in the header.
    const doors = header.locator('[data-signed-out-doors]')
    await expect(doors.getByRole('link')).toHaveCount(1)
    await expect(doors.getByRole('link', { name: msg(locale, 'nav', 'items.login') })).toHaveAttribute('data-variant', 'ghost')
    await expect(header.locator('[data-slot="button"][data-variant="default"]')).toHaveCount(0)
  })

  test('(i) exactly one h1, in the hero, named by the title exactly; one no-wrap group a word', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const title = msg(locale, 'landing', 'hero.title')
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
    const h1 = section(page, 'hero').getByRole('heading', { level: 1 })
    await expect(h1).toHaveCount(1)
    await expect(h1).toHaveAccessibleName(title)
    await expect(h1.locator('span.inline-block.whitespace-nowrap')).toHaveCount(title.split(' ').length)
    await expect(h1.locator('.landing-lit > span > span')).toHaveCount(Array.from(title.replace(/ /g, '')).length)
    await page.waitForTimeout(2_500) // the last letter has lit (1.2 s + the shuffle + 0.5 s)
    await expect(h1).toHaveAccessibleName(title)
    const dim = await h1.locator('.landing-lit > span > span').evaluateAll((els) => els.filter((e) => getComputedStyle(e).opacity !== '1').length)
    expect(dim, 'every letter is solid once the reveal has run').toBe(0)
  })

  test('(i) one chart on the page: the hero\'s canvas chart, full-bleed at the foot of the stage, named by the figure label', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    await expect(page.locator('[data-chart]'), 'the budget allows one chart on the landing').toHaveCount(1)
    const figure = section(page, 'hero').locator('[data-chart][data-landing-figure]')
    await expect(figure).toHaveCount(1)
    await expect(figure).toHaveAttribute('role', 'img')
    await expect(figure).toHaveAccessibleName(msg(locale, 'landing', 'hero.figureLabel'))
    await expect(figure.locator('canvas')).toHaveCount(1)
    // Inside the image: the canvas and, at most, the marks' words (the sell / buy story) — no other node, no digit.
    const inside = await figure.evaluate((el) => ({
      others: Array.from(el.children).filter((c) => c.tagName !== 'CANVAS' && !c.hasAttribute('data-chart-mark')).length,
      digit: /\p{Nd}/u.test(el.textContent ?? ''),
    }))
    expect(inside, 'the canvas and the marks\' words, nothing else, no digit').toEqual({ others: 0, digit: false })

    // Full-bleed: from the left edge of the screen to the right edge, touching the stage's bottom edge, 62svh (part 1g).
    const box = await figure.evaluate((el) => {
      const r = el.getBoundingClientRect()
      const stage = el.closest('[data-landing-stage]')!.getBoundingClientRect()
      return { left: r.left, right: r.right, bottom: r.bottom, height: r.height, stageBottom: stage.bottom, vw: document.documentElement.clientWidth, vh: window.innerHeight }
    })
    expect(Math.round(box.left), 'from the left edge').toBe(0)
    expect(Math.round(box.right), 'to the right edge').toBe(box.vw)
    expect(Math.round(box.bottom), 'touching the stage\'s bottom edge').toBe(Math.round(box.stageBottom))
    expect(Math.abs(box.height - Math.max(380, box.vh * 0.62)), '62svh, never under 380 px').toBeLessThan(1)

    // The caption is DOM beside the band, outside the image, its figures inside [data-landing-data].
    // Since part 1f the caption lives only in the index tile (the band on the first screen carries none).
    const caption = section(page, 'hero').locator('[data-landing-tile-caption] [data-landing-data]')
    await expect(caption).toHaveCount(1)
    await expect(caption.locator('[data-figure-cell="landing:hero:figure"]')).toHaveCount(1)
    await expect(caption.locator('time')).toHaveCount(1)
    await expect(caption).toContainText(msg(locale, 'landing', 'hero.figure.latest'))

    // Drawn (from 1.6 s after mount), then still: nothing on the canvas changes once the reveal is done.
    await expect(figure).toHaveAttribute('data-reveal', 'done', { timeout: 10_000 })
    const painted = () =>
      figure.locator('canvas').evaluate((c: HTMLCanvasElement) => {
        const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
        let n = 0
        let sum = 0
        for (let i = 3; i < d.length; i += 4) {
          if (!d[i]) continue
          n++
          sum = (sum + d[i]! * ((i >> 2) % 9973)) % 1_000_003
        }
        return { n, sum }
      })
    const drawn = await painted()
    expect(drawn.n, 'the chart is drawn').toBeGreaterThan(0)
    await page.waitForTimeout(500)
    expect(await painted(), 'then still: nothing redrawn').toEqual(drawn)
  })

  test('(i) the chart is the stage\'s backdrop: under the centred room, no candle above Request access, no red', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    expectBackdrop(await firstScreen(page), 0.62, 380)
  })

  test('(i) the hero is light: fewer than 400 elements, none with a filter, one canvas, one chart', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const weight = await section(page, 'hero').evaluate((hero) => {
      const all = Array.from(hero.querySelectorAll('*'))
      return {
        elements: all.length,
        filtered: all.filter((el) => {
          const f = getComputedStyle(el).filter
          return (f && f !== 'none') || el.hasAttribute('filter')
        }).map((el) => el.tagName.toLowerCase()),
        canvases: hero.querySelectorAll('canvas').length,
        charts: hero.querySelectorAll('[data-chart]').length,
      }
    })
    expect(weight.elements, 'the LED matrix put 2,359 nodes here; the canvas chart puts two').toBeLessThan(400)
    expect(weight.filtered, 'no CSS or SVG filter in the hero').toEqual([])
    expect(weight.canvases).toBe(1)
    expect(weight.charts).toBe(1)
  })

  test('(i) the first scroll: the chart travels into the index tile while the words fade, and it runs back', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const hero = section(page, 'hero')
    await expect(hero).toHaveAttribute('data-landing-hero', 'scroll')
    await expect(hero, 'one dark surface: the stage and the bento').toHaveAttribute('data-theme', 'dark')
    const grid = hero.locator('[data-landing-tiles]')
    const tiles = grid.locator(':scope > [data-landing-tile]')
    await expect(tiles).toHaveCount(5)
    expect(await tiles.evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-tile')))).toEqual(['index', 'consent', 'audiences', 'ticket', 'quotes'])
    const text = hero.locator('[data-landing-hero-text]')
    const opacity = (l: Locator) => l.evaluate((el) => Number(getComputedStyle(el).opacity))

    // Pinned, never fixed; no ancestor of the stage clips, transforms or filters it.
    const pin = await hero.locator('[data-landing-stage]').evaluate((el) => {
      const out: string[] = []
      for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const cs = getComputedStyle(a)
        if (cs.overflow !== 'visible' || cs.transform !== 'none' || cs.filter !== 'none') out.push(`${a.tagName.toLowerCase()} ${cs.overflow} ${cs.transform} ${cs.filter}`)
      }
      return { position: getComputedStyle(el).position, ancestors: out }
    })
    expect(pin).toEqual({ position: 'sticky', ancestors: [] })

    // At the top: start, the words whole, the tiles behind the stage — unseen, inert and hidden.
    await expect(hero).toHaveAttribute('data-landing-morph', 'start')
    expect(await opacity(text)).toBe(1)
    await expect(grid).toHaveAttribute('aria-hidden', 'true')
    await expect(grid).toHaveAttribute('inert', '')
    expect(await tiles.evaluateAll((els) => els.map((e) => Number(getComputedStyle(e).opacity))), 'no tile shows yet').toEqual([0, 0, 0, 0, 0])

    // The end of the track: its top plus its travel (its height less the stage's).
    const travelTo = (where: 'end' | 'top') =>
      hero.evaluate((el, w) => {
        const r = el.getBoundingClientRect()
        const stage = el.querySelector<HTMLElement>('[data-landing-stage]')!
        window.scrollTo(0, w === 'top' ? 0 : r.top + window.scrollY + (el as HTMLElement).offsetHeight - stage.offsetHeight)
      }, where)
    await travelTo('end')
    await expect(hero).toHaveAttribute('data-landing-morph', 'end')
    await expect.poll(() => opacity(text), 'the words are gone').toBe(0)
    await expect(hero.locator('a[data-landing-cta="request-access"]'), 'Request access cannot be reached behind the tiles').toBeHidden()
    await expect(grid).not.toHaveAttribute('aria-hidden')
    await expect(grid).not.toHaveAttribute('inert')

    // The chart sits in the index tile's slot, within 4 px on every side; the page still holds one chart.
    const fit = await hero.evaluate((el) => {
      const c = el.querySelector('[data-chart]')!.getBoundingClientRect()
      const w = el.querySelector('[data-landing-chart-move]')!.getBoundingClientRect()
      const f = el.querySelector('[data-landing-band-frame]')!.getBoundingClientRect()
      const s = el.querySelector('[data-landing-chart-slot]')!.getBoundingClientRect()
      const t = el.querySelector('[data-landing-tiles] > [data-landing-tile="index"]')!.getBoundingClientRect()
      const off = (r: DOMRect) => Math.max(Math.abs(r.left - s.left), Math.abs(r.top - s.top), Math.abs(r.right - s.right), Math.abs(r.bottom - s.bottom))
      return {
        off: off(c),
        wrapperOff: off(w),
        aspectOff: Math.abs(s.width / s.height - f.width / f.height),
        inTile: s.left >= t.left - 0.5 && s.top >= t.top - 0.5 && s.right <= t.right + 0.5 && s.bottom <= t.bottom + 0.5,
        width: s.width,
      }
    })
    expect(fit.width, 'the slot is sized').toBeGreaterThan(120)
    expect(fit.off, 'the chart lands in the slot').toBeLessThanOrEqual(4)
    expect(fit.wrapperOff, 'the moving wrapper (the masked element) lands with it: its box is the chart\'s').toBeLessThanOrEqual(4)
    expect(fit.aspectOff, 'the slot has the backdrop band\'s aspect (part 1g: wider than tall at 1440)').toBeLessThan(0.02)
    expect(fit.inTile, 'the slot is inside the index tile').toBe(true)
    await expect(page.locator('[data-chart]'), 'still one chart on the page').toHaveCount(1)

    // Every tile shown and inside the viewport.
    const shown = await tiles.evaluateAll((els) =>
      els
        .map((e) => ({ slug: e.getAttribute('data-landing-tile'), r: e.getBoundingClientRect(), o: Number(getComputedStyle(e).opacity) }))
        .filter(({ r, o }) => r.width > 0 && (o < 0.99 || r.left < -0.5 || r.top < -0.5 || r.right > window.innerWidth + 0.5 || r.bottom > window.innerHeight + 0.5))
        .map(({ slug, r, o }) => `${slug}: ${o} at ${Math.round(r.left)},${Math.round(r.top)} → ${Math.round(r.right)},${Math.round(r.bottom)}`),
    )
    expect(shown, 'every tile whole and inside the viewport').toEqual([])

    // Reversible: back at the top, the first screen is the first screen again.
    await travelTo('top')
    await expect(hero).toHaveAttribute('data-landing-morph', 'start')
    await expect.poll(() => opacity(text)).toBe(1)
    await expect(grid).toHaveAttribute('aria-hidden', 'true')
    await expect(hero.locator('a[data-landing-cta="request-access"]')).toBeVisible()
  })

  // ── "how" (part 2, 17 Oct 2026): pinned, scrubbed by the step, reversible ───────────────────────

  test('(i) "how" is pinned, never fixed: one sticky stage in a 400svh track, no ancestor clipping it, one dark island', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const how = section(page, 'how')
    await expect(how).toHaveAttribute('data-landing-how', 'pinned')
    await expect(how, 'the same dark island as the hero').toHaveAttribute('data-theme', 'dark')
    await expect(how).toHaveAttribute('data-landing-how-step', '0')
    const pin = await how.locator('[data-landing-how-stage]').evaluate((el) => {
      const out: string[] = []
      for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const cs = getComputedStyle(a)
        if (cs.overflow !== 'visible' || cs.transform !== 'none' || cs.filter !== 'none') out.push(`${a.tagName.toLowerCase()} ${cs.overflow} ${cs.transform} ${cs.filter}`)
      }
      const fixed = Array.from(el.closest('section')!.querySelectorAll('*')).filter((e) => getComputedStyle(e).position === 'fixed').length
      return { position: getComputedStyle(el).position, top: getComputedStyle(el).top, ancestors: out, fixed, track: (el.closest('section') as HTMLElement).offsetHeight / window.innerHeight }
    })
    expect({ position: pin.position, top: pin.top, ancestors: pin.ancestors, fixed: pin.fixed }).toEqual({ position: 'sticky', top: '0px', ancestors: [], fixed: 0 })
    expect(Math.abs(pin.track - 4), 'the track is four screens tall').toBeLessThan(0.02)
    // The ground is the hero's: the page is one dark surface from the top through this section.
    const grounds = await page.evaluate(() => ['hero', 'how'].map((n) => getComputedStyle(document.querySelector(`section[data-landing-section="${n}"]`)!).backgroundColor))
    expect(grounds[1]).toBe(grounds[0])
    // The four screens are in ONE frame, a picture: aria-hidden, inert, no control inside, no data-slot button.
    const frame = how.locator('[data-landing-how-frame]')
    await expect(frame).toHaveCount(1)
    await expect(frame).toHaveAttribute('aria-hidden', 'true')
    await expect(frame.locator('[data-landing-how-screen]')).toHaveCount(4)
    await expect(frame.locator('a, button, input, select, textarea, [data-slot="button"], [tabindex]')).toHaveCount(0)
  })

  test('(i) "how": each quarter of the track shows its step — the matching screen in the frame, the matching row raised — and it runs back', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const how = section(page, 'how')
    await expect(how).toHaveAttribute('data-landing-how', 'pinned')

    /** Scroll to `share` of the track's travel (its height less the sticky stage's). */
    const scrollTo = (share: number) =>
      how.evaluate((el, at) => {
        const stage = el.querySelector<HTMLElement>('[data-landing-how-stage]')!
        const top = el.getBoundingClientRect().top + window.scrollY
        window.scrollTo(0, Math.round(top + ((el as HTMLElement).offsetHeight - stage.offsetHeight) * at))
      }, share)
    /** What shows: the screens' opacity, each row's fill and its line's height, the stage's place. */
    const shown = () =>
      how.evaluate((root) => {
        const clear = (c: string) => c === 'transparent' || /(?:\/\s*0(?:\.0+)?\s*\)|,\s*0\s*\))$/.test(c)
        return {
          screens: Array.from(root.querySelectorAll<HTMLElement>('[data-landing-how-screen]')).map((el) => Math.round(Number(getComputedStyle(el).opacity) * 100) / 100),
          raised: Array.from(root.querySelectorAll<HTMLElement>('[data-landing-step]')).map((el) => !clear(getComputedStyle(el).backgroundColor)),
          open: Array.from(root.querySelectorAll<HTMLElement>('[data-landing-how-line]')).map((el) => el.getBoundingClientRect().height > 1),
          stageTop: Math.round(root.querySelector('[data-landing-how-stage]')!.getBoundingClientRect().top),
        }
      })
    const expectStep = async (n: number) => {
      await expect(how).toHaveAttribute('data-landing-how-step', String(n))
      const want = [0, 1, 2, 3].map((i) => i === n)
      await expect
        .poll(async () => {
          const s = await shown()
          return { screens: s.screens, raised: s.raised, open: s.open, pinned: s.stageTop === 0 }
        }, { message: `step ${n}`, timeout: 5_000 })
        .toEqual({ screens: want.map((on) => (on ? 1 : 0)), raised: want, open: want, pinned: true })
    }

    for (const n of [0, 1, 2, 3]) {
      await scrollTo((n + 0.5) / 4)
      await expectStep(n)
    }
    // Reversible: back up the track, the earlier steps return.
    for (const n of [2, 1, 0]) {
      await scrollTo((n + 0.5) / 4)
      await expectStep(n)
    }

    // Only the fourth row carries the door, and the outline count on the page stays two.
    await expect(how.locator('[data-landing-step="delivered"] a[data-landing-cta="request-access-outline"]')).toHaveCount(1)
    await expect(page.locator('main a[data-landing-cta="request-access-outline"]')).toHaveCount(2)
  })

  test('(i) "how": the heading\'s letters light once the section is reached, and the frame rises in with them', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const how = section(page, 'how')
    const h2 = how.getByRole('heading', { level: 2 })
    await expect(h2).toHaveAccessibleName(msg(locale, 'landing', 'how.title'))
    const lit = how.locator('h2 .landing-lit')
    await expect(lit).toHaveAttribute('data-lit-on', 'view')
    await expect(lit, 'unlit while the section is below the fold').not.toHaveAttribute('data-lit')
    const opacities = () => how.locator('h2 .landing-lit > span > span').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity))
    expect((await opacities()).every((o) => o === '0'), 'every letter waits at nothing').toBe(true)

    await how.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY))
    await expect(lit).toHaveAttribute('data-lit', '')
    await expect.poll(async () => (await opacities()).every((o) => o === '1'), { message: 'every letter solid', timeout: 5_000 }).toBe(true)
    await expect.poll(() => how.locator('[data-landing-how-frame]').evaluate((el) => getComputedStyle(el).opacity), { message: 'the frame is in', timeout: 5_000 }).toBe('1')
  })

  test('(i) "how" is light: fewer than 400 elements, none with a filter, no chart and no wide picture', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const weight = await section(page, 'how').evaluate((root) => {
      const all = Array.from(root.querySelectorAll('*'))
      return {
        elements: all.length,
        filtered: all.filter((el) => {
          const f = getComputedStyle(el).filter
          return (f && f !== 'none') || el.hasAttribute('filter')
        }).map((el) => el.tagName.toLowerCase()),
        charts: root.querySelectorAll('[data-chart]').length,
        wideImages: Array.from(root.querySelectorAll('[role="img"]')).filter((el) => el.getBoundingClientRect().width > 120).length,
        wideTables: Array.from(root.querySelectorAll('table')).filter((t) => Math.max(0, ...Array.from(t.rows).map((r) => r.cells.length)) > 3).length,
        chips: root.querySelectorAll('[data-state-chip]').length,
      }
    })
    expect(weight.elements).toBeLessThan(400)
    expect(weight.filtered, 'no CSS or SVG filter').toEqual([])
    expect(weight.charts, 'the landing has one chart, the hero\'s').toBe(0)
    expect(weight.wideImages, 'no role=img wider than 120 px').toBe(0)
    expect(weight.wideTables, 'no table of more than three columns').toBe(0)
    expect(weight.chips).toBe(0)
  })

  // ── "who" (part 3, 17 Oct 2026; part 3b the same day): the first light section — three readers, three shapes ──

  test('(i) "who": three readers, three shapes — a phone right of its words, a desk below them, a letter left — three outline doors; each row rises and runs its own animation; the shapes are pictures', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const who = section(page, 'who')

    // Right after the dark island, in the visitor's own theme.
    const names = await page.locator('main[data-landing] section[data-landing-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-section')))
    expect(names.indexOf('who'), 'the who section follows the how section').toBe(names.indexOf('how') + 1)
    await expect(who).toHaveAttribute('id', 'who')
    await expect(who, 'the page\'s own theme, never a stamped one').not.toHaveAttribute('data-theme')
    await expect(who.locator('[data-theme]')).toHaveCount(0)
    await expect(who.getByRole('heading', { level: 2 })).toHaveAccessibleName(msg(locale, 'landing', 'who.title'))

    // Three readers, in the founder's order, each its own animation and its own SHAPE; each holds its words (one h3,
    // one door) and ONE shape, a picture.
    const rows = who.locator('[data-landing-reader]')
    expect(await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-reader')))).toEqual(['people', 'teams', 'providers'])
    expect(await rows.evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-who-anim')))).toEqual(['choose', 'path', 'sign'])
    const shape = await rows.evaluateAll((els) =>
      els.map((row) => {
        const screens = Array.from(row.querySelectorAll<HTMLElement>('[data-landing-who-screen]'))
        const screen = screens[0]
        const words = row.querySelector<HTMLElement>('[data-landing-who-words]')
        return {
          screens: screens.length,
          shape: screen?.getAttribute('data-landing-who-shape') ?? null,
          hidden: screen?.getAttribute('aria-hidden') ?? null,
          inert: screen?.hasAttribute('inert') ?? false,
          controls: screen ? screen.querySelectorAll('a, button, input, [data-slot]').length : -1,
          pictures: screen
            ? screen.querySelectorAll('[data-chart], canvas').length + Array.from(screen.querySelectorAll('img, svg')).filter((el) => el.getBoundingClientRect().width > 24).length
            : -1,
          h3: words ? words.querySelectorAll('h3').length : 0,
          doors: words ? words.querySelectorAll('a[data-landing-link]').length : 0,
        }
      }),
    )
    const picture = (s: string) => ({ screens: 1, shape: s, hidden: 'true', inert: true, controls: 0, pictures: 0, h3: 1, doors: 1 })
    expect(shape, 'a phone, a desk, a letter: each a picture — aria-hidden, inert, nothing to press, no chart or picture').toEqual([picture('phone'), picture('desk'), picture('letter')])

    // The doors: the landing's outline Button, one a reader, 44 px, where they always went — never a request-access door.
    const DOORS = [
      { key: 'people', link: 'signup', href: `/${locale}${routes.auth.signup}` },
      { key: 'teams', link: 'how', href: '#how' },
      { key: 'providers', link: 'provider', href: `/${locale}${routes.forProviders()}` },
    ] as const
    await expect(who.locator('a[data-landing-link]')).toHaveCount(3)
    for (const d of DOORS) {
      const door = who.locator(`[data-landing-reader="${d.key}"] a[data-landing-link="${d.link}"]`)
      await expect(door).toHaveCount(1)
      await expect(door).toHaveAttribute('data-slot', 'button')
      await expect(door).toHaveAttribute('data-variant', 'outline')
      await expect(door).toHaveAttribute('href', d.href)
      await expect(door).toHaveText(msg(locale, 'landing', `who.${d.key}.link`))
      expect((await door.evaluate((e) => e.getBoundingClientRect().height)) >= 44 - 0.5, `${d.key}: a 44 px door`).toBe(true)
    }
    await expect(who.locator('[data-landing-cta]'), 'the who doors are not the request-access doors').toHaveCount(0)
    await expect(page.locator('main a[data-landing-cta="request-access-outline"]')).toHaveCount(2)

    /** Where each row's shape sits against its words, and whether it takes the row's whole width. */
    const places = () =>
      rows.evaluateAll((els) =>
        els.map((row) => {
          const r = row.getBoundingClientRect()
          const w = row.querySelector('[data-landing-who-words]')!.getBoundingClientRect()
          const s = row.querySelector('[data-landing-who-screen]')!.getBoundingClientRect()
          return { right: s.left >= w.right - 0.5, left: s.right <= w.left + 0.5, below: s.top >= w.bottom - 0.5, full: s.width >= r.width - 1 }
        }),
      )
    expect(await places(), 'from md: the phone right of its words, the desk below them at the full width, the letter left').toEqual([
      { right: true, left: false, below: false, full: false },
      { right: false, left: false, below: true, full: true },
      { right: false, left: true, below: false, full: false },
    ])

    // The entrance and the three animations. Below the fold the rows wait unlit: their parts at nothing, the chosen
    // answer without its fill, the path's lines at nothing, the letter's state at nothing.
    const opacities = (sel: string) => who.locator(sel).evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity))
    const parts = (key: string) => opacities(`[data-landing-reader="${key}"] .landing-rise`)
    const chosen = who.locator('[data-landing-reader="people"] [data-landing-frame-chosen]')
    const fill = () => chosen.evaluate((e) => getComputedStyle(e).backgroundColor)
    const primary = await who.locator('[data-landing-reader="people"] [data-landing-fake-button]').evaluate((e) => getComputedStyle(e).backgroundColor)
    const clear = (c: string) => c === 'transparent' || /(?:\/\s*0(?:\.0+)?\s*\)|,\s*0\s*\))$/.test(c)
    await expect(rows.first(), 'unlit while below the fold').not.toHaveAttribute('data-lit')
    expect(await parts('people'), 'its words, its phone and the phone\'s press wait at nothing').toEqual(['0', '0', '0'])
    expect(clear(await fill()), `unlit, "Just me" has no fill yet (${await fill()})`).toBe(true)
    expect(await opacities('[data-landing-reader="teams"] [data-landing-frame-progress-step]'), 'the path waits').toEqual(['0', '0', '0'])
    expect(await opacities('[data-landing-reader="providers"] [data-landing-frame-act] > :not(:first-child)'), 'the arrow and the state wait').toEqual(['0', '0'])
    for (const key of ['people', 'teams', 'providers']) {
      const row = who.locator(`[data-landing-reader="${key}"]`)
      await row.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.5))
      await expect(row, `${key}: reached`).toHaveAttribute('data-lit', '', { timeout: 1_500 })
      await expect.poll(async () => (await parts(key)).every((o) => o === '1'), { message: `${key}: risen in`, timeout: 2_500 }).toBe(true)
    }
    await expect.poll(fill, { message: '"choose": Just me reaches the primary fill', timeout: 2_500 }).toBe(primary)
    await expect.poll(() => opacities('[data-landing-reader="teams"] [data-landing-frame-progress-step]'), { message: '"path": every line lit', timeout: 2_500 }).toEqual(['1', '1', '1'])
    await expect
      .poll(() => opacities('[data-landing-reader="providers"] [data-landing-frame-act] > *'), { message: '"sign": the press, the arrow and the state shown', timeout: 2_500 })
      .toEqual(['1', '1', '1'])

    // At 390: every shape under its words.
    await page.setViewportSize({ width: 390, height: 844 })
    await expect
      .poll(async () => (await places()).map((p) => p.below), { message: 'at 390: each shape below its words' })
      .toEqual([true, true, true])

    // Under reduced motion: everything there at once — no rule hides, moves or holds anything back.
    await page.setViewportSize({ width: 1440, height: 810 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openLanding(page, locale)
    const again = section(page, 'who')
    const still = await again.locator('.landing-rise').evaluateAll((els) => els.map((e) => ({ o: getComputedStyle(e).opacity, a: getComputedStyle(e).animationName })))
    expect(still, 'the h2, three words blocks, three shapes and the phone\'s press').toHaveLength(8)
    expect(still.filter((x) => x.o !== '1'), 'every part at opacity 1 at once').toEqual([])
    expect(still.filter((x) => x.a !== 'none'), 'no animation under reduced motion').toEqual([])
    const ends = await again.evaluate((root) => {
      const style = (sel: string) => Array.from(root.querySelectorAll(sel)).map((e) => ({ o: getComputedStyle(e).opacity, a: getComputedStyle(e).animationName }))
      return {
        fill: getComputedStyle(root.querySelector('[data-landing-frame-chosen]')!).backgroundColor,
        primary: getComputedStyle(root.querySelector('[data-landing-reader="people"] [data-landing-fake-button]')!).backgroundColor,
        moving: [...style('[data-landing-frame-progress-step]'), ...style('[data-landing-frame-act] > *')].filter((x) => x.o !== '1' || x.a !== 'none').length,
      }
    })
    expect(ends.fill, 'the chosen fill is there at once').toBe(ends.primary)
    expect(ends.moving, 'the path and the letter\'s act are there at once, unanimated').toBe(0)
  })

  // ── "closing" (part 5, 17 Oct 2026; parts 5b, 5d, 5e and 5f the same day): the sign-off — the words at the content
  //    edge, the door and the waitlist line on one row, and under them a dot-matrix chart that writes our lockup and
  //    goes back, by itself, on a loop

  test('(i) "closing": the words at the content edge, the door and the line on one row; one aria-hidden canvas, no chart; reached, the matrix runs chart → write → hold → dissolve → chart by itself — no red, the lockup white — and pauses off screen', async ({ page }, testInfo) => {
    test.setTimeout(60_000)
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const closing = section(page, 'closing')

    // The last section, the third dark island on the hero's ground, named by the lede.
    const names = await page.locator('main[data-landing] section[data-landing-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-section')))
    expect(names[names.length - 1], 'the closing is the last section').toBe('closing')
    expect(names.indexOf('closing'), 'right after the readers').toBe(names.indexOf('who') + 1)
    await expect(closing).toHaveAttribute('id', 'closing')
    await expect(closing, 'a dark island in both themes').toHaveAttribute('data-theme', 'dark')
    const grounds = await page.evaluate(() => ['hero', 'closing'].map((n) => getComputedStyle(document.querySelector(`section[data-landing-section="${n}"]`)!).backgroundColor))
    expect(grounds[1], 'the hero\'s ground').toBe(grounds[0])
    await expect(closing.getByRole('heading', { level: 2 })).toHaveAccessibleName(msg(locale, 'landing', 'lede'))

    // In the flow: no track, no `position: sticky` (nor fixed) anywhere in the section; the stage at least one screen.
    const flow = await closing.evaluate((root) => ({
      pinned: [root, ...Array.from(root.querySelectorAll('*'))]
        .filter((el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position))
        .map((el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el).position}`),
      stage: root.querySelector('[data-landing-closing-stage]')!.getBoundingClientRect().height,
      vh: window.innerHeight,
      clock: root.hasAttribute('data-landing-closing-phase') || (root as HTMLElement).style.getPropertyValue('--p') !== '',
    }))
    expect(flow.pinned, 'no position: sticky in the section').toEqual([])
    expect(flow.stage, 'the stage is at least one screen').toBeGreaterThanOrEqual(flow.vh - 1)
    expect(flow.clock, 'nothing reads the scroll').toBe(false)

    // Not reached yet: the matrix's wrapper is there and empty — the canvas mounts on the reach.
    await expect(closing.locator('[data-landing-closing-canvas]')).toHaveCount(1)
    await expect(closing.locator('canvas'), 'nothing mounted below the fold').toHaveCount(0)

    // The door and the line; NO form (the founder, 17 Oct 2026: "remove that"); the page's two outline doors stay two.
    await expect(closing.locator('a[data-landing-cta="request-access-outline"]')).toHaveCount(1)
    await expect(page.locator('main a[data-landing-cta="request-access-outline"]')).toHaveCount(2)
    await expect(closing.locator('a[data-landing-link="waitlist"]')).toHaveCount(1)
    await expect(closing.locator('form, input, [type="submit"]'), 'no form on the landing').toHaveCount(0)

    // REACHED, once: the stage's top at the screen's top. From here nothing scrolls and nothing moves the pointer.
    await recordLoop(page)
    const at = await reachClosing(page)

    // The words' reach: the letters light, the door and the waitlist line rise in.
    await expect(closing.locator('[data-landing-closing-words]')).toHaveAttribute('data-lit', '', { timeout: 2_000 })
    await expect(closing.locator('h2 .landing-lit')).toHaveAttribute('data-lit', '', { timeout: 2_000 })
    await expect
      .poll(() => closing.locator('.landing-rise').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity)), { message: 'the door and the waitlist line rise in', timeout: 2_500 })
      .toEqual(['1', '1'])

    // The band's reach: ONE canvas, a decoration — inside an aria-hidden box, no role, no chart; the page still holds one
    // chart, the hero's.
    const canvas = closing.locator('[data-landing-closing-canvas] canvas')
    await expect(canvas, 'the matrix mounts on the reach').toHaveCount(1, { timeout: 2_000 })
    await expect(closing.locator('canvas')).toHaveCount(1)
    expect(
      await canvas.evaluate((c) => {
        const hidden = c.closest('[aria-hidden="true"]')
        return !!hidden && !!hidden.closest('[data-landing-closing-canvas]') && !c.hasAttribute('role')
      }),
      'the canvas sits in an aria-hidden box inside the wrapper, with no role',
    ).toBe(true)
    await expect(closing.locator('[data-chart], [role="img"], [data-landing-figure], svg, img')).toHaveCount(0)
    await expect(page.locator('[data-chart]'), 'the landing\'s one chart is the hero\'s').toHaveCount(1)

    // CHART first: bars, the up bars the hero's green, no white cell and no red one.
    await expect
      .poll(async () => {
        const r = await matrixPixels(page)
        return r.loop === 'chart' && chartRuns(r)
      }, { message: 'the chart runs first', timeout: 2_000 })
      .toBe(true)

    // BY ITSELF — no further scroll, no pointer — within 8 s of the reach: chart → write → hold.
    await expect.poll(async () => (await loopSeen(page)).slice(0, 3), { message: 'chart → write → hold, by itself', timeout: 8_000 }).toEqual(['chart', 'write', 'hold'])
    expect(await page.evaluate(() => window.scrollY), 'nothing scrolled').toBe(at)
    // HOLD: the lockup stands, white — near-white in the canvas's middle rows in the mark and across the wordmark, none
    // above or below the lockup's place (every cell home), no green and no red.
    await expect
      .poll(async () => {
        const r = await matrixPixels(page)
        return r.loop === 'hold' && lockupStands(r)
      }, { message: 'the lockup, written in white', timeout: 2_000 })
      .toBe(true)

    // Then back: dissolve → chart, the same chart again (no white, no red, the green bars).
    await expect.poll(async () => (await loopSeen(page)).slice(0, 5), { message: 'hold → dissolve → chart', timeout: 8_000 }).toEqual(['chart', 'write', 'hold', 'dissolve', 'chart'])
    await expect
      .poll(async () => {
        const r = await matrixPixels(page)
        return r.loop === 'chart' && chartRuns(r)
      }, { message: 'the chart again', timeout: 2_000 })
      .toBe(true)

    // THE WORDS AT ONE EDGE, the figure full-bleed along the foot (the hero's grammar): the h2 and the door at the
    // content edge; the door and the waitlist line on one row; the band the stage's backdrop at its foot, from the left
    // edge to the right, max(340px, 56svh), under the words; the lockup's place under the words with air.
    const laid = await closing.evaluate((root) => {
      const stage = root.querySelector('[data-landing-closing-stage]')!.getBoundingClientRect()
      const bandEl = root.querySelector<HTMLElement>('[data-landing-closing-figure]')!
      const band = bandEl.getBoundingClientRect()
      const words = root.querySelector<HTMLElement>('[data-landing-closing-words]')!
      const box = (el: Element) => {
        const r = el.getBoundingClientRect()
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height }
      }
      const c = root.querySelector('[data-landing-closing-canvas] canvas')!.getBoundingClientRect()
      const h2 = words.querySelector('h2')!
      const vw = document.documentElement.clientWidth
      return {
        vw,
        vh: window.innerHeight,
        stageBottom: stage.bottom,
        band: { left: band.left, right: band.right, bottom: band.bottom, height: band.height, position: getComputedStyle(bandEl).position, z: getComputedStyle(bandEl).zIndex },
        canvas: { left: c.left, right: c.right, bottom: c.bottom, height: c.height },
        wordsZ: getComputedStyle(words).zIndex,
        words: box(words),
        h2: box(h2),
        h2Lines: Math.round(h2.getBoundingClientRect().height / parseFloat(getComputedStyle(h2).lineHeight)),
        door: box(words.querySelector('a[data-landing-cta="request-access-outline"]')!),
        line: box(words.querySelector('[data-join-waitlist]')!),
        content: (vw - Math.min(vw, 1280)) / 2 + 24,
      }
    })
    expect(Math.abs(laid.h2.left - laid.content), 'the h2 at the content edge').toBeLessThanOrEqual(1)
    expect(Math.abs(laid.door.left - laid.content), 'the door at the content edge').toBeLessThanOrEqual(1)
    expect(laid.h2Lines, 'two lines at most here').toBeLessThanOrEqual(2)
    expect(laid.h2.bottom, 'the h2, then the row').toBeLessThanOrEqual(laid.door.top + 0.5)
    expect(Math.abs(laid.line.top - laid.door.top), 'the door and the waitlist line on one row').toBeLessThanOrEqual(2)
    expect(laid.line.left, 'the line beside the door, after it').toBeGreaterThanOrEqual(laid.door.right)
    expect(laid.line.right, 'inside the screen').toBeLessThanOrEqual(laid.vw)
    expect(laid.band.position, 'the band is the stage\'s backdrop, out of the flow').toBe('absolute')
    expect(Math.round(laid.band.left), 'from the left edge').toBe(0)
    expect(Math.round(laid.band.right), 'to the right edge').toBe(laid.vw)
    expect(Math.round(laid.band.bottom), 'at the stage\'s foot').toBe(Math.round(laid.stageBottom))
    expect(Math.abs(laid.band.height - Math.max(340, laid.vh * 0.56)), 'max(340px, 56svh)').toBeLessThan(1)
    expect(Number(laid.band.z), 'under the words').toBeLessThan(Number(laid.wordsZ))
    const off = (['left', 'right', 'bottom', 'height'] as const).filter((k) => Math.abs(laid.canvas[k] - laid.band[k]) > 0.5)
    expect(off, 'the canvas is the band').toEqual([])
    const lockup = await lockupOnScreen(page)
    expect(lockup.top - laid.words.bottom, 'the lockup under the words, with air').toBeGreaterThanOrEqual(24)
    expect(lockup.bottom, 'inside the band').toBeLessThanOrEqual(laid.band.bottom + 0.5)

    // OFF SCREEN the loop pauses: nothing is redrawn; BACK ON SCREEN it resumes where it was (the tape runs again).
    const before = (await loopSeen(page)).length
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(300)
    const away = await matrixHash(page)
    await page.waitForTimeout(900)
    expect(await matrixHash(page), 'off screen: not redrawn').toBe(away)
    expect((await loopSeen(page)).length, 'off screen: the clock stands').toBe(before)
    await reachClosing(page)
    await expect.poll(() => matrixHash(page), { message: 'back on screen, the tape runs', timeout: 2_000 }).not.toBe(away)
    await expect(closing.locator('canvas'), 'still one canvas').toHaveCount(1)

    // Light: no filter, few elements.
    const weight = await closing.evaluate((root) => {
      const all = Array.from(root.querySelectorAll('*'))
      return {
        elements: all.length,
        filtered: all.filter((el) => (getComputedStyle(el).filter ?? 'none') !== 'none' || el.hasAttribute('filter')).map((el) => el.tagName.toLowerCase()),
      }
    })
    expect(weight.elements, 'the matrix is one canvas, not thousands of nodes').toBeLessThan(200)
    expect(weight.filtered).toEqual([])
  })
})

// ── reduced motion ──────────────────────────────────────────────────────────────────────────

test.describe('/ under prefers-reduced-motion: reduce', () => {
  test.use({ viewport: { width: 1440, height: 810 }, reducedMotion: 'reduce' })

  test('(i) "how" is the static tree: no pin, each step followed by its own frame, the letters solid at once', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    await expectStaticHow(page)
    const letters = await section(page, 'how').locator('h2 .landing-lit > span > span').evaluateAll((els) => els.map((e) => ({ o: getComputedStyle(e).opacity, a: getComputedStyle(e).animationName })))
    expect(letters.length).toBeGreaterThan(0)
    expect(letters.filter((l) => l.o !== '1'), 'every letter at opacity 1').toEqual([])
    expect(letters.filter((l) => l.a !== 'none'), 'no animation under reduced motion').toEqual([])
  })

  test('(i) the static hero: no sticky or fixed layer, the tiles in the flow, one chart, every letter solid at once', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const hero = section(page, 'hero')
    await expect(hero).toHaveAttribute('data-landing-hero', 'static')
    await expect(hero, 'one dark surface here too').toHaveAttribute('data-theme', 'dark')
    await expect(hero, 'no first scroll: nothing reads a position').not.toHaveAttribute('data-landing-morph')
    // The same backdrop as the scroll tree (part 1g): the band under the centred room, at the stage's foot.
    expectBackdrop(await firstScreen(page), 0.62, 380)
    // One chart: the band's. The index tile shows the chart's caption only, and no slot waits for a chart.
    await expect(page.locator('[data-chart]')).toHaveCount(1)
    await expect(hero.locator('[data-landing-tiles] [data-chart], [data-landing-tiles] canvas, [data-landing-chart-slot]')).toHaveCount(0)
    await expect(hero.locator('[data-landing-tiles] > [data-landing-tile="index"] [data-landing-tile-caption] [data-landing-data]')).toHaveCount(1)

    const pinned = await hero.evaluate((root) =>
      [root, ...Array.from(root.querySelectorAll('*'))]
        .filter((el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position))
        .map((el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el).position}`),
    )
    expect(pinned, 'nothing pinned under reduced motion').toEqual([])

    const tiles = hero.locator('[data-landing-tiles] > [data-landing-tile]')
    await expect(tiles).toHaveCount(5)
    await expect(hero.locator('[data-landing-tiles]'), 'the tiles are readable').not.toHaveAttribute('aria-hidden')
    // In the flow: after the hero layer, one under the other in document order.
    const layerBottom = await hero.locator('[data-landing-hero-layer]').evaluate((el) => el.getBoundingClientRect().bottom)
    const firstTop = await tiles.first().evaluate((el) => el.getBoundingClientRect().top)
    expect(firstTop, 'the tiles follow the hero').toBeGreaterThanOrEqual(layerBottom)

    // The letters: no animation, solid from the first frame.
    const h1 = hero.getByRole('heading', { level: 1 })
    await expect(h1).toHaveAccessibleName(msg(locale, 'landing', 'hero.title'))
    const letters = await h1.locator('.landing-lit > span > span').evaluateAll((els) => els.map((e) => ({ o: getComputedStyle(e).opacity, a: getComputedStyle(e).animationName })))
    expect(letters.length).toBeGreaterThan(0)
    expect(letters.filter((l) => l.o !== '1'), 'every letter at opacity 1').toEqual([])
    expect(letters.filter((l) => l.a !== 'none'), 'no animation under reduced motion').toEqual([])

    // The figure is the finished chart at once, and still: no sweep, no timer.
    const figure = hero.locator('[data-chart][role="img"]')
    await expect(figure).toHaveAttribute('data-reveal', 'done')
    await expect(figure).not.toHaveAttribute('aria-live')
    await expect(figure.locator('canvas')).toHaveCount(1)
  })

  test('(i) the closing under reduced motion: the same composition, nothing sticky, the lockup painted at once — white — and still', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const closing = section(page, 'closing')
    // At once — before it is reached: the matrix mounts and paints the lockup, no loop.
    await expect(closing.locator('[data-landing-closing-canvas] canvas'), 'the matrix, at once').toHaveCount(1, { timeout: 2_000 })
    await expect(closing.locator('[data-landing-closing-canvas]'), 'no loop: still').toHaveAttribute('data-loop', 'still')
    const pinned = await closing.evaluate((root) =>
      [root, ...Array.from(root.querySelectorAll('*'))]
        .filter((el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position))
        .map((el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el).position}`),
    )
    expect(pinned, 'nothing pinned').toEqual([])
    // The same band as with motion, at the stage's foot; the lockup under the words.
    await reachClosing(page)
    const band = await closing.evaluate((root) => {
      const stage = root.querySelector('[data-landing-closing-stage]')!.getBoundingClientRect()
      const b = root.querySelector('[data-landing-closing-figure]')!.getBoundingClientRect()
      return { foot: Math.abs(b.bottom - stage.bottom), height: b.height, vh: window.innerHeight, words: root.querySelector('[data-landing-closing-words]')!.getBoundingClientRect().bottom }
    })
    expect(band.foot, 'at the stage\'s foot').toBeLessThan(1)
    expect(Math.abs(band.height - Math.max(340, band.vh * 0.56)), 'max(340px, 56svh)').toBeLessThan(1)
    expect((await lockupOnScreen(page)).top - band.words, 'the lockup under the words, with air').toBeGreaterThanOrEqual(24)
    await expect.poll(async () => lockupStands(await matrixPixels(page)), { message: 'the lockup, standing', timeout: 2_000 }).toBe(true)
    // Still: nothing is redrawn differently, nothing runs.
    await page.waitForTimeout(300)
    const first = await matrixHash(page)
    await page.waitForTimeout(900)
    expect(await matrixHash(page), 'still: nothing animates').toBe(first)
    await expect(closing.locator('[data-landing-closing-canvas]')).toHaveAttribute('data-loop', 'still')
    // The words solid at once, nothing waiting to rise.
    const parts = await closing.locator('.landing-rise, h2 .landing-lit > span > span').evaluateAll((els) => els.map((e) => ({ o: getComputedStyle(e).opacity, a: getComputedStyle(e).animationName })))
    expect(parts.filter((x) => x.o !== '1'), 'every part at opacity 1').toEqual([])
    expect(parts.filter((x) => x.a !== 'none'), 'no animation under reduced motion').toEqual([])
  })
})

// ── (c) the same numbers in both languages ──────────────────────────────────────────────────────

test.describe('/ — one set of numbers, two languages', () => {
  test.use({ viewport: { width: 1440, height: 810 } })

  /* The number strings of every `[data-landing-data]` block in <main>, keyed by the tile or section it sits in and its
     place there (`index#0`, `ticket#0`, `how#2` …). Since part 4 (17 Oct 2026) the published band is gone, so the
     page's figures are the hero's tiles, the how frames and the who screens. */
  async function landingNumbers(page: Page, locale: Locale): Promise<Record<string, string[]>> {
    await openLanding(page, locale)
    await expect(page.locator('main[data-landing] [data-landing-data]').first()).toBeAttached()
    return page.evaluate(() => {
      const out: Record<string, string[]> = {}
      const count: Record<string, number> = {}
      for (const data of Array.from(document.querySelectorAll('main[data-landing] [data-landing-data]'))) {
        const home = data.closest('[data-landing-tile], [data-landing-section]')
        const where = home?.getAttribute('data-landing-tile') ?? home?.getAttribute('data-landing-section') ?? 'page'
        const n = (count[where] = (count[where] ?? -1) + 1)
        const text = (data.textContent ?? '').replace(/\s+/g, ' ')
        out[`${where}#${n}`] = text.match(/\p{Nd}[\p{Nd}.,]*/gu) ?? []
      }
      return out
    })
  }

  test('(c) the number strings in [data-landing-data] are identical in EN and TR for the same figure', async ({ page }) => {
    const en = await landingNumbers(page, 'en')
    const tr = await landingNumbers(page, 'tr')
    expect(Object.keys(en).sort(), 'the same figures are drawn in both languages').toEqual(Object.keys(tr).sort())
    expect(Object.values(en).some((n) => n.length > 0), 'at least one figure shows a value').toBe(true)
    for (const key of Object.keys(en)) expect(tr[key], `${key}: the same number strings`).toEqual(en[key])
  })

  test('(c) a number is never in a sentence: outside [data-landing-data] the page draws no digit', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const stray = await page.evaluate(() => {
      const out: string[] = []
      /* The data (values, dates through the house formatter), the footer's legal line and the header are the
         only places a digit may be drawn. */
      const OK = '[data-landing-data], [data-figure], [data-figure-cell], footer, header, script, style, noscript'
      const walk = document.createTreeWalker(document.querySelector('main[data-landing]') ?? document.body, NodeFilter.SHOW_TEXT)
      for (let t = walk.nextNode(); t; t = walk.nextNode()) {
        const el = t.parentElement
        if (!el || el.closest(OK)) continue
        if (/\p{Nd}/u.test(t.textContent ?? '')) out.push((t.textContent ?? '').trim().slice(0, 60))
      }
      return out
    })
    expect(stray, 'a number reaches the DOM only through a figure cell or the date formatter').toEqual([])
  })
})

// ── (e) the phone ───────────────────────────────────────────────────────────────────────────────

test.describe('/ at 390', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('(e) the document never scrolls sideways, at the top and read to the bottom', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const sideways = () => page.evaluate(() => (document.scrollingElement?.scrollWidth ?? 0) - window.innerWidth)
    expect(await sideways(), 'at the top').toBeLessThanOrEqual(0)
    await readToTheBottom(page)
    expect(await sideways(), 'after reading it all').toBeLessThanOrEqual(0)
  })

  test('(i) "how" at 390: no pin, each step followed by its own frame in the flow, inside the screen', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    await expectStaticHow(page)
    const wide = await section(page, 'how').locator('[data-landing-how-frame]').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().right > window.innerWidth + 0.5 || e.getBoundingClientRect().left < -0.5).length)
    expect(wide, 'every frame inside the screen').toBe(0)
  })

  test('(i) the chart is the stage\'s backdrop at 390 too: 50svh, under the centred room, no candle above Request access', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    expectBackdrop(await firstScreen(page), 0.5, 280)
  })

  test('(e) the one filled button is on the first screen', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const cta = section(page, 'hero').locator('a[data-landing-cta="request-access"]')
    const box = await cta.boundingBox()
    expect(box, 'the CTA is drawn').not.toBeNull()
    expect(box!.y + box!.height, 'the CTA ends inside the first screen').toBeLessThanOrEqual(844)
  })

  test('(i) the h1 is inside the screen, no word group is wider than it, and Request access ends on the first screen', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const h1 = section(page, 'hero').getByRole('heading', { level: 1 })
    await expect(h1.locator('span.inline-block').first()).toBeAttached()
    await page.waitForTimeout(2_500) // the letters have lit
    const box = await h1.boundingBox()
    expect(box, 'the h1 is drawn').not.toBeNull()
    expect(box!.x, 'inside the screen, left').toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width, 'inside the screen, right').toBeLessThanOrEqual(390)
    expect(box!.y, 'below the header').toBeGreaterThanOrEqual(56)
    expect(box!.y + box!.height, 'inside the first screen').toBeLessThanOrEqual(844)
    const wide = await h1.evaluate((el) => {
      const b = el.getBoundingClientRect()
      return Array.from(el.querySelectorAll('span.inline-block'))
        .map((s) => ({ s, r: s.getBoundingClientRect() }))
        .filter(({ r }) => r.width > b.width + 0.5 || r.right > b.right + 0.5 || r.left < b.left - 0.5)
        .map(({ s, r }) => `${(s.textContent ?? '').slice(0, 20)}: ${Math.round(r.left)}..${Math.round(r.right)} vs ${Math.round(b.left)}..${Math.round(b.right)}`)
    })
    expect(wide, 'a line breaks between words, and a word fits the line').toEqual([])
    const lines = await h1.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)))
    expect(lines, 'three lines at most at 390').toBeLessThanOrEqual(3)
    const cta = await section(page, 'hero').locator('a[data-landing-cta="request-access"]').boundingBox()
    expect(cta!.y + cta!.height, 'Request access ends inside the first screen').toBeLessThanOrEqual(844)
  })

  test('(i) "closing" at 390: the same composition — the words at the content edge, then the band at the foot, inside the screen; the matrix writes the lockup by itself', async ({ page }, testInfo) => {
    test.setTimeout(45_000)
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const closing = section(page, 'closing')
    await recordLoop(page)
    await reachClosing(page)
    await expect(closing.locator('[data-landing-closing-canvas] canvas'), 'reached, the matrix mounts').toHaveCount(1, { timeout: 2_000 })
    await expect.poll(async () => (await loopSeen(page)).slice(0, 3), { message: 'chart → write → hold, by itself', timeout: 8_000 }).toEqual(['chart', 'write', 'hold'])
    await expect
      .poll(async () => {
        const r = await matrixPixels(page)
        return r.loop === 'hold' && lockupStands(r)
      }, { message: 'the lockup, written', timeout: 2_000 })
      .toBe(true)
    const laid = await closing.evaluate((root) => {
      const stage = root.querySelector('[data-landing-closing-stage]')!.getBoundingClientRect()
      const words = root.querySelector('[data-landing-closing-words]')!
      const m = root.querySelector('[data-landing-closing-figure]')!.getBoundingClientRect()
      const c = root.querySelector('[data-landing-closing-canvas] canvas')!.getBoundingClientRect()
      const h2 = words.querySelector('h2')!
      const parts = [h2, words.querySelector('a[data-landing-cta="request-access-outline"]')!, words.querySelector('[data-join-waitlist]')!].map((el) => el.getBoundingClientRect())
      return {
        h2Left: h2.getBoundingClientRect().left,
        h2Lines: Math.round(h2.getBoundingClientRect().height / parseFloat(getComputedStyle(h2).lineHeight)),
        doorLeft: parts[1]!.left,
        partsInside: parts.every((r) => r.left >= -0.5 && r.right <= window.innerWidth + 0.5),
        wordsBottom: words.getBoundingClientRect().bottom,
        bandTop: m.top,
        foot: Math.abs(m.bottom - stage.bottom),
        inside: c.left >= -0.5 && c.right <= window.innerWidth + 0.5,
        height: c.height,
        vh: window.innerHeight,
        pinned: [root, ...Array.from(root.querySelectorAll('*'))].filter((el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position)).length,
      }
    })
    expect(Math.abs(laid.h2Left - 24), 'the h2 at the content edge').toBeLessThanOrEqual(1)
    expect(Math.abs(laid.doorLeft - 24), 'the door at the content edge').toBeLessThanOrEqual(1)
    if (locale === 'en') expect(laid.h2Lines, 'three lines on a phone').toBeLessThanOrEqual(3)
    expect(laid.partsInside, 'the h2, the door and the line inside the screen').toBe(true)
    expect(laid.bandTop, 'the words, then the band (into its faded top at most)').toBeGreaterThanOrEqual(laid.wordsBottom - 64 - 0.5)
    expect(laid.foot, 'the band at the stage\'s foot').toBeLessThan(1)
    expect(laid.inside, 'the band inside the screen').toBe(true)
    expect(Math.abs(laid.height - Math.max(300, laid.vh * 0.52)), 'max(300px, 52svh)').toBeLessThan(1)
    expect(laid.pinned, 'nothing pinned').toBe(0)
    expect((await lockupOnScreen(page)).top - laid.wordsBottom, 'the words, then the lockup, with air').toBeGreaterThanOrEqual(24)
    expect(await page.evaluate(() => (document.scrollingElement?.scrollWidth ?? 0) - window.innerWidth), 'nothing scrolls sideways').toBeLessThanOrEqual(0)
  })
})

// ── (i) the theme a stranger meets ──────────────────────────────────────────────────────────────

test.describe('/ — a stranger with no theme cookie follows the operating system', () => {
  test.use({ viewport: { width: 1440, height: 810 } })

  /** The stamp on <html>, the brand mark on screen, the stage's ground and the page's own ground. */
  async function ground(page: Page): Promise<{ stamp: string | null; mark: (string | null)[]; stage: string; page: string }> {
    return page.evaluate(() => ({
      stamp: document.documentElement.getAttribute('data-theme'),
      mark: Array.from(document.querySelectorAll('header img[data-brand-mark]'))
        .filter((e) => getComputedStyle(e).display !== 'none')
        .map((e) => e.getAttribute('data-brand-mark')),
      stage: getComputedStyle(document.querySelector('[data-landing-stage]')!).backgroundColor,
      page: getComputedStyle(document.body).backgroundColor,
    }))
  }

  /** The stage is a dark island: the same ground in both themes, darker than a light page. */
  const STAGE_GROUND = /^(oklch\(0\.145 0 0\)|rgb\(10, 10, 10\))$/

  test('(i) light by default: no stamp, the reversed mark on the dark stage, a light page under it', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.emulateMedia({ colorScheme: 'light' })
    await openLanding(page, locale)
    const g = await ground(page)
    expect(g.stamp).toBeNull()
    expect(g.mark).toEqual(['dark'])
    expect(g.stage).toMatch(STAGE_GROUND)
    expect(g.page, 'the page itself is light').not.toMatch(STAGE_GROUND)
  })

  test('(i) dark when the operating system asks: still no stamp, the same mark and the same stage', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.emulateMedia({ colorScheme: 'dark' })
    await openLanding(page, locale)
    const dark = await ground(page)
    expect(dark.stamp).toBeNull()
    expect(dark.mark).toEqual(['dark'])
    expect(dark.stage).toMatch(STAGE_GROUND)
    // The ground follows the system live; the stage does not move.
    await page.emulateMedia({ colorScheme: 'light' })
    await expect.poll(async () => (await ground(page)).stage).toBe(dark.stage)
  })

  test('(i) a chosen theme still wins: the te-theme cookie stamps <html>, whatever the system says', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.emulateMedia({ colorScheme: 'light' })
    await page.context().addCookies([{ name: 'te-theme', value: 'dark', url: baseURL() }])
    await openLanding(page, locale)
    await expect.poll(async () => {
      const g = await ground(page)
      return { stamp: g.stamp, mark: g.mark }
    }).toEqual({ stamp: 'dark', mark: ['dark'] })
  })

  test('(i) nothing on the landing is a state chip', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    await expect(page.locator('main [data-state-chip]')).toHaveCount(0)
  })
})
