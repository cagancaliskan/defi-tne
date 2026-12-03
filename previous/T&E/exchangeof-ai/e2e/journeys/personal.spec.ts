/* A personal account, end to end (DECISIONS-SPEC D1, D6, D9–D12, J29–J32; decisions/solo.md §4,
   §5.5; Stop 1 shots 35–36; W2-L7 — the closing gate runs it, because it crosses sign-up and
   onboarding (L7), Home (L2), the Market (L3), People (L1) and the chart (CA)).

   Deniz Kaya, "Just me", a Gmail address — on the mock bundle, where the personal texts are
   PROVISIONAL and in force (founder Q1, 11 Oct 2026; debt #82; lib/auth/personal-texts.ts
   PERSONAL_TEXTS_STATUS):
     1. sign-up: the chooser ("A company" / "Just me"; the selected row is a fill), the country she
        lives in (none preselected) and the business-use tick → the waitlist;          shot 36
     2. her address confirmed (a mail link in life; the fixture's precondition, as in
        full-lifecycle.spec.ts) — compliance reads "Personal account, email confirmed" and
        "Declares business use, not consumer use." and approves;
     3. signed in: Home says "Your details" and that an ID check unlocks buying and selling, not
        only the charts (`work.setup.verification.personalEither`; never "before you can buy or
        sell"); no People table; the Market does not carry the pending sentence
        ([data-personal-pending] absent) and its sell header names what the ID check unlocks, with
        the refusal code on it (`[data-sell-refusal="tier_required"]`); no "company", no officer
        word;                                                                           ★ shot 35
        Written at the L-GATE escalation (W2b) and NOT RUN since: the sell-refusal assertion
        depends on marketPlan reaching the sell header for a T0 seat (seat.sell && g.act.sell &&
        standing non-null, lib/queries/market/workspace.ts), which no run has confirmed. The
        orchestrator runs it in the Playwright slot; if it fails there, that line is the suspect.
     4. T1 THROUGH THE SCREENS (no fixture shortcut): the details, the own-account statement (a
        legal act, signable now — J29: "Signing as Deniz Kaya, for yourself."), the ID and the PEP
        question → "Submitted";
     5. compliance clears T1 in Deniz's business-check sheet over To do (Wave 5; /compliance/kyb/<id> answers 308): the person case (masked tax number, the
        statement signed) and no grant-holder tick (a person's identity is its own proof, J41);
     6. /series/<B> draws the chart for her — a verified customer (D1).
   Removed afterwards (e2e/fixtures/personal.ts, J12).

   Two-step sign-in: the `mfa` flag's non-production grace is left as the walkthrough has it (the
   enrolment journey is account-security.spec.ts's). Shots go to `$STOP1_SHOTS` when set.

   Not run in the lane (founder token rule); the closing gate runs it with the rest. */
import 'dotenv/config'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes } from '../../lib/routes'
import { settingsHref } from '../../lib/settings/sections'
import { PASSWORD, signInAs } from '../fixtures/auth'
import { readDb } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'
import { PERSONAL, confirmAddress, personalEmail, personalTenantId, removePersonal } from '../fixtures/personal'

isolateJourney(test)
test.describe.configure({ mode: 'serial' })

const STAFF_COMPLIANCE_EMAIL = WALKTHROUGH.users.compliance
const SERIES_B = 'TE.openai_gc.us-east.D2.6-12'

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

async function shot(page: Page, name: string, locale: Locale): Promise<void> {
  const dir = process.env.STOP1_SHOTS
  if (!dir) return
  await page.screenshot({ path: join(dir, `${name}-${locale}.png`), fullPage: true })
}

/** A personal account reads no officer word and no "company" (D12, R30). */
async function speaksToAPerson(page: Page, locale: Locale): Promise<void> {
  const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ')
  if (locale === 'en') {
    expect(text, page.url()).not.toMatch(/\bofficers?\b/i)
    expect(text, page.url()).not.toMatch(/\bcompany\b/i)
  } else {
    expect(text, page.url()).not.toMatch(/yetkilisi|yetkiliniz/i)
    expect(text, page.url()).not.toMatch(/\bşirket/i)
  }
}

const exact = (s: string) => new RegExp(`^${s.replace(/[.*+?^$()|[\]\\{}]/g, (c) => `\\${c}`)}$`)

test.describe('a personal account, today', () => {
  let email = ''
  test.beforeAll(async ({}, info) => {
    email = personalEmail(localeOf(info.project.name))
    await removePersonal(email)
  })
  test.afterAll(async () => {
    if (email) await removePersonal(email)
  })

  test('1 · sign-up "Just me" with a Gmail address lands in the waitlist', async ({ page }, info) => {
    const locale = localeOf(info.project.name)
    const third = Math.floor(Math.random() * 512)
    await page.setExtraHTTPHeaders({ 'x-forwarded-for': `198.${18 + (third >> 8)}.${third & 255}.${1 + Math.floor(Math.random() * 254)}` })
    await page.goto(`/${locale}${routes.auth.signup}`)
    const just = page.locator('[data-kind-option="personal"]')
    await just.click()
    await expect(just.getByRole('radio')).toHaveAttribute('data-state', 'checked')
    // The company fields are gone; no country is chosen for her.
    await expect(page.locator('[data-kind-fields="company"]')).toHaveCount(0)
    await expect(page.getByLabel(exact(msg(locale, 'auth', 'signup.residenceLabel')))).toHaveValue('')
    await shot(page, '36-signup-just-me', locale)

    await page.getByLabel(exact(msg(locale, 'auth', 'shared.nameLabel'))).fill(PERSONAL.name)
    await page.getByLabel(exact(msg(locale, 'auth', 'signup.emailLabel'))).fill(email)
    await page.getByLabel(exact(msg(locale, 'auth', 'shared.passwordLabel'))).fill(PASSWORD)
    await page.getByLabel(exact(msg(locale, 'auth', 'signup.residenceLabel'))).selectOption('TR')
    await page.getByLabel(msg(locale, 'auth', 'signup.businessUse')).check()
    await page.getByRole('button', { name: msg(locale, 'auth', 'signup.submit') }).click()
    await expect(page.getByRole('status')).toContainText('15')
  })

  test('2 · compliance reads the basis and the declaration, and approves', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await confirmAddress(email)
    await signInAs(context, STAFF_COMPLIANCE_EMAIL)
    /* Wave 5 (W5-L3): the sign-up is decided in its sheet over To do, not on the queue page. */
    const entry = await readDb((sql) => sql<{ id: string }[]>`SELECT id::text FROM core.waitlist_entry WHERE lower(email) = lower(${email}) ORDER BY requested_at DESC LIMIT 1`)
    expect(entry[0], 'the sign-up is waiting').toBeTruthy()
    await page.goto(`/${locale}${routes.compliance.sheet('waitlist', entry[0].id)}`)
    const card = page.getByRole('dialog')
    await expect(card).toBeVisible()
    await expect(card.locator('[data-admission-basis="personal_email"]')).toContainText(msg(locale, 'compliance', 'waitlist.basis.personal_email'))
    await expect(card.locator('[data-admission-basis="personal_email"]')).toContainText(msg(locale, 'compliance', 'waitlist.declaredBusinessUse'))
    // No domain to verify on this basis.
    await expect(card.getByRole('button', { name: msg(locale, 'compliance', 'waitlist.verifyDomain') })).toHaveCount(0)
    await card.getByRole('button', { name: msg(locale, 'compliance', 'waitlist.approve'), exact: true }).click()
    await expect(card.locator('[data-decided] [role="status"]')).toContainText(msg(locale, 'compliance', 'waitlist.approvedNotice'))
    expect(await personalTenantId(email), 'the approval created her account').toBeTruthy()
  })

  test('3 · Home, People and the Market speak to a person, and say what an ID check unlocks now', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, email)
    await page.goto(`/${locale}${routes.register.root}`)
    const list = page.locator('[data-work-list]')
    await expect(list).toContainText(msg(locale, 'common', 'work.setup.company.personalTitle'))
    // Round 4 · Part 2 (founder Q1, 11 Oct 2026): on the mock bundle the personal texts are provisional and
    // in force, so an ID check unlocks buying and selling, not only the charts (`personalEither`); the
    // charts-only sentence returns only where the texts are pending (production until counsel's line).
    await expect(list).toContainText(msg(locale, 'common', 'work.setup.verification.personalEither'))
    await speaksToAPerson(page, locale)
    await shot(page, '35-personal-home', locale)

    // W4 (B1-R): a personal account has no People section — the URL opens "Your details", and
    // the section list does not offer People (w4-settings-front.md §2.3).
    await page.goto(`/${locale}${routes.settings.section('people')}`)
    await expect(page.locator('[data-settings-body="personal"]')).toBeVisible()
    await expect(page.locator('[data-settings-section="people"]')).toHaveCount(0)
    await expect(page.locator('main table')).toHaveCount(0)

    await page.goto(`/${locale}${routes.market.root}`)
    // Round 4 · Part 2 (founder Q1): the personal texts are PROVISIONAL — in force on the mock
    // bundle, which this run is (lib/auth/personal-texts.ts PERSONAL_TEXTS_STATUS) — so the Market
    // no longer says "once their agreements are final"; it speaks to her about the ID check.
    await expect(page.locator('[data-personal-pending]')).toHaveCount(0)
    await expect(page.locator('main')).not.toContainText(msg(locale, 'market-common', 'personalPending'))
    // She is T0 here (test 4 takes her to T1), and the tier is the FIRST thing a seller's standing is
    // asked (lib/actions/market-seller/rules.ts sellerRefusal), so the header's one sentence says
    // what the ID check unlocks — the personal variant of header.sellTier — and the refusal code
    // rides on it (lib/queries/market/workspace.ts marketPlan; W2b, L-GATE).
    await expect(page.locator('main [data-sell-refusal="tier_required"]')).toBeVisible()
    await speaksToAPerson(page, locale)
    await shot(page, '35-personal-market', locale)
  })

  test('4 · T1 through the screens: details, the statement, the ID', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, email)
    // W4 (B1-R): the details are Settings › Your details, edited in place; the identity check is
    // its verify sheet.
    await page.goto(`/${locale}${settingsHref('company', { edit: 'details' })}`)
    const form = page.locator('[data-personal-profile]')
    await form.getByLabel(exact(msg(locale, 'onboarding', 'profile.personal.legalName'))).fill(PERSONAL.name)
    await form.getByLabel(exact(msg(locale, 'onboarding', 'profile.personal.dob'))).fill('1990-04-12')
    await form.getByLabel(exact(msg(locale, 'onboarding', 'profile.personal.nationality'))).selectOption('TR')
    await form.getByLabel(exact(msg(locale, 'onboarding', 'profile.addressLine1'))).fill('Moda Caddesi 12')
    await form.getByLabel(exact(msg(locale, 'onboarding', 'profile.addressCity'))).fill('İstanbul')
    await form.getByLabel(exact(msg(locale, 'onboarding', 'profile.addressPostal'))).fill('34710')
    await form.getByLabel(exact(msg(locale, 'onboarding', 'profile.personal.residence'))).selectOption('TR')
    await form.getByLabel(exact(msg(locale, 'onboarding', 'profile.personal.taxScheme'))).selectOption('tr_tckn')
    await form.getByLabel(exact(msg(locale, 'onboarding', 'profile.personal.taxId'))).fill(PERSONAL.tckn[locale])
    await form.getByRole('button', { name: msg(locale, 'onboarding', 'shell.saveOnly') }).click()
    await expect(page.locator('[data-personal-profile]')).toHaveCount(0, { timeout: 20_000 })
    await page.goto(`/${locale}${settingsHref('company', { sheet: 'verify' })}`)
    await speaksToAPerson(page, locale)

    // The own-account statement: a legal act, signable now (J29).
    const act = page.locator('[data-legal-act="own_account"]')
    await expect(act.locator('[data-signing-as]')).toHaveText(msg(locale, 'common', 'sign.signingAsSelf').replace('{name}', PERSONAL.name))
    // An unticked press signs nothing and says so at the box.
    await act.getByRole('button', { name: msg(locale, 'onboarding', 'kyb.personal.statementSign') }).click()
    await expect(act.getByRole('alert')).toContainText(msg(locale, 'onboarding', 'kyb.personal.tickFirst'))
    await act.getByTestId('own-account-tick').check()
    await act.getByRole('button', { name: msg(locale, 'onboarding', 'kyb.personal.statementSign') }).click()
    await expect(act.locator('[data-own-account="signed"]')).toBeVisible()

    await page.reload()
    const id = page.locator('[data-personal-kyc]')
    await id.getByLabel(exact(msg(locale, 'onboarding', 'kyb.personal.idKind'))).selectOption('national_id')
    await id.getByLabel(exact(msg(locale, 'onboarding', 'kyb.personal.idCountry'))).selectOption('TR')
    await id.getByLabel(exact(msg(locale, 'onboarding', 'kyb.personal.pep'))).selectOption('no')
    await id.getByRole('button', { name: msg(locale, 'onboarding', 'kyb.personal.submit') }).click()
    await expect(page.locator('[data-personal-kyc="submitted"]')).toBeVisible()
  })

  test('5 · compliance clears T1 on the person case — no grant-holder tick for a person', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    const tenantId = await personalTenantId(email)
    expect(tenantId).toBeTruthy()
    await signInAs(context, STAFF_COMPLIANCE_EMAIL)
    /* Wave 5 (W5-L3): the business check is a sheet over To do; the old record page answers 308. */
    const url = `/${locale}${routes.compliance.sheet('kyb', tenantId as string)}`
    await page.goto(url)
    const s = page.getByRole('dialog')
    const person = s.locator('[data-person-case]')
    await expect(person).toContainText(PERSONAL.name)
    // The tax number is masked to its last four characters.
    await expect(person).toContainText(PERSONAL.tckn[locale].slice(-4))
    await expect(person).not.toContainText(PERSONAL.tckn[locale])
    await expect(s.locator('[data-duplicate-identity]')).toHaveCount(0)
    await expect(s.locator('[data-authority-check]')).toHaveCount(0)
    await expect(s.locator('[data-kyb-decide]')).toBeVisible()
    await s.getByRole('button', { name: msg(locale, 'compliance', 'kyb.approve'), exact: true }).click()
    // The sheet says so, and the record — read again — has the T1 the form grants by default.
    await expect(s.locator('[data-decided] [role="status"]')).toContainText(msg(locale, 'compliance', 'kyb.approvedNotice'), { timeout: 20_000 })
    await page.goto(url)
    await expect(page.getByRole('dialog').locator('[data-kyb-decide]')).toHaveCount(0)
    const currentTier = page.getByRole('dialog').locator('dt', { hasText: exact(msg(locale, 'compliance', 'kyb.field.currentTier')) }).locator('xpath=following-sibling::dd[1]')
    await expect(currentTier.locator('[data-state-chip]')).toHaveAttribute('data-code', 'T1')
  })

  test('6 · the chart draws for her: a verified customer (D1)', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, email)
    await page.goto(`/${locale}/series/${SERIES_B}`)
    const chart = page.locator('section[data-chart="price"]')
    await expect(chart.locator('svg[role="img"]').first()).toBeVisible()
    await expect(page.locator('[data-chart-access]')).toHaveCount(0)
  })
})
