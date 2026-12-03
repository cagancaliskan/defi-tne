/* The buyer's confirmation of a Mode 1 price and units, as each seat meets it (founder decision
   4, D4; founder answer Q-F5; W2-L8; decisions/buyer-confirm.md §11 e2e).

   Every seat signs in for real — no seat switching anywhere (founder answer 3). The journey runs
   on the walkthrough database and MUTATES it: Anadolu Enerji turns the option on, Northwind's
   Trader lists a ten-unit Azure PTU offer (Mode 1, desk-priced, one slice of all its units), and
   the desk matches it to Anadolu Enerji three times — declined, left to lapse, confirmed. So it resets
   the walkthrough database when it ends (`resetWalkthroughDatabase`, as full-lifecycle.spec.ts
   does) and restores the clocks (`isolateJourney`). Run alone on the database, at the closing
   gate.

   WHY A RULE FLIP (Round 3 · Stage 5; ADR-0015). azure_ptu is posted by default, and a posted
   offer is bought by the buyer's own press — there is no desk match and no confirmation. So test
   2 first has the ops admin change the azure_ptu rule to desk-priced through Admin › Rules (the
   SEC-041 path: the open row is closed and a successor opened, at a strictly later instant), and
   then lists. `resetWalkthroughDatabase` puts the rule back with everything else.

   WHY ITS OWN OFFER. A Mode 1 match takes the whole offer, and the seed's listed Northwind offer
   (`listing:northwind:azure-ptu`) is 1,000 PTU-months: the buyer taking it would hold over half
   of the instrument's quarter (the closing gate's refusal read
   `share 0.5882 > 0.20`), so the buyer-concentration cap (08 §2.1, 20% once five slices exist)
   refuses it `buyer_concentration` — a control working, not a fixture to lean on. Ten units
   (the walkthrough's own slice, WALKTHROUGH.slice) sit far inside the cap, as
   full-lifecycle.spec.ts step 3 does.

     1  SETTING   Anadolu Enerji's owner: Settings › People › "Turn on…" → "Turn on" is refused
                  `step_up_required`; after "Confirm it's you" the row reads On · turned on by …;
                  every owner and admin was told.
     2  WAITING   Northwind's Trader lists ten units through Sell (e2e/fixtures/wizard.ts).
                  The desk matches in its transfer sheet: the question says the buyer confirms
                  first; Desk › Today lists the transfer as waiting on someone else, with no
                  control, and its sheet offers no letter.
     3  DECLINE   The buyer officer declines from the sheet's More fold ("The price"): Withdrawn;
                  Northwind's Trader reads "The buyer did not go ahead"; the desk's transfer sheet
                  says "The buyer declined: the price."
     4  LAPSE     Matched again; the clock passes the deadline and the due jobs run: Expired, "Not
                  confirmed in time"; the three reminders were queued before it.
     5  CONFIRM   Matched again; Home's row "Confirm price and units" opens the sheet; an unticked
                  press keeps it pending and moves focus to the tick; tick and confirm → "Confirmed
                  by Elif Şimşek…" and "View the document →"; the desk can now ask the provider.
                  At 390 × 760 the act's words, the signing-as line, the tick and the button stack;
                  axe scans the sheet with the act open.

   THE SEATS (Round 3 · Stage 3, the demo set — db/seed/demo-set.ts): the buyer is Anadolu Enerji
   (its owner Selin Tanrıkulu turns the option on; its Buyer Elif Şimşek declines, lapses and
   confirms), the seller is Northwind's Trader (Helen Vasquez). Lakeshore and Northwind's signer went
   with the organisations and the seat the demo set dropped. */
import 'dotenv/config'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import postgres from 'postgres'

import { id } from '../../db/seed/ids'
import { epoch, WALKTHROUGH } from '../../db/seed/scenario'
import { routes } from '../../lib/routes'
import { signInAs } from '../fixtures/auth'
import { readDb, resetWalkthroughDatabase } from '../fixtures/db'
import { openFold } from '../fixtures/fold'
import { isolateJourney, syncServerClock } from '../fixtures/isolation'
import { exactly, msg, type Locale } from '../fixtures/messages'
import { stepUp } from '../fixtures/step-up'
import { listViaWizard } from '../fixtures/wizard'

isolateJourney(test)
test.describe.configure({ mode: 'serial' })
test.afterAll(() => resetWalkthroughDatabase())

const BUYER_OWNER = WALKTHROUGH.users.anadoluEnerjiOwner
const BUYER = WALKTHROUGH.users.anadoluEnerjiBuyer
const SELLER = WALKTHROUGH.users.northwindTrader
const DESK = WALKTHROUGH.users.desk
const BUYER_TENANT = id(WALKTHROUGH.slice.buyer)
/** The seeded names (db/seed/demo-set.ts DEMO_SEATS) the sheets print. */
const BUYER_OWNER_NAME = 'Selin Tanrıkulu'
const BUYER_NAME = 'Elif Şimşek'
/** The commitment Northwind's Trader sells from, and the walkthrough's demo price and slice size
 *  (db/seed/scenario.ts WALKTHROUGH.slice): inside the corridor, and — since a Mode 1 match
 *  takes every unit of its offer — inside the buyer-concentration cap (see the header). */
const COMMITMENT = 'commitment:northwind:azure-ptu'
const PRICE = '96'
const UNITS = '10'
/** The offer test 2 lists; every later step matches and reads this one. */
let LISTING = ''
/** The slice test 2's match made, which test 3 declines. */
let WAITING = ''

const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')
const ROOT = join(__dirname, '..', '..')

async function as(context: BrowserContext, email: string): Promise<void> {
  await context.clearCookies()
  await signInAs(context, email)
}

/** The business clock, moved as the superuser the way e2e/fixtures/isolation.ts writes it, then
 *  re-read by the server. */
async function setClock(at: Date): Promise<void> {
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('buyer-confirm.spec: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  try {
    await sql.begin(async (tx) => {
      const t = tx as unknown as ReturnType<typeof postgres>
      await t`SELECT set_config('app.env', 'dev', true)`
      await t`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${at}, now())
              ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at, set_at = EXCLUDED.set_at`
    })
  } finally {
    await sql.end({ timeout: 5 })
  }
  await syncServerClock()
}

/** One second after the later of the epoch and the newest azure_ptu row: the next strictly later
 *  instant a mode change may happen at (the rule's EXCLUDE and CHECK constraints read it). */
async function nextInstant(): Promise<Date> {
  const epochIso = epoch().toISOString()
  const at = await readDb(async (sql) => (await sql<{ at: Date }[]>`
    SELECT greatest(max(effective_from), ${epochIso}::timestamptz) + interval '1 second' AS at
      FROM market.instrument_rule WHERE instrument = 'azure_ptu'`)[0]?.at)
  if (!at) throw new Error('buyer-confirm.spec: no azure_ptu rule')
  return new Date(at)
}

/** The open azure_ptu rule, desk-priced: the ops admin changes it in its sheet over Admin › Rules,
 *  where "Change how it is priced…" asks first. A rule already at desk is left alone. */
async function azureToDesk(page: Page, context: BrowserContext, locale: Locale): Promise<void> {
  const openRule = () => readDb(async (sql) => (await sql<{ id: string; price_mode: string }[]>`
    SELECT id::text AS id, price_mode::text AS price_mode FROM market.instrument_rule WHERE instrument = 'azure_ptu' AND effective_to IS NULL`)[0])
  const rule = await openRule()
  expect(rule, 'exactly one azure_ptu rule is open').toBeTruthy()
  if (rule!.price_mode === 'desk') return
  await setClock(await nextInstant())
  await as(context, WALKTHROUGH.users.opsAdmin)
  await page.goto(`/${locale}${routes.admin.rule(rule!.id)}`)
  await page.getByTestId(`change-rule-${rule!.id}`).click()
  const form = page.locator('form', { has: page.locator(`input[name="ruleId"][value="${rule!.id}"]`) })
  await expect(form, 'the rule has its mode form').toHaveCount(1)
  await form.locator('select[name="priceMode"]').selectOption('desk')
  await form.locator('button[type="submit"]').click()
  await expect.poll(async () => (await openRule())?.price_mode, { timeout: 20_000, message: 'the open azure_ptu rule reads desk' }).toBe('desk')
}

function runJob(kind: string): void {
  execFileSync('pnpm', ['jobs', 'run', kind], { cwd: ROOT, env: process.env, stdio: 'pipe', timeout: 120_000 })
}

/** A slice of the Azure PTU offer, and its confirmation. By ID, never "the newest": the e2e
 *  business clock is pinned (MOCK_CLOCK), so every match of the offer has the same `matched_at`
 *  and `ORDER BY matched_at DESC LIMIT 1` returned whichever tied row came first — test 4 read
 *  test 3's declined slice instead of its own (closing gate: "pending" expected, "declined"). */
async function sliceOf(slice: string): Promise<{ slice: string; state: string; bc: string | null; dueAt: Date | null }> {
  return readDb(async (sql) => {
    const [r] = await sql<{ slice: string; state: string; bc: string | null; due_at: Date | null }[]>`
      SELECT s.id::text AS slice, s.state::text AS state, bc.state AS bc, bc.due_at
        FROM market.slice s LEFT JOIN market.buyer_confirmation bc ON bc.slice_id = s.id
       WHERE s.id = ${slice}::uuid`
    if (!r) throw new Error(`buyer-confirm.spec: slice ${slice} is not in the database`)
    return { slice: r.slice, state: r.state, bc: r.bc, dueAt: r.due_at }
  })
}

/** Every slice of the offer test 2 listed. */
async function slicesOfOffer(): Promise<string[]> {
  if (!LISTING) throw new Error('buyer-confirm.spec: test 2 lists the offer the later steps read')
  return readDb(async (sql) => (await sql<{ id: string }[]>`SELECT id::text AS id FROM market.slice WHERE listing_id = ${LISTING}::uuid`).map((r) => r.id))
}

/** The desk matches the offer to the buyer (Anadolu Enerji); answers the slice THIS match made (the one slice of
 *  the offer that was not there before the press), once its confirmation is pending. */
async function deskMatches(page: Page, locale: Locale): Promise<string> {
  const before = new Set(await slicesOfOffer())
  // Wave 5 (W5-L2): the match is made in the desk's transfer sheet, at its match step. Match on
  // the buyer's row only ASKS; the units and the price are inside the question (D-S3).
  await page.goto(`/${locale}${routes.desk.sheet('transfer', LISTING)}&step=match`)
  const row = page.locator('form', { has: page.locator(`input[name="buyerTenantId"][value="${BUYER_TENANT}"]`) })
  const match = row.locator(`[data-match-buyer="${BUYER_TENANT}"]`)
  /* The sheet draws four ready buyers and folds the rest under "Show {n} more" (W5-L2,
     READY_SHOWN); the buyers sort by name, so the buyer may be in the fold. The body
     streams in, so the row is waited for before the fold is looked at. */
  await expect(match).toBeAttached({ timeout: 20_000 })
  if ((await page.locator(`details[data-fold="more-buyers"] [data-match-buyer="${BUYER_TENANT}"]`).count()) > 0) await openFold(page, 'more-buyers')
  await match.click()
  // The buyer confirms first: the question says so (0606).
  await expect(row.locator('[data-confirm]')).toContainText(msg(locale, 'desk', 'matching.buyerConfirms'))
  await row.locator('input[name="units"]').fill(UNITS)
  await row.locator('input[name="pricePerUnit"]').fill(PRICE)
  await row.locator('button[type="submit"]').click()
  await expect(page.locator('[data-decided]')).toBeVisible()
  let made: string[] = []
  await expect.poll(async () => (made = (await slicesOfOffer()).filter((s) => !before.has(s))).length, { timeout: 30_000 }).toBe(1)
  await expect.poll(async () => (await sliceOf(made[0])).bc, { timeout: 30_000 }).toBe('pending')
  return made[0]
}

const sheet = (locale: Locale, slice: string) => `/${locale}${routes.market.sheet('transfer', slice)}`

/** Open the slice's transfer sheet and wait for its BODY. The sheet streams in behind a loading
 *  ghost, and its folds (More, Details) exist only once the body is drawn; `openFold` is tolerant
 *  of a fold that is not there yet, so opening it before the body landed was a silent no-op and
 *  the control inside stayed hidden (closing gate, test 3: "element is not visible", 30 s). */
async function openTransfer(page: Page, locale: Locale, slice: string, state?: string): Promise<void> {
  await page.goto(sheet(locale, slice))
  const body = page.getByRole('dialog').locator('[data-transfer-sheet]')
  await expect(body).toBeVisible({ timeout: 20_000 })
  if (state) await expect(body).toHaveAttribute('data-state', state)
}

test('1 · the owner turns the option on, after confirming it is them', async ({ page, context }, info) => {
  const locale = localeOf(info.project.name)
  await as(context, BUYER_OWNER)
  // W4 (B1-R): the option's row is on Settings › People.
  await page.goto(`/${locale}${routes.settings.section('people')}`)
  const row = page.locator('[data-buyer-confirmation]')
  await expect(row).toHaveAttribute('data-buyer-confirmation', 'off')
  await expect(page.getByRole('switch')).toHaveCount(0)

  await page.getByTestId('buyer-confirmation-trigger').click()
  await page.getByRole('button', { name: exactly(msg(locale, 'settings', 'buyerConfirm.onConfirm')) }).click()
  await expect(page.locator('[data-refusal-code="step_up_required"]')).toBeVisible()

  await stepUp(page)
  await page.getByTestId('buyer-confirmation-trigger').click()
  await page.getByRole('button', { name: exactly(msg(locale, 'settings', 'buyerConfirm.onConfirm')) }).click()
  await expect(page.locator('[data-buyer-confirmation="on"]')).toBeVisible()
  await expect(page.locator('[data-buyer-confirmation-state="on"]')).toContainText(BUYER_OWNER_NAME)

  const told = await readDb(async (sql) => (await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.outbox_message WHERE template = 'security.buyer_confirmation_changed'`)[0].n)
  expect(told).toBeGreaterThanOrEqual(1)
})

test('2 · the desk matches and waits for the buyer', async ({ page, context }, info) => {
  // The rule change, the listing and the match: more than a listing alone.
  test.setTimeout(180_000)
  const locale = localeOf(info.project.name)
  // A Mode 1 offer needs a desk-priced rule (azure_ptu is posted by default; see the header).
  await azureToDesk(page, context, locale)
  // The offer: Northwind's Trader sells ten units on the one Sell screen, the way every journey lists.
  await as(context, SELLER)
  LISTING = (await listViaWizard(page, { commitment: COMMITMENT, price: PRICE, units: UNITS, locale })).listingId
  await as(context, DESK)
  const slice = await deskMatches(page, locale)
  WAITING = slice
  // Desk › Today: the transfer waits on the buyer — a row with no button, under "Waiting on
  // someone else" — and its sheet offers no letter yet.
  await page.goto(`/${locale}${routes.desk.root}`)
  const waiting = page.locator(`[data-work-key="confirm_wait:${slice}"]`)
  await expect(waiting).toBeVisible()
  await expect(waiting.locator('[data-work-action], button, input, select')).toHaveCount(0)
  await page.goto(`/${locale}${routes.desk.sheet('transfer', slice)}`)
  await expect(page.locator('[data-desk-transfer-sheet]')).toHaveAttribute('data-step', 'confirm_wait')
  await expect(page.locator(`form:has(input[name="sliceId"][value="${slice}"])`)).toHaveCount(0)
})

test('3 · the buyer declines: no cost, the seller reads one neutral word, the desk the reason', async ({ page, context }, info) => {
  const locale = localeOf(info.project.name)
  const slice = WAITING
  expect(slice, 'test 2 made the waiting slice').not.toBe('')
  await as(context, BUYER)
  await openTransfer(page, locale, slice, 'matched')
  await openFold(page, 'more')
  await page.getByTestId('decline-transfer-trigger').click()
  await page.getByTestId('decline-transfer-reason').click()
  await page.getByRole('option', { name: exactly(msg(locale, 'transfers', 'buyerConfirm.decline.reasons.price')) }).click()
  await page.getByTestId('decline-transfer-submit').click()
  await expect.poll(async () => (await sliceOf(slice)).state, { timeout: 30_000 }).toBe('withdrawn')

  await as(context, SELLER)
  // SECURITY-R2 SEC2-036 (H-10): the seller's sheet, chip and history name one neutral exit —
  // never `withdrawn` (a decline) against `expired` (a lapse).
  await openTransfer(page, locale, slice, 'buyer_did_not_go_ahead')
  const sellerSheet = page.getByRole('dialog')
  await expect(sellerSheet.locator('[data-sheet-status] [data-state-chip][data-code="buyer_did_not_go_ahead"]')).toBeVisible()
  await expect(sellerSheet.locator('[data-history] [data-code="withdrawn"]')).toHaveCount(0)
  await openFold(page, 'details')
  await expect(page.locator('details[data-fold="details"] [data-code="buyer_did_not_go_ahead"]')).toHaveText(exactly(msg(locale, 'transfers', 'exitReason.buyerDidNotGoAhead')))

  await as(context, DESK)
  await page.goto(`/${locale}${routes.desk.sheet('transfer', LISTING)}&step=match`)
  await expect(page.locator('[data-buyer-declined="price"]')).toBeVisible()
})

test('4 · nobody confirms in time: reminded three times, then expired at no cost', async ({ page, context }, info) => {
  // A match, four clock moves and four job runs (each a `pnpm jobs run` process): more than the
  // default 30 s, as test 2's listing is.
  test.setTimeout(180_000)
  const locale = localeOf(info.project.name)
  await as(context, DESK)
  const slice = await deskMatches(page, locale)
  const { dueAt } = await sliceOf(slice)
  expect(dueAt).not.toBeNull()
  const due = (dueAt as Date).getTime()
  for (const hoursBefore of [24, 4, 1]) {
    await setClock(new Date(due - hoursBefore * 3_600_000 + 60_000))
    runJob('transfer_by_expiry')
  }
  const reminders = await readDb(async (sql) =>
    (await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.outbox_message WHERE template = 'transfer.confirm_due' AND to_address = ${BUYER}`)[0].n,
  )
  expect(reminders).toBeGreaterThanOrEqual(3)

  await setClock(new Date(due + 60_000))
  runJob('transfer_by_expiry')
  await expect.poll(async () => (await sliceOf(slice)).state, { timeout: 30_000 }).toBe('expired')

  await as(context, BUYER)
  await openTransfer(page, locale, slice)
  await openFold(page, 'details')
  await expect(page.locator('[data-code="confirmation_lapsed"]')).toHaveText(exactly(msg(locale, 'transfers', 'exitReason.confirmation_lapsed')))

  // The seller reads the lapse exactly as it read the decline in test 3 (SEC2-036, H-10).
  await as(context, SELLER)
  await openTransfer(page, locale, slice, 'buyer_did_not_go_ahead')
  await expect(page.getByRole('dialog').locator('[data-sheet-status] [data-state-chip][data-code="buyer_did_not_go_ahead"]')).toBeVisible()
  await expect(page.getByRole('dialog').locator('[data-history] [data-code="expired"]')).toHaveCount(0)
})

test('5 · the buyer confirms from Home; the words are signed as shown; the desk may ask the provider', async ({ page, context }, info) => {
  test.setTimeout(120_000)
  const locale = localeOf(info.project.name)
  await as(context, DESK)
  const slice = await deskMatches(page, locale)

  await as(context, BUYER)
  await page.goto(`/${locale}`)
  await page.getByRole('link', { name: exactly(msg(locale, 'common', 'work.action.confirmTerms')) }).first().click()
  const act = page.locator('[data-legal-act="buyer_confirmation"]')
  await expect(act).toBeVisible({ timeout: 20_000 })
  await expect(act.locator('[data-signing-as]')).toContainText(BUYER_NAME)

  // An unticked press signs nothing and moves focus to the tick.
  await act.getByTestId('buyer-confirm-submit').click()
  await expect(act.getByText(msg(locale, 'common', 'sign.tickFirst'))).toBeVisible()
  await expect(act.getByTestId('buyer-confirm-tick')).toBeFocused()
  expect((await sliceOf(slice)).bc).toBe('pending')

  // At phone width the act stacks: words, signing-as, tick, button — top to bottom.
  await page.setViewportSize({ width: 390, height: 760 })
  const words = await act.locator('[data-act-words]').boundingBox()
  const signing = await act.locator('[data-signing-as]').boundingBox()
  const tick = await act.getByTestId('buyer-confirm-tick').boundingBox()
  const submit = await act.getByTestId('buyer-confirm-submit').boundingBox()
  expect(words && signing && tick && submit).toBeTruthy()
  expect((words as { y: number }).y).toBeLessThan((signing as { y: number }).y)
  expect((signing as { y: number }).y).toBeLessThan((tick as { y: number }).y)
  expect((tick as { y: number }).y).toBeLessThan((submit as { y: number }).y)
  const axe = await new AxeBuilder({ page }).include('[data-legal-act="buyer_confirmation"]').analyze()
  expect(axe.violations.map((v) => v.id)).toEqual([])
  await page.setViewportSize({ width: 1440, height: 900 })

  await act.getByTestId('buyer-confirm-tick').click()
  await act.getByTestId('buyer-confirm-submit').click()
  await expect.poll(async () => (await sliceOf(slice)).bc, { timeout: 30_000 }).toBe('confirmed')
  await page.goto(sheet(locale, slice))
  await expect(page.getByText(BUYER_NAME).first()).toBeVisible()
  await page.getByRole('link', { name: new RegExp(msg(locale, 'transfers', 'buyerConfirm.viewDocument')) }).click()
  await expect(page).toHaveURL(/\/market\/documents\/[0-9a-f-]{36}/)

  await as(context, DESK)
  await page.goto(`/${locale}${routes.desk.root}`)
  await expect(page.locator(`[data-work-key="letter:${slice}"]`)).toBeVisible()
  await page.goto(`/${locale}${routes.desk.sheet('transfer', slice)}`)
  await expect(page.locator(`form:has(input[name="sliceId"][value="${slice}"])`)).toBeVisible()
})
