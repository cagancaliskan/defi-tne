/* Index disclosure (0705_index_disclosure.sql; SECURITY-R1 SEC-044, SEC-018 index side;
   CHARTS-SPEC §0.1 F-1), against a real Postgres clone.

     F-1 / SEC-044  `index.published_series_point` carries nearest-rank p10/p90 — at n = 5 the
                    cheapest and dearest single print — and was granted to app_tenant (the
                    signed-out reader included) and app_staff. Both now get 42501 on the whole
                    view; app_index and app_regulator keep it. The seller's corridor comparator
                    (`latestUnflaggedPoint`) reads `index.v_series_history` (0706, which also took
                    `v_public_headline` away from both) and still finds the latest unflagged
                    published day.
     SEC-018        a staff session sees no `index…` pager alert except the desk's own
                    `index_intake:%` returns (RESTRICTIVE policy), cannot acknowledge a hidden
                    one, and the quarterly contributor reminder names the contributor by id,
                    never by the organisation's name. app_index's own window is unchanged.

   The application modules read DATABASE_URL at import, so the clone's URLs are installed
   before they are imported (dynamic imports in beforeAll). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { TenantContext } from '@/lib/auth/session'
import { testDatabase } from '../helpers/db'
import { makeTenant, makeUser, type TenantRow } from '../helpers/factories'

const db = testDatabase('index_disclosure')
const EPOCH = '2026-09-14T09:00:00.000Z'

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

async function stateOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'no-sqlstate'
  }
}

type Mod = {
  client: typeof import('@/lib/db/client')
  sellerSql: typeof import('@/lib/queries/market-seller/sql')
  reference: typeof import('@/lib/queries/market-seller/reference')
  indexJobs: typeof import('@/lib/jobs/index')
}
let m: Mod

let seller: TenantRow
let sellerUser: string
let seriesId: string
const REGION = `r-${Math.random().toString(36).slice(2, 8)}`
const CODE = `TE.azure_ptu.${REGION}.D2.6_12m`

/** A published point, written with triggers off (the GOV1 / publish guards are 0008's own
 *  tests); the CHECK constraints still apply. */
async function publishedPoint(asOf: string, over: { flagged?: boolean; value?: string; p10?: string; p90?: string } = {}): Promise<void> {
  await db.admin.begin(async (tx) => {
    await tx.unsafe('SET LOCAL session_replication_role = replica')
    await tx`
      INSERT INTO index.series_point (series_id, as_of, value, value_p10, value_p90, currency, n_tx, n_pairs, max_pair_share, max_contributor_share,
                                      flagged, flag_reason, methodology_version, published_at)
      VALUES (${seriesId}, ${asOf}, ${over.value ?? '100.0000000000'}, ${over.p10 ?? '91.0000000000'}, ${over.p90 ?? '109.0000000000'}, 'USD',
              5, 3, 0.4000, 0.3000, ${over.flagged ?? false}, ${over.flagged ? 'n_tx_below_min' : null}, 'ref-v0', ${`${asOf}T18:00:00Z`})`
  })
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  process.env.MOCK_CLOCK = '1'
  process.env.APP_ENV = 'dev'
  m = {
    client: await import('@/lib/db/client'),
    sellerSql: await import('@/lib/queries/market-seller/sql'),
    reference: await import('@/lib/queries/market-seller/reference'),
    indexJobs: await import('@/lib/jobs/index'),
  }
  await db.migrator.begin(async (tx) => {
    await tx`SELECT set_config('app.env', 'dev', true)`
    await tx`INSERT INTO ops.clock_override (only_row, now_at, set_at) VALUES (true, ${EPOCH}, now())
             ON CONFLICT (only_row) DO UPDATE SET now_at = EXCLUDED.now_at`
  })
  await m.client.loadClockOverride()

  seller = await makeTenant(db, { kybTier: 'T2', name: 'Disclosure Seller' })
  sellerUser = await makeUser(db)
  const [s] = await db.migrator<{ id: string }[]>`
    INSERT INTO index.series (code, display_name, instrument, region, data_class, tenor_bucket, unit, state)
    VALUES (${CODE}, ${CODE}, 'azure_ptu', ${REGION}, 'D2', '6_12m', 'PTU-month', 'published') RETURNING id`
  seriesId = s.id
  await publishedPoint('2026-09-10', { value: '101.0000000000' })
  await publishedPoint('2026-09-11', { value: '102.0000000000' })
  await publishedPoint('2026-09-12', { value: '55.0000000000', flagged: true })
}, 60_000)

afterAll(async () => {
  await m?.client.closeDb()
})

describe('0705 §1 — the percentiles leave every reader outside the barrier (F-1, SEC-044)', () => {
  it('app_tenant and app_staff hold no privilege on index.published_series_point, table-wide or by column', async () => {
    const [r] = await db.migrator<Record<string, boolean>[]>`
      SELECT has_table_privilege('app_tenant', 'index.published_series_point', 'SELECT') AS t,
             has_table_privilege('app_staff', 'index.published_series_point', 'SELECT') AS s,
             has_any_column_privilege('app_tenant', 'index.published_series_point', 'SELECT') AS t_col,
             has_any_column_privilege('app_staff', 'index.published_series_point', 'SELECT') AS s_col,
             has_table_privilege('app_regulator', 'index.published_series_point', 'SELECT') AS r,
             has_table_privilege('app_index', 'index.published_series_point', 'SELECT') AS i`
    expect(r).toEqual({ t: false, s: false, t_col: false, s_col: false, r: true, i: true })
  })

  it('a tenant, the signed-out reader and a staff seat are refused the p10/p90 read (42501)', async () => {
    const q = 'SELECT value_p10, value_p90 FROM index.published_series_point'
    expect(await stateOf(db.as('app_tenant', { tenantId: seller.id, userId: sellerUser }, (tx) => tx.unsafe(q)))).toBe('42501')
    expect(await stateOf(db.as('app_tenant', { tenantId: null }, (tx) => tx.unsafe(q)))).toBe('42501')
    expect(await stateOf(db.as('app_staff', { userId: null }, (tx) => tx.unsafe(q)))).toBe('42501')
  })

  it('the regulator still reads them (lib/queries/admin/regulator.ts)', async () => {
    const rows = await db.as('app_regulator', { userId: null }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM index.published_series_point WHERE code = ${CODE}`)
    expect(rows[0].n).toBe(3)
  })

  it('the published views carry no percentile, and every session still reads the free days (0706)', async () => {
    for (const view of ['v_public_headline', 'v_series_history']) {
      const cols = await db.migrator<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns WHERE table_schema = 'index' AND table_name = ${view}`
      expect(cols.length, view).toBeGreaterThan(0)
      expect(cols.map((c) => c.column_name)).not.toEqual(expect.arrayContaining(['value_p10']))
      expect(cols.map((c) => c.column_name)).not.toEqual(expect.arrayContaining(['value_p90']))
    }
    // CHARTS-SPEC M-1: an unlicensed session (here the signed-out reader) gets the latest day (the
    // flagged 12th) and the latest unflagged day (the 11th) — never the 10th, which is history.
    const rows = await db.as('app_tenant', { tenantId: null }, (tx) => tx<{ as_of: string }[]>`SELECT to_char(as_of, 'YYYY-MM-DD') AS as_of FROM index.v_series_history WHERE code = ${CODE} ORDER BY as_of`)
    expect(rows.map((r) => r.as_of)).toEqual(['2026-09-11', '2026-09-12'])
    const all = await db.as('app_regulator', { userId: null }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM index.v_series_history WHERE code = ${CODE}`)
    expect(all[0].n).toBe(3)
  })

  it('the seller’s corridor comparator (latestUnflaggedPoint) still finds the latest UNFLAGGED published day, as the tenant', async () => {
    const ctx: TenantContext = { tenantId: seller.id, userId: sellerUser, orgType: 'customer', dbRole: 'app_tenant', grants: [], accountKind: 'company', activeMembers: 2, role: 'owner', kybTier: 'T2' }
    const point = await m.sellerSql.asSeller(ctx, (tx) => m.reference.latestUnflaggedPoint(tx, 'azure_ptu', REGION, 'D2'))
    expect(point).toMatchObject({ code: CODE, currency: 'USD', asOf: '2026-09-11', nTx: 5, nPairs: 3 })
    expect(point?.value.startsWith('102')).toBe(true)
  })
})

describe('0705 §2 — the staff side of the index barrier on the pager (SEC-018)', () => {
  const SUBJECTS = [
    'index_quarterly_review:contributor:c-1:2026-Q3',
    'index_barrier_test:2026',
    'index_recompute:p-1',
    'index_intake:slice-1',
    'indexXintake:not-the-desk',
    'sanctions_screen:s-1',
  ]

  beforeAll(async () => {
    for (const s of SUBJECTS) {
      await db.migrator`INSERT INTO ops.internal_alert (severity, title, body, subject_ref) VALUES (3, ${`t:${s}`}, 'body', ${s})`
    }
    await db.migrator`INSERT INTO ops.internal_alert (severity, title, body, subject_ref) VALUES (3, 't:null', 'body', NULL)`
  })

  it('a staff session sees the desk’s intake returns and every non-index alert — no other index alert', async () => {
    const rows = await db.as('app_staff', { userId: null }, (tx) =>
      tx<{ subject_ref: string | null }[]>`SELECT subject_ref FROM ops.internal_alert WHERE title LIKE 't:%' ORDER BY subject_ref NULLS FIRST`)
    expect(rows.map((r) => r.subject_ref)).toEqual([null, 'index_intake:slice-1', 'sanctions_screen:s-1'])
  })

  it('the underscore is literal: `indexXintake:` is not the desk’s window', async () => {
    const rows = await db.as('app_staff', { userId: null }, (tx) =>
      tx<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.internal_alert WHERE subject_ref = 'indexXintake:not-the-desk'`)
    expect(rows[0].n).toBe(0)
  })

  it('a staff session cannot acknowledge an alert it cannot see', async () => {
    const touched = await db.as('app_staff', { userId: null }, async (tx) =>
      (await tx`UPDATE ops.internal_alert SET acknowledged_at = now() WHERE subject_ref = 'index_barrier_test:2026'`).count)
    expect(touched).toBe(0)
  })

  it('the index administrator still sees its own alerts (0020 index_r)', async () => {
    const rows = await db.as('app_index', { userId: null }, (tx) =>
      tx<{ subject_ref: string }[]>`SELECT subject_ref FROM ops.internal_alert WHERE title LIKE 't:%'`)
    expect(rows.map((r) => r.subject_ref).sort()).toEqual([
      'index_barrier_test:2026',
      'index_intake:slice-1',
      'index_quarterly_review:contributor:c-1:2026-Q3',
      'index_recompute:p-1',
      'indexXintake:not-the-desk',
    ].sort())
  })

  it('the quarterly contributor reminder names the contributor by id, never by the organisation’s name', async () => {
    const named = await makeTenant(db, { kybTier: 'T2', name: 'Panel Contributor Holdings' })
    const [c] = await db.migrator<{ id: string }[]>`INSERT INTO index.contributor (tenant_id, signed_at) VALUES (${named.id}, now() - interval '400 days') RETURNING id::text`
    await m.indexJobs.quarterlyReview()
    const alerts = await db.migrator<{ body: string; subject_ref: string }[]>`
      SELECT body, subject_ref FROM ops.internal_alert WHERE title = 'index.quarterly_review.contributor' AND subject_ref LIKE ${`%${c.id}%`}`
    expect(alerts).toHaveLength(1)
    expect(alerts[0].body).toContain(c.id)
    expect(alerts[0].body).not.toContain('Panel Contributor Holdings')
    const staff = await db.as('app_staff', { userId: null }, (tx) =>
      tx<{ n: number }[]>`SELECT count(*)::int AS n FROM ops.internal_alert WHERE title = 'index.quarterly_review.contributor'`)
    expect(staff[0].n).toBe(0)
  })
})
