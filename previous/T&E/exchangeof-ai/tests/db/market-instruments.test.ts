/* The Market workspace's instrument reads (plan v4.1 §1.1, §4.1; migration 0042;
   lib/queries/market-buyer/instruments.ts).

   Two clones of the migrated template:

     WORLDS  two complete, unrelated worlds (seller, buyer, rule, listing, an executed slice
             each — world B's in TRY), refreshed by ops.refresh_all(). Asserts the view is a
             REFERENCE relation in fact: every app_tenant session — either world's seller or
             buyer, or no tenant at all — reads the same rows, counts only, with the currency
             grain summed away; the matview behind it stays 42501; the view is owner-run
             (no security_invoker), and the refresh stamps every relation it materialised.
     SEED    the real seed (`scripts/seed.ts`, default scenario) in a child process, with the
             application modules pointed at this clone. Before the seed: weeklyActivity is
             empty and "not yet refreshed". After it: six instrument cards, one posted offer
             (Northwind's Azure PTU — Round 3's demo set, ADR-0015), bedrock_pt refused in
             writing; Northwind's own activity; the chart's points (none: the demo set
             executes no transfer) and stamp.

   W2-L3 (25 Sep 2026): `blotterCounts` is gone with the tab labels it counted; the one
   predicate is held between `readMarketRows`, `readTransfers`, `myActivityByInstrument` and
   the SQL written out below.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed
   before they are imported (dynamic imports in beforeAll), as in tests/db/fee-visibility. The
   seed runs in a child process for the same reason tests/perimeter/seed-idempotent does. */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { testDatabase, type Sql } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, type TenantRow } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'
import type { TenantContext } from '@/lib/auth/session'

const worlds = testDatabase('market_weekly_worlds')
const seeded = testDatabase('market_instruments_seed')
/** testDatabase numbers clones per file in declaration order. */
const SEED_CLONE = `${CLONE_PREFIX}market_instruments_seed_2`

const EPOCH = '2026-09-14T09:00:00.000Z'

async function stateOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'no-sqlstate'
  }
}

/* ── WORLDS ───────────────────────────────────────────────────────────────────────────── */

type World = { seller: TenantRow; buyer: TenantRow }
let A: World
let B: World

async function executedSlice(db: typeof worlds, currency: 'USD' | 'TRY', executedAt: string): Promise<World> {
  const tr = currency === 'TRY' ? ({ jurisdiction: 'TR', taxResidency: 'TR' } as const) : {}
  const seller = await makeTenant(db, { kybTier: 'T2', ...tr })
  const buyer = await makeTenant(db, { kybTier: 'T2', ...tr })
  const rule = await makeInstrumentRule(db)
  const listing = await makeListing(db, seller.id, await makeCommitment(db, seller.id), rule, {
    state: 'listed',
    settlementCurrency: currency,
    ...(currency === 'TRY' ? { jurisdictionPair: 'TR-TR', book: 'try_domestic' } : {}),
  })
  const slice = await makeSlice(db, listing, seller.id, buyer.id, { state: 'executed' })
  await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    await tx`UPDATE market.slice SET executed_at = ${executedAt}::timestamptz WHERE id = ${slice}`
  })
  return { seller, buyer }
}

async function refreshAt(sql: Sql, iso: string): Promise<void> {
  await sql.begin(async (tx) => {
    await tx`SELECT set_config('app.now', ${iso}, true)`
    await tx`SELECT ops.refresh_all()`
  })
}

type Row = { week_start: string; provider: string; slices_executed: number | null }
const readView = (tenantId: string | null) =>
  worlds.as('app_tenant', { tenantId }, (tx) =>
    tx<Row[]>`SELECT to_char(week_start, 'YYYY-MM-DD') AS week_start, provider::text AS provider, slices_executed
                FROM market.v_weekly_activity ORDER BY 1, 2`,
  )

describe('market.v_weekly_activity (0042) — a reference relation, counts only', () => {
  beforeAll(async () => {
    A = await executedSlice(worlds, 'USD', '2026-09-08T10:00:00Z')
    B = await executedSlice(worlds, 'TRY', '2026-09-09T15:00:00Z')
    // A second world-A slice a week earlier, so the view has more than one week.
    await executedSlice(worlds, 'USD', '2026-09-01T10:00:00Z')
  }, 120_000)

  it('is empty, and so is the stamp, until the refresh runs', async () => {
    expect(await readView(A.seller.id)).toEqual([])
    const stamps = await worlds.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.matview_refresh`
    expect(stamps[0].n).toBe(0)
  })

  it('reads identically as every tenant and as no tenant, with the currency grain summed away', async () => {
    await refreshAt(worlds.migrator, EPOCH)
    // SECURITY-R1 SEC-021 (0045): a week × provider count prints only with ≥ 5 distinct sellers
    // and none above 30 %. These weeks have one or two sellers, so the count is withheld — the
    // rows are there, the number is not, for every reader alike.
    const expected: Row[] = [
      { week_start: '2026-08-31', provider: 'azure_foundry', slices_executed: null },
      { week_start: '2026-09-07', provider: 'azure_foundry', slices_executed: null },
    ]
    for (const t of [A.seller.id, A.buyer.id, B.seller.id, B.buyer.id, null]) {
      expect(await readView(t), `as tenant ${t}`).toEqual(expected)
    }
    // …while the matview behind it holds the USD and the TRY row of that week apart.
    const grain = await worlds.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM market.mv_weekly_dashboard WHERE week_start = '2026-09-07'`
    expect(grain[0].n).toBe(2)
  })

  it('exposes exactly week, provider and a count — no face value, currency, party or tenant', async () => {
    const cols = await worlds.migrator<{ column_name: string; data_type: string }[]>`
      SELECT column_name, data_type FROM information_schema.columns
       WHERE table_schema = 'market' AND table_name = 'v_weekly_activity' ORDER BY ordinal_position`
    expect(cols.map((c) => c.column_name)).toEqual(['week_start', 'provider', 'slices_executed'])
    expect(cols.find((c) => c.column_name === 'slices_executed')?.data_type).toBe('integer')
  })

  it('keeps the matview behind it closed to app_tenant (42501)', async () => {
    const code = await stateOf(worlds.as('app_tenant', { tenantId: A.seller.id }, (tx) => tx`SELECT 1 FROM market.mv_weekly_dashboard LIMIT 1`))
    expect(code).toBe('42501')
  })

  it('runs as its owner — no security_invoker in reloptions — and is owned by the migrator', async () => {
    const [v] = await worlds.migrator<{ reloptions: string[] | null; owner: string; relkind: string }[]>`
      SELECT c.reloptions, c.relowner::regrole::text AS owner, c.relkind::text AS relkind
        FROM pg_class c WHERE c.oid = 'market.v_weekly_activity'::regclass`
    expect(v.relkind).toBe('v')
    expect((v.reloptions ?? []).some((o) => o.startsWith('security_invoker'))).toBe(false)
    expect(v.owner).toBe('app_migrator')
  })

  it('grants the view and the stamp to app_tenant, app_staff and app_regulator — SELECT only, and nothing to app_index', async () => {
    const [g] = await worlds.migrator<Record<string, boolean>[]>`
      SELECT has_table_privilege('app_tenant', 'market.v_weekly_activity', 'SELECT') AS t_view,
             has_table_privilege('app_staff', 'market.v_weekly_activity', 'SELECT') AS s_view,
             has_table_privilege('app_regulator', 'market.v_weekly_activity', 'SELECT') AS r_view,
             has_table_privilege('app_index', 'market.v_weekly_activity', 'SELECT') AS i_view,
             has_table_privilege('app_tenant', 'ops.matview_refresh', 'SELECT') AS t_stamp,
             has_table_privilege('app_staff', 'ops.matview_refresh', 'SELECT') AS s_stamp,
             has_table_privilege('app_regulator', 'ops.matview_refresh', 'SELECT') AS r_stamp,
             has_table_privilege('app_index', 'ops.matview_refresh', 'SELECT') AS i_stamp,
             has_table_privilege('app_tenant', 'ops.matview_refresh', 'INSERT, UPDATE, DELETE, TRUNCATE') AS t_write,
             has_table_privilege('app_staff', 'ops.matview_refresh', 'INSERT, UPDATE, DELETE, TRUNCATE') AS s_write`
    expect(g).toEqual({ t_view: true, s_view: true, r_view: true, i_view: false, t_stamp: true, s_stamp: true, r_stamp: true, i_stamp: false, t_write: false, s_write: false })
    const write = await stateOf(worlds.as('app_tenant', { tenantId: A.seller.id }, (tx) =>
      tx`INSERT INTO ops.matview_refresh (relation, refreshed_at) VALUES ('market.v_weekly_activity', now())`))
    expect(write).toBe('42501')
  })

  it('stamps every relation the refresh materialised, and the view it backs, at ops.now()', async () => {
    const stamps = await worlds.as('app_tenant', { tenantId: B.buyer.id }, (tx) =>
      tx<{ relation: string; at: string }[]>`
        SELECT relation, to_char(refreshed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS at
          FROM ops.matview_refresh ORDER BY relation`)
    // 0043 (plan v4.2 §9.3, the DATA lane) adds the money chart's matview and its tenant view
    // to the same refresh and the same stamp table — ten relations, not eight.
    expect(stamps.map((s) => s.relation)).toEqual([
      'desk.mv_pipeline',
      'market.mv_market_five',
      'market.mv_weekly_dashboard',
      'market.mv_weekly_value',
      'market.v_weekly_activity',
      'market.v_weekly_value',
      'register.mv_committed_position',
      'register.mv_consumption_path',
      'register.mv_effective_price',
      'register.mv_stranding',
    ])
    expect(new Set(stamps.map((s) => s.at))).toEqual(new Set([EPOCH]))
    // A later refresh moves every stamp; it never adds a second row.
    await refreshAt(worlds.migrator, '2026-09-15T09:00:00.000Z')
    const after = await worlds.migrator<{ n: number; at: string }[]>`
      SELECT count(*)::int AS n, to_char(min(refreshed_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS at FROM ops.matview_refresh`
    expect(after[0]).toEqual({ n: 10, at: '2026-09-15' })
  })
})

/* ── SEED ─────────────────────────────────────────────────────────────────────────────── */

type Mod = {
  instruments: typeof import('@/lib/queries/market-buyer/instruments')
  sql: typeof import('@/lib/queries/market-buyer/sql')
  blotter: typeof import('@/lib/queries/market/blotter')
}
let m: Mod

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${SEED_CLONE}`
  return u.toString()
}

function superuserOnClone(): string {
  if (process.env.DATABASE_SUPERUSER_URL) return onClone(process.env.DATABASE_SUPERUSER_URL)
  const u = new URL(process.env.DATABASE_MIGRATOR_URL as string)
  u.username = 'postgres'
  u.password = 'postgres'
  u.pathname = `/${SEED_CLONE}`
  return u.toString()
}

let northwind: string
let ctx: TenantContext
let before: Awaited<ReturnType<Mod['instruments']['weeklyActivity']>>

describe('the workspace queries on the seed', () => {
  beforeAll(async () => {
    const env = {
      DATABASE_URL: onClone(process.env.DATABASE_URL),
      DATABASE_MIGRATOR_URL: onClone(process.env.DATABASE_MIGRATOR_URL),
      DATABASE_AUTH_URL: onClone(process.env.DATABASE_AUTH_URL),
      DATABASE_SUPERUSER_URL: superuserOnClone(),
    }
    Object.assign(process.env, env)
    m = {
      instruments: await import('@/lib/queries/market-buyer/instruments'),
      sql: await import('@/lib/queries/market-buyer/sql'),
      blotter: await import('@/lib/queries/market/blotter'),
    }

    // Before the seed: a fresh database has no stamp and no rows — "not yet refreshed".
    const nobody: TenantContext = { tenantId: '00000000-0000-4000-8000-000000000001', orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role: 'buyer_officer', kybTier: 'T2', userId: '00000000-0000-4000-8000-000000000002' }
    before = await m.instruments.weeklyActivity(nobody, 'azure_foundry', 12)

    execFileSync('pnpm', ['exec', 'tsx', join('scripts', 'seed.ts')], {
      cwd: join(__dirname, '..', '..'),
      encoding: 'utf8',
      timeout: 600_000,
      env: { ...process.env, ...env },
    })

    // Northwind's seat that sells. Round 3 (db/seed/demo-set.ts) has no `signing_officer` there:
    // the signer became a Trader (`northwind-trader`), who sells and buys from one seat.
    const [nw] = await seeded.migrator<{ id: string; user_id: string }[]>`
      SELECT t.id::text AS id, m.user_id::text AS user_id
        FROM core.tenant t JOIN auth.member m ON m.organization_id = t.id
       WHERE t.slug = 'northwind' AND m.role = 'trader'`
    expect(nw, "the seed's Northwind has a Trader").toBeDefined()
    northwind = nw.id
    ctx = { tenantId: northwind, orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 3, role: 'trader', kybTier: 'T2', userId: nw.user_id }
  }, 600_000)

  it('reports a fresh database as not yet refreshed, with no points — never a made-up date', () => {
    expect(before).toEqual({ provider: 'azure_foundry', points: [], refreshedAt: null })
  })

  it("instrumentBoard: six cards in force, Northwind's Azure PTU the one posted offer, bedrock_pt refused in writing", async () => {
    const cards = await m.sql.asMarketReader((tx) => m.instruments.instrumentBoard(tx, EPOCH))
    expect(cards.map((c) => c.instrument)).toEqual(['anthropic_pt', 'azure_ptu', 'bedrock_pt', 'neocloud_top', 'openai_gc', 'vertex_gsu'])
    // Round 3 · Stage 5 (ADR-0015): azure_ptu is posted, so the demo set's listed Northwind offer
    // (db/seed/market-seller.ts) is the seed's one posted offer; Anadolu Enerji's is not listed.
    const offers = await seeded.migrator<{ tenant: string; by: string | null }[]>`
      SELECT l.tenant_id::text AS tenant, to_char(l.transfer_by, 'YYYY-MM-DD') AS by
        FROM market.listing l JOIN market.instrument_rule ir ON ir.id = l.instrument_rule_id
       WHERE l.state = 'listed' AND ir.price_mode = 'posted' AND l.units_available > 0`
    expect(offers.map((o) => o.tenant), 'one posted offer, Northwind\'s').toEqual([northwind])
    for (const c of cards) {
      expect(c.observedAt, c.instrument).toBe(EPOCH)
      expect({ postedOpen: c.postedOpen, soonestTransferBy: c.soonestTransferBy }, c.instrument).toEqual(
        c.instrument === 'azure_ptu' ? { postedOpen: 1, soonestTransferBy: offers[0].by } : { postedOpen: 0, soonestTransferBy: null },
      )
    }
    expect(cards.filter((c) => c.status === 'refused_in_writing').map((c) => c.instrument)).toEqual(['bedrock_pt'])
    expect(cards.find((c) => c.instrument === 'openai_gc')).toMatchObject({ provider: 'openai', region: 'us-east', priceMode: 'rfq', unit: 'USD' })
  })

  it("instrumentBoard counts exactly listBrowse's posted book once a posted offer exists", async () => {
    const browse = await import('@/lib/queries/market-buyer/browse')
    await seeded.migrator.begin(async (tx) => {
      await tx`SELECT set_config('app.env', 'dev', true)`
      const [rule] = await tx<{ id: string }[]>`SELECT id::text FROM market.instrument_rule WHERE instrument = 'openai_gc'`
      await tx`UPDATE market.instrument_rule SET price_mode = 'posted' WHERE id = ${rule.id}::uuid`
    })
    try {
      // listBrowse reads for a reader (Wave 0 G2: it redacts a billing row for a reader
      // without the confidentiality agreement); the redaction nulls figures, never rows.
      const [cards, rows] = await m.sql.asMarketReader(async (tx) => [await m.instruments.instrumentBoard(tx, EPOCH), await browse.listBrowse(tx, EPOCH, { tenantId: northwind })] as const)
      const byInstrument = new Map<string, number>()
      for (const r of rows) byInstrument.set(r.instrument, (byInstrument.get(r.instrument) ?? 0) + 1)
      for (const c of cards) expect(c.postedOpen, c.instrument).toBe(byInstrument.get(c.instrument) ?? 0)
      // listBrowse keys on the rule's CURRENT mode (browse.ts); every row it returns names the
      // mode the listing was listed under, which is what bidLift refuses on.
      for (const r of rows) expect(['desk', 'rfq', 'posted']).toContain(r.priceModeAtListing)
    } finally {
      await seeded.migrator`UPDATE market.instrument_rule SET price_mode = 'rfq' WHERE instrument = 'openai_gc'`
    }
  })

  /* The one predicate for "open" (plan v4.2 §9.2, workspace-types.ts), written out here in
     SQL independently of the module: an offer is an open-state listing with no slice that has
     not exited; a slice is open when it has neither exited nor finished (settled, printed); a
     request is open while `open` and before its quote deadline. Changed 23 Sep 2026: until
     then myActivityByInstrument counted a listing AND its live slice (the listing twice, for a
     divisible listing still `listed`), and neither counter excluded a request past its
     deadline that the closing job had not reached — so the cards' "Yours", the tab label and
     the tab's Open rows could disagree on the seed. */
  const OPEN_STATES = ['intake', 'attested', 'kyb_cleared', 'consent_precheck', 'listed']
  const DONE_STATES = ['settled', 'printed']

  it("myActivityByInstrument: Northwind's own OPEN listings, slices and requests, units as decimal strings", async () => {
    const mine = await m.sql.asMarketReader((tx) => m.instruments.myActivityByInstrument(tx, northwind))
    const expected = await seeded.migrator<{ instrument: string; listings: number; slices: number; rfqs: number; buying: string; selling: string }[]>`
      WITH l AS (SELECT ir.instrument::text AS instrument, count(*)::int AS n FROM market.listing l JOIN market.instrument_rule ir ON ir.id = l.instrument_rule_id
                  WHERE l.tenant_id = ${northwind}::uuid AND l.state::text = ANY(${OPEN_STATES})
                    AND NOT EXISTS (SELECT 1 FROM market.slice x WHERE x.listing_id = l.id AND x.exited_at IS NULL) GROUP BY 1),
           s AS (SELECT ir.instrument::text AS instrument, count(*)::int AS n,
                        coalesce(sum(s.units) FILTER (WHERE s.buyer_tenant_id = ${northwind}::uuid), 0)::text AS buying,
                        coalesce(sum(s.units) FILTER (WHERE s.tenant_id = ${northwind}::uuid), 0)::text AS selling
                   FROM market.slice s JOIN market.listing l ON l.id = s.listing_id JOIN market.instrument_rule ir ON ir.id = l.instrument_rule_id
                  WHERE (s.tenant_id = ${northwind}::uuid OR s.buyer_tenant_id = ${northwind}::uuid) AND s.exited_at IS NULL
                    AND NOT (s.state::text = ANY(${DONE_STATES})) GROUP BY 1),
           r AS (SELECT ir.instrument::text AS instrument, count(*)::int AS n FROM market.rfq r JOIN market.instrument_rule ir ON ir.id = r.instrument_rule_id
                  WHERE r.tenant_id = ${northwind}::uuid AND r.state = 'open' AND r.deadline_at > ops.now() GROUP BY 1)
      SELECT i.instrument, coalesce(l.n, 0) AS listings, coalesce(s.n, 0) AS slices, coalesce(r.n, 0) AS rfqs,
             coalesce(s.buying, '0') AS buying, coalesce(s.selling, '0') AS selling
        FROM (SELECT instrument FROM l UNION SELECT instrument FROM s UNION SELECT instrument FROM r) i
        LEFT JOIN l USING (instrument) LEFT JOIN s USING (instrument) LEFT JOIN r USING (instrument)
       ORDER BY 1`
    expect(mine).toEqual(
      expected.map((e) => ({ instrument: e.instrument, openListings: e.listings, openTransfers: e.slices, openRfqs: e.rfqs, buyingUnits: e.buying, sellingUnits: e.selling })),
    )
    // The seed's Northwind sells Azure PTU and has something open on it.
    const azure = mine.find((a) => a.instrument === 'azure_ptu')
    expect((azure?.openListings ?? 0) + (azure?.openTransfers ?? 0)).toBeGreaterThan(0)
    expect(azure?.sellingUnits).toMatch(/^\d+(\.\d+)?$/)
    expect(typeof azure?.sellingUnits).toBe('string')
  })

  /** Northwind's Trader's own session, as `activeTenant` makes the tenant above. */
  const sessionOf = () =>
    ({
      sessionId: 's', userId: ctx.userId, name: 'n', email: 'e@example.com', status: 'active', locale: 'en', organizationId: northwind, organizationName: 'Northwind',
      role: 'trader', orgType: 'customer', kybTier: 'T2', memberships: [], impersonatedBy: null, ip: null, grants: [], accountKind: 'company', activeMembers: 3,
    }) as never
  const viewer = { areas: ['market', 'register'], mayOpen: () => true } as never

  /* W2-L3: the Market's "Your transfers" is one list (lib/queries/market/blotter.ts
     `readMarketRows`). Its OPEN transfer rows are the SQL predicate's count exactly; the Trader
     reads the requests it may price (what `seller_rfq_r` admits to THIS tenant, never the staff
     session's every request) and, holding the buyer's verbs too, its own still taking quotes —
     never one of its own as a price request; nothing is counted anywhere. */
  it("readMarketRows: Northwind's open transfer rows are the SQL predicate's; the requests it may price are the tenant's own answer", async () => {
    const [x] = await seeded.migrator<{ offers: number; slices: number }[]>`
      SELECT (SELECT count(*)::int FROM market.listing l WHERE l.tenant_id = ${northwind}::uuid
                 AND l.state::text = ANY(${OPEN_STATES})
                 AND NOT EXISTS (SELECT 1 FROM market.slice s WHERE s.listing_id = l.id AND s.exited_at IS NULL)) AS offers,
             (SELECT count(*)::int FROM market.slice s WHERE (s.tenant_id = ${northwind}::uuid OR s.buyer_tenant_id = ${northwind}::uuid)
                 AND s.exited_at IS NULL AND NOT (s.state::text = ANY(${DONE_STATES}))) AS slices`
    const rows = await m.blotter.readMarketRows(sessionOf(), ctx, EPOCH, viewer)
    expect(rows.open.filter((r) => r.kind === 'transfer').length).toBe(x.offers + x.slices)
    const [ownOpen] = await seeded.migrator<{ n: number }[]>`
      SELECT count(*)::int AS n FROM market.rfq WHERE tenant_id = ${northwind}::uuid AND state = 'open' AND deadline_at > ${EPOCH}::timestamptz`
    expect(rows.open.filter((r) => r.kind === 'myRequest').length).toBe(ownOpen.n)
    // `readMarketRows` is handed the instant (EPOCH), so the deadline is compared with it.
    const quotable = await seeded.as('app_tenant', { tenantId: northwind }, (tx) =>
      tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.rfq WHERE state = 'open' AND deadline_at > ${EPOCH}::timestamptz AND tenant_id <> ${northwind}::uuid`)
    const everyOpen = await seeded.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.rfq WHERE state = 'open' AND deadline_at > ${EPOCH}::timestamptz AND tenant_id <> ${northwind}::uuid`
    const priced = rows.open.filter((r) => r.kind === 'priceRequest').length
    expect(priced).toBe(quotable[0].n)
    expect(priced).toBeLessThanOrEqual(everyOpen[0].n)
    // Every row carries at most one control, and History never carries an action.
    for (const r of rows.open) expect(r.action === null || r.next === null, r.key).toBe(true)
    for (const r of rows.history) expect(r.action, r.key).toBeNull()
  })

  it('one predicate on the seed: the Open view and the per-instrument position are the same number', async () => {
    const [x] = await seeded.migrator<{ offers: number; slices: number }[]>`
      SELECT (SELECT count(*)::int FROM market.listing l WHERE l.tenant_id = ${northwind}::uuid
                 AND l.state::text = ANY(${OPEN_STATES})
                 AND NOT EXISTS (SELECT 1 FROM market.slice s WHERE s.listing_id = l.id AND s.exited_at IS NULL)) AS offers,
             (SELECT count(*)::int FROM market.slice s WHERE (s.tenant_id = ${northwind}::uuid OR s.buyer_tenant_id = ${northwind}::uuid)
                 AND s.exited_at IS NULL AND NOT (s.state::text = ANY(${DONE_STATES}))) AS slices`
    const [book, mine] = await Promise.all([m.blotter.readTransfers(ctx, null), m.sql.asMarketReader((tx) => m.instruments.myActivityByInstrument(tx, northwind))])
    const open = m.blotter.transferRowsOf(book, 'open')
    const history = m.blotter.transferRowsOf(book, 'history')
    expect(open.length).toBe(x.offers + x.slices)
    expect(book.open).toBe(x.offers + x.slices)
    expect(mine.reduce((n, a) => n + a.openListings + a.openTransfers, 0)).toBe(x.offers + x.slices)
    // Per instrument, too — the instrument the Market opens on is resolved from this position.
    for (const a of mine) {
      expect(open.filter((r) => r.instrument === a.instrument).length, a.instrument).toBe(a.openListings + a.openTransfers)
    }
    // The two views partition the book, and History holds exactly what is done or gone.
    expect(open.length + history.length).toBe(book.rows.length)
    const [done] = await seeded.migrator<{ slices: number }[]>`
      SELECT count(*)::int AS slices FROM market.slice s WHERE (s.tenant_id = ${northwind}::uuid OR s.buyer_tenant_id = ${northwind}::uuid)
         AND (s.exited_at IS NOT NULL OR s.state::text = ANY(${DONE_STATES}))`
    expect(history.filter((r) => r.kind === 'slice').length).toBe(done.slices)
    // The seller's own move is a draft at intake — never a row of History.
    for (const r of book.rows) if (r.yourMove) expect(open).toContain(r)
    // And its own requests still taking quotes are the position's open requests, per instrument.
    const [own] = await seeded.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.rfq r WHERE r.tenant_id = ${northwind}::uuid AND r.state = 'open' AND r.deadline_at > ops.now()`
    expect(mine.reduce((n, a) => n + a.openRfqs, 0)).toBe(own.n)
  })

  it('weeklyActivity: the seeded executed slices per week (none) once refreshed, with the refresh stamp', async () => {
    await refreshAt(seeded.migrator, EPOCH)
    const azure = await m.instruments.weeklyActivity(ctx, 'azure_foundry', 12)
    const vertex = await m.instruments.weeklyActivity(ctx, 'google_vertex', 52)
    const view = await seeded.migrator<{ provider: string; week_start: string; n: number }[]>`
      SELECT provider::text AS provider, to_char(week_start, 'YYYY-MM-DD') AS week_start, slices_executed AS n
        FROM market.v_weekly_activity WHERE week_start BETWEEN '2025-09-22' AND '2026-09-14' ORDER BY 2`
    // Round 3's demo set drives one transfer, to `matched` (db/seed/transfers.ts `try-match`):
    // nothing executes, so no week has a point — and the stamp is what tells "nothing executed"
    // from "not yet refreshed" (the first test's null). A seed that executes one draws its week.
    const [executed] = await seeded.migrator<{ n: number }[]>`SELECT count(*)::int AS n FROM market.slice WHERE executed_at IS NOT NULL`
    expect(azure.points.length + vertex.points.length > 0, 'a point only where a seeded slice executed').toBe(executed.n > 0)
    expect(azure.points).toEqual(view.filter((v) => v.provider === 'azure_foundry' && v.week_start >= '2026-06-29').map((v) => ({ weekStart: v.week_start, slicesExecuted: v.n })))
    expect(vertex.points).toEqual(view.filter((v) => v.provider === 'google_vertex').map((v) => ({ weekStart: v.week_start, slicesExecuted: v.n })))
    expect(azure.refreshedAt).toBe(EPOCH)
    expect(vertex.refreshedAt).toBe(EPOCH)
    // A count is a whole number where it prints, and NULL where 0045's k withholds it (SEC-021).
    for (const p of [...azure.points, ...vertex.points]) expect((p.slicesExecuted as number | null) === null || Number.isInteger(p.slicesExecuted)).toBe(true)
    // One week is the current ISO week at the business clock (Monday 14 Sep 2026) only.
    const thisWeek = await m.instruments.weeklyActivity(ctx, 'azure_foundry', 1)
    expect(thisWeek.points.every((p) => p.weekStart === '2026-09-14')).toBe(true)
  })

  it('referenceFor: the list rate per card and the published headline only where one exists for the instrument and region', async () => {
    const cards = await m.sql.asMarketReader((tx) => m.instruments.instrumentBoard(tx, EPOCH))
    const refs = await m.sql.asBuyerTenant(ctx, (tx) => m.instruments.referenceFor(tx, cards))
    expect([...refs.keys()].sort()).toEqual(cards.map((c) => c.instrument).sort())
    for (const c of cards) {
      const r = refs.get(c.instrument)!
      if (r.listRate) {
        expect(r.listRate.rate).toMatch(/^\d+(\.\d+)?$/)
        expect(['list', 'derived']).toContain(r.listRate.rateBasis)
      }
      if (r.headline) {
        expect(r.headline.seriesCode).toContain(`${c.instrument}.${c.region}.`)
        expect(r.headline.value).toMatch(/^-?\d+(\.\d+)?$/)
        expect(Number.isInteger(r.headline.nTx)).toBe(true)
      }
    }
    expect(cards.some((c) => refs.get(c.instrument)?.listRate !== null)).toBe(true)
  })
})
