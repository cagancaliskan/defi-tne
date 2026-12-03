/* Sell capacity, driven end to end — one helper for every journey that needs a listing to exist
   the way a seller makes one (22 Sep 2026, plan v4.1 §2.4; Sell in ONE screen since Round 3 ·
   Stage 4, plan 3b).

   Extracted from e2e/journeys/market-seller.spec.ts, which uses it, so the screen is written down
   once: e2e/journeys/workspace.spec.ts, full-lifecycle.spec.ts, market-happy.spec.ts and
   buyer-confirm.spec.ts list through the same path, and a renamed test id fails in one place.

     ?commitment=<id>   every check met (`[data-checklist="ready"]`) → units → (a probe receipt
                        in the "Speed up the ownership check" fold, where the instrument needs one)
                        → the price → "Anything unusual about where this capacity came from?" No →
                        (the acquisition channel, only when no provider account is linked) → ONE
                        tick → "Put it on offer" → the transfer sheet at `listed`

   What it asserts on the way is what is true of EVERY run: the screen lands (its `sell-screen-*`
   root), the checklist reads ready, the consequence line sits above the button, and the live
   total is the screen's one full figure. The forward-date tripwire (20 §10) is opt-in
   (`refuseForwardDate`): it writes an audit row, so a journey that is not about it should not
   pay for it.

   THE LANDING. The record is a sheet over the Market: `/market?sheet=transfer&id=<uuid>`
   (lib/actions/market-seller/wizard.ts `finishOffer` → `routes.market.sheet('transfer', id)`).
   A Radix sheet portals to <body>, outside `main`, so the record is read inside
   `getByRole('dialog')`, and the listing id is read from the query string. An offer that waits
   (the desk's ownership check, compliance) stays on the Sell page (`sell-screen-status`). */
import { expect, type Page } from '@playwright/test'

import { id } from '../../db/seed/ids'

export type Locale = 'en' | 'tr'

export type WizardListing = {
  /** A seed name from db/seed/ids.ts (`commitment:northwind:azure-ptu`) or a commitment uuid. */
  commitment: string
  /** The price entered on the Sell screen — inside the commitment's corridor for a listing that should
   *  reach the market. On a `posted` instrument it becomes the listing's ask. */
  price: string
  /** Units offered. Default one unit: the smallest listing, the smallest bite of the cap. */
  units?: string
  /** A rate-limit probe receipt (OpenAI GC, Anthropic PT: the weak instruments). */
  receipt?: string
  /** The locale the flow is walked in. Default `en`. */
  locale?: Locale
  /** Try a delivery start in 2027 first and assert it is refused `future_delivery_requested`. */
  refuseForwardDate?: boolean
}

export type SellScreen = 'pick' | 'sell' | 'status'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

/** The screen is on screen: its root carries `data-sell-screen`. */
export async function expectSellScreen(page: Page, screen: SellScreen): Promise<void> {
  await expect(page.getByTestId(`sell-screen-${screen}`)).toBeVisible({ timeout: 30_000 })
}

/** Kept for callers of the eight-step wizard: every step is the one Sell screen now. */
export async function expectWizardStep(page: Page, _step: string): Promise<void> {
  await expectSellScreen(page, 'sell')
}

/** Walk Sell as the signed-in seller of `page` and land on the new listing's transfer sheet at
 *  `listed`. Returns the listing id read from the sheet's URL. */
export async function listViaWizard(page: Page, listing: WizardListing): Promise<{ listingId: string }> {
  const locale = listing.locale ?? 'en'
  const commitmentId = UUID.test(listing.commitment) ? listing.commitment : id(listing.commitment)

  await page.goto(`/${locale}/market/transfers/new?commitment=${commitmentId}`)
  await expectSellScreen(page, 'sell')
  await expect(page.locator('[data-checklist="ready"]')).toBeVisible()

  // The refused control: a delivery start after today is logged and refused (20 §10).
  if (listing.refuseForwardDate) await refuseForwardDate(page)

  const form = page.getByTestId('sell-form')
  await form.getByTestId('units').fill(listing.units ?? '1')
  if (listing.receipt) {
    await form.locator('[data-fold="probe-receipt"] summary').click()
    await form.getByTestId('receipt').fill(listing.receipt)
  }
  await form.getByTestId('price').fill(listing.price)
  // The live total is the one full figure, recomputed as the seller types.
  await expect(form.locator('[data-sell-total]')).toBeVisible()
  // Nothing unusual: the declaration is filled from the commitment and the provider's answer.
  await form.getByTestId('unusual-no').click()
  if (await form.locator('[data-channel]').count()) {
    await form.getByTestId('channel').click()
    await page.getByRole('option').first().click()
  }
  await expect(form.locator('[data-consequence]')).toBeVisible()
  await form.getByTestId('confirm-sell').check()
  await form.getByTestId('submit-sell').click()

  // intake → attested → kyb_cleared → consent_precheck → listed, then the transfer sheet.
  await expect(page).toHaveURL(new RegExp(`/${locale}/market\\?sheet=transfer&id=[0-9a-f-]{36}$`), { timeout: 60_000 })
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible({ timeout: 30_000 })
  // The sheet states its record's state on its root (`[data-transfer-sheet][data-state]` — the
  // listing's while no slice exists; market/_sheets/transfer.tsx).
  await expect(sheet.locator('[data-transfer-sheet]')).toHaveAttribute('data-state', 'listed', { timeout: 30_000 })

  const listingId = new URL(page.url()).searchParams.get('id') ?? ''
  expect(listingId, 'the sheet names the new listing by its uuid').toMatch(UUID)
  return { listingId }
}

/** The delivery-start control (unchanged, C2) refuses a date after today and says why. */
export async function refuseForwardDate(page: Page): Promise<void> {
  await page.getByTestId('requested-on').fill('2027-01-04')
  await page.getByTestId('submit-delivery-start').click()
  await expect(page.getByTestId('tripwire-text')).toBeVisible()
  await expect(page.getByTestId('delivery-start').getByTestId('refusal')).toHaveAttribute('data-code', 'future_delivery_requested')
}
