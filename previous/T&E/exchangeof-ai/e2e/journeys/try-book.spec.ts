/* The TRY book on its own (plan "Verification" e2e list: `try-book`; Invariant 7; ADR-06;
   03 §4; 20 §7).

   The walkthrough's last step, as a journey that needs nothing but the scenario:

     1. the TR↔TR slice (Anadolu Enerji → Bosphorus) shows every amount in TRY to its buyer;
     2. Anadolu Enerji's listing sits in the `try_domestic` book with its corridor in TRY and a
        USD reference beside it, and /en and /tr render the same number strings;
     3. the fee invoice to a TR-resident party is TRY with its USD reference — when one exists: the
        demo set (Round 3 · Stage 3) seeds no settled TR transfer, so before a run settles one the
        test is SKIPPED with that reason rather than passing over an empty table;
     4. the database agrees: TR-TR ⇔ TRY ⇔ try_domestic on every listing, and every invoice to a
        TR-resident party carries a USD reference.

   Reads only.

   M3 (23 Sep 2026): the slice and the listing are records opened as the transfer sheet over
   the market workspace (/market/matches/<id> and /market/listings/<id> answer 308 to
   `/market?sheet=transfer&id=<id>`), and the invoices are the Money tab's invoices view
   (/market/invoices → `/market?tab=money&view=invoices`). A sheet is a Radix dialog
   portalled to <body>, so a record's claims are read inside getByRole('dialog') — and "no
   USD on the TR↔TR record" is asserted of the dialog alone: the workspace under it quotes the
   USD book's offers in dollars by design, and that says nothing about this transfer. */
import { expect, test } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes } from '../../lib/routes'
import { signInAs } from '../fixtures/auth'
import { readDb } from '../fixtures/db'
import { expectAmberOnlyOnTransacted, expectProvenanceInPopover } from '../fixtures/figures'
import { openFold } from '../fixtures/fold'

type Locale = 'en' | 'tr'
const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')
const MONEY_TRY = /TRY [−-]?[\d,]+\.\d+/
const MONEY_USD = /\$[−-]?[\d,]+\.\d+/

test.describe('the TRY book', () => {
  test('the TR↔TR slice is TRY end to end for its buyer', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    const slice = await readDb(async (sql) => (await sql<{ id: string }[]>`SELECT id::text FROM market.slice WHERE listing_id = ${id(WALKTHROUGH.rows.tryMatchListing)}::uuid`)[0])
    expect(slice, 'the seeded TR↔TR slice').toBeTruthy()
    // Bosphorus's one person buys (Round 3 · Stage 3: "Just me" holds both grants).
    await signInAs(context, WALKTHROUGH.users.bosphorusOwner)
    const res = await page.goto(`/${locale}${routes.market.sheet('transfer', slice!.id)}`)
    expect(res?.status()).toBe(200)
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('[data-transfer-sheet]')).toHaveAttribute('data-kind', 'slice', { timeout: 20_000 })
    await expect(sheet).toContainText(MONEY_TRY)
    await expect(sheet).not.toContainText(MONEY_USD)
    await expectAmberOnlyOnTransacted(page, 'TR↔TR match')
    /* The settlement price on this page is a <Figure> (components/transfers/settlement-summary.tsx,
       rendered for any slice whose match carries a price), so the quiet default applies: the
       value and its USD reference stay inline because they are the number, and everything
       else must be in the popover (CLAUDE.md rule 1).

       The count first. `expectProvenanceInPopover` walks `[data-figure][data-density="quiet"]`
       and an empty list is an empty findings list — on a page whose only numbers went through
       <Money>/<Rate>, which carry no provenance at all, the call would pass without looking at
       anything. Asserting there is something to look at is what makes this line able to fail. */
    expect(await sheet.locator('[data-figure][data-density="quiet"]').count(), 'quiet figures to check, on the record itself').toBeGreaterThan(0)
    await expectProvenanceInPopover(page, 'TR↔TR match')
  })

  test('the seller sees the try_domestic book, a TRY corridor with its USD reference, the same strings in both locales', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, WALKTHROUGH.users.anadoluEnerjiSigning)
    const sheet = page.getByRole('dialog')
    const corridor = async (l: Locale) => {
      await page.goto(`/${l}${routes.market.sheet('transfer', id(WALKTHROUGH.rows.anadoluPrecheckListing))}`)
      await expect(sheet.locator('[data-transfer-sheet]')).toHaveAttribute('data-kind', 'listing', { timeout: 20_000 })
      /* W2 (T3): the book and the corridor are in the closed Details fold, the book as its
         word ("TRY, domestic" / "TRY, yurt içi") with `try_domestic` in `data-code` (CLAUDE.md
         rule 10). The book is the claim this test makes, so read the code, not its word. */
      await openFold(page, 'details')
      await expect(sheet.locator('[data-transfer-sheet] [data-code="try_domestic"]')).toBeVisible()
      const text = (await sheet.getByTestId('corridor-preview').innerText()).replace(/\s+/g, ' ')
      return (text.match(new RegExp(`${MONEY_TRY.source}|${MONEY_USD.source}`, 'g')) ?? []).join(' | ')
    }
    const here = await corridor(locale)
    expect(here).toMatch(MONEY_TRY)
    expect(here).toMatch(MONEY_USD)
    expect(await corridor(locale === 'tr' ? 'en' : 'tr')).toBe(here)
  })

  test('a fee invoice to a TR-resident party is TRY with its USD reference', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    /* An ISSUED invoice (0611, Round 4 · Part 3 · Stage A, lane L9; ADR-0017 §3 decision 12): an invoice is written
       `pending` and becomes one when its issuer answers, and the Money view lists `issued` rows only
       (lib/queries/transfers/org.ts `orgFeeInvoices`: "a pending or failed row is not an invoice yet") — a TR party
       whose tax details are missing has its invoice waiting `tax_identity_missing`, with no number to show. A pending
       row's `issued_at` is NULL, which DESC sorts first: at the gate of 18 Oct 2026 the newest row picked Anadolu
       Enerji, whose Money view had no invoice row at all. */
    const party = await readDb(async (sql) => (await sql<{ tenant: string; email: string }[]>`
      SELECT i.party_tenant_id::text AS tenant, u.email
        FROM market.fee_invoice i
        JOIN core.tenant t ON t.id = i.party_tenant_id
        JOIN auth.member m ON m.organization_id = t.id AND m.role IN ('owner', 'signing_officer', 'buyer_officer', 'trader', 'finance')
        JOIN auth."user" u ON u.id = m.user_id
       WHERE t.tax_residency = 'TR' AND i.status = 'issued'
       ORDER BY i.issued_at DESC, (m.role = 'owner') DESC LIMIT 1`)[0])
    test.skip(!party, 'no fee invoice to a TR party is issued yet: the demo set (Round 3 · Stage 3) seeds no settled TR transfer, and a pending or failed row is not an invoice (0611)')
    await signInAs(context, party!.email)
    // W2: the fee invoice is a row of the Money view (one ledger table, a Kind column — R20).
    await page.goto(`/${locale}${routes.market.view('money')}`)
    const row = page.locator('main tr', { hasText: /TE-TR-\d+/ }).first()
    await expect(row).toContainText(MONEY_TRY)
    await expect(row).toContainText(MONEY_USD)
  })

  test('the database agrees: TR-TR ⇔ TRY ⇔ try_domestic, and every TR invoice carries a USD reference', async () => {
    const [bad] = await readDb((sql) => sql<{ listings: number; invoices: number }[]>`
      SELECT (SELECT count(*)::int FROM market.listing WHERE (jurisdiction_pair = 'TR-TR') <> (settlement_currency = 'TRY') OR (book = 'try_domestic') <> (jurisdiction_pair = 'TR-TR')) AS listings,
             (SELECT count(*)::int FROM market.fee_invoice i JOIN core.tenant t ON t.id = i.party_tenant_id WHERE t.tax_residency = 'TR' AND (i.currency <> 'TRY' OR i.usd_ref IS NULL)) AS invoices`)
    expect(bad).toEqual({ listings: 0, invoices: 0 })
    // Not vacuous: the demo set's TRY book holds Anadolu Enerji's offer and the TR↔TR match.
    const [held] = await readDb((sql) => sql<{ n: number }[]>`SELECT count(*)::int AS n FROM market.listing WHERE book = 'try_domestic'`)
    expect(held.n).toBeGreaterThanOrEqual(2)
  })
})
