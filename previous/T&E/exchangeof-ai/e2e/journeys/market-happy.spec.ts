/* The transfer lifecycle as the parties see it, in both locales (P5-E build item 9; rewritten for
   the demo set at the Round 3 gate).

   Runs against the demo set (db/seed/demo-set.ts, Round 3 · Stage 3), whose transfers are the
   story's own: the Azure inbox item (`listing:provider:northwind-pending` — Northwind → Anadolu
   Enerji, the provider asked the day before the epoch) and the TR↔TR match
   (`listing:transfers:try-match`, Anadolu Enerji → Bosphorus, a desk deal at `matched`). The
   journey reads the surfaces in the order a transfer moves through them and asserts the enum codes
   the pages render — the same bytes in both locales (CLAUDE.md rule 10):

     1. the desk sees the consent requests that went out — the LIST chips the slice at
        `consent_requested` (market.slice_state) and its sheet opens at that state;
     2. the buyer (Anadolu Enerji's Buyer) sees its transfer waiting on the provider, in Open;
     3. the seller (Northwind's Trader) sees the same transfer from its side, in Open.

   REMOVED (Round 3 · Stage 3, the demo set): "the buyer sees its slice consented / printed", "the
   seller of a printed slice", "the buyer of the executed slice on hold" and "a complete pack waiting
   at intake" — each read an exhibit of an organisation the demo set dropped (buyer-01, buyer-02,
   seller-05, the Vertex GSU pack). full-lifecycle.spec.ts drives one transfer through every one of
   those states live, and index.spec.ts accepts its own pack at intake.

   Sign-in is through the UI with the seeded credentials (the demo book, docs/demo-accounts.md).

   M3 (23 Sep 2026): the parties' slices are read where they now live — the market
   workspace's Transfers tab (/market/matches answers 308 there). The tab splits into OPEN
   (in flight: matched through executed) and HISTORY (settled, printed, and every exit —
   plan §9.2), so a slice is looked for in the view that holds it. Every chip is read inside the
   blotter (`[data-blotter]`), so a chip anywhere else on the workspace cannot answer for it. */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes, withQuery } from '../../lib/routes'
import { storageStateFor } from '../fixtures/auth'
import { readDb } from '../fixtures/db'
import { openFold } from '../fixtures/fold'
import { isolateJourney, restoreJourneyClocks } from '../fixtures/isolation'
import { expectWithinBudget } from '../fixtures/measure'
import { msg } from '../fixtures/messages'
import { listViaWizard } from '../fixtures/wizard'

// Every journey starts and ends on the walkthrough clocks (e2e/fixtures/isolation.ts).
isolateJourney(test)

const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')
type Locale = 'en' | 'tr'
const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')
const LABELS = {
  en: { email: 'Email', password: 'Password', signIn: 'Sign in' },
  tr: { email: 'E-posta', password: 'Parola', signIn: 'Giriş yap' },
} as const

async function signIn(page: Page, locale: Locale, email: string) {
  await page.goto(`/${locale}/login`)
  await page.getByLabel(LABELS[locale].email).fill(email)
  await page.getByLabel(LABELS[locale].password, { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: LABELS[locale].signIn }).click()
  await page.waitForURL((u) => !u.pathname.endsWith('/login'))
}

/* A <StateChip> BY ITS CODE, structurally (CLAUDE.md rule 10, 19 Sep 2026).

   The chip used to render the enum code as its visible text inside a <code>, so this helper
   matched `code` with an anchored regex. Since 19 Sep the chip leads with the translated
   gloss and the code travels in `title` and in `data-code` — a `consented` chip reads
   "onaylandı" in tr — so matching the visible string would assert the translation and not
   the state. `data-code` is the record's own word and is identical in both locales, which is
   what this journey was always about (the enum codes the pages render, the same bytes in
   both locales). Exact-matching an attribute also retires the anchored-regex trap below:
   `[data-code="sent"]` cannot be satisfied by `consented`. Read inside the market workspace's
   blotter, so a chip anywhere else on the workspace cannot answer for it. */
const blotterChip = (page: Page, code: string) => page.locator(`[data-blotter] [data-state-chip][data-code="${code}"]`).first()

/** "Your transfers": Open by default, or its History view (W2, plan §9.2). */
const transfers = (locale: Locale, view?: 'history') => `/${locale}${view ? routes.market.view(view) : routes.market.root}`

test.describe('market — the happy path, match to print', () => {
  test('the desk sees the consent requests it sent', async ({ page }, info) => {
    const locale = localeOf(info.project.name)
    await signIn(page, locale, 'staff-desk@te-staff.example')
    // W6-R: the consent list is Desk › Transfers › Open (/desk/consents answers 308 there); a
    // transfer waiting on its provider's answer opens its sheet over Transfers. Open is ten rows
    // a page, late first, then by deadline (desk/_views/transfers.tsx): a request out with the
    // provider waits on nobody the desk can name, so it has no clock and sorts after every row
    // that has one. The desk pages through Open, as a person does, until the row is on screen.
    const list = page.locator('main [data-desk-transfers="open"]')
    const requested = '[data-state-chip][data-code="consent_requested"]'
    const open = list.locator(requested).first()
    for (let n = 1; n <= 10; n++) {
      await page.goto(`/${locale}${n === 1 ? routes.desk.transfers : withQuery(routes.desk.transfers, { page: String(n) })}`)
      await expect(list).toBeVisible()
      if ((await open.count()) > 0) break
      expect(await list.locator('a[rel="next"]').count(), 'a transfer at consent_requested is on some page of Open').toBeGreaterThan(0)
    }
    await expect(open).toBeVisible()
    await list.locator('tbody tr').filter({ has: page.locator(requested) }).first().locator('a[data-row-link]').click()
    await page.waitForURL((u) => u.pathname.endsWith(routes.desk.transfers) && u.searchParams.get('sheet') === 'transfer' && /^[0-9a-f-]{36}$/.test(u.searchParams.get('id') ?? ''))
    await expect(page.locator('[data-desk-transfer-sheet][data-state="consent_requested"]')).toBeVisible()
  })

  /* The Azure inbox item, by its listing (db/seed/provider.ts `northwind-pending`): in flight, so
     it is a row of each party's Open view, chipped `consent_requested`, and its link opens the
     transfer sheet at that state. */
  for (const [who, email] of [
    ['the buyer (Anadolu Enerji) sees its transfer waiting on the provider', WALKTHROUGH.users.anadoluEnerjiBuyer],
    ['the seller (Northwind\'s Trader) sees the same transfer from its side', WALKTHROUGH.users.northwindTrader],
  ] as const) {
    test(who, async ({ page }, info) => {
      const locale = localeOf(info.project.name)
      const slice = await readDb(async (sql) => (await sql<{ id: string }[]>`
        SELECT id::text AS id FROM market.slice WHERE listing_id = ${id(WALKTHROUGH.rows.azureInboxListing)}::uuid ORDER BY matched_at LIMIT 1`)[0]?.id ?? '')
      expect(slice, 'the seeded Azure inbox transfer (db/seed/provider.ts)').not.toBe('')
      await signIn(page, locale, email)
      await page.goto(transfers(locale))
      const row = page.locator('[data-blotter] tr', { has: page.locator(`a[href*="sheet=transfer&id=${slice}"]`) })
      await expect(row).toBeVisible()
      await expect(blotterChip(page, 'consent_requested')).toBeVisible()
      await expect(row.locator('[data-state-chip][data-code="consent_requested"]')).toBeVisible()
      await row.locator(`a[href*="sheet=transfer&id=${slice}"]`).first().click()
      await expect(page.getByRole('dialog').locator('[data-transfer-sheet]')).toHaveAttribute('data-state', 'consent_requested', { timeout: 20_000 })
    })
  }

  // REMOVED (Round 3 · Stage 3): the printed / executed-on-hold slices and the complete pack at
  // intake were exhibits of dropped organisations; full-lifecycle.spec.ts walks a transfer to print.
})


/* ── BUY: a posted offer bought from its sheet (W2-L5; BUILD-SPEC §3.5, §3.10) ─────────────

   Moved here from workspace.spec.ts part two, where the offer was lifted from the workspace
   ticket. The ticket is gone: an offer is bought in the Buy sheet (`routes.market.buy(id)`), a
   flow sheet whose one button sits in its footer with the total for the units typed.

   azure_ptu is posted by default (Round 3 · Stage 5; ADR-0015), so the book is made the way a
   seller makes one: Northwind lists two one-unit offers through Sell, no rule flipped. One press
   of Buy is the agreement — the missing steps (the card, the pledge) are sections of the same
   form, and the provider is asked at once after the lift. afterAll withdraws the leftover offer
   (through the sheet's More fold) and restores the clocks, whatever got this far. Serial: each
   test reads the book the one before left. */

const U = WALKTHROUGH.users

async function seat(browser: Browser, email: string): Promise<BrowserContext> {
  return browser.newContext({ storageState: await storageStateFor(email, { verify: true }) })
}

async function open(page: Page, locale: Locale, path: string): Promise<void> {
  const res = await page.goto(`/${locale}${path}`)
  expect(res?.status(), `${path} answers 200`).toBe(200)
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}

/** The open sheet, once its keyed Suspense has replaced the ghost record with the body. */
async function openSheet(page: Page) {
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible({ timeout: 20_000 })
  await expect(sheet.locator('[data-ghost]')).toHaveCount(0, { timeout: 20_000 })
  return sheet
}

type OpenRule = { id: string; price_mode: string }

async function azureRule(): Promise<OpenRule> {
  return readDb(async (sql) => {
    const open = await sql<OpenRule[]>`
      SELECT id::text AS id, price_mode::text AS price_mode FROM market.instrument_rule
       WHERE instrument = 'azure_ptu' AND effective_to IS NULL`
    expect(open.length, 'exactly one azure_ptu rule is open').toBe(1)
    return open[0]
  })
}

test.describe('Buy — a posted offer bought from its sheet', () => {
  test.describe.configure({ mode: 'serial', timeout: 240_000 })

  const book = { listingA: '', listingB: '' }

  test.beforeAll(async ({ browser }, info) => {
    info.setTimeout(900_000)
    const locale = localeOf(info.project.name)
    expect((await azureRule()).price_mode, 'azure_ptu is posted by default').toBe('posted')

    const seller = await seat(browser, U.northwindTrader)
    const sellerPage = await seller.newPage()
    for (const key of ['listingA', 'listingB'] as const) {
      const { listingId } = await listViaWizard(sellerPage, { commitment: WALKTHROUGH.slice.commitment, price: WALKTHROUGH.slice.price, units: '1', locale })
      book[key] = listingId
    }
    await seller.close()
  })

  test.afterAll(async ({ browser }, info) => {
    info.setTimeout(600_000)
    const locale = localeOf(info.project.name)
    const failures: unknown[] = []
    try {
      // The offer still on the book goes, through its sheet's More fold (T3).
      try {
        const ids = [book.listingA, book.listingB].filter(Boolean)
        const left = ids.length
          ? await readDb((sql) => sql<{ id: string }[]>`SELECT id::text AS id FROM market.listing WHERE id = ANY(${ids}::uuid[]) AND state = 'listed' AND units_available > 0`)
          : []
        if (left.length) {
          const seller = await seat(browser, U.northwindTrader)
          const page = await seller.newPage()
          for (const l of left) {
            await open(page, locale, routes.market.sheet('transfer', l.id))
            const sheet = await openSheet(page)
            await openFold(page, 'more')
            await sheet.getByTestId('ask-withdraw').click()
            await sheet.getByTestId('submit-withdraw').click()
            await expect
              .poll(async () => readDb(async (sql) => (await sql<{ state: string }[]>`SELECT state::text AS state FROM market.listing WHERE id = ${l.id}::uuid`)[0]?.state), { timeout: 20_000 })
              .toBe('withdrawn')
          }
          await seller.close()
        }
      } catch (e) {
        failures.push(e)
      }
    } finally {
      await restoreJourneyClocks()
    }
    if (failures.length) throw failures[0]
  })

  /* azure_ptu is indivisible, so a Buy sheet states the whole lot and its Units field is not
     editable (no submit can be refused `mode_one_slice_only` after taking the card or the
     pledge). The refusal this test needs is the server's own: the ask the form posts is not the
     offer's (SEC-026) — the hidden field is rewritten in the page, as a stale or forged form
     would carry it — and ⌘↵ in the Units field submits. */
  test('offer A refused at an ask it does not carry (⌘↵ in the Units field), then offer B: no stale refusal', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, U.anadoluEnerjiBuyer)
    const page = await ctx.newPage()
    await open(page, locale, routes.market.buy(book.listingA))
    const sheet = await openSheet(page)
    await expect(sheet.locator(`[data-buy="${book.listingA}"]`)).toHaveAttribute('data-buy-current', 'confirm')
    // W7 (w7-hold-line.md §5, §13.3): each Buy step is a T4 screen — the sweep cannot reach it without a posted offer.
    await expectWithinBudget(page, 'flow', 'Buy · confirm')
    await expect(sheet.locator('input[name="listingId"]')).toHaveValue(book.listingA)
    const units = sheet.getByTestId('buy-units')
    await expect(units, 'the indivisible offer is bought whole').toHaveAttribute('readonly', '')
    await expect(units).toHaveAttribute('data-units-fixed', '')
    await sheet.locator('input[name="expectedAsk"]').evaluate((el) => {
      ;(el as HTMLInputElement).value = '0.01'
    })
    await units.press('ControlOrMeta+Enter')
    await expect(page.locator('[role="dialog"] [data-ticket-outcome] [role="alert"]'), 'an ask the offer does not carry is refused inside the sheet').toBeVisible({ timeout: 20_000 })
    expect(await readDb(async (sql) => (await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM market.slice WHERE listing_id = ${book.listingA}::uuid`)[0]?.n ?? 0), 'the refusal matched nothing').toBe(0)

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await open(page, locale, routes.market.buy(book.listingB))
    const b = await openSheet(page)
    await expect(b.locator('input[name="listingId"]'), 'the sheet is B\'s').toHaveValue(book.listingB)
    await expect(b.locator('[data-ticket-outcome] [role="alert"]'), 'A\'s refusal does not follow the reader to B').toHaveCount(0)
    await expect(b.locator('input[name="expectedAsk"]'), 'a fresh form, not A\'s input').not.toHaveValue('0.01')
    await ctx.close()
  })

  /* THE TOTAL NEXT TO BUY (AM-W2-12): units × the total per unit, in the offer's settlement
     currency — one string in /en and /tr (en-US grouping in Turkish too). On an indivisible offer
     the units are the lot, so the total is the lot's and the field does not move. */
  test('the total for the units reads the same in /en and /tr, for the whole lot', async ({ browser }) => {
    const ctx = await seat(browser, U.anadoluEnerjiBuyer)
    const page = await ctx.newPage()
    const currency = await readDb(async (sql) => (await sql<{ c: string }[]>`SELECT settlement_currency::text AS c FROM market.listing WHERE id = ${book.listingB}::uuid`)[0]?.c ?? '')
    const read = async (l: Locale) => {
      await open(page, l, routes.market.buy(book.listingB))
      await openSheet(page)
      const total = page.locator('[role="dialog"] [data-figure="market:sheet:buy:total"]')
      await expect(total, 'the footer states the total').toBeVisible()
      return (await total.innerText()).replace(/\s+/g, ' ').trim()
    }
    const en = await read('en')
    expect(en, 'the total is in the settlement currency, with its own mark').toMatch(currency === 'TRY' ? /^TRY [\d,]+\.\d{2}$/ : /^\$[\d,]+\.\d{2}$/)
    expect(await read('tr'), 'the same total string in /tr').toBe(en)
    // The units are the lot the offer carries: not editable, so the total cannot drift from it.
    const units = page.getByRole('dialog').getByTestId('buy-units')
    await expect(units).toHaveAttribute('readonly', '')
    const lot = await readDb(async (sql) => (await sql<{ u: string }[]>`SELECT units_available::text AS u FROM market.listing WHERE id = ${book.listingB}::uuid`)[0]?.u ?? '')
    expect(Number(await units.inputValue()), 'the field holds the whole lot').toBe(Number(lot))
    await ctx.close()
  })

  test('Buy offer A: the sheet posts the ask it showed and the agreed total, becomes the transfer sheet, and A leaves the offers', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const ctx = await seat(browser, U.anadoluEnerjiBuyer)
    const page = await ctx.newPage()
    await open(page, locale, routes.market.buy(book.listingA))
    const sheet = await openSheet(page)
    const askA = await readDb(async (sql) => (await sql<{ ask: string | null }[]>`SELECT ask::text AS ask FROM market.listing WHERE id = ${book.listingA}::uuid`)[0]?.ask ?? null)
    expect(askA, 'offer A carries a posted ask').not.toBeNull()
    // SEC-026: the lift binds at the ask shown, and costs no more than the total agreed.
    await expect(sheet.locator('input[name="expectedAsk"]')).toHaveValue(askA!)
    await expect(sheet.locator('input[name="maxTotal"]'), 'the agreed total travels with the lift').toHaveCount(1)
    await sheet.getByTestId('buy-submit').click()

    await expect(page).toHaveURL(/[?&]sheet=transfer&id=[0-9a-f-]{36}/, { timeout: 30_000 })
    await openSheet(page)
    const slice = await readDb(async (sql) => (await sql<{ id: string; state: string }[]>`
      SELECT id::text AS id, state::text AS state FROM market.slice
       WHERE listing_id = ${book.listingA}::uuid AND buyer_tenant_id = ${id(WALKTHROUGH.slice.buyer)}::uuid`)[0])
    // The lift asks the provider at once (lane A's lift → letter chain): `consent_requested` once
    // the letter went out, `matched` when it could not go yet and the desk is told.
    expect(['matched', 'consent_requested'], 'the lift matched a slice for the buyer').toContain(slice?.state)
    expect([slice?.id, book.listingA], 'the sheet is the new transfer').toContain(new URL(page.url()).searchParams.get('id'))

    await open(page, locale, routes.market.root)
    await expect(page.locator(`[data-offers] a[href*="id=${book.listingA}"]`), 'the bought offer left the offers').toHaveCount(0)
    await ctx.close()
  })

  /* THE NDA IS A SERVER RULE (Wave 0 G2; R6). A take-or-pay offer's billing is shown only under
     the confidentiality agreement; before it the Buy sheet's DOM carries no billing value, the
     fold of how the price is made is not drawn, and the total per unit is the sentence with its
     way to the agreement step. Needs a buyer seat whose organisation has not accepted the
     agreement and a listed take-or-pay posted offer — read from the database; skipped, saying
     why, when the book at hand has none. */
  test('before the agreement the Buy sheet holds no billing value', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const pick = await readDb(async (sql) => (await sql<{ listing: string; email: string; billing: string }[]>`
      SELECT l.id::text AS listing, u.email, to_char(l.provider_billing_to_buyer, 'FM999,999,990.00') AS billing
        FROM market.listing l
        JOIN market.instrument_rule ir ON ir.id = l.instrument_rule_id
        CROSS JOIN LATERAL (
          SELECT m.organization_id, m.user_id FROM auth.member m
           WHERE m.role = 'buyer_officer' AND m.organization_id <> l.tenant_id
             AND NOT EXISTS (SELECT 1 FROM market.buyer_nda_acceptance n WHERE n.tenant_id = m.organization_id)
           LIMIT 1) b
        JOIN auth."user" u ON u.id = b.user_id
       WHERE l.state = 'listed' AND l.price_mode_at_listing = 'posted' AND l.provider_billing_to_buyer > 0
       LIMIT 1`)[0])
    test.skip(!pick, 'no listed take-or-pay posted offer and no buyer seat without the agreement in this book')
    const ctx = await seat(browser, pick!.email)
    const page = await ctx.newPage()
    await open(page, locale, routes.market.buy(pick!.listing))
    const sheet = await openSheet(page)
    await expect(sheet.locator('[data-nda-redacted]')).toContainText(msg(locale, 'market-buyer', 'buy.ndaGate'))
    await expectWithinBudget(page, 'flow', 'Buy · before the agreement')
    await expect(sheet.locator('details[data-fold="price"]'), 'nothing to fold: the server sent no billing').toHaveCount(0)
    expect((await sheet.innerHTML()).includes(pick!.billing), 'the billing is nowhere in the sheet').toBe(false)
    await ctx.close()
  })

  /* THE PLEDGE IS ONE LEGAL ACT (X1), A SECTION OF THE ONE BUY FORM (Stage 5): the full text,
     "Signing as …", and its tick; Buy is the one button. An unticked Buy sends nothing and puts
     the sentence at the tick; ticked, the same press signs ONE text and writes ONE audit row on
     its way to the lift. Needs a buyer seat that has not signed it yet — read from the database;
     skipped, saying why, when the seed has none. */
  test('the pledge section signs one text and writes one audit row', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const who = await readDb(async (sql) => (await sql<{ email: string; tenant: string }[]>`
      SELECT u.email, m.organization_id::text AS tenant FROM auth.member m JOIN auth."user" u ON u.id = m.user_id
       JOIN core.tenant t ON t.id = m.organization_id
       WHERE m.role = 'buyer_officer' AND t.kyb_tier IN ('T1','T2','T3')
         AND NOT EXISTS (SELECT 1 FROM core.acknowledgement a WHERE a.tenant_id = m.organization_id AND a.kind = 'mirror_intermediation_ban')
         AND EXISTS (SELECT 1 FROM register.provider_account pa WHERE pa.tenant_id = m.organization_id AND pa.revoked_at IS NULL)
         AND EXISTS (SELECT 1 FROM market.buyer_payment_method pm WHERE pm.tenant_id = m.organization_id AND pm.active AND pm.verified_at IS NOT NULL)
       LIMIT 1`)[0])
    test.skip(!who, 'every buyer seat has signed the pledge in this seed')
    const ctx = await seat(browser, who!.email)
    const page = await ctx.newPage()
    await open(page, locale, routes.market.buy(book.listingB))
    const sheet = await openSheet(page)
    const act = sheet.locator('[data-legal-act="pledge"]')
    await expect(act).toBeVisible()
    await expectWithinBudget(page, 'flow', 'Buy · the pledge')
    await expect(act.locator('[data-signing-as]')).toBeVisible()
    const count = () => readDb(async (sql) => (await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM core.acknowledgement WHERE tenant_id = ${who!.tenant}::uuid AND kind = 'mirror_intermediation_ban'`)[0]?.n ?? 0)
    await expect(act.locator('button[type="submit"]'), 'the act has no button of its own: Buy is the one').toHaveCount(0)
    await sheet.getByTestId('buy-submit').click()
    await expect(act.locator('[role="alert"]'), 'an unticked press puts the sentence at the tick').toHaveText(msg(locale, 'common', 'sign.tickFirst'))
    expect(await count(), 'nothing was signed').toBe(0)
    await act.getByTestId('confirm-mirror_intermediation_ban').click()
    await sheet.getByTestId('buy-submit').click()
    await expect.poll(count, { timeout: 20_000 }).toBe(1)
    // The signature's own row names the text it signed (the action's step row; the guard's
    // outcome row beside it carries no kind).
    const audits = await readDb(async (sql) => (await sql<{ n: number }[]>`
      SELECT count(*)::int AS n FROM ops.audit_event
       WHERE tenant_id = ${who!.tenant}::uuid AND action = 'onboarding.acknowledgement.sign' AND detail->>'kind' = 'mirror_intermediation_ban'`)[0]?.n ?? 0)
    expect(audits, 'one audit row for the one signature').toBe(1)
    await ctx.close()
  })
})
