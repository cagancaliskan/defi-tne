/* The seller side of the assignment market, in both locales (20 §2, §3, §5, §10) — Sell in
   ONE screen (Round 3 · Stage 4, plan 3b; before it W2-L4's three, BUILD-SPEC §3.4, §3.10).

   Self-contained per WAVE2-COMMON.md: signs in through the UI with the seeded credentials
   (`db/seed/auth.ts`) and names seeded rows by their uuid-v5 seed names
   (`db/seed/market-seller.ts`), so it needs no global setup and no reset. The seats are the demo
   set's (Round 3 · Gate prep; `WALKTHROUGH.users`, db/seed/demo-set.ts): Northwind's Trader sells,
   its Owner holds no sign grant, Anadolu Enerji's Seller keeps the TRY book.

     1. Sell end to end on Northwind's Azure PTU commitment — units, price, "Anything unusual?"
        No, one tick, "Put it on offer" → `listed` — with the forward-date tripwire refused on the
        way (20 §10), through the shared e2e/fixtures/wizard.ts, landing on the transfer sheet;
        the screen within its budget (≤ 14 controls outside the legal act and the delivery
        control, one filled button, no chips); the database holds one declaration and one seller
        schedule for the listing, and the audit rows came in the act order; then withdraw from
        `listed` is free (20 §2);
     2. the legal act refuses an unticked press in place: focus on the box, nothing offered;
     3. the TRY book (Anadolu Enerji): the corridor in TRY with the USD reference, identical
        number strings in `/en` and `/tr` (ADR-06, PRD §2.11);
     4. refusals: a red price ends the draft, keeps its signed declaration (retained eight years,
        R1), and the rejected offer's sheet names the reason code and the stored screen basis; a
        seller with one sellable commitment lands on it; the owner without the sign authority
        reads who can sell, and no form;
     5. a legacy `?step=` is ignored: an offer past the form reads where it stands;
     6. the amber path: the statement appears in place, the next press signs it, and the offer
        waits for compliance's review on the same page.

   The journey writes to the database it runs against: two 1-unit listings per run that it
   withdraws; the red and amber tests run in `en` only (each is one sanction-ladder attempt or
   one compliance review per run). Since the demo set (Round 3 · Stage 3) the seller-01…05
   exhibits are gone, so the red and the amber are made live on Northwind's Azure PTU — one red
   is one step of a three-in-thirty-days ladder, and the amber's one precondition is written and
   put back in `finally`. */
import 'dotenv/config'
import { expect, test, type Locator, type Page } from '@playwright/test'
import postgres from 'postgres'
import { v5 as uuidv5 } from 'uuid'

import { WALKTHROUGH } from '../../db/seed/scenario'
import { dec } from '../../domain/decimal'
import { routes } from '../../lib/routes'
import { readDb } from '../fixtures/db'
import { openFold } from '../fixtures/fold'
import { expectSellScreen, listViaWizard, type SellScreen } from '../fixtures/wizard'

const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')
/** The demo set's seats (Round 3 · Stage 3): Northwind's Trader sells (and buys), its Owner
 *  holds no sign grant, Anadolu Enerji's Seller keeps the TRY book. */
const TRADER = WALKTHROUGH.users.northwindTrader
const OWNER = WALKTHROUGH.users.northwindOwner
const TRY_SELLER = WALKTHROUGH.users.anadoluEnerjiSigning
const NS = uuidv5('exchangeof-ai.seed', uuidv5.DNS)
const seedId = (name: string) => uuidv5(name, NS)

type Locale = 'en' | 'tr'
const localeOf = (projectName: string): Locale => (projectName === 'tr' ? 'tr' : 'en')

async function signIn(page: Page, locale: Locale, email: string): Promise<void> {
  await page.goto(`/${locale}/login`)
  // By field name, not label: the labels carry a required marker whose accessible text is not
  // this package's to pin, and the journey is about the market, not the login copy.
  await page.locator('form input[name="email"]').fill(email)
  await page.locator('form input[name="password"]').fill(PASSWORD)
  await page.getByRole('button', { name: locale === 'tr' ? 'Giriş yap' : 'Sign in' }).click()
  await expect(page).not.toHaveURL(new RegExp(`/${locale}/login$`))
}

/** BUILD-SPEC §3.4 budgets, counted on the screen as drawn: controls outside the legal act and
 *  the delivery-start control (C2), one filled button in `main`, no state chip, the flow template. */
async function expectFlowBudget(page: Page, screen: SellScreen, maxControls: number): Promise<void> {
  const root = page.getByTestId(`sell-screen-${screen}`)
  await expect(root).toHaveAttribute('data-template', 'flow')
  const controls = root.locator('a[href], button, input:not([type=hidden]), select, textarea, summary, [role=radio], [role=combobox]')
  const counted = await controls.evaluateAll(
    (els) => els.filter((e) => !e.closest('[data-legal-act]') && !e.closest('[data-testid="delivery-start"]') && (e as HTMLElement).offsetParent !== null).length,
  )
  expect(counted, `${screen}: controls outside the legal act and the delivery control`).toBeLessThanOrEqual(maxControls)
  await expect(page.locator('main [data-slot=button][data-variant=default]:visible'), `${screen}: one filled button`).toHaveCount(1)
  await expect(root.locator('[data-state-chip]'), `${screen}: no chips`).toHaveCount(0)
}

/** The amber test's one precondition (see there): a commitment's committed rate, written as the
 *  cluster superuser with triggers off — so no revision row, no re-opened verification, no
 *  superseded terms check — and a function that puts the old value back the same way. */
async function setCommittedRate(commitmentId: string, rate: string): Promise<() => Promise<void>> {
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('market-seller.spec: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  const write = async (value: string): Promise<string> => {
    const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
    try {
      return (await sql.begin(async (tx) => {
        const t = tx as unknown as ReturnType<typeof postgres>
        await t`SET LOCAL session_replication_role = replica`
        const [before] = await t<{ rate: string }[]>`SELECT committed_rate::text AS rate FROM register.commitment WHERE id = ${commitmentId}::uuid`
        if (!before) throw new Error(`market-seller.spec: commitment ${commitmentId} is not seeded`)
        await t`UPDATE register.commitment SET committed_rate = ${value}::numeric WHERE id = ${commitmentId}::uuid`
        return before.rate
      })) as string
    } finally {
      await sql.end({ timeout: 5 })
    }
  }
  const was = await write(rate)
  return async () => {
    await write(was)
  }
}

async function listingAudit(listingId: string): Promise<string[]> {
  return readDb(async (sql) =>
    (await sql<{ action: string }[]>`
      SELECT action FROM ops.audit_event
       WHERE resource_type = 'listing' AND resource_id = ${listingId}
       ORDER BY id`).map((r) => r.action),
  )
}

test.describe('Sell in one screen — Northwind Azure PTU', () => {
  test.describe.configure({ timeout: 180_000 })

  test('lists a slice end to end within budget, refuses a forward delivery date, then withdraws free from listed', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, TRADER)

    // The budget, read on the way (the fixture walks the same screen below).
    const commitment = seedId('commitment:northwind:azure-ptu')
    await page.goto(`/${locale}/market/transfers/new?commitment=${commitment}`)
    await expectSellScreen(page, 'sell')
    await expectFlowBudget(page, 'sell', 14)

    /* The one screen (e2e/fixtures/wizard.ts): every check met; a delivery start after today is
       logged and refused (20 §10); the consequence above the button; one unit at a price well
       above the 60%-below-list floor. */
    const { listingId } = await listViaWizard(page, {
      commitment: 'commitment:northwind:azure-ptu',
      price: '95',
      units: '1',
      locale,
      refuseForwardDate: true,
    })
    expect(new URL(page.url()).searchParams.get('sheet')).toBe('transfer')

    // One act each: one declaration, one seller schedule — and the audit rows in the act order.
    const docs = await readDb((sql) => sql<{ kind: string }[]>`
      SELECT d.kind::text AS kind FROM core.document d
       WHERE d.storage_key LIKE ${`%listing/${listingId}/%`} AND d.kind IN ('provenance_declaration', 'seller_slice_schedule')`)
    expect(docs.map((d) => d.kind).sort()).toEqual(['provenance_declaration', 'seller_slice_schedule'])
    const actions = await listingAudit(listingId)
    const order = ['listing.create', 'listing.provenance.declare', 'attestation.poll', 'spread.compute', 'screen.run', 'listing.wizard.precheck', 'listing.schedule.sign']
    const at = order.map((a) => actions.indexOf(a))
    expect(at.every((i) => i >= 0), `every act wrote its row: ${actions.join(', ')}`).toBe(true)
    expect([...at].sort((a, b) => a - b)).toEqual(at)

    // The record is a Radix sheet, portalled to <body>: everything below is read inside it.
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('[data-transfer-sheet]')).toHaveAttribute('data-kind', 'listing')
    await expect(sheet.locator('[data-transfer-sheet]')).toHaveAttribute('data-state', 'listed')

    /* Withdrawing a listed offer is irreversible and asks first (components/app/confirm-submit.tsx);
       the exits sit in the sheet's More fold (W2-L5). */
    await openFold(page, 'more')
    await sheet.getByTestId('ask-withdraw').click()
    await expect(sheet.locator('[role="group"][data-confirm="critical"]')).toBeVisible()
    await expect(sheet.getByTestId('submit-withdraw')).toHaveAttribute('data-variant', 'default')
    await sheet.getByTestId('submit-withdraw').click()
    await expect(sheet.locator('[data-transfer-sheet]')).toHaveAttribute('data-state', 'withdrawn', { timeout: 20_000 })
  })

  test('an unticked "Put it on offer" refuses in place; the net and the total follow the typing', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, TRADER)
    await page.goto(`/${locale}/market/transfers/new?commitment=${seedId('commitment:northwind:azure-ptu')}`)
    await expectSellScreen(page, 'sell')

    const form = page.getByTestId('sell-form')
    await form.getByTestId('units').fill('1')
    await form.getByTestId('price').fill('95')
    // The seller's net is arithmetic, recomputed as they type (AM-W2-8); the total is the one full figure.
    await expect(form.locator('[data-seller-net]')).not.toContainText('—')
    await expect(form.locator('[data-sell-total]')).not.toContainText('—')
    await form.getByTestId('unusual-no').click()
    if (await form.locator('[data-channel]').count()) {
      await form.getByTestId('channel').click()
      await page.getByRole('option').first().click()
    }

    // X1: an unticked press posts nothing, says why at the box, and moves focus there.
    await form.getByTestId('submit-sell').click()
    await expect(form.getByTestId('confirm-sell')).toBeFocused()
    await expect(page.locator('[data-legal-act="offer"] [data-tick-first]')).toBeVisible()
    await expect(page.locator('[data-legal-act="offer"] [data-signing-as]')).toContainText('Helen Vasquez')
    await expect(page).not.toHaveURL(/sheet=transfer/)

    // Leave nothing behind: the offer is made and withdrawn like the first test's.
    await form.getByTestId('confirm-sell').check()
    await form.getByTestId('submit-sell').click()
    await expect(page).toHaveURL(new RegExp(`/${locale}/market\\?sheet=transfer&id=`), { timeout: 60_000 })
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('[data-transfer-sheet]')).toHaveAttribute('data-state', 'listed', { timeout: 30_000 })
    await openFold(page, 'more')
    await sheet.getByTestId('ask-withdraw').click()
    await sheet.getByTestId('submit-withdraw').click()
    await expect(sheet.locator('[data-transfer-sheet]')).toHaveAttribute('data-state', 'withdrawn', { timeout: 20_000 })
  })
})

test.describe('the TRY book — Anadolu Enerji', () => {
  test('the corridor is in TRY with the USD reference, and the figures are identical in both locales', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, TRY_SELLER)

    const listing = seedId('listing:anadolu-enerji:azure-ptu-try')
    const sheet = page.getByRole('dialog')
    const read = async (l: Locale) => {
      await page.goto(`/${l}${routes.market.sheet('transfer', listing)}`)
      await expect(sheet.locator('[data-transfer-sheet]')).toHaveAttribute('data-kind', 'listing', { timeout: 20_000 })
      await openFold(page, 'details')
      const corridor = sheet.getByTestId('corridor-preview')
      await expect(corridor).toBeVisible()
      const text = (await corridor.innerText()).replace(/\s+/g, ' ')
      return (text.match(/TRY [−\-]?[\d,]+\.\d+|\$[−\-]?[\d,]+\.\d+/g) ?? []).join(' | ')
    }

    const here = await read(locale)
    expect(here).toMatch(/TRY [\d,]+\.\d+/)
    expect(here).toMatch(/\$[\d,]+\.\d+/)
    /* The book is a Details row of the transfer sheet (W2-L5, T3: the sheet's ONE chip is its
       state, on the title row): the word "TRY, domestic" / "TRY, yurt içi", with the enum code
       `try_domestic` in `data-code` (CLAUDE.md rule 10). `read` opened the Details fold. */
    await expect(sheet.locator('[data-transfer-sheet] [data-code="try_domestic"]')).toBeVisible()

    const other = await read(locale === 'tr' ? 'en' : 'tr')
    expect(other).toBe(here)
  })
})

test.describe('refusals', () => {
  test.describe.configure({ timeout: 120_000 })

  /* The red rejection used to be read off seller-02's seeded exhibit and the red draft walked on
     seller-03's commitment; both organisations left with the demo set (Round 3 · Stage 3). One
     live red now carries both claims: the draft ends, keeps its signed declaration, and its
     sheet names the reason code and the stored screen basis. */
  test('a red price ends the draft, keeps its signed declaration (R1), and the sheet names the reason and the screen basis', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'tr', 'one red attempt per run: the sanction ladder counts attempts (SEC-025)')
    await signIn(page, 'en', TRADER)
    const commitment = seedId('commitment:northwind:azure-ptu')
    /* The draft this press makes is the one listing on the commitment that was not there before.
       Never "the latest by intake_at": `intake_at` is `ops.now()`, the business clock, and the
       journeys run on a pinned clock — every listing of the run shares one instant, so `ORDER BY
       intake_at DESC LIMIT 1` could return the first test's withdrawn offer (the gate, 10 Oct 2026:
       "expected rejected, got withdrawn"). */
    const listingIds = () => readDb(async (sql) => (await sql<{ id: string }[]>`
      SELECT id::text AS id FROM market.listing WHERE commitment_id = ${commitment}::uuid`).map((r) => r.id))
    const before = await listingIds()
    await page.goto(`/en/market/transfers/new?commitment=${commitment}`)
    await expectSellScreen(page, 'sell')
    const form = page.getByTestId('sell-form')
    await form.getByTestId('units').fill('1')
    await form.getByTestId('price').fill('1')
    await form.getByTestId('unusual-no').click()
    if (await form.locator('[data-channel]').count()) {
      await form.getByTestId('channel').click()
      await page.getByRole('option').first().click()
    }
    await form.getByTestId('confirm-sell').check()
    await form.getByTestId('submit-sell').click()
    /* The refusal is answered at the price, in place, and nothing is offered. Read by the
       <Refusal>'s own `data-refusal-code`, never by the form banner's wrapper alone (a refusal
       also makes the form call router.refresh()). */
    await expect(page.locator('[role="alert"][data-refusal-code="stolen_inventory_red"]').first()).toBeVisible({ timeout: 60_000 })
    const made = (await listingIds()).filter((id) => !before.includes(id))
    expect(made, 'one draft, made by this press').toHaveLength(1)
    const listingId = made[0]
    expect(listingId).toMatch(/^[0-9a-f-]{36}$/)

    const kept = await readDb((sql) => sql<{ state: string; retain: string | null }[]>`
      SELECT l.state::text AS state, d.retain_until::text AS retain
        FROM market.listing l JOIN compliance.provenance_declaration d ON d.listing_id = l.id
       WHERE l.id = ${listingId}::uuid`)
    expect(kept).toHaveLength(1)
    expect(kept[0].state).toBe('rejected')
    expect(kept[0].retain).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    // The rejected offer's sheet: the code on the alert, the screen basis in the Details fold.
    await page.goto(`/en${routes.market.sheet('transfer', listingId)}`)
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('[data-transfer-sheet]')).toHaveAttribute('data-state', 'rejected', { timeout: 20_000 })
    await expect(sheet.locator('[role="alert"][data-refusal-code="stolen_inventory_red"]')).toBeVisible()
    await openFold(page, 'details')
    await openFold(page, 'screen-basis')
    /* The basis is `screenBasisRecord` (rules.ts, SEC2-037): the domain's reason, the screened
       price and all-in. The refusal CODE is the alert's (asserted above) and the fold itself is
       drawn only for a `stolen_inventory_red` rejection (lib/queries/market/transfer-listing.ts). */
    const basis = sheet.getByTestId('screen-basis')
    await expect(basis).toContainText('reasonCode')
    await expect(basis).toContainText('ratio_and_own_rate_floor')
    await expect(basis).toContainText('screenedAllIn')
  })

  // Removed (Round 3 · Stage 3, the demo set): "Bedrock is refused in writing" read seller-05's
  // Bedrock commitment, which left with its organisation; no demo organisation holds one.
  test('a seller with several sellable commitments is asked which; choosing opens its Sell screen, and Change returns', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, TRADER)
    /* Round 3 (loop 2, the transfer walk Z8): a commitment saved with its basics only is sellable
       too, since Sell asks the rate and the model lock itself. Northwind holds more than one, so
       /market/transfers/new no longer opens on the Azure PTU: it is the picker, until exactly one
       commitment is sellable. */
    const azure = seedId('commitment:northwind:azure-ptu')
    await page.goto(`/${locale}/market/transfers/new`)
    const picker = page.locator('[data-commitment-picker]')
    await expect(picker).toBeVisible({ timeout: 30_000 })
    await expect(page).not.toHaveURL(/[?&]commitment=/)
    // Round 4 · P18: a GET form — choose, then its one filled "Continue" (it works without a script).
    await page.getByTestId('commitment-picker').selectOption(azure)
    await expect(picker.locator('[data-slot="button"][data-variant="default"]'), 'one filled button: Continue').toHaveCount(1)
    await page.getByTestId('commitment-continue').click()
    await expect(page).toHaveURL(new RegExp(`[?&]commitment=${azure}`), { timeout: 30_000 })
    await expectSellScreen(page, 'sell')
    // "Change →" is the way back to the picker, with this commitment chosen — never the redirect.
    await page.locator('[data-change-commitment]').click()
    await expect(page).toHaveURL(/[?&]pick=1/)
    await expect(picker).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('commitment-picker'), 'the commitment you came from is chosen').toHaveValue(azure)
  })

  test('an owner without the sign authority reads who can sell, and no form', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OWNER)
    await page.goto(`/${locale}/market/transfers/new`)
    const refused: Locator = page.locator('[data-sell-refused]')
    await expect(refused).toBeVisible()
    await expect(refused).toContainText('Helen Vasquez')
    await expect(page.locator('main form')).toHaveCount(0)
  })
})

test.describe('an offer opens where it stands', () => {
  test('a legacy ?step= is ignored: an offer past the form reads where it stands', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, TRADER)
    // seller-01's intake draft left with the demo set (Stage 3): Northwind's listed offer is past the form.
    const offer = seedId('listing:northwind:azure-ptu')
    const root = page.locator('[data-sell-screen]')
    for (const step of ['declaration', 'sign']) {
      await page.goto(`/${locale}/market/transfers/new?step=${step}&listing=${offer}`)
      await expect(root).toHaveAttribute('data-sell-screen', /^(sell|status)$/)
    }
  })
})

test.describe('the amber path', () => {
  test.describe.configure({ timeout: 120_000 })

  test('a price held for review: the statement in place, signed on the next press, the offer waits', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'tr', 'one compliance review per run')
    /* WHY THE SPEC SETS NORTHWIND'S OWN RATE (closing-gate fix round, 25 Sep 2026; re-pointed at
       the demo set, Round 3 · Gate prep). Amber is an index-comparator band (08 §2.4): the
       screened ALL-IN price below 0.65 × the index and not below 0.45 × it — and never below
       0.45 × the seller's own attested rate, the second red limb, which wins. Northwind's Azure
       PTU is committed at 138 per PTU-month and Series A (azure_ptu · westeurope · D2) prints
       near 96, so the own-rate floor (0.45 × 138 ≈ 62.1) sits on top of the amber ceiling
       (0.65 × 96 ≈ 62.4): on the seed there is no room for an amber price.

       So the spec makes the one fact the band needs, for this test alone: the commitment is
       committed AT the index. The band then has room (own-rate floor 0.45 × index, below the
       amber ceiling), and the price is chosen so the all-in — the price, plus the buyer fee
       (the posted schedule's buyer rate × the committed rate; prepaid, so no provider billing) —
       is 0.55 × the index, the middle of the band. The screen, its thresholds and the ladder
       are untouched; the draft's recorded band and ratio are read back below. The rate is
       written and put back byte-identically as the superuser with triggers off (no revision,
       no re-opened verification), in `finally`. */
    const commitment = seedId('commitment:northwind:azure-ptu')
    const index = await readDb(async (sql) => (await sql<{ value: string }[]>`
      SELECT value::text AS value FROM index.v_series_history
       WHERE left(code, char_length('TE.azure_ptu.westeurope.D2.')) = 'TE.azure_ptu.westeurope.D2.' AND NOT flagged AND value IS NOT NULL
       ORDER BY as_of DESC, revision_no DESC, published_at DESC LIMIT 1`)[0]?.value)
    expect(index, 'Series A (Azure PTU) has an unflagged point (the amber band is an index band)').toBeTruthy()
    const buyerRate = await readDb(async (sql) => (await sql<{ rate: string }[]>`
      SELECT coalesce(CASE WHEN fs.buyer_rate IS NOT NULL AND (NOT fs.buyer_requires_guarantee OR r.buyer_guarantee) THEN fs.buyer_rate END, 0)::text AS rate
        FROM market.fee_schedule fs, market.instrument_rule r
       WHERE fs.market_form = 'assignment' AND fs.price_mode = r.price_mode
         AND fs.effective_from <= ops.now() AND (fs.effective_to IS NULL OR fs.effective_to > ops.now())
         AND r.instrument = 'azure_ptu' AND r.effective_from <= ops.now() AND (r.effective_to IS NULL OR r.effective_to > ops.now())
       ORDER BY fs.effective_from DESC, r.created_at LIMIT 1`)[0]?.rate ?? '0')
    const ownRate = dec(index!).toDecimalPlaces(4)
    // all-in = price + buyer fee (buyer rate × committed rate); prepaid: no provider billing
    const price = ownRate.times('0.55').minus(dec(buyerRate).times(ownRate)).toDecimalPlaces(2)
    expect(price.gt(0), `a positive amber price (index ${index}, buyer rate ${buyerRate})`).toBe(true)
    const restore = await setCommittedRate(commitment, ownRate.toFixed(4))
    try {
      await signIn(page, 'en', TRADER)
      await page.goto(`/en/market/transfers/new?commitment=${commitment}`)
      await expectSellScreen(page, 'sell')
      const form = page.getByTestId('sell-form')
      await form.getByTestId('units').fill('1')
      await form.getByTestId('price').fill(price.toFixed(2))
      await form.getByTestId('unusual-no').click()
      if (await form.locator('[data-channel]').count()) {
        await form.getByTestId('channel').click()
        await page.getByRole('option').first().click()
      }
      await form.getByTestId('confirm-sell').check()
      await form.getByTestId('submit-sell').click()
      // Amber: the same screen, now on the draft, with the one-sentence statement in place.
      await expect(page).toHaveURL(/[?&]listing=[0-9a-f-]{36}/, { timeout: 60_000 })
      await expect(page.getByTestId('amber-hold')).toBeVisible({ timeout: 60_000 })
      const listingId = new URL(page.url()).searchParams.get('listing') ?? ''
      expect(listingId).toMatch(/^[0-9a-f-]{36}$/)
      const screened = await readDb(async (sql) => (await sql<{ band: string; kind: string; ratio: string }[]>`
        SELECT screen_band::text AS band, screen_comparator_kind::text AS kind, screen_ratio::text AS ratio FROM market.listing WHERE id = ${listingId}::uuid`)[0])
      expect(screened?.band).toBe('amber')
      expect(screened?.kind).toBe('index')
      expect(dec(screened!.ratio).gte('0.45') && dec(screened!.ratio).lt('0.65'), `ratio ${screened?.ratio} inside the amber band`).toBe(true)

      // The second press signs the statement and the offer; the offer then waits on this page.
      await page.getByTestId('sell-form').getByTestId('confirm-sell').check()
      await page.getByTestId('sell-form').getByTestId('submit-sell').click()
      await expectSellScreen(page, 'status')
      await expect(page.getByTestId('offer-status')).toHaveAttribute('data-waits', /^(lowPrice|desk)$/)
    } finally {
      await restore()
    }
  })
})
