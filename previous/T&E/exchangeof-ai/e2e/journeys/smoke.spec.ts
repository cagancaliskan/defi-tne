/* The cross-area smoke sweep (P6 build item 3): every route in e2e/routes.ts, in both
   locales, as every seat allowed to open it and a representative of every seat that must be
   refused.

   For each route, in the project's locale:

     ALLOWED (every allowed role with a seeded seat, over HTTP, on a verified live session):
       200, no `[object Object]`. A refusal rendered INSIDE an allowed area is a legitimate
       REF state (a finance seat on a write form), so it is recorded as an annotation, not a
       failure.
     IN THE BROWSER (the first allowed seat): no console error; no untranslated message key
       (`register.foo.bar` as text); no bare number outside the figure family
       (e2e/fixtures/figures.ts); amber only on transacted figures; every quiet figure's
       provenance present in its popover and absent from its row; every table column's
       provenance in its header and every cell's in its title; direction colour only on
       deltas; every state chip filled and inked by its group's tokens and never framed, on
       both grounds (23 Sep 2026, ADR-0010 §7, §0); no relative date without its absolute;
       and the page renders the SAME figure strings in /en and /tr (PRD §2.11). `main` and
       every open dialog are read alike — a Radix sheet portals outside `main` (22 Sep 2026).
     A CSV HANDLER (`spec.handler === 'csv'`, e2e/routes.ts HANDLERS): the allowed half is a
       200 whose content-type starts `text/csv`; there is no page to open, so the browser
       half is skipped; the refused half runs as for a page, reading the refusal from the
       status line and the body's reason code instead of a rendered `role=alert`.
     A RETIRED KEY (`spec.retired`, e2e/routes.ts — a key whose path now answers 308, until
       its page is deleted): both halves follow the redirect, so every check above reads the
       destination, and the browser must have landed exactly on `retired.to`. The refused
       half proves the destination still refuses the same seats — e2e/routes.ts will not
       emit a retired key whose destination admits different ones (plan §2.1).
     REFUSED (en project only — a refusal and its audit row do not depend on the interface
       language): one seat per refused role group; the REF state (a `role=alert` carrying a
       reason code) AND an `ops.audit_event` row written by that seat for the attempt. An index
       route opened by a staff seat must write `barrier_crossing_attempt` (GOV3).

   Every check is soft: one route reports every broken check at once, and the next route
   still runs. Outside-the-locale routes (the report link, the APIs) run once, in `en`. */
import { expect, request, test, type APIRequestContext } from '@playwright/test'

import { id } from '../../db/seed/ids'
import { seedReportToken } from '../../lib/report/token'
import type { Role } from '../../lib/auth/roles'
import { rmSync } from 'node:fs'
import { join } from 'node:path'

import { AUTH_DIR, baseURL, hasSession, storageStateFor } from '../fixtures/auth'
import { auditHighWater, readDb } from '../fixtures/db'
import {
  bareDigits,
  expectAmberOnlyOnTransacted,
  expectColumnProvenance,
  expectDirectionalOnlyOnDelta,
  expectProvenanceInPopover,
  expectStateGroupsPainted,
  figureStrings,
  messageKeys,
  relativeStrings,
} from '../fixtures/figures'
import { resolvePath } from '../fixtures/params'
import { isolateJourney } from '../fixtures/isolation'
import { ROUTES, seatFor, type RouteSpec } from '../routes'

// Every journey starts on the walkthrough clocks and leaves them there (e2e/fixtures/isolation.ts).
isolateJourney(test)

/** Let the page finish before reading it. `/` renders nothing of its own FOR A SIGNED-IN
 *  SEAT: it redirects to that seat's landing (app/[locale]/page.tsx), and under
 *  app/[locale]/loading.tsx that redirect arrives inside the stream as a client navigation
 *  after `load` — reading the DOM before it lands destroys the execution context
 *  mid-evaluate. Signed out it no longer redirects at all: since 19 Sep 2026 `/` is the
 *  landing page, which is the only address a stranger can be given for this product, so
 *  waiting for it to leave `/` would wait for something that does not happen. Every other
 *  page, and that one: wait for hydration. */
async function settle(page: import('@playwright/test').Page, spec: RouteSpec, signedIn: boolean): Promise<void> {
  if (spec.key === 'home' && signedIn) await page.waitForURL((u) => !/^\/(en|tr)\/?$/.test(u.pathname), { timeout: 15_000 })
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
}

type Locale = 'en' | 'tr'
const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')

const FRAME_REFUSAL = /role="alert"[^>]*>(?:(?!<\/div>)[\s\S])*?<code>([a-z_]+)<\/code>/
/** A route handler's refusal (the export handlers): a 4xx whose body is the reason code,
 *  `new Response('permission_denied', { status: 403 })` — there is no frame to render a
 *  `role=alert` into. */
const HANDLER_REFUSAL = (status: number, body: string) => status >= 400 && status < 500 && /^\s*[a-z_]+\s*$/.test(body)

const contexts = new Map<string, APIRequestContext>()
async function api(email: string | null): Promise<APIRequestContext> {
  const key = email ?? 'anonymous'
  if (!contexts.has(key)) {
    contexts.set(key, await request.newContext({ baseURL: baseURL(), storageState: email ? await storageStateFor(email) : undefined }))
  }
  return contexts.get(key)!
}

/** Forget one seat's session (a reset in another journey removed the row it named). */
function forget(email: string): void {
  contexts.get(email)?.dispose().catch(() => {})
  contexts.delete(email)
  rmSync(join(AUTH_DIR, `${email}.json`), { force: true })
}

/** GET as a seat; a signed-out answer for a seat that should be signed in re-mints once. */
async function getAs(email: string | null, path: string): Promise<{ status: number; html: string; contentType: string }> {
  if (email && !(await hasSession(await api(email)))) forget(email)
  const res = await (await api(email)).get(path)
  return { status: res.status(), html: await res.text(), contentType: res.headers()['content-type'] ?? '' }
}

async function userIdOf(email: string): Promise<string | null> {
  return readDb(async (sql) => (await sql<{ id: string }[]>`SELECT id::text FROM auth."user" WHERE email = ${email}`)[0]?.id ?? null)
}

/** One representative per refused role group: the route's own org type's refused roles, and
 *  one seat from every other org type the route refuses. */
function refusedSeats(spec: RouteSpec): { role: Role; email: string }[] {
  const seen = new Set<string>()
  const groups = new Map<string, { role: Role; email: string }>()
  for (const role of spec.refused) {
    const email = seatFor({ ...spec, scope: undefined }, role)
    if (!email || seen.has(email)) continue
    seen.add(email)
    const group = email.split('@')[1]
    if (!groups.has(group)) groups.set(group, { role, email })
  }
  return [...groups.values()]
}

test.beforeAll(() => {
  contexts.clear()
})

test.afterAll(async () => {
  for (const c of contexts.values()) await c.dispose()
  contexts.clear()
})

test.describe('smoke — every route × seat × locale', () => {
  test.describe.configure({ timeout: 240_000 })

  for (const spec of ROUTES) {
    test(`${spec.key} · ${spec.path}`, async ({ page }, info) => {
      const locale = localeOf(info.project.name)
      test.skip(!!spec.skip, spec.skip)
      test.skip(spec.locale === 'none' && locale !== 'en', 'outside the locale: runs once, in en')

      const resolved = await resolvePath(spec)
      expect(resolved.path, `the walkthrough seed provides :${resolved.missing}`).not.toBeNull()
      if (!resolved.path) return

      // ── outside the locale ────────────────────────────────────────────────────────────
      if (spec.locale === 'none') {
        const isReport = spec.key.startsWith('outside.report')
        const url = isReport ? `${resolved.path}?t=${seedReportToken(id('report_run:northwind:latest'))}` : resolved.path
        const res = await (await api(null)).get(url, { maxRedirects: 0 })
        expect.soft(res.status(), `${url} status`).toBe(spec.expectStatus ?? 200)
        if (isReport) expect.soft(res.headers()['x-robots-tag'] ?? '', 'X-Robots-Tag').toContain('noindex')
        return
      }

      const path = `/${locale}${resolved.path === '/' ? '' : resolved.path}`
      const allowedSeats: { role: Role | 'anyone'; email: string | null }[] =
        spec.allowed === 'anyone'
          ? [{ role: 'anyone', email: null }]
          : spec.allowed.map((role) => ({ role, email: seatFor(spec, role) ?? null })).filter((s) => s.email)
      const unexercised = spec.allowed === 'anyone' ? [] : spec.allowed.filter((r) => !seatFor(spec, r))
      if (unexercised.length) info.annotations.push({ type: 'unexercised', description: `no seeded seat: ${unexercised.join(', ')}` })

      // A CSV handler answers a file, not a page (plan v4.1 §1.2 item 2, 22 Sep 2026).
      const csv = spec.handler === 'csv'

      // ── allowed, over HTTP ────────────────────────────────────────────────────────────
      for (const seat of allowedSeats) {
        const { status, html, contentType } = await getAs(seat.email, path)
        expect.soft(status, `${path} as ${seat.role}: status`).toBe(200)
        expect.soft(html.includes('[object Object]'), `${path} as ${seat.role}: [object Object]`).toBe(false)
        if (csv) {
          expect.soft(contentType, `${path} as ${seat.role}: a CSV handler answers text/csv`).toMatch(/^text\/csv/)
          continue
        }
        const ref = FRAME_REFUSAL.exec(html)
        if (ref) info.annotations.push({ type: 'ref-for-allowed-role', description: `${seat.role}: ${ref[1]}` })
      }

      // ── in the browser, as the first allowed seat ─────────────────────────────────────
      // Not for a CSV handler: the browser would download the file, and there is no DOM to read.
      const first = csv ? undefined : allowedSeats[0]
      if (first) {
        const errors: string[] = []
        page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
        page.on('pageerror', (e) => errors.push(e.message))
        if (first.email) await page.context().addCookies((await (await api(first.email)).storageState()).cookies)
        const res = await page.goto(path)
        expect.soft(res?.status(), `${path}: browser status`).toBe(200)
        await settle(page, spec, first.email !== null)
        /* A retired key (e2e/routes.ts, plan §2.1) is swept through its 308: everything below
           reads the DESTINATION. Say which one it must be, with the key's own params resolved
           the same way, so a row pointing at the wrong tab cannot pass by rendering. */
        if (spec.retired) {
          const landing = await resolvePath({ ...spec, path: spec.retired.to })
          const url = new URL(page.url())
          expect.soft(`${url.pathname}${url.search}`, `${path}: the 308 lands on ${spec.retired.to} (${spec.retired.parent})`).toBe(`/${locale}${landing.path}`)
        }
        const main = (await page.locator('main').count()) ? await page.locator('main').first().innerText() : await page.locator('body').innerText()
        // …plus every open dialog: a Radix sheet (`?sheet=`) portals to <body>, outside `main`.
        const dialogs = (await page.locator('[role="dialog"]').allInnerTexts()).join('\n')
        expect.soft(await messageKeys(page), `${path}: untranslated message keys`).toEqual([])
        expect.soft(`${main}\n${dialogs}`.includes('[object Object]'), `${path}: [object Object] in the page`).toBe(false)
        expect.soft(await bareDigits(page), `${path}: numbers outside the figure family`).toEqual([])
        await expect.soft(async () => expectAmberOnlyOnTransacted(page, path)).toPass({ timeout: 1_000 })
        // Provenance moved into a popover on 19 Sep 2026 (CLAUDE.md rule 1). Every quiet
        // figure must still carry all of it — in a named trigger's panel, in the DOM, and
        // never back in the row. Soft and retried like the amber check beside it: a figure
        // rendered by a streamed segment is not late, it is just not here yet.
        await expect.soft(async () => expectProvenanceInPopover(page, path)).toPass({ timeout: 1_000 })
        // 22 Sep 2026 (plan v4.1 §3.3, §3.1, ui-rules §3), soft and retried for the same
        // reason: a table's provenance is one popover per column plus a title per cell;
        // --up/--down paint deltas and nothing else, and --flat is never amber; a relative
        // date always has its absolute behind it (<time datetime> or a stamp title).
        await expect.soft(async () => expectColumnProvenance(page, path)).toPass({ timeout: 1_000 })
        await expect.soft(async () => expectDirectionalOnlyOnDelta(page, path)).toPass({ timeout: 1_000 })
        /* 23 Sep 2026 (ADR-0010 §7, §0): a state chip is filled and inked by its own group's
           tokens, and has no coloured edge. A static test sees the class names; only the
           browser knows whether `var(--state-…)` resolves, since a misspelt one computes to
           transparent and the chip goes grey without an error. Read first on the ground the
           page opened on. For a signed-in seat that is dark (no theme cookie → dark,
           lib/theme.ts); for a stranger it is the system ground since 14 Oct 2026 (light under
           Playwright), so without a second read one palette would never be checked in a browser. Then, if the page has a chip, the other ground is read too. It is flipped
           the way components/theme-switch.tsx flips it, on <html data-theme>, and no cookie is
           written, so the flip ends with this document. The Badge animates its colours
           (`transition-all`), so the flipped read is retried like the rest, then the ground is
           put back. */
        await expect.soft(async () => expectStateGroupsPainted(page, path)).toPass({ timeout: 1_000 })
        if (await page.locator('[data-state-group], [data-state-chip]').count()) {
          const ground = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
          const flipped = ground === 'dark' ? 'light' : 'dark'
          await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), flipped)
          await expect.soft(async () => expectStateGroupsPainted(page, `${path} (${flipped})`)).toPass({ timeout: 1_000 })
          await page.evaluate((g) => (g === null ? document.documentElement.removeAttribute('data-theme') : document.documentElement.setAttribute('data-theme', g)), ground)
        }
        await expect.soft(async () => expect(await relativeStrings(page), `${path}: a relative date outside <time datetime>`).toEqual([])).toPass({ timeout: 1_000 })
        expect.soft(errors.filter((e) => !/favicon/.test(e)), `${path}: console errors`).toEqual([])

        const here = await figureStrings(page)
        const other = locale === 'en' ? 'tr' : 'en'
        await page.goto(`/${other}${resolved.path === '/' ? '' : resolved.path}`)
        await settle(page, spec, first.email !== null)
        expect.soft(await figureStrings(page), `${path}: the same figure strings in /${other}`).toEqual(here)
      }

      // ── refused (en only) ─────────────────────────────────────────────────────────────
      if (locale !== 'en') return
      for (const seat of refusedSeats(spec)) {
        const mark = await auditHighWater()
        const { status, html } = await getAs(seat.email, path)
        expect.soft(status, `${path} refused to ${seat.role}: not a 5xx`).toBeLessThan(500)
        if (csv) expect.soft(HANDLER_REFUSAL(status, html), `${path} refused to ${seat.role}: a 4xx carrying the reason code (a handler has no frame)`).toBe(true)
        else expect.soft(FRAME_REFUSAL.test(html), `${path} refused to ${seat.role}: the REF state (role=alert with a reason code)`).toBe(true)
        const actor = await userIdOf(seat.email)
        const rows = await readDb((sql) => sql<{ action: string }[]>`
          SELECT action FROM ops.audit_event WHERE id > ${mark} AND actor_user_id = ${actor}::uuid`)
        expect.soft(rows.length, `${path} refused to ${seat.role}: an audit_event row for the attempt`).toBeGreaterThan(0)
        if (spec.area === 'index' && seat.email.endsWith('@te-staff.example')) {
          expect.soft(rows.map((r) => r.action), `${path} refused to ${seat.role}: barrier_crossing_attempt (GOV3)`).toContain('barrier_crossing_attempt')
        }
      }
    })
  }
})
