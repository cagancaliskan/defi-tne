/* "Capacities I want", end to end (Round 3 · Stage 6, lane C; plan Part 4d; 0915 `market.want`).

   A buyer follows an instrument; a seller puts a new offer on it; the follower is told — by mail
   and on the bell — and dismisses the notice:

     1. Anadolu Enerji's Buyer opens the Market on azure_ptu (`routes.market.instrument`) and turns
        on "Tell me when this is offered" in the capacity region's facts line — a switch that saves
        at once ("Saved."); one `market.want` row (side `buy`), nobody told yet;
     2. Northwind's Trader puts a NEW azure_ptu offer on (Sell, one screen — e2e/fixtures/wizard.ts);
        after the response the matcher tells the follower: ONE `want.offered` mail to the buyer that
        names the instrument and never a party, and the row's `notified_at` is stamped;
     3. the buyer's bell and Home carry the row (kind `capacity`, "It is on offer now.") with its
        one button, "Got it": pressed, `seen_at` is stamped and the row goes from Home and the bell.

   Mutates the walkthrough database (a want, an offer, a mail), and the 24-hour cooldown per want
   would keep the second project's run from being told, so it resets the gate scenario when it ends
   (as full-lifecycle.spec.ts does). Every word is read from the messages files. */
import { expect, test, type Browser, type Page } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes } from '../../lib/routes'
import { storageStateFor } from '../fixtures/auth'
import { readDb, resetWalkthroughDatabase } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { exactly, msg, type Locale } from '../fixtures/messages'
import { listViaWizard } from '../fixtures/wizard'

isolateJourney(test)
test.describe.configure({ mode: 'serial', timeout: 180_000 })
test.afterAll(async ({}, info) => {
  info.setTimeout(Math.max(info.timeout, 900_000))
  if (!process.env.E2E_SKIP_RESET) resetWalkthroughDatabase()
})

const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')
const U = WALKTHROUGH.users
const BUYER_TENANT = id(WALKTHROUGH.slice.buyer)
const BUYER_USER = id('user:anadolu-enerji-buyer')
const INSTRUMENT = 'azure_ptu'

type Want = { id: string; notified_at: string | null; notified_ref: string | null; seen_at: string | null }

async function wantOf(): Promise<Want | undefined> {
  return readDb(async (sql) => (await sql<Want[]>`
    SELECT id::text, notified_at::text, notified_ref, seen_at::text FROM market.want
     WHERE tenant_id = ${BUYER_TENANT}::uuid AND user_id = ${BUYER_USER}::uuid AND instrument = ${INSTRUMENT} AND side = 'buy'`)[0])
}

async function offeredMails(): Promise<{ body: string; subject: string }[]> {
  return readDb((sql) => sql<{ body: string; subject: string }[]>`
    SELECT body, subject FROM ops.outbox_message WHERE lower(to_address) = lower(${U.anadoluEnerjiBuyer}) AND template = 'want.offered'`)
}

async function pageAs(browser: Browser, email: string): Promise<Page> {
  const ctx = await browser.newContext({ storageState: await storageStateFor(email, { verify: true }) })
  return ctx.newPage()
}

test('the buyer follows azure_ptu from the capacity region: one switch, saved at once', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const page = await pageAs(browser, U.anadoluEnerjiBuyer)
  await page.goto(`/${locale}${routes.market.instrument(INSTRUMENT)}`)
  const follow = page.locator(`form[data-follow-switch="buy"][data-follow-instrument="${INSTRUMENT}"]`)
  await expect(follow).toBeVisible({ timeout: 20_000 })
  await expect(follow).toContainText(msg(locale, 'market-common', 'follow.offered'))
  const toggle = follow.getByRole('switch')
  if ((await toggle.getAttribute('data-following')) !== 'on') {
    await toggle.click()
    await expect(follow.locator('[data-follow-saved]')).toHaveText(msg(locale, 'market-common', 'follow.saved'), { timeout: 20_000 })
  }
  await expect(toggle).toHaveAttribute('data-following', 'on')
  const want = await wantOf()
  expect(want, 'one market.want row for this person, side buy').toBeTruthy()
  expect(want!.notified_at, 'nobody has been told anything yet').toBeNull()
  await page.context().close()
})

test('a new offer on it: one want.offered mail to the follower, naming no party', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const before = (await offeredMails()).length
  const seller = await pageAs(browser, U.northwindTrader)
  await listViaWizard(seller, { commitment: WALKTHROUGH.slice.commitment, price: WALKTHROUGH.slice.price, units: '1', locale })
  await seller.context().close()

  // The matcher runs after the response (next/server `after`): wait for its row.
  await expect.poll(async () => (await wantOf())?.notified_at ?? null, { timeout: 30_000, message: 'the follower was told' }).not.toBeNull()
  await expect.poll(async () => (await offeredMails()).length, { timeout: 30_000 }).toBe(before + 1)
  const mail = (await offeredMails()).at(-1)!
  // The mail names the instrument and links to the Market opened on it — never a party.
  for (const party of ['Northwind', 'Helen', 'Vasquez']) expect(`${mail.subject} ${mail.body}`, `the mail never names ${party}`).not.toContain(party)
  expect(mail.body, 'it links to the Market opened on the instrument').toContain(routes.market.instrument(INSTRUMENT))
})

test('the bell and Home carry the notice; Got it stamps it seen and takes it away', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const want = await wantOf()
  expect(want?.notified_at, 'the second test told the follower').toBeTruthy()
  const key = `capacity:${want!.id}`
  const page = await pageAs(browser, U.anadoluEnerjiBuyer)

  // Home: the row, its sentence, its one button.
  await page.goto(`/${locale}${routes.register.root}`)
  const row = page.locator(`main [data-work-key="${key}"]`)
  await expect(row).toBeVisible({ timeout: 20_000 })
  await expect(row).toContainText(msg(locale, 'common', 'work.capacity.offered'))
  await expect(row.locator(`form[data-capacity-seen="${want!.id}"]`)).toBeVisible()

  // The bell: the same row.
  await page.locator('[data-inbox-trigger]').first().click()
  const bell = page.locator('[data-inbox-sheet]')
  await expect(bell).toBeVisible()
  const belled = bell.locator(`[data-work-key="${key}"]`)
  await expect(belled).toBeVisible()
  await belled.getByRole('button', { name: exactly(msg(locale, 'common', 'work.capacity.gotIt')) }).click()
  await expect.poll(async () => (await wantOf())?.seen_at ?? null, { timeout: 20_000 }).not.toBeNull()

  // Gone from Home (and the bell) until the next notice.
  await page.goto(`/${locale}${routes.register.root}`)
  await expect(page.locator('main [data-work-list], main h1').first()).toBeVisible()
  await expect(page.locator(`[data-work-key="${key}"]`)).toHaveCount(0)
  await page.context().close()
})
