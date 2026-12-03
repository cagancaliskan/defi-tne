/* domain/identity/tenant-identity.ts — what an identity edit re-opens (SECURITY-R1 SEC-004,
   SEC-030). The database trigger (db/migrations/0044) does the re-opening; this is the same
   rule in TypeScript, and the SQL's event list and comparison forms are pinned to it here. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  addressIdentity,
  anyIdentityChange,
  identityChanges,
  PAYOUT_BLOCKING_EVENTS,
  REKYB_EVENT,
  reKybEvents,
  type TenantIdentity,
} from '@/domain/identity/tenant-identity'

const ON_FILE: TenantIdentity = {
  displayName: 'Northwind Systems Inc',
  registrationNumber: 'C1234567',
  jurisdiction: 'US',
  taxResidency: 'US',
  address: addressIdentity({ line1: '1 Northwind Way', city: 'Seattle', country: 'US', taxId: 'X', reportingFramework: 'asc842' }),
  corporateDomain: 'northwind.example',
}

describe('comparison forms', () => {
  it('reads only the identity half of the address, empty as absent, country upper-cased', () => {
    expect(addressIdentity({ line1: ' 1 A Way ', line2: '', city: 'X', postalCode: null, country: 'us', taxId: 'T', reportingFramework: 'ifrs16' })).toEqual({
      line1: '1 A Way', line2: null, city: 'X', postalCode: null, country: 'US',
    })
    // A legacy row stored as a JSON string reads the same.
    expect(addressIdentity(JSON.stringify({ line1: 'a', country: 'tr' }))).toMatchObject({ line1: 'a', country: 'TR' })
  })

  it('an unchanged save changes nothing — tax id, framework, empty line2, case of domain and country', () => {
    const same: TenantIdentity = {
      ...ON_FILE,
      registrationNumber: ' C1234567 ',
      jurisdiction: 'us',
      address: addressIdentity({ line1: '1 Northwind Way', line2: '', city: 'Seattle', country: 'us', taxId: 'Y', reportingFramework: 'ifrs16' }),
      corporateDomain: 'Northwind.Example',
    }
    expect(anyIdentityChange(identityChanges(ON_FILE, same))).toBe(false)
  })
})

describe('what re-opens KYB', () => {
  it('each field names its event; residency re-opens the jurisdiction check', () => {
    const c = identityChanges(ON_FILE, { ...ON_FILE, displayName: 'Other Holder Ltd', taxResidency: 'AE' })
    expect(c).toMatchObject({ legalName: true, residency: true, jurisdiction: false, address: false })
    expect(reKybEvents(c, 'T2')).toEqual(['legal_name_change', 'jurisdiction_change'])
  })

  it('one event per kind, however many fields share it', () => {
    const c = identityChanges(ON_FILE, { ...ON_FILE, jurisdiction: 'AE', taxResidency: 'AE' })
    expect(reKybEvents(c, 'T1')).toEqual(['jurisdiction_change'])
  })

  it('nothing at T0 — nothing was verified yet', () => {
    expect(reKybEvents(identityChanges(ON_FILE, { ...ON_FILE, displayName: 'X Ltd' }), 'T0')).toEqual([])
  })

  it('a registration, address or domain change each opens its own', () => {
    const c = identityChanges(ON_FILE, {
      ...ON_FILE,
      registrationNumber: 'C999',
      address: addressIdentity({ line1: '2 Other St', city: 'Seattle', country: 'US' }),
      corporateDomain: 'northwind-holdings.example',
    })
    expect(reKybEvents(c, 'T3')).toEqual(['registration_change', 'address_change', 'domain_change'])
  })

  it('the payout hold is the three facts TM4 compares with', () => {
    expect([...PAYOUT_BLOCKING_EVENTS].sort()).toEqual(['jurisdiction_change', 'legal_name_change', 'registration_change'])
  })
})

describe('the SQL says the same', () => {
  const sql = readFileSync(join(process.cwd(), 'db/migrations/0044_tenant_identity_rekyb.sql'), 'utf8')
  const notices = readFileSync(join(process.cwd(), 'lib/actions/onboarding/payout-notices.ts'), 'utf8')

  it('the trigger opens exactly the events REKYB_EVENT names', () => {
    for (const ev of new Set(Object.values(REKYB_EVENT))) expect(sql).toContain(`'${ev}'::text`)
    expect(sql).toMatch(/BEFORE UPDATE OF display_name, registration_number, jurisdiction, tax_residency, registered_address, corporate_domain/)
    expect(sql).toMatch(/IF OLD\.kyb_tier = 'T0' THEN\s+RETURN NEW;/)
  })

  /* W2-L7 (0049, J42): a personal account's changed date of birth, nationality or tax
     identifier opens an `identity_change` check, which holds the payout door exactly as a
     company's rename does — the same three events, and the person's one after them. */
  it('the payout read holds the same three events, and a person\'s identity_change', () => {
    for (const ev of PAYOUT_BLOCKING_EVENTS) expect(notices).toContain(`'${ev}'`)
    expect(notices).toMatch(/event_trigger in \('legal_name_change', 'jurisdiction_change', 'registration_change', 'identity_change'\)/)
    const personal = readFileSync(join(process.cwd(), 'db/migrations/0049_personal_identity.sql'), 'utf8')
    expect(personal).toMatch(/'pending', 'identity_change'/)
  })
})
