/* "Ask us to check", end to end (DECISIONS-SPEC D8, J24, J36, §2.6; W2-L6).

   On a one-person company the journey makes and removes (e2e/fixtures/one-person.ts, J12) —
   Ayşe Demir, the only member of Demir Yazılım, who entered her own commitment, so nobody at her
   company can verify it:

     1. her commitment page offers "Ask us to check" with how long it usually takes (not final);
        she asks, and the line turns into "We are checking its terms against the Order Form." —
        one open request, one `register.terms_check.request` row;
     2. a compliance seat opens /compliance/terms: the request is a row; its sheet shows the terms
        in words, the party (Demir Yazılım) and "Open the Order Form" — the download is the PDF,
        `attachment`, `no-store`, and the read is audited — and NOTHING ELSE (no attestation, no
        billing: J36); Confirm the terms → "Confirmed. The commitment is verified.";
     3. the database says so: the commitment verified by the staff person, the request verified,
        exactly one observed_bilateral reference whose contributor is Demir Yazılım, both chains,
        one `terms_check.confirmed` mail to Ayşe;
     4. Ayşe's commitment page reads "Checked by Exchange of AI on …" (never the checker's name),
        and her Sell checklist's `committed_rate` row is no longer unmet. Since plan 3a (9 Oct
        2026) nothing waits for a verification to sell: her committed rate (12.5 USD per PTU-month
        against a list rate of 150, e2e/fixtures/one-person.ts) is far from the list rate, so the
        automatic check refuses it (`committed_rate_out_of_range`) and "Ask us to check" is the
        remedy — a verified commitment skips that check;
     5. a desk seat at /compliance/terms meets the area refusal, recorded;
     6. "Ask us to check" waits only for the sell terms and the Order Form (0209): with details
        still pending she may ask; with the committed rate pending the line asks for it instead.

   Not run in the lane (founder token rule); the closing gate runs it with the rest. */
import 'dotenv/config'
import { expect, test, type Page } from '@playwright/test'

import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes, withQuery } from '../../lib/routes'
import { signInAs } from '../fixtures/auth'
import { auditHighWater, auditRowsAfter, readDb } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'
import { createOnePerson, removeOnePerson, type OnePerson } from '../fixtures/one-person'
import { stepUp } from '../fixtures/step-up'

isolateJourney(test)
test.describe.configure({ mode: 'serial' })

/** The demo set's compliance and desk seats (Round 3 · Stage 3, `WALKTHROUGH.users`). */
const STAFF_COMPLIANCE = WALKTHROUGH.users.compliance
const STAFF_DESK = WALKTHROUGH.users.desk

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

let ayse: OnePerson

test.beforeAll(async ({}, info) => {
  ayse = await createOnePerson({ locale: localeOf(info.project.name), tier: 'T2', commitment: true, sellerReady: true })
})
test.afterAll(async () => {
  if (ayse) await removeOnePerson(ayse)
})

async function commitmentPage(page: Page, locale: Locale): Promise<void> {
  await page.goto(`/${locale}${routes.register.commitment(ayse.commitmentId!)}`)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}

test('Ayşe asks us to check; compliance confirms; her Sell checklist reads met', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const c = (k: string) => msg(locale, 'common', k)
  const k = (key: string) => msg(locale, 'compliance', key)

  /* 1 · Ayşe asks. Before she does, her Sell checklist names `committed_rate` as unmet, out of
     range — the row step 4 proves the confirmation turned. No `verified` row is drawn (plan 3a). */
  const her = await browser.newContext()
  await signInAs(her, ayse.email)
  const page = await her.newPage()
  const sell = `/${locale}${withQuery(routes.market.transferNew, { commitment: ayse.commitmentId! })}`
  await page.goto(sell)
  await expect(page.locator('[data-checklist]')).toHaveCount(1)
  await expect(page.locator('[data-check="committed_rate"][data-met="false"]')).toContainText(msg(locale, 'market-seller', 'sell.checks.row.committed_rate.outOfRange'))
  await expect(page.locator('[data-check="verified"]')).toHaveCount(0)
  await commitmentPage(page, locale)
  const line = page.locator('[data-verification-line="ask"]')
  await expect(line).toContainText(c('work.termsCheck.ask'))
  await expect(line.locator('[data-founder-input]')).toHaveText(c('figure.founderInput'))
  const before = await auditHighWater()
  await line.getByRole('button', { name: c('work.action.askCheck') }).click()
  await expect(page.locator('[data-verification-line="waiting"]')).toContainText(c('work.termsCheck.waiting'))
  // Withdraw lives one step away, in a closed More fold.
  await expect(page.locator('[data-verification-line="waiting"] details[data-fold="more"]:not([open])')).toHaveCount(1)
  const open = await readDb((sql) => sql<{ id: string; state: string }[]>`
    SELECT id::text, state FROM register.verification_request WHERE commitment_id = ${ayse.commitmentId!}`)
  expect(open).toHaveLength(1)
  expect(open[0].state).toBe('open')
  expect(await auditRowsAfter('register.terms_check.request', before)).not.toHaveLength(0)

  /* 2 · Compliance opens To do and the terms sheet (W6-R: /compliance/terms answers 308 to To do,
     where a terms check is one item — its key is `terms:<request id>`). */
  const staff = await browser.newContext()
  await signInAs(staff, STAFF_COMPLIANCE)
  const desk = await staff.newPage()
  await desk.goto(`/${locale}${routes.compliance.root}`)
  const row = desk.locator(`[data-work-key="terms:${open[0].id}"]`)
  await expect(row).toContainText(ayse.org)
  await row.getByRole('link').click()
  const sheet = desk.locator('[data-route-sheet="terms"]')
  await expect(sheet).toBeVisible()
  await expect(sheet.locator('[data-terms-party]')).toHaveText(ayse.org)
  await expect(sheet).toContainText(k('terms.sentence'))
  // J36: nothing but the terms, the party and the Order Form.
  await expect(sheet).not.toContainText(k('terms.reasons.order_form_unreadable'))
  await expect(sheet.locator('details[data-fold]')).toHaveCount(0)

  const readsBefore = await auditHighWater()
  const orderForm = sheet.locator('a[data-order-form]')
  const href = await orderForm.getAttribute('href')
  expect(href).toBe(`/${locale}${routes.compliance.termsOrderForm(open[0].id)}`)
  const file = await desk.request.get(href!)
  expect(file.status()).toBe(200)
  expect(file.headers()['content-type']).toContain('application/pdf')
  expect(file.headers()['content-disposition']).toMatch(/^attachment;/)
  expect(file.headers()['cache-control']).toBe('no-store')
  expect((await file.body()).subarray(0, 5).toString()).toBe('%PDF-')
  const reads = await auditRowsAfter('register.terms_check.read', readsBefore)
  expect(reads.some((r) => r.detail.what === 'order_form')).toBe(true)

  /* SECURITY-R2 SEC2-025: Confirm (and Return) ask for the password again. The officer confirms it
     is them at /account/confirm and comes back to this sheet — the Order Form read above stays
     theirs (SEC2-007: the confirm refuses `order_form_not_opened` without it). */
  await stepUp(desk)
  await expect(sheet).toBeVisible()
  await sheet.getByRole('button', { name: k('terms.confirm') }).click()
  /* Wave 5 (W5-L3): a decision taken in a sheet puts `done=<outcome>` on the sheet's address and
     the sheet says it in <Decided> — one status line, then the next row one link away — in place
     of the form's own in-place notice (`data-terms-decided`, still drawn where no sheet is). */
  await expect(desk).toHaveURL(/[?&]done=confirmed(?:&|$)/)
  await expect(sheet.locator('[data-decided] [role="status"]')).toHaveText(k('terms.confirmed'))

  /* 3 · The database. */
  const facts = await readDb(async (sql) => {
    const [cm] = await sql<{ q: string; by: string }[]>`
      SELECT data_quality::text AS q, verified_by::text AS by FROM register.commitment WHERE id = ${ayse.commitmentId!}`
    const [staffUser] = await sql<{ id: string }[]>`SELECT id::text FROM auth."user" WHERE email = ${STAFF_COMPLIANCE}`
    const [req] = await sql<{ state: string; by: string }[]>`
      SELECT state, decided_by::text AS by FROM register.verification_request WHERE id = ${open[0].id}`
    const refs = await sql<{ contributor: string }[]>`
      SELECT m.contributor_tenant_id::text AS contributor FROM register.commitment_reference cr
        JOIN index.market_reference m ON m.id = cr.market_reference_id WHERE cr.commitment_id = ${ayse.commitmentId!}`
    const mails = await sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM ops.outbox_message WHERE lower(to_address) = lower(${ayse.email}) AND template = 'terms_check.confirmed'`
    return { cm, staffUser, req, refs, mails: mails[0].n }
  })
  expect(facts.cm).toEqual({ q: 'verified', by: facts.staffUser.id })
  expect(facts.req).toEqual({ state: 'verified', by: facts.staffUser.id })
  expect(facts.refs).toEqual([{ contributor: ayse.tenantId }])
  expect(facts.mails).toBe(1)
  expect(await auditRowsAfter('register.terms_check.confirm', before)).not.toHaveLength(0)
  const tenantRow = (await auditRowsAfter('register.commitment.verify', before)).find((r) => r.resource_id === ayse.commitmentId)
  expect(tenantRow?.detail).toMatchObject({ via: 'terms_check', requestId: open[0].id })

  /* 4 · Ayşe's side. */
  await commitmentPage(page, locale)
  /* The record's status sentence reads it (W3-L2); the closed History fold repeats the same line,
     with the same marker, as one of its entries — so the one she reads is the status line's. */
  await expect(page.locator('[data-status-line][data-checked-by-us]')).toBeVisible()
  await expect(page.locator('[data-fold="history"] [data-checked-by-us]')).toHaveCount(1)
  await expect(page.locator('main')).not.toContainText('Compliance Officer')
  /* <Checklist> (components/app/checklist.tsx, W2-L4) draws a MET row only when every row is met
     — inside the closed "What was checked" fold — and otherwise draws the unmet rows alone. This
     fixture arms no provider attestation for the commitment (e2e/fixtures/one-person.ts), so
     `ownership` can still be open here, and then no met row is drawn at all. What the terms check
     proves is the same either way: on the same commitment's checklist, `committed_rate` is no
     longer among the unmet rows (it was, in step 1, out of range) — and when the list is ready,
     its row reads met. */
  await page.goto(sell)
  await expect(page.locator('main')).toContainText(ayse.commitmentLabel!)
  const checklist = page.locator('[data-checklist]')
  await expect(checklist).toHaveCount(1)
  await expect(page.locator('[data-check="committed_rate"][data-met="false"]')).toHaveCount(0)
  if ((await checklist.getAttribute('data-checklist')) === 'ready') {
    await expect(page.locator('[data-check="committed_rate"][data-met="true"]')).toHaveCount(1)
  }

  await her.close()
  await staff.close()
})

test('a desk seat meets the area refusal at a terms check over To do, and it is recorded', async ({ page, context }, info) => {
  const locale = localeOf(info.project.name)
  await signInAs(context, STAFF_DESK)
  const before = await auditHighWater()
  await page.goto(`/${locale}${routes.compliance.sheet('terms', '00000000-0000-4000-8000-000000000000')}`)
  await expect(page.locator('[role="alert"][data-refusal-code]').first()).toBeVisible()
  await expect(page.locator('[data-terms-checks]')).toHaveCount(0)
  expect(await auditRowsAfter('compliance.access_denied', before)).not.toHaveLength(0)
  // The Order Form handler answers the same seat 403, before anything is read.
  const res = await page.request.get(`/${locale}${routes.compliance.termsOrderForm('00000000-0000-4000-8000-000000000000')}`)
  expect(res.status()).toBe(403)
})

/* 0209 (Round 3 · Stage 5 lane D): our check waits only for the two terms a transfer reads
   (`SELL_TERMS`) and the Order Form — never for the optional details. Last, because it replaces
   Ayşe's company twice (one company per locale, the fixture's slug); afterAll removes it. Read
   only: nothing is asked. */
test('"Ask us to check" waits only for the sell terms and the Order Form, not the other details', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const c = (k: string) => msg(locale, 'common', k)
  const r = (k: string) => msg(locale, 'register', k)

  // Details still "Not entered yet", the sell terms entered: she may ask.
  await removeOnePerson(ayse)
  ayse = await createOnePerson({ locale, tier: 'T2', commitment: true, sellerReady: true, termsPending: ['rollover', 'portable'] })
  const her = await browser.newContext()
  await signInAs(her, ayse.email)
  const page = await her.newPage()
  await commitmentPage(page, locale)
  const ask = page.locator('[data-verification-line="ask"]')
  await expect(ask).toContainText(c('work.termsCheck.ask'))
  await expect(ask.getByRole('button', { name: c('work.action.askCheck') })).toBeVisible()
  await her.close()

  // A sell term not entered yet: the line asks for it, and there is no "Ask us to check".
  await removeOnePerson(ayse)
  ayse = await createOnePerson({ locale, tier: 'T2', commitment: true, sellerReady: true, termsPending: ['committed_rate'] })
  const again = await browser.newContext()
  await signInAs(again, ayse.email)
  const next = await again.newPage()
  await commitmentPage(next, locale)
  await expect(next.locator('[data-status-line="pending"]')).toContainText(r('commitment.sellPending.committed_rate'))
  await expect(next.getByRole('button', { name: c('work.action.askCheck') })).toHaveCount(0)
  await again.close()
})
