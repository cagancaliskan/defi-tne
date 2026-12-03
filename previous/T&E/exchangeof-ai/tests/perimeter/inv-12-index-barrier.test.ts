/* Invariant 12 — ADR-09/10/16; 04 §8 GOV1–GOV4; integrity.md §2.4.
   CATALOG `index.*` readable by app_index and app_regulator only; the membership exclusivity
           trigger; the governance tables (trading prohibition, CoI, contributors, cessation,
           the 5-year input trail, the annual barrier test).
   PROBE   app_staff and app_tenant are refused `index.*` (42501).
   DATA    every staff and index seat holds a trading-prohibition record inside 365 days; a
           barrier test inside the year; a CoI register and contributors on file.
   SOURCE  every staff role is on the index layout's refused list. */
import { afterAll, describe, expect, it } from 'vitest'

import { INDEX_BARRIER_REFUSED_ROLES, STAFF_ROLES } from '@/lib/auth/roles'
import { asRole, catalog, closePerimeterDb, describeDb, refusal, triggerNames } from '../helpers/perimeter'

const TITLE = 'Inv 12 · Index barrier per ADR-09/10/16; employee-trading prohibition; CoI register; contributor code; cessation policy; 5-year series_point_input trail; annual barrier_test_log'

afterAll(closePerimeterDb)

describe(TITLE, () => {
  it('every staff role is refused by the index layout', () => {
    for (const r of STAFF_ROLES) expect(INDEX_BARRIER_REFUSED_ROLES).toContain(r)
  })
})

describeDb(`${TITLE} — in the database`, () => {
  it('no runtime role other than app_index and app_regulator can read index.*', async () => {
    const leaks = await catalog((sql) => sql<{ where: string }[]>`
      SELECT c.relname || ' ← ' || r.rolname AS where
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        CROSS JOIN (VALUES ('app_tenant'), ('app_staff')) AS r(rolname)
       WHERE n.nspname = 'index' AND c.relkind IN ('r', 'v', 'm')
         AND has_table_privilege(r.rolname, c.oid, 'SELECT')
         AND c.relname NOT IN ('v_series_history', 'published_revision')`)
    // The public surfaces: what /series/[id], /method and the licence gate read (0012, 0702, 0706).
    // `v_series_history` is the one published-day view outside the barrier: it returns every day
    // only to a licensed organisation or a person of a verified customer (0707) and the latest
    // days to everyone else (CHARTS-SPEC M-1). `v_licensed_history` (0707) is the history API's
    // door over it: every day to a licensed organisation, nothing to anyone else — app_tenant
    // only, so `v_licensed_history ← app_staff` would be a leak here.
    // `published_series_point` (0705, the percentiles) and `v_public_headline` (0706, every day,
    // unlicensed) are no longer on this list: neither may be granted to app_tenant or app_staff.
    // `index.methodology ← app_staff` is deliberate and named in 0012_grants.sql:8 and :56 — the
    // methodology is published (04 §8 GOV4 transparency), and /method renders it to every role.
    // It carries no party-level row, so it is not a barrier crossing.
    const PUBLIC = new Set(['licence ← app_tenant', 'methodology ← app_staff', 'v_licensed_history ← app_tenant'])
    expect(leaks.map((l) => l.where).filter((w) => !PUBLIC.has(w))).toEqual([])
  })

  it('app_staff and app_tenant are refused a read of index.series', async () => {
    expect((await asRole('app_staff', {}, (tx) => refusal(tx, (sp) => sp`SELECT 1 FROM index.series LIMIT 1`)))?.code).toBe('42501')
    expect((await asRole('app_tenant', {}, (tx) => refusal(tx, (sp) => sp`SELECT 1 FROM index.series_point LIMIT 1`)))?.code).toBe('42501')
  })

  it('a person may not sit on both sides (the membership trigger)', async () => {
    expect(await triggerNames('auth.member')).toContain('member_barrier_exclusivity')
  })

  it('every staff and index seat has a trading-prohibition record inside 365 days', async () => {
    const missing = await catalog((sql) => sql<{ email: string }[]>`
      SELECT u.email FROM auth.member m JOIN auth."user" u ON u.id = m.user_id JOIN core.tenant t ON t.id = m.organization_id
       WHERE t.org_type IN ('te_staff', 'benchmark_admin')
         AND NOT EXISTS (SELECT 1 FROM core.trading_prohibition_record p WHERE p.user_id = m.user_id AND coalesce(p.reaffirmed_at, p.signed_at) >= ops.now() - interval '365 days')`)
    expect(missing.map((m) => m.email)).toEqual([])
  })

  it('the governance record exists: CoI, contributors, cessation fallback, input trail, a barrier test inside the year', async () => {
    const [g] = await catalog((sql) => sql<{ coi: number; contributors: number; cessation: number; inputs: number; tests: number }[]>`
      SELECT (SELECT count(*)::int FROM index.coi_register) AS coi,
             (SELECT count(*)::int FROM index.contributor) AS contributors,
             (SELECT count(*)::int FROM index.series WHERE cessation_fallback IS NOT NULL) AS cessation,
             (SELECT count(*)::int FROM index.series_point_input) AS inputs,
             (SELECT count(*)::int FROM index.barrier_test_log WHERE tested_at >= ops.now() - interval '365 days') AS tests`)
    expect(g).toMatchObject({ coi: expect.any(Number), contributors: expect.any(Number) })
    expect(g.coi).toBeGreaterThan(0)
    expect(g.contributors).toBeGreaterThan(0)
    expect(g.cessation).toBeGreaterThan(0)
    expect(g.inputs).toBeGreaterThan(0)
    expect(g.tests).toBeGreaterThan(0)
  })
})
