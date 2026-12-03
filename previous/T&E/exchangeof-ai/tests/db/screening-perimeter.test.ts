/* The screening perimeter (0904_screening_perimeter.sql; 08 §2.1; tipping off).

   The defect this pins: 0012 granted app_tenant SELECT on every compliance table and 0013's
   own-tenant policy then admitted the organisation's own rows — so a customer session could
   `SELECT result FROM compliance.sanctions_screen` and read `hit` for its own beneficial owner
   (the adversarial verifier's probe, `rows=1 {"result":"hit"}`). The screen exists so that the
   person screened does not learn the result from us; tests/perimeter/tipping-off.test.ts holds
   the pages, and this file holds the database.

   Proven against a real Postgres clone:
     · app_tenant is refused (42501) on both screening tables, as the owner of the very
       organisation the rows name — every column, including the UBO rows' screen pointer;
     · staff, the regulator and the migrator still read them, so no staff surface loses a row;
     · the applicant's own onboarding read (`kybChecksForApplicant`, a staff-shaped COUNT with
       no screening field) still answers, with the owners counted. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { addMember, makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('screening_perimeter')

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${db.name}`
  return u.toString()
}

/** The SQLSTATE a statement fails with, or null when it succeeds. */
async function stateOf(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'no-sqlstate'
  }
}

type World = { tenant: string; owner: string; check: string; screen: string }
let w: World
let other: World
let client: typeof import('@/lib/db/client') | undefined

async function world(name: string): Promise<World> {
  const t = await makeTenant(db, { name, jurisdiction: 'TR', kybTier: 'T1' })
  const owner = await makeUser(db, { name: `${name} Owner` })
  await addMember(db, t.id, owner, 'owner')
  const [check] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.kyb_check (tenant_id, tier_requested, status) VALUES (${t.id}, 'T2', 'pending') RETURNING id`
  const [screen] = await db.migrator<{ id: string }[]>`
    INSERT INTO compliance.sanctions_screen (tenant_id, subject_type, subject_ref, lists, result)
    VALUES (${t.id}, 'ubo', ${`h-${t.slug}`}, ARRAY['OFAC']::compliance.sanctions_list[], 'hit') RETURNING id`
  await db.migrator`
    INSERT INTO compliance.kyb_ubo (tenant_id, kyb_check_id, name_hash, share_pct, pep, sanctions_screen_id)
    VALUES (${t.id}, ${check.id}, ${`h-${t.slug}`}, 30, false, ${screen.id})`
  return { tenant: t.id, owner, check: check.id, screen: screen.id }
}

beforeAll(async () => {
  w = await world('Screened Holdings')
  other = await world('Other Holdings')
}, 60_000)

afterAll(async () => {
  await client?.closeDb()
})

const asOwner = (x: World, q: string) =>
  db.as('app_tenant', { tenantId: x.tenant, userId: x.owner, roleSlug: 'owner' }, (tx) => tx.unsafe(q))

describe('0904 — the applicant session cannot read its own screening', () => {
  it('refuses the screen result to the owner of the screened organisation (42501)', async () => {
    expect(await stateOf(asOwner(w, 'SELECT result FROM compliance.sanctions_screen'))).toBe('42501')
    expect(await stateOf(asOwner(w, `SELECT count(*) FROM compliance.sanctions_screen WHERE tenant_id = '${w.tenant}'`))).toBe('42501')
  })

  it('refuses every UBO column, the screen pointer included (42501)', async () => {
    expect(await stateOf(asOwner(w, 'SELECT sanctions_screen_id FROM compliance.kyb_ubo'))).toBe('42501')
    expect(await stateOf(asOwner(w, 'SELECT count(*) FROM compliance.kyb_ubo'))).toBe('42501')
  })

  it('refuses a join that would reach the result through the UBO row (42501)', async () => {
    const q = 'SELECT s.result FROM compliance.kyb_ubo u JOIN compliance.sanctions_screen s ON s.id = u.sanctions_screen_id'
    expect(await stateOf(asOwner(w, q))).toBe('42501')
  })

  it('holds no app_tenant privilege of any kind on either table, table-wide or by column', async () => {
    const [r] = await db.migrator<{ screen: boolean; ubo: boolean; screen_col: boolean; ubo_col: boolean }[]>`
      SELECT has_table_privilege('app_tenant', 'compliance.sanctions_screen', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') AS screen,
             has_table_privilege('app_tenant', 'compliance.kyb_ubo', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') AS ubo,
             has_any_column_privilege('app_tenant', 'compliance.sanctions_screen', 'SELECT, INSERT, UPDATE, REFERENCES') AS screen_col,
             has_any_column_privilege('app_tenant', 'compliance.kyb_ubo', 'SELECT, INSERT, UPDATE, REFERENCES') AS ubo_col`
    expect(r).toEqual({ screen: false, ubo: false, screen_col: false, ubo_col: false })
  })
})

describe('0904 — every staff-shaped reader keeps its rows', () => {
  /* LP-6 (0907): the screen's result and the owners' details are compliance's. app_compliance
     reads both tables for every organisation; app_staff keeps only what the staff-shaped paths
     use — a screen's id, an owner's tenant and check (the applicant's owner count below). */
  it('app_compliance reads both tables, for every organisation; app_staff keeps the owner count', async () => {
    const screens = await db.as('app_compliance', { userId: null }, (tx) =>
      tx<{ result: string }[]>`SELECT result FROM compliance.sanctions_screen WHERE id IN (${w.screen}, ${other.screen})`)
    expect(screens.map((s) => s.result)).toEqual(['hit', 'hit'])
    const ubos = await db.as('app_compliance', { userId: null }, (tx) =>
      tx<{ n: number }[]>`SELECT count(*)::int AS n FROM compliance.kyb_ubo WHERE sanctions_screen_id IN (${w.screen}, ${other.screen})`)
    expect(ubos[0].n).toBe(2)
    const owners = await db.as('app_staff', { userId: null }, (tx) =>
      tx<{ n: number }[]>`SELECT count(*)::int AS n FROM compliance.kyb_ubo WHERE tenant_id IN (${w.tenant}, ${other.tenant})`)
    expect(owners[0].n).toBe(2)
    await expect(db.as('app_staff', { userId: null }, (tx) => tx`SELECT result FROM compliance.sanctions_screen LIMIT 1`)).rejects.toMatchObject({ code: '42501' })
  })

  it('app_regulator reads both tables', async () => {
    const [r] = await db.as('app_regulator', { userId: null }, (tx) =>
      tx<{ s: number; u: number }[]>`SELECT (SELECT count(*)::int FROM compliance.sanctions_screen WHERE id = ${w.screen}) AS s,
                                          (SELECT count(*)::int FROM compliance.kyb_ubo WHERE sanctions_screen_id = ${w.screen}) AS u`)
    expect(r).toEqual({ s: 1, u: 1 })
  })

  it('the applicant’s own KYB read still counts its owners — as staff, with no screening field', async () => {
    process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
    process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
    client = await import('@/lib/db/client')
    const { kybChecksForApplicant } = await import('@/lib/queries/auth/onboarding')
    const checks = await kybChecksForApplicant(w.tenant)
    expect(checks.map((c) => c.id)).toEqual([w.check])
    expect(checks[0].uboCount).toBe(1)
    expect(Object.keys(checks[0])).not.toContain('uboFlagged')
    expect(JSON.stringify(checks)).not.toContain('hit')
  })
})
