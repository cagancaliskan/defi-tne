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
     a[data-landing-link=…]                     signup · signup · provider · waitlist · fees (part 7, 17 Oct 2026: the who
                                                doors all go forward — sign-up ?kind=personal, sign-up ?kind=company, the
                                                provider page; the closing's fees line links /method#fees)
     [data-landing-band]                        the hero's bento grid (the element that carries [data-landing-tiles]): the
                                                beacon's "band" target since part 4, 17 Oct 2026; `inert` until the first
                                                scroll brings the tiles in
     [data-landing-step=…] + one [data-landing-state]  the four steps of "how", each naming its state
                                                in one word (Round 4, D4/D5: no chip anywhere on the page)
     [data-landing-how=pinned|static]           "how" (part 2, 17 Oct 2026): the pinned tree (from md, motion allowed)
                                                — a 300svh track (part 7; 400svh before), one sticky [data-landing-how-stage],
                                                the step 0 … 3 in `data-landing-how-step` on the section from its starts on
                                                `--p` (0, .2, .4, .6: step four the long end), the active row raised and open,
                                                each row's title an in-page link (`a[data-landing-step-link]`) that jumps to its
                                                step, and a zero-height mark a step (`[data-landing-how-mark]`, `#how-step-<key>`),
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
     section[data-landing-section="closing"]    the closing (part 5, 17 Oct 2026: the page's set piece; parts 5b–5f,
                                                the same day: redrawn, recomposed, refigured, then a looping chart that
                                                wrote the lockup; part 5g, the same day, the founder: "no animation"):
                                                a STILL sign-off, IN THE FLOW — ONE centred column
                                                [data-landing-closing-words]: the lockup on top
                                                (img[data-landing-closing-lockup], the header's white lockup, alt="",
                                                no role), the h2, then ONE row [data-landing-closing-row]: the outline
                                                door and the waitlist line; then the fees line [data-landing-closing-fees]
                                                (part 7): one still line (the label step) and a plain link to /method#fees;
                                                no canvas, no chart, no form, nothing moves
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
     [data-landing-tiles] > [data-landing-tile=…]   the two bento cells the first scroll brings in (part 8, 18 Oct 2026):
                                                index · providers
     [data-landing-chart-slot]                  the index tile's place for the chart at the end of the track
     header[data-landing-header] a[data-wordmark] + img[data-brand-mark="dark"]   the overlay header, the
                                                reversed Open lockup in both themes (part 1e)
     header a[data-landing-nav-link=…]          how · prices · who (from md); "Price index" since part 7
     footer a[data-footer-lead=login|prices]    the landing's footer row starts with the header's own Sign in and Price index
                                                (part 7, rank 12: the overlay header scrolls away; only <LandingFrame> passes them)
     [data-landing-index-value]                 the index tile's value (the static tree sets it at the display role)
     [data-landing-provider=…]                  the providers tile's six names, in type (part 8): openai · anthropic ·
                                                azure · bedrock · vertex · elevenlabs — each with its mark as a CSS mask (8c), no link
     html[data-hydrated]                        set by the hero's first effect; the CSS failsafe waits for it for 6 s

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
     (g) the doors point where they say: provider → /contact?about=provider, prices (the header and, since part 7, the
         footer's row) → /series, the sign-up doors → /signup?kind=personal and ?kind=company, fees → /method#fees, …;
     (h) the words the page must never say (plan §5 "Never say"; both locales);
     (i) the landing rebuild, part 1c (16 Oct 2026): one h1 in the hero, named by `landing.hero.title`
         exactly, its letters lighting up; one chart on the page, the hero's canvas chart (part 1d), named by
         `landing.hero.figureLabel`, full-bleed at the foot of the stage, drawn and then still, and a
         hero light enough to scroll (fewer than 400 elements, none with a filter, one canvas); five tiles (two since
         part 8);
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
         part 2 (17 Oct 2026), "How a transfer works": pinned, never fixed; scrolled to each step's share of its track
         (0–.2, .2–.4, .4–.6, .6–1; part 7) the step is 0 … 3, the matching screen is the one shown and the matching row
         the raised one; scrolled back, the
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
         part 5 (17 Oct 2026), the closing: the page's set piece, the third dark island, the lede as its h2; parts 5b,
         5d, 5e and 5f (the same day) drew it as a candle band at the stage's foot, then a centred column over the mark,
         then the catalog's pixel field shaped from our lockup, then a dot-matrix chart that wrote the lockup with its
         own cells and went back, on a loop, the words at the content edge (the founder, of part 5f's prices row:
         "remove that" — no form on the landing since); all of it is retired. Part 5g (the same day, the founder: "remove
         the animations from that part. just put that exchangeof.ai logo on top and place the "transfer the AI
         commitment you wont use" and other things below it in a good design manner, no animation"): the last section,
         right after the readers, the third dark island on the hero's ground, named by the lede; a STILL sign-off — the
         lockup on top (loaded, its bottom above the h2's top), the h2 centred on the screen's axis, then the door and
         the waitlist line on ONE row from md (the same top) and stacked at 390 (the line under the door); one outline
         door here and two on the page; no form, no canvas, no chart in it (the page's one chart is the hero's);
         nothing sticky or fixed, no running animation in the section and no element in it with an `animation-name`;
         nothing wider than the screen;
         part 7 (17 Oct 2026, the landing audit — work/landing/audit/AUDIT.md; docs/ui-rules.md §5 "Round 4 · landing part 7
         records"): the first screen's second line is the hero's own (`landing.hero.lede`) and `landing.lede` is the
         closing's h2, once; "how" is a 300svh track whose steps start at 0, .2, .4 and .6 of the travel, each title an
         in-page link that jumps to its step, focus into a row jumps there too, and step four's door is the shared
         `.landing-door` fill; the three reader doors all go forward (sign-up on "Just me", sign-up on "A company", the
         provider page); the closing's fees line links /method#fees; the footer's row starts with Sign in and Price index;
         step three's letter and the who letter name the provider by its role; the plot top keys on height too (no
         painted pixel under the never line in the 1000 × 540 pane); the static bento is laid by its content with the
         index value at the display role; <html> carries `data-hydrated` once the page is live (the CSS failsafe shows
         the held parts at 6 s without it);
         part 8 (18 Oct 2026; the founder, of the screen after the hero: "what's this screen for, maybe we can change it
         because we already explain all those on our landing page later on" — he chose "index + what changes hands"):
         the bento is two cells, the index (where the chart lands) and the providers tile, whose six names come from the
         messages in the founder's order, each with its mark as a CSS mask (no image element, no link); the transfer, quotes, consent and audiences tiles
         are gone; one band in every window from md — at 1000 × 540 too, where the short window's two bands and 90svh
         spacer are retired: the chart lands in a slot at least 180 px tall, both tiles whole on the screen;
         part 8b (18 Oct 2026, the orchestrator's capture: 374 px of air between the caption and the chart at
         1440 × 900): from md the band is as tall as its content and centred in the stage (the grid is still the
         screen's height) — the two cells share their top and bottom, the same air above and below, and the chart's
         slot starts 16 px under the caption; at 1000 × 540 the band's top is about 78 px down;
         part 9 (18 Oct 2026; the founder, at his full window: "the main texts and titles are fucking small but examples
         and logos and etc. are fucking big"): the words are the landing editorial scale (app/globals.css
         `[data-landing]`, `landing-t-*`) — the room's lede and never line, the caption's label, value, day and line, the
         providers' label, line and "and others" each at its step's computed size — the providers' marks at text height
         (1em, the name's own size), the static bento's value at the value step; the caption grew, so at 1000 × 540 the
         band's top is about 63 px down.

   Not run here: it needs the production build on :3100 (playwright.config.ts). Verified with
   `npx playwright test --list`. Every string it compares to is read from the messages files. */
import { expect, test, type Locator, type Page } from '@playwright/test'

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
/** The providers tile's names, in the founder's order (part 8; components/landing/hero-tiles/providers.tsx `PROVIDERS`,
 *  the keys of `landing.tiles.providers.names`). */
const PROVIDERS = ['openai', 'anthropic', 'azure', 'bedrock', 'vertex', 'elevenlabs'] as const
/** The state each step names, as its code and its gloss key in `messages/<locale>/states.json`. */
const STEP_STATE: Record<(typeof STEPS)[number], { code: string; key: string }> = {
  offer: { code: 'listed', key: 'listing.listed' },
  buy: { code: 'matched', key: 'slice.matched' },
  consent: { code: 'consented', key: 'slice.consented' },
  delivered: { code: 'settled', key: 'slice.settled' },
}

const section = (page: Page, name: (typeof SECTIONS)[number]): Locator => page.locator(`main[data-landing] section[data-landing-section="${name}"]`)

/** The landing editorial scale (part 9, 18 Oct 2026; app/globals.css `[data-landing]`): each step is
 *  clamp(lo, base + per·vw, hi) in px — `per` px for every 100 px of the viewport's width (tests/unit/landing/hero-scene.test.ts
 *  pins the same numbers against the stylesheet). */
const LANDING_SCALE = {
  lede: [18, 14.4, 0.6, 24],
  name: [20, 16, 0.5, 26],
  line: [16, 13.6, 0.35, 20],
  label: [14, 12.8, 0.2, 17],
  value: [32, 20, 1.5, 48],
} as const
type ScaleStep = keyof typeof LANDING_SCALE
/** A step's px at a viewport `vw` px wide (CSS `vw` is the layout viewport's width, `innerWidth`). */
const scaleAt = (step: ScaleStep, vw: number): number => {
  const [lo, base, per, hi] = LANDING_SCALE[step]
  return Math.min(hi, Math.max(lo, base + (per * vw) / 100))
}
/** How far each computed size (px) is from its step, the worst of them. */
const offScale = (sizes: readonly number[], steps: readonly ScaleStep[], vw: number): number => Math.max(...sizes.map((px, i) => Math.abs(px - scaleAt(steps[i]!, vw))))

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
  // The foot of the stage's FIRST SCREEN: the stage's own foot (part 7's short md window, where the stage grew to hold
  // the whole bento and the band stayed on its top 100svh, is retired in part 8; the static stage may run taller).
  expect(Math.round(at.band.bottom), 'touching the foot of the stage\'s first screen').toBe(Math.round(Math.min(at.stage.bottom, at.stage.top + at.vh)))
  expect(Math.abs(at.band.height - Math.max(floor, at.vh * share)), `${share * 100}svh, never under ${floor} px`).toBeLessThan(1)
  expect(Number(at.band.z), 'the band under the room').toBeLessThan(Number(at.room.z))
  expect(Math.abs(at.room.middle - (at.stage.top + Math.min(at.stage.bottom, at.stage.top + at.vh)) / 2), 'the room centred in the stage').toBeLessThanOrEqual(2)
  expect(at.band.top, 'the room\'s lower part stands on the band').toBeLessThan(at.ctaBottom)
  expect(at.candleTop, 'the chart is drawn').not.toBeNull()
  if (at.vw >= 768) {
    // Since part 1g the text bends into the visual: under the centred text columns the candles stay below Request
    // access; the latest, highest candles at the right rise into the room, but never into the h1. A short stage (under
    // 700 px) keeps the plot at 42 % (the audit of 17 Oct 2026, rank 7), so the blend is the tall stage's.
    expect(at.candleTopCentre ?? at.candleTop!, 'under the text columns no candle reaches above Request access').toBeGreaterThan(at.ctaBottom)
    expect(at.candleTop!, 'the rising right side stays below the h1').toBeGreaterThan(at.h1Bottom)
    if (at.vh >= 700) expect(at.candleTop!, 'and does rise into the room: the blend').toBeLessThan(at.ctaBottom)
  } else {
    expect(at.candleTop!, 'on a phone the text spans the width: no candle above Request access\'s bottom edge').toBeGreaterThan(at.ctaBottom)
  }
  expect(at.red, 'no red on the chart (the founder, 17 Oct 2026)').toBe(0)
  // The chart's moving wrapper, and the providers' six marks (part 8c: each a CSS mask of this origin's file) in the bento.
  expect(at.masked, 'one masked element on the stage: the chart\'s moving wrapper; then the six marks').toEqual(['landingChartMove', ...PROVIDERS.map(() => 'landingProviderMark')])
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
  // Part 7 (rank 10): the step links and the jump belong to the pinned tree only.
  await expect(how.locator('[data-landing-step-link]'), 'no step link in the static tree: no raised row, no track to jump in').toHaveCount(0)
  await expect(how.locator('[data-landing-how-mark]'), 'no mark in the static tree').toHaveCount(0)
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
    // The first screen's line is the hero's own (the audit of 17 Oct 2026, rank 6); `landing.lede` is the closing's h2, once.
    await expect(section(page, 'hero').locator('[data-landing-hero-text] > p').first()).toHaveText(msg(locale, 'landing', 'hero.lede'))
    await expect(page.getByText(msg(locale, 'landing', 'lede'), { exact: true }), 'the closing\'s message is not repeated on the first screen').toHaveCount(1)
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
      await expect(o, 'a fill, no border (17 Oct 2026)').toHaveAttribute('data-variant', 'secondary')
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

    // Prices: the header's link (the footer's row carries the second since part 7, rank 12 — the footer test below).
    const prices = page.locator('header a[data-landing-nav-link="prices"]')
    await expect(prices, 'one door to Prices, in the header').toHaveCount(1)
    await expect(prices).toHaveAttribute('href', `/${locale}${routes.prices}`)
    expect(routes.prices).toBe('/series')

    // The method: the footer's link. The fees: the closing's fees link (part 7, the audit's rank 5 — the fees door
    // that went with "What we never do" in part 4 returns as one still line under the closing's row).
    const method = page.locator(`footer a[href$="${routes.method}"]`)
    expect(await method.count(), 'at least one door to the method, in the footer').toBeGreaterThan(0)
    for (const a of await method.all()) await expect(a).toHaveAttribute('href', `/${locale}${routes.method}`)

    const fees = page.locator('main a[data-landing-link="fees"]')
    await expect(fees, 'one door to the fees, in the closing').toHaveCount(1)
    await expect(section(page, 'closing').locator('a[data-landing-link="fees"]')).toHaveCount(1)
    await expect(fees).toHaveAttribute('href', `/${locale}${routes.method}#fees`)
    await expect(fees).toContainText(msg(locale, 'landing', 'closing.feesLink'))
    await expect(fees, 'a plain link: never a button, never a CTA').not.toHaveAttribute('data-slot')
    await expect(fees).not.toHaveAttribute('data-landing-cta')

    // The existing line for a person not ready to apply is still there, and still goes to the waitlist form.
    await expect(page.locator('main a[data-landing-link="waitlist"]')).toHaveAttribute('href', `/${locale}${routes.joinWaitlist()}`)
  })

  test('(g) the provider door opens the provider page', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    await page.locator('main a[data-landing-link="provider"]').click()
    await page.waitForURL((u) => u.pathname === `/${locale}${routes.contact}` && u.searchParams.get('about') === 'provider')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(msg(locale, 'auth', 'contact.titleProvider'))
  })

  test('(g) the fees link opens the method at its fees section', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    await page.locator('main a[data-landing-link="fees"]').click()
    await page.waitForURL((u) => u.pathname === `/${locale}${routes.method}` && u.hash === '#fees')
    await expect(page.locator('#fees')).toHaveCount(1)
  })

  test('(g) the two sign-up doors open the chooser on the answer their picture shows (part 7, the audit\'s ranks 3 and 4)', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    for (const [key, kind] of [
      ['people', 'personal'],
      ['teams', 'company'],
    ] as const) {
      await openLanding(page, locale)
      const door = section(page, 'who').locator(`[data-landing-reader="${key}"] a[data-landing-link="signup"]`)
      await door.scrollIntoViewIfNeeded()
      await door.click()
      await page.waitForURL((u) => u.pathname === `/${locale}${routes.auth.signup}` && u.searchParams.get('kind') === kind)
      await expect(page.locator(`[data-kind-option="${kind}"] [role="radio"]`), `${key}: the chooser opens on its answer`).toHaveAttribute('data-state', 'checked')
    }
  })

  test('(g) the footer\'s row starts with Sign in and Price index — the header\'s words, for when the header has scrolled away', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const links = page.getByRole('contentinfo').locator('p').nth(1).getByRole('link')
    await expect(links.nth(0)).toHaveText(msg(locale, 'nav', 'items.login'))
    await expect(links.nth(0)).toHaveAttribute('href', `/${locale}${routes.auth.login}`)
    await expect(links.nth(0)).toHaveAttribute('data-footer-lead', 'login')
    await expect(links.nth(1)).toHaveText(msg(locale, 'landing', 'header.nav.prices'))
    await expect(links.nth(1)).toHaveAttribute('href', `/${locale}${routes.prices}`)
    await expect(links.nth(1)).toHaveAttribute('data-footer-lead', 'prices')
    await expect(links.nth(2), 'then the row as every page has it').toHaveAttribute('href', `/${locale}${routes.method}`)
    for (const a of await links.all()) expect(await a.evaluate((e) => getComputedStyle(e).textDecorationLine)).toBe('none')
    // Only the landing passes them: the sign-in page's footer is the one it was.
    await page.goto(`/${locale}${routes.auth.login}`)
    await expect(page.getByRole('contentinfo').locator('[data-footer-lead]')).toHaveCount(0)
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

    /* One lockup in the header, the reversed Open one (part 1e, the founder: "use that logo on navbar and make our logo a
       bit bigger"): the ground under the header is the dark stage in both themes. The page draws the same file once
       more, at the closing's top (part 5g, 17 Oct 2026, the founder: "just put that exchangeof.ai logo on top"), and no
       other mark. */
    const marks = header.locator('img[data-brand-mark]')
    await expect(marks).toHaveCount(1)
    await expect(marks).toHaveAttribute('data-brand-mark', 'dark')
    await expect(marks).toHaveAttribute('alt', '')
    await expect(marks).toHaveAttribute('src', '/brand/lockup-open-white.svg')
    await expect(page.locator('img[src*="/brand/"]'), 'two brand elements on the page: the header\'s and the closing\'s').toHaveCount(2)
    await expect(section(page, 'closing').locator('img[data-landing-closing-lockup][src="/brand/lockup-open-white.svg"]'), 'the other one signs the page off').toHaveCount(1)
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
    // Two cells since part 8 (18 Oct 2026): the index, where the chart lands, and the providers tile. (The cell and the
    // tile inside it both carry `data-landing-tile`, so the cell is the grid's direct child.)
    await expect(tiles).toHaveCount(2)
    expect(await tiles.evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-tile')))).toEqual(['index', 'providers'])
    // The index's labels are plain words (rank 13): the series and the line under the value.
    const caption = grid.locator(':scope > [data-landing-tile="index"] [data-landing-tile-caption]')
    await expect(caption).toContainText(msg(locale, 'landing', 'hero.figure.series'))
    await expect(caption).toContainText(msg(locale, 'landing', 'hero.figure.line'))
    // What changes hands: the label, the line, six names in the founder's order from the messages, "and others" — in
    // their marks as CSS masks (part 8c) — no image element, no link, nothing that is data.
    const providers = grid.locator(':scope > [data-landing-tile="providers"]')
    await expect(providers).toContainText(msg(locale, 'landing', 'tiles.providers.title'))
    await expect(providers).toContainText(msg(locale, 'landing', 'tiles.providers.line'))
    await expect(providers).toContainText(msg(locale, 'landing', 'tiles.providers.more'))
    await expect(providers.locator('li[data-landing-provider]')).toHaveText(PROVIDERS.map((k) => msg(locale, 'landing', `tiles.providers.names.${k}`)))
    expect(await providers.locator('li[data-landing-provider]').evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-provider')))).toEqual([...PROVIDERS])
    await expect(providers.locator('img, svg, picture, canvas, a, button, [data-landing-data], [data-landing-sample]')).toHaveCount(0)
    // Part 8c (the founder: "you can use maybe their logo too"): six marks, one a provider, each a CSS mask of this
    // origin's own file on a span in the current ink — never an image, never a third-party request — and, from md, the
    // names at the title role (display from a 24 rem content box; part 8d): never under it.
    const marks = await providers.locator('[data-landing-provider-mark]').evaluateAll((els) =>
      els.map((e) => ({ key: e.getAttribute('data-landing-provider-mark'), mask: getComputedStyle(e).maskImage, origin: location.origin, w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height })),
    )
    expect(marks.map((m) => m.key)).toEqual([...PROVIDERS])
    const nameSize = await providers.locator('li[data-landing-provider]').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
    expect(nameSize, 'the names never under the title role').toBeGreaterThanOrEqual(20)
    for (const m of marks) {
      expect(m.mask, `${m.key}: the mark is this origin's file`).toBe(`url("${m.origin}/brand/providers/${m.key}.svg")`)
      // Part 9 (the founder: "logos … are fucking big"): the mark at text height, 1em — its name's size, never more.
      expect(Math.max(Math.abs(m.w - nameSize), Math.abs(m.h - nameSize)), `${m.key}: a mark the height of its name (1em)`).toBeLessThanOrEqual(0.5)
    }
    // Part 9: the words that explain the bento are the landing editorial scale — the caption's label, value, day and
    // line; the providers' label, line and "and others" — each at its step's computed size at this window.
    const words = await grid.evaluate((g) => {
      const px = (q: string) => parseFloat(getComputedStyle(g.querySelector(q)!).fontSize)
      const caption = ':scope > [data-landing-tile="index"] [data-landing-tile-caption] [data-landing-data] > span'
      const tile = ':scope > [data-landing-tile="providers"] > [data-landing-tile="providers"] > p'
      return {
        vw: window.innerWidth,
        caption: [1, 2, 3, 4].map((n) => px(`${caption}:nth-child(${n})`)),
        providers: [1, 2, 3].map((n) => px(`${tile}:nth-of-type(${n})`)),
      }
    })
    expect(offScale(words.caption, ['label', 'value', 'label', 'line'], words.vw), `the caption at the scale (${words.caption.join(' · ')} px at ${words.vw})`).toBeLessThanOrEqual(0.05)
    expect(offScale(words.providers, ['label', 'line', 'label'], words.vw), `the providers' words at the scale (${words.providers.join(' · ')} px at ${words.vw})`).toBeLessThanOrEqual(0.05)
    await expect(grid.locator(':scope > :is([data-landing-tile="consent"], [data-landing-tile="audiences"], [data-landing-tile="ticket"], [data-landing-tile="quotes"])'), 'the retired tiles').toHaveCount(0)
    const text = hero.locator('[data-landing-hero-text]')
    const opacity = (l: Locator) => l.evaluate((el) => Number(getComputedStyle(el).opacity))
    // Part 9: the room's lede and never line on the scale too (the h1 and Request access keep theirs).
    const room = await text.evaluate((el) => ({ vw: window.innerWidth, sizes: Array.from(el.querySelectorAll(':scope > p')).map((p) => parseFloat(getComputedStyle(p).fontSize)) }))
    expect(room.sizes, 'two lines of words under the h1: the lede and the never line').toHaveLength(2)
    expect(offScale(room.sizes, ['lede', 'label'], room.vw), `the lede and the never line at the scale (${room.sizes.join(' · ')} px at ${room.vw})`).toBeLessThanOrEqual(0.05)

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
    expect(await tiles.evaluateAll((els) => els.map((e) => Number(getComputedStyle(e).opacity))), 'no tile shows yet').toEqual([0, 0])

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

    // Part 8b (18 Oct 2026, the orchestrator's capture: part 8's screen-tall index cell left 374 px of air between the
    // caption and the chart at 1440 × 900): from md the bento is ONE band as tall as its content, centred in the stage,
    // and the chart's slot starts the cell's gap-4 under the caption. (At the end of the track the stage is pinned at
    // the top, so its box is the screen's.)
    const band = await hero.evaluate((el) => {
      const box = (q: string) => el.querySelector(q)!.getBoundingClientRect()
      const index = box('[data-landing-tiles] > [data-landing-tile="index"]')
      const providers = box('[data-landing-tiles] > [data-landing-tile="providers"]')
      const stage = box('[data-landing-stage]')
      return {
        vw: window.innerWidth,
        tops: [index.top, providers.top],
        bottoms: [index.bottom, providers.bottom],
        above: index.top - stage.top,
        below: stage.bottom - index.bottom,
        air: box('[data-landing-chart-slot]').top - box('[data-landing-tiles] > [data-landing-tile="index"] [data-landing-tile-caption]').bottom,
      }
    })
    expect(band.vw, 'this describe runs from md (1440 × 810)').toBeGreaterThanOrEqual(768)
    expect(Math.abs(band.tops[0]! - band.tops[1]!), 'one band: the two cells share their top').toBeLessThanOrEqual(1)
    expect(Math.abs(band.bottoms[0]! - band.bottoms[1]!), 'one band: the two cells share their bottom').toBeLessThanOrEqual(1)
    expect(Math.abs(band.above - band.below), 'the band is centred in the stage').toBeLessThanOrEqual(1)
    expect(Math.abs(band.air - 16), 'no dead air: the slot starts 16 px under the caption').toBeLessThanOrEqual(2)

    // Reversible: back at the top, the first screen is the first screen again.
    await travelTo('top')
    await expect(hero).toHaveAttribute('data-landing-morph', 'start')
    await expect.poll(() => opacity(text)).toBe(1)
    await expect(grid).toHaveAttribute('aria-hidden', 'true')
    await expect(hero.locator('a[data-landing-cta="request-access"]')).toBeVisible()
  })

  test('(i) hydration: the landing sets data-hydrated on <html>, so the failsafe never fires on a live page', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  })

  test('(i) without hydration the held parts show by 6 s (the failsafe, rank 14)', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    // The server's page, no client script: the production build's chunks are blocked (CSS rides the same path, so only .js).
    await page.route(/\/_next\/static\/chunks\/.*\.js(?:\?|$)/, (r) => r.abort())
    await page.goto(`/${locale}`)
    await expect(page.locator('html')).not.toHaveAttribute('data-hydrated')
    const held = page.locator('section[data-landing-section="who"] .landing-rise').first()
    await expect.poll(() => held.evaluate((e) => getComputedStyle(e).opacity), { timeout: 10_000 }).toBe('1')
  })

  // ── "how" (part 2, 17 Oct 2026): pinned, scrubbed by the step, reversible ───────────────────────

  test('(i) "how" is pinned, never fixed: one sticky stage in a 300svh track, no ancestor clipping it, one dark island', async ({ page }, testInfo) => {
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
    expect(Math.abs(pin.track - 3), 'the track is three screens tall (part 7; four before)').toBeLessThan(0.02)
    // The ground is the hero's: the page is one dark surface from the top through this section.
    const grounds = await page.evaluate(() => ['hero', 'how'].map((n) => getComputedStyle(document.querySelector(`section[data-landing-section="${n}"]`)!).backgroundColor))
    expect(grounds[1]).toBe(grounds[0])
    // The four screens are in ONE frame, a picture: aria-hidden, inert, no control inside, no data-slot button.
    const frame = how.locator('[data-landing-how-frame]')
    await expect(frame).toHaveCount(1)
    await expect(frame).toHaveAttribute('aria-hidden', 'true')
    await expect(frame.locator('[data-landing-how-screen]')).toHaveCount(4)
    await expect(frame.locator('a, button, input, select, textarea, [data-slot="button"], [tabindex]')).toHaveCount(0)
    // Step three's letter names the provider by its role, as the who letter does (rank 13; the consent tile that did too
    // is retired, part 8): no screen in the frame prints a provider's name. (The bento's providers tile names six in type,
    // as where commitments sit — never a signed approval.)
    await expect(frame.locator('[data-landing-how-screen="consent"] [data-landing-frame-focal]')).toContainText(msg(locale, 'landing', 'tiles.yourProvider'))
    await expect(frame).not.toContainText('Azure AI Foundry')
  })

  test('(i) "how": each step\'s share of the track (0–.2, .2–.4, .4–.6, .6–1) shows its step — the matching screen in the frame, the matching row raised — and it runs back', async ({ page }, testInfo) => {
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

    /** The middle of each step's share of the travel (part 7: 0–.2, .2–.4, .4–.6, then step four the long end .6–1). */
    const MIDDLES = [0.1, 0.3, 0.5, 0.8]
    for (const n of [0, 1, 2, 3]) {
      await scrollTo(MIDDLES[n]!)
      await expectStep(n)
    }
    // Reversible: back up the track, the earlier steps return.
    for (const n of [2, 1, 0]) {
      await scrollTo(MIDDLES[n]!)
      await expectStep(n)
    }
    // The thresholds: a hundredth of the travel short of and past each start (.2, .4, .6) — 16 px at 810 tall.
    for (const [share, n] of [[0.19, 0], [0.21, 1], [0.39, 1], [0.41, 2], [0.59, 2], [0.61, 3]] as const) {
      await scrollTo(share)
      await expect(how, `at ${share} of the travel`).toHaveAttribute('data-landing-how-step', String(n))
    }

    // Only the fourth row carries the door, and the outline count on the page stays two.
    await expect(how.locator('[data-landing-step="delivered"] a[data-landing-cta="request-access-outline"]')).toHaveCount(1)
    await expect(page.locator('main a[data-landing-cta="request-access-outline"]')).toHaveCount(2)
  })

  test('(i) "how": each step\'s title is an in-page link that jumps to its step at once; focus jumps there too, so the raised row, the frame and the focus agree (part 7)', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const how = section(page, 'how')
    await expect(how).toHaveAttribute('data-landing-how', 'pinned')
    const MIDDLES = [0.1, 0.3, 0.5, 0.8]

    // Four links, one in each row's h3, named by the title; links, never Buttons.
    const links = how.locator('[data-landing-step] h3 > a[data-landing-step-link]')
    await expect(links).toHaveCount(4)
    expect(await links.evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-step-link')))).toEqual([...STEPS])
    for (const step of STEPS) {
      const a = how.locator(`a[data-landing-step-link="${step}"]`)
      await expect(a).toHaveAttribute('href', `#how-step-${step}`)
      await expect(a).toHaveText(msg(locale, 'landing', `how.${step}.title`))
      await expect(a, 'a link, never a Button').not.toHaveAttribute('data-slot', /.*/)
    }
    // A zero-height, inert mark a step, on the track itself, at the middle of the step's share of the travel.
    const marks = await how.evaluate((root) => {
      const stage = root.querySelector<HTMLElement>('[data-landing-how-stage]')!
      const travel = (root as HTMLElement).offsetHeight - stage.offsetHeight
      const top = root.getBoundingClientRect().top
      return Array.from(root.querySelectorAll<HTMLElement>('[data-landing-how-mark]')).map((m) => ({
        id: m.id,
        at: (m.getBoundingClientRect().top - top) / travel,
        height: m.getBoundingClientRect().height,
        hidden: m.getAttribute('aria-hidden'),
        inert: m.inert,
        onTrack: m.parentElement === root,
      }))
    })
    expect(marks.map((m) => ({ id: m.id, height: m.height, hidden: m.hidden, inert: m.inert, onTrack: m.onTrack }))).toEqual(
      STEPS.map((st) => ({ id: `how-step-${st}`, height: 0, hidden: 'true', inert: true, onTrack: true })),
    )
    marks.forEach((m, i) => expect(Math.abs(m.at - MIDDLES[i]!), `${m.id}: the middle of its share`).toBeLessThan(0.002))

    /** Where the window is in the track, whether the stage is pinned, what has the focus, the hash. */
    const place = () =>
      how.evaluate((root) => {
        const stage = root.querySelector<HTMLElement>('[data-landing-how-stage]')!
        const travel = (root as HTMLElement).offsetHeight - stage.offsetHeight
        const top = root.getBoundingClientRect().top + window.scrollY
        const f = document.activeElement
        return {
          share: (window.scrollY - top) / travel,
          stageTop: Math.round(stage.getBoundingClientRect().top),
          focused: f?.getAttribute('data-landing-step-link') ?? f?.getAttribute('data-landing-cta') ?? null,
          hash: location.hash,
        }
      })
    const raisedRows = () =>
      how.evaluate((root) => {
        const clear = (c: string) => c === 'transparent' || /(?:\/\s*0(?:\.0+)?\s*\)|,\s*0\s*\))$/.test(c)
        return Array.from(root.querySelectorAll<HTMLElement>('[data-landing-step]')).map((el) => !clear(getComputedStyle(el).backgroundColor))
      })
    const only = (n: number) => [0, 1, 2, 3].map((i) => i === n)

    // Pointer: a click jumps at once to the middle of the step's share; the hash is not followed; no focus is left behind.
    await how.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY))
    for (const [n, step] of [[2, 'consent'], [3, 'delivered'], [1, 'buy'], [0, 'offer']] as const) {
      await how.locator(`a[data-landing-step-link="${step}"]`).click()
      await expect(how).toHaveAttribute('data-landing-how-step', String(n))
      const p = await place()
      expect(Math.abs(p.share - MIDDLES[n]!), `${step}: the middle of its share`).toBeLessThanOrEqual(0.01)
      expect(p.stageTop, `${step}: the stage pinned`).toBe(0)
      expect(p.focused, `${step}: a pointer press leaves no focus on the title`).toBeNull()
      expect(p.hash, `${step}: the jump is in place; the hash is not followed`).toBe('')
      await expect.poll(raisedRows, { message: `${step}: only its row raised`, timeout: 5_000 }).toEqual(only(n))
    }

    // Keyboard: focus on a row's link jumps to its step; Tab tours the four steps, then the door, with no split.
    await page.evaluate(() => window.scrollTo(0, 0))
    await how.locator('a[data-landing-step-link="offer"]').focus()
    await expect(how).toHaveAttribute('data-landing-how-step', '0')
    expect((await place()).stageTop, 'focus into the section: the stage pinned on step one').toBe(0)
    for (const [n, step] of [[1, 'buy'], [2, 'consent'], [3, 'delivered']] as const) {
      await page.keyboard.press('Tab')
      await expect(page.locator(':focus')).toHaveAttribute('data-landing-step-link', step)
      await expect(how).toHaveAttribute('data-landing-how-step', String(n))
      await expect.poll(raisedRows, { message: `Tab to ${step}`, timeout: 5_000 }).toEqual(only(n))
    }
    await page.keyboard.press('Tab')
    await expect(page.locator(':focus')).toHaveAttribute('data-landing-cta', 'request-access-outline')
    await expect(how, 'the door is step four\'s: no jump').toHaveAttribute('data-landing-how-step', '3')

    // From below (the stage scrolled away), focus on the door pins the stage on step four: the track's top + travel × 0.8.
    // The door still holds the focus from the Tab tour above, and focusing the focused element is a no-op — no focus
    // event, so no jump, and no scroll: at the gate of 18 Oct 2026 the window stayed where the scroll below left it, the
    // track's foot + 10 px, (2430 + 10) / 1620 = 1.506 of the travel at 1440 × 810, which is the 0.706 it reported off
    // 0.8. So the focus leaves the door first and then arrives on it from below, as a Shift+Tab from the next section's
    // first control would bring it.
    const door = how.locator('a[data-landing-cta="request-access-outline"]')
    await door.blur()
    await how.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().bottom + window.scrollY + 10))
    expect((await place()).share, 'below the track: the stage scrolled away').toBeGreaterThan(1)
    await door.focus()
    await expect(page.locator(':focus')).toHaveAttribute('data-landing-cta', 'request-access-outline')
    await expect(how).toHaveAttribute('data-landing-how-step', '3')
    // The jump is made in the focus event and checked once more on the next frame (use-section-progress.ts `toStep`:
    // the browser's own scroll-into-view of the focused door comes after the event), so the place is polled.
    await expect.poll(async () => Math.abs((await place()).share - 0.8), { message: 'step four\'s jump', timeout: 5_000 }).toBeLessThanOrEqual(0.01)
    const back = await place()
    expect(back.stageTop).toBe(0)
    await expect.poll(raisedRows, { message: 'the door\'s row raised', timeout: 5_000 }).toEqual(only(3))
    // On its lit row the shared door is the stage ground (`.landing-how .landing-door`), a step apart from the row. The
    // pointer is moved off the door first: its hover fill is another colour.
    await page.mouse.move(2, 2)
    const fills = await how.evaluate((root) => ({
      door: getComputedStyle(root.querySelector('a[data-landing-cta="request-access-outline"]')!).backgroundColor,
      ground: getComputedStyle(root).backgroundColor,
      row: getComputedStyle(root.querySelector('[data-landing-step="delivered"]')!).backgroundColor,
    }))
    await expect(how.locator('a[data-landing-cta="request-access-outline"]')).toHaveClass(/\blanding-door\b/)
    expect(fills.door, 'the door on the stage ground').toBe(fills.ground)
    expect(fills.door, 'a step apart from its lit row').not.toBe(fills.row)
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

    // The doors: the landing's shared Door, one a reader, 44 px — all three FORWARD since part 7 (the audit's ranks 3 and 4):
    // the sign-up opened on the reader's own answer, the provider page — never a request-access door.
    const DOORS = [
      { key: 'people', link: 'signup', href: `/${locale}${routes.auth.signup}?kind=personal` },
      { key: 'teams', link: 'signup', href: `/${locale}${routes.auth.signup}?kind=company` },
      { key: 'providers', link: 'provider', href: `/${locale}${routes.forProviders()}` },
    ] as const
    await expect(who.locator('a[data-landing-link]')).toHaveCount(3)
    for (const d of DOORS) {
      const door = who.locator(`[data-landing-reader="${d.key}"] a[data-landing-link="${d.link}"]`)
      await expect(door).toHaveCount(1)
      await expect(door).toHaveAttribute('data-slot', 'button')
      await expect(door, 'a fill, no border (17 Oct 2026)').toHaveAttribute('data-variant', 'secondary')
      await expect(door, 'the shared Door: the landing fill').toHaveClass(/(?:^|\s)landing-door(?:\s|$)/)
      await expect(door).toHaveAttribute('href', d.href)
      await expect(door).toHaveText(msg(locale, 'landing', `who.${d.key}.link`))
      expect((await door.evaluate((e) => e.getBoundingClientRect().height)) >= 44 - 0.5, `${d.key}: a 44 px door`).toBe(true)
    }
    await expect(who.locator('[data-landing-cta]'), 'the who doors are not the request-access doors').toHaveCount(0)
    await expect(who.locator('a[href^="#"], a[data-landing-link="how"]'), 'no in-page door: no reader is sent back up the page').toHaveCount(0)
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
    /* The primary fill as the browser computes it, read off a probe: since part 7 (the audit's rank 1) the phone's drawn
       press is a quiet ink wash a tier below the doors, so it no longer carries the primary fill to compare against. */
    const primary = await who.evaluate((root) => {
      const probe = document.createElement('span')
      probe.style.backgroundColor = 'var(--primary)'
      root.appendChild(probe)
      const c = getComputedStyle(probe).backgroundColor
      probe.remove()
      return c
    })
    const press = await who.locator('[data-landing-reader="people"] [data-landing-fake-button]').evaluate((e) => getComputedStyle(e).backgroundColor)
    expect(press, 'the drawn press is never the primary fill: it must not outshine the real door (part 7, rank 1)').not.toBe(primary)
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
    // Part 8c (the founder: "the space usage here is also terrible"): from md the desk's path runs ACROSS — the three
    // states on one row, left to right, one column each — the ticket's price holds the row's right edge, and the panel is
    // as tall as its content (no floor).
    if ((await page.evaluate(() => innerWidth)) >= 768) {
      const desk = await page.locator('[data-landing-who-screen="teams"]').evaluate((root) => {
        const steps = Array.from(root.querySelectorAll('[data-landing-frame-progress-step]')).map((s) => s.getBoundingClientRect())
        const block = root.querySelector('[data-landing-desk-block="transfers"]')!.getBoundingClientRect()
        const price = root.querySelector('[data-landing-desk-ticket] > [data-landing-data]')!.getBoundingClientRect()
        return { tops: steps.map((r) => Math.round(r.top)), lefts: steps.map((r) => Math.round(r.left)), priceRight: Math.round(block.right - price.right), floor: /\bmin-h-/.test(root.getAttribute('class') ?? '') }
      })
      expect(new Set(desk.tops).size, 'one row: the three states share a top').toBe(1)
      expect(desk.lefts[0]! < desk.lefts[1]! && desk.lefts[1]! < desk.lefts[2]!, 'left to right').toBe(true)
      expect(desk.priceRight, 'the price at the block\'s right edge').toBeLessThanOrEqual(1)
      expect(desk.floor, 'as tall as its content: no floor').toBe(false)
    }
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
        primary: (() => {
          const probe = document.createElement('span')
          probe.style.backgroundColor = 'var(--primary)'
          root.appendChild(probe)
          const c = getComputedStyle(probe).backgroundColor
          probe.remove()
          return c
        })(),
        moving: [...style('[data-landing-frame-progress-step]'), ...style('[data-landing-frame-act] > *')].filter((x) => x.o !== '1' || x.a !== 'none').length,
      }
    })
    expect(ends.fill, 'the chosen fill is there at once').toBe(ends.primary)
    expect(ends.moving, 'the path and the letter\'s act are there at once, unanimated').toBe(0)
  })

  // ── "closing" (part 5, 17 Oct 2026; parts 5b, 5d, 5e and 5f the same day; STILL since part 5g, the same day — the
  //    founder: "no animation"): the sign-off — the lockup on top, the message under it, then the door and the waitlist
  //    line; nothing moves and nothing waits to be reached

  test('(i) "closing": a still sign-off — the lockup on top, the h2 centred under it, the door and the waitlist line on one row (stacked at 390); no canvas, no chart, no form, no animation', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const closing = section(page, 'closing')

    // The last section, right after the readers, the third dark island on the hero's ground, named by the lede.
    const names = await page.locator('main[data-landing] section[data-landing-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-section')))
    expect(names[names.length - 1], 'the closing is the last section').toBe('closing')
    expect(names.indexOf('closing'), 'right after the readers').toBe(names.indexOf('who') + 1)
    await expect(closing).toHaveAttribute('id', 'closing')
    await expect(closing, 'a dark island in both themes').toHaveAttribute('data-theme', 'dark')
    const grounds = await page.evaluate(() => ['hero', 'closing'].map((n) => getComputedStyle(document.querySelector(`section[data-landing-section="${n}"]`)!).backgroundColor))
    expect(grounds[1], 'the hero\'s ground').toBe(grounds[0])
    await expect(closing.getByRole('heading', { level: 2 })).toHaveAccessibleName(msg(locale, 'landing', 'lede'))

    // One door here and two on the page; the waitlist link; no form; one picture — the lockup — and no canvas or chart:
    // the page's one chart is the hero's.
    await expect(closing.locator('a[data-landing-cta="request-access-outline"]')).toHaveCount(1)
    await expect(page.locator('main a[data-landing-cta="request-access-outline"]')).toHaveCount(2)
    await expect(closing.locator('a[data-landing-link="waitlist"]')).toHaveCount(1)
    await expect(closing.locator('[data-join-waitlist]')).toContainText(msg(locale, 'landing', 'notReady'))
    const feesLine = closing.locator('[data-landing-closing-fees]')
    await expect(feesLine, 'one fees line under the row (part 7, rank 5)').toHaveCount(1)
    await expect(feesLine).toContainText(msg(locale, 'landing', 'closing.fees'))
    await expect(feesLine.locator('a[data-landing-link="fees"]')).toHaveAttribute('href', `/${locale}${routes.method}#fees`)
    await expect(closing.locator('a[data-landing-link]'), 'two link names: the waitlist and the fees').toHaveCount(2)
    await expect(closing.locator('a[data-landing-cta="request-access-outline"]'), 'the shared Door').toHaveClass(/(?:^|\s)landing-door(?:\s|$)/)
    await expect(closing.locator('form, input, [type="submit"]'), 'no form on the landing').toHaveCount(0)
    await expect(closing.locator('canvas'), 'no canvas').toHaveCount(0)
    await expect(closing.locator('[data-chart], [role="img"], [data-landing-figure], svg')).toHaveCount(0)
    await expect(page.locator('[data-chart]'), 'the landing\'s one chart is the hero\'s').toHaveCount(1)
    await expect(closing.locator('img'), 'one picture: the lockup').toHaveCount(1)

    // From md (this describe's 1440 × 810), then at 390 × 844 — the same tree, nothing to wait for.
    for (const at of [
      { width: 1440, height: 810, wide: true },
      { width: 390, height: 844, wide: false },
    ]) {
      if (!at.wide) {
        await page.setViewportSize({ width: at.width, height: at.height })
        await page.waitForTimeout(300) // the reflow settles; nothing in the section is waiting on a clock
      }
      await closing.scrollIntoViewIfNeeded()
      const lockup = closing.locator('img[data-landing-closing-lockup]')
      await expect(lockup, `${at.width}: the lockup is drawn`).toBeVisible()
      await expect.poll(() => lockup.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { message: `${at.width}: the lockup has loaded`, timeout: 5_000 }).toBe(true)

      const laid = await closing.evaluate((root) => {
        const vw = document.documentElement.clientWidth
        const all = [root, ...Array.from(root.querySelectorAll('*'))]
        const box = (el: Element) => {
          const r = el.getBoundingClientRect()
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width }
        }
        const img = root.querySelector<HTMLImageElement>('img[data-landing-closing-lockup]')!
        const h2 = root.querySelector('h2')!
        return {
          vw,
          pinned: all.filter((el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position)).map((el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el).position}`),
          running: (root as HTMLElement).getAnimations({ subtree: true }).length,
          named: all.filter((el) => getComputedStyle(el).animationName !== 'none').map((el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el).animationName}`),
          wider: all.filter((el) => el.getBoundingClientRect().right > vw + 0.5 || el.getBoundingClientRect().left < -0.5).map((el) => el.tagName.toLowerCase()),
          sideways: (document.scrollingElement?.scrollWidth ?? 0) - window.innerWidth,
          lockup: { ...box(img), natural: img.naturalWidth, role: img.getAttribute('role'), alt: img.getAttribute('alt'), sameOrigin: new URL(img.currentSrc || img.src).origin === location.origin },
          h2: box(h2),
          h2Lines: Math.round(h2.getBoundingClientRect().height / parseFloat(getComputedStyle(h2).lineHeight)),
          door: box(root.querySelector('a[data-landing-cta="request-access-outline"]')!),
          line: box(root.querySelector('[data-join-waitlist]')!),
          fees: (() => {
            const p = root.querySelector('[data-landing-closing-fees]')!
            return { ...box(p), lines: Math.round(p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight)) }
          })(),
        }
      })
      const w = `${at.width}`
      expect(laid.pinned, `${w}: nothing sticky or fixed`).toEqual([])
      expect(laid.running, `${w}: no animation running in the section`).toBe(0)
      expect(laid.named, `${w}: no element in the section has an animation`).toEqual([])
      expect(laid.wider, `${w}: nothing wider than the screen`).toEqual([])
      expect(laid.sideways, `${w}: the page never scrolls sideways`).toBeLessThanOrEqual(0)
      // THE LOCKUP ON TOP: loaded, same origin, alt="", no role; 640 px wide from md, the column's width on a phone;
      // centred; its bottom above the h2's top.
      expect(laid.lockup.natural, `${w}: the lockup has pixels`).toBeGreaterThan(0)
      expect(laid.lockup.sameOrigin, `${w}: same origin`).toBe(true)
      expect(laid.lockup.alt).toBe('')
      expect(laid.lockup.role, 'never a role: measure.ts would count it as a chart').toBeNull()
      expect(Math.abs(laid.lockup.width - Math.min(640, laid.vw - 48)), `${w}: 640 px, or the column's width`).toBeLessThanOrEqual(1)
      expect(Math.abs((laid.lockup.left + laid.lockup.right) / 2 - laid.vw / 2), `${w}: the lockup centred`).toBeLessThanOrEqual(2)
      expect(laid.lockup.bottom, `${w}: the lockup, then the h2`).toBeLessThanOrEqual(laid.h2.top + 0.5)
      // THE MESSAGE, centred on the screen's axis: two lines from md, three on an English phone (Turkish may take four).
      expect(Math.abs((laid.h2.left + laid.h2.right) / 2 - laid.vw / 2), `${w}: the h2 centred`).toBeLessThanOrEqual(2)
      if (at.wide) expect(laid.h2Lines, `${w}: two lines`).toBeLessThanOrEqual(2)
      else if (locale === 'en') expect(laid.h2Lines, `${w}: three lines on a phone`).toBeLessThanOrEqual(3)
      // THE ROW under the h2: the door and the waitlist line on one row from md, the line under the door at 390.
      expect(laid.h2.bottom, `${w}: the h2, then the row`).toBeLessThanOrEqual(Math.min(laid.door.top, laid.line.top) + 0.5)
      if (at.wide) {
        expect(Math.abs(laid.line.top - laid.door.top), `${w}: the door and the waitlist line on one row`).toBeLessThanOrEqual(2)
        expect(laid.line.left, `${w}: the line beside the door, after it`).toBeGreaterThanOrEqual(laid.door.right)
      } else {
        expect(laid.line.top, `${w}: stacked — the line under the door`).toBeGreaterThanOrEqual(laid.door.bottom - 0.5)
        expect(Math.abs((laid.door.left + laid.door.right) / 2 - laid.vw / 2), `${w}: the door centred on its own line`).toBeLessThanOrEqual(2)
      }
      // THE FEES LINE (part 7): 24 px under the row, centred, one line from md, two at most on a phone.
      expect(laid.fees.top, `${w}: the row, then the fees line`).toBeGreaterThanOrEqual(Math.max(laid.door.bottom, laid.line.bottom) - 0.5)
      expect(Math.abs((laid.fees.left + laid.fees.right) / 2 - laid.vw / 2), `${w}: the fees line centred`).toBeLessThanOrEqual(2)
      if (at.wide) expect(laid.fees.lines, `${w}: one line`).toBe(1)
      else expect(laid.fees.lines, `${w}: two lines at most on a phone`).toBeLessThanOrEqual(2)
    }

    // THE ARITHMETIC in the founder's pane (part 7): the fees line's 42 px came out of py-24 (now py-18), so at 1000 × 540
    // the closing still fits the window — 72 + 382.6 + 72 = 526.6 px by the section's header (part 9: the fees line
    // is at the label step; 523.8 before).
    await page.setViewportSize({ width: 1000, height: 540 })
    await page.waitForTimeout(300) // the reflow settles; nothing in the section waits on a clock
    await closing.scrollIntoViewIfNeeded()
    const pane = await closing.evaluate((root) => ({
      section: root.getBoundingClientRect().height,
      column: root.querySelector('[data-landing-closing-words]')!.getBoundingClientRect().height,
    }))
    expect(pane.section, '1000 × 540: the closing fits the window').toBeLessThanOrEqual(540)
    expect(pane.column, '1000 × 540: the column fits inside py-18').toBeLessThanOrEqual(540 - 2 * 72)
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
    await expect(tiles).toHaveCount(2)
    await expect(hero.locator('[data-landing-tiles]'), 'the tiles are readable').not.toHaveAttribute('aria-hidden')
    // In the flow: after the hero layer, one under the other in document order.
    const layerBottom = await hero.locator('[data-landing-hero-layer]').evaluate((el) => el.getBoundingClientRect().bottom)
    const firstTop = await tiles.first().evaluate((el) => el.getBoundingClientRect().top)
    expect(firstTop, 'the tiles follow the hero').toBeGreaterThanOrEqual(layerBottom)

    // Laid by its content (the audit of 17 Oct 2026, rank 11): not a screen tall, one band from md (part 8: the index and
    // the providers, their edges lined up), no tile cutting its own content, and the index tile shows its number at the
    // display role.
    const bento = await hero.locator('[data-landing-tiles]').evaluate((grid) => {
      const cells = Array.from(grid.querySelectorAll<HTMLElement>(':scope > [data-landing-tile]')).map((el) => ({ slug: el.dataset.landingTile!, r: el.getBoundingClientRect(), clipped: el.scrollHeight > el.clientHeight + 1 }))
      const at = Object.fromEntries(cells.map((c) => [c.slug, { top: Math.round(c.r.top), bottom: Math.round(c.r.bottom) }]))
      const value = grid.querySelector<HTMLElement>('[data-landing-tile="index"] [data-landing-index-value]')!
      return { height: grid.getBoundingClientRect().height, vh: window.innerHeight, vw: window.innerWidth, at, clipped: cells.filter((c) => c.clipped).map((c) => c.slug), valueSize: parseFloat(getComputedStyle(value).fontSize) }
    })
    expect(bento.height, 'not a screen tall: laid by its content').toBeLessThan(bento.vh)
    expect([bento.at.providers!.top, bento.at.providers!.bottom], 'one band: the index and the providers').toEqual([bento.at.index!.top, bento.at.index!.bottom])
    expect(bento.clipped, 'no tile cuts its own content').toEqual([])
    expect(offScale([bento.valueSize], ['value'], bento.vw), `the index value at the landing's value step (part 9; ${bento.valueSize} px at ${bento.vw})`).toBeLessThanOrEqual(0.05)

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
    // No jump in the static tree (part 7): focus on the door leaves the window where it is.
    const door = section(page, 'how').locator('a[data-landing-cta="request-access-outline"]')
    await door.scrollIntoViewIfNeeded()
    const before = await page.evaluate(() => window.scrollY)
    await door.focus()
    expect(await page.evaluate(() => window.scrollY), 'the static tree never jumps').toBe(before)
  })

  test('(e) the phone header: Sign in at the right gutter, 44 px tall, apart from the lockup', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const box = await page.locator('header[data-landing-header]').evaluate((h) => {
      const lockup = h.querySelector('[data-wordmark]')!.getBoundingClientRect()
      const signIn = h.querySelector('[data-signed-out-doors] a')!.getBoundingClientRect()
      return { right: signIn.right, height: signIn.height, gap: signIn.left - lockup.right, edge: document.documentElement.clientWidth - parseFloat(getComputedStyle(h).paddingRight) }
    })
    expect(Math.abs(box.right - box.edge), 'at the right gutter (rank 12)').toBeLessThanOrEqual(1)
    expect(box.height, 'the landing\'s 44 px target').toBeGreaterThanOrEqual(44)
    expect(box.gap, 'not read as part of the lockup').toBeGreaterThan(40)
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
})

// ── the founder's review pane (part 7, rank 7) ─────────────────────────────────────────────────

test.describe('/ at 1000 × 540 (the founder\'s pane)', () => {
  test.use({ viewport: { width: 1000, height: 540 } })

  test('(i) no candle under the never line: a short band keeps the plot at 42 %', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const hero = section(page, 'hero')
    await expect(hero.locator('[data-chart][data-landing-figure]')).toHaveAttribute('data-reveal', 'done', { timeout: 10_000 })
    const inked = await hero.evaluate((root) => {
      const never = root.querySelector<HTMLElement>('[data-landing-hero-text]')!.lastElementChild!
      const range = document.createRange()
      range.selectNodeContents(never)
      const line = range.getBoundingClientRect()
      const canvas = root.querySelector('canvas')!
      const box = canvas.getBoundingClientRect()
      const sx = canvas.width / box.width
      const sy = canvas.height / box.height
      const d = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
      let n = 0
      for (let y = Math.max(0, Math.floor((line.top - box.top) * sy)); y < Math.min(canvas.height, Math.ceil((line.bottom - box.top) * sy)); y++)
        for (let x = Math.max(0, Math.floor((line.left - box.left) * sx)); x < Math.min(canvas.width, Math.ceil((line.right - box.left) * sx)); x++) if (d[(y * canvas.width + x) * 4 + 3]! > 0) n++
      return n
    })
    expect(inked, 'no painted pixel of the chart under the never line (rank 7)').toBe(0)
  })

  /* Part 8 (18 Oct 2026): two tiles fit this pane in one band, so part 7's short window (two bands run past the screen,
     a 90svh spacer under the stage) is retired. Part 8b (18 Oct 2026, the orchestrator's capture): the band is as tall
     as its content and centred in the stage, which with the grid stays the screen's height. By the classes' arithmetic
     (components/landing/hero-scene.tsx): the index cell 599 × 415 at y 63 … 477 (part 9, 18 Oct 2026: its caption about
     142 px at the landing editorial scale, 110 before), the 1000 × 380 band lands as 551 × 209 right under the caption,
     and the providers tile needs about 327 of the band's 415 px (its rows share the rest). */
  test('(i) the pane holds the two tiles in one band centred in the screen: the chart lands in a slot at least 180 px tall, nothing clips, the travel is 90svh', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const hero = section(page, 'hero')
    await expect(hero).toHaveAttribute('data-landing-hero', 'scroll')
    await expect(hero.locator('[data-landing-track-spacer]'), 'no spacer: the short window is retired').toHaveCount(0)
    const laid = await hero.evaluate((el) => {
      const stage = el.querySelector<HTMLElement>('[data-landing-stage]')!
      return { travel: (el as HTMLElement).offsetHeight - stage.offsetHeight, stage: stage.offsetHeight, grid: el.querySelector<HTMLElement>('[data-landing-tiles]')!.offsetHeight, vh: window.innerHeight, position: getComputedStyle(stage).position }
    })
    expect(laid.position).toBe('sticky')
    expect(Math.abs(laid.travel - laid.vh * 0.9), 'the travel is 90svh').toBeLessThan(1)
    expect(Math.abs(laid.stage - laid.vh), 'the stage is the screen\'s height').toBeLessThan(1)
    expect(Math.abs(laid.grid - laid.vh), 'the grid is the screen\'s height (the band is centred inside it)').toBeLessThan(1)

    await hero.evaluate((el) => {
      const stage = el.querySelector<HTMLElement>('[data-landing-stage]')!
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + (el as HTMLElement).offsetHeight - stage.offsetHeight)
    })
    await expect(hero).toHaveAttribute('data-landing-morph', 'end')
    const end = await hero.evaluate((el) => {
      const s = el.querySelector('[data-landing-chart-slot]')!.getBoundingClientRect()
      const c = el.querySelector('[data-chart]')!.getBoundingClientRect()
      const cells = Array.from(el.querySelectorAll<HTMLElement>('[data-landing-tiles] > [data-landing-tile]')).map((t) => ({ slug: t.dataset.landingTile!, r: t.getBoundingClientRect(), o: Number(getComputedStyle(t).opacity), clipped: t.scrollHeight > t.clientHeight + 1 }))
      const at = Object.fromEntries(cells.map((t) => [t.slug, { top: Math.round(t.r.top), bottom: Math.round(t.r.bottom) }]))
      const outside = cells.filter((t) => t.o < 0.99 || t.r.top < -0.5 || t.r.bottom > window.innerHeight + 0.5 || t.r.left < -0.5 || t.r.right > window.innerWidth + 0.5).map((t) => t.slug)
      const stage = el.querySelector('[data-landing-stage]')!.getBoundingClientRect()
      const index = cells.find((t) => t.slug === 'index')!.r
      const caption = el.querySelector('[data-landing-tiles] > [data-landing-tile="index"] [data-landing-tile-caption]')!.getBoundingClientRect()
      return {
        off: Math.max(Math.abs(c.left - s.left), Math.abs(c.top - s.top), Math.abs(c.right - s.right), Math.abs(c.bottom - s.bottom)),
        slotH: s.height,
        at,
        slugs: cells.map((t) => t.slug),
        outside,
        clipped: cells.filter((t) => t.clipped).map((t) => t.slug),
        above: index.top - stage.top,
        below: stage.bottom - index.bottom,
        air: s.top - caption.bottom,
      }
    })
    expect(end.slugs).toEqual(['index', 'providers'])
    expect(end.off, 'the chart lands in the slot').toBeLessThanOrEqual(4)
    expect(end.slotH, 'with room to read it (about 209 px)').toBeGreaterThanOrEqual(180)
    expect([end.at.providers!.top, end.at.providers!.bottom], 'one band: the index and the providers').toEqual([end.at.index!.top, end.at.index!.bottom])
    expect(Math.abs(end.above - end.below), 'the band is centred in the stage (part 8b)').toBeLessThanOrEqual(1)
    expect(Math.abs(end.at.index!.top - 63), 'the band\'s top about 63 px down: (508 − 415) / 2 + 16 (part 9: the caption\'s height moves it by half its change)').toBeLessThanOrEqual(12)
    expect(Math.abs(end.air - 16), 'no dead air: the slot starts 16 px under the caption').toBeLessThanOrEqual(2)
    expect(end.outside, 'both tiles whole and on the screen at the end of the travel').toEqual([])
    expect(end.clipped, 'no tile cuts its own content, "and others" included').toEqual([])
  })
})

// ── (i) the theme a stranger meets ──────────────────────────────────────────────────────────────

test.describe('/ — a stranger with no theme cookie follows the operating system', () => {
  test.use({ viewport: { width: 1440, height: 810 } })

  /** The stamp on <html>, the brand mark on screen, the hero stage's ground, the page's own ground — and the STAGE
   *  GROUND itself, read off a reference that is dark by construction on the same page: the closing section
   *  (`[data-landing-section="closing"]`, `data-theme="dark"`, its background `var(--landing-stage-0)`; closing.tsx
   *  GROUND), the token app/globals.css defines once for both themes.
   *
   *  Every colour here is a computed `backgroundColor` compared with another one, never with a spelling. How Chromium
   *  serialises a computed oklch() is its own business: the pattern this replaces accepted `oklch(0.145 0 0)` or
   *  `rgb(10, 10, 10)`, and the gate of 18 Oct 2026 received `lab(2.75381 0 0)`. A list of spellings drifts with the
   *  browser; an equality between two elements painted from the same token does not. */
  async function ground(page: Page): Promise<{ stamp: string | null; mark: (string | null)[]; stage: string; reference: string; page: string }> {
    return page.evaluate(() => ({
      stamp: document.documentElement.getAttribute('data-theme'),
      mark: Array.from(document.querySelectorAll('header img[data-brand-mark]'))
        .filter((e) => getComputedStyle(e).display !== 'none')
        .map((e) => e.getAttribute('data-brand-mark')),
      stage: getComputedStyle(document.querySelector('[data-landing-stage]')!).backgroundColor,
      reference: getComputedStyle(document.querySelector('section[data-landing-section="closing"]')!).backgroundColor,
      page: getComputedStyle(document.body).backgroundColor,
    }))
  }

  test('(i) light by default: no stamp, the reversed mark on the dark stage, a light page under it', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.emulateMedia({ colorScheme: 'light' })
    await openLanding(page, locale)
    const g = await ground(page)
    expect(g.stamp).toBeNull()
    expect(g.mark).toEqual(['dark'])
    // The stage is a dark island: the hero's ground is the stage ground the closing is painted with…
    expect(g.stage, 'the hero stage on the stage ground').toBe(g.reference)
    // …and the page under it is not: a light page, so a light ground that is not the stage's.
    expect(g.page, 'the page itself is light').not.toBe(g.reference)
  })

  test('(i) dark when the operating system asks: still no stamp, the same mark and the same stage', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.emulateMedia({ colorScheme: 'dark' })
    await openLanding(page, locale)
    const dark = await ground(page)
    expect(dark.stamp).toBeNull()
    expect(dark.mark).toEqual(['dark'])
    expect(dark.stage, 'the hero stage on the stage ground').toBe(dark.reference)
    // The ground follows the system live; the stage does not move: back to light, it is still the stage ground, and the
    // same colour it was under the dark system.
    await page.emulateMedia({ colorScheme: 'light' })
    await expect.poll(async () => {
      const g = await ground(page)
      return { stage: g.stage, reference: g.reference }
    }).toEqual({ stage: dark.stage, reference: dark.stage })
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
