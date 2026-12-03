/* The provider portal journey, in both locales (P5G-provider.md build item 7; rewritten for the
   demo set at the Round 3 gate — db/seed/demo-set.ts: Azure's consent authority and its
   provisioning engineer are the portal's two seats).

     1. Requests → Consent → Record delivery. The Azure authority signs in, opens an unanswered
        azure_ptu consent request from Provider › Requests (the seed's own: Northwind → Anadolu
        Enerji, `db/seed/provider.ts` `northwind-pending`) and consents — the letter and the
        transfer terms drawn above the button; then the provisioning engineer (same provider, a
        fresh sign-in) opens the SAME sheet and records the delivery.
     2. A refusal in writing. A posted offer bought live (Northwind's Trader lists one unit,
        Anadolu Enerji's Buyer presses Buy — the letter goes to Azure at once, Round 3 · Stage 5),
        and the Azure authority refuses it in writing: "Refuse in writing…" asks why first.
     3. The briefing says "not enough contributing tenants" — the demo set has one azure_ptu buyer
        reservation, below the five the anonymity rule needs (plan Part 4a: by design) — and draws
        no curve and no share.
     4. Your record: four folds, and a carve-out to sign asks for the tick before it signs.

   REMOVED (Round 3 · Stage 3, the demo set): the Nebius authority and its seeded `nebius-requested`
   exhibit, and the briefing's curve over five seeded azure_ptu buyer reservations — the provider
   portals and the reservations went with the organisations the set dropped.

   Wave 0 (24 Sep 2026): before the authority consents, the page must SHOW what is consented to
   (G4) — the consent letter naming seller and buyer and the transfer terms, both unchanged since the
   request was sent, drawn above the Consent button — and the progress line prints each state's
   gloss once, never its code beside it (T5, "matched matched").

   Wave 5 (W5-L4, 26 Sep 2026; w5-staff-lists.md §5.9–5.10): the inbox is Provider › Requests,
   a work list whose rows are links, and the consent and execution pages are ONE request sheet
   over it (`/provider?sheet=request&id=`; the old pages answer 308 there).

   The locale under test comes from the Playwright project (`en` / `tr`) — written once,
   run twice, same convention as e2e/journeys/{auth,desk}.spec.ts. */
import { expect, test, type Locator, type Page } from '@playwright/test'
import 'dotenv/config'
import postgres from 'postgres'

import { epoch, WALKTHROUGH } from '../../db/seed/scenario'
import { routes } from '../../lib/routes'
import { storageStateFor } from '../fixtures/auth'
import { readDb } from '../fixtures/db'
import { isolateJourney, syncServerClock } from '../fixtures/isolation'
import { msg } from '../fixtures/messages'
import { listViaWizard } from '../fixtures/wizard'

const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')
const AZURE_AUTHORITY = WALKTHROUGH.users.azureAuthority
const AZURE_ENGINEER = WALKTHROUGH.users.azureEngineer
/** The buyer's tenant reference at Azure the engineer records (a fixture string). */
const BUYER_AZURE_REF = 'anadolu-enerji-azure-tenant'

type Locale = 'en' | 'tr'

function localeOf(projectName: string): Locale {
  return projectName === 'tr' ? 'tr' : 'en'
}

const T = {
  en: {
    email: 'Email', password: 'Password', signIn: 'Sign in',
    inboxTitle: 'Consent requests', open: 'Open', consent: 'Consent', refuse: 'Refuse in writing',
    reasonPlaceholder: 'Reason for refusal', goToExecution: 'Go to the execution checklist',
    fundsCollected: 'Funds collected. The execution window is open.',
    opProvisioned: "Provisioned to the buyer's tenant", opBillingReattributed: 'Billing re-attributed to the buyer',
    opObligationNetted: "Seller's obligation netted",
    confirm: 'Confirm execution', briefingTitle: 'Briefing', notEnough: 'Not enough contributing tenants',
    shareCap: 'No organisation is above the share cap.',
    executionTitle: 'Execution', refusedGloss: 'Refused in writing', executionPending: 'Waiting for the provider to confirm the three operations.',
  },
  tr: {
    email: 'E-posta', password: 'Parola', signIn: 'Giriş yap',
    inboxTitle: 'Onay talepleri', open: 'Aç', consent: 'Onayla', refuse: 'Yazılı olarak reddet',
    reasonPlaceholder: 'Ret nedeni', goToExecution: 'Gerçekleştirme kontrol listesine git',
    fundsCollected: 'Tutar tahsil edildi. Gerçekleştirme penceresi açık.',
    opProvisioned: 'Alıcının kiracılığına tahsis edildi', opBillingReattributed: 'Faturalandırma alıcıya yeniden atandı',
    opObligationNetted: 'Satıcının yükümlülüğü mahsup edildi',
    confirm: 'Gerçekleştirmeyi onayla', briefingTitle: 'Bilgilendirme', notEnough: 'yeterli katkı sağlayan kiracı yok',
    shareCap: 'Hiçbir kuruluş pay sınırının üzerinde değil.',
    executionTitle: 'Gerçekleştirme', refusedGloss: 'Yazılı olarak reddedildi', executionPending: 'Sağlayıcının üç işlemi onaylaması bekleniyor.',
  },
} as const

/* Signing in is a server action plus a CLIENT redirect: `<RedirectOnSignIn>`
   (components/auth/login-form.tsx) calls `router.replace(to)` only once the action has
   answered `ok`, and the session cookie arrives on that same response. Returning from
   `signIn()` the moment the button is clicked raced both: a `page.goto()` fired before the
   cookie existed and the portal answered its signed-out E0 (gate round 2). So wait for the
   landing the form actually goes to.

   That landing is the seat's own area, resolved by lib/auth/landing.ts (`landingFor`): every
   provider seat (account_owner · provider_engineer · provider_viewer) lands on `/provider`.
   Until wave 4 `/` was a placeholder every seat landed on, and this helper waited for
   `/${locale}$` — a URL a provider seat no longer visits, so the wait ran out on a page that
   had signed in correctly (gate run: "stayed on http://localhost:3100/en/provider").
   Waiting for `/${locale}/provider` proves the cookie arrived AND that the landing resolver
   sends a provider seat to its portal. The portal path under test is opened explicitly
   afterwards, by `openAs`. */
async function signIn(page: Page, locale: Locale, email: string): Promise<void> {
  await page.context().clearCookies()
  await page.goto(`/${locale}/login`)
  await page.getByLabel(T[locale].email).fill(email)
  await page.getByLabel(T[locale].password, { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: T[locale].signIn }).click()
  try {
    await page.waitForURL((url) => new RegExp(`^/${locale}/provider/?$`).test(url.pathname), { timeout: 30_000 })
  } catch {
    // A sign-in that never lands is a refusal banner or a wrong landing, not a slow page: say which.
    const banner = await page.locator('[role="alert"]:not(#__next-route-announcer__)').first().innerText({ timeout: 1_000 }).catch(() => '')
    throw new Error(`sign-in as ${email} did not land on /${locale}/provider (at ${page.url()})${banner ? ` — ${banner.replace(/\s+/g, ' ').trim()}` : ''}`)
  }
}

/** Sign `email` in, then open `path` (a locale-prefixed provider route) as that seat. */
async function openAs(page: Page, locale: Locale, email: string, path: string): Promise<void> {
  await signIn(page, locale, email)
  await page.goto(path)
}

/* A provider form is a SERVER ACTION, not a navigation: the POST is still in flight when
   `click()` returns, and a `page.reload()` fired straight after it cancels that POST. Gate
   round 2's trace recorded exactly that for the confirm step — `POST /<locale>/provider/
   executions/<sliceId>` carrying all three ops `true`, the buyer ref and the idempotency
   key, answered `-1` (aborted: no status, no timings) — so nothing reached the database,
   the slice stayed `consented`, and the reloaded page correctly showed the pending line and
   the form again. The action itself is sound: full-lifecycle.spec.ts step 7 drives the same
   `recordExecutionAction` and polls `market.slice.state` instead of reloading.

   <ProviderForm> (components/provider/provider-form.tsx) refreshes the route itself once
   the action answers `ok` (wave-4 E11), so the page updates with no reload at all — the
   consent step above already relies on it. Wait for the page the action produced; if the
   action refused instead, its banner is on the form, so say what it said rather than
   reporting a bare timeout. */
/* CONSENT AND EXECUTION ARE TWO MOMENTS, and the database says so: `market.slice`'s
   `slice_consent_before_execution` CHECK (0007) is `consented_at < executed_at` — strictly
   — because Invariant 3 orders the three moments that matter. The demo clock is PINNED
   (MOCK_CLOCK + CLOCK_EPOCH, and `ops.now()` reads `ops.clock_override` first), so a
   journey that consents and then confirms execution writes the SAME instant into both
   columns, and the execution is correctly refused `moments_out_of_order` — the gate run of
   17 Sep, both locales: "rule Invariant 3 — consented_at < executed_at < settled_at ≤
   printed_at" on the refreshed page.

   The walkthrough solves this by narrating the days that pass: full-lifecycle.spec.ts
   step 6 advances the clock four days between its consent (step 5) and its execution
   (step 7). This file does not run the due jobs a clock advance runs — it is one journey,
   not the demo — so it does the smaller, true thing instead: the authority consents EARLIER
   in the same business day, and the engineer provisions at the walkthrough's "now". The
   clock only ever moves BACKWARD from the epoch here and is put back before the execution
   step, so no row this file writes carries a timestamp in the future, and
   `isolateJourney(test)` restores the walkthrough clocks around the file either way.

   `ops.clock_override` is written as the cluster superuser with `app.env = 'dev'` in the
   transaction — exactly what db/seed/index.ts and e2e/fixtures/isolation.ts do, and what
   the override's own trigger requires; nothing is loosened. `syncServerClock()` (P6's) then
   makes the running server re-read it. */
const CONSENT_OFFSET_HOURS = 4

async function setBusinessClock(at: Date): Promise<void> {
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('provider.spec: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  try {
    await sql.begin(async (tx) => {
      await tx`SELECT set_config('app.env', 'dev', true), set_config('app.now', ${at.toISOString()}, true)`
      await tx`
        INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${at}, now())
        ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at, set_at = EXCLUDED.set_at`
    })
  } finally {
    await sql.end({ timeout: 5 })
  }
  await syncServerClock()
}

async function expectExecutionConfirmed(page: Page, checklist: Locator, pending: string, buyerRef: string, where: string): Promise<void> {
  try {
    await expect(checklist.getByText(pending)).toHaveCount(0, { timeout: 30_000 })
  } catch {
    const banner = await page
      .locator('form [role="alert"]')
      .first()
      .innerText({ timeout: 1_000 })
      .catch(() => '')
    throw new Error(`the three operations were not confirmed ${where} (at ${page.url()})${banner ? ` — ${banner.replace(/\s+/g, ' ').trim()}` : ''}`)
  }
  await expect(checklist.getByText(buyerRef)).toBeVisible()
}

isolateJourney(test)

test.describe('provider portal', () => {
  // The unanswered-request branch below is the one this file is written for; the answered
  // branch is the fallback for a re-run against a database this file has already walked.
  // In the full suite both projects take the WRITE branch: full-lifecycle.spec.ts sorts
  // before this file and resets the walkthrough database in its own beforeAll/afterAll, so
  // `tr` starts from a fresh seed (different slice ids in the two traces prove it). In a
  // single-file run (`playwright test e2e/journeys/provider.spec.ts --project=en
  // --project=tr`) only global-setup resets, once, so `en` answers the request and `tr`
  // finds it answered and walks the read side of the same exhibit instead.
  test('the azure authority consents the seeded request; the engineer records the delivery', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const t = T[locale]
    const P = (path: string) => msg(locale, 'provider', path)

    await openAs(page, locale, AZURE_AUTHORITY, `/${locale}/provider`)
    await expect(page).toHaveURL(new RegExp(`/${locale}/provider$`))
    await expect(page.getByRole('heading', { level: 1, name: P('requests.title') })).toBeVisible()
    // A landing is one list: no tile, no timeline (A5 §10.2).
    await expect(page.locator('[data-work-list]')).toBeVisible()

    // The authority's own unanswered request is a counted LINK row — no button on the list.
    const unanswered = page.locator('[data-work-row="consent"][data-work-mine]')
    if ((await unanswered.count()) === 0) {
      // A database this file has already walked: the request is a delivery now, or gone.
      await expect(page.locator('[data-work-row] button')).toHaveCount(0)
      return
    }
    await expect(unanswered.first().locator('button')).toHaveCount(0)
    await unanswered.first().getByRole('link').first().click()
    const sheet = page.locator('[data-route-sheet="request"]')
    await expect(sheet).toBeVisible()
    await expect(page).toHaveURL(/[?&]sheet=request&id=/)

    // G4: the letter and the transfer terms are in the sheet, intact, and ABOVE Consent; the
    // letter names both parties. (Seeded through sendConsentRequest, so both are recorded.)
    const letter = sheet.locator('[data-consent-document="letter"]')
    await expect(letter).toHaveAttribute('data-status', 'intact')
    await expect(sheet.locator('[data-consent-document="schedule"]')).toHaveAttribute('data-status', 'intact')
    await expect(letter.locator('[data-field="seller"] dd')).not.toBeEmpty()
    await expect(letter.locator('[data-field="buyer"] dd')).not.toBeEmpty()
    const consentButton = sheet.getByRole('button', { name: P('consents.sign'), exact: true })
    const refuseTrigger = sheet.getByRole('button', { name: P('requests.sheet.refuse'), exact: true })
    await expect(consentButton).toBeVisible()
    await expect(refuseTrigger).toBeVisible()
    /* Round 4 · Part 1, S31: the two acts are docked in the sheet's footer strip, and the letter
       is read in the body above it — the letter comes first in the document, and the footer
       never holds a document. (A box comparison no longer says this: the body scrolls under a
       footer that stays put, so a long letter's bottom can sit below the strip's top.) */
    const footer = sheet.locator('[data-sheet-footer]')
    await expect(footer.getByRole('button', { name: P('consents.sign'), exact: true })).toBeVisible()
    await expect(footer.getByRole('button', { name: P('requests.sheet.refuse'), exact: true })).toBeVisible()
    await expect(footer.locator('[data-consent-document]')).toHaveCount(0)
    const letterFirst = await letter.evaluate(
      (el, other) => !!other && (el.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      await consentButton.elementHandle(),
    )
    expect(letterFirst, 'the letter is read before Consent').toBe(true)
    const consentBox = await consentButton.boundingBox()
    const refuseBox = await refuseTrigger.boundingBox()
    // Two buttons the same size, side by side (A5 §5.10).
    expect(consentBox && refuseBox ? Math.abs(consentBox.height - refuseBox.height) <= 1 && Math.abs(consentBox.y - refuseBox.y) <= 2 : false, 'Refuse and Consent share a row and a height').toBe(true)
    // The request's chip is the status line's under the name-only title (Round 4 §1.9), and it is
    // the first chip in the sheet.
    await expect(sheet.locator('[data-sheet-status] [data-state-chip]')).toHaveAttribute('data-code', 'sent')
    await expect(sheet.locator('[data-state-chip]').first()).toHaveAttribute('data-code', 'sent')
    // The progress line prints words and carries the station's code; never a <code> beside it.
    await expect(sheet.locator('[data-progress]')).toHaveAttribute('data-progress', 'consent_requested')
    await expect(sheet.locator('[data-station] code')).toHaveCount(0)
    const sheetUrl = page.url()

    // The authority answers earlier in the day; the engineer provisions at "now" (see
    // setBusinessClock — Invariant 3 is strict, and the demo clock does not tick).
    const consentedAt = new Date(epoch().getTime() - CONSENT_OFFSET_HOURS * 3_600_000)
    await setBusinessClock(consentedAt)
    await consentButton.click()
    // The sheet re-reads the request: consented, and no answer left to give.
    await expect(sheet.locator('[data-state-chip]').first()).toHaveAttribute('data-code', 'consented', { timeout: 15_000 })
    await expect(sheet.getByRole('button', { name: P('consents.sign'), exact: true })).toHaveCount(0)

    // Back to the walkthrough's "now" before the second moment.
    await setBusinessClock(epoch())

    // A fresh sign-in as the provisioning engineer at the SAME provider tenant, opening the
    // exact sheet the authority just answered — never a hardcoded id.
    await signIn(page, locale, AZURE_ENGINEER)
    await page.goto(sheetUrl)
    const engineerSheet = page.locator('[data-route-sheet="request"]')
    await expect(engineerSheet.locator('[data-sheet-next]')).toBeVisible()

    await engineerSheet.getByLabel(t.opProvisioned).check()
    await engineerSheet.getByLabel(t.opBillingReattributed).check()
    await engineerSheet.getByLabel(t.opObligationNetted).check()
    // Round 3 (loop 2): a labelled field with a helper, no longer a placeholder.
    await engineerSheet.getByLabel(P('executions.deliveryRef'), { exact: true }).fill(BUYER_AZURE_REF)
    await engineerSheet.getByRole('button', { name: P('requests.sheet.recordDelivery'), exact: true }).click()

    // The sheet the action refreshed — never a reload racing the POST — then a freshly loaded
    // document: the confirmation is a row (market.execution_confirmation), not an echo.
    await expect(engineerSheet.locator('[data-sheet-nothing]')).toBeVisible({ timeout: 30_000 })
    await page.reload()
    const history = page.locator('[data-route-sheet="request"] details[data-fold="history"]')
    await history.locator('> summary').click()
    const checklist = history.locator('[data-transfers="execution"]')
    await expectExecutionConfirmed(page, checklist, t.executionPending, BUYER_AZURE_REF, 'after a reload')
  })

  /* A request made live (the demo set seeds one, which test 1 answers): Northwind's Trader lists
     one unit and Anadolu Enerji's Buyer buys it — on a posted offer the lift sends Azure the letter
     in the buyer's own request (Round 3 · Stage 5). The authority opens THAT request by its id and
     refuses it in writing: the trigger asks why first, and only then the real submit. */
  test('the azure authority refuses a request in writing, the reason asked first', async ({ page, browser }, testInfo) => {
    test.setTimeout(240_000)
    const locale = localeOf(testInfo.project.name)
    const t = T[locale]
    const P = (path: string) => msg(locale, 'provider', path)

    const seller = await browser.newContext({ storageState: await storageStateFor(WALKTHROUGH.users.northwindTrader, { verify: true }) })
    const sellerPage = await seller.newPage()
    const { listingId } = await listViaWizard(sellerPage, { commitment: WALKTHROUGH.slice.commitment, price: WALKTHROUGH.slice.price, units: '1', locale })
    await seller.close()

    const buyer = await browser.newContext({ storageState: await storageStateFor(WALKTHROUGH.users.anadoluEnerjiBuyer, { verify: true }) })
    const buyerPage = await buyer.newPage()
    await buyerPage.goto(`/${locale}${routes.market.buy(listingId)}`)
    const buySheet = buyerPage.getByRole('dialog')
    await expect(buySheet.locator(`[data-buy="${listingId}"]`)).toBeVisible({ timeout: 20_000 })
    await buySheet.getByTestId('buy-submit').click()
    let requestId = ''
    await expect
      .poll(async () => (requestId = await readDb(async (sql) => (await sql<{ id: string }[]>`
        SELECT c.id::text AS id FROM market.consent_request c JOIN market.slice s ON s.id = c.slice_id
         WHERE s.listing_id = ${listingId}::uuid AND c.state = 'sent' ORDER BY c.sent_at DESC LIMIT 1`)[0]?.id ?? '')), { timeout: 30_000, message: 'the lift sent Azure the letter' })
      .not.toBe('')
    await buyer.close()

    await openAs(page, locale, AZURE_AUTHORITY, `/${locale}${routes.provider.sheet('request', requestId)}`)
    const sheet = page.locator('[data-route-sheet="request"]')
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('[data-state-chip]').first()).toHaveAttribute('data-code', 'sent')
    // Refusing asks why first: the trigger opens the reason, and only then the real submit.
    await sheet.getByRole('button', { name: P('requests.sheet.refuse'), exact: true }).click()
    // The reason's box is labelled "Reason for refusal", and so is the group around it (the
    // consequence sentence, the reason, Cancel and the submit — W5 closing gate): the field is
    // the textbox of that name.
    await sheet.getByRole('textbox', { name: P('consents.refusalReason') }).fill('Reserved capacity is not assignable under this agreement.')
    await sheet.getByRole('button', { name: P('consents.refuse'), exact: true }).click()

    /* The request is refused — read off the chip, not off the page's words (CLAUDE.md rule 10,
       19 Sep 2026): the state from `data-code`, which is the same in both locales, and then
       the visible text from the gloss. The chip moved into the sheet's title in Wave 5, and to the
       status line under it in Round 4 (`[data-sheet-status]`). */
    const refused = sheet.locator('[data-state-chip][data-code="refused"]').first()
    await expect(refused).toBeVisible({ timeout: 15_000 })
    await expect(refused).toHaveText(t.refusedGloss)
    const slice = await readDb(async (sql) => (await sql<{ state: string }[]>`SELECT state::text AS state FROM market.slice WHERE listing_id = ${listingId}::uuid`)[0]?.state)
    expect(slice, 'a written refusal is an exit of the transfer (20 §3)').toBe('refused')
  })

  /* The demo set has one azure_ptu buyer reservation, so the anonymity rule does not clear (five
     contributing tenants, no one above the share cap — SECURITY-R1 SEC-022): the briefing says so
     in its one sentence, names the half of the rule that failed, and draws no curve, no month and no
     share. Read-only. */
  test('the briefing says there are not enough contributing tenants, and draws no curve', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const t = T[locale]
    const P = (path: string) => msg(locale, 'provider', path)

    await openAs(page, locale, AZURE_AUTHORITY, `/${locale}/provider/briefing`)
    await expect(page.getByRole('heading', { level: 1, name: t.briefingTitle })).toBeVisible()
    await expect(page.getByText(P('briefing.notEnough'))).toBeVisible()
    await expect(page.locator('[data-reason="fewer_than_min_contributors"]')).toBeVisible()
    await expect(page.locator('[data-briefing="curve"]')).toHaveCount(0)
    await expect(page.locator('[data-briefing-month]')).toHaveCount(0)
    await expect(page.locator('[data-figure="provider:briefing:max-share"]')).toHaveCount(0)
  })

  /* Your record (Wave 6, W6-L4; w6-staff-merges.md §6.18): four folds, no chart, and a proposal that
     waits for this seat's signature is the X1 legal act — its terms, "Signing as …", the tick, and a
     Sign that is never disabled: pressed unticked, it sends nothing and says so at the tick. The
     seed may hold no proposal for this authority; the act's checks run when one is there. */
  test('Your record: four folds, and a carve-out to sign asks for the tick before it signs', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const P = (path: string) => msg(locale, 'provider', path)

    await openAs(page, locale, AZURE_AUTHORITY, `/${locale}/provider/record?open=carve-outs`)
    await expect(page.getByRole('heading', { level: 1, name: P('record.title') })).toBeVisible()
    for (const fold of ['carve-outs', 'refused', 'failed', 'ladder']) await expect(page.locator(`main details[data-fold="${fold}"]`)).toHaveCount(1)
    await expect(page.locator('main details[data-fold="carve-outs"]')).toHaveAttribute('open', '')
    await expect(page.locator('main [data-chart], main [data-stat-tile]')).toHaveCount(0)

    const act = page.locator('main [data-legal-act="carve_out"]').first()
    if ((await act.count()) === 0) {
      testInfo.annotations.push({ type: 'carve-out', description: 'no proposal waits for this seat in this database' })
      return
    }
    await expect(act.locator('[data-signing-as]')).toBeVisible()
    const sign = act.getByRole('button', { name: P('carveOuts.sign'), exact: true })
    await expect(sign).toBeEnabled()
    await sign.click()
    await expect(act.locator('[data-act-tick] [role="alert"]')).toHaveText(msg(locale, 'common', 'sign.tickFirst'))
  })
})
