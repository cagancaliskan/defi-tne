/* Desk › Deals › Enquiries, end to end (Round 3 · Stage 6, lane B; plan Part 5a; 0914 `core.lead`).

   A person not ready for an account writes to us from /contact, signed out; the desk reads it in
   Deals › Enquiries (`?view=enquiries`), opens it as a sheet (`&sheet=enquiry&id=`) and does the
   two things the desk does with one:

     1. the message, sent signed out from /contact (a network of its own — `public.lead` allows ten
        an hour per /24, front-door.spec.ts's reason), lands as a NEW row: Received · Name · Company
        · Wants · Status;
     2. its sheet shows the email as a `mailto:` link and the message as written; "Invite to apply"
        writes `invited_at` / `invited_by` and ONE `lead.invite` mail to the sender, whose link is
        the plain sign-up page (no secret in the outbox); the row reads Invited;
     3. "Mark handled", with a note, closes it: `handled_at` / `handled_by` and the note on the row,
        the sheet has nothing left to press, the row reads Handled;
     4. both acts are audited (`desk.enquiry.invited`, `desk.enquiry.handled`, resource `lead:<id>`).

   Every value on screen is read from the messages files (e2e/fixtures/messages.ts), never retyped.
   Each project (`en`, `tr`) sends its own message, under an address of its own. */
import { expect, test, type Page } from '@playwright/test'

import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes, withQuery } from '../../lib/routes'
import { signInAs } from '../fixtures/auth'
import { auditHighWater, auditRowsAfter, readDb } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { exactly, msg, type Locale } from '../fixtures/messages'

isolateJourney(test)
test.describe.configure({ mode: 'serial' })

const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')
const d = (locale: Locale, key: string) => msg(locale, 'desk', key)

/** A /24 nobody else uses (RFC 2544's benchmarking range, never routed). */
function freshNetwork(): string {
  const third = Math.floor(Math.random() * 512)
  return `198.${18 + (third >> 8)}.${third & 255}.${1 + Math.floor(Math.random() * 254)}`
}

/** A unique tail in letters only: a person's name takes letters, spaces and . ' - (domain/identity/
 *  names.ts `personName`), so a base-36 stamp with digits in it is refused at the name field. */
function lettersOf(n: number): string {
  let out = ''
  for (let v = Math.floor(n); v > 0; v = Math.floor(v / 26)) out = String.fromCharCode(97 + (v % 26)) + out
  return out || 'a'
}

type LeadRow = { id: string; interest: string; invited_at: string | null; invited_by: string | null; handled_at: string | null; handled_by: string | null; note: string | null }

async function leadOf(email: string): Promise<LeadRow | undefined> {
  return readDb(async (sql) => (await sql<LeadRow[]>`
    SELECT id::text, interest, invited_at::text, invited_by::text, handled_at::text, handled_by::text, note
      FROM core.lead WHERE lower(email) = lower(${email})`)[0])
}

const sent: { email: string; name: string; company: string; message: string; leadId: string } = { email: '', name: '', company: '', message: '', leadId: '' }

async function openEnquiry(page: Page, locale: Locale) {
  await page.goto(`/${locale}${routes.desk.enquiry(sent.leadId)}`)
  const sheet = page.locator('[data-desk-sheet="enquiry"]')
  await expect(sheet).toBeVisible({ timeout: 20_000 })
  return sheet
}

test('a message sent signed out from /contact is a new row of Deals › Enquiries', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const stamp = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}`
  sent.email = `enquiry-${locale}-${stamp}@enquiries.example`
  sent.name = `Mira Lowell ${locale.toUpperCase()} ${lettersOf(Date.now())}${lettersOf(Math.random() * 1e4)}`
  sent.company = `Lowell Analytics ${stamp}`
  sent.message = 'We hold an Azure reservation we will not use in full and would like to sell part of it.'

  // Signed out: a fresh browser, no session.
  const visitor = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': freshNetwork() } })
  const door = await visitor.newPage()
  await door.goto(`/${locale}${routes.contact}`)
  await door.locator('#lead-name').fill(sent.name)
  await door.locator('#lead-email').fill(sent.email)
  await door.locator('#lead-company').fill(sent.company)
  await door.locator('[data-interest-option="sell"]').click()
  await door.locator('#lead-message').fill(sent.message)
  await door.getByRole('button', { name: exactly(msg(locale, 'auth', 'contact.submit')) }).click()
  await expect(door.locator('[data-lead-done]')).toHaveText(msg(locale, 'auth', 'contact.done'), { timeout: 20_000 })
  await visitor.close()

  const lead = await leadOf(sent.email)
  expect(lead, 'one core.lead row').toBeTruthy()
  expect(lead!.interest).toBe('sell')
  expect(lead!.invited_at).toBeNull()
  expect(lead!.handled_at).toBeNull()
  sent.leadId = lead!.id

  // The desk: Deals › Enquiries lists it, New, with its company and what it wants.
  const desk = await browser.newContext()
  await signInAs(desk, WALKTHROUGH.users.desk)
  const page = await desk.newPage()
  await page.goto(`/${locale}${withQuery(routes.desk.deals, { view: 'enquiries' })}`)
  await expect(page.getByRole('link', { name: d(locale, 'deals.views.enquiries'), exact: true })).toHaveAttribute('aria-current', 'page')
  const row = page.locator('tr', { has: page.getByRole('link', { name: sent.name, exact: true }) })
  await expect(row).toBeVisible()
  await expect(row).toContainText(sent.company)
  await expect(row).toContainText(d(locale, 'enquiries.wants.sell'))
  await expect(row.locator('[data-state-chip][data-code="new"]')).toBeVisible()
  // The table decides nothing: no form in a row.
  await expect(page.locator('main table form')).toHaveCount(0)
  await row.getByRole('link', { name: sent.name, exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`[?&]sheet=enquiry&id=${sent.leadId}`))
  await expect(page.locator('[data-desk-sheet="enquiry"]')).toHaveAttribute('data-status', 'new', { timeout: 20_000 })
  await desk.close()
})

test('Invite to apply: one lead.invite mail with the plain sign-up page, and the row reads Invited', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  expect(sent.leadId, 'the first test sent the message').not.toBe('')
  const desk = await browser.newContext()
  await signInAs(desk, WALKTHROUGH.users.desk)
  const page = await desk.newPage()
  const sheet = await openEnquiry(page, locale)
  // The sheet: the email as a mailto: link, the message as written.
  await expect(sheet.locator('[data-enquiry-email]')).toHaveAttribute('href', `mailto:${sent.email}`)
  await expect(sheet.locator('[data-enquiry-message]')).toHaveText(sent.message)

  const mark = await auditHighWater()
  await sheet.getByRole('button', { name: d(locale, 'enquiries.invite'), exact: true }).click()
  await expect(page).toHaveURL(/[?&]done=1/, { timeout: 20_000 })
  await expect.poll(async () => (await leadOf(sent.email))?.invited_at ?? null, { timeout: 20_000 }).not.toBeNull()
  const lead = await leadOf(sent.email)
  const deskUser = await readDb(async (sql) => (await sql<{ id: string }[]>`SELECT id::text FROM auth."user" WHERE email = ${WALKTHROUGH.users.desk}`)[0]?.id)
  expect(lead?.invited_by, 'invited by the desk seat that pressed it').toBe(deskUser)

  const mails = await readDb(async (sql) => sql<{ template: string | null; body: string }[]>`
    SELECT template, body FROM ops.outbox_message WHERE lower(to_address) = lower(${sent.email}) AND template = 'lead.invite'`)
  expect(mails, 'one invitation').toHaveLength(1)
  expect(mails[0].body, 'the link is the plain sign-up page').toContain(routes.auth.signup)
  expect((await auditRowsAfter('desk.enquiry.invited', mark)).some((r) => `${r.resource_type ?? ''}:${r.resource_id ?? ''}`.includes(sent.leadId))).toBe(true)

  await expect(page.locator('[data-desk-sheet="enquiry"]')).toHaveAttribute('data-status', 'invited')
  // Invited once: the button is gone, and "Mark handled" is the sheet's one filled button now.
  await expect(page.locator('[data-desk-sheet="enquiry"]').getByRole('button', { name: d(locale, 'enquiries.invite'), exact: true })).toHaveCount(0)
  await desk.close()
})

test('Mark handled, with a note: the message is closed and nothing is left to press', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  expect(sent.leadId, 'the first test sent the message').not.toBe('')
  const desk = await browser.newContext()
  await signInAs(desk, WALKTHROUGH.users.desk)
  const page = await desk.newPage()
  const sheet = await openEnquiry(page, locale)
  const mark = await auditHighWater()
  const note = 'Replied by email; they will apply next week.'
  await sheet.getByLabel(d(locale, 'enquiries.note'), { exact: true }).fill(note)
  await sheet.getByRole('button', { name: d(locale, 'enquiries.markHandled'), exact: true }).click()
  await expect.poll(async () => (await leadOf(sent.email))?.handled_at ?? null, { timeout: 20_000 }).not.toBeNull()
  const lead = await leadOf(sent.email)
  expect(lead?.note).toBe(note)
  expect(lead?.handled_by, 'handled by a person').toBeTruthy()
  expect((await auditRowsAfter('desk.enquiry.handled', mark)).some((r) => `${r.resource_type ?? ''}:${r.resource_id ?? ''}`.includes(sent.leadId))).toBe(true)

  await page.goto(`/${locale}${routes.desk.enquiry(sent.leadId)}`)
  const closed = page.locator('[data-desk-sheet="enquiry"]')
  await expect(closed).toHaveAttribute('data-status', 'handled', { timeout: 20_000 })
  await expect(closed.locator('[data-sheet-nothing]')).toBeVisible()
  await expect(closed.locator('form')).toHaveCount(0)

  // The list reads Handled for it.
  await page.goto(`/${locale}${withQuery(routes.desk.deals, { view: 'enquiries' })}`)
  const row = page.locator('tr', { has: page.getByRole('link', { name: sent.name, exact: true }) })
  await expect(row.locator('[data-state-chip][data-code="handled"]')).toBeVisible()
  await desk.close()
})
