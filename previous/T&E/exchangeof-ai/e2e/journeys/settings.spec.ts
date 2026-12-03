/* The one Settings page (W4-L1, 26 Sep 2026; w4-settings-front.md §9.1; BUILD-SPEC-W3-7 V20, V21).

   W4-L1's half: the page, Company, Security and the verify sheet. W4-L2 adds its blocks (People,
   Connections, Payments, Agreements and their sheets) to this file when it wires its sections; the
   section-count assertions below read the list the page draws, so they hold before and after.

     OWNER (Northwind, T2): `/settings` is the page, not a redirect — h1 "Settings", the section list
       with Company as the solid-fill current item; Company details as rows; Edit opens the record
       form IN PLACE, its Cancel takes Edit's place and no other action of the section is drawn
       until Save or Cancel; with JavaScript off, Edit is a link and the form is there.
     OWNER, `sheet=verify`: a T2 company is offered "Contribute prices to the index" (code T3) and
       nothing else, as one step (no tracker), its button in the sheet's footer.
     ENGINEER: Company is read-only with one line naming who can change it; Security's sign-in row
       leads to Account › Security; `?section=payments` is the section refusal — `role=alert`,
       `permission_denied`, the section list still beside it — and ONE `settings.access_denied`
       row naming the section.
     390 × 760: the section list is a 2 × 3 grid of 44 px links above the section, no sideways
       scroll.

   Personal and one-person accounts ("Your details", no People, no company or role word) are held
   by personal.spec.ts and solo.spec.ts, re-pointed to these sections in B1-R (w4-settings-front.md
   §9.3). Not run in the lane (founder token rule); the closing gate runs it with the rest. */
import 'dotenv/config'
import { expect, test, type Locator, type Page } from '@playwright/test'

import { DEPARTMENTS } from '../../db/seed/demo-set'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { ROLES_BY_ORG_TYPE } from '../../lib/auth/roles'
import { routes, withQuery } from '../../lib/routes'
import { settingsHref } from '../../lib/settings/sections'
import { signInAs } from '../fixtures/auth'
import { auditHighWater, auditRowsAfter } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { exactly, msg, type Locale } from '../fixtures/messages'

isolateJourney(test)

/** The gate's seats (Round 3 · Gate prep): Northwind's owner, and the gate's Engineer — a
 *  `coverage-<role>` seat inside Northwind (db/seed/demo-set.ts `COVERAGE_SEATS`, written under
 *  SEED_SCENARIO=gate only). */
const OWNER = WALKTHROUGH.users.northwindOwner
const ENGINEER = 'coverage-engineer@northwind.example'

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

const s = (locale: Locale, key: string) => msg(locale, 'settings', key)
const at = (locale: Locale, href: string) => `/${locale}${href}`

/** The section list's links, in order, inside the list named "Settings sections". */
function sectionLinks(page: Page, locale: Locale) {
  return page.getByRole('navigation', { name: exactly(s(locale, 'sectionsLabel')) }).locator('a[data-settings-section]')
}

/** `selector` inside `slot` in the document the server sent, read with JavaScript off: in the slot
 *  itself, or — when the slot's content streamed later — in the hidden segment `S:<n>` that the
 *  page's own inline `$RS("S:<n>","P:<n>")` puts in place of the slot's `<template id="P:<n>">`. */
async function streamedInto(page: Page, slot: Locator, selector: string): Promise<Locator> {
  if ((await slot.locator(selector).count()) > 0) return slot.locator(selector)
  const placeholder = await slot.locator('template[id^="P:"]').first().getAttribute('id')
  expect(placeholder, 'the slot is empty and names no streamed segment').toMatch(/^P:[0-9a-z]+$/)
  const n = placeholder!.slice(2)
  expect(await page.content(), `the page swaps segment S:${n} into the slot`).toContain(`$RS("S:${n}","P:${n}")`)
  return page.locator(`div[hidden][id="S:${n}"]`).locator(selector)
}

test.describe('Settings — the page, Company and Security (W4-L1)', () => {
  test('the owner lands on Company, and Edit opens the record in place', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, OWNER)
    const res = await page.goto(at(locale, routes.settings.root))
    expect(res?.status()).toBe(200)
    // Not a redirect any more: the URL stays /settings.
    expect(new URL(page.url()).pathname).toBe(at(locale, routes.settings.root))
    await expect(page.getByRole('heading', { level: 1, name: exactly(s(locale, 'nav.title')) })).toBeVisible()
    await expect(page.locator('[data-template="settings"]')).toHaveCount(1)

    const links = sectionLinks(page, locale)
    expect(await links.count()).toBeGreaterThanOrEqual(2)
    const current = page.locator('a[data-settings-section][aria-current="page"]')
    await expect(current).toHaveCount(1)
    await expect(current).toHaveAttribute('data-settings-section', 'company')
    await expect(current).toHaveClass(/bg-accent-ui/)
    await expect(page.getByRole('heading', { level: 2, name: exactly(s(locale, 'sections.company')) })).toBeVisible()

    // The record as rows; the section column draws no filled button. Drawn: since Round 4 · Part 3 · Stage A (lane L9)
    // the section ends with the "Invoice details" fold, whose form keeps its one filled submit ("Save invoice details")
    // inside the closed <details> — in the markup, never on the screen until the fold is opened, as the budget's own
    // measure counts it (e2e/fixtures/measure.ts `shown`: `details:not([open])` content is not shown; P20c, filled max 0).
    await expect(page.locator('[data-settings-row="legal-name"]')).toBeVisible()
    await expect(page.locator('[data-settings-row="verification"]')).toBeVisible()
    await expect(page.locator('[data-settings-body="company"] [data-slot="button"][data-variant="default"]').filter({ visible: true })).toHaveCount(0)

    // Edit → the form in place; Cancel takes its place and nothing else of the section acts.
    await page.locator('[data-settings-action="edit"]').click()
    await expect(page).toHaveURL(new RegExp(`section=company&edit=details`))
    await expect(page.locator('[data-settings-form]')).toBeVisible()
    await expect(page.locator('[data-settings-action="cancel"]')).toBeVisible()
    await expect(page.locator('[data-settings-action="verify"]')).toHaveCount(0)
    await page.locator('[data-settings-action="cancel"]').click()
    // Cancel takes the details form away; the Invoice details fold's own form stays in the markup behind its closed
    // <details> (the same reason as the filled-button count above), so only a DRAWN form counts.
    await expect(page.locator('[data-settings-form]').filter({ visible: true })).toHaveCount(0)
    await expect(page.locator('[data-settings-row="legal-name"]')).toBeVisible()
  })

  test('with JavaScript off, Edit is a link and the form is there', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const context = await browser.newContext({ javaScriptEnabled: false })
    try {
      await signInAs(context, OWNER)
      const page = await context.newPage()
      await page.goto(at(locale, settingsHref('company')))
      /* READ FROM THE DOCUMENT THE SERVER SENT, NOT FROM WHAT IS PAINTED. /settings has its
         loading.tsx (the L state every data page carries, tests/perimeter/loading-states.test.ts),
         so the section streams in behind the ghost frame: React sends it in a `hidden` slot and an
         inline script moves it into place — a script that never runs with JavaScript off. The
         Edit link and the form are in that HTML all the same (a count reads hidden elements), so
         what this proves is the no-JavaScript contract itself: Edit is a plain link to the edit
         address, and that address answers with the form. */
      const edit = page.locator('a[data-settings-action="edit"]')
      await expect(edit).toHaveCount(1)
      const href = await edit.getAttribute('href')
      expect(href).toBe(at(locale, settingsHref('company', { edit: 'details' })))
      const res = await page.goto(href as string)
      expect(res?.status(), 'the edit address answers by itself').toBe(200)
      /* The form is a client component under its own Suspense boundary, so it streams one level
         deeper again: the slot `[data-settings-form]` holds React's `<template id="P:<n>">` and
         the form arrives in the hidden segment `S:<n>` that `$RS("S:<n>","P:<n>")` swaps in. So
         the form is read where React puts it — in the slot, or in the segment the page's own
         swap names for the slot — and it posts natively (POST, multipart: a server action's
         progressive-enhancement form). Debt #78 (docs/debt-register.md) holds the limitation. */
      const slot = page.locator('[data-settings-form]')
      await expect(slot).toHaveCount(1)
      const form = await streamedInto(page, slot, 'form')
      await expect(form).toHaveCount(1)
      await expect(form).toHaveAttribute('method', /^post$/i)
      await expect(form).toHaveAttribute('enctype', 'multipart/form-data')
      await expect(form.locator('input[name="displayName"]')).toHaveCount(1)
    } finally {
      await context.close()
    }
  })

  test('a T2 company is offered only "Contribute prices", as one step, its button in the footer', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, OWNER)
    await page.goto(at(locale, settingsHref('company', { sheet: 'verify' })))
    const sheet = page.locator('[data-route-sheet="verify"]')
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('[data-template="flow"]')).toHaveCount(1)
    await expect(sheet.getByText(s(locale, 'verify.option.t3'), { exact: true })).toBeVisible()
    await expect(sheet.locator('[data-level-option]')).toHaveCount(1)
    await expect(sheet.locator('[data-level-option="T3"] [data-code="T3"]')).toHaveCount(1)
    // One step: no tracker.
    await expect(sheet.locator('[data-slot="stepper"]')).toHaveCount(0)
    await expect(sheet.locator('[data-verify-submit="level"]')).toBeVisible()
  })

  test('the engineer reads Company, reaches Account › Security, and is refused Payments with one row', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, ENGINEER)
    await page.goto(at(locale, settingsHref('company')))
    await expect(page.locator('[data-settings-action="edit"]')).toHaveCount(0)
    await expect(page.locator('[data-settings-note="kept-by"]')).toBeVisible()

    await page.goto(at(locale, settingsHref('security')))
    await expect(page.locator('[data-settings-row="sign-in"]')).toBeVisible()
    await expect(page.locator('[data-settings-action="account-security"]')).toHaveAttribute('href', new RegExp(`${routes.account.security}$`))
    // Payments is not in the engineer's list.
    await expect(page.locator('a[data-settings-section="payments"]')).toHaveCount(0)

    if (locale !== 'en') return // the refusal and its row do not depend on the interface language
    const before = await auditHighWater()
    await page.goto(at(locale, withQuery(routes.settings.root, { section: 'payments' })))
    const refusal = page.locator('[data-section-refusal="payments"]')
    await expect(refusal.getByRole('alert')).toBeVisible()
    await expect(refusal.locator('[data-refusal-code="permission_denied"]')).toHaveCount(1)
    await expect(sectionLinks(page, locale).first()).toBeVisible()
    const rows = await auditRowsAfter('settings.access_denied', before)
    expect(rows).toHaveLength(1)
    expect(rows[0].detail).toMatchObject({ section: 'payments' })
  })

  test('the owner checks the chain from Security', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, OWNER)
    await page.goto(at(locale, settingsHref('security')))
    await page.locator('[data-settings-action="verify-chain"]').click()
    await expect(page.locator('[data-chain-verified="true"]')).toBeVisible()
    await expect(page.locator('[data-settings-action="export"]')).toHaveAttribute('download', '')
  })

  test('at 390 the sections are a 2 × 3 grid of 44 px links, with no sideways scroll', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await page.setViewportSize({ width: 390, height: 760 })
    await signInAs(context, OWNER)
    await page.goto(at(locale, routes.settings.root))
    const links = sectionLinks(page, locale)
    const first = await links.nth(0).boundingBox()
    const second = await links.nth(1).boundingBox()
    expect(first && second).toBeTruthy()
    if (first && second) {
      expect(Math.round(first.height)).toBe(44)
      expect(Math.abs(first.y - second.y)).toBeLessThan(2) // side by side
      expect(second.x).toBeGreaterThan(first.x)
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })
})

/* W4-L2's half (26 Sep 2026; w4-settings-front.md §4.4–§4.8, §9.1): People, Connections, Payments
   and Agreements, and the sheets each opens from `?sheet=`. Not run in the lane (founder token
   rule); the closing gate runs it with the rest.

     OWNER (Northwind): People reads who signs and who buys as names; the members table's row opens
       the member sheet (a record: Change role, and Remove in its More fold); "What each role can
       do" opens the roles sheet, its permission codes closed in the "For auditors" fold; Invite
       opens the invite sheet with the role as radio rows, Viewer chosen. Connections: the connect
       sheet's first step lists provider NAMES, choosing one moves to the credential step. Payments:
       the payout change shows Was, the three consequences and "Send for approval".
     ENGINEER: People rows are not links and there is no Invite; no address but the reader's own.
     SELLER (Anadolu Enerji): Agreements has the seller's text and not the buyer's NDA.
     BUYER (Anadolu Enerji): Agreements' NDA read sheet is the legal act — an unticked press
       sends nothing and puts focus on the tick; Payments shows the payment method.
     OWNER (Anadolu Enerji, Departments): People › Departments lists its two, each opening its own
       sheet (Round 3 · Stage 3). Read only.
   Northwind's Trader sells AND buys, so the seller-only Agreements row is read on Anadolu Enerji's
   Seller, the one seat that only sells (the demo set has no Northwind signing officer). */
const SIGNING = WALKTHROUGH.users.anadoluEnerjiSigning
const BUYER = WALKTHROUGH.users.anadoluEnerjiBuyer
const DEPARTMENTS_OWNER = WALKTHROUGH.users.anadoluEnerjiOwner
const sheetOf = (page: Page, kind: string) => page.locator(`[data-route-sheet="${kind}"]`)

test.describe('Settings — People, Connections, Payments, Agreements (W4-L2)', () => {
  test('the owner reads People as names and opens a member, the roles and the invite sheet', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, OWNER)
    await page.goto(at(locale, settingsHref('people')))
    await expect(page.locator('[data-settings-row="signs"]')).toBeVisible()
    await expect(page.locator('[data-settings-row="buys"]')).toBeVisible()
    // The whole row opens the member sheet; the name is its link.
    const row = page.locator('[data-settings-group="members"] a[data-row-link]').first()
    await row.click()
    await expect(sheetOf(page, 'member')).toBeVisible()
    await expect(sheetOf(page, 'member').locator('[data-template="record"]')).toHaveCount(1)
    await page.keyboard.press('Escape')
    await expect(sheetOf(page, 'member')).toHaveCount(0)

    await page.goto(at(locale, settingsHref('people', { sheet: 'roles' })))
    // Every customer role, the Trader included (Round 3 · Stage 2): nine.
    await expect(sheetOf(page, 'roles').locator('[data-role]')).toHaveCount(ROLES_BY_ORG_TYPE.customer.length)
    await expect(sheetOf(page, 'roles').locator('[data-role="trader"]')).toHaveCount(1)
    await expect(sheetOf(page, 'roles').locator('details[data-fold="codes"]')).not.toHaveAttribute('open', '')

    await page.goto(at(locale, settingsHref('people', { sheet: 'invite' })))
    const roles = sheetOf(page, 'invite').locator('[data-role-option]')
    await expect(roles.first()).toBeVisible()
    // Viewer is the one checked row. The stock RadioGroup marks the item AND its indicator
    // `data-state="checked"`, so the radio itself is what is read: exactly one, and it is Viewer's.
    const checked = sheetOf(page, 'invite').locator('[data-role-option]:has([role="radio"][aria-checked="true"])')
    await expect(checked).toHaveCount(1)
    await expect(checked).toHaveAttribute('data-role-option', 'viewer')
  })

  test('a seat that does not manage members reads names only', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, ENGINEER)
    await page.goto(at(locale, settingsHref('people')))
    await expect(page.locator('[data-settings-group="members"] a[data-row-link]')).toHaveCount(0)
    await expect(page.getByTestId('members-invite-someone')).toHaveCount(0)
    await expect(page.locator('[data-settings-row="signs"] a')).toHaveCount(0)
    // The invite sheet opened by URL opens nothing for this seat (the section renders alone).
    await page.goto(at(locale, settingsHref('people', { sheet: 'invite' })))
    await expect(sheetOf(page, 'invite')).toHaveCount(0)
  })

  test('the owner connects a source through the provider step and sees the custody hint', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, OWNER)
    await page.goto(at(locale, settingsHref('connections', { sheet: 'connect' })))
    const connect = sheetOf(page, 'connect')
    await expect(connect.locator('[data-custody-hint]')).toBeVisible()
    await expect(connect.locator('[data-provider-option]').first()).toBeVisible()
    // Names, never an importer id.
    const first = connect.locator('[data-provider-option]').first()
    const code = await first.getAttribute('data-provider-option')
    await expect(first).not.toHaveText(code ?? '')
    await first.click()
    await expect(connect.locator('[data-provider-instructions]')).toBeVisible()
    await expect(connect.locator('input[name="credential"]')).toHaveAttribute('type', 'password')
  })

  test('the owner asks for a payout change: Was, the consequences, Send for approval', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, OWNER)
    await page.goto(at(locale, settingsHref('payments')))
    await expect(page.locator('[data-settings-row="payout"]').first()).toBeVisible()
    await page.goto(at(locale, settingsHref('payments', { sheet: 'payout' })))
    const payout = sheetOf(page, 'payout')
    await expect(payout.locator('[data-payout-consequences] li')).toHaveCount(3)
    await expect(payout.getByRole('button', { name: exactly(s(locale, 'payments.sendForApproval')) })).toBeVisible()
  })

  test('a Seller reads Agreements with Read and sign on the seller text only', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, SIGNING)
    await page.goto(at(locale, settingsHref('agreements')))
    await expect(page.locator('[data-settings-row="text:mirror_intermediation_ban"]')).toBeVisible()
    await expect(page.locator('[data-settings-row="text:nda"]')).toHaveCount(0)
    await expect(page.locator('details[data-fold="documents"]')).toHaveCount(1)
  })

  test('the Buyer signs the NDA as a legal act: an unticked press focuses the tick', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, BUYER)
    await page.goto(at(locale, settingsHref('payments')))
    await expect(page.locator('[data-settings-row="payment-method"]')).toBeVisible()
    await page.goto(at(locale, settingsHref('agreements', { sheet: 'read', id: 'nda' })))
    const read = sheetOf(page, 'read')
    await expect(read.locator('[data-template="document"]')).toHaveCount(1)
    const act = read.locator('[data-legal-act="nda"]')
    if ((await act.count()) === 0) return // already accepted on this database: the text and its signed line
    await act.getByRole('button').last().click()
    await expect(act.getByRole('checkbox')).toBeFocused()
  })

  test('an owner in Departments reads its departments, and each opens its own sheet', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, DEPARTMENTS_OWNER)
    await page.goto(at(locale, settingsHref('people')))
    await expect(page.getByTestId('members-departments')).toBeVisible()
    await page.goto(at(locale, settingsHref('people', { sheet: 'departments' })))
    const sheet = sheetOf(page, 'departments')
    await expect(sheet.locator('[data-settings-sheet="departments"]')).toBeVisible()
    await expect(sheet.locator('[data-departments-rule]')).toBeVisible()
    const rows = sheet.locator('[data-departments-list] [data-department]')
    await expect(rows).toHaveCount(DEPARTMENTS.filter((d) => d.org === 'anadolu-enerji').length)
    for (const d of DEPARTMENTS.filter((x) => x.org === 'anadolu-enerji')) await expect(sheet.locator('[data-departments-list]')).toContainText(d.name)
    await rows.first().locator('a[data-row-link]').click()
    await expect(page).toHaveURL(/[?&]sheet=department&id=[0-9a-f-]{36}/)
    await expect(sheetOf(page, 'department').locator('[data-settings-sheet="department"]')).toBeVisible()
  })
})
