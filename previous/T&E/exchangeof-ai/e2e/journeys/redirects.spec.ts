/* THE RETIRED PATHS STILL ANSWER (22 Sep 2026, plan §2.1 and §2.4).

   The customer workspaces absorb ~30 pages into `/market` and five register pages, and the
   founder's condition for deleting a page was that its URL keeps working: a bookmark, an
   emailed link, an audit row that quotes a path. `RETIRED` in lib/routes.ts lists every one,
   next.config.ts serves them as 308s, and this file holds the two to each other — row by
   row, in the project's locale, signed out (a redirect runs before the proxy and before any
   session is read, so a signed-out request is the honest one).

   What it asserts, per row:
     · `/<locale><from>` answers 308, not 301/302/307 — `permanent: true`, and a 308 keeps
       the method by HTTP (what that does to a form's POST is recorded, not assumed, by the
       POST cases that land with the form paths);
     · `location` is exactly `/<locale><to>`, query included — the locale survives the hop;
     · the request's own query passes through AFTER the destination's, and on a collision the
       destination's value is the only one (Next merges the request query under the
       destination's; a doubled `?tab=` would reach the page as an array).

   Live since phase M1 (22 Sep 2026), which landed the first two rows — the listing wizard
   and the document record; every later row is checked with no edit here. The named
   passthrough cases below are the plan's own (§2.4): a real wizard URL, mid-draft, survives
   the hop with its whole query, and so does a filtered listings bookmark.

   M3 (23 Sep 2026) landed the market's rows — the first whose destinations carry a query —
   and with them the plan's other three cases:
     · signed in, a seat that had the old page follows every row and lands on a page that
       renders: its own `main h1`, and no refusal (a ticket's in-place refusal excepted —
       `instrument_not_rfq` on a desk instrument is a live ticket state, not a failed landing);
     · a seat the old page refused (a Finance seat — Anadolu Enerji's — at /market/listings) still meets
       `permission_denied` — at the NEW address — and the attempt writes exactly one audit
       row: the redirect neither opens a door nor loses the record of a closed one;
     · a POST to each retired FORM path answers 308 (method and body kept, by HTTP) to the
       destination, and following it is recorded, not assumed.

   WAVE 2 (W2-L3, 25 Sep 2026; BUILD-SPEC §3.3, §3.7). Every market row's `to` names the Market
   by role's own URL, so no link redirects twice (lib/routes.ts RETIRED; tests/unit/lib/
   routes.test.ts holds "one hop"). The workspace's own pre-Wave-2 QUERY shapes — `?tab=`,
   `?side=`, `?sel=`, `?ticket=`, `?commitment=`, `?region=` — answer too, per seat, through
   `legacyMarketHref` (lib/queries/market/workspace.ts) after the gate: the last describe below
   holds every row of the spec's table for a buyer, a signing officer and an owner without a
   grant. `/market` has a loading.tsx, so that redirect may reach the browser as a streamed
   one rather than an HTTP 308 — the assertion is where the reader LANDS, and the status is
   recorded on the report. The `[data-ticket]` exception is gone with the ticket.

   THE ORDER OF THE MERGED QUERY, measured rather than supposed (next 16.3.5,
   shared/lib/router/utils/prepare-destination.js): Next builds the location's query as
   `{ ...request, ...destination }`. So the request's own keys come FIRST, in their order,
   a colliding key keeps the request's position with the destination's value, and the
   destination's other keys follow. Until M3 no destination had a query, so an assertion that
   put the request's keys after the destination's had never been able to fail; `merged()`
   below states the rule once.

   BATCH 1 (B1-R, 26 Sep 2026; BUILD-SPEC-W3-7 §3.7, §3.8, V27). Thirty-one more rows: ten
   register pages Wave 3 retired into Commitments, Spend and Reports; every settings, onboarding
   and setup page Wave 4 retired into /settings sections; and three DOWNLOADS — the register's
   two CSVs, now beside Commitments, and the audit chain's, now under Settings. A download row is
   not followed by the page test (there is no page, and no h1): it is held by its own test, a 308
   to the exact location, then `text/csv` for a seat that exports and a bare reason code for one
   that does not. The verify row carries a commitment id; the signed-in walk follows it with a
   real one, so the record it lands on exists.

   BATCH 2 (W6-R, 26 Sep 2026; w6-staff-merges.md §3, §9.2; BUILD-SPEC-W3-7 §4.3, V13). The 54
   staff rows — W5's seven records (four re-pointed at Transfers and the member file) and W6's 47
   pages. The signed-in walk follows each as the staff seat of its destination's area: the desk,
   except the `/admin/rules` row, which ops_admin follows (the seat that acts there); compliance;
   ops_admin; the index administrator; the Azure authority. A row with an unconstrained segment
   (`/desk/providers/:p`, `/index/publications/:series/:date`) is probed with `probe-<name>` and
   lands on its sheet's one not-found sentence — 200, an h1, no refusal. `/desk/consents/new` is
   a retired form path. And a second refused seat: the desk, which has no Compliance area (F6),
   meets `permission_denied` at Records › Halts with exactly one audit row. */
import { expect, request as playwright, test } from '@playwright/test'

import { WALKTHROUGH } from '../../db/seed/scenario'
import { baseURL, storageStateFor } from '../fixtures/auth'
import { auditHighWater, readDb } from '../fixtures/db'
import { isolateJourney } from '../fixtures/isolation'
import { id } from '../../db/seed/ids'
import { areaOf, RETIRED, routes, withQuery } from '../../lib/routes'

/* This spec writes nothing, but the invariant is the invariant: every journey restores the
   walkthrough clocks around itself (tests/perimeter/journey-isolation.test.ts). */
isolateJourney(test)

type Locale = 'en' | 'tr'
const localeOf = (name: string): Locale => (name === 'tr' ? 'tr' : 'en')

/** A `location` header as a locale-prefixed path + query, whether Next sent it relative or
 *  absolute. Only the origin is dropped; everything the assertion is about stays. */
function pathOf(location: string): string {
  const u = new URL(location, 'http://redirect.invalid')
  return `${u.pathname}${u.search}`
}

/* A row's `from` is a path-to-regexp PATTERN, not a URL: `/market/listings/:id([0-9a-f-]{36})`,
   `/settings/:section(org|members|…)`. Requesting it literally would 404 and prove nothing,
   so each row is expanded into concrete requests — every alternative of an alternation, a
   fixed uuid for the uuid class — and the same values are put into `to`. A constraint this
   does not recognise throws, so a new shape of row cannot pass by being skipped. */
const SAMPLE_UUID = '00000000-0000-4000-8000-000000000001'
const PARAM = /:([A-Za-z_]\w*)(?:\(([^)]*)\))?/g

function valuesFor(name: string, constraint: string | undefined, from: string): string[] {
  if (constraint === undefined) return [`probe-${name}`]
  if (/^[\w-]+(?:\|[\w-]+)*$/.test(constraint)) return constraint.split('|')
  if (constraint === '[0-9a-f-]{36}') return [SAMPLE_UUID]
  // W3 (A3 §3.3): the weekly summary's week, a Monday the seed carries a summary for.
  if (constraint === '\\d{4}-\\d{2}-\\d{2}') return ['2026-08-31']
  throw new Error(`redirects.spec: ${from} constrains :${name} as (${constraint}) — teach valuesFor() a sample for it`)
}

function cases(from: string, to: string): { from: string; to: string }[] {
  let out = [{ from, to }]
  for (const m of from.matchAll(PARAM)) {
    const [whole, name, constraint] = m
    out = out.flatMap((c) =>
      valuesFor(name, constraint, from).map((v) => ({
        from: c.from.replace(whole, v),
        to: c.to.replace(new RegExp(`:${name}(?![A-Za-z0-9_])`), v),
      })),
    )
  }
  return out
}

const CASES = RETIRED.flatMap((r) => cases(r.from, r.to))

/* The plan's named passthrough cases (§2.4): a URL someone actually has, not a probe key.
   A seller mid-draft holds `/market/listings/new?step=slice&listing=<uuid>`; the 308 must put
   them on the same step of the same draft at the new address. A seller who bookmarked their
   listed offers holds `/market/listings?state=listed`; the filter arrives beside the tab it
   now lands on (the workspace ignores a key it does not read — it never 404s on one). Keyed
   by the row's `from`, which must still be in RETIRED — a case whose row is gone fails
   rather than going quiet. */
const PASSTHROUGH: { from: string; query: Record<string, string> }[] = [
  { from: '/market/listings/new', query: { step: 'slice', listing: SAMPLE_UUID } },
  { from: '/market/listings', query: { state: 'listed' } },
]

/* The retired FORM paths (plan §2.4): a page that held a form whose POST a stale tab or a
   cached page might still send. */
const FORM_PATHS = ['/market/listings/new', '/market/rfq/new', '/market/browse', '/desk/consents/new'] as const

/* Who follows a row signed in: a seat that could open the page the row retired. The market's
   rows go to Northwind's Trader — the demo set's market seat that sells AND buys (Round 3 ·
   Stage 3), so it holds every retired page, the listing wizard included (a buyer seat meets the
   wizard's own `permission_denied`, which is the wizard working, not the redirect failing); a
   register or settings row — phases R and S — to the Northwind owner. */
const MARKET_SEAT = WALKTHROUGH.users.northwindTrader
const CUSTOMER_SEAT = WALKTHROUGH.users.northwindOwner
/* W2: `/market/rfq/new` lands on the Ask sheet, which belongs to a seat that asks for prices —
   Anadolu Enerji's Buyer (the demo set; Lakeshore's buyer had the retired request form). */
const ASKING_SEAT = WALKTHROUGH.users.anadoluEnerjiBuyer
/* A seat the retired market pages refused: `finance` holds the register only
   (lib/queries/auth/shell.ts AREAS_BY_ROLE) — Anadolu Enerji's Finance in the demo set. */
const REFUSED_SEAT = 'anadolu-enerji-finance@anadolu-enerji.example'

/* THE STAFF ROWS (W6-R; A6 §9.2): each destination area's seat. */
const STAFF_SEAT: Record<string, string> = {
  desk: WALKTHROUGH.users.desk,
  compliance: WALKTHROUGH.users.compliance,
  admin: WALKTHROUGH.users.opsAdmin,
  index: WALKTHROUGH.users.indexAdmin,
  provider: WALKTHROUGH.users.azureAuthority,
}
/** The desk seat, which has no Compliance area (F6): refused at the halts' new address. */
const STAFF_REFUSED_SEAT = WALKTHROUGH.users.desk

/* THE DOWNLOAD ROWS (V27): a row whose `to` is one of these route handlers answers a file. */
const DOWNLOADS: ReadonlySet<string> = new Set([routes.register.commitmentsExport, routes.register.accountingExport, routes.settings.auditExport])
const isDownload = (to: string) => DOWNLOADS.has(to.split('?')[0]!)
/** A seat that exports (`register.export`) and one that does not (the engineer: the gate's
 *  `coverage-engineer` seat inside Northwind, db/seed/demo-set.ts `COVERAGE_SEATS`). */
const EXPORTING_SEAT = WALKTHROUGH.users.northwindOwner
const NOT_EXPORTING_SEAT = 'coverage-engineer@northwind.example'
/** The verify row's walk opens a commitment that exists (the record 404s on an unknown id). */
const SEEDED_COMMITMENT = id('commitment:northwind:openai-prepaid')
const seeded = (c: { from: string; to: string }) => (c.from.endsWith('/verify') ? { from: c.from.replace(SAMPLE_UUID, SEEDED_COMMITMENT), to: c.to.replace(SAMPLE_UUID, SEEDED_COMMITMENT) } : c)

/** The REF state as smoke.spec.ts reads it: a `role=alert` carrying the reason code. */
const FRAME_REFUSAL = /role="alert"[^>]*>(?:(?!<\/div>)[\s\S])*?<code>([a-z_]+)<\/code>/

/** The query of an internal path as ordered pairs (order is part of the canonical URL). */
function pairs(path: string): [string, string][] {
  return [...new URL(path, 'http://redirect.invalid').searchParams]
}

/** The query a 308 carries: Next's `{ ...request, ...destination }` (see the header) — the
 *  request's keys first, a collision keeping its place with the destination's value, then
 *  the destination's remaining keys. */
function merged(request: [string, string][], destination: [string, string][]): [string, string][] {
  const out = request.map(([k, v]): [string, string] => [k, destination.find(([dk]) => dk === k)?.[1] ?? v])
  for (const [k, v] of destination) if (!out.some(([ok]) => ok === k)) out.push([k, v])
  return out
}

test.describe('retired paths answer 308 to where they now live', () => {
  test.skip(RETIRED.length === 0, 'no retired path yet — the first RETIRED row lands with phase M1')

  test('every row answers 308 with its destination, in this locale', async ({ request }, info) => {
    const l = localeOf(info.project.name)
    for (const { from, to } of CASES) {
      const res = await request.get(`/${l}${from}`, { maxRedirects: 0 })
      expect.soft(res.status(), `${from} status`).toBe(308)
      expect.soft(pathOf(res.headers()['location'] ?? ''), `${from} location`).toBe(`/${l}${to}`)
    }
  })

  test('the request query passes through beside the destination’s, and the destination wins a collision', async ({ request }, info) => {
    const l = localeOf(info.project.name)
    for (const { from, to } of CASES) {
      // A key no destination uses: it must arrive, once, after the destination's own query.
      const probe = await request.get(withQuery(`/${l}${from}`, { probe: 1 }), { maxRedirects: 0 })
      expect.soft(probe.status(), `${from}?probe=1 status`).toBe(308)
      const landed = pathOf(probe.headers()['location'] ?? '')
      expect.soft(landed.split('?')[0], `${from}?probe=1 path`).toBe(`/${l}${to}`.split('?')[0])
      expect.soft(pairs(landed), `${from}?probe=1 query`).toEqual(merged([['probe', '1']], pairs(to)))

      // A key the destination sets: the destination's value is the only one that arrives.
      const own = pairs(to)
      if (!own.length) continue
      const [key, value] = own[0]
      const clash = await request.get(withQuery(`/${l}${from}`, { [key]: 'request-loses' }), { maxRedirects: 0 })
      expect.soft(clash.status(), `${from}?${key}=… status`).toBe(308)
      expect.soft(new URL(pathOf(clash.headers()['location'] ?? ''), 'http://redirect.invalid').searchParams.getAll(key), `${from}?${key}=… — the destination's ${key} wins`).toEqual([value])
    }
  })

  test('a real mid-draft wizard URL keeps its step and its draft across the hop', async ({ request }, info) => {
    const l = localeOf(info.project.name)
    for (const { from, query } of PASSTHROUGH) {
      const row = RETIRED.find((r) => r.from === from)
      expect(row, `${from} is no longer a RETIRED row — move or drop its passthrough case`).toBeDefined()
      if (!row) continue
      const res = await request.get(withQuery(`/${l}${from}`, query), { maxRedirects: 0 })
      expect.soft(res.status(), `${from}?… status`).toBe(308)
      const landed = pathOf(res.headers()['location'] ?? '')
      expect.soft(landed.split('?')[0], `${from}?… path`).toBe(`/${l}${row.to}`.split('?')[0])
      expect.soft(pairs(landed), `${from}?… query`).toEqual(merged(Object.entries(query), pairs(row.to)))
    }
  })

  test('signed in, a seat that had the old page follows every row to a page that renders', async ({ browser }, info) => {
    const l = localeOf(info.project.name)
    const seatOf = (to: string) => {
      if (to.includes('sheet=ask')) return ASKING_SEAT
      const area = areaOf(to)
      if (area === 'market') return MARKET_SEAT
      return area !== null && STAFF_SEAT[area] ? STAFF_SEAT[area]! : CUSTOMER_SEAT
    }
    const pages = CASES.filter((c) => !isDownload(c.to)).map(seeded)
    /* One real page load a row (~1 s on the production build, a staff page with a sheet up to a
       few), and B1-R's and W6-R's rows grew the walk to every page row of RETIRED: the default
       30 s ran out a third of the way through, at whichever row it happened to be on. The budget follows the
       table — 5 s a row plus a context per seat — so a new row never needs this line touched,
       and a row that hangs still fails the test rather than the run. */
    test.setTimeout(pages.length * 5_000 + 60_000)
    for (const seat of [...new Set(pages.map((c) => seatOf(c.to)))]) {
      const ctx = await browser.newContext({ storageState: await storageStateFor(seat, { verify: true }) })
      const page = await ctx.newPage()
      for (const { from, to } of pages.filter((c) => seatOf(c.to) === seat)) {
        const res = await page.goto(`/${l}${from}`)
        await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {})
        expect.soft(res?.status(), `${from} as ${seat}: lands with 200`).toBe(200)
        const at = new URL(page.url())
        expect.soft(`${at.pathname}${at.search}`, `${from} as ${seat}: lands on its destination`).toBe(`/${l}${to}`)
        await expect.soft(page.locator('main h1').first(), `${from} as ${seat}: the landing has its own heading`).toBeVisible()
        const refusals = await page.locator('[role="alert"][data-refusal-code]').evaluateAll((els) => els.map((e) => e.getAttribute('data-refusal-code') ?? ''))
        expect.soft(refusals, `${from} as ${seat}: no refusal on landing`).toEqual([])
      }
      await ctx.close()
    }
  })

  test('a download row answers 308 to its handler, which answers a CSV to a seat that exports and a reason code to one that does not', async ({}, info) => {
    const l = localeOf(info.project.name)
    const rows = CASES.filter((c) => isDownload(c.to))
    expect(rows.map((r) => r.to).sort(), 'the three download rows (V27)').toEqual([...DOWNLOADS].sort())
    for (const [seat, allowed] of [[EXPORTING_SEAT, true], [NOT_EXPORTING_SEAT, false]] as const) {
      const api = await playwright.newContext({ baseURL: baseURL(), storageState: await storageStateFor(seat, { verify: true }) })
      try {
        for (const { from, to } of rows) {
          const hop = await api.get(`/${l}${from}`, { maxRedirects: 0 })
          expect.soft(hop.status(), `${from} as ${seat}: status`).toBe(308)
          expect.soft(pathOf(hop.headers()['location'] ?? ''), `${from} as ${seat}: location`).toBe(`/${l}${to}`)
          const res = await api.get(`/${l}${from}`)
          if (allowed) {
            expect.soft(res.status(), `${from} as ${seat}: the file`).toBe(200)
            expect.soft(res.headers()['content-type'] ?? '', `${from} as ${seat}: a CSV`).toMatch(/^text\/csv/)
          } else {
            expect.soft(res.status(), `${from} as ${seat}: refused`).toBe(403)
            expect.soft((await res.text()).trim(), `${from} as ${seat}: the bare reason code`).toBe('permission_denied')
          }
        }
      } finally {
        await api.dispose()
      }
    }
  })

  test('a seat the old page refused meets permission_denied at the new address, with one audit row', async ({}, info) => {
    const l = localeOf(info.project.name)
    const row = RETIRED.find((r) => r.from === '/market/listings')
    expect(row, '/market/listings is a RETIRED row').toBeDefined()
    if (!row) return
    const api = await playwright.newContext({ baseURL: baseURL(), storageState: await storageStateFor(REFUSED_SEAT, { verify: true }) })
    try {
      const actor = await readDb(async (sql) => (await sql<{ id: string }[]>`SELECT id::text FROM auth."user" WHERE email = ${REFUSED_SEAT}`)[0]?.id ?? null)
      expect(actor, 'the finance seat exists').not.toBeNull()
      const mark = await auditHighWater()
      const res = await api.get(`/${l}${row.from}`)
      expect.soft(res.status(), 'a refusal is a page, not a 5xx').toBeLessThan(500)
      const at = new URL(res.url())
      expect.soft(`${at.pathname}${at.search}`, 'the refusal is met at the new address').toBe(`/${l}${row.to}`)
      expect.soft(FRAME_REFUSAL.exec(await res.text())?.[1], 'the REF state carries permission_denied').toBe('permission_denied')
      const rows = await readDb((sql) => sql<{ action: string }[]>`SELECT action FROM ops.audit_event WHERE id > ${mark} AND actor_user_id = ${actor}::uuid`)
      expect.soft(rows.length, 'the attempt writes exactly one audit row — the 308 neither drops it nor doubles it').toBe(1)
    } finally {
      await api.dispose()
    }
  })

  test('W6: the desk meets permission_denied at Records › Halts (was /compliance/halts), with one audit row', async ({}, info) => {
    const l = localeOf(info.project.name)
    const row = RETIRED.find((r) => r.from === '/compliance/halts')
    expect(row, '/compliance/halts is a RETIRED row').toBeDefined()
    if (!row) return
    const api = await playwright.newContext({ baseURL: baseURL(), storageState: await storageStateFor(STAFF_REFUSED_SEAT, { verify: true }) })
    try {
      const actor = await readDb(async (sql) => (await sql<{ id: string }[]>`SELECT id::text FROM auth."user" WHERE email = ${STAFF_REFUSED_SEAT}`)[0]?.id ?? null)
      expect(actor, 'the desk seat exists').not.toBeNull()
      const mark = await auditHighWater()
      const res = await api.get(`/${l}${row.from}`)
      expect.soft(res.status(), 'a refusal is a page, not a 5xx').toBeLessThan(500)
      const at = new URL(res.url())
      expect.soft(`${at.pathname}${at.search}`, 'the refusal is met at the new address').toBe(`/${l}${row.to}`)
      expect.soft(FRAME_REFUSAL.exec(await res.text())?.[1], 'the REF state carries permission_denied').toBe('permission_denied')
      const rows = await readDb((sql) => sql<{ action: string }[]>`SELECT action FROM ops.audit_event WHERE id > ${mark} AND actor_user_id = ${actor}::uuid`)
      expect.soft(rows.map((r) => r.action), 'exactly one compliance.access_denied row').toEqual(['compliance.access_denied'])
    } finally {
      await api.dispose()
    }
  })

  test('a POST to a retired form path answers 308 to the destination, and following it is recorded', async ({ request }, info) => {
    const l = localeOf(info.project.name)
    for (const from of FORM_PATHS) {
      const row = RETIRED.find((r) => r.from === from)
      expect.soft(row, `${from} is a RETIRED row`).toBeDefined()
      if (!row) continue
      // 308, not 301/302: by HTTP a 308 keeps the method and the body, so a stale form's POST
      // arrives at the destination as a POST — it is not silently turned into a GET.
      const hop = await request.post(`/${l}${from}`, { form: { probe: '1' }, maxRedirects: 0 })
      expect.soft(hop.status(), `POST ${from}: status`).toBe(308)
      expect.soft(pathOf(hop.headers()['location'] ?? ''), `POST ${from}: location`).toBe(`/${l}${row.to}`)
      // …and what the destination does with it: recorded on the report, and never a 5xx.
      const followed = await request.post(`/${l}${from}`, { form: { probe: '1' } })
      const at = new URL(followed.url())
      info.annotations.push({ type: 'post-after-308', description: `POST /${l}${from} → ${at.pathname}${at.search}: ${followed.status()}` })
      expect.soft(followed.status(), `POST ${from}, followed: not a 5xx`).toBeLessThan(500)
    }
  })
})

/* ── the workspace's own pre-Wave-2 query shapes, per seat (BUILD-SPEC §3.3 "Legacy → 308") ── */

const UUID_OFFER = id('listing:northwind:azure-ptu')
const UUID_ANY = '00000000-0000-4000-8000-000000000009'

/** Where each old shape lands, per seat: `buyer` (asks and buys: Anadolu Enerji's Buyer),
 *  `seller` (sells only: Anadolu Enerji's Seller), `reader` (an owner without a grant: Northwind's). The instrument on screen is kept where the target
 *  reads it; openai_gc takes requests, azure_ptu does not (the seed). */
const LEGACY: { query: Record<string, string>; buyer: string; seller: string; reader: string }[] = [
  { query: { tab: 'transfers' }, buyer: '/market', seller: '/market', reader: '/market' },
  { query: { tab: 'transfers', view: 'history' }, buyer: '/market?view=history', seller: '/market?view=history', reader: '/market?view=history' },
  { query: { tab: 'requests', view: 'quote' }, buyer: '/market', seller: '/market', reader: '/market' },
  { query: { side: 'requests', i: 'openai_gc' }, buyer: '/market?i=openai_gc', seller: '/market?i=openai_gc', reader: '/market?i=openai_gc' },
  // W4 (B1-R): every signed text is Settings › Agreements; the documents sheet is retired.
  { query: { tab: 'documents' }, buyer: '/settings?section=agreements', seller: '/settings?section=agreements', reader: '/settings?section=agreements' },
  { query: { sheet: 'documents' }, buyer: '/settings?section=agreements', seller: '/settings?section=agreements', reader: '/settings?section=agreements' },
  { query: { tab: 'money', view: 'invoices' }, buyer: '/market?view=money', seller: '/market?view=money', reader: '/market?view=money' },
  { query: { ticket: 'request', i: 'openai_gc' }, buyer: '/market?i=openai_gc&sheet=ask', seller: '/market?i=openai_gc', reader: '/market?i=openai_gc' },
  { query: { ticket: 'request', i: 'azure_ptu' }, buyer: '/market?i=azure_ptu', seller: '/market?i=azure_ptu', reader: '/market?i=azure_ptu' },
  { query: { sel: UUID_OFFER, ticket: 'lift' }, buyer: `/market?sheet=buy&id=${UUID_OFFER}`, seller: '/market', reader: '/market' },
  { query: { sel: UUID_ANY, ticket: 'quote' }, buyer: `/market?sheet=request&id=${UUID_ANY}`, seller: `/market?sheet=request&id=${UUID_ANY}`, reader: `/market?sheet=request&id=${UUID_ANY}` },
  { query: { ticket: 'list' }, buyer: routes.market.transferNew, seller: routes.market.transferNew, reader: routes.market.transferNew },
  { query: { region: 'mine', view: 'history' }, buyer: '/market?view=history', seller: '/market?view=history', reader: '/market?view=history' },
]

const SEATS = { buyer: WALKTHROUGH.users.anadoluEnerjiBuyer, seller: WALKTHROUGH.users.anadoluEnerjiSigning, reader: WALKTHROUGH.users.northwindOwner } as const

test.describe('the Market’s pre-Wave-2 query shapes land where they meant, per seat', () => {
  for (const seat of Object.keys(SEATS) as (keyof typeof SEATS)[]) {
    test(`as the ${seat} seat`, async ({ browser }, info) => {
      const l = localeOf(info.project.name)
      const ctx = await browser.newContext({ storageState: await storageStateFor(SEATS[seat], { verify: true }) })
      const page = await ctx.newPage()
      try {
        for (const row of LEGACY) {
          const from = withQuery(`/${l}${routes.market.root}`, row.query)
          const res = await page.goto(from)
          await page.waitForURL((u) => !['tab', 'side', 'sel', 'ticket', 'commitment', 'region'].some((k) => u.searchParams.has(k)) && u.searchParams.get('sheet') !== 'documents', { timeout: 15_000 }).catch(() => {})
          const at = new URL(page.url())
          info.annotations.push({ type: 'legacy-market', description: `${seat} ${from} → ${at.pathname}${at.search} (${res?.status()})` })
          expect.soft(`${at.pathname}${at.search}`, `${from} as ${seat}`).toBe(`/${l}${row[seat]}`)
          expect.soft(res?.status() ?? 0, `${from} as ${seat}: never a 5xx`).toBeLessThan(500)
        }
      } finally {
        await ctx.close()
      }
    })
  }

  test('a refused seat is refused at /market before any old parameter is read', async ({ browser }, info) => {
    const l = localeOf(info.project.name)
    const ctx = await browser.newContext({ storageState: await storageStateFor(REFUSED_SEAT, { verify: true }) })
    const page = await ctx.newPage()
    try {
      await page.goto(withQuery(`/${l}${routes.market.root}`, { sel: UUID_OFFER, ticket: 'lift' }))
      const at = new URL(page.url())
      // No hop: the gate answers first, at the address the reader typed.
      expect.soft(at.searchParams.get('sel')).toBe(UUID_OFFER)
      await expect.soft(page.locator('[role="alert"][data-refusal-code="permission_denied"]').first()).toBeVisible()
    } finally {
      await ctx.close()
    }
  })
})
