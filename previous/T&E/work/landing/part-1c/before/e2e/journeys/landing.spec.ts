/* THE LANDING PAGE, SIGNED OUT, in both locales (Round 3 · Stage 10, lane B, 10 Oct 2026;
   LANDING-PLAN.md §3–§6; STAGE10-SPEC "The DOM contract" and lane B item 2).

   `/` is no longer one screen (that was W4-L3, front-door.spec.ts's first describe). It is a
   hero, the published band, the four steps of a transfer, who it is for, what we never do, five
   questions and a closing door. The hero is the page's FIRST SCREEN and holds the T6 budget
   (e2e/budgets.ts P01 — `fold: 'title'`, measured by budgets.spec.ts); everything below it is
   held HERE, not by the template formula (founder, 10 Oct 2026: landing plan approved as planned,
   D1). Read from the DOM contract the page is built to:

     main[data-landing]                         wraps the content inside the signed-out frame
     section[data-landing-section=…]            hero · published · how · who · never · questions · closing
     a[data-landing-cta="request-access"]       the page's ONE filled button, in the hero
     a[data-landing-cta="request-access-outline"]   the outline repeats ("how" card 4, "closing")
     a[data-landing-link=…]                     prices · method · fees · provider · waitlist
     [data-landing-band] (+ data-paused)        the marquee; "static" under reduced motion
     a[data-landing-series=<code>]              one link a series, holding [data-landing-data]
     [data-landing-step=…] + one [data-landing-state]  the four cards of "how", each naming its state
                                                in one word (Round 4, D4/D5: no chip anywhere on the page)
     [data-landing-hero-band] (+ data-motion-paused)   the hero's band of product screens (the landing
                                                rebuild, 14 Oct 2026): moving · paused · static
     button[data-landing-hero-pause]            its Pause control (aria-pressed), under the band
     header a[data-wordmark] + img[data-brand-mark]    the lockup: the brand's Solid lockup file, light or dark
     header a[data-landing-nav-link=…]          how · prices · questions (from md)

   What is held:
     (a) zero requests off the app's own origin while the page loads and is read to the bottom;
         the first-party beacon posts a "view", and a "band" once the band is half seen;
     (b) the band pauses on focus (and hover), and is a still hand-scroll box under reduced motion;
     (c) the number strings of a series are identical in EN and TR;
     (d) the first screen: exactly one filled button, at most five controls;
     (e) at 390 the page never scrolls sideways;
     (f) every section below the hero: at most one button, at most 30 words of running prose
         (English; headings, controls, the state words, [data-landing-data] and closed folds are not
         prose — the same reading as measure.ts §Prose, plus the section titles), and no section holds
         a chip (Round 4, D4: the steps name their states as words);
     (g) the doors point where they say: provider → /contact?about=provider, prices → /series, …;
     (h) the words the page must never say (plan §5 "Never say"; both locales);
     (i) the landing rebuild (14 Oct 2026): the rolling h1 is named by the lede exactly, and at 390 no
         word group is wider than the h1; the hero band moves, holds still on Pause (aria-pressed) and
         on hover, moves again on Play, and is a still under reduced motion — every tile's animation
         paused; the header draws one brand mark of the two, its three links and one door; a stranger
         with no cookie follows the operating system (no `data-theme`), and the mark and the screens
         follow the ground the page is painted on.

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
const SECTIONS = ['hero', 'published', 'how', 'who', 'never', 'questions', 'closing'] as const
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

// ── the structure ────────────────────────────────────────────────────────────────────────────────

test.describe('/ — the landing page, signed out', () => {
  test.use({ viewport: { width: 1440, height: 810 } })

  test('seven sections in order, and the hero is an h1', async ({ page }, testInfo) => {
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

  test('(a) the first-party beacon: one "view" when it opens, one "band" when the band is half seen', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const isBeacon = (r: { method(): string; url(): string }) => r.method() === 'POST' && new URL(r.url()).pathname === '/api/v1/landing/beacon'
    const posts: { url: string; body: string }[] = []
    page.on('request', (r) => {
      if (isBeacon(r)) posts.push({ url: r.url(), body: r.postData() ?? '' })
    })
    // Both waiters first: the band may already be half seen when the page opens.
    const view = page.waitForRequest((r) => isBeacon(r) && (r.postData() ?? '').includes('"view"'))
    const band = page.waitForRequest((r) => isBeacon(r) && (r.postData() ?? '').includes('"band"'))
    await openLanding(page, locale)
    expect(JSON.parse((await view).postData() ?? '{}'), 'the body is the event and the language, nothing else').toEqual({ event: 'view', locale })
    await page.locator('[data-landing-band]').first().scrollIntoViewIfNeeded()
    expect(JSON.parse((await band).postData() ?? '{}')).toEqual({ event: 'band', locale })

    for (const p of posts) expect(new URL(p.url).search, 'the beacon URL carries no query, no id').toBe('')
    expect(posts.filter((p) => p.body.includes('"view"')), 'one view').toHaveLength(1)
    expect(posts.filter((p) => p.body.includes('"band"')).length, 'the band, the first time only').toBeLessThanOrEqual(1)
  })

  // ── (b) the band ───────────────────────────────────────────────────────────────────────────────

  test('(b) the band runs when seen and untouched, and pauses on hover and on focus', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const band = page.locator('[data-landing-band]')
    await expect(band).toHaveCount(1)
    await expect(band, 'the motion version is not the static box').not.toHaveAttribute('data-landing-band', 'static')
    await band.scrollIntoViewIfNeeded()
    await page.mouse.move(2, 2)
    await expect(band).toHaveAttribute('data-paused', 'false')

    // Focus: a series link inside it. Retried, so a focus that lands before hydration is not the verdict.
    const link = band.locator('a[data-landing-series]').first()
    await expect(link).toBeAttached()
    await expect(async () => {
      await link.evaluate((el) => (el as HTMLElement).blur())
      await link.focus()
      await expect(band).toHaveAttribute('data-paused', 'true', { timeout: 1_000 })
    }).toPass({ timeout: 10_000 })
    await link.evaluate((el) => (el as HTMLElement).blur())
    await expect(band, 'it runs again when focus leaves').toHaveAttribute('data-paused', 'false')

    // Hover.
    await expect(async () => {
      await band.hover()
      await expect(band).toHaveAttribute('data-paused', 'true', { timeout: 1_000 })
    }).toPass({ timeout: 10_000 })
    await page.mouse.move(2, 2)
    await expect(band).toHaveAttribute('data-paused', 'false')
  })

  test('(b) every item is ONE link holding its data; no button inside a link', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const items = page.locator('[data-landing-band] a[data-landing-series]')
    expect(await items.count(), 'the band lists the published series').toBeGreaterThan(0)
    const bad = await items.evaluateAll((els) =>
      els.flatMap((a) => {
        const code = a.getAttribute('data-landing-series') ?? ''
        const out: string[] = []
        if (a.getAttribute('href') === null) out.push(`${code}: no href`)
        if (!a.querySelector('[data-landing-data]')) out.push(`${code}: no [data-landing-data]`)
        if (a.querySelector('button, a, [role="button"]')) out.push(`${code}: a control inside the link`)
        return out
      }),
    )
    expect(bad).toEqual([])
    const hrefs = await items.evaluateAll((els) => els.map((a) => [a.getAttribute('data-landing-series') ?? '', a.getAttribute('href') ?? '']))
    for (const [code, href] of hrefs) expect(href, `${code} opens its series`).toBe(`/${locale}${routes.series(code)}`)
    // The heading names the day, from the house date formatter: never a digit in the message itself.
    await expect(section(page, 'published').getByRole('heading').first()).toBeVisible()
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
    expect(controls.length, 'the CTA at least').toBeGreaterThanOrEqual(1)
    /* The landing rebuild (14 Oct 2026): the band fills what the text leaves of the first screen, and
       its caption row — the Pause control included — ends inside it. Request access + Pause. */
    expect(controls, 'Request access and the band\'s Pause, nothing else').toHaveLength(2)
    expect(controls.filter((c) => c.startsWith('a:')), 'Request access').toHaveLength(1)
    expect(controls.filter((c) => c.startsWith('button:')), 'the band\'s Pause').toHaveLength(1)
  })

  // ── (f) below the hero ─────────────────────────────────────────────────────────────────────────

  test('(f) each section below the hero holds at most one button (plus the closing section’s one form submit), at most 30 words of prose, and no chip', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)

    const report = await page.evaluate((names) => {
      const words = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
      /* Not prose: headings, controls, chips, a step's state word, the published data, a fold's summary, and a closed fold's body. */
      const NOT_PROSE = 'h1, h2, h3, h4, h5, h6, a, button, summary, [data-slot="button"], [data-state-chip], [data-landing-state], [data-landing-data], [data-figure-cell], footer, script, style, noscript, [aria-hidden="true"], details:not([open])'
      const visible = (el: Element) => {
        const r = el.getBoundingClientRect()
        const cs = getComputedStyle(el)
        return r.width >= 1 && r.height >= 1 && cs.visibility !== 'hidden' && cs.display !== 'none'
      }
      return names.map((name) => {
        const root = document.querySelector(`main[data-landing] section[data-landing-section="${name}"]`)
        if (!root) return { name, found: false, buttons: 0, submits: 0, words: 0, chips: 0 }
        /* Round 4 · Part 2 (L-PRICES): the closing section carries the weekly prices form, whose
           submit is counted on its own — a form's submit is the form's, not a second door. */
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
      expect(r.buttons, `section ${r.name}: buttons`).toBeLessThanOrEqual(1)
      expect(r.submits, `section ${r.name}: a form submit only in the closing section, the prices form's`).toBe(r.name === 'closing' ? 1 : 0)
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

  test('(f) the questions are house folds, closed on arrival', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const folds = section(page, 'questions').locator('details')
    expect(await folds.count(), 'five questions').toBe(5)
    expect(await section(page, 'questions').locator('details[open]').count(), 'closed on arrival').toBe(0)
    // Opening one shows its answer (a native fold: no script needed).
    await folds.first().locator('summary').click()
    await expect(folds.first()).toHaveJSProperty('open', true)
  })

  // ── (g) the doors ──────────────────────────────────────────────────────────────────────────────

  test('(g) the provider door points at the contact page\'s provider state; prices at /series; the method and the fees at the method', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)

    const provider = page.locator('main a[data-landing-link="provider"]')
    await expect(provider).toHaveCount(1)
    await expect(provider).toHaveAttribute('href', `/${locale}${routes.forProviders()}`)
    expect(`/${locale}${routes.forProviders()}`).toBe(`/${locale}/contact?about=provider`)

    const prices = page.locator('main a[data-landing-link="prices"]')
    expect(await prices.count(), 'at least one door to Prices').toBeGreaterThan(0)
    for (const a of await prices.all()) await expect(a).toHaveAttribute('href', `/${locale}${routes.prices}`)
    expect(routes.prices).toBe('/series')

    const method = page.locator('main a[data-landing-link="method"]')
    expect(await method.count(), 'at least one door to the method').toBeGreaterThan(0)
    for (const a of await method.all()) await expect(a).toHaveAttribute('href', `/${locale}${routes.method}`)
    await expect(page.locator('main a[data-landing-link="fees"]')).toHaveAttribute('href', `/${locale}${routes.method}#fees`)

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

    /* Every text node on the page, closed folds included (they are in the markup and in the
       accessibility tree); script, style and noscript are not text. `credits` is one of the three
       things we never hold (invariant 14), so the word is allowed where it is negated: the "never"
       band and the folds' answers — and nowhere else. The footer is not the page's copy: it is the
       signed-out frame's legal line on every signed-out page ("…not investment advice", a required
       disclaimer that lint:copy already holds), so it is not read here. */
    const { all, lenient } = await page.evaluate(() => {
      const skip = 'script, style, noscript, template, footer'
      const take = (allow: string | null) => {
        const parts: string[] = []
        const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
        for (let t = walk.nextNode(); t; t = walk.nextNode()) {
          const el = t.parentElement
          if (!el || el.closest(skip) || (allow && el.closest(allow))) continue
          parts.push(t.textContent ?? '')
        }
        return parts.join(' ').replace(/\s+/g, ' ')
      }
      return { all: take(null), lenient: take('[data-landing-section="never"], [data-fold]') }
    })

    const lower = (s: string) => (locale === 'tr' ? s.toLocaleLowerCase('tr') : s.toLowerCase())
    const EN: { word: string; re: RegExp; lenient?: boolean }[] = [
      { word: 'demo', re: /\bdemos?\b/ },
      { word: 'Friday', re: /\bfridays?\b/ },
      { word: 'officer', re: /\bofficers?\b/ },
      { word: 'marketplace', re: /\bmarketplaces?\b/ },
      { word: 'credits', re: /\bcredits?\b/, lenient: true },
      { word: 'discount', re: /\bdiscount(s|ed)?\b/ },
      { word: 'guaranteed', re: /\bguarantee[sd]?\b/ },
      { word: 'investment', re: /\binvest(ment|ments|ing|ors?)?\b/ },
    ]
    /* Turkish: whole words in Unicode letters (JS `\b` is ASCII-only), as lint:copy bounds them.
       `getiri` (a return) is held with its noun endings and never as a bare prefix, because the
       verb `getir-` (bring) shares it: "taahhüdü getirin", "getirir", "geri getirilemez". */
    const L = '[\\p{L}\\p{N}_]'
    const word = (body: string) => new RegExp(`(?<!${L})(?:${body})(?!${L})`, 'u')
    const TR: { word: string; re: RegExp; lenient?: boolean }[] = [
      { word: 'getiri', re: word('getiri(?:si|sini|sinin|ler|leri|lerin|lerini|ye|yi|nin|de|den)?') },
      { word: 'yatırım', re: word('yatırım\\p{L}*') },
      { word: 'indirim', re: word('indirim\\p{L}*') },
      { word: 'ikinci el', re: word('ikinci\\s+el(?:de|den|e|i|in)?') },
      { word: 'tasarruf', re: word('tasarruf\\p{L}*') },
      { word: 'garantili', re: word('garantili\\p{L}*') },
    ]
    const found: string[] = []
    for (const { word, re, lenient: len } of locale === 'tr' ? TR : EN) {
      const text = lower(len ? lenient : all)
      const m = re.exec(text)
      if (m) found.push(`${word} («${text.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30)}»)`)
    }
    expect(found, 'plan §5 "Never say"').toEqual([])
  })

  // ── (i) the landing rebuild: the header, the rolling title, the band ───────────────────────────

  test('(i) the header: the lockup goes home, one brand mark of the two is drawn, three links, one door', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const header = page.getByRole('banner')
    await expect(header).toHaveCount(1)

    const home = header.locator('a[data-wordmark]')
    await expect(home).toHaveCount(1)
    await expect(home).toHaveAttribute('href', new RegExp(`^/${locale}/?$`))
    await expect(home).toHaveAccessibleName(msg(locale, 'landing', 'header.home'))
    await expect(home).toContainText('exchangeof.ai')

    // The brand's Solid lockup, twice in the markup (the light-ground ink and the reversed one), once on screen.
    const marks = header.locator('img[data-brand-mark]')
    await expect(marks).toHaveCount(2)
    const drawn = await marks.evaluateAll((els) =>
      els.filter((e) => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0).map((e) => e.getAttribute('data-brand-mark')),
    )
    expect(drawn, 'one mark on screen').toHaveLength(1)
    for (const m of await marks.all()) {
      await expect(m).toHaveAttribute('alt', '')
      expect(await m.getAttribute('src'), 'the brand lockup file, Solid, never mixed with the Open mark').toMatch(/^\/brand\/lockup-solid(-reversed)?\.svg$/)
    }
    const box = await marks.filter({ visible: true }).first().boundingBox()
    expect(Math.round(box!.height), 'the lockup at 24 px tall').toBe(24)

    // The three links (from md), in the house idiom: no underline, an in-page anchor or Prices.
    const nav = header.locator('a[data-landing-nav-link]')
    expect(await nav.evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-nav-link')))).toEqual(['how', 'prices', 'questions'])
    await expect(header.locator('a[data-landing-nav-link="how"]')).toHaveAttribute('href', '#how')
    await expect(header.locator('a[data-landing-nav-link="how"]')).toHaveText(msg(locale, 'landing', 'how.title'))
    await expect(header.locator('a[data-landing-nav-link="prices"]')).toHaveAttribute('href', `/${locale}${routes.prices}`)
    await expect(header.locator('a[data-landing-nav-link="prices"]')).toHaveText(msg(locale, 'landing', 'header.nav.prices'))
    await expect(header.locator('a[data-landing-nav-link="questions"]')).toHaveAttribute('href', '#landing-questions')
    await expect(header.locator('a[data-landing-nav-link="questions"]')).toHaveText(msg(locale, 'landing', 'questions.title'))
    await expect(page.locator('#how'), 'the anchor lands on the steps').toHaveCount(1)
    await expect(page.locator('#landing-questions'), 'the anchor lands on the questions').toHaveCount(1)
    for (const a of await nav.all()) expect(await a.evaluate((e) => getComputedStyle(e).textDecorationLine)).toBe('none')

    // One door, the ghost Sign in; nothing filled in the header.
    const doors = header.locator('[data-signed-out-doors]')
    await expect(doors.getByRole('link')).toHaveCount(1)
    await expect(doors.getByRole('link', { name: msg(locale, 'nav', 'items.login') })).toHaveAttribute('data-variant', 'ghost')
    await expect(header.locator('[data-slot="button"][data-variant="default"]')).toHaveCount(0)
  })

  test('(i) the hero h1 is named by the lede exactly, while it rolls and after', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const h1 = section(page, 'hero').getByRole('heading', { level: 1 })
    await expect(h1).toHaveCount(1)
    await expect(h1).toHaveAccessibleName(msg(locale, 'landing', 'lede'))
    // One no-wrap group a word, so a line breaks only between words.
    await expect(h1.locator('span.inline-block.whitespace-nowrap')).toHaveCount(msg(locale, 'landing', 'lede').split(' ').length)
    await page.waitForTimeout(2_000) // the roll has finished (about 1.5 s)
    await expect(h1).toHaveAccessibleName(msg(locale, 'landing', 'lede'))
  })

  test('(i) the band moves; Pause holds it (aria-pressed), Play lets it go; the name never changes', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const pause = msg(locale, 'landing', 'hero.screens.pause')
    const play = msg(locale, 'landing', 'hero.screens.play')
    const band = section(page, 'hero').locator('[data-landing-hero-band]')
    await expect(band).toHaveCount(1)
    await expect(band.locator('p')).toHaveText(msg(locale, 'landing', 'hero.screens.caption'))
    await page.mouse.move(2, 2)
    await expect(band, 'on screen and untouched, it moves').toHaveAttribute('data-landing-hero-band', 'moving')
    await expect(band).not.toHaveAttribute('data-motion-paused')

    const button = band.locator('button[data-landing-hero-pause]')
    await expect(button).toHaveCount(1)
    await expect(button).toHaveAttribute('data-variant', 'ghost')
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect(button).toHaveAccessibleName(pause)
    await expect(button).toHaveAttribute('title', pause)
    const size = await button.boundingBox()
    expect(Math.round(size!.width), 'a 44 px target').toBeGreaterThanOrEqual(44)
    expect(Math.round(size!.height), 'a 44 px target').toBeGreaterThanOrEqual(44)

    /** The computed play state of every element in the band that animates. */
    const playStates = () =>
      band.evaluate((root) =>
        Array.from(root.querySelectorAll('*'))
          .filter((el) => getComputedStyle(el).animationName !== 'none')
          .map((el) => getComputedStyle(el).animationPlayState),
      )
    expect((await playStates()).length, 'the tiles animate').toBeGreaterThan(0)
    expect(new Set(await playStates()), 'every tile runs').toEqual(new Set(['running']))

    await button.click()
    await expect(band).toHaveAttribute('data-landing-hero-band', 'paused')
    await expect(band).toHaveAttribute('data-motion-paused', '')
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(button, 'a toggle keeps its name; aria-pressed says it is on').toHaveAccessibleName(pause)
    await expect(button, 'the hint says what pressing it does now').toHaveAttribute('title', play)
    expect(new Set(await playStates()), 'every tile holds still').toEqual(new Set(['paused']))

    // An explicit Pause wins over everything else until Play: leaving the page's top and coming back changes nothing.
    await page.mouse.move(2, 2)
    await expect(band).toHaveAttribute('data-landing-hero-band', 'paused')

    await button.click()
    await expect(band, 'Play: it moves again').toHaveAttribute('data-landing-hero-band', 'moving')
    await expect(band).not.toHaveAttribute('data-motion-paused')
    await expect(button).toHaveAttribute('aria-pressed', 'false')
    await expect(button).toHaveAttribute('title', pause)
    expect(new Set(await playStates())).toEqual(new Set(['running']))
  })

  test('(i) the band holds still while the pointer is over it, and runs again when it leaves', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const band = section(page, 'hero').locator('[data-landing-hero-band]')
    /* The catalog's own root: the one element under the wrapper it sizes as a container. */
    const strip = band.locator('div[style*="container-type"]').first()
    await page.mouse.move(2, 2)
    await expect(band).toHaveAttribute('data-landing-hero-band', 'moving')
    await expect(async () => {
      await strip.hover()
      await expect(band).toHaveAttribute('data-landing-hero-band', 'paused', { timeout: 1_000 })
    }).toPass({ timeout: 10_000 })
    await expect(band).toHaveAttribute('data-motion-paused', '')
    await expect(band.locator('button[data-landing-hero-pause]'), 'a hover is not the reader\'s Pause').toHaveAttribute('aria-pressed', 'false')
    await page.mouse.move(2, 2)
    await expect(band).toHaveAttribute('data-landing-hero-band', 'moving')
  })

  test('(i) the band shows the product: same-origin screens of this language, every one of the eight', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const band = section(page, 'hero').locator('[data-landing-hero-band]')
    await expect(band.locator('img').first()).toBeAttached()
    const srcs = await band.locator('img').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('src') ?? ''))])
    expect(srcs.length, 'tiles are drawn').toBeGreaterThan(0)
    for (const src of srcs) expect(src, 'a screen of this language, in this ground').toMatch(new RegExp(`^/landing/screens/${locale}/(light|dark)/[a-z]+\\.webp$`))
    // The whole band is decoration to assistive technology; the caption says what it is.
    expect(await band.locator('img').evaluateAll((els) => els.every((e) => e.closest('[aria-hidden="true"]') !== null))).toBe(true)
  })
})

// ── (b) reduced motion ──────────────────────────────────────────────────────────────────────────

test.describe('/ under prefers-reduced-motion: reduce', () => {
  test.use({ viewport: { width: 1440, height: 810 }, reducedMotion: 'reduce' })

  test('(b) the band is a still hand-scroll box: data-landing-band="static", no animation anywhere in it', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const band = page.locator('[data-landing-band]')
    await expect(band).toHaveCount(1)
    await expect(band).toHaveAttribute('data-landing-band', 'static')
    await expect(band.locator('a[data-landing-series]').first(), 'the series are still links').toBeVisible()

    const moving = await band.evaluate((root) =>
      [root, ...Array.from(root.querySelectorAll('*'))]
        .filter((el) => getComputedStyle(el).animationName !== 'none' && getComputedStyle(el).animationDuration !== '0s')
        .map((el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el).animationName}`),
    )
    expect(moving, 'no animation at all').toEqual([])
    // It scrolls by hand: the box is a scroll container, not a clipped strip.
    const overflow = await band.evaluate((el) => {
      const cs = getComputedStyle(el)
      return `${cs.overflowX}`
    })
    expect(overflow, 'a hand-scroll box').toMatch(/auto|scroll/)
  })

  test('the stacked steps do not scale (reduced motion keeps the cards still)', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    await section(page, 'how').scrollIntoViewIfNeeded()
    const scaled = await section(page, 'how').locator('[data-landing-step]').evaluateAll((cards) =>
      cards.flatMap((c) => {
        const out: string[] = []
        for (let el: Element | null = c; el && el.tagName !== 'MAIN'; el = el.parentElement) {
          const t = getComputedStyle(el).transform
          if (t !== 'none' && !/^matrix\(1, 0, 0, 1, /.test(t) && !/^matrix3d\(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, /.test(t)) out.push(`${el.tagName.toLowerCase()} ${t}`)
        }
        return out
      }),
    )
    expect(scaled, 'no card is scaled or rotated').toEqual([])
  })

  test('(i) the hero band is a still: data-landing-hero-band="static", no Pause control, every tile held', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const band = section(page, 'hero').locator('[data-landing-hero-band]')
    await expect(band).toHaveCount(1)
    await expect(band).toHaveAttribute('data-landing-hero-band', 'static')
    await expect(band).toHaveAttribute('data-motion-paused', '')
    await expect(band.locator('button[data-landing-hero-pause]'), 'nothing to pause: no control').toHaveCount(0)
    await expect(band.locator('p'), 'the caption still says what the pictures are').toHaveText(msg(locale, 'landing', 'hero.screens.caption'))

    const tiles = band.locator('[class*="tgh-t-"]')
    expect(await tiles.count(), 'the tiles are drawn').toBeGreaterThan(0)
    const moving = await tiles.evaluateAll((els) =>
      els
        .map((el) => getComputedStyle(el))
        .filter((cs) => cs.animationName !== 'none' && cs.animationPlayState !== 'paused')
        .map((cs) => `${cs.animationName} ${cs.animationPlayState}`),
    )
    expect(moving, 'every tile is paused or has no animation').toEqual([])
  })

  test('(i) the hero h1 is the plain lede: no rolling letters', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const h1 = section(page, 'hero').getByRole('heading', { level: 1 })
    await expect(h1).toHaveAccessibleName(msg(locale, 'landing', 'lede'))
    await expect(h1.locator('span.inline-block')).toHaveCount(0)
    await expect(h1).toHaveText(msg(locale, 'landing', 'lede'))
  })
})

// ── (c) the same numbers in both languages ──────────────────────────────────────────────────────

test.describe('/ — one set of numbers, two languages', () => {
  test.use({ viewport: { width: 1440, height: 810 } })

  async function bandNumbers(page: Page, locale: Locale): Promise<Record<string, string[]>> {
    await openLanding(page, locale)
    await expect(page.locator('a[data-landing-series]').first()).toBeAttached()
    return page.evaluate(() => {
      const out: Record<string, string[]> = {}
      for (const a of Array.from(document.querySelectorAll('a[data-landing-series]'))) {
        const code = a.getAttribute('data-landing-series') ?? ''
        if (code in out) continue // the marquee repeats itself; the first is the series
        const data = a.querySelector('[data-landing-data]')
        const cell = data?.querySelector('[data-figure-cell]') ?? data
        const text = (cell?.textContent ?? '').replace(/\s+/g, ' ')
        out[code] = text.match(/\p{Nd}[\p{Nd}.,]*/gu) ?? []
      }
      return out
    })
  }

  test('(c) the number strings in [data-landing-data] are identical in EN and TR for the same series', async ({ page }) => {
    const en = await bandNumbers(page, 'en')
    const tr = await bandNumbers(page, 'tr')
    expect(Object.keys(en).sort(), 'the same series are published in both languages').toEqual(Object.keys(tr).sort())
    expect(Object.values(en).some((n) => n.length > 0), 'at least one series shows a value').toBe(true)
    for (const code of Object.keys(en)) expect(tr[code], `${code}: the same number strings`).toEqual(en[code])
  })

  test('(c) a number is never in a sentence: outside [data-landing-data] the page draws no digit', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const stray = await page.evaluate(() => {
      const out: string[] = []
      /* The data (values, dots), the heading's date (the house formatter), the footer's legal line and
         the header are the only places a digit may be drawn. */
      const OK = '[data-landing-data], [data-figure], [data-figure-cell], section[data-landing-section="published"] h2, footer, header, script, style, noscript'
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

  test('(e) the one filled button is on the first screen, and the band is no taller than 56 px an item', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const cta = section(page, 'hero').locator('a[data-landing-cta="request-access"]')
    const box = await cta.boundingBox()
    expect(box, 'the CTA is drawn').not.toBeNull()
    expect(box!.y + box!.height, 'the CTA ends inside the first screen').toBeLessThanOrEqual(844)

    const tallest = await page.locator('[data-landing-band] a[data-landing-series]').evaluateAll((els) => Math.max(0, ...els.map((e) => e.getBoundingClientRect().height)))
    expect(tallest, 'a band item is a line, not a card (plan §4: ≤ 56 px)').toBeLessThanOrEqual(56)
  })

  test('(i) the rolling h1: no word group is wider than the h1, and none runs past its edge', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const h1 = section(page, 'hero').getByRole('heading', { level: 1 })
    await expect(h1.locator('span.inline-block').first()).toBeAttached()
    await page.waitForTimeout(2_000) // the roll has finished (about 1.5 s)
    const wide = await h1.evaluate((el) => {
      const box = el.getBoundingClientRect()
      return Array.from(el.querySelectorAll('span.inline-block'))
        .map((s) => ({ s, r: s.getBoundingClientRect() }))
        .filter(({ r }) => r.width > box.width + 0.5 || r.right > box.right + 0.5 || r.left < box.left - 0.5)
        .map(({ s, r }) => `${(s.textContent ?? '').slice(0, 20)}: ${Math.round(r.left)}..${Math.round(r.right)} vs ${Math.round(box.left)}..${Math.round(box.right)}`)
    })
    expect(wide, 'a line breaks between words, and a word fits the line').toEqual([])
  })

  test('(i) the band follows Request access, and Request access still ends inside the first screen', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const cta = await section(page, 'hero').locator('a[data-landing-cta="request-access"]').boundingBox()
    const band = await section(page, 'hero').locator('[data-landing-hero-band]').boundingBox()
    expect(cta!.y + cta!.height).toBeLessThanOrEqual(844)
    expect(band!.y, 'text first, band second').toBeGreaterThanOrEqual(cta!.y + cta!.height)
  })
})

// ── (i) the theme a stranger meets ──────────────────────────────────────────────────────────────

test.describe('/ — a stranger with no theme cookie follows the operating system', () => {
  test.use({ viewport: { width: 1440, height: 810 } })

  /** The brand mark on screen, and the ground every screen in the band was taken in. */
  async function ground(page: Page): Promise<{ stamp: string | null; mark: (string | null)[]; screens: string[] }> {
    return page.evaluate(() => ({
      stamp: document.documentElement.getAttribute('data-theme'),
      mark: Array.from(document.querySelectorAll('header img[data-brand-mark]'))
        .filter((e) => getComputedStyle(e).display !== 'none')
        .map((e) => e.getAttribute('data-brand-mark')),
      screens: [
        ...new Set(
          Array.from(document.querySelectorAll('[data-landing-hero-band] img')).map((e) => /\/landing\/screens\/[a-z]+\/(light|dark)\//.exec(e.getAttribute('src') ?? '')?.[1] ?? '?'),
        ),
      ],
    }))
  }

  test('(i) light by default: no stamp, the light mark, the light screens', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.emulateMedia({ colorScheme: 'light' })
    await openLanding(page, locale)
    await expect.poll(() => ground(page)).toEqual({ stamp: null, mark: ['light'], screens: ['light'] })
  })

  test('(i) dark when the operating system asks: still no stamp, the reversed mark, the dark screens', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.emulateMedia({ colorScheme: 'dark' })
    await openLanding(page, locale)
    await expect.poll(() => ground(page)).toEqual({ stamp: null, mark: ['dark'], screens: ['dark'] })
    // The ground follows the system live, and so do the mark and the screens.
    await page.emulateMedia({ colorScheme: 'light' })
    await expect.poll(() => ground(page)).toEqual({ stamp: null, mark: ['light'], screens: ['light'] })
  })

  test('(i) a chosen theme still wins: the te-theme cookie stamps <html>, whatever the system says', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.emulateMedia({ colorScheme: 'light' })
    await page.context().addCookies([{ name: 'te-theme', value: 'dark', url: baseURL() }])
    await openLanding(page, locale)
    await expect.poll(() => ground(page)).toEqual({ stamp: 'dark', mark: ['dark'], screens: ['dark'] })
  })
})
