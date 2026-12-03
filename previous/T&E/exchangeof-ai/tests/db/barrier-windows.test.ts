/* Two barrier windows 0030 closes (ADR-10, Invariant 12, Invariant 14).

   1. app_index held SELECT on every column of core.tenant (0012 + 0013 index_r USING true):
      the index administrator read every organisation's registered address, registration
      number, jurisdiction, tax residency and corporate domain. The index needs four columns
      — id, display_name, org_type, kyb_tier — for the contributor register, the oversight
      roster, the licence book and the tenant picker. It now holds exactly those, and the
      real index read functions (lib/queries/index/read.ts) still run as app_index.
   2. app_staff read the index's own documents through core.document staff_r USING (true):
      oversight minutes, barrier-test findings, methodology proposals, the cessation policy.
      A restrictive policy hides every `index.*` row from staff; everything else staff read
      before is still readable, the index still reads its own, and the regulator keeps
      reg_r (ADR-10).
   3. SECURITY-R2 SEC2-035 (0709): the licence picker listed every customer by display_name, and a
      personal account's display name is its holder's legal name. The index now names a customer
      through `index.v_licence_holder` — a company by name, a personal account by a short opaque
      ref — and the tenant picker and the licence book never carry the holder's name. app_index
      still reads 0030's four columns of core.tenant and not `account_kind`. */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeDocument, makeTenant, makeUser, singletonTenant } from '../helpers/factories'
import { CLONE_PREFIX } from '../helpers/global-setup'

vi.mock('next/cache', () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }))

const LABEL = 'barrier_windows'
const db = testDatabase(LABEL)
const CLONE = `${CLONE_PREFIX}${LABEL}_1`

function onClone(url: string | undefined): string {
  const u = new URL(url as string)
  u.pathname = `/${CLONE}`
  return u.toString()
}

const INDEX_TENANT_COLUMNS = ['display_name', 'id', 'kyb_tier', 'org_type']

type Mod = {
  read: typeof import('@/lib/queries/index/read')
  sql: typeof import('@/lib/queries/index/sql')
}
let m: Mod

let customer: string
let staffTenant: string
let indexUser: string
let indexMinutes: string
let indexBarrierTest: string
let platformNotice: string
let deskBaseline: string
let personal: string

/** A personal account's display name is its holder's name (0048, D6). */
const HOLDER = 'Ayşe Yılmaz'

async function code(p: Promise<unknown>): Promise<string | null> {
  try {
    await p
    return null
  } catch (e) {
    return (e as { code?: string }).code ?? 'unknown'
  }
}

beforeAll(async () => {
  process.env.DATABASE_URL = onClone(process.env.DATABASE_URL)
  process.env.DATABASE_MIGRATOR_URL = onClone(process.env.DATABASE_MIGRATOR_URL)
  m = {
    read: await import('@/lib/queries/index/read'),
    sql: await import('@/lib/queries/index/sql'),
  }

  customer = (await makeTenant(db, { kybTier: 'T2', name: 'Barrier Customer' })).id
  staffTenant = (await singletonTenant(db, 'te_staff')).id
  await singletonTenant(db, 'benchmark_admin')
  indexUser = await makeUser(db)

  await db.migrator`INSERT INTO index.contributor (tenant_id, signed_at) VALUES (${customer}, now())`
  await db.migrator`INSERT INTO index.oversight_member (user_id, display_name, independent, provider_tenant_id, appointed_at)
                    VALUES (${indexUser}, 'Barrier Member', true, ${customer}, now())`

  indexMinutes = await makeDocument(db, null, 'index.minutes')
  indexBarrierTest = await makeDocument(db, null, 'index.barrier_test')
  platformNotice = await makeDocument(db, null, 'platform_notice')
  deskBaseline = await makeDocument(db, customer, 'desk_baseline')

  personal = (await makeTenant(db, { kybTier: 'T1', name: HOLDER })).id
  await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${personal}`
  await db.migrator`INSERT INTO index.licence (tenant_id, kind) VALUES (${personal}, 'terminal'), (${customer}, 'feed')`
}, 60_000)

describe('0030 · app_index reads four columns of core.tenant', () => {
  it('holds a column grant on exactly id, display_name, org_type, kyb_tier — no table grant', async () => {
    const [t] = await db.admin<{ table_select: boolean }[]>`SELECT has_table_privilege('app_index', 'core.tenant', 'SELECT') AS table_select`
    expect(t.table_select).toBe(false)
    const cols = await db.admin<{ column_name: string }[]>`
      SELECT a.attname AS column_name
        FROM pg_attribute a
       WHERE a.attrelid = 'core.tenant'::regclass AND a.attnum > 0 AND NOT a.attisdropped
         AND has_column_privilege('app_index', 'core.tenant', a.attname, 'SELECT')
       ORDER BY 1`
    expect(cols.map((c) => c.column_name)).toEqual(INDEX_TENANT_COLUMNS)
  })

  it('reads the four columns', async () => {
    const rows = await db.as('app_index', { userId: indexUser }, (tx) =>
      tx<{ id: string; display_name: string }[]>`SELECT id::text, display_name, org_type::text, kyb_tier::text FROM core.tenant WHERE id = ${customer}`)
    expect(rows).toHaveLength(1)
    expect(rows[0].display_name).toBe('Barrier Customer')
  })

  it.each([
    'registered_address',
    'jurisdiction',
    'tax_residency',
    'slug',
  ])('refuses %s with 42501', async (col) => {
    expect(await code(db.as('app_index', { userId: indexUser }, (tx) => tx.unsafe(`SELECT ${col} FROM core.tenant LIMIT 1`)))).toBe('42501')
  })

  it('refuses SELECT * with 42501', async () => {
    expect(await code(db.as('app_index', { userId: indexUser }, (tx) => tx`SELECT * FROM core.tenant LIMIT 1`))).toBe('42501')
  })

  it('staff and the regulator still read the registered address', async () => {
    for (const role of ['app_staff', 'app_regulator'] as const) {
      const rows = await db.as(role, { userId: indexUser }, (tx) => tx<{ a: unknown }[]>`SELECT registered_address AS a FROM core.tenant WHERE id = ${customer}`)
      expect(rows, role).toHaveLength(1)
    }
  })

  it('the index read functions still run as app_index (contributors, oversight roster, licences, tenant picker)', async () => {
    const out = await m.sql.asIndex(indexUser, async (tx) => ({
      contributors: await m.read.contributors(tx),
      members: await m.read.oversightMembers(tx),
      licences: await m.read.licences(tx),
      tenants: await m.read.customerTenants(tx),
    }))
    expect(out.contributors.map((c) => c.tenantName)).toContain('Barrier Customer')
    expect(out.contributors.find((c) => c.tenantId === customer)?.kybTier).toBe('T2')
    expect(out.members.find((r) => r.providerTenantId === customer)?.providerName).toBe('Barrier Customer')
    expect(Array.isArray(out.licences)).toBe(true)
    expect(out.tenants.map((t) => t.id)).toContain(customer)
  })
})

describe('0030 · app_staff never reads an index.* document', () => {
  const ids = async (role: 'app_staff' | 'app_index' | 'app_regulator') =>
    new Set((await db.as(role, { userId: indexUser, tenantId: role === 'app_staff' ? staffTenant : null }, (tx) => tx<{ id: string }[]>`SELECT id::text FROM core.document`)).map((r) => r.id))

  it('staff: the index minutes and barrier-test findings are gone; platform and customer documents stay', async () => {
    const seen = await ids('app_staff')
    expect(seen.has(indexMinutes), 'index.minutes').toBe(false)
    expect(seen.has(indexBarrierTest), 'index.barrier_test').toBe(false)
    expect(seen.has(platformNotice), 'platform notice').toBe(true)
    expect(seen.has(deskBaseline), 'desk baseline').toBe(true)
  })

  it('staff: a direct read by id returns zero rows, not the row', async () => {
    const rows = await db.as('app_staff', { userId: indexUser }, (tx) => tx`SELECT kind FROM core.document WHERE id = ${indexMinutes}`)
    expect(rows).toHaveLength(0)
  })

  it('the index still reads its own documents, and the regulator reads them (reg_r)', async () => {
    const index = await ids('app_index')
    expect(index.has(indexMinutes)).toBe(true)
    expect(index.has(indexBarrierTest)).toBe(true)
    const regulator = await ids('app_regulator')
    expect(regulator.has(indexMinutes)).toBe(true)
  })

  it('staff still register their own documents (INSERT … RETURNING passes the restrictive policy)', async () => {
    const [doc] = await db.as('app_staff', { userId: indexUser }, (tx) =>
      tx<{ id: string }[]>`INSERT INTO core.document (tenant_id, kind, storage_key, sha256) VALUES (${customer}, 'desk_recovery_evidence', 'blob/staff/w', ${'e'.repeat(64)}) RETURNING id::text`)
    expect(doc.id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('the policy is restrictive and named, so recreating staff_r / staff_w cannot reopen it', async () => {
    const rows = await db.admin<{ permissive: string; roles: string[]; cmd: string; qual: string }[]>`
      SELECT permissive, roles::text[] AS roles, cmd, qual FROM pg_policies
       WHERE schemaname = 'core' AND tablename = 'document' AND policyname = 'staff_no_index_documents'`
    expect(rows).toHaveLength(1)
    expect(rows[0].permissive).toBe('RESTRICTIVE')
    expect(rows[0].roles).toEqual(['app_staff'])
    expect(rows[0].cmd).toBe('SELECT')
    expect(rows[0].qual).toContain('index.%')
  })
})

describe('0709 · the licence picker never names a personal account’s holder (SEC2-035)', () => {
  const ref = () => personal.slice(-8)

  it('customerTenants, as app_index: the company by name, the personal account by its ref, companies first', async () => {
    const tenants = await m.sql.asIndex(indexUser, (tx) => m.read.customerTenants(tx))
    expect(tenants.find((t) => t.id === customer)).toEqual({ id: customer, name: 'Barrier Customer', personalRef: null })
    expect(tenants.find((t) => t.id === personal)).toEqual({ id: personal, name: ref(), personalRef: ref() })
    expect(ref()).toMatch(/^[0-9a-f]{8}$/)
    expect(JSON.stringify(tenants)).not.toContain(HOLDER)
    // The order says nothing about a name the list does not show: every company before every ref.
    const firstRef = tenants.findIndex((t) => t.personalRef !== null)
    expect(tenants.slice(firstRef).every((t) => t.personalRef !== null)).toBe(true)
  })

  it('licences, as app_index: the personal holder by its ref, the company by name', async () => {
    const rows = await m.sql.asIndex(indexUser, (tx) => m.read.licences(tx))
    expect(rows.find((r) => r.tenantId === personal)).toMatchObject({ tenantName: ref(), personalRef: ref(), kind: 'terminal' })
    expect(rows.find((r) => r.tenantId === customer)).toMatchObject({ tenantName: 'Barrier Customer', personalRef: null, kind: 'feed' })
    expect(JSON.stringify(rows)).not.toContain(HOLDER)
  })

  it('index.v_licence_holder: NULL name for a personal account; app_index and the regulator read it, the tenant and staff do not', async () => {
    const rows = await db.as('app_index', { userId: indexUser }, (tx) =>
      tx<{ id: string; name: string | null; personal_ref: string | null }[]>`SELECT id::text, name, personal_ref FROM index.v_licence_holder WHERE id IN (${personal}, ${customer}) ORDER BY name NULLS LAST`)
    expect(rows).toEqual([
      { id: customer, name: 'Barrier Customer', personal_ref: null },
      { id: personal, name: null, personal_ref: personal.slice(-8) },
    ])
    const reg = await db.as('app_regulator', { userId: indexUser }, (tx) => tx<{ n: number }[]>`SELECT count(*)::int AS n FROM index.v_licence_holder WHERE id = ${personal}`)
    expect(reg[0].n).toBe(1)
    expect(await code(db.as('app_tenant', { tenantId: personal }, (tx) => tx`SELECT 1 FROM index.v_licence_holder LIMIT 1`))).toBe('42501')
    expect(await code(db.as('app_staff', { userId: indexUser }, (tx) => tx`SELECT 1 FROM index.v_licence_holder LIMIT 1`))).toBe('42501')
  })

  it('app_index still cannot read account_kind itself — the view answers the one question', async () => {
    expect(await code(db.as('app_index', { userId: indexUser }, (tx) => tx`SELECT account_kind FROM core.tenant LIMIT 1`))).toBe('42501')
  })
})
