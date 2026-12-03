/* The 20-minute walkthrough, as a journey (plan "20-minute walkthrough"; P6 build item 4;
   rewritten for the demo set at the Round 3 gate — db/seed/demo-set.ts, `WALKTHROUGH.users`).

   One NEW offer of Northwind's Azure PTU reservation goes from the Sell screen all the way to a
   published index point, every party doing its own step in its own seat, and nobody pressing
   anything the product now does on its own (Round 3 · Stages 4–5; ADR-0015):

     1. Northwind's owner — /register, Commitments' "Act by" line, the signed report link and its
        PDF, a pasted inference key refused;
     2. Northwind's Trader — Sell on ONE screen (a forward delivery date refused first) → listed, a
        posted offer whose ask is the price typed (azure_ptu is posted by default);
     3. Anadolu Enerji's Buyer — Buy in ONE sheet, one press: the slice is matched and the
        consent letter goes to Azure at once, with the BUYER as its named sender (0604); the buyer's
        order is filed; Desk › Today has no letter to send;
     4. the buyer reads its transfer at `consent_requested` in Open;
     5. Azure's consent authority — consents in the request sheet; the funds are collected in the
        same step (ADR-04);
     6. ops admin — Test tools › Clock +4 days (four business days from Monday the 14th; the e2e
        clock is pinned, MOCK_CLOCK=1), every due job runs;
     7. Azure's provisioning engineer — records the delivery (the three operations);
     8. ops admin — +1 day: `settlement_run` pays the seller the whole transfer amount, the fee
        invoice is separate, and `evidence_assembly` seals the proof pack with no human press —
        citing the signed offer (its ask), the buyer's order and the desk lead's seeded standing
        broker statement. The seller's sheet has nothing to sign; Today has no proof step;
     9. compliance — Northwind's owner's payout-destination change, approved and applied by a
        second person after "Confirm it's you" (SEC-011);
    10. index admin — Accept and print the pack at Inputs; Series A's calculation is recorded and
        published. The seed's Series A holds ten prints in four batches (db/seed/index-area.ts) and
        the window on the demo's day still holds more than five trades from more than three pairs, so
        the honest result is UNFLAGGED; the journey asserts what the page says it will publish;
    11. public /series/<A> — "Based on n transactions from m counterparties", ref-v0, the stamp;
    12. the oversight queue; the regulator landing;
    13. the TR↔TR match in the TRY book with its USD reference;
    14. compliance — Anadolu Enerji's listing precheck, and the waitlist applicant (SEC-040).

   REMOVED (Round 3, with the stage that removed each): the 3-screen Sell (Stage 4 — Sell is one
   screen); the seller's and buyer's settled-price signatures and the desk lead's proof press on a
   posted offer (Stage 5 — the pack seals itself); the amber hold, the sealed Lakeshore RFQ and the
   TRY fee invoice to Anadolu Enerji (Stage 3 — exhibits of organisations, or of a settlement, the
   demo set does not carry; rfq.spec.ts asks for prices live).

   Users switch through REAL sessions minted by Better Auth's sign-in API
   (e2e/fixtures/auth.ts), the same sign-in every seat uses.

   The file is hermetic: it resets the gate scenario before it starts and again after it finishes
   (which also puts the clock back on CLOCK_EPOCH), because every step is a one-time event. Each
   project (`en`, `tr`) walks the whole story in its own locale. Amber is asserted on every page
   the story visits: a figure renders in --color-signal if and only if its source kind is
   `transacted` (ADR-07).

   M3 (23 Sep 2026): a match, a listing and a request are sheets over the market workspace
   (`/market?sheet=transfer|request&id=`) — Radix dialogs portalled to <body>, so what the story
   says about the record is read inside getByRole('dialog'). The old addresses answer 308 to
   exactly these (lib/routes.ts RETIRED; e2e/journeys/redirects.spec.ts). */
import 'dotenv/config'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import postgres from 'postgres'

import { id } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { seedReportToken } from '../../lib/report/token'
import { routes, withQuery } from '../../lib/routes'
import { signInAs } from '../fixtures/auth'
import { auditHighWater, auditRowsAfter, readDb, resetWalkthroughDatabase } from '../fixtures/db'
import { expectAmberOnlyOnTransacted, expectProvenanceInPopover } from '../fixtures/figures'
import { exactly, msg } from '../fixtures/messages'
import { isolateJourney } from '../fixtures/isolation'
import { stepUp } from '../fixtures/step-up'
import { openFold } from '../fixtures/fold'
import { createOnePerson, removeOnePerson } from '../fixtures/one-person'
import { listViaWizard } from '../fixtures/wizard'

// Every journey starts on the walkthrough clocks and leaves them there (e2e/fixtures/isolation.ts).
isolateJourney(test)

type Locale = 'en' | 'tr'
const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')

const U = WALKTHROUGH.users

/** The demo set's rows the story names (db/seed/ids.ts uuid v5 names): the seeded Northwind offer
 *  and the Azure inbox item are on the same reservation as the demo's NEW offer, so neither may be
 *  mistaken for it. */
const SEEDED_LISTINGS = [id('listing:northwind:azure-ptu'), id(WALKTHROUGH.rows.azureInboxListing)]
/** The desk lead's standing broker statement, signed at the epoch (db/seed/desk.ts). */
const SEEDED_STATEMENT = id('document:broker_statement:desk-lead:seed')
const BUYER_USER = id('user:anadolu-enerji-buyer')
/** The second person for a payout change: the head of compliance, the gate scenario's coverage
 *  seat (db/seed/demo-set.ts COVERAGE_SEATS; SEED_SCENARIO=gate). */
const HEAD_COMPLIANCE = 'coverage-head_compliance@te-staff.example'

/** Wait for a value to exist (a row a form just wrote). */
async function pollValue<T>(read: () => Promise<T | undefined | null>, timeout = 30_000): Promise<T> {
  let value: T | undefined | null
  await expect.poll(async () => (value = await read()) ?? null, { timeout }).not.toBeNull()
  return value as T
}

/** One row, read-only, or undefined. */
async function one<T>(q: (sql: Parameters<Parameters<typeof readDb>[0]>[0]) => Promise<T[]>): Promise<T | undefined> {
  return readDb(async (sql) => (await q(sql))[0])
}

async function sliceState(sliceId: string): Promise<string | undefined> {
  return (await one<{ state: string }>((sql) => sql`SELECT state::text FROM market.slice WHERE id = ${sliceId}::uuid`))?.state
}

/** SEC-040's first precondition for approving a waitlist entry: the applicant confirmed their
 *  address. Only the applicant can (a completed password reset stamps `email_verified`), so the
 *  journey sets it as the cluster superuser — a precondition, never a step under test, and
 *  undone by the reset in `afterAll`. Idempotent: a seed that already confirmed it is left as is. */
async function applicantConfirmedTheirAddress(waitlistEntryId: string): Promise<void> {
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('full-lifecycle: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  try {
    const touched = await sql`
      UPDATE auth."user" u SET email_verified = true
        FROM core.waitlist_entry w
       WHERE w.id = ${waitlistEntryId}::uuid AND lower(u.email) = lower(w.email)
      RETURNING u.id`
    expect(touched.length, 'the waitlist applicant has an account').toBe(1)
  } finally {
    await sql.end({ timeout: 5 })
  }
}

/** Shared across the serial steps of one project run. */
const story: { listingId?: string; sliceId?: string; locale?: Locale; nTx?: number } = {}

/** The demo's slice: the one step 3 created; resolved from the database when a later step
 *  runs on its own (a `--grep` while iterating) — the reservation's one slice that is not on a
 *  seeded listing. */
async function demoSlice(): Promise<{ sliceId: string; listingId: string }> {
  if (story.sliceId && story.listingId) return { sliceId: story.sliceId, listingId: story.listingId }
  const row = await one<{ slice_id: string; listing_id: string }>((sql) => sql`
    SELECT s.id::text AS slice_id, s.listing_id::text AS listing_id
      FROM market.slice s JOIN market.listing l ON l.id = s.listing_id
     WHERE l.commitment_id = ${id(WALKTHROUGH.slice.commitment)}::uuid AND s.buyer_tenant_id = ${id(WALKTHROUGH.slice.buyer)}::uuid
       AND NOT (l.id = ANY(${SEEDED_LISTINGS}::uuid[]))
     ORDER BY s.matched_at DESC NULLS LAST, s.id LIMIT 1`)
  expect(row, 'the walkthrough slice exists (step 3)').toBeTruthy()
  story.sliceId = row!.slice_id
  story.listingId = row!.listing_id
  return { sliceId: row!.slice_id, listingId: row!.listing_id }
}

/** Admin › Test tools › Clock (W6-R; was /admin/clock) → Advance by `amount` ("4d"); waits for
 *  the business clock to move. The Clock fold is open by default. */
async function advanceClock(page: Page, locale: Locale, amount: string): Promise<void> {
  const mark = await auditHighWater()
  await open(page, `/${locale}${routes.admin.tools}`)
  const form = page.locator('form', { has: page.locator('input[name="amount"]') })
  await form.locator('input[name="amount"]').fill(amount)
  await form.getByRole('button', { name: msg(locale, 'admin', 'clock.advance'), exact: true }).click()
  /* Wait for the JOBS, not for the move. Since SEC-033 the action writes two
     `admin.clock.advance` rows (lib/actions/admin/clock.ts): the move itself FIRST ({from, to},
     required, before anything runs), and — only after `runAllDue()` has run every due job — the
     outcome ({from, to, jobsRun}). Counting "any row after the mark" matched the first one, so
     the walkthrough went on while the jobs were still running in the server: step 8 read the
     settlement before `settlement_run` had paid it ("collected", closing gate), and the next
     move, the clock restore and the reset raced a runner still in flight. The job pass is long
     (the Register's nightly refresh is in it), so the step gets the time the poll allows. */
  test.info().setTimeout(test.info().timeout + 300_000)
  await expect
    .poll(async () => (await auditRowsAfter('admin.clock.advance', mark)).filter((r) => r.detail && 'jobsRun' in r.detail).length, { timeout: 300_000, intervals: [1000] })
    .toBeGreaterThan(0)
  await expect(form.getByRole('alert')).toHaveCount(0)
}

async function as(context: BrowserContext, page: Page, email: string): Promise<void> {
  await signInAs(context, email)
  void page
}

/** The open sheet, once its keyed Suspense has replaced the ghost record with the body. */
async function openSheet(page: Page) {
  const sheet = page.getByRole('dialog')
  await expect(sheet).toBeVisible({ timeout: 20_000 })
  await expect(sheet.locator('.shimmer')).toHaveCount(0, { timeout: 20_000 })
  return sheet
}

/** A market record, opened as its sheet over the workspace. */
const transferSheet = (locale: Locale, recordId: string) => `/${locale}${routes.market.sheet('transfer', recordId)}`
const invoicesTab = (locale: Locale) => `/${locale}${routes.market.view('money')}`

async function open(page: Page, path: string): Promise<void> {
  const res = await page.goto(path)
  expect(res?.status(), path).toBeLessThan(400)
  await expectAmberOnlyOnTransacted(page, path)
  /* And the density contract (CLAUDE.md rule 1, 19 Sep 2026), on the same sweep and for the
     same reason as amber: the walkthrough is the only journey that opens every surface of
     the product in one run, in both locales, so a rule that must hold everywhere is cheapest
     to prove here. Provenance moved into a popover; `expectProvenanceInPopover` checks BOTH
     halves of that — it is in the panel and it is no longer in the row — because a figure
     that quietly dropped a fact and a figure that never moved it look identical if you only
     assert one side. */
  await expectProvenanceInPopover(page, path)
}


/** Desk › Today as the desk sees it: the rows it has, by key (`<step>:<record id>`). */
async function deskTodayKeys(page: Page, locale: Locale): Promise<string[]> {
  await open(page, `/${locale}${routes.desk.root}`)
  await expect(page.locator('[data-template="work-list"]')).toBeVisible()
  return page.locator('[data-work-key]').evaluateAll((els) => els.map((el) => el.getAttribute('data-work-key') ?? ''))
}

test.describe.configure({ mode: 'serial', timeout: 240_000 })

test.describe('the 20-minute walkthrough', () => {
  let context: BrowserContext
  let page: Page

  test.beforeAll(async ({ browser }, info) => {
    info.setTimeout(900_000)
    // E2E_SKIP_RESET=1 only while iterating on this file against a server you started; the
    // gate never sets it, and the afterAll reset still runs unless the same flag is set.
    if (!process.env.E2E_SKIP_RESET) resetWalkthroughDatabase()
    context = await browser.newContext()
    page = await context.newPage()
  })

  test.afterAll(async () => {
    await context?.close()
    // Hermetic: the next journey (or the founder's preview) finds the scenario again, clock included.
    if (!process.env.E2E_SKIP_RESET) resetWalkthroughDatabase()
  })

  test('1 · Northwind\'s owner: register, the Act by line, the report and its PDF, a pasted key refused', async ({}, info) => {
    const locale = localeOf(info.project.name)
    story.locale = locale
    await as(context, page, U.northwindOwner)

    await open(page, `/${locale}/register`)
    await expect(page.locator('[data-figure]').first()).toBeVisible()

    // W3 (B1-R): the timeline is Commitments by end date; the exchange-policy date is its "Act by".
    await open(page, `/${locale}/register/commitments`)
    await expect(page.locator('main [data-ends="act-by"]').first()).toBeVisible()

    const runId = id(WALKTHROUGH.rows.reportLatest)
    const report = await page.goto(`/r/${runId}?t=${seedReportToken(runId)}`)
    expect(report?.status()).toBe(200)
    await expect(page.locator('[data-report]')).toBeVisible()
    const pdfHref = await page.locator('[data-download="pdf"]').getAttribute('href')
    const pdf = await context.request.get(pdfHref as string)
    expect(pdf.status()).toBe(200)
    expect((await pdf.body()).subarray(0, 5).toString('latin1')).toBe('%PDF-')

    // W4 (B1-R): Settings › Connections › Connect a billing source, the provider chosen.
    await open(page, `/${locale}/settings?section=connections&sheet=connect&provider=anthropic`)
    await page.locator('#cn-account').fill('org-northwind-walkthrough')
    await page.locator('#cn-name').fill('Northwind Anthropic (walkthrough)')
    await page.locator('#cn-credential').fill('sk-ant-api03-WALKTHROUGHFIXTURE0123456789')
    await page.locator('form', { has: page.locator('#cn-credential') }).locator('button[type="submit"]').last().click()
    // The code is in the refusal's closed Details fold (Wave 1); the alert names it in `data-refusal-code`.
    await expect(page.locator('[role="alert"][data-refusal-code="request_path_key"]')).toBeVisible()
    await expect(page.locator('body')).not.toContainText('WALKTHROUGHFIXTURE')
  })

  test('2 · Northwind\'s Trader: Sell on one screen, a forward date refused, a posted offer listed', async ({}, info) => {
    const locale = localeOf(info.project.name)
    await as(context, page, U.northwindTrader)
    /* Round 3 · Stage 4: Sell is ONE screen (e2e/fixtures/wizard.ts) — the checklist reads ready,
       the units, the price, "anything unusual?" No, one tick, "Put it on offer". It lands on the
       transfer SHEET over the Market; the id comes from the query string. */
    const { listingId } = await listViaWizard(page, {
      commitment: WALKTHROUGH.slice.commitment,
      price: WALKTHROUGH.slice.price,
      units: WALKTHROUGH.slice.units,
      locale,
      refuseForwardDate: true,
    })
    await expect(page.getByRole('dialog').locator('[data-transfer-sheet]')).toHaveAttribute('data-state', 'listed')
    story.listingId = listingId
    await expectAmberOnlyOnTransacted(page, 'transfer sheet')

    // ADR-0015: azure_ptu is posted, so the offer carries the price typed as its ask, and the
    // commitment was verified (Northwind's Trader verified it), so nothing holds its print later.
    const offer = await one<{ mode: string; ask: string | null; chk: string }>((sql) => sql`
      SELECT price_mode_at_listing::text AS mode, ask::text AS ask, commitment_check AS chk FROM market.listing WHERE id = ${listingId}::uuid`)
    expect(offer?.mode, 'a posted offer').toBe('posted')
    expect(Number(offer?.ask), 'its ask is the price typed').toBe(Number(WALKTHROUGH.slice.price))
    expect(offer?.chk, 'sold on a verified commitment').toBe('verified')
  })

  test('3 · Anadolu Enerji\'s Buyer: Buy in one sheet; the letter goes to Azure at once, the buyer its sender', async ({}, info) => {
    const locale = localeOf(info.project.name)
    expect(story.listingId).toBeTruthy()
    await as(context, page, U.anadoluEnerjiBuyer)
    const orders = () => one<{ n: number }>((sql) => sql`
      SELECT count(*)::int AS n FROM core.document WHERE kind = 'buyer_order' AND tenant_id = ${id(WALKTHROUGH.slice.buyer)}::uuid`).then((r) => r?.n ?? 0)
    const ordersBefore = await orders()

    /* Round 3 · Stage 5 (ADR-0015): azure_ptu is posted, so there is no desk match. The buyer
       opens the offer's Buy sheet and presses Buy — the press is the agreement. Whatever the
       buyer has not put on file yet is a section of the same form (the demo set's buyer has
       its card, its pledge and the confidentiality agreement on file — db/seed/walkthrough.ts
       checks it — so the sections are drawn only on a database that lost them). */
    await open(page, `/${locale}${routes.market.buy(story.listingId!)}`)
    let sheet = await openSheet(page)
    await expect(sheet.locator(`[data-buy="${story.listingId}"]`)).toBeVisible()
    /* Round 4 · Part 3 (lane L3b; SEAMS item 7): the card is no longer typed into the sheet. The pay step is a plain
       anchor to the processor's own page (`/go/payment-method?id=<offer>` → the mock hosted page in e2e), and the way
       back (`/back/payment-method`) is this Buy sheet again. */
    if ((await sheet.locator('[data-buy-step="pay"]').count()) > 0) {
      await sheet.locator('a[data-go="payment-method"]').click()
      await page.waitForURL(/\/dev\/mock-hosted\/payment-method/, { timeout: 30_000 })
      await page.locator('[data-mock-last4]').fill('4242')
      await page.locator('[data-mock-hosted-complete]').click()
      await page.waitForURL((u) => u.pathname.endsWith('/market') && u.searchParams.get('sheet') === 'buy', { timeout: 30_000 })
      sheet = await openSheet(page)
      await expect(sheet.locator(`[data-buy="${story.listingId}"]`)).toBeVisible()
      await expect(sheet.locator('[data-buy-step="pay"]'), 'the processor holds a verified card now').toHaveCount(0)
    }
    if ((await sheet.locator('[data-legal-act="pledge"]').count()) > 0) await sheet.getByTestId('confirm-mirror_intermediation_ban').click()
    // One press (walk loop 2, E5): the agreement, when the sheet still holds it, is accepted and
    // the lift follows in the same submit — no `review_total` stop, no second press.
    if ((await sheet.locator('[data-legal-act="nda"]').count()) > 0) await sheet.getByTestId('confirm-nda').click()
    await sheet.getByTestId('buy-submit').click()

    story.sliceId = await pollValue(() => one<{ id: string }>((sql) => sql`SELECT id::text FROM market.slice WHERE listing_id = ${story.listingId!}::uuid`).then((r) => r?.id))
    await expect.poll(() => sliceState(story.sliceId!), { timeout: 30_000 }).toBe('consent_requested')

    // The lift sent the letter inside the buyer's own request (0604 needs a NAMED sender): the
    // letter document is the buyer's upload, addressed to Azure's consent authority.
    const letter = await one<{ by: string; authority: string }>((sql) => sql`
      SELECT d.uploaded_by::text AS by, u.email AS authority
        FROM market.consent_request c
        JOIN core.document d ON d.id = c.letter_document_id
        JOIN market.consent_authority a ON a.id = c.authority_id
        JOIN auth."user" u ON u.id = a.provider_user_id
       WHERE c.slice_id = ${story.sliceId!}::uuid ORDER BY c.sent_at DESC LIMIT 1`)
    expect(letter?.by, 'the buyer is the letter\'s named sender').toBe(BUYER_USER)
    expect(letter?.authority, 'the letter is addressed to Azure\'s consent authority').toBe(U.azureAuthority)
    // The buyer's order is filed with the buyer — the record the proof pack cites in step 8.
    await expect.poll(orders, { timeout: 20_000 }).toBe(ordersBefore + 1)
    const order = await one<{ by: string }>((sql) => sql`
      SELECT uploaded_by::text AS by FROM core.document
       WHERE kind = 'buyer_order' AND storage_key LIKE ${`slice/${story.sliceId}/buyer-order/%`}`)
    expect(order?.by, 'the buyer\'s order names the buyer').toBe(BUYER_USER)

    // The desk sees a transfer only where a person is needed (lib/ui/desk-steps.ts): the letter
    // went on its own, so Desk › Today has no letter — and no match — for this one.
    await as(context, page, U.desk)
    const keys = await deskTodayKeys(page, locale)
    expect(keys, 'no letter to send for a posted offer').not.toContain(`letter:${story.sliceId}`)
    expect(keys, 'no match for a posted offer').not.toContain(`match:${story.listingId}`)
  })

  test('4 · the buyer reads its transfer at consent_requested, in Open', async ({}, info) => {
    const locale = localeOf(info.project.name)
    const { sliceId } = await demoSlice()
    await as(context, page, U.anadoluEnerjiBuyer)

    // The match is in flight, so it is a row of the Transfers tab's default (Open) view.
    await open(page, `/${locale}${routes.market.root}`)
    await expect(page.locator(`[data-blotter] a[href*="sheet=transfer&id=${sliceId}"]`).first()).toBeVisible()
    await open(page, transferSheet(locale, sliceId))
    const match = await openSheet(page)
    // The slice's state off the chip's `data-code` (CLAUDE.md rule 10): the record's ONE state
    // chip sits in the sheet's status line under its name (RouteSheet `status`; a title carries no chip).
    await expect(match.locator('[data-transfer-sheet]')).toHaveAttribute('data-state', 'consent_requested')
    await expect(match.locator('[data-sheet-status] [data-state-chip][data-code="consent_requested"]')).toBeVisible()
    // REMOVED (Round 3 · Stage 3): the sealed Lakeshore RFQ (n = k until its deadline) — an exhibit of
    // an organisation the demo set dropped; rfq.spec.ts asks for prices live and reads the count.
  })

  test('5 · Azure\'s consent authority consents in the request sheet; the funds are collected', async ({}, info) => {
    const locale = localeOf(info.project.name)
    const { sliceId } = await demoSlice()
    await as(context, page, U.azureAuthority)

    await open(page, `/${locale}${routes.provider.root}`)
    const request = await one<{ id: string }>((sql) => sql`SELECT id::text FROM market.consent_request WHERE slice_id = ${sliceId}::uuid ORDER BY sent_at DESC LIMIT 1`)
    expect(request).toBeTruthy()
    // Wave 5 (W5-L4): the Requests row opens the request sheet.
    await expect(page.locator(`a[href$="${routes.provider.sheet('request', request!.id)}"]`).first()).toBeVisible()
    await open(page, `/${locale}${routes.provider.sheet('request', request!.id)}`)
    const sheet = page.locator('[data-route-sheet="request"]')
    await expect(sheet).toBeVisible()
    // G4: the letter the authority answers is in the sheet and intact.
    await expect(sheet.locator('[data-consent-document="letter"]')).toHaveAttribute('data-status', 'intact')
    await sheet.getByRole('button', { name: msg(locale, 'provider', 'consents.sign'), exact: true }).click()
    await expect.poll(() => sliceState(sliceId), { timeout: 30_000 }).toBe('consented')
    const funded = await one<{ funds_collected_at: string | null }>((sql) => sql`SELECT funds_collected_at::text FROM market.settlement WHERE slice_id = ${sliceId}::uuid`)
    expect(funded?.funds_collected_at, 'funds collected on consent (ADR-04)').toBeTruthy()
  })

  test('6 · ops admin: Test tools › Clock +4 days (four business days), every due job runs', async ({}, info) => {
    const locale = localeOf(info.project.name)
    await as(context, page, U.opsAdmin)
    await advanceClock(page, locale, WALKTHROUGH.clockMoves[0])
  })

  test('7 · Azure\'s provisioning engineer records the delivery', async ({}, info) => {
    const locale = localeOf(info.project.name)
    const { sliceId } = await demoSlice()
    await as(context, page, U.azureEngineer)
    const request = await one<{ id: string }>((sql) => sql`SELECT id::text FROM market.consent_request WHERE slice_id = ${sliceId}::uuid ORDER BY sent_at DESC LIMIT 1`)
    expect(request).toBeTruthy()
    // The same request sheet the authority answered, now at its delivery step.
    await open(page, `/${locale}${routes.provider.sheet('request', request!.id)}`)
    const sheet = page.locator('[data-route-sheet="request"]')
    await expect(sheet.locator('[data-sheet-next]')).toBeVisible()
    for (const name of ['opProvisioned', 'opBillingReattributed', 'opObligationNetted']) {
      await sheet.locator(`input[name="${name}"]`).check()
    }
    await sheet.locator('input[name="buyerProviderTenantRef"]').fill('anadolu-enerji-azure-tenant')
    await sheet.getByRole('button', { name: msg(locale, 'provider', 'requests.sheet.recordDelivery'), exact: true }).click()
    await expect.poll(() => sliceState(sliceId), { timeout: 30_000 }).toBe('executed')
  })

  test('8 · ops admin: +1 day — the payout, the fee apart from it, and the proof pack sealed by the job', async ({}, info) => {
    const locale = localeOf(info.project.name)
    const { sliceId, listingId } = await demoSlice()
    await as(context, page, U.opsAdmin)
    await advanceClock(page, locale, WALKTHROUGH.clockMoves[1])

    // Payout: the whole transfer amount, never netted; the fee is its own invoice (Invariant 2).
    const settled = await one<{ state: string; transfer_amount: string; payout_amount: string | null; payout_at: string | null }>((sql) => sql`
      SELECT state::text, transfer_amount::text, payout_amount::text, payout_at::text FROM market.settlement WHERE slice_id = ${sliceId}::uuid`)
    expect(settled?.state).toBe('paid_out')
    expect(settled?.payout_amount).toBe(settled?.transfer_amount.replace('-', ''))
    const invoices = await readDb((sql) => sql<{ number: string; amount: string }[]>`
      SELECT i.stripe_invoice_ref AS number, i.amount::text FROM market.fee_invoice i JOIN market.fee_assessment a ON a.id = i.fee_assessment_id
       WHERE a.slice_id = ${sliceId}::uuid AND i.side = 'seller'`)
    /* THE SELLER FEE IS INVOICED, OR WAIVED AS ONE OF THE FIRST THREE PRINTS (20 §6; gate fixes,
       10 Oct 2026). `finaliseFees` (lib/actions/transfers/core/fees.ts) waives the seller fee of
       the venue's first three prints, ever, and logs what it would have been; `issueFeeInvoices`
       then has nothing to invoice. The gate seed carries no print, so this trade is one of the
       three — unless journeys before it printed three. The record says which, and either way the
       fee never touches the payout above. tests/db/transfers.test.ts holds the invoiced branch
       (one invoice per side, TRY with a USD reference for a TR party). */
    const fee = await one<{ waived: boolean; seller_fee: string; would_have_been: string | null; waivers: number }>((sql) => sql`
      SELECT a.waived, a.seller_fee::text, w.would_have_been::text,
             (SELECT count(*)::int FROM market.fee_waiver WHERE reason = 'launch_first_three') AS waivers
        FROM market.fee_assessment a LEFT JOIN market.fee_waiver w ON w.fee_assessment_id = a.id
       WHERE a.slice_id = ${sliceId}::uuid`)
    expect(fee, 'the trade carries its fee assessment').toBeTruthy()
    if (fee!.waived) {
      expect(fee!.waivers, 'a launch waiver: at most three, ever').toBeLessThanOrEqual(3)
      expect(Number(fee!.would_have_been), 'the waiver logs what the fee would have been').toBeGreaterThan(0)
      expect(Number(fee!.seller_fee)).toBe(0)
      expect(invoices, 'nothing to invoice on a waived fee').toHaveLength(0)
    } else {
      expect(fee!.waivers, 'a print is invoiced only once the three waivers are used').toBe(3)
      expect(invoices, 'a separate fee invoice').toHaveLength(1)
    }

    /* Round 3 · Stage 5 (plan 3d): after delivery nothing to sign. The same clock move ran
       `settlement_run` and then `evidence_assembly` (lib/jobs/registry.ts JOB_ORDER), which sealed
       the pack with no human press: the signed offer and its ask, the buyer's order, and the desk
       lead's standing broker statement in force (seeded at the epoch, db/seed/desk.ts). */
    const pack = await pollValue(() =>
      one<{ complete: boolean; manifest: Record<string, unknown> | null }>((sql) => sql`
        SELECT complete, manifest FROM market.evidence_pack WHERE slice_id = ${sliceId}::uuid AND complete`),
    )
    const manifest = (pack.manifest ?? {}) as {
      price_basis?: string
      offer_document?: { id?: string; ask?: string }
      buyer_order?: { id?: string }
      standing_statement?: { id?: string }
      commitment_verified?: boolean
      settled_price?: { signed?: boolean }
    }
    expect(manifest.price_basis, 'proven by the posted offer, not by two signatures').toBe('posted_offer')
    expect(Number(manifest.offer_document?.ask), 'the offer it cites carries the ask the buyer paid').toBe(Number(WALKTHROUGH.slice.price))
    const orderDoc = await one<{ kind: string }>((sql) => sql`SELECT kind FROM core.document WHERE id = ${manifest.buyer_order?.id ?? '00000000-0000-0000-0000-000000000000'}::uuid`)
    expect(orderDoc?.kind, 'the pack cites the buyer\'s order').toBe('buyer_order')
    expect(manifest.standing_statement?.id, 'the pack cites the seeded standing broker statement').toBe(SEEDED_STATEMENT)
    expect(manifest.commitment_verified, 'sold on a verified commitment').toBe(true)
    expect(manifest.settled_price?.signed, 'the settled price is cited unsigned').toBe(false)
    const offerOf = await one<{ ok: boolean }>((sql) => sql`
      SELECT EXISTS (SELECT 1 FROM core.document d WHERE d.id = ${manifest.offer_document?.id ?? '00000000-0000-0000-0000-000000000000'}::uuid
                       AND d.storage_key LIKE ${`listing/${listingId}/%`}) AS ok`)
    expect(offerOf?.ok, 'the offer it cites is this listing\'s signed offer').toBe(true)

    // The seller: the invoice (or the waived fee) in Money, and a transfer sheet with nothing left to press.
    await as(context, page, U.northwindTrader)
    await open(page, invoicesTab(locale))
    if (fee!.waived) await expect(page.locator(`[data-money-row="waiver:${sliceId}"]`)).toBeVisible()
    else await expect(page.locator('[data-blotter]')).toContainText(invoices[0].number)
    await open(page, transferSheet(locale, sliceId))
    const sheet = await openSheet(page)
    await openFold(page, 'proof')
    await expect(sheet.getByRole('button', { name: msg(locale, 'transfers', 'settlement.sign') }), 'nothing to sign after delivery').toHaveCount(0)

    // The desk: no payout to make and no proof to press for this one (lib/ui/desk-steps.ts — a
    // sealed pack waiting for its print is at most a `print_wait` row, which waits on the index).
    await as(context, page, U.desk)
    const keys = await deskTodayKeys(page, locale)
    for (const step of ['payout', 'payout_held', 'proof']) expect(keys, `no ${step} step for a posted trade the jobs closed`).not.toContain(`${step}:${sliceId}`)
  })

  test('9 · compliance: approve and apply the owner\'s payout-destination change', async ({}, info) => {
    const locale = localeOf(info.project.name)
    // REMOVED (Round 3 · Stage 3): releasing the amber hold — its listing belonged to an organisation
    // the demo set dropped (the WALKTHROUGH.parked.amberHoldDueHours pin finds no row).

    /* The payout-destination change Northwind's owner asked for (the seeded exhibit,
       db/seed/compliance.ts): a compliance seat that did not ask approves AND applies it in one
       confirmed press, in the change's two-person sheet over To do (08 §6; W5-14). Moving where an
       organisation is paid is a confirmed act (SECURITY-R1 SEC-011): "Confirm it's you" first, on
       THIS session. The second person is the head of compliance (the gate's coverage seat). */
    await as(context, page, HEAD_COMPLIANCE)
    const pendingChange = await one<{ id: string }>((sql) => sql`
      SELECT f.id::text FROM ops.four_eyes_action f
       WHERE f.kind = 'payout_destination_change' AND f.approved_at IS NULL AND f.executed_at IS NULL AND f.returned_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM ops.four_eyes_action g WHERE g.kind = f.kind AND g.subject_ref = f.subject_ref AND g.id <> f.id
                           AND (g.payload -> 'supersedes') @> jsonb_build_array(f.id::text))
       ORDER BY f.requested_at DESC LIMIT 1`)
    const fourEyesId = pendingChange?.id as string
    expect(fourEyesId, 'a payout change waits for a second person').toBeTruthy()
    await open(page, `/${locale}${routes.compliance.sheet('payouts', fourEyesId)}`)
    await stepUp(page)
    const sheet = page.getByRole('dialog')
    const approveApply = msg(locale, 'common', 'staff.fourEyes.approveApply')
    await sheet.getByRole('button', { name: approveApply, exact: true }).click()
    await sheet.getByRole('group', { name: msg(locale, 'common', 'staff.fourEyes.applyTitle') }).getByRole('button', { name: approveApply, exact: true }).click()
    await expect
      .poll(async () => (await one<{ executed_at: string | null }>((sql) => sql`SELECT executed_at::text FROM ops.four_eyes_action WHERE id = ${fourEyesId}::uuid`))?.executed_at, { timeout: 20_000 })
      .toBeTruthy()
    const applied = await one<{ approved_by: string | null; requested_by: string; bound: boolean }>((sql) => sql`
      SELECT f.approved_by::text, f.requested_by::text,
             EXISTS (SELECT 1 FROM compliance.trusted_payout_account a
                      WHERE a.change_four_eyes_id = f.id AND a.processor_external_account_ref = f.payload ->> 'processor_ref') AS bound
        FROM ops.four_eyes_action f WHERE f.id = ${fourEyesId}::uuid`)
    expect(applied?.approved_by, 'a second, distinct person approved it').not.toBe(applied?.requested_by)
    expect(applied?.bound, 'the account moved to exactly the requested reference').toBe(true)
  })

  /* Round 4 · Part 3 (SEAMS item 7, second half): Settings › Payments' payout row is the PROCESSOR's door
     (lib/payments/doors.ts goPayoutAccount → the mock hosted onboarding page → /back/payout-account, which writes the
     destination from what the processor verified, lib/payments/payee.ts). Every organisation of the demo set has a
     typed destination the mock processor adopted, so the door is never drawn for them; the step uses a one-person
     company with no destination (e2e/fixtures/one-person.ts), removed again at its end. The first trip ADDS the first
     destination (no second person, 08 §6); [Change…] on the same account is the door again, and coming back with the
     same bank account changes nothing — no four-eyes request. */
  test('9a · an owner with no payout destination: Settings › Payments to the processor\'s page and back, then Change… with the same account', async ({}, info) => {
    const locale = localeOf(info.project.name)
    const owner = await createOnePerson({ locale, tier: 'T2' })
    try {
      await as(context, page, owner.email)
      const payments = `/${locale}${routes.settings.section('payments')}`
      const backOnPayments = (u: URL) => u.pathname.endsWith('/settings') && u.searchParams.get('section') === 'payments'
      const destinations = () =>
        readDb((sql) => sql<{ id: string; holder: string; country: string; last4: string | null }[]>`
          SELECT id::text, account_holder_name AS holder, btrim(bank_jurisdiction::text) AS country, last4
            FROM compliance.trusted_payout_account WHERE tenant_id = ${owner.tenantId}::uuid AND active`)
      expect(await destinations(), 'no payout destination yet').toHaveLength(0)

      /* The trip, as a person takes it: the door (a plain anchor, after "Confirm it's you" — SEC-011), the processor's
         page with the holder it pre-filled, Finish, and back on Settings › Payments. */
      const trip = async () => {
        await open(page, payments)
        await stepUp(page)
        const door = page.locator('[data-settings-row="payout"] a[data-go="payout-account"]')
        await expect(door).toHaveCount(1)
        await door.click()
        await page.waitForURL(/\/dev\/mock-hosted\/payout-account/, { timeout: 30_000 })
        await expect(page.locator('[data-mock-holder]'), 'the processor pre-fills the organisation\'s name').toHaveValue(owner.org)
        await page.locator('[data-mock-hosted-complete]').click()
        await page.waitForURL(backOnPayments, { timeout: 30_000 })
      }

      await trip()
      const added = await destinations()
      expect(added, 'the first destination, written from the processor\'s account').toHaveLength(1)
      expect(added[0]).toMatchObject({ holder: owner.org, country: 'TR', last4: '6789' })
      const row = page.locator('[data-settings-row="payout"]')
      await expect(row).toContainText('6789')

      // [Change…] on the same account is the processor's door again; the same bank account comes back.
      await trip()
      const after = await destinations()
      expect(after.map((d) => d.id), 'the same destination, nothing moved').toEqual(added.map((d) => d.id))
      expect(after[0]?.last4).toBe('6789')
      const filed = await readDb((sql) => sql<{ n: number }[]>`
        SELECT count(*)::int AS n FROM ops.four_eyes_action
         WHERE kind = 'payout_destination_change' AND subject_ref = ${`payout_account:${added[0]!.id}`}`)
      expect(filed[0]?.n, 'the same account files no change for a second person').toBe(0)
    } finally {
      await removeOnePerson(owner)
    }
  })

  test('10 · index admin: Accept and print the pack, record Series A\'s calculation, and publish it', async ({}, info) => {
    const locale = localeOf(info.project.name)
    const { sliceId } = await demoSlice()
    const seriesId = id(WALKTHROUGH.seriesA.key)
    await as(context, page, U.indexAdmin)

    /* W6-R: the intake page is Inputs › Transfers in; one pack is its intake sheet (A6 §6.16),
       whose one filled button is "Accept" (`index.inputs.accept`) — the pack's own form,
       `data-index-form="accept-<slice>"`, drawn only for a complete pack (ADR-03). */
    await open(page, `/${locale}${withQuery(routes.index.inputs, { sheet: 'intake', id: sliceId })}`)
    const intake = await openSheet(page)
    await expect(intake.locator(`[data-intake-sheet="${sliceId}"]`)).toHaveAttribute('data-complete', 'true')
    await intake.locator(`[data-index-form="accept-${sliceId}"]`).getByRole('button', { name: msg(locale, 'index', 'inputs.accept'), exact: true }).click()
    await expect.poll(() => sliceState(sliceId), { timeout: 30_000 }).toBe('printed')
    // Sold on a verified commitment: the print is a series input at once, not held (1004).
    const print = await one<{ held: boolean }>((sql) => sql`
      SELECT held_for_review AS held FROM index.market_reference WHERE listing_id = (SELECT listing_id FROM market.slice WHERE id = ${sliceId}::uuid) AND is_print`)
    expect(print?.held, 'the demo\'s print is not held').toBe(false)

    /* W6-L4 (A6 §6.15), one act since Round 4 · Part 2 (#65): the series page shows today's value
       computed live, says what it would publish (`data-sheet-next`, the flag in
       `data-preview-flagged`), and "Publish today's value…" asks — the value, the day, that it can
       be revised once — before its confirm computes, records and publishes in one transaction,
       checked against the hash of the window the page showed. With the seed's prints in the window and the demo's
       own, every threshold holds (db/seed/index-area.ts: 5 trades, 3 pairs, 40% pair, 30% party):
       the clock stands at epoch +5d here (steps 6–8), so the 30-day window (lib/index/assessment.ts
       DEFAULT_WINDOW_DAYS) holds A4–A10 — seven prints from seven pairs, A1–A3 at −28d fell out —
       plus the demo's print: 8 prints, 8 pairs, max share 12.5%. So the draft is unflagged, and the
       journey asserts exactly that; were the seed ever thinned below the caps, the honest result
       would be "assessment" and this step must switch to `series.publishFlagged` with
       `data-preview-flagged="true"`. */
    await open(page, `/${locale}/index/series/${seriesId}`)
    const next = page.locator('[data-sheet-next][data-preview-flagged]')
    await expect(next).toBeVisible({ timeout: 30_000 })
    await expect(next, 'the window on the demo\'s day holds every threshold (the seven seeded prints in the window and the demo\'s)').toHaveAttribute('data-preview-flagged', 'false')
    await expect(next).toHaveText(msg(locale, 'index', 'series.draftUnflagged'))
    const publish = page.locator('[data-page-header] [data-page-actions] [data-index-form="publish"]')
    await publish.getByRole('button', { name: msg(locale, 'index', 'series.publishToday'), exact: true }).click()
    await publish.getByRole('button', { name: msg(locale, 'index', 'series.publishUnflagged'), exact: true }).click()
    const point = await pollValue(() =>
      one<{ n_tx: number; n_pairs: number; flagged: boolean }>((sql) => sql`
        SELECT n_tx, n_pairs, flagged FROM index.series_point WHERE series_id = ${seriesId}::uuid AND published_at IS NOT NULL ORDER BY published_at DESC, as_of DESC LIMIT 1`),
    )
    expect(point.flagged, 'published unflagged').toBe(false)
    expect(point.n_tx, 'at least the five trades an index day needs').toBeGreaterThanOrEqual(5)
    expect(point.n_pairs, 'from at least three pairs').toBeGreaterThanOrEqual(3)
    story.nTx = point.n_tx
  })

  test('11 · public /series/A: based on n transactions from m counterparties, ref-v0, the clock stamp', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const anon = await browser.newContext()
    const pub = await anon.newPage()
    const res = await pub.goto(`/${locale}/series/${id(WALKTHROUGH.seriesA.key)}`)
    expect(res?.status()).toBe(200)
    // The count is the PUBLISHED POINT's own, read back from the record: the threshold card at
    // step 10 counts the intake, and the gate seed's related-party rows (inv-10) are intake the
    // publication excludes, so the two differ by design. `story.nTx` is only the fallback.
    const n = (await one<{ n: number }>((sql) => sql`
      SELECT n_tx AS n FROM index.series_point WHERE series_id = ${id(WALKTHROUGH.seriesA.key)}::uuid AND published_at IS NOT NULL ORDER BY published_at DESC, as_of DESC LIMIT 1`))?.n ?? story.nTx
    const line = msg(locale, 'index', 'shared.basedOn').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\{n\\}', String(n)).replace('\\{m\\}', '\\d+')
    await expect(pub.locator('main')).toContainText(new RegExp(line))
    /* The PUBLICATION's own methodology version and moment — not "somewhere in main". Every
       quiet figure's popover carries a methodology version and a UTC stamp of its own (CLAUDE.md
       rule 1), so a page-wide `toContainText('ref-v0')` would pass on a page whose headline had
       lost both. Since the Wave 1 quiet pass the version is in the HEADLINE figure's provenance
       panel (in the DOM whether open or not), and the stamp is the panel header's
       `[data-published-at]`. */
    await expect(pub.locator('[data-figure="public/series:value"]')).toContainText('ref-v0')
    const publishedAt = pub.locator('[data-published-at] time')
    await expect(publishedAt).toBeVisible()
    // Still the UTC stamp, not merely a <time>: `+ time` alone would be satisfied by a
    // date-only <Stamp>, and the step's own title is "the clock stamp".
    await expect(publishedAt).toContainText('UTC')
    await expectAmberOnlyOnTransacted(pub, 'public series')
    /* The public series page is opened in its own anonymous context, so it never goes
       through `open()` — the two page-wide contracts are asserted here by hand. The count
       first, because `expectProvenanceInPopover` passes on a page with no quiet figure and
       this call is here to say something about the headline figure in particular. */
    expect(await pub.locator('[data-figure][data-density="quiet"]').count(), 'quiet figures to check').toBeGreaterThan(0)
    await expectProvenanceInPopover(pub, 'public series')
    // Never a party's name on the public page (ADR-07): neither side of the demo's trade.
    for (const party of ['Northwind', 'Anadolu']) await expect(pub.locator('main')).not.toContainText(party)
    await anon.close()
  })

  test('12 · oversight queue and the regulator landing', async ({}, info) => {
    const locale = localeOf(info.project.name)
    await as(context, page, U.oversight)
    // W6-R: /index/oversight is Governance › Oversight (A6 §3.4); the open decisions are Today rows
    // (W5). The committee roster is the fold's table.
    await open(page, `/${locale}${withQuery(routes.index.governance, { open: 'oversight' })}`)
    await expect(page.locator('main [data-governance]')).toBeVisible()

    await as(context, page, U.regulator)
    await open(page, `/${locale}/regulator`)
    await expect(page.locator('main [data-figure], main [data-figure-cell]').first()).toBeVisible()
    await expect(page.locator('main form')).toHaveCount(0)
  })

  test('13 · the TR↔TR match: TRY in the TRY book, with the USD reference', async ({}, info) => {
    const locale = localeOf(info.project.name)
    const trySlice = await one<{ id: string }>((sql) => sql`SELECT id::text FROM market.slice WHERE listing_id = ${id(WALKTHROUGH.rows.tryMatchListing)}::uuid`)
    expect(trySlice, 'the seeded TR↔TR slice').toBeTruthy()

    // The buyer's side of the TR↔TR match (Bosphorus, one person who buys alone): every amount in TRY.
    await as(context, page, U.bosphorusOwner)
    await open(page, transferSheet(locale, trySlice!.id))
    // The record, not the workspace under it: the board quotes the USD book in dollars.
    const record = await openSheet(page)
    await expect(record).toContainText(/TRY [\d,]+\.\d{2}/)
    await expect(record).not.toContainText(/\$[\d,]+\.\d{2}/)

    // The seller's TRY listing (Anadolu Enerji's Seller): the try_domestic book, the corridor in
    // TRY with its USD reference, the same number strings in /en and /tr (ADR-06, PRD §2.11).
    await as(context, page, U.anadoluEnerjiSigning)
    const corridorOf = async (l: Locale) => {
      await open(page, transferSheet(l, id(WALKTHROUGH.rows.anadoluPrecheckListing)))
      const listing = await openSheet(page)
      // The book is a row of the sheet's Details fold (W2-L5, T3): its word reads "TRY,
      // domestic" / "TRY, yurt içi" and the `try_domestic` code lives in `data-code`
      // (CLAUDE.md rule 10). The corridor is in the same fold.
      await openFold(page, 'details')
      await expect(listing.locator('[data-transfer-sheet] [data-code="try_domestic"]')).toBeVisible()
      const text = (await listing.getByTestId('corridor-preview').innerText()).replace(/\s+/g, ' ')
      return (text.match(/TRY [−-]?[\d,]+\.\d+|\$[−-]?[\d,]+\.\d+/g) ?? []).join(' | ')
    }
    const here = await corridorOf(locale)
    expect(here).toMatch(/TRY [\d,]+\.\d+/)
    expect(here).toMatch(/\$[\d,]+\.\d+/)
    expect(await corridorOf(locale === 'tr' ? 'en' : 'tr')).toBe(here)
    // REMOVED (Round 3 · Stage 3): the TRY fee invoice to a TR-resident party — the demo set's TR↔TR
    // match is at `matched` (db/seed/transfers.ts `try-match`), and a fee is invoiced at settlement.
  })

  // Run last on purpose: these two are independent of the print chain, and a dead end here
  // must not hide the index, public, oversight, regulator and TRY steps behind a serial skip.
  test('14 · compliance (walkthrough step 9, continued): approve the Anadolu Enerji listing precheck and the waitlist entry', async ({}, info) => {
    const locale = localeOf(info.project.name)
    // Anadolu Enerji's TRY listing: kyb_cleared → consent_precheck, from the pipeline.
    await as(context, page, U.compliance)
    // Wave 5 (W5-L2): the precheck is taken in the transfer sheet, never in a row — over
    // Desk › Transfers since W6-R.
    await open(page, `/${locale}${routes.desk.transfer(id(WALKTHROUGH.rows.anadoluPrecheckListing))}`)
    const precheck = page.locator('form', { has: page.locator(`input[name="listingId"][value="${id(WALKTHROUGH.rows.anadoluPrecheckListing)}"]`) })
    await precheck.getByRole('button', { name: msg(locale, 'desk', 'pipeline.precheck') }).first().click()
    await expect
      .soft(async () => {
        await expect
          .poll(async () => (await one<{ state: string }>((sql) => sql`SELECT state::text FROM market.listing WHERE id = ${id(WALKTHROUGH.rows.anadoluPrecheckListing)}::uuid`))?.state, { timeout: 20_000 })
          .toBe('consent_precheck')
      }, 'compliance approves Anadolu Enerji listing precheck')
      .toPass({ timeout: 25_000 })

    /* The pending waitlist entry (Rosalind Beck of Cartwright Analytics, db/seed/demo-set.ts
       WAITLIST_APPLICANT). SECURITY-R1 SEC-040: an approval needs the applicant's address
       CONFIRMED and the company's domain PROVED — without them it is refused `email_unverified` /
       `domain_unproven` and `approved_at` stays null.
         · The address is the applicant's to confirm (a completed password reset stamps it);
           no officer control exists, so it is this journey's precondition, set behind the
           app's back when the seed has not already set it.
         · The domain is proved HERE, by the officer: Verify domain asks the DomainProof
           adapter (mocked: yes for any domain not marked `unproven`) and stamps the entry —
           and answers the same "checked" when the seed had already proved it. */
    await applicantConfirmedTheirAddress(id(WALKTHROUGH.rows.waitlistEntry))
    // W6-R: the waitlist page is To do (V14); one application is its sheet (W5).
    const waitlist = await page.goto(`/${locale}${routes.compliance.sheet('waitlist', id(WALKTHROUGH.rows.waitlistEntry))}`)
    expect.soft(waitlist?.status(), 'the waitlist sheet over To do renders').toBe(200)
    if (waitlist?.status() === 200) {
      const card = page.getByRole('dialog')
      await card.getByRole('button', { name: msg(locale, 'compliance', 'waitlist.verifyDomain'), exact: true }).click()
      await expect.soft(card.getByText(exactly(msg(locale, 'compliance', 'waitlist.domainChecked'))), 'the officer proved the domain').toBeVisible({ timeout: 20_000 })
      await expect
        .soft.poll(async () => (await one<{ proven: boolean }>((sql) => sql`SELECT domain_dns_proof_at IS NOT NULL AS proven FROM core.waitlist_entry WHERE id = ${id(WALKTHROUGH.rows.waitlistEntry)}::uuid`))?.proven, { timeout: 20_000 })
        .toBe(true)
      await card.getByRole('button', { name: msg(locale, 'compliance', 'waitlist.approve'), exact: true }).click()
      await expect
        .soft.poll(async () => (await one<{ approved_at: string | null }>((sql) => sql`SELECT approved_at::text FROM core.waitlist_entry WHERE id = ${id(WALKTHROUGH.rows.waitlistEntry)}::uuid`))?.approved_at, { timeout: 20_000 })
        .toBeTruthy()
      // Nothing on the card refused it (a refusal names its code in `data-refusal-code`).
      await expect.soft(card.locator('[data-refusal-code]'), 'the approval was not refused').toHaveCount(0)
    }
  })
})
