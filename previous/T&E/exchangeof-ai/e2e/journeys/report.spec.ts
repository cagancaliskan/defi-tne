/* The report journey, in both locales (P5-J brief §6; 16 §8, §10.8; critic B18).

     1. THE SIGNED LINK in a fresh browser context (no session): ten blocks in order, the
        document marked noindex, figures in the report's own language.
     2. PDF / CSV / JSON through the same gate: 200, the right content type, X-Robots-Tag.
     3. REVOKED, EXPIRED, WRONG TOKEN: the same 404 page.
     4. CLOCK: a link past 14 days is the expired seed row. Advancing the shared clock by
        15 days is opt-in (`E2E_CLOCK_ADVANCE=1`) because the database is shared with the
        live preview during the wave; the boundary itself is pinned in tests/unit/report.
     5. /method RESOLVES every `method` anchor found on the seeded pages (report, register
        overview, stranding, price, alerts, digest) — inline on the report, inside the
        provenance popover on the register, and in the DOM either way.
     6. THE DIGEST archive page for Northwind's last week.

   Tokens are the seed's deterministic dev tokens (`seedReportToken`, db/seed/report.ts);
   ids are the seed's uuid v5 names. Selectors are data attributes and codes, so the file is
   written once and run in both projects. */
import { execSync } from 'node:child_process'
import { expect, test, type Page } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { seedReportToken } from '../../lib/report/token'

type Locale = 'en' | 'tr'
const localeOf = (projectName: string): Locale => (projectName === 'tr' ? 'tr' : 'en')
const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')
const NORTHWIND_OWNER = WALKTHROUGH.users.northwindOwner

const LATEST = id('report_run:northwind:latest')
const REVOKED = id('report_run:northwind:revoked')
const EXPIRED = id('report_run:northwind:expired')
const TR_RUN = id('report_run:anadolu-enerji:latest-tr')
const link = (runId: string, token = seedReportToken(runId)) => `/r/${runId}?t=${token}`

async function signIn(page: Page, locale: Locale, email: string): Promise<void> {
  await page.context().clearCookies()
  await page.goto(`/${locale}/login`)
  await page.locator('form input[name="email"]').fill(email)
  await page.locator('form input[name="password"]').fill(PASSWORD)
  await page.locator('form button[type="submit"]').last().click()
  await expect(page).not.toHaveURL(new RegExp(`/${locale}/login$`))
}

test.describe('report', () => {
  test.describe.configure({ mode: 'serial' })

  test('the signed link opens in a fresh context: ten blocks in order, noindex, machine forms', async ({ browser, request }) => {
    const context = await browser.newContext()
    const page = await context.newPage()
    const res = await page.goto(link(LATEST))
    expect(res?.status()).toBe(200)
    await expect(page.locator('[data-report]')).toBeVisible()
    const blocks = await page.locator('[data-block]').evaluateAll((els) => els.map((e) => e.getAttribute('data-block')))
    expect(blocks).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'])
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
    await expect(page.locator('[data-list="block-8"] li').first()).toBeVisible()
    await expect(page.locator('#block-9')).toContainText('reference_basis_mix')
    await expect(page.locator('#block-0')).toContainText('unbacktested')

    for (const [format, type] of [['pdf', 'application/pdf'], ['csv', 'text/csv'], ['json', 'application/json']] as const) {
      const href = await page.locator(`[data-download="${format}"]`).getAttribute('href')
      const r = await request.get(href as string)
      expect(r.status(), format).toBe(200)
      expect(r.headers()['content-type']).toContain(type)
      expect(r.headers()['x-robots-tag']).toContain('noindex')
      if (format === 'pdf') expect((await r.body()).subarray(0, 5).toString('latin1')).toBe('%PDF-')
      if (format === 'json') {
        const j = await r.json()
        expect(j.report_id).toBe(LATEST)
        expect(j.figures.length).toBeGreaterThan(0)
        expect(j.figures[0]).toHaveProperty('unit')
        expect(j.figures[0]).toHaveProperty('data_quality')
      }
    }
    await context.close()
  })

  test('revoked, expired and wrong-token links all answer 404', async ({ request }) => {
    expect((await request.get(link(REVOKED))).status()).toBe(404)
    expect((await request.get(link(EXPIRED))).status()).toBe(404)
    expect((await request.get(link(LATEST, 'A'.repeat(43)))).status()).toBe(404)
    expect((await request.get(`/api/r/${EXPIRED}/pdf?t=${seedReportToken(EXPIRED)}`)).status()).toBe(404)
    expect((await request.get(`/api/r/${REVOKED}/json?t=${seedReportToken(REVOKED)}`)).status()).toBe(404)
    expect((await request.get('/r/not-a-uuid?t=x')).status()).toBe(404)
  })

  // The suppressed-headline half (seller-03's run) was removed with its organisation by the demo
  // set (Round 3 · Stage 3, db/seed/report.ts); the Turkish run is Anadolu Enerji's.
  test('the Turkish run renders in Turkish for any viewer', async ({ page }) => {
    await page.goto(link(TR_RUN))
    await expect(page.locator('[data-report]')).toHaveAttribute('lang', 'tr')
    await expect(page.locator('#block-1 h2')).toContainText('Neyi ölçtük')
  })

  test('clock advance of 15 days turns the valid link into a 404 (opt-in on the shared database)', async ({ request }, testInfo) => {
    if (process.env.E2E_CLOCK_ADVANCE !== '1') {
      testInfo.annotations.push({ type: 'skip-part', description: 'shared DB: the +15d move is covered by the expired seed row above and the 14-day boundary unit test' })
      return
    }
    execSync('pnpm clock advance 15d', { stdio: 'inherit' })
    try {
      expect((await request.get(link(LATEST))).status()).toBe(404)
    } finally {
      execSync('pnpm clock set 2026-09-14T09:00:00Z', { stdio: 'inherit' })
    }
  })

  /* STILL TRUE AFTER 19 SEP 2026, and worth saying why rather than discovering it in a
     failure. The report is `density="full"` (components/report/document.tsx), so its method
     links are where they always were: in the inline provenance row. The register pages are
     `density="quiet"`, so theirs moved INSIDE the popover — and the popover panel is clipped,
     never `display:none` (components/figure/provenance.tsx), so it is in the DOM from the
     first paint. `a[href*="/method#"]` is a DOM query and `evaluateAll` does not ask whether
     an element is visible, so every anchor is still collected without opening anything.

     That indifference cuts both ways, and the assertions below are split along it. A count
     proves an anchor is in the document; it says nothing about where it sits or whether its
     container is drawn. So the report is held to `density="full"` and to no anchor inside a
     `.prov-panel`, and the register pages are held to an anchor inside one AND to panels that
     are clipped rather than `display:none` — the one declaration a count can never catch. */
  test('/method resolves every method anchor on the seeded pages', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const anchors = new Set<string>()
    /** Every `#anchor` this page offers, added to `anchors` and returned so each surface can
     *  be held to contributing some of its own. */
    const collect = async (): Promise<number> => {
      const hrefs = await page.locator('a[href*="/method#"]').evaluateAll((els) => els.map((e) => e.getAttribute('href') ?? ''))
      for (const href of hrefs) anchors.add(href.slice(href.indexOf('#') + 1))
      return hrefs.length
    }
    await page.goto(link(LATEST))
    expect(await collect(), 'the report prints its method links').toBeGreaterThan(0)
    /* And INLINE is the half worth pinning, because `collect()` counts an anchor wherever it
       sits. The report is the one caller of `density="full"` (components/report/document.tsx)
       and the reason the density exists at all: paper cannot be hovered, so a report that
       quietly went quiet would take n, completeness and the methodology version off the page
       while every count above stayed green. */
    expect(await page.locator('[data-figure][data-density="full"]').count(), 'the report draws its figure at density="full"').toBeGreaterThan(0)
    expect(
      await page.locator('a[href*="/method#"]').evaluateAll((els) => els.filter((a) => a.closest('.prov-panel')).length),
      'no method link on the report is folded into a popover',
    ).toBe(0)
    /* The whole row, printed. The register overview carried this assertion until 19 Sep — its
       headline is quiet now, so the claim did not disappear, it moved to the surface the rule
       still requires it on. Quality and the UTC stamp are enum/format constants, identical in
       both locales, which is why they are safe to read in either project. */
    const printed = await page
      .locator('[data-figure][data-density="full"]')
      .first()
      .evaluate((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
    expect(printed, 'the printed row names the data quality').toMatch(/\b(?:measured|derived|estimated|unmeasurable)\b/)
    expect(printed, 'the printed row carries the UTC stamp').toMatch(/\d{1,2}\s+\p{L}+\s+\d{4}\s+\d{2}:\d{2}\s+UTC/u)

    await signIn(page, locale, NORTHWIND_OWNER)
    let fromTheRegister = 0
    // W3 (B1-R): stranding and position are Commitments, price is Spend's price view, the alerts are
    // Home rows, and a weekly digest is Reports' weekly summary sheet.
    for (const path of ['/register', '/register/commitments', '/register/spend?view=price', `/register/commitments/${id('commitment:northwind:openai-prepaid')}`, '/register/reports?sheet=weekly&week=2026-08-31']) {
      await page.goto(`/${locale}${path}`)
      /* The weekly summary is a SHEET now, not a page: a Radix dialog that exists only once the
         client has mounted it (a portal renders nothing on the server), so its figures — and their
         panels — are in the DOM after `load` plus hydration, not at `load`. Read it once it is
         drawn; the assertions below are about this last surface. */
      if (path.includes('sheet=weekly')) await expect(page.locator('[data-route-sheet="weekly"] [data-digest="2026-08-31"]')).toBeVisible()
      fromTheRegister += await collect()
    }
    expect(fromTheRegister, 'the register pages still hand over method links (now from inside the popover)').toBeGreaterThan(0)
    /* Specifically from `.prov-panel`, and without opening anything: a DOM count, so what it
       pins is that a quiet figure's method link is in the document from the first paint rather
       than built on hover. It does NOT pin the panel's CSS — `count()` counts a `display:none`
       element as happily as a clipped one — so the declaration the whole accessibility bargain
       rests on is measured on the line after it, where it can actually fail. */
    expect(await page.locator('.prov-panel a[href*="/method#"]').count(), 'a quiet figure keeps its method link in the popover, in the DOM').toBeGreaterThan(0)
    expect(
      await page.locator('.prov-panel').evaluateAll((els) =>
        els
          .map((e) => {
            const s = getComputedStyle(e)
            return `${e.getAttribute('data-provenance')}: display:${s.display} visibility:${s.visibility}`
          })
          .filter((v) => v.includes('display:none') || v.includes('visibility:hidden')),
      ),
      'a closed panel is clipped, never display:none or visibility:hidden — both leave the accessibility tree',
    ).toEqual([])
    await page.goto(`/${locale}/method`)
    for (const a of anchors) expect(await page.locator(`[id="${a}"]`).count(), `#${a}`).toBeGreaterThan(0)
    await expect(page.locator('[data-unbacktested]')).toBeVisible()
    await expect(page.locator('[data-assessment]')).toBeVisible()
  })

  /* W3 (B1-R): the archive page is Reports' weekly summary sheet; the old path answers 308 there. */
  test('the weekly summary sheet shows the digest\'s contents and one recommended action', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, NORTHWIND_OWNER)
    await page.goto(`/${locale}/register/alerts/digest/2026-08-31`)
    await expect(page).toHaveURL(new RegExp(`/${locale}/register/reports\\?sheet=weekly&week=2026-08-31$`))
    await expect(page.locator('[data-digest="2026-08-31"]')).toBeVisible()
    await expect(page.locator('[data-recommended]')).toBeVisible()
    await expect(page.locator('[data-figure^="register:reports:weekly:"]').first()).toBeVisible()
  })
})
