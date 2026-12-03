/* The weekly activity k-rule (0045_weekly_activity_k.sql; SECURITY-R1 SEC-021; CHARTS-SPEC §0.1
   F-4), as 0051_weekly_counts_k.sql leaves it (SECURITY-R2 SEC2-042, SEC2-043), and the shaping
   that keeps it (lib/queries/market/activity-weeks.ts).

   One clone of the migrated template, business clock pinned at Monday 14 Sep 2026 09:00Z, so
   the week of 14 Sep is the OPEN week. Five weeks of executed slices on azure_foundry:

     17 Aug  5 USD sellers; one sells 10 of the 14 slices at 20 % of the value (the charts
             probe's week, SEC2-042)                          → the value row passes its k and
             prints its value; the count's k (≤ 30 % of the slices) does not, so the week prints
             no count — and since 0051 the currency row carries no count to print it instead
     24 Aug  6 USD sellers, one slice each, 13.37 units × 120   → count 6; value rounded to
             three significant figures (9,626.40 → 9,630)
     31 Aug  5 USD sellers pass; 1 TRY seller alone             → the USD row keeps its count and
             value; the TRY row is withheld; the WEEK's total count is withheld (F-4: total −
             passing would name the TRY seller's count)
     07 Sep  5 USD sellers, one with 3 of 7 slices (value share 27 %, slice share 43 %)
                                                                → the currency row passes its k;
             the count's own k (≤ 30 % of the slices) does not, so the week prints no count
     14 Sep  6 USD sellers, equal (the OPEN week)               → no count and no value: an
             open week's count and value move by one trade a night, so both are published once
             the week closes (SEC2-043 for the count, 0045 for the value)

   Asserted as app_tenant (the views are REFERENCE for every tenant), with the matviews behind
   them staff-only, and after re-running 0042 → 0043 → 0045 → 0051 in order
   (scripts/db-reset.ts). */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { dec } from '@/domain/decimal'
import { activityWeeks, fillWeeks, withheldCountWeeks } from '@/lib/queries/market/activity-weeks'
import { testDatabase, type Sql } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, type TenantRow } from '../helpers/factories'

const db = testDatabase('weekly_activity')
const EPOCH = '2026-09-14T09:00:00.000Z'
const MIGRATIONS = join(__dirname, '..', '..', 'db', 'migrations')

async function stateOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'no-sqlstate'
  }
}

async function setClock(iso: string): Promise<void> {
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${iso}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
}
const refresh = (sql: Sql) => sql`SELECT ops.refresh_all()`

let usdBuyer: TenantRow
let tryBuyer: TenantRow

/** One seller; one executed slice per entry of `units`, each on its own listing, all at
 *  `executedAt`. Face value per slice = units × 120 (the factory's committed rate). */
async function sells(currency: 'USD' | 'TRY', executedAt: string, units: string[]): Promise<void> {
  const tr = currency === 'TRY' ? ({ jurisdiction: 'TR', taxResidency: 'TR' } as const) : {}
  const seller = await makeTenant(db, { kybTier: 'T2', ...tr })
  const rule = await makeInstrumentRule(db)
  const commitment = await makeCommitment(db, seller.id)
  const ids: string[] = []
  for (const u of units) {
    const listing = await makeListing(db, seller.id, commitment, rule, {
      state: 'listed',
      units: u,
      settlementCurrency: currency,
      ...(currency === 'TRY' ? { jurisdictionPair: 'TR-TR', book: 'try_domestic' } : {}),
    })
    ids.push(await makeSlice(db, listing, seller.id, (currency === 'TRY' ? tryBuyer : usdBuyer).id, { state: 'executed', units: u }))
  }
  await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    await tx`UPDATE market.slice SET executed_at = ${executedAt}::timestamptz WHERE id = ANY (${ids}::uuid[])`
  })
}

type ActivityRow = { week_start: string; slices_executed: number | null }
type ValueRow = { week_start: string; currency: string; face_value: string | null; withheld: boolean }

const readActivity = () =>
  db.as('app_tenant', { tenantId: usdBuyer.id }, (tx) =>
    tx<ActivityRow[]>`SELECT to_char(week_start, 'YYYY-MM-DD') AS week_start, slices_executed FROM market.v_weekly_activity
                       WHERE provider = 'azure_foundry' ORDER BY 1`)
const readValue = () =>
  db.as('app_tenant', { tenantId: usdBuyer.id }, (tx) =>
    tx<ValueRow[]>`SELECT to_char(week_start, 'YYYY-MM-DD') AS week_start, currency, face_value::text AS face_value, withheld
                     FROM market.v_weekly_value WHERE provider = 'azure_foundry' ORDER BY 1, 2`)

const EXPECTED_ACTIVITY: ActivityRow[] = [
  { week_start: '2026-08-17', slices_executed: null },
  { week_start: '2026-08-24', slices_executed: 6 },
  { week_start: '2026-08-31', slices_executed: null },
  { week_start: '2026-09-07', slices_executed: null },
  // The open week: no count until it closes (0051, SEC2-043).
  { week_start: '2026-09-14', slices_executed: null },
]

function expectValues(rows: ValueRow[]): void {
  expect(rows.map((r) => ({ ...r, face_value: r.face_value === null ? null : dec(r.face_value).toString() }))).toEqual([
    { week_start: '2026-08-17', currency: 'USD', face_value: '12000', withheld: false },
    { week_start: '2026-08-24', currency: 'USD', face_value: '9630', withheld: false },
    { week_start: '2026-08-31', currency: 'TRY', face_value: null, withheld: true },
    { week_start: '2026-08-31', currency: 'USD', face_value: '60000', withheld: false },
    { week_start: '2026-09-07', currency: 'USD', face_value: '13200', withheld: false },
    { week_start: '2026-09-14', currency: 'USD', face_value: null, withheld: false },
  ])
}

beforeAll(async () => {
  await setClock(EPOCH)
  usdBuyer = await makeTenant(db, { kybTier: 'T2' })
  tryBuyer = await makeTenant(db, { kybTier: 'T2', jurisdiction: 'TR', taxResidency: 'TR' })
  // 17 Aug — the charts probe's week (SEC2-042): one seller sells ten slices of 2 units (2,400,
  // 20 % of the value, 10 of 14 slices = 71 %), four sell one slice of 20 units (2,400 each).
  await sells('USD', '2026-08-18T10:00:00Z', Array.from({ length: 10 }, () => '2.000000'))
  for (let i = 0; i < 4; i++) await sells('USD', '2026-08-19T10:00:00Z', ['20.000000'])
  // 24 Aug — six USD sellers, one slice each: 6 × 13.37 × 120 = 9,626.40.
  for (let i = 0; i < 6; i++) await sells('USD', '2026-08-25T10:00:00Z', ['13.370000'])
  // 31 Aug — five USD sellers at 20 % each; one lone TRY seller the same week.
  for (let i = 0; i < 5; i++) await sells('USD', '2026-09-01T10:00:00Z', ['100.000000'])
  await sells('TRY', '2026-09-02T10:00:00Z', ['100.000000'])
  // 07 Sep — five USD sellers; one sells three slices of 10 units (30 of 110 units = 27 %,
  // 3 of 7 slices = 43 %), four sell one slice of 20 units.
  await sells('USD', '2026-09-08T10:00:00Z', ['10.000000', '10.000000', '10.000000'])
  for (let i = 0; i < 4; i++) await sells('USD', '2026-09-09T10:00:00Z', ['20.000000'])
  // 14 Sep — the OPEN week: six equal USD sellers.
  for (let i = 0; i < 6; i++) await sells('USD', '2026-09-14T07:00:00Z', ['10.000000'])
  await refresh(db.migrator)
}, 240_000)

describe('0045 — market.v_weekly_activity: the count carries the house k', () => {
  it('prints a week’s count only where its sellers clear k AND every currency row of the week clears its own', async () => {
    expect(await readActivity()).toEqual(EXPECTED_ACTIVITY)
  })

  it('F-4: a week whose TRY row is withheld prints no total, so total − USD cannot name the TRY count', async () => {
    const rows = await readActivity()
    const values = await readValue()
    const w = '2026-08-31'
    expect(values.find((v) => v.week_start === w && v.currency === 'USD')?.withheld).toBe(false)
    expect(values.find((v) => v.week_start === w && v.currency === 'TRY')?.withheld).toBe(true)
    expect(rows.find((r) => r.week_start === w)?.slices_executed).toBeNull()
  })

  it('the count’s own k is over distinct sellers and their share of the SLICES: 3 of 7 is withheld though the value passes', async () => {
    const [mv] = await db.migrator<{ slices_executed: number; seller_count: number; share: string }[]>`
      SELECT slices_executed, seller_count, max_seller_share::text AS share FROM market.mv_weekly_activity_k
       WHERE provider = 'azure_foundry' AND week_start = '2026-09-07'`
    expect(mv).toMatchObject({ slices_executed: 7, seller_count: 5 })
    expect(dec(mv.share).toDecimalPlaces(4).toString()).toBe('0.4286')
    expect((await readActivity()).find((r) => r.week_start === '2026-09-07')?.slices_executed).toBeNull()
  })

  it('whenever any currency row of a week is withheld, the week’s total is withheld (every week, not just the fixture’s)', async () => {
    const leaks = await db.migrator<{ w: string }[]>`
      SELECT to_char(a.week_start, 'YYYY-MM-DD') AS w FROM market.v_weekly_activity a
       WHERE a.slices_executed IS NOT NULL
         AND EXISTS (SELECT 1 FROM market.v_weekly_value v WHERE v.week_start = a.week_start AND v.provider = a.provider AND v.withheld)`
    expect(leaks).toEqual([])
  })

  it('a printed count equals the executed slices of the week, across currencies (one refresh, one snapshot)', async () => {
    const mv = await db.migrator<{ w: string; n: number }[]>`
      SELECT to_char(week_start, 'YYYY-MM-DD') AS w, sum(slices_executed)::int AS n FROM market.mv_weekly_value WHERE provider = 'azure_foundry' GROUP BY 1 ORDER BY 1`
    for (const r of await readActivity()) if (r.slices_executed !== null) expect(r.slices_executed).toBe(mv.find((x) => x.w === r.week_start)?.n)
  })
})

describe('0045 — market.v_weekly_value: no open-week value, three significant figures', () => {
  it('keeps 0043’s k per currency row, nulls the open week’s value, and rounds a published value', async () => {
    expectValues(await readValue())
  })

  it('0051 keeps v_weekly_activity’s columns and takes the count off v_weekly_value (SEC2-042)', async () => {
    const cols = await db.migrator<{ column_name: string; data_type: string }[]>`
      SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'market' AND table_name IN ('v_weekly_value', 'v_weekly_activity')
       ORDER BY table_name, ordinal_position`
    expect(cols.map((c) => `${c.column_name}:${c.data_type}`)).toEqual([
      'week_start:date', 'provider:USER-DEFINED', 'slices_executed:integer',
      'week_start:date', 'provider:USER-DEFINED', 'currency:text', 'face_value:numeric', 'withheld:boolean',
    ])
    expect(await stateOf(db.as('app_tenant', { tenantId: usdBuyer.id }, (tx) => tx`SELECT slices_executed FROM market.v_weekly_value LIMIT 1`))).toBe('42703')
  })

  it('the open week’s value appears once the week has closed — the clock moves, the view follows', async () => {
    await setClock('2026-09-21T09:00:00.000Z')
    const rows = await readValue()
    expect(dec(rows.find((r) => r.week_start === '2026-09-14')!.face_value!).toString()).toBe('7200')
    await setClock(EPOCH)
  })
})

describe('0051 — SECURITY-R2 SEC2-042 and SEC2-043', () => {
  it('SEC2-042: the probe’s week — 71 % of the slices at 20 % of the value — prints its value and no count anywhere', async () => {
    const [mv] = await db.migrator<{ slices: number; sellers: number; slice_share: string; value_share: string }[]>`
      SELECT k.slices_executed AS slices, k.seller_count AS sellers, k.max_seller_share::text AS slice_share, v.max_seller_share::text AS value_share
        FROM market.mv_weekly_activity_k k
        JOIN market.mv_weekly_value v ON v.week_start = k.week_start AND v.provider = k.provider AND v.currency = 'USD'
       WHERE k.provider = 'azure_foundry' AND k.week_start = '2026-08-17'`
    expect(mv).toMatchObject({ slices: 14, sellers: 5 })
    expect(dec(mv.slice_share).toDecimalPlaces(4).toString()).toBe('0.7143')
    expect(dec(mv.value_share).toString()).toBe('0.2')
    // The week's total is withheld, and the currency row that used to print 14 has no count.
    expect((await readActivity()).find((r) => r.week_start === '2026-08-17')?.slices_executed).toBeNull()
    expect((await readValue()).filter((r) => r.week_start === '2026-08-17')).toEqual([{ week_start: '2026-08-17', currency: 'USD', face_value: expect.any(String), withheld: false }])
  })

  it('SEC2-043: the open week carries no count; once it closes, its count prints under the same k', async () => {
    expect((await readActivity()).find((r) => r.week_start === '2026-09-14')?.slices_executed).toBeNull()
    // The matview holds the count all along: it is the view that withholds it.
    const [mv] = await db.migrator<{ n: number }[]>`
      SELECT slices_executed AS n FROM market.mv_weekly_activity_k WHERE provider = 'azure_foundry' AND week_start = '2026-09-14'`
    expect(mv.n).toBe(6)
    await setClock('2026-09-21T09:00:00.000Z')
    expect((await readActivity()).find((r) => r.week_start === '2026-09-14')?.slices_executed).toBe(6)
    await setClock(EPOCH)
  })

  it('SEC2-043: a night’s new slice in the open week moves nothing a tenant can read', async () => {
    const before = await readActivity()
    await sells('USD', '2026-09-14T08:30:00Z', ['10.000000'])
    await refresh(db.migrator)
    expect(await readActivity()).toEqual(before)
    // Put the fixture back as the rest of the file reads it.
    await db.admin.begin(async (tx) => {
      await tx.unsafe('SET LOCAL session_replication_role = replica')
      await tx`DELETE FROM market.slice WHERE executed_at = '2026-09-14T08:30:00Z'::timestamptz`
    })
    await refresh(db.migrator)
    expect(await readActivity()).toEqual(EXPECTED_ACTIVITY)
  })
})

describe('0045 — grants and ownership', () => {
  it('the new matview is staff-only; the views stay REFERENCE for app_tenant and closed to app_index', async () => {
    const [g] = await db.migrator<Record<string, boolean>[]>`
      SELECT has_table_privilege('app_tenant', 'market.mv_weekly_activity_k', 'SELECT') AS t_mv,
             has_table_privilege('app_staff', 'market.mv_weekly_activity_k', 'SELECT') AS s_mv,
             has_table_privilege('app_regulator', 'market.mv_weekly_activity_k', 'SELECT') AS r_mv,
             has_table_privilege('app_index', 'market.mv_weekly_activity_k', 'SELECT') AS i_mv,
             has_table_privilege('app_tenant', 'market.v_weekly_activity', 'SELECT') AS t_act,
             has_table_privilege('app_index', 'market.v_weekly_activity', 'SELECT') AS i_act,
             has_table_privilege('app_tenant', 'market.v_weekly_value', 'SELECT') AS t_val,
             has_table_privilege('app_tenant', 'market.v_weekly_activity', 'INSERT, UPDATE, DELETE') AS t_write`
    expect(g).toEqual({ t_mv: false, s_mv: true, r_mv: true, i_mv: false, t_act: true, i_act: false, t_val: true, t_write: false })
    expect(await stateOf(db.as('app_tenant', { tenantId: usdBuyer.id }, (tx) => tx`SELECT seller_count FROM market.mv_weekly_activity_k LIMIT 1`))).toBe('42501')
  })

  it('both views run as their owner (no security_invoker), so the tenant reads nothing behind them', async () => {
    const rows = await db.migrator<{ rel: string; reloptions: string[] | null; owner: string }[]>`
      SELECT c.relname AS rel, c.reloptions, c.relowner::regrole::text AS owner FROM pg_class c
       WHERE c.oid IN ('market.v_weekly_activity'::regclass, 'market.v_weekly_value'::regclass, 'market.mv_weekly_activity_k'::regclass) ORDER BY 1`
    expect(rows.map((r) => r.owner)).toEqual(['app_migrator', 'app_migrator', 'app_migrator'])
    for (const r of rows) expect((r.reloptions ?? []).some((o) => o.startsWith('security_invoker'))).toBe(false)
  })

  it('ops.refresh_all() refreshes the new matview beside mv_weekly_value, and keeps 0043’s stamps', async () => {
    const [fn] = await db.migrator<{ src: string }[]>`SELECT prosrc AS src FROM pg_proc WHERE oid = 'ops.refresh_all()'::regprocedure`
    expect(fn.src).toContain('REFRESH MATERIALIZED VIEW market.mv_weekly_activity_k')
    expect(fn.src).toContain('REFRESH MATERIALIZED VIEW market.mv_weekly_value')
    expect(fn.src).toContain("'market.v_weekly_activity'")
    expect(fn.src).not.toContain("'market.mv_weekly_activity_k'")
  })
})

describe('0045 and 0051 under scripts/db-reset.ts (0014 → every `reapply-after: 0014` file, in order)', () => {
  const marked = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) => /^-- reapply-after: 0014\b/m.test(readFileSync(join(MIGRATIONS, f), 'utf8')))

  it('carries the marker and runs after 0042 and 0043; 0051 runs after 0045', () => {
    expect(marked.indexOf('0045_weekly_activity_k.sql')).toBeGreaterThan(marked.indexOf('0043_market_weekly_value.sql'))
    expect(marked.indexOf('0043_market_weekly_value.sql')).toBeGreaterThan(marked.indexOf('0042_market_weekly_activity.sql'))
    expect(marked.indexOf('0051_weekly_counts_k.sql')).toBeGreaterThan(marked.indexOf('0045_weekly_activity_k.sql'))
  })

  it('leaves both views, the refresh and the grants as 0045 and 0051 state them when 0042 → 0043 → 0045 → 0051 run again', async () => {
    for (const f of marked.filter((x) => x >= '0042' && x <= '0051_z')) {
      await db.migrator.begin((tx) => tx.unsafe(readFileSync(join(MIGRATIONS, f), 'utf8')))
    }
    await refresh(db.migrator)
    expect(await readActivity()).toEqual(EXPECTED_ACTIVITY)
    expectValues(await readValue())
    expect(await stateOf(db.as('app_tenant', { tenantId: usdBuyer.id }, (tx) => tx`SELECT 1 FROM market.mv_weekly_activity_k LIMIT 1`))).toBe('42501')
  })
})

describe('lib/queries/market/activity-weeks.ts keeps the same two rules', () => {
  const TODAY = '2026-09-16' // the week of 14 Sep is open
  // Since the UI hand-off (25 Sep 2026) the withheld week keeps its place as a gap — a null
  // count the charts draw as no bar and the words "withheld" — instead of being left out.
  it('a week whose count the view withheld (NULL) stays in its place as null — never drawn as zero', () => {
    const points = [
      { weekStart: '2026-08-31', slicesExecuted: null },
      { weekStart: '2026-09-07', slicesExecuted: 4 },
    ]
    const filled = fillWeeks(points, 4, TODAY)
    expect(filled.map((p) => p.weekStart)).toEqual(['2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14'])
    expect(filled.find((p) => p.weekStart === '2026-09-07')?.slicesExecuted).toBe(4)
    expect(filled.find((p) => p.weekStart === '2026-08-31')?.slicesExecuted).toBeNull()
    expect(withheldCountWeeks(points)).toEqual(['2026-08-31'])
    expect(activityWeeks(points, [], 4, TODAY).map((w) => [w.weekStart, w.executed])).toEqual([['2026-08-24', 0], ['2026-08-31', null], ['2026-09-07', 4], ['2026-09-14', 0]])
  })

  it('the open week’s cell carries no value, whatever the row carried; a closed week keeps its value', () => {
    const weeks = activityWeeks(
      [{ weekStart: '2026-09-07', slicesExecuted: 6 }, { weekStart: '2026-09-14', slicesExecuted: 6 }],
      [
        { weekStart: '2026-09-07', currency: 'USD', faceValue: '9630', withheld: false },
        { weekStart: '2026-09-14', currency: 'USD', faceValue: '7200', withheld: false },
      ],
      4,
      TODAY,
    )
    expect(weeks.find((w) => w.weekStart === '2026-09-07')?.values).toEqual([{ currency: 'USD', faceValue: '9630', withheld: false }])
    expect(weeks.find((w) => w.weekStart === '2026-09-14')).toMatchObject({ open: true, values: [{ currency: 'USD', faceValue: null, withheld: false }] })
  })

  it('SEC2-043: the open week’s count is a gap whatever the row carried (a view from before 0051); a closed week keeps its count', () => {
    const points = [{ weekStart: '2026-09-07', slicesExecuted: 6 }, { weekStart: '2026-09-14', slicesExecuted: 6 }]
    expect(fillWeeks(points, 2, TODAY)).toEqual([{ weekStart: '2026-09-07', slicesExecuted: 6 }, { weekStart: '2026-09-14', slicesExecuted: null }])
    expect(activityWeeks(points, [], 2, TODAY).map((w) => [w.weekStart, w.executed, w.open])).toEqual([['2026-09-07', 6, false], ['2026-09-14', null, true]])
    // On the next Monday the same week is closed, and its count is the view's.
    expect(fillWeeks(points, 2, '2026-09-21')).toEqual([{ weekStart: '2026-09-14', slicesExecuted: 6 }, { weekStart: '2026-09-21', slicesExecuted: 0 }])
  })

  it('an open week the view does not hold executed nothing yet: 0, as every week the view does not hold', () => {
    expect(fillWeeks([{ weekStart: '2026-09-07', slicesExecuted: 6 }], 2, TODAY)).toEqual([{ weekStart: '2026-09-07', slicesExecuted: 6 }, { weekStart: '2026-09-14', slicesExecuted: 0 }])
  })
})
