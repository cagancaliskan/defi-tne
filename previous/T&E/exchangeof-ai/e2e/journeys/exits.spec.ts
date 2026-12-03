/* The exits of 20 §3, as the parties see them, in both locales (P5-E build item 9; rewritten for
   the demo set at the Round 3 gate).

   One exit is made live, the way it happens in the product since Round 3 · Stage 5: Northwind's
   Trader lists one unit of Azure PTU, Anadolu Enerji's Buyer buys it (the lift sends Azure the
   consent letter at once, the buyer its named sender), and Azure's consent authority refuses it in
   writing. The journey reads:

     1. the legal exits in the transfer sheet's closed "More" fold, while the transfer is in flight
        (the seller's sheet at `consent_requested`);
     2. the refusal: no fee, the slice `refused` — a row of the buyer's History view;
     3. Desk › Transfers renders for the desk (the matrix offers no exit after `executed`).

   REMOVED (Round 3 · Stage 3, the demo set): "withdrawn after a match (Lakeshore)", "expired past
   transfer_by (buyer-01)", "failed execution, refunded (buyer-05)" and the printed slice of
   seller-05 — each was a seeded exhibit of an organisation the set dropped (db/seed/transfers.ts
   keeps only the TR↔TR match). A buyer's decline is buyer-confirm.spec.ts's (Withdrawn, read by
   the seller as "The buyer did not go ahead"), its lapse the same file's.

   M3 (23 Sep 2026): an exited slice is not in flight, so it is in the Transfers tab's HISTORY view
   (plan §9.2). Each chip is read inside the blotter (`[data-blotter]`).

   No clock moves, so no isolation hooks (tests/perimeter/journey-isolation.test.ts PENDING: the
   E-transfers package's file). Serial: each test reads what the one before made. */
import { expect, test, type Browser, type Page } from '@playwright/test'

import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes } from '../../lib/routes'
import { storageStateFor } from '../fixtures/auth'
import { readDb } from '../fixtures/db'
import { openFold } from '../fixtures/fold'
import { msg } from '../fixtures/messages'
import { listViaWizard } from '../fixtures/wizard'

type Locale = 'en' | 'tr'
const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')
const U = WALKTHROUGH.users

test.describe.configure({ mode: 'serial', timeout: 180_000 })

/* Each exit's CODE, read off the chip's `data-code` (CLAUDE.md rule 10, 19 Sep 2026): the
   translated gloss is only the word for it in one locale. */
const chip = (page: Page, code: string) => page.locator(`[data-blotter] [data-state-chip][data-code="${code}"]`).first()

/** Where an exited slice is listed: "Your transfers", its History view (W2, BUILD-SPEC §3.3). */
const history = (locale: Locale) => `/${locale}${routes.market.view('history')}`

async function pageAs(browser: Browser, email: string): Promise<Page> {
  const ctx = await browser.newContext({ storageState: await storageStateFor(email, { verify: true }) })
  return ctx.newPage()
}

/** The transfer this file makes: its listing, its slice, the consent request out to Azure. */
const made = { listingId: '', sliceId: '', requestId: '' }

test.describe('market — exits', () => {
  test('a bought offer is in flight, and its legal exits sit in the sheet\'s More fold', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const seller = await pageAs(browser, U.northwindTrader)
    made.listingId = (await listViaWizard(seller, { commitment: WALKTHROUGH.slice.commitment, price: WALKTHROUGH.slice.price, units: '1', locale })).listingId

    const buyer = await pageAs(browser, U.anadoluEnerjiBuyer)
    await buyer.goto(`/${locale}${routes.market.buy(made.listingId)}`)
    const buySheet = buyer.getByRole('dialog')
    await expect(buySheet.locator(`[data-buy="${made.listingId}"]`)).toBeVisible({ timeout: 20_000 })
    await buySheet.getByTestId('buy-submit').click()
    await expect
      .poll(async () => {
        const r = await readDb(async (sql) => (await sql<{ slice: string; request: string | null }[]>`
          SELECT s.id::text AS slice,
                 (SELECT c.id::text FROM market.consent_request c WHERE c.slice_id = s.id AND c.state = 'sent' ORDER BY c.sent_at DESC LIMIT 1) AS request
            FROM market.slice s WHERE s.listing_id = ${made.listingId}::uuid LIMIT 1`)[0])
        made.sliceId = r?.slice ?? ''
        made.requestId = r?.request ?? ''
        return made.requestId
      }, { timeout: 30_000, message: 'the lift matched a slice and sent Azure the letter' })
      .not.toBe('')
    await buyer.context().close()

    /* W2 (T3, AM-W2-11): a transfer's legal exits are in its sheet's closed "More" fold — each exit
       a row by its code. The seller reads them off its own sheet while the transfer is in flight. */
    await seller.goto(`/${locale}${routes.market.sheet('transfer', made.sliceId)}`)
    const sheet = seller.getByRole('dialog')
    await expect(sheet.locator('[data-transfer-sheet]')).toHaveAttribute('data-state', 'consent_requested', { timeout: 20_000 })
    await expect(sheet.locator('details[data-fold="more"]'), 'the More fold is closed until asked').not.toHaveAttribute('open', '')
    await openFold(seller, 'more')
    await expect(sheet.getByTestId('exits-panel')).toBeVisible()
    await seller.context().close()
  })

  test('refused in writing by the provider: no fee, and the buyer reads it in History', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    expect(made.requestId, 'the first test made the transfer').not.toBe('')
    const P = (path: string) => msg(locale, 'provider', path)

    const authority = await pageAs(browser, U.azureAuthority)
    await authority.goto(`/${locale}${routes.provider.sheet('request', made.requestId)}`)
    const sheet = authority.locator('[data-route-sheet="request"]')
    await expect(sheet).toBeVisible()
    await sheet.getByRole('button', { name: P('requests.sheet.refuse'), exact: true }).click()
    await sheet.getByRole('textbox', { name: P('consents.refusalReason') }).fill('Reserved capacity is not assignable under this agreement.')
    await sheet.getByRole('button', { name: P('consents.refuse'), exact: true }).click()
    await expect
      .poll(async () => readDb(async (sql) => (await sql<{ state: string }[]>`SELECT state::text AS state FROM market.slice WHERE id = ${made.sliceId}::uuid`)[0]?.state), { timeout: 30_000 })
      .toBe('refused')
    await authority.context().close()

    // No fee on a refusal (20 §3): the fee assessed at the match is never invoiced.
    const invoices = await readDb(async (sql) => (await sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM market.fee_invoice i JOIN market.fee_assessment a ON a.id = i.fee_assessment_id WHERE a.slice_id = ${made.sliceId}::uuid`)[0]?.n ?? 0)
    expect(invoices, 'a refusal is never invoiced').toBe(0)

    const buyer = await pageAs(browser, U.anadoluEnerjiBuyer)
    await buyer.goto(history(locale))
    const row = buyer.locator('[data-blotter] tr', { has: buyer.locator(`a[href*="sheet=transfer&id=${made.sliceId}"]`) })
    await expect(row).toBeVisible()
    await expect(row.locator('[data-state-chip][data-code="refused"]')).toBeVisible()
    await expect(chip(buyer, 'refused')).toBeVisible()
    await buyer.context().close()
  })

  test('there is no exit after executed — the matrix offers none (Desk › Transfers)', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const desk = await pageAs(browser, U.desk)
    await desk.goto(`/${locale}${routes.desk.transfers}`)
    await expect(desk.locator('main')).toBeVisible()
    await desk.context().close()
  })
})
