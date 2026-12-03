/* `saveProfileAction` (lib/actions/onboarding/profile.ts) — onboarding step 1, SECURITY-R1
   SEC-004 (24 Sep 2026).

   The profile rewrote the legal name, registration, jurisdiction, residency, address and
   domain at ANY tier with no KYB check — the first move of "rename, add a third party's bank
   account, rename back". Pinned here:
     · above T0 an identity edit is refused `profile_locked_use_settings` and nothing is
       written; a save that changes no identity (the tax id, the framework, the timezone) still
       saves;
     · at T0 the first save is the declaration (no step-up); a later identity edit needs a
       step-up and tells the owners and admins;
     · the legal name renames `auth.organization` too;
     · the organisation's chain gets booleans, the staff chain the values.

   SECURITY-R2 (26 Sep 2026, SEC2-L1):
     · SEC2-009 — an identity edit while a KYB check is pending is `kyb_in_review`, nothing
       written; a save that changes no identity still saves;
     · SEC2-010 — a named registration number is put to 0050's DEFINER; a collision is a staff-chain
       row and a page to compliance, and the applicant's answer and own chain are the same either way;
     · B1-S H-5 — the next step is Settings › Company. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { SystemClock } from '@/lib/clock'

const h = vi.hoisted(() => ({
  audited: [] as { tenantId: string | null; action: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; values: unknown[] }[],
  notices: [] as Record<string, unknown>[],
  tenant: null as Record<string, unknown> | null,
  /** SEC2-009: a KYB check of the account is open. */
  pending: false,
  /** SEC2-010: another organisation holds the number (0050's answer). */
  collision: null as string | null,
  queried: [] as { text: string; values: unknown[] }[],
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
  rows: async (_tx: unknown, q: { text: string; values: unknown[] }) => {
    h.queried.push(q)
    if (q.text.startsWith('select 1 as one from compliance.kyb_check')) return h.pending ? [{ one: 1 }] : []
    if (q.text.startsWith('select core.note_registration_collision(')) return [{ other: h.collision }]
    return q.text.includes('from core.tenant') ? (h.tenant ? [h.tenant] : []) : []
  },
  asStaff: async (_u: unknown, fn: (tx: unknown) => Promise<unknown>) =>
    fn({ execute: async (q: { text: string; values: unknown[] }) => { h.executed.push(q) } }),
  toIso: (v: unknown) => (v == null ? null : String(v)),
}))
vi.mock('@/lib/log', () => ({ log: { info: () => {}, warn: () => {}, error: () => {} } }))
vi.mock('@/lib/notify/security', () => ({
  notifySecurity: async (n: Record<string, unknown>) => {
    h.notices.push(n)
    return { queued: 1, failed: 0 }
  },
}))

const { saveProfileAction } = await import('@/lib/actions/onboarding/profile')
const { routes } = await import('@/lib/routes')

const DECLARED = {
  kyb_tier: 'T2',
  display_name: 'Northwind Systems Inc',
  registration_number: 'C1234567',
  jurisdiction: 'US',
  tax_residency: 'US',
  registered_address: { line1: '1 Northwind Way', city: 'Seattle', postalCode: '98101', country: 'US', taxId: '91-1', reportingFramework: 'asc842' },
  corporate_domain: 'northwind.example',
}

/** What the profile step posts for the organisation on file, with `over` applied. */
const save = (over: Record<string, string> = {}) => {
  const f = new FormData()
  const fields: Record<string, string> = {
    legalName: 'Northwind Systems Inc',
    registrationNumber: 'C1234567',
    taxId: '91-1',
    jurisdiction: 'US',
    taxResidency: 'US',
    addressLine1: '1 Northwind Way',
    addressLine2: '',
    addressCity: 'Seattle',
    addressPostalCode: '98101',
    addressCountry: 'US',
    corporateDomain: 'northwind.example',
    primaryTimezone: 'America/Los_Angeles',
    reportingFramework: 'asc842',
    idempotencyKey: 'profile-key-0001',
    ...over,
  }
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return saveProfileAction({ status: 'idle' }, f)
}
const updates = () => h.executed.filter((q) => q.text.startsWith('update'))

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.notices.length = 0
  h.tenant = { ...DECLARED }
  h.pending = false
  h.collision = null
  h.queried.length = 0
  h.session.stepUpAt = null
  h.session.impersonatedBy = null
})

describe('above T0 the identity is locked here', () => {
  for (const [what, over] of [
    ['the legal name', { legalName: 'Other Holder Ltd' }],
    ['the registration', { registrationNumber: 'C999' }],
    ['the jurisdiction', { jurisdiction: 'AE' }],
    ['the residency', { taxResidency: 'AE' }],
    ['the address', { addressLine1: '9 Other St' }],
    ['the domain', { corporateDomain: 'other.example' }],
  ] as const) {
    it(`${what}: refused \`profile_locked_use_settings\`, nothing written, audited`, async () => {
      expect(await save(over)).toMatchObject({ status: 'refused', code: 'profile_locked_use_settings' })
      expect(updates()).toHaveLength(0)
      expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'profile_locked_use_settings' })
    })
  }

  it('what is not identity still saves: tax id, framework, timezone', async () => {
    expect(await save({ taxId: '91-2', reportingFramework: 'ifrs16', primaryTimezone: 'Europe/Istanbul' })).toMatchObject({ status: 'ok', code: 'saved' })
    expect(updates().some((q) => q.text.startsWith('update core.tenant'))).toBe(true)
    expect(h.notices).toHaveLength(0)
  })
})

describe('at T0', () => {
  it('the first save is the declaration: no step-up, nobody told, and the organisation is renamed with it', async () => {
    h.tenant = { ...DECLARED, kyb_tier: 'T0', display_name: 'Northwind (application)', registration_number: null, registered_address: { country: 'US' } }
    expect(await save()).toMatchObject({ status: 'ok', code: 'saved' })
    expect(h.notices).toHaveLength(0)
    const rename = h.executed.find((q) => q.text.startsWith('update auth.organization set name'))
    expect(rename?.values[0]).toBe('Northwind Systems Inc')
    // The organisation's chain: which fields, never the values; the staff chain: the values.
    const own = h.audited.find((a) => a.tenantId === h.session.organizationId && a.action === 'onboarding.profile.save' && 'redeclared' in (a.meta ?? {}))
    expect(own?.meta).toMatchObject({ legalNameChanged: true, redeclared: false })
    expect(JSON.stringify(own?.meta)).not.toContain('Northwind Systems Inc')
    expect(h.audited.find((a) => a.tenantId === null)?.meta).toMatchObject({ legalNameBefore: 'Northwind (application)', legalNameAfter: 'Northwind Systems Inc' })
  })

  it('a later edit of a declared identity needs a step-up', async () => {
    h.tenant = { ...DECLARED, kyb_tier: 'T0' }
    expect(await save({ legalName: 'Other Holder Ltd' })).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(updates()).toHaveLength(0)
  })

  it('and, confirmed, saves and tells the owners and admins', async () => {
    h.tenant = { ...DECLARED, kyb_tier: 'T0' }
    h.session.stepUpAt = new SystemClock().iso()
    expect(await save({ legalName: 'Other Holder Ltd' })).toMatchObject({ status: 'ok', code: 'saved' })
    expect(h.notices).toEqual([expect.objectContaining({ event: 'org_identity_changed', tenantId: h.session.organizationId })])
  })
})

describe('SEC-039', () => {
  it('a legal name or an address line with a line break is invalid', async () => {
    expect((await save({ legalName: 'Northwind\nSystems' })).status).toBe('invalid')
    expect((await save({ addressLine1: '1 Way\r\nBcc: x' })).status).toBe('invalid')
    expect(updates()).toHaveLength(0)
  })
})

describe('SEC2-009: a declared identity does not move while a check is looking at it', () => {
  it('an identity edit while a check is pending: kyb_in_review, nothing written', async () => {
    h.tenant = { ...DECLARED, kyb_tier: 'T0' }
    h.session.stepUpAt = new SystemClock().iso()
    h.pending = true
    expect(await save({ legalName: 'Other Holder Ltd' })).toMatchObject({ status: 'refused', code: 'kyb_in_review' })
    expect(updates()).toHaveLength(0)
    expect(h.queried.find((q) => q.text.startsWith('select 1 as one from compliance.kyb_check'))?.values).toEqual([h.session.organizationId])
  })

  it('no identity change: saves while a check is pending', async () => {
    h.pending = true
    expect(await save({ primaryTimezone: 'Europe/Istanbul' })).toMatchObject({ status: 'ok', code: 'saved' })
  })
})

describe('SEC2-010: a registration collision is compliance\'s, never the applicant\'s', () => {
  const first = () => {
    h.tenant = { ...DECLARED, kyb_tier: 'T0', display_name: 'Northwind (application)', registration_number: null, registered_address: { country: 'US' } }
  }

  it('the number goes to the DEFINER by the account\'s own id — never a lookup keyed on the number', async () => {
    first()
    await save()
    const asked = h.queried.find((q) => q.text.startsWith('select core.note_registration_collision('))
    expect(asked?.values).toEqual([h.session.organizationId])
    expect(h.queried.some((q) => q.values.includes('C1234567') && !q.text.startsWith('update'))).toBe(false)
  })

  it('a collision: one staff-chain row naming both; the applicant\'s answer and own chain unchanged', async () => {
    first()
    const clean = await save()
    const cleanOwn = h.audited.filter((a) => a.tenantId !== null)
    h.audited.length = 0
    h.executed.length = 0
    first()
    h.collision = '99999999-9999-4999-8999-999999999999'
    const collided = await save()
    expect(collided).toEqual(clean)
    expect(h.audited.filter((a) => a.tenantId !== null)).toEqual(cleanOwn)
    expect(h.audited.find((a) => a.action === 'onboarding.profile.registration_collision')).toMatchObject({
      tenantId: null,
      meta: { tenantId: h.session.organizationId, otherTenantId: '99999999-9999-4999-8999-999999999999', jurisdiction: 'US' },
    })
  })

  it('a save that does not touch the number or the country asks nothing', async () => {
    await save({ primaryTimezone: 'Europe/Istanbul' })
    expect(h.queried.some((q) => q.text.startsWith('select core.note_registration_collision('))).toBe(false)
  })
})

describe('B1-S H-5: the next step is Settings › Company', () => {
  it('names it as the destination', async () => {
    h.tenant = { ...DECLARED, kyb_tier: 'T0', display_name: 'Northwind (application)', registration_number: null, registered_address: { country: 'US' } }
    expect(await save()).toMatchObject({ status: 'ok', to: routes.settings.section('company') })
  })
})
