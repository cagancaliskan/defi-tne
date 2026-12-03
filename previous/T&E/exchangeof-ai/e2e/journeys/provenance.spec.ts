/* THE PROVENANCE DENSITY GATE — every area root, and the failure that got past the old one.

   19 Sep 2026. `expectProvenanceInPopover` already ran inside the smoke sweep, on every
   route in e2e/routes.ts, and the provenance row still came back inline under every figure
   on /register, /register/price and /market. Two reasons it went past, and this file is
   both of them:

   1. THE CHECK IS VACUOUS WHERE THERE IS NO FIGURE. `provenanceFindings` walks
      `[data-figure][data-density="quiet"]` and returns an empty list when there is none, so
      "no findings" and "nothing looked at" are the same green. Here every area root is
      named, and the roots that legitimately carry no figure are named too: a root that
      silently stops rendering figures fails instead of passing louder.

   2. THE CHECK ONLY EVER RAN WITH THE STYLESHEET IN THE PAGE. That is not where the bug
      was. The markup was right; the page was holding a stylesheet older than `.prov-panel`,
      the panel had no rules at all, and a <span> with no rules is `position: static;
      width: auto` — so it printed itself under every number. The closed state now lives in
      the markup (components/figure/provenance.tsx) and the stylesheet only OPENS it, which
      means the property can be TESTED: disable every author stylesheet and the panel must
      still be clipped. Nothing else in this suite asks that question, and it is the whole
      question.

   Hard assertions, not soft. A number that prints its eleven facts under itself on an area
   root is not a degraded page, it is CLAUDE.md rule 1 not holding. */
import { expect, test, type Page } from '@playwright/test'

import { AREAS, routes, type AreaKey } from '../../lib/routes'
import { signInAs } from '../fixtures/auth'
import { provenanceFindings } from '../fixtures/figures'
import { isolateJourney } from '../fixtures/isolation'
import { areasByRole, DEFAULT_SEATS } from '../routes'

isolateJourney(test)

type Locale = 'en' | 'tr'
const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')

/* The two area roots whose numbers are <FigureCell> and not <Figure>: a hub of link cards
   (/admin) and a work queue (/provider), where the number is a count sitting inside the card
   you click, not a measured value the page is about. <FigureCell> carries its provenance in
   `title` and renders no popover, so there is nothing here for this file to measure.

   Listed rather than skipped, and the list is a claim in both directions: a root here that
   grows a <Figure> fails, and a root here that loses its numbers ENTIRELY fails too — the
   floor below is what keeps "no popovers" from covering "no page".

   THE FLOOR NAMED THE WRONG THING UNTIL 20 SEP 2026. It counted `[data-figure-cell]`,
   which is one member of the figure family, not the family — so when /admin was rebuilt
   with four <StatTile>s carrying <Rate> (equally legal under rule 1; Rate is the escape
   for a count that is not an observation), the floor read zero and called a working page
   broken. It now asks the question it always meant to ask: does this root render NUMBERS?
   `.tabular-nums` is what every member of the family sets — FigureCell, Rate, Money and
   Stamp all carry it — so the assertion stopped depending on which one a page chose.
   Widened, not weakened: zero numbers on an area root still fails. */
const NO_FIGURES = new Set<AreaKey>(['admin', 'provider'])

/* THE STAFF LANDINGS ARE WORK LISTS (Wave 5, 26 Sep 2026; BUILD-SPEC-W3-7 §7.1 P21, P27, P34).
   Desk › Today, Compliance › To do and Index › Today used to be dashboards of quiet figures; each
   is now a T1 list ("Two things need you."), whose budget is 0 number boxes and 0 charts — a
   figure there is a regression, not a quiet page. So the claim is held in both directions, as
   for NO_FIGURES above: no quiet <Figure> on the root (a root that grows one fails and comes off
   this list), and the work list itself IS drawn (`[data-work-list]` with a whole-number
   `data-work-count`) — "no popovers" still cannot cover "no page".

   The figures did not go away, they moved to the record that owns them, and where that is a page
   the whole measurement below follows them there: the index's published values are the Series
   list's (P35, one quiet <Figure> a row). The desk's and compliance's live only in their record
   sheets (?sheet=…), each swept by smoke.spec's `expectProvenanceInPopover`; the stylesheet-off
   half is a property of components/figure/provenance.tsx, not of a page, and register and market
   still measure it on their roots. */
const WORK_LISTS: Partial<Record<AreaKey, { figuresAt: string | null }>> = {
  desk: { figuresAt: null },
  compliance: { figuresAt: null },
  index: { figuresAt: routes.index.seriesList },
}

/* THE MARKET DRAWS BY SEAT (W2-L3, 25 Sep 2026). Its root carries a quiet <Figure> — the list
   rate in the capacity region — for a seat that BUYS, and only there: a seat that sells or does
   neither reads "Your transfers", whose numbers are <FigureCell>s. So the market root is
   measured as the buyer (the demo set's buyer, Anadolu Enerji's — Round 3 · Stage 3), and the
   owner's root is held to the other half of the claim below. */
const SEAT_FOR: Partial<Record<AreaKey, string>> = { market: DEFAULT_SEATS.buyer_officer }

/** The first seeded seat whose `AREAS_BY_ROLE` entry admits this area. */
function seatForArea(area: AreaKey): string | null {
  const named = SEAT_FOR[area]
  if (named) return named
  const byRole = areasByRole()
  for (const [role, areas] of Object.entries(byRole)) {
    if (!areas.includes(area)) continue
    const email = DEFAULT_SEATS[role as keyof typeof DEFAULT_SEATS]
    if (email) return email
  }
  return null
}

/** The measurement itself, on the page in front of it: quiet figures there, their provenance in
 *  the popover and not the row, and the closed panel and the trigger surviving the loss of every
 *  author stylesheet. `where` names the page in every message. */
async function measureQuiet(page: Page, key: string, where: string): Promise<void> {
  const quiet = await page.locator('[data-figure][data-density="quiet"]').count()
  expect(quiet, `${key} · ${where}: quiet figures to check (this file is vacuous without them)`).toBeGreaterThan(0)

  // The popover holds the provenance, the row does not, and the closed panel is clipped
  // rather than drawn. Every finding at once, so one run names every broken figure.
  expect(await provenanceFindings(page), `${where}: provenance belongs in the popover (CLAUDE.md rule 1)`).toEqual([])

  /* AND IT SURVIVES THE STYLESHEET. This is the regression of 19 Sep, reproduced: with
     every author stylesheet disabled, the panel must still be clipped — the closed
     geometry is in the `style` attribute and cannot be lost — and it must still be in
     the accessibility tree, which is the reason it is clipped and not hidden.

     Since 24 Sep 2026 the trigger IS the number, so the same failure direction covers it:
     with no stylesheet a bare <button> is a grey bevelled box around every figure, and
     the hidden name would print " Provenance" after every one. Both resets are inline
     (components/figure/provenance.tsx), and this is where that is measured. */
  const bare = await page.evaluate(() => {
    for (const s of Array.from(document.styleSheets)) {
      try {
        s.disabled = true
      } catch {
        /* a sheet we cannot touch stays on; the assertion below is then only stricter */
      }
    }
    const panels = Array.from(document.querySelectorAll('.prov-panel')).map((p) => {
      const s = getComputedStyle(p)
      return {
        where: p.getAttribute('data-provenance') ?? '',
        width: Math.round(p.getBoundingClientRect().width),
        display: s.display,
        visibility: s.visibility,
      }
    })
    const triggers = Array.from(document.querySelectorAll('[data-provenance-trigger]')).map((t) => {
      const s = getComputedStyle(t)
      return { where: t.getAttribute('aria-describedby') ?? '', background: s.backgroundColor, borderTop: s.borderTopWidth }
    })
    const labels = Array.from(document.querySelectorAll('[data-provenance-label]')).map((l) => ({
      where: l.closest('[data-provenance-trigger]')?.getAttribute('aria-describedby') ?? '',
      width: l.getBoundingClientRect().width,
    }))
    for (const s of Array.from(document.styleSheets)) {
      try {
        s.disabled = false
      } catch {
        /* symmetric with the disable above */
      }
    }
    return { panels, triggers, labels }
  })
  expect(bare.panels.length, `${where}: panels to measure with the stylesheet gone`).toBeGreaterThan(0)
  expect(
    bare.panels.filter((p) => p.width > 1),
    `${where}: with no stylesheet the panel must stay clipped — this is the 19 Sep regression`,
  ).toEqual([])
  expect(
    bare.panels.filter((p) => p.display === 'none' || p.visibility === 'hidden'),
    `${where}: clipped, never hidden — the panel stays in the accessibility tree`,
  ).toEqual([])
  expect(bare.triggers.length, `${where}: triggers to measure with the stylesheet gone`).toBeGreaterThan(0)
  expect(
    bare.triggers.filter((t) => !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(t.background) || t.borderTop !== '0px'),
    `${where}: with no stylesheet the trigger is a plain number — no button fill, no button border`,
  ).toEqual([])
  expect(bare.labels.length, `${where}: every trigger carries its hidden name`).toBe(bare.triggers.length)
  expect(
    bare.labels.filter((l) => l.width > 1),
    `${where}: with no stylesheet the trigger's name stays visually hidden`,
  ).toEqual([])
}

test.describe('provenance density · every area root', () => {
  for (const { key, root } of AREAS) {
    test(`${key} · ${root}`, async ({ page }, info) => {
      const locale = localeOf(info.project.name)
      const email = seatForArea(key)
      expect(email, `${key}: a seeded seat that may open the area`).not.toBeNull()
      if (!email) return

      await signInAs(page.context(), email)
      const res = await page.goto(`/${locale}${root}`)
      expect(res?.status(), `${locale}${root}: status`).toBe(200)
      await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})

      const quiet = await page.locator('[data-figure][data-density="quiet"]').count()
      if (NO_FIGURES.has(key)) {
        expect(quiet, `${key} is listed as carrying no <Figure> — it now carries ${quiet}, so take it off the list`).toBe(0)
        expect(
          await page.locator('[data-figure-cell], .tabular-nums').count(),
          `${key} is listed as carrying no <Figure> popovers, so it must still be carrying numbers from the rest of the figure family — it is carrying none at all, which is a broken page and not a quiet one`,
        ).toBeGreaterThan(0)
        return
      }
      const work = WORK_LISTS[key]
      if (work) {
        expect(quiet, `${key}'s root is a work list (T1: 0 number boxes) — it now carries ${quiet} quiet <Figure>, so take it off WORK_LISTS or take the figure off the landing`).toBe(0)
        const list = page.locator('main [data-work-list]')
        await expect(list, `${key}: the work list is drawn — a root with no figure and no list is a broken page, not a quiet one`).toHaveCount(1)
        expect(await list.getAttribute('data-work-count'), `${key}: the list says how many things need the reader`).toMatch(/^\d+$/)
        if (!work.figuresAt) return
        const res2 = await page.goto(`/${locale}${work.figuresAt}`)
        expect(res2?.status(), `${locale}${work.figuresAt}: status`).toBe(200)
        await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
        await measureQuiet(page, key, `${locale}${work.figuresAt}`)
        return
      }
      await measureQuiet(page, key, `${locale}${root}`)
    })
  }
})

test.describe('provenance density · the Market for a seat that does not buy', () => {
  test('the owner without a grant: no <Figure> popover on the root, and its rows still carry numbers', async ({ page }, info) => {
    const locale = localeOf(info.project.name)
    const email = DEFAULT_SEATS.owner
    expect(email, 'a seeded owner').toBeDefined()
    if (!email) return
    await signInAs(page.context(), email)
    const res = await page.goto(`/${locale}/market`)
    expect(res?.status()).toBe(200)
    await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
    expect(await page.locator('main [data-figure][data-density="quiet"]').count(), 'no capacity region, so no quiet <Figure>').toBe(0)
    expect(await page.locator('[data-blotter] [data-figure-cell], [data-blotter] .tabular-nums').count(), '"Your transfers" carries its numbers as the figure family').toBeGreaterThan(0)
  })
})
