/* Owner authority grants, end to end (W2-L1, F1; AM-W2-16; ADR-0003 #9 amended; BUILD-SPEC §3.10;
   one-person accounts: DECISIONS-SPEC D13, J14, J15).

   In both locales, on the demo set (Round 3 · Stage 3, db/seed/demo-set.ts), signing in as the
   seats themselves:

     1. Bosphorus's owner (Zeynep Arslan, seeded with `sign` and `buy` — 0105 D7, the sole member's
        own grants) is ALONE on the account, so the page draws no table and no grant control: both
        grants are saved, and the page says so in one sentence — "Only you have access. You sell and
        buy for Bosphorus Yazılım A.Ş." — with no Turn off (nobody locks the only person out by
        mistake).
     2. Northwind's owner — a TEAM, so the per-grant controls on the owner's row — turns "Can buy"
        on: "Confirm it's you" first (SEC-011; the journey takes the detour a person takes), then
        Turn on… → the confirmation says that every owner is emailed → Give this authority. The
        state reads On after a reload; exactly one grant row, one `auth.member.grant_authority`
        row on it, one `authority.granted` mail per owner. Without a fresh confirmation the same
        press is `step_up_required` and writes nothing. Then Turn off… → Take it away: the journey
        ends with no live grant, as the seed has it.
     3. Northwind's FinOps seat (the gate scenario's coverage seat) sees no grant control at all,
        and only its own email address.
     4. Northwind's owner (Dana, no grant) sees the controls only on an owner's row — her own.

   REMOVED (Round 3 · Stage 3, the demo set): "a one-person company whose owner holds nothing turns
   both on at once" — Meridian was that company, and the demo set has no one-person company without
   its sole-member grants (Bosphorus has both; a personal account holds no grant — one person, for
   themselves).

   Round 4 · Part 2 (debt #48, founder Q2): authority given after T1 waits for compliance's review
   before it trades — a listing does not go live and a buy is refused `authority_review_pending`
   until the review clears (0113). This file grants and takes away; it never trades, so the hold is
   not met here (tests/db/authority-review-trading.test.ts and
   tests/actions/market-seller/authority-review.test.ts hold it). The personal account's texts are
   PROVISIONAL since #82 — in force on the mock bundle the gate runs (lib/auth/personal-texts.ts). */
import 'dotenv/config'
import { expect, test, type Locator, type Page } from '@playwright/test'
import postgres from 'postgres'

import { settingsHref } from '../../lib/settings/sections'
import { signInAs } from '../fixtures/auth'
import { auditHighWater, auditRowsAfter, readDb } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { exactly, msg, type Locale } from '../fixtures/messages'
import { stepUp } from '../fixtures/step-up'

isolateJourney(test)

const BOSPHORUS_OWNER = 'bosphorus-owner@bosphorus.example'
const NORTHWIND_OWNER = 'northwind-owner@northwind.example'
/** The gate scenario's FinOps seat at Northwind (db/seed/demo-set.ts COVERAGE_SEATS). */
const NORTHWIND_FINOPS = 'coverage-finops@northwind.example'

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}
const s = (locale: Locale, key: string) => msg(locale, 'settings', key)

async function userId(email: string): Promise<string> {
  return readDb(async (sql) => (await sql<{ id: string }[]>`SELECT id::text FROM auth."user" WHERE email = ${email}`)[0].id)
}

async function liveGrants(email: string): Promise<string[]> {
  return readDb(async (sql) =>
    (await sql<{ authority: string }[]>`
      SELECT g.authority FROM core.member_grant g JOIN auth."user" u ON u.id = g.user_id
       WHERE u.email = ${email} AND g.revoked_at IS NULL ORDER BY 1`).map((r) => r.authority),
  )
}

/** Take away whatever a failed earlier run left behind, as the owner would (the superuser, as
 *  e2e/fixtures/isolation.ts writes): the journey must start from the seed's state. */
async function clearGrants(email: string): Promise<void> {
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('authority.spec: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  try {
    await sql`
      UPDATE core.member_grant g SET revoked_by = g.user_id, revoked_at = now(), revoke_reason = 'revoked'
        FROM auth."user" u WHERE u.id = g.user_id AND u.email = ${email} AND g.revoked_at IS NULL`
  } finally {
    await sql.end({ timeout: 5 })
  }
}

/** Settings › People with "Who can sell and buy" open over it (W4, B1-R; w4-settings-front.md
 *  §9.3): the grants are the authority sheet's, the one-person sentence the section's.
 *
 *  The sheet is a modal Radix dialog portalled to <body>: once it is open the page under it —
 *  its h1 included — is aria-hidden, so the page is "ready" when the SHEET is drawn, not when a
 *  heading is. A per-owner block of the sheet is `[data-authority-owner="<userId>"]` (the
 *  members page's `[data-authority-controls]` went with /settings/members). */
async function members(page: Page, locale: Locale): Promise<Locator> {
  await page.goto(`/${locale}${settingsHref('people', { sheet: 'authority' })}`)
  const sheet = page.locator('[data-route-sheet="authority"] [data-settings-sheet="authority"]')
  await expect(sheet).toBeVisible()
  return sheet
}

/** A message with the organisation's name put in, as next-intl does. */
const withOrg = (text: string, org: string) => text.replace('{org}', org)
/** The seeded display name (db/seed/demo-set.ts DEMO_ORGS) — what the one-person sentence names. */
const BOSPHORUS_ORG = 'Bosphorus Yazılım A.Ş.'

async function authorityMails(): Promise<number> {
  return readDb(async (sql) => Number((await sql<{ n: string }[]>`SELECT count(*)::text AS n FROM ops.outbox_message WHERE template = 'authority.granted'`)[0].n))
}

test('Bosphorus\'s owner, alone on the account, holds both grants and reads them as one sentence, with no Turn off', async ({ page, context }, info) => {
  const locale = localeOf(info.project.name)
  await signInAs(context, BOSPHORUS_OWNER)
  const sheet = await members(page, locale)
  // The saved state: both grants are live…
  expect(await liveGrants(BOSPHORUS_OWNER)).toEqual(['buy', 'sign'])
  // …and a company of one reads them as one sentence — no table, no role word, no grant row.
  await expect(page.locator('[data-members-solo] [data-authority-line]')).toHaveText(exactly(withOrg(s(locale, 'members.soloLine'), BOSPHORUS_ORG)))
  await expect(sheet.locator('[data-authority-owner]')).toHaveCount(0)
  await expect(page.locator('[data-authority-owner], [data-authority-mode]')).toHaveCount(0)
  // Never a Turn off on a one-person account: nobody locks the only person out by mistake.
  await expect(page.locator('[data-testid^="authority:"]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: exactly(s(locale, 'members.authority.turnOff')) })).toHaveCount(0)
  // No switch: nothing on the page flips before the server agrees (AM-W2-16).
  await expect(page.getByRole('switch')).toHaveCount(0)
})

test('Northwind\'s owner turns "Can buy" on with a fresh confirmation, and off again', async ({ page, context }, info) => {
  const locale = localeOf(info.project.name)
  await clearGrants(NORTHWIND_OWNER)
  try {
    await signInAs(context, NORTHWIND_OWNER)
    const dana = await userId(NORTHWIND_OWNER)
    const sheet = await members(page, locale)
    const buy = sheet.getByTestId(`authority:${dana}:buy`)
    const owner = sheet.locator(`[data-authority-owner="${dana}"]`)

    // Without a fresh confirmation: step_up_required, nothing written.
    const before = await auditHighWater()
    await buy.click()
    await page.getByRole('button', { name: exactly(s(locale, 'members.authority.grantSubmit')) }).click()
    await expect(page.locator('[data-refusal-code="step_up_required"]')).toBeVisible()
    expect(await liveGrants(NORTHWIND_OWNER)).toEqual([])

    // Confirm it's you, then give it.
    await stepUp(page)
    const high = await auditHighWater()
    const outboxBefore = await authorityMails()
    await buy.click()
    const confirm = page.locator('[role="group"][data-confirm="default"]')
    await expect(confirm).toContainText(s(locale, 'members.authority.notice'))
    await page.getByRole('button', { name: exactly(s(locale, 'members.authority.grantSubmit')) }).click()
    await expect(owner.locator('[data-authority="buy"][data-authority-mode="revoke"]')).toBeVisible()
    await page.reload()
    await expect(owner.locator('[data-authority="buy"][data-authority-mode="revoke"]')).toBeVisible()
    await expect(buy).toHaveText(exactly(s(locale, 'members.authority.turnOff')))
    expect(await liveGrants(NORTHWIND_OWNER)).toEqual(['buy'])
    const rows = await auditRowsAfter('auth.member.grant_authority', high)
    expect(rows.filter((r) => r.resource_type === 'member_grant')).toHaveLength(1)
    expect(rows.some((r) => before < Number(r.id) && JSON.stringify(r.detail).includes('password'))).toBe(false)
    expect((await authorityMails()) - outboxBefore).toBe(1) // Northwind has one owner: the person it concerns

    // Off again — the journey leaves no live grant behind.
    await buy.click()
    await page.getByRole('button', { name: exactly(s(locale, 'members.authority.revokeSubmit')) }).click()
    await expect(owner.locator('[data-authority="buy"][data-authority-mode="grant"]')).toBeVisible()
    expect(await liveGrants(NORTHWIND_OWNER)).toEqual([])
  } finally {
    // A failed step must not leave Dana holding a grant: the next journeys meet the seed.
    await clearGrants(NORTHWIND_OWNER)
  }
})

// REMOVED (Round 3 · Stage 3, the demo set): Meridian's owner, alone and holding nothing, turning
// both grants on at once — no one-person company in the demo set is without its sole-member grants.

test('Northwind\'s finops seat sees no grant control and only its own address', async ({ page, context }, info) => {
  const locale = localeOf(info.project.name)
  await signInAs(context, NORTHWIND_FINOPS)
  const sheet = await members(page, locale)
  // The sheet reads the names and "Nothing for you to do." — no control on any owner's block.
  await expect(sheet.locator('[data-sheet-nothing]')).toBeVisible()
  await expect(page.locator('[data-authority-mode]')).toHaveCount(0)
  await expect(page.locator('[data-testid^="authority:"]')).toHaveCount(0)
  await expect(page.getByText(NORTHWIND_FINOPS)).toBeVisible()
  await expect(page.getByText(NORTHWIND_OWNER)).toHaveCount(0)
})

test('Dana sees the grant controls only on an owner\'s row — her own', async ({ page, context }, info) => {
  const locale = localeOf(info.project.name)
  await signInAs(context, NORTHWIND_OWNER)
  const dana = await userId(NORTHWIND_OWNER)
  const sheet = await members(page, locale)
  const controls = sheet.locator('[data-authority-owner]')
  await expect(controls).toHaveCount(1)
  await expect(controls).toHaveAttribute('data-authority-owner', dana)
  await expect(controls.locator('[data-authority-mode="grant"]')).toHaveCount(2)
})
