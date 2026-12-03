/* The request for prices, in both locales (05 §4.5; 20 §4; ADR-12; rewritten for the demo set at
   the Round 3 gate).

   openai_gc is the one instrument priced by request (Round 3 · Stage 5, ADR-0015: azure_ptu,
   vertex_gsu, neocloud_top and anthropic_pt are posted; bedrock_pt stays with the desk). The demo
   set seeds no request (plan Part 4b: "create live in a demo"), so the journey asks for one:

     1. Anadolu Enerji's Buyer asks for prices on openai_gc from its sheet (`?i=openai_gc&sheet=ask`)
        — the units, one button — and the sheet becomes the new request's own, open, sealed: no
        quote and no price before the deadline, the only dollar amount on it the units asked for;
        one `market.rfq` row, open, with no quote.
     2. Bosphorus (one person who buys alone) sees its TR↔TR match (the seed's `try-match`, a desk
        deal) at `matched` in Open, its sheet saying the provider has not been asked yet.

   REMOVED (Round 3 · Stage 3, the demo set): the seeded Lakeshore request with two sealed quotes,
   Bosphorus's accepted-quote match against seller-04, and buyer-03's unverified payment method —
   exhibits of organisations the set dropped. The payment method is taken inside the Buy sheet now
   (Round 3 · Stage 5; market-happy.spec.ts).

   Sign-in is through the UI with the seeded credentials (docs/demo-accounts.md).

   M3 (23 Sep 2026): a record opens as a sheet over the market workspace (`?sheet=request|transfer
   &id=`) — a Radix dialog portalled to <body>, so everything about the record is read inside
   getByRole('dialog'), and "no price" is asserted of the dialog alone (the board beside it quotes
   offers in dollars by design). */
import { expect, test, type Page } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes } from '../../lib/routes'
import { readDb } from '../fixtures/db'
import { openFold } from '../fixtures/fold'
import { msg } from '../fixtures/messages'

const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')

type Locale = 'en' | 'tr'

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

async function signIn(page: Page, locale: Locale, email: string): Promise<void> {
  await page.goto(`/${locale}/login`)
  await page.getByLabel(locale === 'tr' ? 'E-posta' : 'Email').fill(email)
  await page.getByLabel(locale === 'tr' ? 'Parola' : 'Password', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: locale === 'tr' ? 'Giriş yap' : 'Sign in' }).click()
  await expect(page).not.toHaveURL(new RegExp(`/${locale}/login$`))
}

test.describe('rfq — asked for live, sealed until the deadline', () => {
  test('the buyer asks for prices on openai_gc; the request is open, with no quote and no price', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const buyerTenant = id(WALKTHROUGH.slice.buyer)
    const openBefore = await readDb(async (sql) => (await sql<{ id: string }[]>`
      SELECT id::text AS id FROM market.rfq WHERE tenant_id = ${buyerTenant}::uuid`).map((r) => r.id))
    await signIn(page, locale, WALKTHROUGH.users.anadoluEnerjiBuyer)

    await page.goto(`/${locale}${routes.market.ask('openai_gc')}`)
    const ask = page.getByRole('dialog')
    const form = ask.locator('[data-rfq-form]').first()
    await expect(form).toBeVisible({ timeout: 20_000 })
    const units = form.locator('input[name="units"]')
    const lot = await units.getAttribute('data-min-lot')
    await units.fill(lot && Number(lot) > 0 ? String(Number(lot) * 2) : '50000')
    await ask.getByTestId('ask-submit').click()

    // On `ok` the sheet replaces itself with the new request's sheet.
    let rfqId = ''
    await expect
      .poll(async () => {
        const rows = await readDb(async (sql) => (await sql<{ id: string }[]>`
          SELECT id::text AS id FROM market.rfq WHERE tenant_id = ${buyerTenant}::uuid AND state = 'open'`).map((r) => r.id))
        rfqId = rows.find((r) => !openBefore.includes(r)) ?? ''
        return rfqId
      }, { timeout: 30_000, message: 'one new open request' })
      .not.toBe('')
    await expect(page).toHaveURL(new RegExp(`[?&]sheet=request&id=${rfqId}`), { timeout: 30_000 })
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('[data-request-sheet]')).toHaveAttribute('data-state', 'open', { timeout: 20_000 })
    const quotes = await readDb(async (sql) => (await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM market.quote WHERE rfq_id = ${rfqId}::uuid`)[0]?.n ?? -1)
    expect(quotes, 'a new request carries no quote').toBe(0)

    /* The sealed view names a count but never a price or a seller. openai_gc is sold in USD of
       committed spend, so the size of the request is itself a dollar amount — its one full
       <Figure> — without being a price: every dollar amount in the dialog is the units-requested
       figure; none is a quote. The positive check keeps the exemption from being vacuous. */
    const unitsFigure = sheet.locator('[data-figure="market:sheet:request:units"]')
    await expect(unitsFigure).toContainText(/\$\d/)
    const stray = await sheet.evaluate((root) => {
      const found: string[] = []
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const text = n.textContent ?? ''
        if (/\$\d/.test(text) && !n.parentElement?.closest('[data-figure="market:sheet:request:units"]')) found.push(text.trim())
      }
      return found
    })
    expect(stray, 'no price before the deadline: the only dollar amount is the units requested').toEqual([])
  })
})

test.describe('matches — every slice from matched on, either side', () => {
  test('Bosphorus sees its TR↔TR match at the matched state, with no dead end into the record', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, WALKTHROUGH.users.bosphorusOwner)

    // The seeded TR↔TR slice (db/seed/transfers.ts `try-match`), by its id.
    const sliceId = await readDb(async (sql) => (await sql<{ id: string }[]>`
      SELECT s.id::text AS id FROM market.slice s
       WHERE s.listing_id = ${id(WALKTHROUGH.rows.tryMatchListing)}::uuid AND s.buyer_tenant_id = ${id('tenant:bosphorus')}::uuid
       ORDER BY s.matched_at LIMIT 1`)[0]?.id ?? '')
    expect(sliceId, 'the seeded TR↔TR match').not.toBe('')

    // In flight (`matched`), so it is in "Your transfers", the Open view (W2, plan §9.2).
    await page.goto(`/${locale}${routes.market.root}`)
    const link = page.locator(`[data-blotter] a[href*="sheet=transfer&id=${sliceId}"]`).first()
    await expect(link).toBeVisible()

    await link.click()
    /* A client-side <Link> navigation fires no 'load' event, so wait for the URL first, then
       for the sheet's keyed Suspense to replace the ghost record. The STATE off `data-code`
       (CLAUDE.md rule 10), whatever the gloss becomes. */
    await expect(page).toHaveURL(new RegExp(`/${locale}/market\\?(?:.*&)?sheet=transfer&id=${sliceId}$`))
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('[data-transfer-sheet]')).toHaveAttribute('data-state', 'matched', { timeout: 20_000 })
    await expect(sheet.locator(`[data-state-chip][data-code="matched"]`).first()).toBeVisible()
    /* Consent has not been requested yet on this desk deal — the record says so rather than
       rendering nothing (transfers.consent.notRequested), in the closed "Proof and documents" fold. */
    await openFold(page, 'proof')
    await expect(sheet.getByTestId('transfer-widgets')).toContainText(msg(locale, 'transfers', 'consent.notRequested'))
  })
})
