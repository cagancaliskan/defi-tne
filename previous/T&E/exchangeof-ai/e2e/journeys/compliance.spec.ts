/* The compliance journey, in both locales (P5-H build item 6; rewritten for the demo set at the
   Round 3 gate — db/seed/demo-set.ts, db/seed/compliance.ts).

   What the demo set gives compliance, and what this file does with it:
     · the one pending waitlist applicant (Rosalind Beck, Cartwright Analytics — no organisation
       yet): the officer proves the domain and approves her in her sheet (SEC-040);
     · Northwind's owner's payout-destination change — and a new one the owner asks for here — a
       second person approves and applies exactly that; the change re-opens Northwind's company
       check, which the officer then clears in its sheet;
     · a halt the head of compliance starts (the demo set has none in force): one person asks to
       restore it, a second RETURNS the request with a reason (0912), it is asked again, and the
       second person approves and applies it in one press (W5-14);
     · Northwind's sanctions near-miss: its sheet asks for a written disposition and no finding
       (only a hit asks whether it is a match — SEC-008); nothing is posted;
     · the terms check (Round 3 · Stage 5, 0209): its sheet lists only the terms a transfer reads
       (`SELL_TERMS`), on a one-person company this file makes and removes
       (e2e/fixtures/one-person.ts);
     · /contact messages are the desk's (Desk › Deals › Enquiries, Stage 6): a message sent here
       is no row of compliance's To do.

   REMOVED (Round 3 · Stage 3, the demo set): releasing the attested amber hold, the seeded CB4 and
   seller halts, the pending KYB of a dropped buyer and the open sanctions HIT — every one was an
   exhibit of an organisation the set dropped. The halts and the company check are made live here.

   Four-eyes flows need a SECOND, distinct signer — the head of compliance (the gate scenario's
   coverage seat, SEED_SCENARIO=gate), never the seat that made the request.

   EVERY DECISION HERE IS ONE-SHOT, and the `en` and `tr` projects run this file twice against ONE
   database, so it resets the gate scenario around itself, exactly as full-lifecycle.spec.ts does.

   A COMPLIANCE DECISION IS NOT A CLIENT-SIDE ECHO: each test asserts the decision itself (08
   §2.1/§2.4/§6/§11) — the row changed — in the page and in the database.

   SECURITY-R1 (25 Sep 2026): every four-eyes approve and every apply needs a fresh "Confirm it's
   you" (SEC-011), and so does the owner's payout-change request: each is taken with
   `stepUp(page)` (e2e/fixtures/step-up.ts) from the page the act is on, right before it.

   WAVE 5 (W5-L3): every decision is ONE SHEET per item over Compliance › To do
   (`/compliance?sheet=<kind>&id=`); the queue pages keep only link rows and their history. */
import { expect, test, type Locator, type Page } from '@playwright/test'

import 'dotenv/config'
import postgres from 'postgres'

import { id } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { SELL_TERMS } from '../../domain/register/terms'
import { routes } from '../../lib/routes'
import { signInAs } from '../fixtures/auth'
import { auditRowsAfter, auditHighWater, readDb, resetWalkthroughDatabase } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { exactly, msg, type Locale } from '../fixtures/messages'
import { createOnePerson, removeOnePerson, type OnePerson } from '../fixtures/one-person'
import { stepUp } from '../fixtures/step-up'

const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')
const STAFF_COMPLIANCE_EMAIL = WALKTHROUGH.users.compliance
/** The second person: the head of compliance, the gate scenario's coverage seat (db/seed/demo-set.ts). */
const STAFF_HEAD_COMPLIANCE_EMAIL = 'coverage-head_compliance@te-staff.example'
/** The finance officer (a coverage seat too): reads counts, never names. */
const OFFICER_FIN_EMAIL = 'coverage-officer_fin@te-staff.example'

/** The demo set's one waitlist applicant (db/seed/demo-set.ts WAITLIST_APPLICANT). */
const WAITLIST_ENTRY = id(WALKTHROUGH.rows.waitlistEntry)
const WAITLIST_COMPANY = 'Cartwright Analytics Ltd'
/** The halt this file starts and restores: every payout, all organisations. */
const HALT_SCOPE = 'settlement_run'
const NORTHWIND = id('tenant:northwind')

/** SEC-040's first precondition for approving a waitlist entry: the applicant confirmed their
 *  address. Only the applicant can (a completed password reset stamps it), so the journey sets it
 *  as the cluster superuser — a precondition, never a step under test, undone by the reset. */
async function applicantConfirmedTheirAddress(entryId: string): Promise<void> {
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('compliance.spec: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  try {
    const touched = await sql`
      UPDATE auth."user" u SET email_verified = true FROM core.waitlist_entry w
       WHERE w.id = ${entryId}::uuid AND lower(u.email) = lower(w.email) RETURNING u.id`
    expect(touched.length, 'the waitlist applicant has an account').toBe(1)
  } finally {
    await sql.end({ timeout: 5 })
  }
}

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

/** A compliance message by key — the button names are the copy, never retyped here. */
function c(locale: Locale, path: string): string {
  return msg(locale, 'compliance', path)
}

/** A common message by key (`common.staff.*`: the two-person check, the halt words). */
function cm(locale: Locale, path: string): string {
  return msg(locale, 'common', path)
}

/** The item sheet over To do, by its kind and record. */
function sheetUrl(locale: Locale, kind: string, id: string): string {
  return `/${locale}/compliance?sheet=${kind}&id=${id}`
}

/** The open sheet (the URL-owned dialog), and the status line it draws once decided. */
const sheet = (page: Page) => page.getByRole('dialog')
const decided = (page: Page) => sheet(page).locator('[data-decided] [role="status"]')

const AUTH = {
  en: { email: 'Email', password: 'Password', signIn: 'Sign in', queues: 'Compliance queues' },
  tr: { email: 'E-posta', password: 'Parola', signIn: 'Giriş yap', queues: 'Uyum kuyrukları' },
} as const

/** The login page, in either locale — what `signIn` waits to leave. */
const LOGIN_PATH = /\/(en|tr)\/login\/?$/

/* Sign in through the form, the way a person does, and DO NOT RETURN UNTIL THE SESSION IS
   REAL — same fix, same reasoning, as e2e/journeys/auth.spec.ts's and desk.spec.ts's own
   `signIn`.

   `signInAction` sets Better Auth's cookie on the Server Action's own response, and
   `<RedirectOnSignIn>` (components/auth/login-form.tsx) only calls `router.replace()` once
   that response has come back. `click()` returns as soon as the click is dispatched, so a
   test that went straight from here to `page.goto(...)` (as this file used to) was
   navigating on top of the in-flight action: the navigation aborts the action's fetch, the
   Set-Cookie is discarded, and the next page renders "Sign in with a compliance seat to
   open this area." for a signed-OUT visitor — the exact symptom in
   docs/build/reports/wave3-gates-and-critic.json (every test but the sign-in-only one).
   Waiting for the URL to leave /login proves both halves: the cookie landed and the
   redirect ran. */
async function signIn(page: Page, locale: Locale, email: string): Promise<void> {
  await page.context().clearCookies()
  await page.goto(`/${locale}/login`)
  await page.getByLabel(AUTH[locale].email).fill(email)
  await page.getByLabel(AUTH[locale].password, { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: AUTH[locale].signIn }).click()
  await page.waitForURL((url) => !LOGIN_PATH.test(url.pathname), { timeout: 30_000 })
}

/* Wait for what the DECISION produced, and if it never arrives say what the page said
   instead. A compliance action that refuses renders its banner on the form it was
   submitted from (components/compliance/compliance-form.tsx `<Banner>`), so a bare
   `toBeVisible` timeout hides the one sentence that explains the failure — the refusal
   code and the rule behind it. Same helper, same reason, as provider.spec.ts's
   `expectExecutionConfirmed`. */
async function said(page: Page): Promise<string> {
  const banner = await page
    .locator('[role="alert"]:not(#__next-route-announcer__)')
    .first()
    .innerText({ timeout: 1_000 })
    .catch(() => '')
  return banner ? ` — the page said: ${banner.replace(/\s+/g, ' ').trim()}` : ''
}

async function expectDecision(page: Page, target: Locator, what: string): Promise<void> {
  try {
    await expect(target).toBeVisible({ timeout: 20_000 })
  } catch {
    throw new Error(`${what} (at ${page.url()})${await said(page)}`)
  }
}

isolateJourney(test)

/* The scenario, around this file — see note 1 in the header. `E2E_SKIP_RESET=1` is for
   iterating locally against a database you have just reset yourself; the gate never sets
   it. */
test.beforeAll(async ({}, info) => {
  info.setTimeout(Math.max(info.timeout, 600_000))
  if (!process.env.E2E_SKIP_RESET) resetWalkthroughDatabase()
})
test.afterAll(async ({}, info) => {
  info.setTimeout(Math.max(info.timeout, 600_000))
  if (!process.env.E2E_SKIP_RESET) resetWalkthroughDatabase()
})

test.describe('compliance', () => {
  test.describe.configure({ mode: 'serial' })

  test('a compliance seat lands on To do: one list of link rows, no decision in a row', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, STAFF_COMPLIANCE_EMAIL)
    await page.goto(`/${locale}/compliance`)
    await expect(page.getByRole('heading', { name: c(locale, 'todo.title'), level: 1 })).toBeVisible()
    const list = page.locator('[data-work-list][data-template="work-list"]')
    await expect(list).toBeVisible()
    // A.5 W5-3: every compliance row is a link row — no button, no form inside a row.
    await expect(list.locator('[data-work-row]').first()).toBeVisible()
    await expect(list.locator('[data-work-action]')).toHaveCount(0)
    await expect(list.locator('form')).toHaveCount(0)
    // The demo set's waitlist applicant waits here (db/seed/demo-set.ts WAITLIST_APPLICANT).
    await expect(list.locator(`[data-work-key="waitlist:${WAITLIST_ENTRY}"]`)).toBeVisible()
  })

  /* Round 3 · Stage 6: a /contact message is the desk's (Desk › Deals › Enquiries), never a row of
     compliance's To do. Sent signed out, from a network of its own (front-door.spec.ts's reason). */
  test('a /contact message is not compliance\'s: it is no row of To do', async ({ page, browser }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    // Letters only: a person's name takes letters, spaces and . ' - (domain/identity/names.ts).
    const name = `Compliance Probe ${locale} ${[...Date.now().toString(26)].map((c) => String.fromCharCode(97 + parseInt(c, 26))).join('')}`
    const visitor = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': `198.19.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}` } })
    const door = await visitor.newPage()
    await door.goto(`/${locale}${routes.contact}`)
    await door.locator('#lead-name').fill(name)
    await door.locator('#lead-email').fill(`probe-${locale}-${Date.now().toString(36)}@compliance-probe.example`)
    await door.locator('[data-interest-option="buy"]').click()
    await door.getByRole('button', { name: exactly(msg(locale, 'auth', 'contact.submit')) }).click()
    await expect(door.locator('[data-lead-done]')).toBeVisible({ timeout: 20_000 })
    await visitor.close()
    const lead = await readDb((sql) => sql<{ id: string }[]>`SELECT id::text FROM core.lead WHERE name = ${name}`)
    expect(lead, 'the message was received').toHaveLength(1)

    await signIn(page, locale, STAFF_COMPLIANCE_EMAIL)
    await page.goto(`/${locale}/compliance`)
    const list = page.locator('[data-work-list][data-template="work-list"]')
    await expect(list).toBeVisible()
    await expect(list).not.toContainText(name)
    await expect(list.locator(`[data-work-key$=":${lead[0].id}"]`)).toHaveCount(0)
  })

  test('approve the waitlist applicant in her sheet, once her domain is proved', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    /* SEC-040: Approve refuses `email_unverified` / `domain_unproven`. The address is the
       applicant's to confirm (this journey's precondition, above); the domain is proved HERE, by
       the officer's "Check domain proof", which answers "checked" when it already was. */
    await applicantConfirmedTheirAddress(WAITLIST_ENTRY)
    await signIn(page, locale, STAFF_COMPLIANCE_EMAIL)
    // From To do's row, as a person does: the row IS the link to the sheet.
    await page.goto(`/${locale}/compliance`)
    await page.locator(`[data-work-key="waitlist:${WAITLIST_ENTRY}"]`).click()
    await expect(page).toHaveURL(new RegExp(`sheet=waitlist&id=${WAITLIST_ENTRY}`))
    const s = sheet(page)
    await s.getByRole('button', { name: c(locale, 'waitlist.verifyDomain'), exact: true }).click()
    await expect(s.getByText(exactly(c(locale, 'waitlist.domainChecked')))).toBeVisible({ timeout: 20_000 })
    /* S27d (Round 4 · Part 2 · FIX): the particulars are overrides in a closed "Account details"
       fold under the applicant; the officer opens it to set them. Approve is in the sheet's footer. */
    await s.locator('[data-fold="particulars"] > summary').click()
    await s.getByLabel(c(locale, 'waitlist.field.displayName')).fill(WAITLIST_COMPANY)
    await s.getByLabel(c(locale, 'waitlist.field.jurisdiction'), { exact: true }).first().fill('GB')
    await s.getByLabel(c(locale, 'waitlist.field.taxResidency')).fill('GB')
    await s.getByLabel(c(locale, 'waitlist.field.addressLine1'), { exact: true }).fill('1 Exhibit Way')
    await s.getByLabel(c(locale, 'waitlist.field.addressCity'), { exact: true }).fill('London')
    await s.getByLabel(c(locale, 'waitlist.field.addressPostalCode')).fill('EC1A 1BB')
    await s.getByLabel(c(locale, 'waitlist.field.addressCountry'), { exact: true }).fill('GB')
    await s.getByRole('button', { name: c(locale, 'waitlist.approve'), exact: true }).click()

    await expectDecision(page, decided(page).filter({ hasText: c(locale, 'waitlist.approvedNotice') }), 'the waitlist entry was not approved')
    // The row left the list under the sheet (the sheet never moves on by itself).
    await expect(page.locator(`[data-work-key="waitlist:${WAITLIST_ENTRY}"]`)).toHaveCount(0)
    const entry = await readDb(
      (sql) => sql<{ approved_at: string | null; created_org_id: string | null; tenant_name: string | null }[]>`
        SELECT w.approved_at::text, w.created_org_id::text, t.display_name AS tenant_name
          FROM core.waitlist_entry w LEFT JOIN core.tenant t ON t.id = w.created_org_id
         WHERE w.id = ${WAITLIST_ENTRY}::uuid`,
    )
    expect(entry[0]?.approved_at, 'core.waitlist_entry.approved_at').toBeTruthy()
    expect(entry[0]?.created_org_id, 'the approval created the organisation (ADR-11)').toBeTruthy()
    expect(entry[0]?.tenant_name).toBe(WAITLIST_COMPANY)
  })

  // REMOVED (Round 3 · Stage 3, the demo set): releasing the attested low-price hold — its openai_gc
  // listing belonged to an organisation the set dropped (no `compliance.screen_review` is seeded).

  /* 08 §6, as one journey. The owner asks on Settings › Payments' payout sheet; a compliance
     officer who did not ask reads Was / Now in the change's sheet over To do and approves and
     applies it in one confirmed press (X2, W5-14). A replayed post is refused
     `four_eyes_already_executed` — proven against Postgres in tests/db/four-eyes.test.ts. */
  test('the owner asks for a payout change, and a compliance officer approves and applies exactly that', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const newRef = `acct_northwind_e2e_${locale}`
    const before = await readDb(
      (sql) => sql<{ account_id: string; ref: string; tenant_id: string }[]>`
        SELECT a.id::text AS account_id, a.processor_external_account_ref AS ref, a.tenant_id::text AS tenant_id
          FROM compliance.trusted_payout_account a
         WHERE a.tenant_id = ${NORTHWIND}::uuid AND a.active LIMIT 1`,
    )
    const account = before[0]
    expect(account, 'Northwind has an active trusted account').toBeTruthy()

    await signIn(page, locale, WALKTHROUGH.users.northwindOwner)
    await page.goto(`/${locale}/settings?section=payments&sheet=payout`)
    await stepUp(page)
    await page.getByLabel(msg(locale, 'onboarding', 'payout.reference'), { exact: true }).fill(newRef)
    await page.getByRole('button', { name: msg(locale, 'settings', 'payments.sendForApproval'), exact: true }).click()
    await expectDecision(page, page.getByText(msg(locale, 'register', 'results.payout_change_requested')), 'the owner could not request the payout change')
    const asked = await readDb(
      (sql) => sql<{ id: string; requested_by_owner: boolean; payload: { processor_ref: string; from_ref: string; supersedes: string[] } }[]>`
        SELECT f.id::text AS id, (u.email = ${WALKTHROUGH.users.northwindOwner}) AS requested_by_owner, f.payload
          FROM ops.four_eyes_action f JOIN auth."user" u ON u.id = f.requested_by
         WHERE f.subject_ref = ${`payout_account:${account.account_id}`} AND f.payload ->> 'processor_ref' = ${newRef}`,
    )
    expect(asked[0]?.requested_by_owner, 'the request is the owner’s').toBe(true)
    expect(asked[0]?.payload.from_ref, 'the request names the reference it replaces').toBe(account.ref)

    await signIn(page, locale, STAFF_HEAD_COMPLIANCE_EMAIL)
    await page.goto(sheetUrl(locale, 'payouts', asked[0].id))
    await stepUp(page)
    const s = sheet(page)
    // Was and Now are two rows, each the reference's last four characters, never the whole value.
    await expect(s.locator('[data-payout-from]')).toContainText(`…${account.ref.slice(-4)}`)
    await expect(s.locator('[data-payout-to]')).toContainText(`…${newRef.slice(-4)}`)
    await expect(s.locator('[data-payout-to]')).not.toContainText(newRef)
    await expect(s.locator('[data-four-eyes-step-up]')).toHaveText(cm(locale, 'staff.fourEyes.stepUp'))
    await s.getByRole('button', { name: cm(locale, 'staff.fourEyes.approveApply'), exact: true }).click()
    await s
      .getByRole('group', { name: cm(locale, 'staff.fourEyes.applyTitle') })
      .getByRole('button', { name: cm(locale, 'staff.fourEyes.approveApply'), exact: true })
      .click()
    await expectDecision(page, decided(page), 'the payout change was not applied')

    const after = await readDb(
      (sql) => sql<{ ref: string; change_four_eyes_id: string | null; approved_by: string | null; requested_by: string; executed_at: string | null; rekyb: number }[]>`
        SELECT a.processor_external_account_ref AS ref, a.change_four_eyes_id::text AS change_four_eyes_id,
               f.approved_by::text AS approved_by, f.requested_by::text AS requested_by, f.executed_at::text AS executed_at,
               (SELECT count(*)::int FROM compliance.kyb_check k WHERE k.tenant_id = a.tenant_id AND k.event_trigger = 'payout_destination_change') AS rekyb
          FROM compliance.trusted_payout_account a JOIN ops.four_eyes_action f ON f.id = ${asked[0].id}::uuid
         WHERE a.id = ${account.account_id}::uuid`,
    )
    expect(after[0]?.ref, 'the account moved to exactly the requested reference').toBe(newRef)
    expect(after[0]?.change_four_eyes_id, 'bound to the request').toBe(asked[0].id)
    expect(after[0]?.executed_at, 'ops.four_eyes_action.executed_at').toBeTruthy()
    expect(after[0]?.approved_by, 'the second signer is a DIFFERENT person (08 §6)').not.toBe(after[0]?.requested_by)
    expect(after[0]?.rekyb, 'the change re-opened KYB').toBeGreaterThan(0)
  })

  /* The company check the payout change re-opened (the test above): Northwind's, pending. The
     demo set seeds no pending check (every organisation is cleared), so this is the live one. */
  test('clear the company check the payout change re-opened, in its sheet, so the queue closes', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const pending = await readDb(
      (sql) => sql<{ tenant_id: string }[]>`
        SELECT k.tenant_id::text AS tenant_id FROM compliance.kyb_check k
         WHERE k.status = 'pending' AND k.tenant_id = ${NORTHWIND}::uuid ORDER BY k.created_at LIMIT 1`,
    )
    expect(pending[0], 'the payout change re-opened Northwind\'s company check (the test before)').toBeTruthy()
    await signIn(page, locale, STAFF_COMPLIANCE_EMAIL)
    await page.goto(sheetUrl(locale, 'kyb', pending[0].tenant_id))
    const s = sheet(page)
    await expect(s.locator('[data-sheet-next]')).toHaveText(c(locale, 'todo.next.kyb'))
    // SEC-041: the bank facts are the applicant's, shown and not typed — the form posts neither.
    await expect(s.locator('[data-bank-facts]')).toBeVisible()
    await expect(s.locator('input[name="bankAccountInOwnName"], input[name="bankJurisdiction"]')).toHaveCount(0)
    // J41: the one tick, drawn only when a holder needs confirming.
    const authority = s.locator('[data-authority-check]')
    if ((await authority.count()) > 0) await authority.getByRole('checkbox').check()
    await s.getByRole('button', { name: c(locale, 'kyb.approve'), exact: true }).click()
    await expectDecision(page, decided(page).filter({ hasText: c(locale, 'kyb.approvedNotice') }), 'the KYB check is still pending after Approve')

    const after = await readDb(
      (sql) => sql<{ pending: number }[]>`SELECT count(*)::int AS pending FROM compliance.kyb_check WHERE tenant_id = ${pending[0].tenant_id}::uuid AND status = 'pending'`,
    )
    expect(after[0]?.pending, 'no check of this organisation is pending any more').toBe(0)
    await page.goto(`/${locale}/compliance`)
    await expect(page.locator(`[data-work-key="kyb:${pending[0].tenant_id}"]`)).toHaveCount(0)
  })

  /* A halt, live: the head of compliance stops every payout (halt.spec.ts walks the sheet itself).
     Restoring is four-eyes (08 §11): one person asks, with a reason; a second may RETURN the request
     with a reason (0912, W5-13, Q9) — the halt stays and the subject is free again — or approve and
     apply it in ONE press (W5-14). Neither approver is the payouts' revenue owner. */
  test('a halt restore: asked, returned with a reason, asked again, then approved and applied by a second person', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, STAFF_HEAD_COMPLIANCE_EMAIL)
    await page.goto(`/${locale}${routes.compliance.haltNew()}`)
    const h = sheet(page)
    await expect(h.locator('[data-halt-new]')).toBeVisible()
    await h.getByLabel(cm(locale, 'staff.halt.scope.settlement_run'), { exact: true }).check()
    await h.getByLabel(cm(locale, 'staff.halt.why'), { exact: true }).fill('The processor sent a notice (compliance journey).')
    await h.locator('[data-halt-now]').click()
    const confirm = h.getByRole('group', { name: cm(locale, 'staff.halt.confirmTitle').replace('{scope}', cm(locale, 'staff.halt.scope.settlement_run')) })
    await confirm.getByRole('button', { name: cm(locale, 'staff.halt.submit'), exact: true }).click()
    let haltId = ''
    await expect
      .poll(async () => (haltId = (await readDb((sql) => sql<{ id: string }[]>`
        SELECT id::text FROM ops.halt WHERE scope = ${HALT_SCOPE} AND restored_at IS NULL ORDER BY halted_at DESC LIMIT 1`))[0]?.id ?? ''), { timeout: 20_000, message: 'the halt is in force' })
      .not.toBe('')
    const url = `/${locale}${routes.compliance.haltSheet(haltId)}`

    const ask = async (reason: string) => {
      await signIn(page, locale, STAFF_COMPLIANCE_EMAIL)
      await page.goto(url)
      const s = sheet(page)
      await s.getByRole('button', { name: c(locale, 'todo.outcome.askRestore'), exact: true }).click()
      await s.getByLabel(cm(locale, 'staff.fourEyes.reason')).fill(reason)
      await s.getByRole('group').getByRole('button', { name: c(locale, 'todo.outcome.askRestore'), exact: true }).click()
      await expectDecision(page, decided(page).filter({ hasText: c(locale, 'halts.requestedNotice') }), 'the restore request was not recorded')
    }

    // 1 · asked, and RETURNED by the second person with a reason: the halt stays.
    await ask('Asked in error.')
    // The requester is told who can approve, and is offered no button (08 §6).
    await page.goto(url)
    await expect(sheet(page).locator('[data-four-eyes="requester"] [data-four-eyes-waits]')).toBeVisible()
    await expect(sheet(page).getByRole('button', { name: cm(locale, 'staff.fourEyes.approveApply'), exact: true })).toHaveCount(0)

    await signIn(page, locale, STAFF_HEAD_COMPLIANCE_EMAIL)
    await page.goto(url)
    const r = sheet(page)
    await r.getByRole('button', { name: cm(locale, 'staff.fourEyes.return'), exact: true }).click()
    const box = r.getByRole('group', { name: cm(locale, 'staff.fourEyes.returnTitle') })
    await box.getByLabel(cm(locale, 'staff.fourEyes.reason')).fill('The processor has not withdrawn its notice yet.')
    await box.getByRole('button', { name: cm(locale, 'staff.fourEyes.returnSubmit'), exact: true }).click()
    await expectDecision(page, decided(page).filter({ hasText: cm(locale, 'staff.fourEyes.returned') }), 'the request was not returned')
    const returned = await readDb(
      (sql) => sql<{ returned_at: string | null; return_reason: string | null; restored_at: string | null }[]>`
        SELECT f.returned_at::text, f.return_reason, h.restored_at::text
          FROM ops.four_eyes_action f JOIN ops.halt h ON 'halt:' || h.id::text = f.subject_ref
         WHERE h.id = ${haltId}::uuid ORDER BY f.requested_at DESC LIMIT 1`,
    )
    expect(returned[0]?.returned_at, 'ops.four_eyes_action.returned_at (0912)').toBeTruthy()
    expect(returned[0]?.return_reason).toBe('The processor has not withdrawn its notice yet.')
    expect(returned[0]?.restored_at, 'nothing changed: the halt is still in force').toBeNull()

    // 2 · asked again (the subject is free again), and approved and applied in one press.
    await ask('The processor withdrew its notice.')
    await signIn(page, locale, STAFF_HEAD_COMPLIANCE_EMAIL)
    await page.goto(url)
    await stepUp(page)
    const s2 = sheet(page)
    await s2.getByRole('button', { name: cm(locale, 'staff.fourEyes.approveApply'), exact: true }).click()
    await s2
      .getByRole('group', { name: cm(locale, 'staff.fourEyes.applyTitle') })
      .getByRole('button', { name: cm(locale, 'staff.fourEyes.approveApply'), exact: true })
      .click()
    await expectDecision(page, decided(page), 'the restore was not applied by the second person')

    const restored = await readDb(
      (sql) => sql<{ restored_at: string | null; restore_four_eyes_id: string | null; approved_by: string | null; requested_by: string | null }[]>`
        SELECT h.restored_at::text, h.restore_four_eyes_id::text, f.approved_by::text, f.requested_by::text
          FROM ops.halt h LEFT JOIN ops.four_eyes_action f ON f.id = h.restore_four_eyes_id
         WHERE h.id = ${haltId}::uuid`,
    )
    expect(restored[0]?.restored_at, 'ops.halt.restored_at').toBeTruthy()
    expect(restored[0]?.restore_four_eyes_id, 'the restore names its approval (08 §11)').toBeTruthy()
    expect(restored[0]?.approved_by, 'two different people').not.toBe(restored[0]?.requested_by)
  })

  /* SEC-008. The nightly screen halts nothing; a near-miss's disposition is a written note, and
     only a HIT asks whether it is a match (only a confirmed match halts this organisation's
     payouts). Read-only: nothing is posted. The demo set's screen is Northwind's near-miss. */
  test('sanctions: a near-miss asks for its written disposition, and no finding', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const miss = await readDb(
      (sql) => sql<{ id: string }[]>`SELECT id::text FROM compliance.sanctions_screen WHERE result = 'near_miss' AND disposition IS NULL ORDER BY screened_at LIMIT 1`,
    )
    expect(miss[0], 'db/seed/compliance.ts seeds Northwind\'s open near-miss').toBeTruthy()
    await signIn(page, locale, STAFF_COMPLIANCE_EMAIL)
    await page.goto(sheetUrl(locale, 'sanctions', miss[0].id))
    const s = sheet(page)
    await expect(s.locator('[data-sheet-next]')).toHaveText(c(locale, 'todo.next.sanctions'))
    await expect(s.locator('[data-outcome]'), 'only a hit asks whether it is a match').toHaveCount(0)
    await expect(s.getByText(c(locale, 'sanctions.hitWarning'))).toHaveCount(0)
    await expect(s.locator('textarea[name="disposition"]')).toBeVisible()
  })

  /* Round 3 · Stage 5 (0209): our terms check compares only the terms a transfer reads — the sheet
     lists those (with the provider and the kind), never the other sixteen. On a one-person company
     this test makes and removes (e2e/fixtures/one-person.ts: Ayşe Demir, who entered her own
     commitment, so nobody at her company can verify it); terms-check.spec.ts walks the rest. */
  test('the terms check lists only the sell terms', async ({ page, browser }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    let ayse: OnePerson | null = null
    try {
      ayse = await createOnePerson({ locale, tier: 'T2', commitment: true, sellerReady: true })
      const her = await browser.newContext()
      await signInAs(her, ayse.email)
      const own = await her.newPage()
      await own.goto(`/${locale}${routes.register.commitment(ayse.commitmentId!)}`)
      await own.locator('[data-verification-line="ask"]').getByRole('button', { name: cm(locale, 'work.action.askCheck') }).click()
      await expect(own.locator('[data-verification-line="waiting"]')).toBeVisible({ timeout: 20_000 })
      await her.close()
      const request = await readDb((sql) => sql<{ id: string }[]>`
        SELECT id::text FROM register.verification_request WHERE commitment_id = ${ayse!.commitmentId!}::uuid AND state = 'open'`)
      expect(request, 'one open request').toHaveLength(1)

      await signIn(page, locale, STAFF_COMPLIANCE_EMAIL)
      await page.goto(`/${locale}${routes.compliance.sheet('terms', request[0].id)}`)
      const terms = page.locator('[data-route-sheet="terms"]')
      await expect(terms).toBeVisible()
      const rows = await terms.locator('[data-verify-row]').evaluateAll((els) => els.map((el) => el.getAttribute('data-verify-row') ?? ''))
      expect(rows.length, 'the sell terms are listed').toBeGreaterThan(0)
      expect(rows.filter((k) => !(SELL_TERMS as readonly string[]).includes(k)), 'nothing but the sell terms (0209)').toEqual([])
    } finally {
      if (ayse) await removeOnePerson(ayse)
    }
  })

  test('the officers read counts, never names: a case sheet refuses them with the REF', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const known = await readDb(
      (sql) => sql<{ tenant_id: string; name: string }[]>`
        SELECT k.tenant_id::text AS tenant_id, t.display_name AS name FROM compliance.kyb_check k JOIN core.tenant t ON t.id = k.tenant_id
         ORDER BY k.created_at LIMIT 1`,
    )
    expect(known[0], 'a company check to ask about').toBeTruthy()
    await signIn(page, locale, OFFICER_FIN_EMAIL)
    await page.goto(`/${locale}/compliance`)
    await expect(page.locator('[data-count-row]').first()).toBeVisible()
    await expect(page.locator('main')).not.toContainText(known[0].name)
    await page.goto(sheetUrl(locale, 'kyb', known[0].tenant_id))
    await expect(sheet(page).locator('[data-sheet-refused] [data-refusal-code="permission_denied"]')).toBeAttached()
    await expect(sheet(page)).not.toContainText(known[0].name)
  })
})

/* WAVE 6 (W6-L2, 26 Sep 2026; w6-staff-merges.md §6.6, §6.7; BUILD-SPEC-W3-7 V12, V15, V36). The
   examiner's Records and the member file. Nothing here decides anything, so no exhibit is spent:
     · head_compliance lands on Records › Screening, reads the six views, downloads a view as CSV,
       and meets "Record a rule change" on Rule changes only;
     · ops_admin's Records is Halts alone — no strip, the page named "Halts" (V36) — and an explicit
       view it may not read is the REF with exactly ONE audit row (the gate sees the whole href);
     · the Halt… sheet opens over Records › Halts (V12);
     · Members has no search box and no query in any URL (V15's fallback), a row opens the member
       file, its parts are links, and what waits links to its To do sheet — the file decides nothing. */
test.describe('compliance — Records and Members (W6)', () => {
  const OPS_ADMIN_EMAIL = 'staff-ops-admin@te-staff.example'

  test('head_compliance: Records opens on Screening, six views, a CSV per view, the tuning form on Rule changes only', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, STAFF_HEAD_COMPLIANCE_EMAIL)
    await page.goto(`/${locale}/compliance/records`)
    await expect(page.getByRole('heading', { name: c(locale, 'records.title'), level: 1 })).toBeVisible()
    await expect(page.locator('[data-template="examiner"]')).toHaveAttribute('data-records-view', 'screening')
    const strip = page.getByRole('navigation', { name: c(locale, 'records.title') })
    await expect(strip.getByRole('link')).toHaveCount(6)
    await expect(strip.getByRole('link', { name: c(locale, 'records.views.screening') })).toHaveAttribute('aria-current', 'page')
    await expect(page.locator('[data-records-rule-change]')).toHaveCount(0)

    const csv = await page.request.get(`/${locale}/compliance/records/export?view=halts`)
    expect(csv.status()).toBe(200)
    expect(csv.headers()['content-type']).toContain('text/csv')
    expect((await csv.text()).split('\n')[0]).toBe('halt_id,scope,in_force,halted_at,restored_at,scope_ref,halted_by,trigger')

    await page.goto(`/${locale}/compliance/records?view=rules`)
    await page.locator('[data-records-rule-change]').click()
    await expect(page).toHaveURL(/sheet=rule-change/)
    await expect(sheet(page).locator('[data-compliance-sheet="rule-change"] form')).toBeVisible()
  })

  test('ops_admin: Records is Halts alone, named by it; another view is the REF with one audit row', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OPS_ADMIN_EMAIL)
    await page.goto(`/${locale}/compliance/records`)
    await expect(page.getByRole('heading', { name: c(locale, 'records.views.halts'), level: 1 })).toBeVisible()
    await expect(page.locator('[data-template="examiner"]')).toHaveAttribute('data-records-view', 'halts')
    await expect(page.getByRole('navigation', { name: c(locale, 'records.title') })).toHaveCount(0)

    const actor = await readDb(async (sql) => (await sql<{ id: string }[]>`SELECT id::text FROM auth."user" WHERE email = ${OPS_ADMIN_EMAIL}`)[0]?.id ?? null)
    const mark = await auditHighWater()
    await page.goto(`/${locale}/compliance/records?view=screening`)
    await expect(page.locator('[data-refusal-code="permission_denied"]').first()).toBeAttached()
    const rows = (await auditRowsAfter('compliance.access_denied', mark)).filter((r) => r.actor_user_id === actor)
    expect(rows, 'exactly one row for the refused view').toHaveLength(1)
    // The resource is the href the gate was asked about (no `:` in it, so it lands whole in resource_type).
    expect(`${rows[0].resource_type ?? ''}${rows[0].resource_id ?? ''}`).toContain('view=screening')

    const csv = await page.request.get(`/${locale}/compliance/records/export?view=screening`)
    expect(csv.status()).toBe(403)
  })

  test('the Halt… sheet opens over Records › Halts (V12)', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, STAFF_HEAD_COMPLIANCE_EMAIL)
    await page.goto(`/${locale}/compliance/records?view=halts&sheet=halt-new`)
    await expect(sheet(page).locator('[data-compliance-sheet="halt-new"]')).toBeVisible()
    await expect(page.locator('[data-template="examiner"]')).toHaveAttribute('data-records-view', 'halts')
  })

  test('Members: one sealed search box (POST, never in a URL), a row opens the file, parts are links, and what waits links to To do', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, STAFF_COMPLIANCE_EMAIL)
    await page.goto(`/${locale}/compliance/members`)
    await expect(page.getByRole('heading', { name: c(locale, 'members.title'), level: 1 })).toBeVisible()
    // Round 4 · Part 2 (debt #68): a search by name or organisation — never by email — posts to a
    // sealed search handler (the /admin/orgs/find pattern); the only input on the page is that box.
    await expect(page.locator('main [data-members-search] input')).toHaveCount(1)
    await expect(page.locator('main input')).toHaveCount(1)
    await expect(page.locator('main [data-row-link]').first()).toBeVisible()
    for (const href of await page.locator('main a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''))) {
      expect(href, 'no query in a member URL').not.toMatch(/[?&](q|s)=/)
    }

    /* What waits links to ONE To do sheet: the member's OLDEST open item (lib/queries/compliance/
       members.ts `memberFile`, `order by min(since), kind, id`). The demo set's Northwind always has
       something waiting — its sanctions near-miss (db/seed/compliance.ts, read-only above) and its
       seeded TM6 alert (db/seed/register.ts) — so the member is Northwind. Read it the way the
       file does. */
    const tenant = NORTHWIND
    const oldest = await readDb(
      (sql) => sql<{ kind: string; id: string }[]>`
        SELECT w.kind, w.id FROM (
          SELECT 'kyb'::text AS kind, k.tenant_id::text AS id, k.created_at AS since FROM compliance.kyb_check k WHERE k.tenant_id = ${tenant}::uuid AND k.status = 'pending'
          UNION ALL SELECT 'sanctions', s.id::text, s.screened_at FROM compliance.sanctions_screen s WHERE s.tenant_id = ${tenant}::uuid AND s.disposition IS NULL AND s.result <> 'clear'
          UNION ALL SELECT 'provenance', d.id::text, d.signed_at FROM compliance.provenance_declaration d WHERE d.tenant_id = ${tenant}::uuid AND d.manual_review AND d.decision IS NULL
          UNION ALL SELECT 'holds', r.id::text, r.opened_at FROM compliance.screen_review r WHERE r.tenant_id = ${tenant}::uuid AND r.outcome IS NULL
          UNION ALL SELECT 'tm', a.id::text, a.opened_at FROM compliance.tm_alert a WHERE a.subject_tenant_id = ${tenant}::uuid AND a.disposition IS NULL
          UNION ALL SELECT 'appeals', a.id::text, a.filed_at FROM compliance.appeal a WHERE a.tenant_id = ${tenant}::uuid AND a.decision IS NULL
          UNION ALL SELECT 'payouts', f.id::text, f.requested_at FROM ops.four_eyes_action f
                      JOIN compliance.trusted_payout_account p ON f.subject_ref = 'payout_account:' || p.id::text
                     WHERE p.tenant_id = ${tenant}::uuid AND f.kind = 'payout_destination_change' AND f.executed_at IS NULL AND f.approved_at IS NULL AND f.returned_at IS NULL
          UNION ALL SELECT 'terms', v.id::text, v.requested_at FROM register.verification_request v WHERE v.tenant_id = ${tenant}::uuid AND v.state = 'open'
        ) w GROUP BY w.kind, w.id ORDER BY min(w.since), w.kind, w.id LIMIT 1`,
    )
    expect(oldest, 'something of Northwind\'s waits for compliance').toHaveLength(1)

    await page.goto(`/${locale}/compliance/members?sheet=member&id=${tenant}`)
    const file = sheet(page).locator('[data-compliance-sheet="member"]')
    await expect(file).toHaveAttribute('data-part', 'summary')
    await expect(file.locator('[data-sheet-next]')).toHaveText(c(locale, 'members.sheet.waiting').replace('{what}', c(locale, `todo.kind.${oldest[0].kind}`)))
    const decide = file.locator('[data-member-decide]')
    await expect(decide).toHaveAttribute('data-member-decide', oldest[0].kind)
    await expect(decide).toHaveAttribute('href', new RegExp(`/compliance\\?sheet=${oldest[0].kind}&id=${oldest[0].id}$`))
    await expect(file.locator('form')).toHaveCount(0)
    await file.getByRole('link', { name: c(locale, 'members.parts.checks') }).click()
    await expect(page).toHaveURL(/part=checks/)
    await expect(sheet(page).locator('[data-compliance-sheet="member"]')).toHaveAttribute('data-part', 'checks')
  })
})
