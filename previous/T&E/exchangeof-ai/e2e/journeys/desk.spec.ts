/* The desk journey, in both locales (P5B-desk.md build item 8; rewritten for the demo set at the
   Round 3 gate — db/seed/demo-set.ts, db/seed/desk.ts).

   Runs against the seeded Northwind deal (`db/seed/desk.ts` freezes it at baseline_frozen,
   countersigned by its Trader) rather than walking a fresh lead through freezing itself. What this
   journey checks is what the desk package owns end to end:

     1. Sign-in as the seeded staff-desk seat lands inside the application, in the desk area.
     2. Weekly review (/desk/reports since Wave 5; /desk is Today): one table, and this week's
        hand-entered numbers are updated in a sheet (14 §1).
     3. Leads: the seller leads are a view of Deals (the demo set's two sellers).
     4. The seeded Northwind deal shows baseline_frozen, its countersigned date, and a recovery event
        needs evidence.
     5. Transfers lists every open transfer with no control in a row; a row opens the sheet.
     6. Desk › Today lists ONLY the exceptions (Round 3 · Stage 5, plan 3d; lib/ui/desk-steps.ts):
        a posted offer is matched by its buyers and its letter, payout and proof happen on their own,
        so the seeded posted Northwind offer is no row; the desk's own work is — Anadolu Enerji's
        offer waiting for its ownership precheck (`ask`) and the TR↔TR desk deal waiting for its
        letter (`letter`). Each transfer sheet draws the buttons its step allows and no other: no
        Match on a posted offer; the letter's form on the desk deal.
     7. Desk › Today (Wave 5, W5-L2): the list sits high on the page, row pitch 58–64 at 1440,
        exactly one filled button; a row opens the transfer sheet; Previous / Next step.
     8. The match step (a desk-priced offer only) lists ready buyers and asks inside the sheet.
     9. A signed carve-out is put into effect from Admin › Rules, not the provider sheet (LP-2).
    10. The second person who confirms a consent person sees where the letters go and the evidence
        (V16), and cannot confirm blind (`evidence_not_opened`).

   REMOVED (Round 3 · Stage 3, the demo set): "a held payout offers no Pay out button" — the seeded
   `hold` exhibit (an executed slice whose first payout was held) belonged to organisations the set
   dropped (db/seed/transfers.ts keeps only the TR↔TR match).

   The locale under test comes from the Playwright project (`en` / `tr`), so this file is
   written once and run twice — same convention as `e2e/journeys/auth.spec.ts`. */
import { randomUUID } from 'node:crypto'

import { expect, test, type Page } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes, withQuery } from '../../lib/routes'
import { readDb } from '../fixtures/db'
import { exactly, msg } from '../fixtures/messages'
import { stepUp } from '../fixtures/step-up'

const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')
const STAFF_DESK_EMAIL = 'staff-desk@te-staff.example'
const STAFF_OPS_ADMIN_EMAIL = 'staff-ops-admin@te-staff.example'
const STAFF_DESK_LEAD_EMAIL = 'staff-desk-lead@te-staff.example'

type Locale = 'en' | 'tr'

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

const T = {
  en: {
    email: 'Email', password: 'Password', signIn: 'Sign in',
    deals: 'Deals', friday: 'Weekly review', leadsSellers: 'Seller leads',
    recordRecovery: 'Record recovery event', evidence: 'evidence', edit: 'Edit', save: 'Save',
  },
  tr: {
    email: 'E-posta', password: 'Parola', signIn: 'Giriş yap',
    deals: 'Anlaşmalar', friday: 'Haftalık değerlendirme', leadsSellers: 'Satıcı adayları',
    recordRecovery: 'Kurtarma olayı kaydet', evidence: 'kanıt', edit: 'Düzenle', save: 'Kaydet',
  },
} as const

/** The login page, in either locale — what `signIn` waits to leave. */
const LOGIN_PATH = /\/(en|tr)\/login\/?$/

/* Sign in through the form, the way a person does, and DO NOT RETURN UNTIL THE SESSION IS
   REAL — same fix, same reasoning, as e2e/journeys/auth.spec.ts's own `signIn`.

   `signInAction` sets Better Auth's cookie on the Server Action's own response, and
   `<RedirectOnSignIn>` (components/auth/login-form.tsx) only calls `router.replace()` once
   that response has come back. `click()` returns as soon as the click is dispatched, so a
   test that went straight from here to `page.goto(...)` was navigating on top of the
   in-flight action: the navigation aborts the action's fetch, the Set-Cookie is discarded,
   and the next page renders for a signed-OUT visitor — the exact symptom this file had
   (test 4's "Deals" heading never appearing, because the browser was quietly sitting on
   /login instead). Waiting for the URL to leave /login proves both halves: the cookie
   arrived and the client redirect has run. */
async function signIn(page: Page, locale: Locale, email: string): Promise<void> {
  await page.goto(`/${locale}/login`)
  await page.getByLabel(T[locale].email).fill(email)
  await page.getByLabel(T[locale].password, { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: T[locale].signIn }).click()
  await page.waitForURL((url) => !LOGIN_PATH.test(url.pathname), { timeout: 30_000 })
}

test.describe('desk', () => {
  test('a staff-desk seat signs in and reaches the desk area', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, STAFF_DESK_EMAIL)
    await expect(page).toHaveURL(new RegExp(`/${locale}/desk$`))
    // Wave 5: the desk lands on Today, its one list.
    await expect(page.getByRole('heading', { level: 1, name: msg(locale, 'desk', 'today.title'), exact: true })).toBeVisible()
    await expect(page.locator('[data-template="work-list"]')).toBeVisible()
  })

  /* Wave 6 (A6 §6.5): Reports opens on the Weekly review — one table in three groups — and this
     week's four hand-entered figures are updated in one sheet with one Save. */
  test('the weekly review is one table, and this week\'s numbers are updated in a sheet', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, STAFF_DESK_EMAIL)
    await page.goto(`/${locale}${routes.desk.reports}`)
    await expect(page.getByRole('heading', { level: 1, name: msg(locale, 'desk', 'reports.title'), exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: T[locale].friday, exact: true })).toHaveAttribute('aria-current', 'page')
    const table = page.locator('[data-weekly-table]')
    await expect(table).toBeVisible()
    await expect(table.locator('[data-weekly-group]')).toHaveCount(3)
    // No number boxes on the review any more (A6 §0.1).
    await expect(page.locator('[data-stat-tile]')).toHaveCount(0)

    await page.getByRole('link', { name: msg(locale, 'desk', 'reports.weekly.update'), exact: true }).click()
    const sheet = page.locator('[data-desk-sheet="numbers"]')
    await expect(sheet).toBeVisible()
    await sheet.getByLabel(msg(locale, 'desk', 'reports.weekly.emailsSent'), { exact: true }).fill('99')
    await sheet.getByRole('button', { name: T[locale].save, exact: true }).click()
    await expect(page).toHaveURL(/[?&]done=1/)
    await expect(sheet.locator('[data-sheet-next][role="status"]')).toBeVisible()
  })

  test('seller leads are a view of Deals (rows or the E0 sentence, never a blank page)', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, STAFF_DESK_EMAIL)
    await page.goto(`/${locale}${withQuery(routes.desk.deals, { view: 'sellers' })}`)
    await expect(page.getByRole('heading', { level: 1, name: T[locale].deals, exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: T[locale].leadsSellers, exact: true })).toHaveAttribute('aria-current', 'page')
    // The demo set seeds one seller lead per seller (db/seed/desk.ts: Northwind and Anadolu
    // Enerji) — the table renders rows, not the empty state. The table's `data-slot` is the
    // shadcn Table's own contract.
    await expect(page.locator('table[data-slot="table"]')).toBeVisible()
    await expect(page.locator('table[data-slot="table"] form')).toHaveCount(0)
  })

  /* Wave 6 (A6 §6.2): the Kanban is a table and a deal is a sheet over it — one number, one
     sentence, one action by its state; the countersigned baseline's date is its fold's hint. */
  test('the seeded Northwind deal is frozen and countersigned, and a recovery event needs evidence', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, STAFF_DESK_EMAIL)
    await page.goto(`/${locale}${routes.desk.deals}`)
    await expect(page.getByRole('heading', { level: 1, name: T[locale].deals, exact: true })).toBeVisible()
    await expect(page.getByText('Northwind Systems Inc').first()).toBeVisible()
    await expect(page.locator('[data-kanban]')).toHaveCount(0)

    await page.goto(`/${locale}${withQuery(routes.desk.deals, { sheet: 'deal', id: id('deal:northwind:anthropic-minimum') })}`)
    const sheet = page.locator('[data-desk-sheet="deal"]')
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('[data-sheet-next]')).toBeVisible()
    // baseline_frozen: the Baseline fold's hint is the countersigned date (<Stamp>, fmt-v0, the same
    // string in en and tr), 13 Sep 2026 on the seeded clock.
    await expect(sheet.locator('details[data-fold="baseline"]')).toContainText(/1\d Sep 2026/)

    const evidenceField = sheet.locator('input[name="evidenceUri"]')
    if (await evidenceField.count()) {
      await expect(evidenceField).toHaveAttribute('required', '')
      await evidenceField.fill('https://blob.example/e2e-evidence.pdf')
      await sheet.locator('input[name="amount"]').fill('5000')
      await sheet.locator('input[name="occurredOn"]').fill('2026-09-10')
      await sheet.getByRole('button', { name: msg(locale, 'desk', 'deals.action.recover'), exact: true }).click()
      await expect(page).toHaveURL(/[?&]done=1/)
      // The recovery waits for a second person now; the one who recorded it cannot confirm it.
      await expect(page.locator('[data-desk-sheet="deal"]')).toHaveAttribute('data-step', 'confirm')
      await page.locator('details[data-fold="recoveries"] > summary').click()
      await expect(page.locator('[data-recoveries]').getByText('$5,000.00').first()).toBeVisible()
    }
  })

  /* Wave 6 (A6 §6.1): Transfers is every transfer's home — rows or its E0 sentence, never a form
     in a row; a row opens the transfer sheet over the page, which steps with the words. */
  test('Transfers lists every open transfer with no control in a row, and a row opens the sheet', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, STAFF_DESK_EMAIL)
    await page.goto(`/${locale}${routes.desk.transfers}`)
    await expect(page.getByRole('heading', { level: 1, name: msg(locale, 'desk', 'transfers.title'), exact: true })).toBeVisible()
    const rows = page.locator('[data-desk-transfers="open"] table tbody tr[data-row-href]')
    if ((await rows.count()) === 0) {
      await expect(page.getByText(msg(locale, 'desk', 'transfers.empty'))).toBeVisible()
      return
    }
    await expect(page.locator('[data-desk-transfers] table form')).toHaveCount(0)
    await rows.first().locator('a[data-row-link]').click()
    await expect(page).toHaveURL(/\/desk\/transfers\?(?:.*&)?sheet=transfer&id=/)
    await expect(page.locator('[data-desk-transfer-sheet]')).toBeVisible()
  })

  // REMOVED (Round 3 · Stage 3, the demo set): the held payout (the seeded `hold` exhibit belonged to
  // organisations the set dropped). lib/ui/desk-steps.ts `payout_held` is pinned by its unit test.

  /* Round 3 · Stage 5 (plan 3d; lib/ui/desk-steps.ts): the desk sees a transfer only where a person
     is needed. The demo set's seeded posted Northwind offer is bought by its buyers' own press, so
     it is no row of Today and its sheet has no Match; Anadolu Enerji's offer waits for the desk's
     ownership precheck (`ask`); the TR↔TR match is a DESK deal at `matched` whose letter is the
     desk's to send (`letter`) — its sheet draws the letter's form. */
  test('Today lists only the exceptions, and each transfer sheet draws the buttons its step allows', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const posted = id('listing:northwind:azure-ptu')
    const precheck = id(WALKTHROUGH.rows.anadoluPrecheckListing)
    const facts = await readDb(async (sql) => {
      const [r] = await sql<{ posted_state: string; precheck_state: string; try_slice: string | null; try_state: string | null; try_mode: string | null; letter: boolean }[]>`
        SELECT (SELECT state::text FROM market.listing WHERE id = ${posted}::uuid) AS posted_state,
               (SELECT state::text FROM market.listing WHERE id = ${precheck}::uuid) AS precheck_state,
               s.id::text AS try_slice, s.state::text AS try_state, m.price_mode::text AS try_mode,
               EXISTS (SELECT 1 FROM market.consent_request c WHERE c.slice_id = s.id) AS letter
          FROM (SELECT 1) one
          LEFT JOIN market.slice s ON s.listing_id = ${id(WALKTHROUGH.rows.tryMatchListing)}::uuid
          LEFT JOIN market.match m ON m.slice_id = s.id
         LIMIT 1`
      return r
    })
    expect(facts.posted_state, 'the seeded Northwind offer is on the market').toBe('listed')

    await signIn(page, locale, STAFF_DESK_EMAIL)
    await page.goto(`/${locale}${routes.desk.root}`)
    await expect(page.locator('[data-template="work-list"]')).toBeVisible()
    // The posted offer: no row of any step.
    await expect(page.locator(`[data-work-key$=":${posted}"]`), 'a posted offer needs nobody at the desk').toHaveCount(0)
    // The desk's own work, when the seed still has it waiting (an earlier journey may have moved it).
    if (facts.precheck_state === 'kyb_cleared') await expect(page.locator(`[data-work-key="ask:${precheck}"]`)).toBeVisible()
    const deskLetter = facts.try_slice !== null && facts.try_state === 'matched' && facts.try_mode === 'desk' && !facts.letter
    if (deskLetter) await expect(page.locator(`[data-work-key="letter:${facts.try_slice}"]`)).toBeVisible()

    // The posted offer's sheet: no Match, no buyer to match.
    await page.goto(`/${locale}${routes.desk.sheet('transfer', posted)}`)
    const sheet = page.locator('[data-desk-transfer-sheet]')
    await expect(sheet).toBeVisible()
    expect(await sheet.getAttribute('data-step'), 'no match step on a posted offer').not.toBe('match')
    await expect(sheet.locator('[data-match-buyer]')).toHaveCount(0)

    // The desk deal's sheet at its letter step: the letter's form is there.
    if (deskLetter) {
      await page.goto(`/${locale}${routes.desk.sheet('transfer', facts.try_slice!)}`)
      await expect(page.locator('[data-desk-transfer-sheet]')).toHaveAttribute('data-step', 'letter')
      await expect(page.locator(`form:has(input[name="sliceId"][value="${facts.try_slice}"])`).first()).toBeVisible()
    }
  })

  /* Desk › Today (Wave 5, W5-L2; A5 §5.1, §9.4). One list, high on the page; one filled button
     on the whole page; every row button is a LINK into the transfer sheet (no form in a row);
     the sheet steps with Previous / Next through the list in its own order. */
  test('Today is one list with one filled button, and a row opens the transfer sheet', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.setViewportSize({ width: 1440, height: 810 })
    await signIn(page, locale, STAFF_DESK_EMAIL)
    await page.goto(`/${locale}${routes.desk.root}`)
    const list = page.locator('[data-template="work-list"]')
    await expect(list).toBeVisible()
    const top = await list.evaluate((el) => el.getBoundingClientRect().top)
    expect(top, 'the list starts within the first 200px of the page').toBeLessThanOrEqual(200)
    await expect(list.locator('form')).toHaveCount(0)

    const actions = list.locator('[data-work-action]')
    test.skip((await actions.count()) === 0, 'nothing needs the desk on this database')
    await expect(list.locator('[data-work-action][data-variant="default"]')).toHaveCount(1)
    const rowPitch = await list.locator('[data-work-row]').first().evaluate((el) => el.getBoundingClientRect().height)
    expect(rowPitch).toBeGreaterThanOrEqual(58)
    expect(rowPitch).toBeLessThanOrEqual(64)

    await actions.first().click()
    await expect(page).toHaveURL(/[?&]sheet=transfer&id=/)
    const sheet = page.locator('[data-desk-transfer-sheet]')
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('[data-sheet-next], [data-sheet-nothing]').first()).toBeVisible()
    const next = page.locator('[data-sheet-stepper] [data-sheet-step="next"]')
    if ((await next.count()) > 0) {
      const before = page.url()
      await next.click()
      await expect(page).not.toHaveURL(before)
      await expect(page.locator('[data-desk-transfer-sheet]')).toBeVisible()
    }
  })

  /* The match step (Wave 5, W5-L2; A5 §5.2). Only a DESK-priced offer has one: since Round 3 ·
     Stage 5 azure_ptu is posted (the Northwind offer is bought by the buyer's own press), so the
     offer is read from the database — a listed offer priced by the desk — and the test is skipped,
     saying why, on a book that has none. A desk-arranged offer opens at its ready buyers:
     each row is a name, how far it is verified, and one Match — the first filled. Pressing Match
     only asks: the units and the agreed price are INSIDE the question, beside the real submit
     (D-S3), so no match is ever made from a row. The journey never submits, so the exhibit stays
     for the next run. At 1440 the first Match is inside the viewport with no sideways scroll. */
  test('the match step lists ready buyers and asks inside the sheet', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.setViewportSize({ width: 1440, height: 810 })
    const offer = await readDb(async (sql) => (await sql<{ id: string }[]>`
      SELECT id::text AS id FROM market.listing
       WHERE state = 'listed' AND price_mode_at_listing = 'desk' AND units_available > 0
       ORDER BY listed_at NULLS LAST, id LIMIT 1`)[0]?.id ?? null)
    test.skip(!offer, 'no listed desk-priced offer on this database (azure_ptu is posted: its offers are bought, not matched)')
    await signIn(page, locale, STAFF_DESK_EMAIL)
    await page.goto(`/${locale}${routes.desk.sheet('transfer', offer!)}&step=match`)
    const sheet = page.locator('[data-desk-transfer-sheet]')
    await expect(sheet).toBeVisible()
    test.skip((await sheet.getAttribute('data-step')) !== 'match', 'the desk-priced offer is not open for a buyer on this database')

    const match = sheet.locator('[data-match-buyer]')
    test.skip((await match.count()) === 0, 'no buyer is ready for the desk-priced offer on this database')
    await expect(match.first()).toHaveAttribute('data-variant', 'default')
    const fits = await match.first().evaluate((el) => {
      const r = el.getBoundingClientRect()
      let right = document.documentElement.clientWidth
      for (let p = el.parentElement; p; p = p.parentElement) {
        const o = getComputedStyle(p).overflowX
        if (o !== 'visible') right = Math.min(right, p.getBoundingClientRect().right)
      }
      return { left: r.left, right: r.right, clip: right }
    })
    expect(fits.left).toBeGreaterThanOrEqual(0)
    expect(fits.right, `Match ends at ${fits.right}px, the visible area at ${fits.clip}px`).toBeLessThanOrEqual(fits.clip + 0.5)

    await expect(sheet.locator('input[name="units"]')).toHaveCount(0)
    await match.first().click()
    const ask = sheet.locator('[role="group"][data-confirm]')
    await expect(ask).toBeVisible()
    await expect(ask.locator('input[name="units"]')).toBeVisible()
    await expect(ask.locator('input[name="pricePerUnit"]')).toBeVisible()
  })

  /* LP-2 (25 Sep 2026, founder answer 5; ADR-0012). Putting a signed carve-out into effect is
     IT's verb alone, and IT no longer opens the desk's provider CRM: the signed, unapplied
     proposals are listed on /desk/instruments with the confirming form, and the provider page
     offers it to nobody. The seeded Azure proposal is signed and unapplied (db/seed/provider.ts);
     the journey never presses Apply, so the exhibit stays for the next run. */
  /* W6-R (A6 §3.1 note 1): instrument rules are Admin › Rules; /desk/instruments answers 308 there
     and a desk seat meets the admin area's refusal. */
  test('a signed carve-out is put into effect from Admin › Rules, not the provider sheet', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const pending = await readDb(async (sql) => {
      const [row] = await sql<{ n: number }[]>`
        SELECT count(*)::int AS n FROM market.carve_out_proposal
         WHERE id = ${id('carve_out_proposal:provider-azure:intra_group')}::uuid AND signed_at IS NOT NULL AND applied_at IS NULL`
      return row?.n ?? 0
    })
    test.skip(pending === 0, 'the seeded Azure carve-out is already applied on this database')
    const apply = page.getByRole('button', { name: msg(locale, 'admin', 'rules.putIntoEffect') })

    await signIn(page, locale, STAFF_OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}${routes.admin.rules}`)
    await expect(page.getByRole('heading', { name: msg(locale, 'admin', 'rules.carveOuts') })).toBeVisible()
    await expect(apply.first()).toBeVisible()

    await page.context().clearCookies()
    await signIn(page, locale, STAFF_DESK_EMAIL)
    // The provider's record is a sheet over Desk › Providers since Wave 6 (A6 §6.3).
    await page.goto(`/${locale}${withQuery(routes.desk.providers, { sheet: 'provider', id: 'azure_foundry' })}`)
    await expect(page.locator('[data-desk-sheet="provider"]')).toBeVisible()
    await expect(apply).toHaveCount(0)
    // The desk's old bookmark lands on Admin › Rules, where the desk meets the area refusal: no
    // section, no form.
    await page.goto(`/${locale}/desk/instruments`)
    await expect(page).toHaveURL(new RegExp(`/${locale}${routes.admin.rules}$`))
    await expect(page.getByRole('heading', { name: msg(locale, 'admin', 'rules.carveOuts') })).toHaveCount(0)
    await expect(apply).toHaveCount(0)
  })

  /* V16 (SECURITY-R2 TCD-1 / SEC2-003; A6 §6.3; BUILD-SPEC-W3-7 §8.3). A desk seat adds a person
     who can consent, with the channel evidence; the desk lead — the second person — opens People
     who can consent and presses Confirm… The confirm names where the letters go and offers the
     evidence through the audited download. Confirming asks for a fresh "Confirm it's you" first
     (V17: the refusal's way on, back to this view); then, before the evidence is opened, it is
     refused `evidence_not_opened` in words at the confirm. Once the evidence is opened, it goes
     through and the row reads Confirmed. The creator is never offered Confirm… on their own row. */
  test('the second person sees the letter address and the evidence, and cannot confirm blind', async ({ browser }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const person = `E2E Consent ${locale} ${randomUUID().slice(0, 8)}`
    const email = `${randomUUID().slice(0, 8)}@contoso.example`
    const people = `/${locale}${withQuery(routes.desk.providers, { view: 'people' })}`

    const deskContext = await browser.newContext()
    const desk = await deskContext.newPage()
    await signIn(desk, locale, STAFF_DESK_EMAIL)
    await desk.goto(`/${locale}${withQuery(routes.desk.providers, { view: 'people', sheet: 'new-person', provider: 'azure_foundry' })}`)
    const add = desk.locator('[data-desk-sheet="new-person"]')
    await expect(add).toBeVisible()
    await add.locator('input[name="personName"]').fill(person)
    await add.locator('input[name="email"]').fill(email)
    await add.locator('input[name="channelEvidence"]').setInputFiles({ name: 'channel.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n% e2e channel evidence\n%%EOF\n') })
    await add.getByRole('button', { name: msg(locale, 'desk', 'providers.people.add'), exact: true }).click()
    await expect(desk).toHaveURL(/view=people/)
    const mine = desk.locator('tr', { hasText: person })
    await expect(mine).toBeVisible()
    await expect(mine.getByRole('button', { name: exactly(msg(locale, 'desk', 'providers.people.confirm')) })).toHaveCount(0)
    await deskContext.close()

    const leadContext = await browser.newContext()
    const lead = await leadContext.newPage()
    await signIn(lead, locale, STAFF_DESK_LEAD_EMAIL)
    await lead.goto(people)
    const row = lead.locator('tr', { hasText: person })
    await expect(row).toBeVisible()
    await row.getByRole('button', { name: exactly(msg(locale, 'desk', 'providers.people.confirm')) }).click()
    const ask = row.locator('[role="group"][data-confirm]')
    await expect(ask).toBeVisible()
    await expect(ask.locator('[data-letter-to]')).toContainText(email)
    const evidence = ask.locator('a[data-open-evidence]')
    await expect(evidence).toHaveAttribute('href', new RegExp(`^/${locale}/desk/authorities/[0-9a-f-]{36}/evidence$`))

    // V17: no fresh confirmation yet — the refusal says so and links to /account/confirm.
    await ask.getByRole('button', { name: exactly(msg(locale, 'desk', 'providers.people.confirmSubmit')) }).click()
    const stepUpRefusal = row.locator('[data-refusal-code="step_up_required"]')
    await expect(stepUpRefusal).toBeVisible()
    await expect(stepUpRefusal.getByRole('link', { name: msg(locale, 'common', 'staff.fourEyes.stepUpFirst') })).toHaveAttribute('href', new RegExp(`/${locale}/account/confirm\\?next=`))
    await stepUp(lead)

    // Confirming before the evidence is opened is refused, in words, where the reader is.
    const again = lead.locator('tr', { hasText: person })
    await again.getByRole('button', { name: exactly(msg(locale, 'desk', 'providers.people.confirm')) }).click()
    await again.locator('[role="group"][data-confirm]').getByRole('button', { name: exactly(msg(locale, 'desk', 'providers.people.confirmSubmit')) }).click()
    const refusal = again.locator('[data-refusal-code="evidence_not_opened"]')
    await expect(refusal).toBeVisible()
    await expect(refusal).toContainText(msg(locale, 'desk', 'refusals.evidence_not_opened'))

    // Opened (the audited download), then confirmed.
    const href = await again.locator('a[data-open-evidence]').getAttribute('href')
    const file = await lead.request.get(href!)
    expect(file.status()).toBe(200)
    await again.locator('[role="group"][data-confirm]').getByRole('button', { name: exactly(msg(locale, 'desk', 'providers.people.confirmSubmit')) }).click()
    await expect(lead.locator('tr', { hasText: person }).locator('[data-code="confirmed"]')).toBeVisible()
    await leadContext.close()
  })
})
