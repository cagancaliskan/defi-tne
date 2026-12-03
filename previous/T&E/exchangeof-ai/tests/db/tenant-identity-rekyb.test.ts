/* 0044 · an organisation's identity cannot be rewritten after KYB without KYB seeing it
   (SECURITY-R1 SEC-004, SEC-030, SEC-040).

   Over a clone of the migrated template, as the role the application writes core.tenant with
   (app_staff) and as the migrator (the seed, exempt):
     · above T0, each identity change opens one pending compliance.kyb_check for its event, at
       the tier held — and a second change of the same kind does not open a second;
     · a domain change voids the DNS proof at every tier, and opens a check above T0;
     · a save that changes nothing that is identity (the timezone, the tax id riding in the
       address jsonb, an empty line2, the case of the domain) opens nothing and keeps the proof;
     · T0 re-opens nothing; the migrator is exempt; the tier's own update never fires it. */
import { describe, expect, it } from 'vitest'

import { testDatabase, type Sql } from '../helpers/db'
import { makeTenant } from '../helpers/factories'

const db = testDatabase('tenant_identity_rekyb')

type Check = { event_trigger: string; tier_requested: string; status: string }

async function checks(tenantId: string): Promise<Check[]> {
  return db.migrator<Check[]>`
    SELECT event_trigger, tier_requested::text AS tier_requested, status::text AS status
      FROM compliance.kyb_check WHERE tenant_id = ${tenantId} AND event_trigger IS NOT NULL
     ORDER BY event_trigger`
}

async function proof(tenantId: string): Promise<string | null> {
  const [row] = await db.migrator<{ at: string | null }[]>`SELECT domain_dns_proof_at::text AS at FROM core.tenant WHERE id = ${tenantId}`
  return row.at
}

/** A customer at `tier` with a proved domain and a full address. */
async function tenant(tier: 'T0' | 'T1' | 'T2' | 'T3') {
  const t = await makeTenant(db, { kybTier: tier, name: 'Northwind Systems Inc' })
  await db.migrator`
    UPDATE core.tenant
       SET registration_number = 'C1234567', corporate_domain = 'northwind.example', domain_dns_proof_at = '2026-09-01T00:00:00Z',
           registered_address = '{"line1":"1 Northwind Way","city":"Seattle","postalCode":"98101","country":"US","taxId":"91-1","reportingFramework":"asc842"}'::jsonb
     WHERE id = ${t.id}`
  return t.id
}

const asStaff = <T>(fn: (tx: Sql) => Promise<T>) => db.as('app_staff', { userId: null }, fn)

describe('above T0, an identity change re-opens KYB for what changed', () => {
  it('a rename at T2 opens exactly one pending legal_name_change at T2', async () => {
    const id = await tenant('T2')
    await asStaff((tx) => tx`UPDATE core.tenant SET display_name = 'Other Holder Ltd' WHERE id = ${id}`)
    expect(await checks(id)).toEqual([{ event_trigger: 'legal_name_change', tier_requested: 'T2', status: 'pending' }])
  })

  it('a second rename while the first is pending opens no second check', async () => {
    const id = await tenant('T2')
    await asStaff((tx) => tx`UPDATE core.tenant SET display_name = 'Other Holder Ltd' WHERE id = ${id}`)
    await asStaff((tx) => tx`UPDATE core.tenant SET display_name = 'Northwind Systems Inc' WHERE id = ${id}`)
    expect(await checks(id)).toHaveLength(1)
  })

  it('a cleared check does not stop the next change opening a new one', async () => {
    const id = await tenant('T1')
    await asStaff((tx) => tx`UPDATE core.tenant SET display_name = 'Other Holder Ltd' WHERE id = ${id}`)
    await db.migrator`UPDATE compliance.kyb_check SET status = 'cleared' WHERE tenant_id = ${id}`
    await asStaff((tx) => tx`UPDATE core.tenant SET display_name = 'Northwind Systems Inc' WHERE id = ${id}`)
    const rows = await checks(id)
    expect(rows.map((r) => r.status).sort()).toEqual(['cleared', 'pending'])
  })

  it('jurisdiction and residency are one jurisdiction_change; registration and address their own', async () => {
    const id = await tenant('T3')
    await asStaff(
      (tx) => tx`
        UPDATE core.tenant
           SET jurisdiction = 'AE', tax_residency = 'AE', registration_number = 'DMCC-1',
               registered_address = registered_address || '{"line1":"9 Other St"}'::jsonb
         WHERE id = ${id}`,
    )
    expect((await checks(id)).map((c) => c.event_trigger)).toEqual(['address_change', 'jurisdiction_change', 'registration_change'])
    expect((await checks(id)).every((c) => c.tier_requested === 'T3')).toBe(true)
  })

  it('residency alone is a jurisdiction_change (SEC-030: the book reads it)', async () => {
    const id = await tenant('T2')
    await asStaff((tx) => tx`UPDATE core.tenant SET tax_residency = 'TR' WHERE id = ${id}`)
    expect((await checks(id)).map((c) => c.event_trigger)).toEqual(['jurisdiction_change'])
  })

  it('a domain change voids the proof and opens domain_change', async () => {
    const id = await tenant('T2')
    await asStaff((tx) => tx`UPDATE core.tenant SET corporate_domain = 'northwind-holdings.example' WHERE id = ${id}`)
    expect(await proof(id)).toBeNull()
    expect((await checks(id)).map((c) => c.event_trigger)).toEqual(['domain_change'])
  })
})

describe('what is not an identity change', () => {
  it('the timezone, the tax id and framework in the address jsonb, an empty line2 and the case of the domain', async () => {
    const id = await tenant('T2')
    await asStaff(
      (tx) => tx`
        UPDATE core.tenant
           SET primary_timezone = 'Europe/Istanbul',
               display_name = 'Northwind Systems Inc',
               jurisdiction = 'US',
               corporate_domain = 'Northwind.Example',
               registered_address = '{"line1":" 1 Northwind Way ","line2":"","city":"Seattle","postalCode":"98101","country":"us","taxId":"99-9","reportingFramework":"ifrs16"}'::jsonb
         WHERE id = ${id}`,
    )
    expect(await checks(id)).toEqual([])
    expect(await proof(id)).not.toBeNull()
  })

  it('the tier moving (compliance.apply_kyb_tier) never fires it', async () => {
    const id = await tenant('T1')
    await asStaff((tx) => tx`UPDATE core.tenant SET kyb_tier = 'T0' WHERE id = ${id}`)
    expect(await checks(id)).toEqual([])
  })
})

describe('T0 and the migrator', () => {
  it('at T0 a rename opens nothing, but a domain change still voids the proof', async () => {
    const id = await tenant('T0')
    await asStaff((tx) => tx`UPDATE core.tenant SET display_name = 'Other Holder Ltd', corporate_domain = 'other.example' WHERE id = ${id}`)
    expect(await checks(id)).toEqual([])
    expect(await proof(id)).toBeNull()
  })

  it('the migrator (DDL, the seed) is exempt: no check, the proof kept', async () => {
    const id = await tenant('T2')
    await db.migrator`UPDATE core.tenant SET display_name = 'Seeded Name Ltd', corporate_domain = 'seeded.example' WHERE id = ${id}`
    expect(await checks(id)).toEqual([])
    expect(await proof(id)).not.toBeNull()
  })

  it('the function is not callable by PUBLIC and pins its search_path', async () => {
    const [row] = await db.migrator<{ pub: boolean; cfg: string[] | null }[]>`
      SELECT has_function_privilege('public', 'core.tenant_identity_rekyb()', 'EXECUTE') AS pub, p.proconfig AS cfg
        FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'core' AND p.proname = 'tenant_identity_rekyb'`
    expect(row.pub).toBe(false)
    expect(row.cfg).toEqual(['search_path=pg_catalog, pg_temp'])
  })
})
