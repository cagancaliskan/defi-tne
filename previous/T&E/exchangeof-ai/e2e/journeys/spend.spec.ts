/* Spend — /register/spend (W3-L4, 26 Sep 2026; w3-register.md §4.6, §9.1, §11; BUILD-SPEC-W3-7
   §7.1 P15). READ-ONLY except one rule toggled and toggled back in Anadolu Enerji, never in
   Northwind. Seats: the gate's (e2e/routes.ts `DEFAULT_SEATS` — FinOps and Engineer are the
   `coverage-<role>` seats inside Northwind) and Anadolu Enerji's owner (the demo set, Round 3 ·
   Stage 3).

   Settled at the batch-1 closing gate (B1-R), when the menu's "Spend" and the engineer's landing
   move here and /register/{consumption,price,attribution} answer 308:
     · the engineer lands on Spend (CUSTOMER_MENU.spend.href);
     · Group by each of the five dimensions: the URL carries `by`, the table's first header is the
       dimension's word, and an unknown `by` is the team view;
     · at most nine rows — eight and "{n} more" — and "{n} more" draws every row; the "Not
       attributed" row, when there is one, is on screen whatever the cap cuts;
     · a row opens its group sheet: the one number, two facts, the next step "Spending rules →",
       and the two closed folds; no filled button;
     · Price paid vs list: the rule sentence, a row opens its commitment, and a spread whose mix is
       more than 0.80 posted or modelled is withheld (`data-reason`), never a plain dollar figure;
     · the rules sheet: a writer (finops) has the row ⋯ and the two "Add" folds, a reader
       (engineer) has neither and meets the rule sentence as the sheet's reason;
     · Departments (Anadolu Enerji, Round 3 · Stage 3): All · each department · No department as
       chips, a chip is a link that filters by `?dept=`; a team without departments has none;
     · no sideways scroll at 390, where the table is stacked rows.

   Strings are read from messages/{en,tr} through `msg()`, never retyped. */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

import { DEPARTMENTS } from '../../db/seed/demo-set'
import { id } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes } from '../../lib/routes'
import { storageStateFor } from '../fixtures/auth'
import { readDb } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'
import { DEFAULT_SEATS } from '../routes'

isolateJourney(test)

const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')
const DESKTOP = { width: 1440, height: 810 }
const PHONE = { width: 390, height: 760 }

const ENGINEER = DEFAULT_SEATS.engineer as string
const FINOPS = DEFAULT_SEATS.finops as string
/** Anadolu Enerji's owner: its rules are toggled and put back (never Northwind's), and its two
 *  departments draw the chips. */
const RULES_OWNER = WALKTHROUGH.users.anadoluEnerjiOwner
const DIMENSIONS = ['team', 'project', 'workload', 'provider', 'model'] as const
const NORTHWIND = id('tenant:northwind')

async function seat(browser: Browser, email: string, viewport = DESKTOP): Promise<BrowserContext> {
  return browser.newContext({ storageState: await storageStateFor(email, { verify: true }), viewport })
}

async function open(page: Page, locale: Locale, path: string): Promise<void> {
  const res = await page.goto(`/${locale}${path}`)
  expect(res?.status(), `${path} answers 200`).toBe(200)
  await expect(page.locator('main [data-template="table"]')).toBeVisible()
}

/* THE Spend table, never the one inside a fold. The view also draws "Upcoming list-price changes"
   as a closed fold with its own table and its own stacked rows (the position page's blast radius,
   w3-register.md §4.6) whenever a list move is announced — the seeded clock has one — and a
   locator that reads "every table in the view" counts that table's headers and rows as the Spend
   table's. */
const table = (page: Page) => page.locator('main [data-spend-view] table:not([data-fold] *)')

test.describe('Spend', () => {
  test.describe.configure({ timeout: 120_000 })

  test('the engineer lands on Spend, named by its menu entry, with no filled button', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, ENGINEER)
    const page = await ctx.newPage()
    await page.goto(`/${locale}`)
    await expect(page).toHaveURL(new RegExp(`/${locale}/register/spend/?$`))
    await expect(page.locator('main h1')).toHaveText(msg(locale, 'register', 'nav.spend'))
    await expect(page.locator('main [data-slot="button"][data-variant="default"]')).toHaveCount(0)
    await expect(page.locator('main [data-chart], main svg[role="img"]')).toHaveCount(0)
    await ctx.close()
  })

  test('Group by: five dimensions, one table, at most nine rows, the residual never hidden', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, ENGINEER)
    const page = await ctx.newPage()
    for (const by of DIMENSIONS) {
      await open(page, locale, routes.register.spendBy(by))
      await expect(page.locator('main [data-spend-view="spend"]')).toHaveAttribute('data-by', by)
      await expect(table(page).locator('thead th').first()).toHaveText(msg(locale, 'register', `col.${by}`))
      await expect(table(page).locator('thead th')).toHaveCount(4)
      const rows = table(page).locator('tbody tr')
      expect(await rows.count(), `${by}: eight rows and "{n} more" at most`).toBeLessThanOrEqual(9)
      if ((await page.locator('[data-spend-more]').count()) > 0) {
        await expect(rows.last().locator('[data-spend-more]')).toBeVisible()
        const unattributed = msg(locale, 'register', 'spend.unattributed')
        if (by !== 'model' && by !== 'provider') {
          // Whatever the cap cut, the residual row is still drawn when the dimension has one.
          const hasNull = await readDb(async (sql) => {
            const col = { team: 'team_ref', project: 'project_ref', workload: 'workload_ref' }[by]
            const r = await sql.unsafe(`select 1 from register.usage_line_current where tenant_id = $1::uuid and ${col} is null limit 1`, [NORTHWIND])
            return r.length > 0
          })
          if (hasNull) await expect(table(page).getByText(unattributed, { exact: true })).toBeVisible()
        }
        await page.locator('[data-spend-more]').click()
        await expect(page).toHaveURL(/all=1/)
        await expect(page.locator('[data-spend-more]')).toHaveCount(0)
      }
    }
    // An unknown `by` is the team view, never a 404 and never an empty body.
    await open(page, locale, `${routes.register.spend}?by=team_ref%3B`)
    await expect(page.locator('main [data-spend-view="spend"]')).toHaveAttribute('data-by', 'team')
    await ctx.close()
  })

  test('the Group by select navigates, and a row opens its group sheet', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, ENGINEER)
    const page = await ctx.newPage()
    await open(page, locale, routes.register.spend)
    await page.locator('[data-view-select="by"]').click()
    await page.getByRole('option', { name: msg(locale, 'register', 'col.model'), exact: true }).click()
    await expect(page).toHaveURL(/by=model/)
    await expect(page.locator('main [data-spend-view="spend"]')).toHaveAttribute('data-by', 'model')

    await open(page, locale, routes.register.spend)
    await table(page).locator('tbody tr').first().locator('[data-row-link]').click()
    await expect(page).toHaveURL(/sheet=group/)
    const sheet = page.locator('[data-route-sheet="group"]')
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('[data-template="record"]')).toBeVisible()
    await expect(sheet.locator('[data-sheet-number] [data-figure]')).toHaveCount(1)
    await expect(sheet.locator('[data-sheet-next] a')).toHaveText(new RegExp(msg(locale, 'register', 'spend.rules')))
    await expect(sheet.locator('[data-fold="details"]')).not.toHaveAttribute('open', /.*/)
    await expect(sheet.locator('[data-slot="button"][data-variant="default"]')).toHaveCount(0)
    // T3: three figures before the first fold at most (the number, the share, the rate).
    expect(await sheet.locator('[data-figure]:visible, [data-figure-cell]:visible').count()).toBeLessThanOrEqual(3)
    await ctx.close()
  })

  test('Price paid vs list: the rule sentence, rows open commitments, the spread withheld above 0.80', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, FINOPS)
    const page = await ctx.newPage()
    await open(page, locale, routes.register.spendView('price'))
    const view = page.locator('main [data-spend-view="price"]')
    await expect(view).toBeVisible()
    if ((await view.locator('table').count()) === 0) {
      await expect(view).toContainText(msg(locale, 'register', 'price.reasonNoComparison'))
      await ctx.close()
      return
    }
    await expect(page.locator('[data-price-rule]')).toHaveText(msg(locale, 'register', 'price.listNotIndex'))
    await expect(page.locator('[data-view-select]'), 'Group by is a control of the Spend view only').toHaveCount(0)
    await expect(view.locator('table thead th')).toHaveCount(5)
    await expect(view).not.toContainText('{')
    await expect(view).not.toContainText('posted_rate')

    /* Withheld means a dollar difference exists and is not printed plainly. A spread the engine
       could not measure (a GPU-hours reservation has no per-token rate: paid, list and difference
       are all the em dash) has no dollar figure to withhold, although its generated
       `dollar_headline_suppressed` reads true (coalesce(posted_modelled_share, 1) > 0.80) — the
       commitment page draws no difference row for it either. */
    const latest = await readDb(async (sql) => [
      ...(await sql<{ id: string; sup: boolean }[]>`select distinct on (s.commitment_id) s.commitment_id::text as id,
                                                              (s.dollar_headline_suppressed and s.spread_total_usd is not null) as sup
                                                       from register.commitment_spread s join register.commitment c on c.id = s.commitment_id
                                                      where c.tenant_id = ${NORTHWIND}::uuid
                                                      order by s.commitment_id, s.as_of desc, s.computed_at desc`),
    ])
    for (const row of latest) {
      const tr = view.locator(`tbody tr[data-row-href$="${row.id}"]`)
      if ((await tr.count()) === 0) continue
      const withheld = tr.locator('[data-reason="posted_modelled_share_over_0_80"]')
      await expect(withheld, `commitment ${row.id}`).toHaveCount(row.sup ? 1 : 0)
    }

    await view.locator('tbody tr').first().locator('[data-row-link]').click()
    await expect(page).toHaveURL(/\/register\/commitments\/[0-9a-f-]{36}$/)
    await ctx.close()
  })

  test('the rules sheet: a writer has the row ⋯ and the Add folds, a reader has neither', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)

    const writer = await seat(browser, FINOPS)
    const w = await writer.newPage()
    await open(w, locale, routes.register.spend)
    await w.locator('[data-spend-rules-link]').click()
    await expect(w).toHaveURL(/sheet=rules/)
    const ws = w.locator('[data-route-sheet="rules"]')
    await expect(ws.locator('[data-sheet-next]')).toHaveText(msg(locale, 'register', 'attribution.rulesNote'))
    await expect(ws.locator('[data-fold="add-rule"]')).toBeVisible()
    await expect(ws.locator('[data-fold="add-workload"]')).toBeVisible()
    if ((await ws.locator('tbody tr').count()) > 0) await expect(ws.locator('[data-rule-menu]').first()).toBeVisible()
    await writer.close()

    const reader = await seat(browser, ENGINEER)
    const r = await reader.newPage()
    await open(r, locale, routes.register.spendRules())
    const rs = r.locator('[data-route-sheet="rules"]')
    await expect(rs.locator('[data-sheet-nothing]')).toHaveText(msg(locale, 'register', 'attribution.rulesNote'))
    await expect(rs.locator('[data-fold="add-rule"], [data-fold="add-workload"], [data-rule-menu]')).toHaveCount(0)
    await reader.close()
  })

  test('a writer disables a rule from its ⋯ and enables it again (Anadolu Enerji)', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, RULES_OWNER)
    const page = await ctx.newPage()
    await open(page, locale, routes.register.spendRules())
    const sheet = page.locator('[data-route-sheet="rules"]')
    await expect(sheet).toBeVisible()
    const menus = sheet.locator('[data-rule-menu]')
    test.skip((await menus.count()) === 0, 'Anadolu Enerji has no attribution rule seeded')
    const disable = msg(locale, 'register', 'attribution.disable')
    const enable = msg(locale, 'register', 'attribution.enable')
    await menus.first().click()
    await page.locator('[data-rule-toggle]').click()
    await expect(sheet.locator('tbody tr').first()).toContainText(msg(locale, 'register', 'attribution.inactive'))
    await menus.first().click()
    await expect(page.locator('[data-rule-toggle]')).toHaveText(enable)
    await page.locator('[data-rule-toggle]').click()
    // The sheet is read again once the answer arrives: wait for the row to show its new state
    // before the ⋯ is opened, as the first press does — else the menu opens on the old row's word.
    await expect(sheet.locator('tbody tr').first()).not.toContainText(msg(locale, 'register', 'attribution.inactive'))
    await menus.first().click()
    await expect(page.locator('[data-rule-toggle]')).toHaveText(disable)
    await ctx.close()
  })

  test('departments: the chips filter Spend by ?dept=, and a team without departments has none', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, RULES_OWNER)
    const page = await ctx.newPage()
    await open(page, locale, routes.register.spend)
    const filter = page.locator('main [data-department-filter]')
    await expect(filter).toBeVisible()
    const theirs = DEPARTMENTS.filter((d) => d.org === 'anadolu-enerji')
    // All · each department · No department.
    await expect(filter.locator('[data-dept]')).toHaveCount(theirs.length + 2)
    await expect(filter.locator('[data-dept="all"]')).toBeVisible()
    await expect(filter.locator('[data-dept="none"]')).toBeVisible()
    const first = id(`department:anadolu-enerji:${theirs[0].key}`)
    const chip = filter.locator(`[data-dept="${first}"]`)
    await expect(chip).toHaveText(theirs[0].name)
    await chip.click()
    await expect(page).toHaveURL(new RegExp(`[?&]dept=${first}`))
    await expect(page.locator(`main [data-department-filter] [aria-current="true"] [data-dept="${first}"]`)).toHaveCount(1)
    await ctx.close()

    // Northwind is a team without departments: no chips.
    const team = await seat(browser, ENGINEER)
    const p2 = await team.newPage()
    await open(p2, locale, routes.register.spend)
    await expect(p2.locator('main [data-department-filter]')).toHaveCount(0)
    await team.close()
  })

  test('at 390: stacked rows, no sideways scroll, "Rules" in the header', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, ENGINEER, PHONE)
    const page = await ctx.newPage()
    for (const path of [routes.register.spend, routes.register.spendView('price'), routes.register.spendRules()]) {
      await page.goto(`/${locale}${path}`)
      await expect(page.locator('main h1')).toBeVisible()
      const sideways = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth)
      expect(sideways, `${path}: no sideways scroll at 390`).toBeLessThanOrEqual(1)
    }
    await page.goto(`/${locale}${routes.register.spend}`)
    // The Spend table's stacked rows; the list-price fold stacks its own table too (closed).
    await expect(page.locator('main [data-spend-view] [data-stacked-rows]:not([data-fold] *)')).toBeVisible()
    /* The link carries both words and the breakpoint shows one (`max-sm:hidden` / `sm:hidden`),
       so its textContent is both; what a person at 390 reads and hears is "Rules" alone. */
    const rules = page.locator('[data-spend-rules-link]')
    const short = msg(locale, 'register', 'spend.rulesShort')
    await expect(rules).toHaveAccessibleName(short)
    expect((await rules.innerText()).trim()).toBe(short)
    await ctx.close()
  })
})
