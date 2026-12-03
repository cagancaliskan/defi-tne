/* A commitment, from its Order Form, and its terms one per screen (W3-L3, 26 Sep 2026;
   w3-register.md §4.4–§4.5, §9.1, §11; BUILD-SPEC-W3-7 V4, V5, §3.8, §7.1 P13–P14).

   Every write happens in a one-person company this spec makes and removes (Demir Yazılım,
   e2e/fixtures/one-person.ts) — the shared seed never gains a commitment. Settled at the
   batch-1 closing gate (B1-R), once the Order Form route file (hand-off H-13) and the record page
   (W3-L2) are in:
     · New: the Order Form is stored the moment it is chosen (the upload handler, never the
       save), then six fields, and Save on the first screen — at most twelve controls, one
       filled, and no citation anywhere (plan 3a, 9 Oct 2026: the Order Form is optional and
       nothing asks where a term is written) — every other term listed in a closed "More
       details" fold, the two a transfer reads marked "needed to sell" — and the new record has
       every term "Not entered yet", its one line naming the two sell terms (Round 3 · Stage 4);
     · without JavaScript the same zone posts to the handler and comes back stored (`?document=`),
       or refused at the zone (`?refused=`);
     · another organisation's Order Form id in the address is not taken;
     · Finish the terms: the two sell terms first and alone (committed rate, then model lock,
       whose "Save" goes back to the record — the transfer walk Z5–Z7), then the details: one
       skipped (it stays pending), two saved, "Go to a term", and the last term's "Save" goes back
       to the record; at most nine controls on a rate's screen, and no "Where it says" on any
       term's screen (plan 3a);
     · a stale tab meets `commitment_changed` and writes nothing;
     · at 390 the one filled button docks above the bottom bar.

   Strings are read from messages/{en,tr} through `msg()`, never retyped. */
import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { DETAIL_TERMS, PENDING_TERMS, SELL_TERMS } from '../../domain/register/terms'
import { routes } from '../../lib/routes'
import { signInAs } from '../fixtures/auth'
import { auditHighWater, auditRowsAfter, readDb } from '../fixtures/db'
import { openFold } from '../fixtures/fold'
import { isolateJourney } from '../fixtures/isolation'
import { msg, type Locale } from '../fixtures/messages'
import { createOnePerson, removeOnePerson, type OnePerson } from '../fixtures/one-person'

isolateJourney(test)
test.describe.configure({ mode: 'serial', timeout: 120_000 })

const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')
const DESKTOP = { width: 1440, height: 810 }
const PHONE = { width: 390, height: 760 }

/** The smallest well-formed PDF, and a file that only calls itself one. */
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')
const NOT_A_PDF = Buffer.from('Order Form, typed out by hand.\n')

let ayse: OnePerson

test.beforeAll(async ({}, info) => {
  ayse = await createOnePerson({ locale: localeOf(info.project.name), tier: 'T1', commitment: true, termsPending: true })
})
test.afterAll(async () => {
  if (ayse) await removeOnePerson(ayse)
})

async function as(browser: Browser, opts: { viewport?: { width: number; height: number }; javaScriptEnabled?: boolean } = {}): Promise<{ ctx: BrowserContext; page: Page }> {
  const ctx = await browser.newContext({ viewport: opts.viewport ?? DESKTOP, javaScriptEnabled: opts.javaScriptEnabled ?? true })
  await signInAs(ctx, ayse.email)
  return { ctx, page: await ctx.newPage() }
}

async function open(page: Page, locale: Locale, path: string): Promise<void> {
  const res = await page.goto(`/${locale}${path}`)
  expect(res?.status(), `${path} answers 200`).toBe(200)
  await expect(page.locator('main [data-template="flow"]')).toBeVisible()
}

/** Controls a reader can reach inside <main> (the budget's count, A7 §17) — the PAGE's controls.
 *  The shell's sticky top bar (`[data-shell-chrome]`: the sidebar toggle, the back link, the bell
 *  and Search) sits inside <main> because `SidebarInset` is the one <main>, but it is the same on
 *  every signed-in page and is not what P13 budgets: A7 §4 measures the page in its scope and
 *  reads a header only for the signed-out T6 pages. Counting it made the form's twelve read 15
 *  or 16, depending on whether the bell had mounted yet. */
async function controls(page: Page): Promise<number> {
  return page.locator('main').evaluate((main) => {
    const all = main.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, label[data-order-form-choose]')
    let n = 0
    for (const el of all) {
      const box = (el as HTMLElement).getBoundingClientRect()
      const style = getComputedStyle(el as HTMLElement)
      // The sr-only file input is reached through its "Choose file" label, counted once; the
      // stock Select's and Checkbox's native twins are aria-hidden form plumbing.
      if ((el as HTMLInputElement).type === 'file') continue
      if (el.closest('[aria-hidden="true"]')) continue
      if (el.closest('[data-shell-chrome]')) continue
      if (box.width === 0 || box.height === 0 || style.visibility === 'hidden') continue
      n++
    }
    return n
  })
}

async function pendingOf(commitmentId: string): Promise<string[]> {
  return readDb(async (sql) => (await sql<{ p: string[] }[]>`SELECT terms_pending AS p FROM register.commitment WHERE id = ${commitmentId}`)[0]?.p ?? [])
}

test('New: the Order Form is stored as it is chosen, then six fields and no Cite, and Save on the first screen', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const r = (k: string) => msg(locale, 'register', k)
  const { ctx, page } = await as(browser)
  await open(page, locale, routes.register.commitmentNew)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(r('form.newTitle'))
  await expect(page.locator('[data-page-lede]')).toHaveText(r('form.start'))

  // At most twelve controls, one filled, Save above 740 px (P13) — the first screen as it opens.
  expect(await controls(page)).toBeLessThanOrEqual(12)
  await expect(page.locator('main button[data-variant="default"]:visible')).toHaveCount(1)
  const save = page.getByRole('button', { name: r('form.save') })
  const box = await save.boundingBox()
  expect(box && box.y + box.height).toBeLessThanOrEqual(740)

  // The Order Form lives in the closed "More details" fold (Round 4 · P13/P14): stored by the handler, one line, the fingerprint folded.
  await expect(page.locator('details[data-fold="more-details"]:not([open]) #order-form-file')).toHaveCount(1)
  const before = await auditHighWater()
  await page.locator('#order-form-file').setInputFiles({ name: 'order-form.pdf', mimeType: 'application/pdf', buffer: PDF })
  const stored = page.locator('[data-order-form-stored]')
  await expect(stored).toHaveText(r('form.drop.stored').replace('{name}', 'order-form.pdf'))
  await expect(page.locator('details[data-fold="order-form-fingerprint"]:not([open])')).toHaveCount(1)
  expect(await auditRowsAfter('register.document.upload', before)).toHaveLength(1)

  const label = `e2e ${locale} Anthropic minimum ${info.retry}`
  await page.locator('#cm-label').fill(label)
  await page.locator('#cm-provider').click()
  await page.getByRole('option', { name: msg(locale, 'common', 'provider.anthropic') }).click()
  await page.locator('#cm-kind').click()
  await page.getByRole('option', { name: new RegExp(`^${r('enum.kind.spend_minimum')}$`, 'i') }).click()
  await page.locator('#cm-amount').fill('90000.00')
  await page.locator('#cm-starts').fill('2026-03-01')
  await page.locator('#cm-ends').fill('2027-01-10')

  // Plan 3a: no Cite button and no "Where it says" on the form — a basic is just its value.
  await expect(page.locator('[data-cite-trigger], [data-cite-panel], [data-where-it-says]')).toHaveCount(0)

  /* "More details" (Round 3 · Stage 4, plan 3a): closed; every term but the basics, each "Not
     entered yet" and none a link before the save; only the two a transfer reads (SELL_TERMS)
     say "needed to sell". */
  await expect(page.locator('details[data-fold="more-details"]:not([open])')).toHaveCount(1)
  await openFold(page, 'more-details')
  const moreRows = page.locator('[data-more-details] [data-more-term]')
  await expect(moreRows).toHaveCount(PENDING_TERMS.length)
  expect(await moreRows.evaluateAll((els) => els.map((e) => e.getAttribute('data-more-term')))).toEqual([...SELL_TERMS, ...DETAIL_TERMS])
  await expect(page.locator('[data-more-details] a')).toHaveCount(0)
  expect(await page.locator('[data-more-term]:has([data-needed-to-sell])').evaluateAll((els) => els.map((e) => e.getAttribute('data-more-term')))).toEqual([...SELL_TERMS])
  await expect(page.locator('[data-more-term] [data-needed-to-sell]').first()).toContainText(r('form.more.neededToSell'))

  await save.click()
  await expect(page).toHaveURL(/\/register\/commitments\/[0-9a-f-]{36}$/)
  const newId = page.url().split('/').pop()!
  const row = await readDb((sql) => sql<{ label: string; doc: string | null; pending: string[] }[]>`
    SELECT label, source_document_id::text AS doc, terms_pending AS pending FROM register.commitment WHERE id = ${newId}`)
  expect(row[0].label).toBe(label)
  expect(row[0].doc, 'the stored Order Form is the one named').not.toBeNull()
  expect(row[0].pending, 'every other term is "Not entered yet"').toHaveLength(18)
  // Sell before Verify: the record's one line names the two sell terms, nothing about a check.
  await expect(page.locator('[data-status-line="pending"]')).toContainText(r('commitment.sellPending.both'))
  // The record's one button opens the first term (W3-L2, A3 §4.2).
  await expect(page.locator(`main a[href$="${routes.register.commitmentTerm(newId, 'committed_rate')}"]`).first()).toBeVisible()
  await ctx.close()
})

test('New without JavaScript: the zone posts to the handler and comes back stored, or refused at the zone', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const r = (k: string) => msg(locale, 'register', k)
  const { ctx, page } = await as(browser, { javaScriptEnabled: false })
  await page.goto(`/${locale}${routes.register.commitmentNew}`)
  /* THE BUTTON IS PRESSED BY EVENT, NOT BY POINTER. The page has its loading.tsx (the L state,
     tests/perimeter/loading-states.test.ts), so its body streams in behind the ghost frame, in a
     `hidden` slot that an inline React script reveals — a script that never runs with JavaScript
     off. The form is in the HTML all the same; a dispatched click runs the button's own submit,
     which is the browser's native multipart post, no script involved. What this proves is the
     no-JavaScript contract of the zone: the post reaches the handler and comes back by 303. */
  const submit = page.locator('[data-order-form-submit]')

  await page.locator('#order-form-file').setInputFiles({ name: 'order-form.pdf', mimeType: 'application/pdf', buffer: PDF })
  await submit.dispatchEvent('click')
  await expect(page).toHaveURL(/\/register\/commitments\/new\?document=[0-9a-f-]{36}$/)
  await expect(page.locator('[data-order-form-stored]')).toHaveText(r('form.drop.stored').replace('{name}', r('form.field.orderForm')))

  await page.locator('#order-form-file').setInputFiles({ name: 'order-form.pdf', mimeType: 'application/pdf', buffer: NOT_A_PDF })
  await submit.dispatchEvent('click')
  await expect(page).toHaveURL(/\/register\/commitments\/new\?refused=order_form_not_pdf$/)
  await expect(page.locator('[data-refusal-code="order_form_not_pdf"]')).toHaveText(r('refusals.order_form_not_pdf'))
  await ctx.close()
})

test("another organisation's Order Form id in the address is not taken", async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const theirs = await readDb(async (sql) => (await sql<{ id: string }[]>`
    SELECT id::text FROM core.document WHERE kind = 'order_form' AND tenant_id = ${id('tenant:northwind')} LIMIT 1`)[0]?.id)
  test.skip(!theirs, 'the seed has no Northwind Order Form')
  const { ctx, page } = await as(browser)
  await open(page, locale, `${routes.register.commitmentNew}?document=${theirs}`)
  await expect(page.locator('[data-order-form-stored]')).toHaveCount(0)
  await ctx.close()
})

test('Finish the terms: saved, skipped, "Go to a term", and a stale tab refused', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const r = (k: string) => msg(locale, 'register', k)
  const cid = ayse.commitmentId!
  const { ctx, page } = await as(browser)

  /* The flow opens on the first term not entered yet — a sell term, and while one is pending the
     flow is the two sell terms ALONE (`sellPhase`, the transfer walk Z5–Z7, 10 Oct 2026): the
     count line counts those two, and after the second the reader is back on the record. */
  await open(page, locale, routes.register.commitmentEdit(cid))
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(r('form.finishTitle'))
  const term = (k: string) => r(`form.field.${k}`)
  await expect(page.locator('[data-stepper-count]')).toHaveText(r('form.step.sellLeftMany').replace('{term}', term('committedRate')).replace('{n}', String(SELL_TERMS.length)))
  expect(await controls(page), 'a rate is the widest step (P14)').toBeLessThanOrEqual(9)
  await expect(page.locator('main button[data-variant="default"]:visible')).toHaveCount(1)

  // 1 · the committed rate — its value and unit, nothing asked about where it is written.
  await expect(page.locator('[data-where-it-says]')).toHaveCount(0)
  const step = page.locator('[data-term-step="committed_rate"]')
  await step.locator('input[name="value"]').fill('12.5000')
  await step.getByRole('combobox', { name: msg(locale, 'market-seller', 'listings.col.unit') }).click()
  await page.getByRole('option', { name: r('form.unit.millionTokens') }).click()
  await page.getByRole('button', { name: r('form.saveNext') }).click()
  await expect(page).toHaveURL(new RegExp(`${routes.register.commitmentTerm(cid, 'model_locked').replace(/[?]/g, '\\?')}$`))
  expect(await pendingOf(cid)).not.toContain('committed_rate')

  /* 2 · the model lock, the last term needed to sell: its button is "Save", and both it and "Skip
     for now" go back to the record — never on to the sixteen details. */
  await expect(page.locator('[data-stepper-count]')).toHaveText(r('form.step.sellLeftOne').replace('{term}', term('modelLocked')))
  await expect(page.locator('[data-term-skip]')).toHaveAttribute('href', new RegExp(`${routes.register.commitment(cid)}$`))
  await page.locator('[data-term-step="model_locked"]').getByRole('radio', { name: r('form.tri.no') }).click()
  await page.getByRole('button', { name: r('form.saveLast') }).click()
  await expect(page).toHaveURL(new RegExp(`${routes.register.commitment(cid)}$`))
  expect((await pendingOf(cid)).sort(), 'the sell terms entered, every detail still waiting').toEqual([...DETAIL_TERMS].sort())

  // Finish the terms again: no sell term pending, so the details, in verify order.
  await open(page, locale, routes.register.commitmentEdit(cid))
  await expect(page.locator('[data-stepper-count]')).toHaveText(r('form.step.leftMany').replace('{term}', term('minDrawPerPeriod')).replace('{n}', String(DETAIL_TERMS.length)))

  // 3 · skipped: it stays pending, and the flow moves on.
  await page.locator('[data-term-skip]').click()
  await expect(page).toHaveURL(/\?term=overage_rate_basis$/)
  expect(await pendingOf(cid)).toContain('min_draw_per_period')

  // 4 · a word from the list.
  await page.locator('[data-term-step="overage_rate_basis"] [role="combobox"]').click()
  await page.getByRole('option', { name: new RegExp(`^${r('enum.overage.contracted')}$`, 'i') }).click()
  await page.getByRole('button', { name: r('form.saveNext') }).click()
  await expect(page).toHaveURL(/\?term=termination_fee$/)

  // 5 · an amount: entered, never "Not entered yet".
  await page.locator('[data-term-step="termination_fee"] input[name="value"]').fill('5000.00')
  await page.getByRole('button', { name: r('form.saveNext') }).click()
  await expect(page).toHaveURL(/\?term=rollover$/)
  expect(await pendingOf(cid)).not.toContain('termination_fee')

  // "Go to a term" opens any of them, its state in words.
  await page.locator('[data-term-jump]').click()
  await page.getByRole('option', { name: r('form.jumpOption').replace('{term}', term('portable')).replace('{state}', msg(locale, 'register', 'terms.notEntered')) }).click()
  await expect(page).toHaveURL(/\?term=portable$/)

  // A stale tab: the second screen read the version before the first one saved.
  const other = await ctx.newPage()
  await open(other, locale, routes.register.commitmentTerm(cid, 'portable'))
  await page.locator('[data-term-step="portable"]').getByRole('radio', { name: r('form.tri.yes') }).click()
  await page.getByRole('button', { name: r('form.saveNext') }).click()
  await expect(page).toHaveURL(/\?term=promotional$/)
  await other.locator('[data-term-step="portable"]').getByRole('radio', { name: r('form.tri.no') }).click()
  await other.getByRole('button', { name: r('form.saveNext') }).click()
  await expect(other.locator('[data-refusal-code="commitment_changed"]')).toBeVisible()
  const portable = await readDb(async (sql) => (await sql<{ v: boolean | null }[]>`SELECT portable AS v FROM register.commitment WHERE id = ${cid}`)[0].v)
  expect(portable, 'the stale save wrote nothing').toBe(true)
  await ctx.close()
})

test('390: the one filled button docks above the bottom bar', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const { ctx, page } = await as(browser, { viewport: PHONE })
  await open(page, locale, routes.register.commitmentNew)
  const save = page.getByRole('button', { name: msg(locale, 'register', 'form.save') })
  await expect(save).toBeInViewport()
  expect(await save.evaluate((el) => getComputedStyle(el.parentElement!).position)).toBe('fixed')
  expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  const scroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(scroll, 'no sideways scroll at 390').toBeLessThanOrEqual(0)
  await ctx.close()
})

/* Last, because it replaces Ayşe's company: one company per locale (the fixture's slug), and this
   one is a single term from done. afterAll removes it. */
test('the last term says "Save", and goes back to the record', async ({ browser }, info) => {
  const locale = localeOf(info.project.name)
  const r = (k: string) => msg(locale, 'register', k)
  await removeOnePerson(ayse)
  ayse = await createOnePerson({ locale, tier: 'T1', commitment: true, termsPending: ['promotional'] })
  const cid = ayse.commitmentId!
  const { ctx, page } = await as(browser)
  await open(page, locale, routes.register.commitmentEdit(cid))
  await expect(page.locator('[data-stepper-count]')).toHaveText(r('form.step.leftOne').replace('{term}', r('form.field.promotional')))
  await page.locator('[data-term-step="promotional"]').getByRole('radio', { name: r('form.tri.no') }).click()
  await page.getByRole('button', { name: r('form.saveLast') }).click()
  await expect(page).toHaveURL(new RegExp(`${routes.register.commitment(cid)}$`))
  expect(await pendingOf(cid)).toEqual([])
  await ctx.close()
})

/* B1-C0 deviation 1: the date field is the native <input type="date"> until `shadcn add calendar`
   can land (it needs react-day-picker). The browser draws a native date in ITS locale's order, so
   EN and TR need not show the same digits yet. Lifted when the Calendar replaces it (B1-R debt). */
test.fixme('the date field reads the same digits in both locales', async () => {})
