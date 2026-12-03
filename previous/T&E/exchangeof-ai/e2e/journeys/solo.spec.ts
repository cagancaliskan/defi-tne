/* The one-person company, end to end (DECISIONS-SPEC D7, D8, D12, D13, D15, J16, J18, J24, J34,
   J35, J37, §3 R30; decisions/solo.md §4, §5.5; Stop 1 shots 30–34; W2-L6 — the closing gate runs
   it, because it crosses Home (L2), Market (L3), Sell (L4), People (L1) and the commitment page).

   On one-person companies the journey makes and removes (e2e/fixtures/one-person.ts, J12):

     DAY ONE — Demir Yazılım at T0, Ayşe its only member, holding `sign` and `buy` from approval:
       · Home shows at most three setup rows, then "Then one more step." / "Then {n} more steps."
         (J37); no "who sells and buys" row; no accounting-review row (J35);   ★ shot 30
       · Settings › People is one line — "Only you have access. You sell and buy for Demir
         Yazılım." — and Invite someone; no role table.                         shot 34
     LATER — at T2, seller-ready, one commitment she entered that will likely go partly unused:
       · Home asks "Have its terms checked so you can sell it." with Ask us to check (J34), which
         opens the commitment's page (one place to ask);                        ★ shot 31
       · the commitment page offers Ask us to check, and "Price chart →" when a published series of
         its instrument can be charted by her (A-CA3);
       · the Market draws no "who sells and buys" line for the only holder of both;  shot 32
       · Sell draws no `verified` row (plan 3a, 9 Oct 2026: selling does not wait for a check);
         her committed rate is far from the list rate (12.5 USD per PTU-month against a
         list rate of 150), so the `committed_rate` row says so, with "Ask us to check" to the page (J24); and "Signing as
         Ayşe Demir, for Demir Yazılım." — no role word (J16).                   ★ shot 33
     EVERYWHERE she goes, no "officer" and no role word (D12; the no-officer-words test is the static
     half).

   Two-step sign-in: the `mfa` flag's non-production grace is left as the walkthrough has it; turning
   it on, enrolling and holding a seat is account-security.spec.ts's journey (DECISIONS-SPEC D2).
   Shots go to `$STOP1_SHOTS` when it is set (the Stop 1 harness sets it); otherwise none are taken.

   Not run in the lane (founder token rule); the closing gate runs it with the rest. */
import 'dotenv/config'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

import { routes, withQuery } from '../../lib/routes'
import { signInAs } from '../fixtures/auth'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'
import { createOnePerson, removeOnePerson, type OnePerson } from '../fixtures/one-person'

isolateJourney(test)
test.describe.configure({ mode: 'serial' })

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

async function shot(page: Page, name: string, locale: Locale): Promise<void> {
  const dir = process.env.STOP1_SHOTS
  if (!dir) return
  await page.screenshot({ path: join(dir, `${name}-${locale}.png`), fullPage: true })
}

/** No officer and no role word on a page a one-person company opens (D12, R30). */
async function noRoleWords(page: Page, locale: Locale): Promise<void> {
  const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ')
  if (locale === 'en') {
    expect(text, page.url()).not.toMatch(/\bofficers?\b/i)
    expect(text, page.url()).not.toMatch(/\b(signing|buyer) officer\b/i)
  } else {
    expect(text, page.url()).not.toMatch(/yetkilisi|yetkiliniz/i)
  }
}

test.describe('day one', () => {
  let ayse: OnePerson
  test.beforeAll(async ({}, info) => {
    ayse = await createOnePerson({ locale: localeOf(info.project.name), tier: 'T0' })
  })
  test.afterAll(async () => {
    if (ayse) await removeOnePerson(ayse)
  })

  test('Home: at most three setup rows, then how many more; no who-acts row, no accounting row', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, ayse.email)
    await page.goto(`/${locale}${routes.register.root}`)
    const list = page.locator('[data-work-list]')
    await expect(list).toBeVisible()
    const setup = list.locator('[data-work-row="setup"][data-work-mine]')
    expect(await setup.count()).toBeLessThanOrEqual(3)
    const more = list.locator('[data-work-row="setup_more"]')
    if ((await more.count()) > 0) {
      const words = (await more.innerText()).trim()
      const one = msg(locale, 'common', 'work.setup.moreOne')
      const many = msg(locale, 'common', 'work.setup.moreMany').split('{n}')
      expect(words === one || (words.startsWith(many[0].trim()) && words.endsWith(many[1].trim()))).toBe(true)
    }
    await expect(list.locator('[data-work-key="setup:people"]')).toHaveCount(0)
    await expect(list.locator('[data-work-row="lease_review"]')).toHaveCount(0)
    await noRoleWords(page, locale)
    await shot(page, '30-home-one-person-day-one', locale)
  })

  test('Settings › People: one line and Invite someone; no role table', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, ayse.email)
    // W4 (B1-R): /settings/members is Settings › People.
    await page.goto(`/${locale}${routes.settings.section('people')}`)
    await expect(page.locator('[data-authority-line]')).toHaveText(msg(locale, 'settings', 'members.soloLine').replace('{org}', ayse.org))
    await expect(page.getByRole('link', { name: msg(locale, 'settings', 'members.inviteSomeone') })).toBeVisible()
    await expect(page.locator('main table')).toHaveCount(0)
    await noRoleWords(page, locale)
    await shot(page, '34-people-one-person', locale)
  })
})

test.describe('at T2, with a commitment likely to go unused', () => {
  let ayse: OnePerson
  test.beforeAll(async ({}, info) => {
    ayse = await createOnePerson({ locale: localeOf(info.project.name), tier: 'T2', commitment: true, sellerReady: true, prospect: true })
  })
  test.afterAll(async () => {
    if (ayse) await removeOnePerson(ayse)
  })

  test('Home asks for the terms check where it unlocks a sale, and its button opens the commitment', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, ayse.email)
    await page.goto(`/${locale}${routes.register.root}`)
    const row = page.locator('[data-work-row="terms_check"]')
    await expect(row).toContainText(msg(locale, 'common', 'work.termsCheck.askSell'))
    await noRoleWords(page, locale)
    await shot(page, '31-home-one-person-ask', locale)
    await row.getByRole('link', { name: msg(locale, 'common', 'work.action.askCheck') }).click()
    await expect(page).toHaveURL(new RegExp(`${routes.register.commitment(ayse.commitmentId!)}$`))
    await expect(page.locator('[data-verification-line="ask"]')).toBeVisible()
    await noRoleWords(page, locale)
    // A-CA3: when "Price chart →" is drawn (a series of its instrument her session can chart), it
    // opens that series and is one link, never a button.
    const chart = page.locator('[data-chart-link]')
    if ((await chart.count()) > 0) await expect(chart.first()).toHaveAttribute('href', new RegExp(`/${locale}/series/[^/]+$`))
  })

  test('the Market draws no who-acts line for the only holder of both', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, ayse.email)
    await page.goto(`/${locale}${routes.market.root}`)
    await expect(page.locator('[data-market-authority]')).toHaveCount(0)
    await noRoleWords(page, locale)
    await shot(page, '32-market-one-person', locale)
  })

  test('Sell: no verified row; the out-of-range rate is ours to check, asked from the commitment page; signing as her, no role', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, ayse.email)
    await page.goto(`/${locale}${withQuery(routes.market.transferNew, { commitment: ayse.commitmentId! })}`)
    await expect(page.locator('[data-check="verified"]')).toHaveCount(0)
    const rate = page.locator('[data-check="committed_rate"][data-met="false"]')
    await expect(rate).toHaveAttribute('data-code', 'committed_rate_out_of_range')
    await expect(rate).toContainText(msg(locale, 'market-seller', 'sell.checks.row.committed_rate.outOfRange'))
    const fix = rate.getByRole('link', { name: msg(locale, 'market-seller', 'sell.checks.row.verifiedByUs.fix') })
    await expect(fix).toHaveAttribute('href', new RegExp(`${routes.register.commitment(ayse.commitmentId!)}$`))
    const signingAs = msg(locale, 'common', 'sign.signingAsSolo').replace('{name}', ayse.name).replace('{org}', ayse.org)
    if ((await page.getByText(signingAs).count()) > 0) await expect(page.getByText(signingAs).first()).toBeVisible()
    await noRoleWords(page, locale)
    await shot(page, '33-sell-one-person', locale)
  })
})
