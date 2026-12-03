/* `updateOrganizationAction` (lib/actions/auth/organization.ts) — /settings/org, SECURITY-R1
   SEC-004 (24 Sep 2026).

   The database opens the re-KYB checks now (db/migrations/0044; tests/db/tenant-identity-rekyb
   pins it). What this file pins is what the ACTION does around the write:
     · it no longer inserts a `compliance.kyb_check` of its own;
     · above T0 an identity change answers `saved_re_kyb`, a save that changes no identity
       answers `saved` (the tax id and framework in the address jsonb are merged, not dropped);
     · a changed identity needs a step-up in the last ten minutes (`step_up_required`, nothing
       written) — a timezone change does not;
     · the organisation's chain records which fields changed (booleans only), the staff chain
       the values; the owners and admins are told (`org_identity_changed`);
     · a legal name with a line break is invalid (SEC-039). */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SystemClock } from '@/lib/clock'

const h = vi.hoisted(() => ({
  audited: [] as { tenantId: string | null; action: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; values: unknown[] }[],
  notices: [] as Record<string, unknown>[],
  tenant: null as Record<string, unknown> | null,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Dana Whitfield',
    email: 'northwind-owner@northwind.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Northwind Systems Inc',
    role: 'owner' as string,
    orgType: 'customer',
    kybTier: 'T2',
    memberships: [],
    impersonatedBy: null as string | null,
    ip: '203.0.113.7',
    stepUpAt: null as string | null,
  },
}))

class NotSignedIn extends Error {
  constructor() {
    super('not_signed_in')
    this.name = 'NotSignedIn'
  }
}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.name = 'NotPermitted'
    this.code = code
  }
}

vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { tenantId: string | null; action: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ tenantId: i.tenantId, action: i.action, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => { throw new Error('no database') },
  authSql: () => { throw new Error('no database') },
  migratorSql: () => { throw new Error('no database') },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/auth/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?').replace(/\s+/g, ' ').trim(), values }),
  rows: async (_tx: unknown, q: { text: string }) => (q.text.includes('from core.tenant') ? (h.tenant ? [h.tenant] : []) : []),
  asStaff: async (_u: unknown, fn: (tx: unknown) => Promise<unknown>) =>
    fn({ execute: async (q: { text: string; values: unknown[] }) => { h.executed.push(q) } }),
  toIso: (v: unknown) => (v == null ? null : String(v)),
}))
vi.mock('@/lib/notify/security', () => ({
  notifySecurity: async (n: Record<string, unknown>) => {
    h.notices.push(n)
    return { queued: 1, failed: 0 }
  },
}))

const { updateOrganizationAction } = await import('@/lib/actions/auth/organization')

const ON_FILE = {
  kyb_tier: 'T2',
  display_name: 'Northwind Systems Inc',
  registration_number: 'C1234567',
  jurisdiction: 'US',
  tax_residency: 'US',
  registered_address: { line1: '1 Northwind Way', city: 'Seattle', postalCode: '98101', country: 'US', taxId: '91-1', reportingFramework: 'asc842' },
  corporate_domain: 'northwind.example',
}

/** What the settings form posts for the organisation on file, with `over` applied. */
const save = (over: Record<string, string> = {}) => {
  const f = new FormData()
  const fields: Record<string, string> = {
    displayName: 'Northwind Systems Inc',
    registrationNumber: 'C1234567',
    jurisdiction: 'US',
    taxResidency: 'US',
    addressLine1: '1 Northwind Way',
    addressLine2: '',
    addressCity: 'Seattle',
    addressPostalCode: '98101',
    addressCountry: 'US',
    primaryTimezone: 'America/Los_Angeles',
    corporateDomain: 'northwind.example',
    idempotencyKey: 'org-key-0001',
    ...over,
  }
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return updateOrganizationAction({ status: 'idle' }, f)
}
const writes = () => h.executed.filter((q) => q.text.startsWith('update core.tenant') || q.text.startsWith('insert'))

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.notices.length = 0
  h.tenant = { ...ON_FILE }
  h.session.stepUpAt = new SystemClock().iso()
  h.session.impersonatedBy = null
})

describe('what an edit answers', () => {
  it('a timezone change is `saved`, needs no step-up, and tells nobody', async () => {
    h.session.stepUpAt = null
    expect(await save({ primaryTimezone: 'Europe/Istanbul' })).toMatchObject({ status: 'ok', code: 'saved' })
    expect(h.notices).toHaveLength(0)
    expect(h.audited.filter((a) => a.tenantId === null)).toHaveLength(0)
  })

  it('a rename above T0 is `saved_re_kyb`, and the action opens no check of its own (0044 does)', async () => {
    expect(await save({ displayName: 'Other Holder Ltd' })).toMatchObject({ status: 'ok', code: 'saved_re_kyb' })
    expect(h.executed.some((q) => q.text.includes('compliance.kyb_check'))).toBe(false)
    expect(h.executed.some((q) => q.text.startsWith('update auth.organization set name'))).toBe(true)
  })

  it('a rename at T0 saves without re-opening anything', async () => {
    h.tenant = { ...ON_FILE, kyb_tier: 'T0' }
    expect(await save({ displayName: 'Other Holder Ltd' })).toMatchObject({ status: 'ok', code: 'saved' })
  })

  it('merges the address into the stored object, so the tax id and framework are kept', async () => {
    await save()
    const update = h.executed.find((q) => q.text.startsWith('update core.tenant')) as { text: string }
    expect(update.text).toContain("|| ?::jsonb")
  })
})

describe('SEC-011: a changed identity is confirmed first', () => {
  it('refuses `step_up_required` with nothing written, and audits the refusal', async () => {
    h.session.stepUpAt = null
    expect(await save({ jurisdiction: 'AE', taxResidency: 'AE' })).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(writes()).toHaveLength(0)
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'step_up_required', confirmedBefore: false })
  })

  it('a confirmation older than ten minutes is not a confirmation', async () => {
    h.session.stepUpAt = '2020-01-01T00:00:00.000Z'
    expect(await save({ displayName: 'Other Holder Ltd' })).toMatchObject({ status: 'refused', code: 'step_up_required' })
  })
})

describe('what the chains and the notices carry', () => {
  it('the organisation’s chain says which fields changed, never the values', async () => {
    await save({ displayName: 'Other Holder Ltd', corporateDomain: 'other.example' })
    const own = h.audited.find((a) => a.tenantId === h.session.organizationId && a.action === 'auth.organization.update' && 'reKyb' in (a.meta ?? {}))
    expect(own?.meta).toEqual({
      legalNameChanged: true,
      registrationChanged: false,
      jurisdictionChanged: false,
      residencyChanged: false,
      addressChanged: false,
      domainChanged: true,
      reKyb: true,
    })
    expect(JSON.stringify(h.audited.filter((a) => a.tenantId !== null))).not.toContain('Other Holder Ltd')
  })

  it('the staff chain keeps the old and new values beside the events', async () => {
    await save({ displayName: 'Other Holder Ltd' })
    const staff = h.audited.find((a) => a.tenantId === null)
    expect(staff?.meta).toMatchObject({
      tenantId: h.session.organizationId,
      kybTier: 'T2',
      reKybEvents: 'legal_name_change',
      legalNameBefore: 'Northwind Systems Inc',
      legalNameAfter: 'Other Holder Ltd',
      domainBefore: null,
    })
  })

  it('the owners and admins are told, against the organisation’s audit row', async () => {
    await save({ displayName: 'Other Holder Ltd' })
    expect(h.notices).toHaveLength(1)
    expect(h.notices[0]).toMatchObject({ event: 'org_identity_changed', tenantId: h.session.organizationId, actorUserId: h.session.userId })
    expect(h.notices[0].auditRowId).toMatch(/^audit-/)
  })
})

describe('SEC-039', () => {
  it('a legal name with a line break is invalid, and nothing is written', async () => {
    expect((await save({ displayName: 'Northwind\r\nSystems' })).status).toBe('invalid')
    expect(writes()).toHaveLength(0)
  })

  it('a domain that is not a hostname is invalid', async () => {
    expect((await save({ corporateDomain: 'not a domain' })).status).toBe('invalid')
  })
})
