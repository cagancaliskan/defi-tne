/* The Register journey, in both locales (P5-A brief §6).

   In the order a customer meets it:
     1. CONNECT REFUSALS. A pasted inference key is refused before anything is stored and the
        prefix is all that survives (Invariant 1; 16 §10.3); a write-capable credential is
        refused with the narrower read-only role named (Invariant 16).
     2. CSV UPLOAD. The adapter is chosen, the file is validated check by check, loaded, and
        loaded again: "0 new rows, 0 cost delta" (16 §5.3 check 7). And the same upload as a
        browser without JavaScript makes it (Round 4 · Part 2, debt #56): the form's plain
        multipart post to the upload handler answers 303 back to the sheet with the stored
        file's fingerprint, and Load reads that file.
     3. VERIFY MODE (two tests). Every verifiable term in three groups, the act after the last,
        and an unticked press focuses the box; the retired verify page lands there, and a seat
        without the verb meets the record, not the act.
     4. BASIS MIX. Price and commitment read as words and shares, never `{…}`.
     5. HOME. The headline renders the value alone, with its quality and methodology version in
        the provenance popover (CLAUDE.md rule 1, 19 Sep 2026), and the SAME number string in
        /en and /tr (PRD §2.11).
     6. ACT BY DATE. The 1 Feb 2027 exchange-policy date is the Commitments Ends cell's
        "Act by" (14 §2 W2).
     7. ONE-PERSON OWNER. A company with one person says to verify the company first, and
        Start verification opens the verify sheet.
     Not covered here: the report link (generate, revoke, expiry) and the >2% month. The >2%
     tenant, Harbourline, went with its organisation in the demo set (Round 3 · Stage 3, plan
     Part 4b; db/seed/register.ts); no test in this file reads a report link.

   Mutations happen in Bosphorus Yazılım (the demo set's one-person company, Round 3 · Stage 3:
   its owner connects and uploads), never in Northwind, whose numbers the founder's walkthrough
   narrates; Northwind's Trader is the second person who verifies. Every step is safe to
   run twice (the second locale re-runs it): a refusal adds a refusal row, a reload of the
   same file adds nothing, a new commitment is a new record.

   Selectors are ids, data attributes and enum codes — the bytes that are identical in both
   locales — so the file is written once and run twice. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'

import { id as seedId } from '../../db/seed/ids'
import { WALKTHROUGH } from '../../db/seed/scenario'
import { VERIFIABLE_TERMS } from '../../domain/register/terms'
import { routes, withQuery } from '../../lib/routes'
import { settingsHref } from '../../lib/settings/sections'
import { baseURL, signInAs } from '../fixtures/auth'
import { exactly, msg } from '../fixtures/messages'
import { createOnePerson, removeOnePerson, type OnePerson } from '../fixtures/one-person'

const PASSWORD = ['exchangeof', 'ai', 'demo'].join('-')

type Locale = 'en' | 'tr'
const localeOf = (projectName: string): Locale => (projectName === 'tr' ? 'tr' : 'en')

/** The demo set's seats (Round 3 · Stage 3): Bosphorus's owner mutates; Northwind's Owner reads
 *  and its Trader — who holds `register.commitment.verify` — verifies. */
const SELLER_OWNER = WALKTHROUGH.users.bosphorusOwner
const NORTHWIND_OWNER = WALKTHROUGH.users.northwindOwner
const NORTHWIND_TRADER = WALKTHROUGH.users.northwindTrader
/** Seeded unverified, entered in full by Northwind's owner (db/seed/register.ts). */
const OPENAI_PREPAID = seedId('commitment:northwind:openai-prepaid')

const AZURE_CSV = join(__dirname, '..', '..', 'adapters', 'fixtures', 'csv', 'azure-cm', 'sample.csv')

const L = {
  en: { signIn: 'Sign in' },
  tr: { signIn: 'Giriş yap' },
} as const

async function signIn(page: Page, locale: Locale, email: string): Promise<void> {
  await page.context().clearCookies()
  await page.goto(`/${locale}/login`)
  await page.locator('form input[name="email"]').fill(email)
  await page.locator('form input[name="password"]').fill(PASSWORD)
  await page.getByRole('button', { name: L[locale].signIn, exact: true }).click()
  await expect(page).not.toHaveURL(new RegExp(`/${locale}/login$`))
}

/** The submit button of the form that contains `inside`. */
function submitOf(page: Page, inside: string) {
  return page.locator('form', { has: page.locator(inside) }).locator('button[type="submit"]').last()
}

test.describe('register', () => {
  test.describe.configure({ mode: 'serial' })

  test('connect: an inference key is refused and not stored; a write-capable key names the narrower role', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, SELLER_OWNER)

    // W4 (B1-R): /register/sources/new is Settings › Connections › Connect, provider in step 1.
    await page.goto(`/${locale}${withQuery(settingsHref('connections', { sheet: 'connect' }), { provider: 'anthropic' })}`)
    await expect(page.locator('[data-provider-instructions="anthropic"]')).toBeVisible()
    await page.locator('#cn-account').fill('org-bosphorus-e2e')
    await page.locator('#cn-name').fill('Bosphorus Anthropic (e2e)')
    await page.locator('#cn-credential').fill('sk-ant-api03-E2EFIXTUREVALUE0123456789')
    await submitOf(page, '#cn-credential').click()
    // The code is in the refusal's closed Details fold (Wave 1); the alert names it in `data-refusal-code`.
    const refusal = page.locator('[role="alert"][data-refusal-code="request_path_key"]')
    await expect(refusal).toBeVisible()
    await expect(page.locator('body')).not.toContainText('E2EFIXTUREVALUE')

    await page.goto(`/${locale}${withQuery(settingsHref('connections', { sheet: 'connect' }), { provider: 'openai' })}`)
    await page.locator('#cn-account').fill('org-bosphorus-e2e-openai')
    await page.locator('#cn-name').fill('Bosphorus OpenAI (e2e)')
    await page.locator('#cn-credential').fill('sk-write-e2e-0123456789')
    await submitOf(page, '#cn-credential').click()
    await expect(page.locator('[role="alert"][data-refusal-code="write_capable_credential"]')).toBeVisible()
    await expect(page.locator('[data-narrower]')).toContainText('api.usage.read')

    // Connections never prints the refused value (a source's sheet lists a refusal by its prefix).
    await page.goto(`/${locale}${settingsHref('connections')}`)
    await expect(page.locator('body')).not.toContainText('E2EFIXTUREVALUE')
  })

  test('csv: chosen adapter → validation report → load → reload is 0 new rows, 0 cost delta', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, SELLER_OWNER)
    // W4 (B1-R): /register/sources/csv is Settings › Connections › Upload.
    await page.goto(`/${locale}${settingsHref('connections', { sheet: 'upload' })}`)

    await page.locator('#csv-adapter').selectOption('azure_cost_management_export')
    await page.locator('#csv-file').setInputFiles(AZURE_CSV)
    await page.locator('#csv-stated').fill('884.04')
    await submitOf(page, '#csv-adapter').click()

    const validated = page.locator('[data-csv-step="validate"]')
    await expect(validated).toBeVisible()
    // Ten checks, each with its number; none hard-failed, so Load is offered.
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) await expect(validated).toContainText(String(n))

    await submitOf(page, '#csv-adapter').click()
    const loaded = page.locator('[data-csv-step="load"]')
    await expect(loaded).toBeVisible()

    await submitOf(page, '#csv-adapter').click()
    await expect(page.locator('[data-csv-step="load"][data-rows-new="0"]')).toBeVisible()
    // Money through <Money> since the quiet pass (Wave 1): "$0.00", not the raw "0 USD".
    await expect(page.getByTestId('cost-delta')).toHaveText(/^\$0\.00$/)
  })

  /* THE NO-JAVASCRIPT ROUND TRIP (Round 4 · Part 2, debt #56; SECURITY-R2 SEC2-021). The validate
     form is a plain `<form method="post" enctype="multipart/form-data">` to the authenticated upload
     handler (components/register/csv-form.tsx); with JavaScript it is a `fetch` that accepts JSON,
     without it the browser posts the form and follows the handler's 303 back to the upload sheet with
     `?csvFile=<sha256>&csvAdapter&csvTotal&csvCurrency`, where the sheet opens on Load for that
     stored file. The post is made here exactly as the browser makes it — the form's fields, the
     page's own Origin, an HTML Accept, no redirect followed — because the sheet itself is a dialog
     drawn on the client (Radix's portal mounts after hydration), so a context with JavaScript off
     never draws the form to press. Then the 303's Location is opened and Load is pressed. The file
     is the one the test above loaded: Load re-validates it and answers 0 new rows. */
  test('csv without JavaScript: validate posts to the upload handler → 303 to the sheet → Load', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, SELLER_OWNER)
    await page.goto(`/${locale}${settingsHref('connections', { sheet: 'upload' })}`)
    const upload = page.locator('form[data-csv-upload]')
    await expect(upload).toHaveAttribute('method', 'post')
    await expect(upload).toHaveAttribute('enctype', 'multipart/form-data')
    const handler = `/${locale}${routes.register.usageCsv()}`
    expect(await upload.getAttribute('action'), 'the form posts to the upload handler').toBe(handler)

    const res = await page.request.post(handler, {
      multipart: {
        adapter: 'azure_cost_management_export',
        file: { name: 'sample.csv', mimeType: 'text/csv', buffer: readFileSync(AZURE_CSV) },
        statedTotal: '884.04',
        statedCurrency: 'USD',
      },
      headers: { Origin: baseURL(), Accept: 'text/html,application/xhtml+xml' },
      maxRedirects: 0,
    })
    expect(res.status(), 'a post made without JavaScript is answered 303').toBe(303)
    const location = res.headers()['location'] ?? ''
    const back = new URL(location, baseURL())
    expect(back.pathname).toBe(`/${locale}/settings`)
    expect(back.searchParams.get('sheet')).toBe('upload')
    expect(back.searchParams.get('csvFile') ?? '', 'the stored file\'s fingerprint').toMatch(/^[0-9a-f]{64}$/)
    expect(back.searchParams.get('csvAdapter')).toBe('azure_cost_management_export')

    await page.goto(`${back.pathname}${back.search}`)
    const load = page.locator('form', { has: page.locator('input[type="hidden"][name="sha256"]') })
    await expect(load.locator('input[name="sha256"]'), 'Load names the stored file by its fingerprint, and carries no file').toHaveValue(back.searchParams.get('csvFile')!)
    await expect(load.locator('input[type="file"]')).toHaveCount(0)
    await submitOf(page, '#csv-adapter').click()
    await expect(page.locator('[data-csv-step="load"][data-rows-new="0"]')).toBeVisible()
  })

  /* VERIFY MODE (W3; BUILD-SPEC-W3-7 §3.8, V5, §8.1). /register/commitments/[id]/verify is retired
     into the record's `?verify=1` (the old path answers 308). The second person reads EVERY
     verifiable term (no citation is asked for since Round 3 · Stage 4, plan 3a — an uncited term
     reads "No citation" here and nothing on the record), in three groups — The money, The exits, Where and how it can be used —
     and the act comes after the last one. Read-only: an unticked press signs nothing. Entering a
     commitment is commitment-form.spec.ts's. */
  test('verify mode: every verifiable term in three groups, the act after the last, and an unticked press focuses the box', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, NORTHWIND_TRADER)
    await page.goto(`/${locale}${routes.register.verifyMode(OPENAI_PREPAID)}`)
    const mode = page.locator('[data-verify-mode]')
    await expect(mode).toBeVisible()
    await expect(mode.locator('[data-verify-row]')).toHaveCount(VERIFIABLE_TERMS.length)
    await expect(mode.locator('[data-term-group]')).toHaveCount(3)
    expect(await mode.locator('[data-term-group]').evaluateAll((els) => els.map((e) => e.getAttribute('data-term-group')))).toEqual(['money', 'exits', 'where'])
    const rows = await mode.locator('[data-verify-row]').evaluateAll((els) => els.map((e) => e.getAttribute('data-verify-row')))
    expect(rows).toEqual(VERIFIABLE_TERMS.map((t) => t.key))
    await expect(mode.getByRole('heading', { name: exactly(msg(locale, 'register', 'commitment.where')) })).toBeVisible()

    // The act follows every term.
    const act = mode.locator('[data-verify-act]')
    await expect(act).toBeVisible()
    const after = await page.evaluate(() => {
      const rows = document.querySelectorAll('[data-verify-mode] [data-verify-row]')
      const last = rows[rows.length - 1]
      const act = document.querySelector('[data-verify-mode] [data-verify-act]')
      return Boolean(last && act && last.compareDocumentPosition(act) & Node.DOCUMENT_POSITION_FOLLOWING)
    })
    expect(after, 'the act comes after the last term').toBe(true)

    // An unticked press signs nothing and moves focus to the box (X1).
    await act.getByRole('button', { name: exactly(msg(locale, 'register', 'verify.act.submit')) }).click()
    await expect(page.getByTestId('confirm-terms')).toBeFocused()
    await expect(page.locator('[data-state-chip][data-code="verified"]')).toHaveCount(0)
  })

  test('verify mode: the retired verify page lands there, and a seat without the verb meets the record, not the act', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, NORTHWIND_OWNER)
    await page.goto(`/${locale}/register/commitments/${OPENAI_PREPAID}/verify`)
    await expect(page).toHaveURL(new RegExp(`/${locale}/register/commitments/${OPENAI_PREPAID}\\?verify=1$`))
    // The owner holds no verify seat: the record is drawn, and no act.
    await expect(page.locator('[data-verify-act]')).toHaveCount(0)
  })

  /* T8 (Wave 0). A spread's reference basis mix printed as JSON — `{}` on a commitment,
     `{posted_rate: 1}` on /register/price — Spend's "Price paid vs list" view since W3 (B1-R). It is
     words and a percentage now, and the dash when there is nothing. Read-only, in Northwind, whose
     spreads the seed computes. */
  test('price and commitment: the basis mix reads as words and shares, never `{…}`', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, NORTHWIND_OWNER)
    await page.goto(`/${locale}${routes.register.spendView('price')}`)
    const main = page.locator('main')
    await expect(main).toBeVisible()
    await expect(main).not.toContainText('{')
    await expect(main).not.toContainText('posted_rate')
    const firstCommitment = page.locator('[data-basis-mix]').first()
    if ((await page.locator('[data-basis-mix]').count()) > 0) {
      await expect(firstCommitment).toBeVisible()
      const link = page.locator('main a[href*="/register/commitments/"]').first()
      if ((await link.count()) > 0) {
        await link.click()
        await expect(page).toHaveURL(/\/register\/commitments\/[0-9a-f-]{36}$/)
        await expect(page.locator('main')).not.toContainText('{')
      }
    }
  })

  /* The headline used to be asserted to carry its quality word and `strand-v0.1` in the text
     under the number. That is false by design since 19 Sep 2026 (CLAUDE.md rule 1): the
     overview headline is `density="quiet"`, so the row is a popover and the number stands on
     its own. The facts did not go anywhere, so neither did the assertion — it moved from
     `fig.innerText()` to the panel, and the inline side became the opposite claim. Dropping
     the quality check instead of moving it is what would have made this change unprovable. */
  test('Home: the headline stands alone and keeps its provenance in the popover, same number string in both locales', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, NORTHWIND_OWNER)

    const headline = async (l: Locale) => {
      await page.goto(`/${l}/register`)
      const fig = page.locator('[data-figure="register:overview:expected-stranded"]')
      await expect(fig).toBeVisible()
      await expect(fig).toHaveAttribute('data-density', 'quiet')
      const value = (await fig.locator('[data-figure-value]').first().innerText()).trim()
      /* The figure's own INLINE text, with the popover cut out. `fig.innerText()` will not do
         it: the panel is CLIPPED when closed, never `display:none` — that is how it stays in
         the accessibility tree — so it is still rendered text and would put every fact back
         into the string, making (a) unfalsifiable. The trigger IS the value now (24 Sep
         2026, no glyph beside a number), so it stays; only its visually hidden name
         ("Provenance") goes with the panel — it is the control's name, not ink. */
      const inline = await fig.evaluate((el) => {
        const clone = el.cloneNode(true) as HTMLElement
        clone.querySelectorAll('.prov-panel, [data-provenance-label]').forEach((n) => n.remove())
        return (clone.textContent ?? '').replace(/\s+/g, ' ').trim()
      })
      const panel = await fig.locator('[data-provenance]').evaluate((el) => (el.textContent ?? '').replace(/\s+/g, ' ').trim())
      return { value, inline, panel }
    }
    const here = await headline(locale)
    // Home's one sentence: an estimate in whole dollars (W2 F2, AM-W2-3).
    expect(here.value).toMatch(/^\$[\d,]+$/)

    // (a) inline: the value, and nothing that used to sit under it.
    expect(here.inline).toBe(here.value)
    expect(here.inline).not.toMatch(/derived|estimated|measured|unmeasurable/)
    expect(here.inline).not.toContain('strand-v0.1')

    // (b) the popover: the quality word and the methodology version, both still required.
    expect(here.panel).toMatch(/derived|estimated|measured|unmeasurable/)
    expect(here.panel).toContain('strand-v0.1')

    // (c) unchanged: the same number string in both locales (PRD §2.11).
    const other = await headline(locale === 'en' ? 'tr' : 'en')
    expect(other.value).toBe(here.value)
    expect(other.panel).toContain('strand-v0.1')
  })

  /* W3 (B1-R): the expiry timeline is Commitments sorted by end date, and the exchange-policy line
     is the Ends cell's "Act by 1 Feb 2027" (w3-register.md §3.2). The old path answers 308 here. */
  test('Commitments: the 1 Feb 2027 exchange-policy date is the Ends cell\'s "Act by"', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await signIn(page, locale, NORTHWIND_OWNER)
    await page.goto(`/${locale}/register/timeline`)
    await expect(page).toHaveURL(new RegExp(`/${locale}${routes.register.commitments}$`))
    await expect(page.locator('main [data-ends="act-by"]').first()).toBeVisible()
    await expect(page.locator('main [data-ends="act-by"] time[datetime^="2027-02-01"]').first()).toBeVisible()
  })

  /* The two report journeys (generate, revoke, the >2% refusal) moved to e2e/journeys/reports.spec.ts
     with the Reports page's rebuild (W3-L5, 26 Sep 2026): the generate form became the Generate ▾
     menu and its sheet, and a run's formats left the table (a report opens only by its signed
     link, shown once). */
})

/* THE T0 ONE-PERSON OWNER (BUILD-SPEC-W3-7 §3.8, §8.4; V6). Nobody else here can check the terms,
   and asking us needs a verified company: the record's line says so — `askNeedsTier` — and its one
   control, Start verification, opens Settings › Company's verify sheet. */
test.describe('a commitment, as the one-person owner at T0', () => {
  let ayse: OnePerson
  test.beforeAll(async ({}, info) => {
    ayse = await createOnePerson({ locale: localeOf(info.project.name), tier: 'T0', commitment: true })
  })
  test.afterAll(async () => {
    if (ayse) await removeOnePerson(ayse)
  })

  test('says to verify the company first, and Start verification opens the verify sheet', async ({ page, context }, info) => {
    const locale = localeOf(info.project.name)
    await signInAs(context, ayse.email)
    await page.goto(`/${locale}${routes.register.commitment(ayse.commitmentId as string)}`)
    await expect(page.locator('main')).toContainText(msg(locale, 'register', 'commitment.askNeedsTier'))
    const start = page.locator('[data-status-action="start-verification"]')
    await expect(start).toHaveText(exactly(msg(locale, 'register', 'commitment.askNeedsTierAction')))
    await start.click()
    await expect(page).toHaveURL(new RegExp(`/${locale}/settings\\?section=company&sheet=verify$`))
    await expect(page.locator('[data-verify-sheet]')).toBeVisible()
  })
})
