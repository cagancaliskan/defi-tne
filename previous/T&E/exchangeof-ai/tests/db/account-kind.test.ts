/* 0048 · who an account is for, and how it was admitted (DECISIONS-SPEC D6, D9; W2 C0).

   Over a clone of the migrated template:
     · every tenant is a `company` unless it says otherwise, and only a CUSTOMER may be
       `personal` (the CHECK);
     · the kind is fixed at creation — app_staff, the role that writes core.tenant, cannot change
       it (`account_kind_fixed`, 42501); naming the column with its own value is not a change;
       the migrator (DDL, the seed) may;
     · `admission_basis` takes the five honest bases or NULL (a tenant from before 0048);
     · the tenant reads its own kind and basis; app_index keeps 0030's four columns and reads
       neither;
     · core.waitlist_entry carries the sign-up's kind, basis and declarations, with defaults that
       keep today's sign-up rows valid (the declaration itself is 0049's to require), and refuses
       a basis nobody applies on. */
import { describe, expect, it } from 'vitest'

import { testDatabase, type Sql } from '../helpers/db'
import { makeTenant } from '../helpers/factories'

const db = testDatabase('account_kind')

const asStaff = <T>(fn: (tx: Sql) => Promise<T>) => db.as('app_staff', { userId: null }, fn)

async function kindOf(id: string): Promise<{ account_kind: string; admission_basis: string | null }> {
  const [row] = await db.migrator<{ account_kind: string; admission_basis: string | null }[]>`
    SELECT account_kind::text AS account_kind, admission_basis FROM core.tenant WHERE id = ${id}`
  return row
}

describe('core.tenant.account_kind', () => {
  it('defaults to company, with no admission basis on a tenant made the old way', async () => {
    const t = await makeTenant(db)
    expect(await kindOf(t.id)).toEqual({ account_kind: 'company', admission_basis: null })
  })

  it('only a customer may be personal (the CHECK)', async () => {
    const customer = await makeTenant(db)
    await db.migrator`UPDATE core.tenant SET account_kind = 'personal', admission_basis = 'personal_email' WHERE id = ${customer.id}`
    expect(await kindOf(customer.id)).toEqual({ account_kind: 'personal', admission_basis: 'personal_email' })
    for (const orgType of ['provider', 'te_staff', 'benchmark_admin', 'regulator_readonly'] as const) {
      const other = await makeTenant(db, { orgType })
      await expect(db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${other.id}`, orgType).rejects.toMatchObject({ code: '23514' })
    }
  })

  it('is fixed at creation: app_staff cannot change it, in either direction', async () => {
    const t = await makeTenant(db)
    await expect(asStaff((tx) => tx`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${t.id}`)).rejects.toMatchObject({
      code: '42501',
      message: expect.stringMatching(/^account_kind_fixed/),
    })
    await db.migrator`UPDATE core.tenant SET account_kind = 'personal' WHERE id = ${t.id}`
    await expect(asStaff((tx) => tx`UPDATE core.tenant SET account_kind = 'company' WHERE id = ${t.id}`)).rejects.toMatchObject({ code: '42501' })
    expect((await kindOf(t.id)).account_kind).toBe('personal')
  })

  it('an update that names the kind and keeps it, or leaves it alone, passes', async () => {
    const t = await makeTenant(db)
    await asStaff((tx) => tx`UPDATE core.tenant SET account_kind = 'company', display_name = 'Renamed Ltd' WHERE id = ${t.id}`)
    await asStaff((tx) => tx`UPDATE core.tenant SET admission_basis = 'representative_check' WHERE id = ${t.id}`)
    expect(await kindOf(t.id)).toEqual({ account_kind: 'company', admission_basis: 'representative_check' })
  })

  it('admission_basis takes the five bases or NULL, nothing else', async () => {
    const t = await makeTenant(db)
    for (const basis of ['domain_proof', 'representative_check', 'personal_email', 'invitation', 'seed']) {
      await db.migrator`UPDATE core.tenant SET admission_basis = ${basis} WHERE id = ${t.id}`
    }
    await expect(db.migrator`UPDATE core.tenant SET admission_basis = 'free_mail' WHERE id = ${t.id}`).rejects.toMatchObject({ code: '23514' })
  })

  it('the tenant reads its own kind and basis; the index administrator reads neither', async () => {
    const t = await makeTenant(db)
    await db.migrator`UPDATE core.tenant SET admission_basis = 'domain_proof' WHERE id = ${t.id}`
    const own = await db.as('app_tenant', { tenantId: t.id, roleSlug: 'owner' }, (tx) =>
      tx<{ account_kind: string; admission_basis: string | null }[]>`SELECT account_kind::text AS account_kind, admission_basis FROM core.tenant WHERE id = ${t.id}`)
    expect(own).toEqual([{ account_kind: 'company', admission_basis: 'domain_proof' }])
    await expect(db.as('app_index', {}, (tx) => tx`SELECT account_kind FROM core.tenant WHERE id = ${t.id}`)).rejects.toMatchObject({ code: '42501' })
    await expect(db.as('app_index', {}, (tx) => tx`SELECT admission_basis FROM core.tenant WHERE id = ${t.id}`)).rejects.toMatchObject({ code: '42501' })
    // 0030's four columns still read.
    const four = await db.as('app_index', {}, (tx) => tx`SELECT id, display_name, org_type, kyb_tier FROM core.tenant WHERE id = ${t.id}`)
    expect(four).toHaveLength(1)
  })
})

describe('core.waitlist_entry — the sign-up\'s kind, basis and declarations', () => {
  /* Since 0049 (D7) the sign-up stamps the company's "I can act for it" declaration
     (lib/actions/auth/sign-up.ts), and an entry without it is refused
     (tests/db/personal-identity.test.ts). The kind and the basis still come from the defaults. */
  it('keeps a row written the way today\'s sign-up writes it valid: a company, on the domain basis, its one declaration made', async () => {
    const [row] = await asStaff((tx) =>
      tx<{ account_kind: string; admission_basis: string; acts: boolean; business: string | null; consent: string | null }[]>`
        INSERT INTO core.waitlist_entry (email, company, corporate_domain, acts_for_company_declared_at)
        VALUES ('applicant@northwind.example', 'Northwind', 'northwind.example', ops.now())
        RETURNING account_kind::text AS account_kind, admission_basis, acts_for_company_declared_at IS NOT NULL AS acts,
                  business_use_declared_at AS business, representative_liveness_consent_at AS consent`)
    expect(row).toEqual({ account_kind: 'company', admission_basis: 'domain_proof', acts: true, business: null, consent: null })
  })

  it('takes a personal applicant on a free-mail address, and the registry path\'s references', async () => {
    const [row] = await asStaff((tx) =>
      tx<{ account_kind: string; admission_basis: string }[]>`
        INSERT INTO core.waitlist_entry (email, account_kind, admission_basis, business_use_declared_at)
        VALUES ('deniz@gmail.com', 'personal', 'personal_email', ops.now())
        RETURNING account_kind::text AS account_kind, admission_basis`)
    expect(row).toEqual({ account_kind: 'personal', admission_basis: 'personal_email' })
    await asStaff((tx) => tx`
      INSERT INTO core.waitlist_entry (email, company, admission_basis, registration_number, representative_case_ref,
                                       representative_liveness_ref, representative_liveness_consent_at, acts_for_company_declared_at)
      VALUES ('ayse@gmail.com', 'Demir Yazılım', 'representative_check', '123456', 'case-1', 'live-1', ops.now(), ops.now())`)
  })

  it('refuses a basis nobody applies on (an invitation or the seed is never applied for)', async () => {
    // Declared, so 0049's declaration trigger passes it and the refusal is the basis CHECK's own.
    for (const basis of ['invitation', 'seed', 'free_mail']) {
      await expect(
        asStaff((tx) => tx`INSERT INTO core.waitlist_entry (email, admission_basis, acts_for_company_declared_at) VALUES (${`x-${basis}@example.com`}, ${basis}, ops.now())`),
        basis,
      ).rejects.toMatchObject({ code: '23514', constraint_name: 'waitlist_admission_basis_known' })
    }
  })
})
