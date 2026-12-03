/* The index journey, in both locales (P5F-index.md build item 9; plan "20-minute walkthrough",
   the index leg; rewritten for the demo set at the Round 3 gate).

     1. The public series page (no session): value, "Based on n transactions from m
        counterparties", the methodology version and a UTC stamp; never a party name.
     2. The publication API: every field 05 §5 names, numbers as strings, `methodology_version`
        on every body; history refuses with 402 and the licence tiers.
     3. The administrator: Inputs renders (the demo set has no pack waiting — the demo's own is
        full-lifecycle.spec.ts's and the held one below); Series A's window is computed through the
        threshold card, and published when it is above every threshold.
     4. Oversight: a methodology proposal is rejected with minutes and the minuted rejection is
        listed.
     5. The barrier: a desk seat opening /index gets the named refusal, not a page.
     6. Today (Wave 5, W5-L4): the administrator lands on one list; an oversight member's Today
        counts the oversight rows instead.
     7. THE INTAKE HOLD (Round 3 · Stage 4, plan 3a/3b; migration 1004). Sell no longer waits for a
        colleague's check: an offer on an unverified commitment is listed with
        `commitment_check = 'auto'` (the automatic committed-rate check passed). Its trade's price is
        recorded at intake but HELD out of the series — reason `commitment_unverified` — and released
        by the `listing_advance` job once a person verifies the commitment. Driven end to end: Dana
        re-enters a term of Northwind's verified Azure PTU reservation (a saved term re-opens its
        verification, 16 §4.4), Northwind's Trader sells it, Anadolu Enerji's Buyer buys, Azure
        consents and delivers, the clock moves +4d/+1d, the jobs pay and seal, the index
        administrator accepts → held; the Trader verifies → the job releases it. Hermetic: the
        gate scenario is reset when it ends.

   Runs against the seeded database (db/seed/index-area.ts, db/seed/demo-set.ts). Every write it
   makes is one a human would make on the page. The locale comes from the Playwright project, so
   the file is written once and run twice — same convention as the other journeys. The file does
   not call the isolation fixture (tests/perimeter/journey-isolation.test.ts PENDING: the F-index
   package's file); its one clock-moving describe resets the scenario itself. */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

import { expect, test, type Browser, type Page } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { routes, withQuery } from '../../lib/routes'
import { storageStateFor } from '../fixtures/auth'
import { auditHighWater, auditRowsAfter, readDb, resetWalkthroughDatabase } from '../fixtures/db'
import { bareDigits, expectProvenanceInPopover } from '../fixtures/figures'
import { msg } from '../fixtures/messages'
import { stepUp } from '../fixtures/step-up'
import { listViaWizard } from '../fixtures/wizard'

const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')
const INDEX_ADMIN = WALKTHROUGH.users.indexAdmin
const OVERSIGHT_CHAIR = WALKTHROUGH.users.oversight
const STAFF_DESK = WALKTHROUGH.users.desk

const SERIES_A = 'TE.azure_ptu.westeurope.D2.6-12'
const SERIES_B = 'TE.openai_gc.us-east.D2.6-12'

type Locale = 'en' | 'tr'
const localeOf = (projectName: string): Locale => (projectName === 'tr' ? 'tr' : 'en')

const T = {
  en: {
    email: 'Email', password: 'Password', signIn: 'Sign in',
    publishUnflagged: 'Publish unflagged', intake: 'Inputs', accept: 'Accept and print',
    version: 'New version', rationale: 'Rationale and impact analysis', propose: 'Propose to oversight',
    outcome: 'Outcome', minutes: 'Minutes', decide: 'Record decision', barrier: /barrier|separate/i,
    basedOn: (n: string, m: string) => `Based on ${n} transactions from ${m} counterparties.`,
  },
  tr: {
    email: 'E-posta', password: 'Parola', signIn: 'Giriş yap',
    publishUnflagged: 'İşaretsiz yayımla', intake: 'Girdiler', accept: 'Kabul et ve kaydet',
    version: 'Yeni sürüm', rationale: 'Gerekçe ve etki analizi', propose: 'Gözetime öner',
    outcome: 'Sonuç', minutes: 'Tutanak', decide: 'Kararı kaydet', barrier: /bariyer|ayrı/i,
    basedOn: (n: string, m: string) => `${m} karşı taraftan ${n} işleme dayanır.`,
  },
} as const

async function signIn(page: Page, locale: Locale, email: string): Promise<void> {
  await page.context().clearCookies()
  await page.goto(`/${locale}/login`)
  await page.getByRole('textbox', { name: T[locale].email }).fill(email)
  // The required-field asterisk is part of the <label> text, so match the control's accessible name.
  await page.getByRole('textbox', { name: T[locale].password, exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: T[locale].signIn }).click()
  await expect(page).not.toHaveURL(new RegExp(`/${locale}/login`))
}

test.describe('index', () => {
  test('the public series page shows n, counterparties, methodology and the UTC stamp — never a party', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.goto(`/${locale}/series/${SERIES_B}`)
    const article = page.locator(`[data-public-series="${SERIES_B}"]`)
    await expect(article).toBeVisible()
    // Series B's seeded last day: seven prints from twelve distinct parties (db/seed/index-area.ts).
    await expect(article.locator('[data-sample-line]')).toHaveText(T[locale].basedOn('7', '12'))
    /* The publication's methodology version and its moment. Since the Wave 1 quiet pass (24 Sep
       2026, BUILD-SPEC §2.3 W1-L3: "methodology code → the figure popover") the version is no
       longer a `<code data-methodology>` slab in the header: it rides in the HEADLINE figure's
       provenance panel, which stays in the DOM and the accessibility tree whether or not it is
       open — so it is asserted on that figure, not page-wide (every quiet figure here carries a
       version of its own). The publication stamp stays inline in the panel's header,
       `[data-published-at]`, scoped there because every popover also carries a UTC stamp. */
    await expect(article.locator('[data-figure="public/series:value"]')).toContainText('ref-v0')
    const publishedAt = article.locator('[data-published-at] time')
    await expect(publishedAt).toBeVisible()
    /* And it is still the UTC stamp this test is named for. The sibling selector alone would
       be satisfied by a date-only <Stamp>: re-scoping the old page-wide `/UTC/` read is
       allowed to make it precise, not to drop the half of it that checks WHAT the stamp says. */
    await expect(publishedAt).toContainText('UTC')
    /* The figures on the page, meanwhile, must have moved their own provenance (rule 1).
       `expectProvenanceInPopover` walks `[data-figure][data-density="quiet"]` and passes on an
       empty list, so the count is asserted first — otherwise this line goes green on a page
       that had stopped rendering figures at all, which is the one failure it exists to catch.
       The headline figure is unconditional wherever there is a point, and `[data-sample-line]`
       above has already proved there is one. */
    expect(await page.locator('[data-figure][data-density="quiet"]').count(), 'quiet figures to check').toBeGreaterThan(0)
    await expectProvenanceInPopover(page, 'public series')
    const text = await article.innerText()
    // Never a party: neither the demo set's organisations nor the history's fixture counterparties.
    for (const party of ['Northwind', 'Anadolu', 'Bosphorus', 'Lakeshore', 'Meridian', 'Harbourline', 'seller-0', 'buyer-0']) expect(text).not.toContain(party)
  })

  test('the publication API carries every field and methodology_version; history is licence-gated', async ({ request }) => {
    const latest = await request.get(`/api/v1/index/${SERIES_B}/latest`)
    expect(latest.status()).toBe(200)
    const body = await latest.json()
    for (const k of ['value', 'unit', 'tier_composition_pct', 'contributor_count', 'n_tx', 'n_pairs', 'flagged', 'methodology_version', 'observed_at']) expect(body).toHaveProperty(k)
    expect(typeof body.value).toBe('string')
    expect(body.methodology_version).toBe('ref-v0')
    expect(body.observed_at).toMatch(/Z$/)

    const history = await request.get(`/api/v1/index/${SERIES_B}/history`)
    expect(history.status()).toBe(402)
    const refusal = await history.json()
    expect(refusal.error).toBe('licence_required')
    expect(refusal.methodology_version).toBe('ref-v0')
    expect(refusal.tiers.map((t: { kind: string }) => t.kind)).toEqual(['terminal', 'feed', 'redistribution', 'settlement'])

    const feed = await request.get('/api/v1/index/restatements')
    const restatements = await feed.json()
    expect(restatements.restatements.length).toBeGreaterThan(0)
    expect(restatements.restatements[0]).toHaveProperty('reason')
  })

  test('the administrator takes the intake and Series A through the threshold card', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, INDEX_ADMIN)

    /* Wave 6 (W6-L4; w6-staff-merges.md §6.16): intake is Inputs › Transfers in. The list decides
       nothing (S3): a row opens its pack as a sheet, and Accept is in the sheet. */
    const I = (path: string) => msg(locale, 'index', path)
    await page.goto(`/${locale}/index/inputs`)
    await expect(page.getByRole('heading', { name: T[locale].intake, level: 1 })).toBeVisible()
    await expect(page.locator('main table form, main table button[type="submit"]')).toHaveCount(0)
    /* An Azure PTU pack, when this database has produced one: a waiting row. The demo set seeds
       none (plan Part 4b), so on the gate's database the loop finds nothing; the held pack below
       is made live. The instrument is the sheet title's `data-instrument`; the body streams in
       behind a ghost, so it is waited for before its `data-complete` is read, and a skipped pack's
       sheet is closed before the next row is pressed (the modal covers the list). */
    const waiting = page.locator('tr[data-row-href*="sheet=intake"]').filter({ has: page.locator('[data-state-chip][data-code="waiting"]') })
    for (const row of await waiting.all()) {
      const sheet = page.locator('[data-route-sheet="intake"]')
      if ((await sheet.count()) > 0) {
        await page.keyboard.press('Escape')
        await expect(sheet).toHaveCount(0)
      }
      await row.locator('a[data-row-link]').click()
      await expect(sheet.locator('[data-intake-sheet]')).toBeVisible({ timeout: 20_000 })
      if ((await sheet.locator('[data-instrument="azure_ptu"]').count()) === 0) continue
      /* Completeness is the sheet's own attribute: an incomplete pack draws no Accept. */
      if ((await sheet.locator('[data-intake-sheet][data-complete="true"]').count()) === 0) continue
      await sheet.getByRole('button', { name: I('inputs.accept'), exact: true }).click()
      // An accepted pack says so in place, and offers the next waiting one as a link.
      await expect(sheet.locator('[data-decided-intake="accepted"]')).toBeVisible({ timeout: 15_000 })
      break
    }

    /* The series list names a series by its plain name, the ticker under it (A6 §6.14): the row whose
       ticker is Series A opens its page, whose header carries the same ticker. */
    await page.goto(`/${locale}/index/series`)
    // Round 4 · P35: "New series" is a bootstrap door, outline; the list itself has no filled act.
    await expect(page.locator('[data-page-actions] [data-new-series][data-variant="outline"]')).toBeVisible()
    await page.locator('tr', { has: page.locator('[data-ticker]', { hasText: SERIES_A }) }).locator('a[data-row-link]').first().click()
    await expect(page.locator('[data-page-header] [data-ticker]')).toHaveText(SERIES_A)
    /* Round 4 · A4: the act is the header's — against the title, on the first screen. Round 4 ·
       Part 2 (#65): it is ONE act. The page shows today's value computed live, nothing written, and
       says under it what it would publish (`data-sheet-next`, the flag in `data-preview-flagged`);
       "Publish today's value…" asks first, and its confirm computes, records and publishes in one
       transaction, checked against the hash of the window the page showed (`preview_changed`). */
    const publish = page.locator('[data-page-header] [data-page-actions] [data-index-form="publish"]')
    await expect(publish).toBeVisible()
    const next = page.locator('[data-sheet-next][data-preview-flagged]')
    await expect(next).toBeVisible()
    const code = (await next.getAttribute('data-preview-flagged')) === 'true' ? 'draft_flagged' : 'draft_unflagged'
    await expect(next).toHaveText(I(code === 'draft_flagged' ? 'series.draftFlagged' : 'series.draftUnflagged'))

    // E5 (wave3-gates-and-critic.json, failing[] "app/[locale]/(index)/series/[id]/page.tsx"):
    // the <ThresholdCard> admission-check table (nTx/nPairs/maxPairShare/maxContributorShare,
    // observed vs threshold) rendered its numbers as bare text outside any figure-family
    // element, so the smoke sweep's bareDigits() check flagged
    // ["4","≥ 5","4","≥ 3","25%","≤ 40%","25%","≤ 30%"]. Regression proof for the fix.
    expect(await bareDigits(page)).toEqual([])

    if (code === 'draft_unflagged') {
      // SEC-011: publishing is a sensitive act — confirm it's you first (10-minute window).
      await stepUp(page)
      // "Publish today's value…" asks first — the value, the day, and that it can be revised once
      // (A6 §6.15); the confirming submit carries the draft line's own word (publishUnflagged).
      await publish.getByRole('button', { name: I('series.publishToday'), exact: true }).click()
      await publish.getByRole('button', { name: T[locale].publishUnflagged, exact: true }).click()
      // Published: the form's own ok line (`data-index-ok="published_unflagged"`) is drawn, then the
      // page refreshes, the header's act goes, and Today's value says the day is published.
      await expect(page.locator('[data-day-published]')).toBeVisible({ timeout: 15_000 })
      await page.goto(`/${locale}/series/${SERIES_A}`)
      const line = page.locator('[data-sample-line]')
      await expect(line).toBeVisible()
      // The version rides in the headline figure's provenance panel since the Wave 1 quiet pass.
      // Round 3: a series with enough published days draws its Simple chart, whose headline is
      // `series:chart:headline`; a thin one keeps the page's own `public/series:value`. Series A has
      // ten days on the gate's database, so it is the chart — either figure carries the version.
      const headline = page.locator('[data-figure="public/series:value"], [data-figure="series:chart:headline"]').first()
      await expect(headline).toContainText('ref-v0')
      // The publication's own stamp, not "the first thing on the page that says UTC" — every
      // quiet figure's popover carries one now (CLAUDE.md rule 1), and this line is about the
      // PUBLICATION's moment. A thin page prints it in the panel header (`[data-published-at]`);
      // a charted page prints it in the headline figure's provenance panel.
      const publishedAt = page.locator('[data-published-at] time')
      if ((await publishedAt.count()) > 0) {
        await expect(publishedAt).toBeVisible()
        await expect(publishedAt).toContainText('UTC')
      } else {
        await expect(headline).toContainText('UTC')
      }
    } else {
      testInfo.annotations.push({ type: 'series-a', description: 'window below threshold on this database — draft left unpublished by design' })
      await expect(page.locator('[data-sample-line]').first()).toBeVisible()
    }
  })

  test('oversight rejects a methodology proposal with minutes, and the rejection is listed', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const version = `e2e-${locale}-${Date.now().toString(36)}`

    await signIn(page, locale, INDEX_ADMIN)
    // Wave 6 (A6 §6.17): Rules › "Propose a change…" opens the form as a sheet.
    await page.goto(`/${locale}/index/rules?sheet=propose`)
    const propose = page.locator('[data-route-sheet="propose"] [data-index-form="propose"]')
    await propose.getByRole('textbox', { name: T[locale].version }).fill(version)
    await propose.getByRole('textbox', { name: T[locale].rationale }).fill('Journey check: a proposal the committee will reject in writing.')
    /* S38 (Round 4 · Part 2 · FIX): Propose to oversight is docked in the sheet's footer strip,
       outside the form's own markup (`form=` names it); the notice still lands in the form. */
    await page.locator('[data-route-sheet="propose"] [data-sheet-footer]').getByRole('button', { name: T[locale].propose }).click()
    await expect(propose.locator('[data-index-ok="proposed"]')).toBeVisible({ timeout: 15_000 })

    await signIn(page, locale, OVERSIGHT_CHAIR)
    // The committee's queue is Governance › Oversight, where Today's "Rule change" row lands.
    await page.goto(`/${locale}/index/governance?open=oversight`)
    // SEC-011: recording an oversight decision is a sensitive act — confirm it's you first,
    // before filling the form (stepUp navigates away and back, which would otherwise clear it).
    await stepUp(page)
    const item = page.locator('article[data-queue^="methodology_proposal:"]').filter({ hasText: version })
    await expect(item).toBeVisible()
    await item.getByRole('combobox', { name: T[locale].outcome }).selectOption('rejected')
    await item.getByRole('textbox', { name: T[locale].minutes }).fill('Minutes: the committee rejects this proposal; no impact analysis was supplied. Recorded whether or not management agrees.')
    await item.getByRole('button', { name: T[locale].decide }).click()
    // A decided subject leaves the queue: the form refreshes the page on `ok`, so the proof
    // is the item disappearing (the decision is minuted in the list below), not the banner.
    await expect(item).toHaveCount(0, { timeout: 15_000 })

    await page.reload()
    await expect(page.locator('article[data-queue^="methodology_proposal:"]').filter({ hasText: version })).toHaveCount(0)
    // The minuted outcome is a <StateChip>: the gloss shows ("rejected" / "reddedildi") and
    // the enum code is in `data-code` (CLAUDE.md rule 10). Matching the attribute keeps this
    // about the DECISION rather than about the word either locale happens to use for it.
    await expect(page.locator('[data-section="decisions"] [data-state-chip][data-code="rejected"]').first()).toBeVisible()
  })

  test('Today: the administrator’s list, a pack opened as a sheet, and Return asks why first', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    const I = (path: string) => msg(locale, 'index', path)
    await signIn(page, locale, INDEX_ADMIN)
    await page.goto(`/${locale}/index`)
    await expect(page.getByRole('heading', { level: 1, name: I('today.title') })).toBeVisible()
    const list = page.locator('[data-work-list][data-template="work-list"]')
    await expect(list).toBeVisible()
    // No number box, no chart on a landing (A5 §10.2); the barrier is said once, as the meta line.
    await expect(page.locator('main [data-stat-tile], main [data-chart]')).toHaveCount(0)
    await expect(page.getByText(I('shared.barrierNotice'))).toBeVisible()
    // The oversight rows are never the administrator's: they wait on someone else.
    await expect(page.locator('[data-work-row="hold"][data-work-mine], [data-work-row="proposal"][data-work-mine]')).toHaveCount(0)
    // No decision from a list: a row carries links, never a form.
    await expect(list.locator('form, button[type="submit"]')).toHaveCount(0)

    const pack = list.locator('[data-work-row="pack"]').first()
    if ((await pack.count()) === 0) {
      testInfo.annotations.push({ type: 'index-today', description: 'no complete proof pack waiting in this database — the sheet is swept by the viewport variant instead' })
      return
    }
    // Exactly one filled button on the page, and it is the first counted row's step.
    await expect(pack.getByRole('link', { name: I('today.action.acceptPrint') })).toBeVisible()
    await pack.getByRole('link', { name: I('today.action.acceptPrint') }).click()
    await expect(page).toHaveURL(/[?&]sheet=pack&id=/)
    const sheet = page.locator('[data-route-sheet="pack"]')
    await expect(sheet.locator('[data-sheet-next]')).toHaveText(I('pack.next'))
    await expect(sheet.getByRole('button', { name: I('today.action.acceptPrint'), exact: true })).toBeVisible()
    // The ids and the fingerprint are in a closed fold, never on the first screen.
    await expect(sheet.locator('details[data-fold="details"]')).not.toHaveAttribute('open', '')
    // Return asks why before anything is written; Cancel leaves the pack as it was.
    await sheet.getByRole('button', { name: I('pack.return'), exact: true }).click()
    await expect(sheet.getByLabel(I('pack.reason'))).toBeVisible()
    await expect(sheet.getByRole('button', { name: I('pack.returnSubmit'), exact: true })).toBeVisible()
    await sheet.getByRole('button', { name: I('shared.cancel'), exact: true }).click()
    await expect(sheet.getByLabel(I('pack.reason'))).toHaveCount(0)
  })

  test('Today: an oversight member’s list counts the oversight rows, never the pack', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, OVERSIGHT_CHAIR)
    await page.goto(`/${locale}/index`)
    await expect(page.getByRole('heading', { level: 1, name: msg(locale, 'index', 'today.title') })).toBeVisible()
    await expect(page.locator('[data-work-row="pack"][data-work-mine], [data-work-row="publish"][data-work-mine]')).toHaveCount(0)
  })

  test('a desk seat opening /index meets the barrier, named and audited', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, STAFF_DESK)
    await page.goto(`/${locale}/index`)
    /* The refusal leads with its sentence since the Wave 1 quiet pass; the code sits in a
       closed Details fold (components/app/refusal.tsx) and on the alert as
       `data-refusal-code`, which is where the journey reads it. */
    await expect(page.locator('[role="alert"][data-refusal-code="barrier_crossing"]')).toBeVisible()
  })
})

/* ── THE INTAKE HOLD: an auto-checked trade's price waits for its commitment's check (1004) ──── */

const U = WALKTHROUGH.users
const ROOT = join(__dirname, '..', '..')
/** Northwind's Azure PTU reservation (db/seed/register.ts): entered by Dana, verified by the Trader. */
const RESERVATION = id(WALKTHROUGH.slice.commitment)

async function pageAs(browser: Browser, email: string): Promise<Page> {
  const ctx = await browser.newContext({ storageState: await storageStateFor(email, { verify: true }) })
  return ctx.newPage()
}

async function done(page: Page): Promise<void> {
  await page.context().close()
}

/** Admin › Test tools › Clock → Advance by `amount`; waits until every due job has run (the
 *  action's second `admin.clock.advance` row carries `jobsRun` — full-lifecycle.spec.ts's reason). */
async function advanceClock(browser: Browser, locale: Locale, amount: string): Promise<void> {
  const page = await pageAs(browser, U.opsAdmin)
  try {
    const mark = await auditHighWater()
    await page.goto(`/${locale}${routes.admin.tools}`)
    const form = page.locator('form', { has: page.locator('input[name="amount"]') })
    await form.locator('input[name="amount"]').fill(amount)
    await form.getByRole('button', { name: msg(locale, 'admin', 'clock.advance'), exact: true }).click()
    await expect
      .poll(async () => (await auditRowsAfter('admin.clock.advance', mark)).filter((r) => r.detail && 'jobsRun' in r.detail).length, { timeout: 300_000, intervals: [1000] })
      .toBeGreaterThan(0)
  } finally {
    await done(page)
  }
}

async function sliceState(sliceId: string): Promise<string | undefined> {
  return readDb(async (sql) => (await sql<{ state: string }[]>`SELECT state::text AS state FROM market.slice WHERE id = ${sliceId}::uuid`)[0]?.state)
}

async function requestOf(sliceId: string): Promise<string> {
  return readDb(async (sql) => (await sql<{ id: string }[]>`SELECT id::text AS id FROM market.consent_request WHERE slice_id = ${sliceId}::uuid ORDER BY sent_at DESC LIMIT 1`)[0]?.id ?? '')
}

async function printOf(listingId: string): Promise<{ held: boolean; reason: string | null } | undefined> {
  return readDb(async (sql) => (await sql<{ held: boolean; reason: string | null }[]>`
    SELECT held_for_review AS held, hold_reason AS reason FROM index.market_reference WHERE listing_id = ${listingId}::uuid AND is_print`)[0])
}

test.describe('the intake hold — an auto-checked trade is held, and released once the commitment is verified', () => {
  test.describe.configure({ mode: 'serial', timeout: 300_000 })

  const held = { listingId: '', sliceId: '' }

  test.afterAll(async ({}, info) => {
    info.setTimeout(Math.max(info.timeout, 900_000))
    // Hermetic: the reservation's verification, the trade and the clock all go back to the seed.
    if (!process.env.E2E_SKIP_RESET) resetWalkthroughDatabase()
  })

  test('a saved term re-opens the reservation\'s check, and the Trader sells it on the automatic check', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    const r = (k: string) => msg(locale, 'register', k)
    /* Dana re-enters one term (16 §4.4: a saved term re-opens a verified commitment). The edit
       page refuses nothing about a complete, verified or listed commitment — it needs only
       `register.commitment.write` and the row (app/[locale]/(customer)/register/commitments/[id]/
       edit/page.tsx); `saveCommitmentTermAction` → `saveTermIn` sets data_quality = 'unverified'
       on every save, the same answer or not (lib/actions/register/commitment-core.ts). The demo
       set seeds no unverified azure_ptu reservation on purpose: this is how one is made. */
    const dana = await pageAs(browser, U.northwindOwner)
    await dana.goto(`/${locale}${routes.register.commitmentTerm(RESERVATION, 'portable')}`)
    const step = dana.locator('[data-term-step="portable"]')
    await expect(step).toBeVisible({ timeout: 20_000 })
    await step.getByRole('radio', { name: r('form.tri.no') }).click()
    await dana.getByRole('button', { name: new RegExp(`^(${r('form.saveNext')}|${r('form.saveLast')})$`) }).click()
    await expect
      .poll(async () => readDb(async (sql) => (await sql<{ q: string }[]>`SELECT data_quality::text AS q FROM register.commitment WHERE id = ${RESERVATION}::uuid`)[0]?.q), { timeout: 20_000 })
      .toBe('unverified')
    await done(dana)

    // Sell before Verify (plan 3a): the rate is inside the automatic check's band, so it lists.
    const seller = await pageAs(browser, U.northwindTrader)
    held.listingId = (await listViaWizard(seller, { commitment: RESERVATION, price: WALKTHROUGH.slice.price, units: WALKTHROUGH.slice.units, locale })).listingId
    await done(seller)
    const check = await readDb(async (sql) => (await sql<{ c: string }[]>`SELECT commitment_check AS c FROM market.listing WHERE id = ${held.listingId}::uuid`)[0]?.c)
    expect(check, 'listed on the automatic check, not a person\'s').toBe('auto')
  })

  test('bought, consented, delivered, paid and sealed', async ({ browser }, info) => {
    test.setTimeout(900_000)
    const locale = localeOf(info.project.name)
    expect(held.listingId, 'the first test listed the offer').not.toBe('')

    // Anadolu Enerji's Buyer: one press; the lift sends Azure the letter at once.
    const buyer = await pageAs(browser, U.anadoluEnerjiBuyer)
    await buyer.goto(`/${locale}${routes.market.buy(held.listingId)}`)
    const buy = buyer.getByRole('dialog')
    await expect(buy.locator(`[data-buy="${held.listingId}"]`)).toBeVisible({ timeout: 20_000 })
    await buy.getByTestId('buy-submit').click()
    await expect
      .poll(async () => (held.sliceId = (await readDb(async (sql) => (await sql<{ id: string }[]>`SELECT id::text AS id FROM market.slice WHERE listing_id = ${held.listingId}::uuid`)[0]?.id)) ?? ''), { timeout: 30_000 })
      .not.toBe('')
    await expect.poll(() => sliceState(held.sliceId), { timeout: 30_000 }).toBe('consent_requested')
    await done(buyer)

    // Azure's consent authority consents in the request sheet.
    const request = await requestOf(held.sliceId)
    const authority = await pageAs(browser, U.azureAuthority)
    await authority.goto(`/${locale}${routes.provider.sheet('request', request)}`)
    await authority.locator('[data-route-sheet="request"]').getByRole('button', { name: msg(locale, 'provider', 'consents.sign'), exact: true }).click()
    await expect.poll(() => sliceState(held.sliceId), { timeout: 30_000 }).toBe('consented')
    await done(authority)

    // Four business days, then the delivery (Invariant 3: consented_at < executed_at).
    await advanceClock(browser, locale, WALKTHROUGH.clockMoves[0])
    const engineer = await pageAs(browser, U.azureEngineer)
    await engineer.goto(`/${locale}${routes.provider.sheet('request', request)}`)
    const sheet = engineer.locator('[data-route-sheet="request"]')
    await expect(sheet.locator('[data-sheet-next]')).toBeVisible({ timeout: 20_000 })
    for (const name of ['opProvisioned', 'opBillingReattributed', 'opObligationNetted']) await sheet.locator(`input[name="${name}"]`).check()
    await sheet.locator('input[name="buyerProviderTenantRef"]').fill('anadolu-enerji-azure-tenant')
    await sheet.getByRole('button', { name: msg(locale, 'provider', 'requests.sheet.recordDelivery'), exact: true }).click()
    await expect.poll(() => sliceState(held.sliceId), { timeout: 30_000 }).toBe('executed')
    await done(engineer)

    // One more day: settlement_run pays, evidence_assembly seals the pack — it records that the
    // commitment was checked automatically, not by a person.
    await advanceClock(browser, locale, WALKTHROUGH.clockMoves[1])
    const pack = await readDb(async (sql) => (await sql<{ complete: boolean; verified: boolean | null }[]>`
      SELECT complete, (manifest ->> 'commitment_verified')::boolean AS verified FROM market.evidence_pack WHERE slice_id = ${held.sliceId}::uuid`)[0])
    expect(pack?.complete, 'the job sealed the pack').toBe(true)
    expect(pack?.verified, 'the pack says the commitment was not verified by a person').toBe(false)
  })

  test('the index administrator accepts the pack: the print is recorded and HELD, reason commitment_unverified', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    expect(held.sliceId, 'the trade was made').not.toBe('')
    const mark = await auditHighWater()
    const admin = await pageAs(browser, INDEX_ADMIN)
    await admin.goto(`/${locale}${withQuery(routes.index.inputs, { sheet: 'intake', id: held.sliceId })}`)
    const intake = admin.getByRole('dialog')
    await expect(intake.locator(`[data-intake-sheet="${held.sliceId}"]`)).toHaveAttribute('data-complete', 'true', { timeout: 20_000 })
    await intake.locator(`[data-index-form="accept-${held.sliceId}"]`).getByRole('button', { name: msg(locale, 'index', 'inputs.accept'), exact: true }).click()
    // The pack's accept still succeeds: the print is recorded; only the series input is held.
    await expect.poll(() => sliceState(held.sliceId), { timeout: 30_000 }).toBe('printed')
    const print = await printOf(held.listingId)
    expect(print?.held, 'the price is held out of the series').toBe(true)
    expect(print?.reason ?? '', 'held for the commitment\'s check').toContain('commitment_unverified')
    const holds = await auditRowsAfter('index.point.hold', mark)
    expect(holds.some((r) => JSON.stringify(r.detail).includes('commitment_unverified')), 'the hold is audited with its reason').toBe(true)
    await done(admin)
  })

  test('the Trader verifies the reservation, and the listing_advance job releases the held print', async ({ browser }, info) => {
    const locale = localeOf(info.project.name)
    expect(held.listingId, 'the trade was printed').not.toBe('')
    /* A colleague who did not enter the term verifies it, against the Order Form (W3-L2). No
       step-up: `verifyCommitmentAction` is guarded by `register.commitment.verify` alone
       (lib/actions/register/commitments.ts; `requireStepUp` is the four-eyes and account acts').
       What it DOES require is N-11 (`order_form_not_opened`, lib/queries/register/terms-check.ts
       §verifyRefusalOf at submit): the verifier opened the Order Form after the last change —
       the handler behind the header's "Download the Order Form" writes the
       `register.document.read` row the check reads. The seeded reservation has one
       (db/seed/register.ts `orderForm`), so the link is required, not optional. */
    const trader = await pageAs(browser, U.northwindTrader)
    await trader.goto(`/${locale}${routes.register.verifyMode(RESERVATION)}`)
    const orderForm = trader.locator('a[data-order-form]').first()
    await expect(orderForm, 'the seeded reservation carries its Order Form').toHaveCount(1)
    const file = await trader.request.get((await orderForm.getAttribute('href')) as string)
    expect(file.status(), 'the Order Form is read before the terms are confirmed (N-11)').toBe(200)
    const act = trader.locator('[data-verify-act]')
    await expect(act).toBeVisible({ timeout: 20_000 })
    await act.getByTestId('confirm-terms').click()
    await act.getByRole('button', { name: msg(locale, 'register', 'verify.act.submit'), exact: true }).click()
    await expect
      .poll(async () => readDb(async (sql) => (await sql<{ q: string }[]>`SELECT data_quality::text AS q FROM register.commitment WHERE id = ${RESERVATION}::uuid`)[0]?.q), { timeout: 20_000 })
      .toBe('verified')
    await done(trader)

    // The release runs in the hourly `listing_advance` job (1004 §3) — run now, as the cron would.
    execFileSync('pnpm', ['jobs', 'run', 'listing_advance'], { cwd: ROOT, env: process.env, stdio: 'pipe', timeout: 180_000 })
    await expect.poll(async () => (await printOf(held.listingId))?.held, { timeout: 30_000 }).toBe(false)
    expect((await printOf(held.listingId))?.reason, 'the release says why').toBe('released: commitment_verified')
  })
})
