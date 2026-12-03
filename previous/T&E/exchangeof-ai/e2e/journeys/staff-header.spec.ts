/* The staff header and rail, per seat (Wave 5, W5-L1, 26 Sep 2026; w5-staff-lists.md §3.1, §3.5,
   §3.6; BUILD-SPEC-W3-7 V9, V12, V36; founder question Q10).

     · "Halt…" is in the header for every seat that may start a halt — head of compliance,
       ops_admin, the officers — and for nobody else: never the desk, never an index seat. It is a
       LINK to the Halt… sheet (`/compliance/halts?sheet=halt-new`), never a button that halts;
       the sheet and its flow are e2e/journeys/halt.spec.ts's (W5-L3);
     · the staff bell's count is the landing's count (R14): `[data-inbox-trigger]`'s data-count
       equals the list's data-work-count, and `[data-work-mine]` counts exactly the same rows;
     · the bell's sheet has no "What changed" fold;
     · a seat with two areas switches them from the top of the rail (the "Area" landmark), a seat
       with one has no switch;
     · `g` then `t` goes to this area's list;
     · every drawn rail entry has an icon, and none repeats inside the rail (V9).
   The locale comes from the Playwright project (`en` / `tr`). Written in W5-L1; run at the W5
   closing gate, alone on the database. */
import { expect, test, type Browser, type Page } from '@playwright/test'

import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes } from '../../lib/routes'
import { storageStateFor } from '../fixtures/auth'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'

isolateJourney(test)

/* The demo set's staff seats (Round 3 · Stage 3, db/seed/demo-set.ts): the head of compliance is
   the gate scenario's coverage seat (SEED_SCENARIO=gate), and the chief executive signs in at
   `staff-ceo@` — the address never says "officer" (Stage 4 lane D, `addressFor`). */
const SEAT = {
  desk: WALKTHROUGH.users.desk,
  headCompliance: 'coverage-head_compliance@te-staff.example',
  opsAdmin: WALKTHROUGH.users.opsAdmin,
  officerCeo: 'staff-ceo@te-staff.example',
  indexAdmin: WALKTHROUGH.users.indexAdmin,
} as const

const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')

async function pageAs(browser: Browser, email: string): Promise<Page> {
  const context = await browser.newContext({ storageState: await storageStateFor(email, { verify: true }) })
  return context.newPage()
}

const header = (page: Page) => page.locator('header[data-shell-chrome]')

test.describe('the staff header', () => {
  test.describe.configure({ timeout: 120_000 })

  const HALTS: readonly [keyof typeof SEAT, string, boolean][] = [
    ['headCompliance', routes.compliance.root, true],
    ['opsAdmin', routes.admin.root, true],
    ['officerCeo', routes.desk.reports, true],
    ['desk', routes.desk.root, false],
    ['indexAdmin', routes.index.root, false],
  ]

  for (const [seat, landing, halts] of HALTS) {
    test(`${seat}: Halt… is ${halts ? 'a link to the Halt… sheet' : 'not offered'}`, async ({ browser }, info) => {
      const locale = localeOf(info.project.name)
      const page = await pageAs(browser, SEAT[seat])
      try {
        await page.goto(`/${locale}${landing}`)
        const link = header(page).locator('[data-halt-link]')
        if (!halts) {
          await expect(header(page).locator('[data-inbox-trigger]')).toBeVisible()
          await expect(link).toHaveCount(0)
          return
        }
        await expect(link).toHaveText(msg(locale, 'common', 'staff.halt.trigger'))
        expect(await link.evaluate((a) => a.tagName)).toBe('A')
        expect(await link.getAttribute('href')).toBe(`/${locale}${routes.compliance.haltNew()}`)
      } finally {
        await page.context().close()
      }
    })
  }

  test('the bell counts what the landing counts, and has no What changed fold', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    for (const [seat, landing] of [
      ['desk', routes.desk.root],
      ['headCompliance', routes.compliance.root],
    ] as const) {
      const page = await pageAs(browser, SEAT[seat])
      try {
        await page.goto(`/${locale}${landing}`)
        const list = page.locator('main [data-work-list]')
        await expect(list).toBeVisible()
        const trigger = header(page).locator('[data-inbox-trigger]')
        await expect(trigger).toBeVisible()
        const count = Number(await list.getAttribute('data-work-count'))
        expect(Number(await trigger.getAttribute('data-count')), `${seat}: bell = list`).toBe(count)
        await expect(list.locator('[data-work-row][data-work-mine]'), `${seat}: [data-work-mine] = count`).toHaveCount(count)
        await trigger.click()
        const sheet = page.locator('[data-inbox-sheet]')
        await expect(sheet).toBeVisible()
        await expect(sheet.locator('[data-inbox-section="changed"]')).toHaveCount(0)
        await expect(sheet.locator('[data-work-row]')).toHaveCount(count)
      } finally {
        await page.context().close()
      }
    }
  })
})

test.describe('the staff rail', () => {
  test.describe.configure({ timeout: 120_000 })

  test('two areas: the switch sits at the top of the rail and lists the other; one area: no switch', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const two = await pageAs(browser, SEAT.headCompliance)
    try {
      await two.goto(`/${locale}${routes.compliance.root}`)
      const area = two.getByRole('navigation', { name: msg(locale, 'common', 'shell.areaSwitcher') })
      await expect(area.locator('[data-area-current="compliance"]')).toBeVisible()
      await area.locator('[data-area-current]').click()
      await expect(two.locator('[data-area-option="desk"]')).toBeVisible()
      await expect(two.locator('[data-area-option="compliance"]')).toHaveCount(0)
    } finally {
      await two.context().close()
    }
    const one = await pageAs(browser, SEAT.desk)
    try {
      await one.goto(`/${locale}${routes.desk.root}`)
      await expect(one.locator('[data-area-select]')).toHaveCount(0)
    } finally {
      await one.context().close()
    }
  })

  test('every drawn rail entry has its own icon (V9); the desk reads "Reports" (W6)', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const page = await pageAs(browser, SEAT.desk)
    try {
      await page.goto(`/${locale}${routes.desk.root}`)
      const items = page.locator('[data-sidebar="content"] [data-sidebar="menu-button"]')
      await expect(items.first()).toBeVisible()
      const icons = await items.evaluateAll((els) => els.map((el) => el.querySelector('svg')?.getAttribute('class') ?? ''))
      expect(icons.every((c) => c.includes('lucide-') && !c.includes('lucide-circle-dot')), icons.join(' | ')).toBe(true)
      expect(new Set(icons).size, 'no icon repeats inside the rail').toBe(icons.length)
      await expect(items.filter({ hasText: msg(locale, 'desk', 'nav.reports') })).toBeVisible()
    } finally {
      await page.context().close()
    }
  })

  /* V36 (W6-R, components/app/shell-data.ts): an entry that opens on the only view a seat may read
     is named by that view — an officer's Desk entry is "Weekly review", ops_admin's "Customer
     registers" and its Compliance entry "Halts"; each page's h1 is the same word. */
  test('a single-view entry is named by its view, and its page\'s h1 matches (V36)', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const cases = [
      [SEAT.officerCeo, routes.desk.reports, msg(locale, 'desk', 'reports.views.weekly')],
      [SEAT.opsAdmin, routes.desk.reports, msg(locale, 'desk', 'reports.views.registers')],
      [SEAT.opsAdmin, routes.compliance.records, msg(locale, 'compliance', 'records.views.halts')],
    ] as const
    for (const [seat, path, word] of cases) {
      const page = await pageAs(browser, seat)
      try {
        await page.goto(`/${locale}${path}`)
        const items = page.locator('[data-sidebar="content"] [data-sidebar="menu-button"]')
        await expect(items.filter({ hasText: word }), `${seat} ${path}: the rail entry`).toBeVisible()
        await expect(page.locator('main h1').first(), `${seat} ${path}: the h1`).toHaveText(word)
      } finally {
        await page.context().close()
      }
    }
  })

  test('g then t goes to this area’s list', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const page = await pageAs(browser, SEAT.headCompliance)
    try {
      await page.goto(`/${locale}${routes.compliance.records}`)
      await expect(page.locator('main [data-work-list], main h1').first()).toBeVisible()
      // The h1 is the server's, visible before hydration; the keys are heard only once <Shortcuts> has attached its
      // document listener (an effect). At the gate of 18 Oct 2026 the English run pressed them first and the URL never
      // moved (the Turkish run passed in 381 ms), so the pair is retried until the page has hydrated — the auth and
      // charts journeys' pattern.
      await expect(async () => {
        await page.keyboard.press('g')
        await page.keyboard.press('t')
        await expect(page).toHaveURL(new RegExp(`/${locale}${routes.compliance.root}/?$`), { timeout: 1_500 })
      }).toPass({ timeout: 15_000 })
    } finally {
      await page.context().close()
    }
  })
})
