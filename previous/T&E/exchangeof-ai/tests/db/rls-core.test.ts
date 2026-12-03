/* Invariant 14 · row-level security, exercised through the same door the application uses:
   a transaction on the app_login connection with SET LOCAL ROLE and the app.* GUCs.
   (P2 owns tests/db/rls.test.ts and the auth-session half of this; this file is the schema
   half — the policies themselves.) */
import { describe, expect, it } from 'vitest'
import { testDatabase } from '../helpers/db'
import { makeCommitment, makeInstrumentRule, makeListing, makeSlice, makeTenant, makeUser } from '../helpers/factories'

const db = testDatabase('rls-core')

describe('FORCE row level security is on every tenant table', () => {
  it('leaves none enabled-but-not-forced', async () => {
    const rows = await db.migrator<{ schema: string; table: string; enabled: boolean; forced: boolean }[]>`
      SELECT n.nspname AS schema, c.relname AS table, c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE c.relkind = 'r'
         AND n.nspname IN ('core','register','desk','market','compliance','ledger','index','ops')
         AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped)
    `
    expect(rows.length).toBeGreaterThan(30)
    expect(rows.filter((r) => !r.enabled || !r.forced)).toEqual([])
  })
})

describe('a session with no tenant sees nothing', () => {
  it('leaves app.tenant_id unset on a fresh connection', async () => {
    const [row] = await db.login<{ v: string | null }[]>`SELECT current_setting('app.tenant_id', true) AS v`
    expect(row.v ?? null).toBeNull()
  })

  it('returns zero rows rather than every row', async () => {
    const t = await makeTenant(db)
    await makeCommitment(db, t.id)
    const n = await db.login.begin(async (tx) => {
      await tx.unsafe('SET LOCAL ROLE app_tenant')
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.commitment`
      return rows[0].n
    })
    expect(n).toBe(0)
  })
})

describe('cross-tenant reads and writes', () => {
  it('shows a tenant only its own commitments', async () => {
    const a = await makeTenant(db)
    const b = await makeTenant(db)
    await makeCommitment(db, a.id)
    await makeCommitment(db, b.id)
    await makeCommitment(db, b.id)

    const seen = await db.as('app_tenant', { tenantId: a.id }, async (tx) => {
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.commitment`
      return rows[0].n
    })
    expect(seen).toBe(1)
  })

  it('returns zero rows when a tenant asks for another tenant by id', async () => {
    const a = await makeTenant(db)
    const b = await makeTenant(db)
    const c = await makeCommitment(db, b.id)
    const rows = await db.as('app_tenant', { tenantId: a.id }, async (tx) => tx`SELECT id FROM register.commitment WHERE id = ${c}`)
    expect(rows).toHaveLength(0)
  })

  it('refuses an INSERT that carries a foreign tenant_id', async () => {
    const a = await makeTenant(db)
    const b = await makeTenant(db)
    await expect(
      db.as('app_tenant', { tenantId: a.id }, async (tx) => {
        await tx`
          INSERT INTO register.usage_line (tenant_id, source_id, source_line_id, occurred_on, provider, quantity, unit, cost, currency)
          VALUES (${b.id}, 's', 'l', '2026-09-01', 'openai', 1, 'token', '1.000000', 'USD')
        `
      }),
    ).rejects.toMatchObject({ code: '42501' })
  })

  it('lets staff read every tenant', async () => {
    const a = await makeTenant(db)
    const b = await makeTenant(db)
    await makeCommitment(db, a.id)
    await makeCommitment(db, b.id)
    const n = await db.as('app_staff', {}, async (tx) => {
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.commitment`
      return rows[0].n
    })
    expect(n).toBeGreaterThanOrEqual(2)
  })

  it('lets the regulator read and write nothing', async () => {
    const a = await makeTenant(db)
    await makeCommitment(db, a.id)
    const n = await db.as('app_regulator', {}, async (tx) => {
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM register.commitment`
      return rows[0].n
    })
    expect(n).toBeGreaterThanOrEqual(1)
    await expect(
      db.as('app_regulator', {}, async (tx) => {
        await tx`UPDATE register.commitment SET label = 'nope'`
      }),
    ).rejects.toMatchObject({ code: '42501' })
  })
})

describe('two-tenant market rows admit either side (party_rw)', () => {
  it('lets the buyer read the slice it bought, and no other', async () => {
    const seller = await makeTenant(db, { kybTier: 'T2' })
    const buyer = await makeTenant(db, { kybTier: 'T1' })
    const other = await makeTenant(db, { kybTier: 'T1' })
    const c = await makeCommitment(db, seller.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, seller.id, c, r, { state: 'listed' })
    await makeSlice(db, l, seller.id, buyer.id)

    const asBuyer = await db.as('app_tenant', { tenantId: buyer.id }, async (tx) => {
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.slice`
      return rows[0].n
    })
    expect(asBuyer).toBe(1)

    const asOther = await db.as('app_tenant', { tenantId: other.id }, async (tx) => {
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.slice`
      return rows[0].n
    })
    expect(asOther).toBe(0)
  })
})

describe('a provider org reads only what is addressed to it (ADR-10)', () => {
  it('sees its own consent requests and nothing else', async () => {
    const seller = await makeTenant(db, { kybTier: 'T2' })
    const buyer = await makeTenant(db, { kybTier: 'T1' })
    const provider = await makeTenant(db, { orgType: 'provider' })
    const otherProvider = await makeTenant(db, { orgType: 'provider' })
    const c = await makeCommitment(db, seller.id)
    const r = await makeInstrumentRule(db)
    const l = await makeListing(db, seller.id, c, r, { state: 'listed' })
    const sl = await makeSlice(db, l, seller.id, buyer.id)
    const u = await makeUser(db)
    const [auth] = await db.migrator<{ id: string }[]>`
      INSERT INTO market.consent_authority (provider, instrument, provider_tenant_id, person_name, channel_established_independently, verified_at, provider_user_id)
      VALUES ('azure_foundry', 'azure_ptu', ${provider.id}, 'A. Person', true, ops.now(), ${u}) RETURNING id
    `
    await db.migrator`
      INSERT INTO market.consent_request (tenant_id, listing_id, slice_id, authority_id, channel)
      VALUES (${seller.id}, ${l}, ${sl}, ${auth.id}, 'email')
    `

    const mine = await db.as('app_tenant', { tenantId: provider.id }, async (tx) => {
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.consent_request`
      return rows[0].n
    })
    expect(mine).toBe(1)

    const theirs = await db.as('app_tenant', { tenantId: otherProvider.id }, async (tx) => {
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.consent_request`
      return rows[0].n
    })
    expect(theirs).toBe(0)

    // …and the slice it is about, but not the listing's other business.
    const slices = await db.as('app_tenant', { tenantId: provider.id }, async (tx) => {
      const rows = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM market.slice`
      return rows[0].n
    })
    expect(slices).toBe(1)
  })
})
