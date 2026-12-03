/* A personal account's own steps (W2-L7; DECISIONS-SPEC D10, D11, J29, J30, J31, J32).

   What is asserted:
     · the details: the tax number is checked by its own digits (TCKN); the identity is written
       ONLY through `core.save_personal_identity` (canonical tax id, a 64-hex person key, never a
       name); the prior values are read in the TENANT session (J30); a second change asks
       "Confirm it's you"; a company session is refused;
     · T1: the vendor's person case (opened after the check is written, Part 3); ONE `kyb_ubo` row at
       100 %; a `subject_type = 'person'` screen by the adapter; the screen's result on the STAFF chain only; T2 refused
       `personal_texts_pending` while the texts are pending; no identity or statement →
       `profile_incomplete`;
     · the own-account statement: signable while the personal texts are pending (J29), stored as a
       document and stamped through `core.declare_own_account` at OWN_ACCOUNT_VERSION; unticked →
       `invalid`;
     · the other legal acts: `personal_texts_pending`, first, nothing written (R32);
     · J31: a second person with the same TCKN saves and submits with the same answers as anyone;
     · SEC2-009: a change to the details while a KYB check is pending is `kyb_in_review`, first,
       before the step-up and before anything is written. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Q = { text: string; values: unknown[] }

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId?: string | null; meta?: Record<string, unknown> }[],
  staff: [] as Q[],
  tenant: [] as Q[],
  person: null as Record<string, unknown> | null,
  vendor: [] as Record<string, unknown>[],
  screened: [] as Record<string, unknown>[],
  blobs: [] as string[],
  pending: false,
}))

const TENANT = '22222222-2222-4222-8222-222222222222'
const session = {
  sessionId: 's1',
  userId: '11111111-1111-4111-8111-111111111111',
  name: 'Deniz Kaya',
  email: 'deniz.kaya@gmail.com',
  status: 'active' as const,
  locale: 'tr' as const,
  organizationId: TENANT,
  organizationName: 'Deniz Kaya',
  role: 'owner' as const,
  orgType: 'customer' as const,
  kybTier: 'T0' as const,
  grants: ['sign', 'buy'] as const,
  accountKind: 'personal' as 'personal' | 'company',
  activeMembers: 1,
  memberships: [],
  impersonatedBy: null,
  ip: '203.0.113.7',
  stepUpAt: null as string | null,
}

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class extends Error {},
  NotPermitted: class extends Error {
    readonly code: string
    constructor(code: string) {
      super(code)
      this.code = code
    }
  },
  requireSession: async () => session,
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: { action: string; tenantId?: string | null; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: input.action, tenantId: input.tenantId, meta: input.meta })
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
  withIdempotency: async <T>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/notify/security', () => ({ notifySecurity: async () => ({ queued: 0, failed: 0 }) }))
vi.mock('@/lib/clock', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/clock')>()),
  clock: () => ({ iso: () => '2026-09-25T09:00:00.000Z' }),
}))
vi.mock('next-intl/server', () => ({ getTranslations: async () => (k: string) => `text:${k}` }))
vi.mock('@/lib/queries/auth/sql', () => {
  let inTenant = false
  return {
    raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?').replace(/\s+/g, ' ').trim(), values }),
    rows: async (_tx: unknown, q: Q) => {
      ;(inTenant ? h.tenant : h.staff).push(q)
      if (q.text.startsWith('select 1 as one from compliance.kyb_check')) return h.pending ? [{ one: 1 }] : []
      if (q.text.includes('from core.personal_identity')) return h.person ? [h.person] : []
      if (q.text.includes('select t.display_name, t.jurisdiction from core.tenant')) return [{ display_name: 'Deniz Kaya', jurisdiction: 'TR' }]
      if (q.text.startsWith('insert into compliance.trusted_payout_account')) return [{ id: 'acct-1', first_settlement_hold_until: '2026-09-26T09:00:00.000Z' }]
      if (q.text.startsWith('insert into compliance.kyb_check')) return [{ id: '77777777-7777-4777-8777-777777777777' }]
      if (q.text.startsWith('insert into compliance.sanctions_screen')) return [{ id: '66666666-6666-4666-8666-666666666666' }]
      if (q.text.startsWith('insert into core.document')) return [{ id: '88888888-8888-4888-8888-888888888888' }]
      return []
    },
    asStaff: async <T>(_actor: string | null, fn: (tx: unknown) => Promise<T>) => fn({ execute: async (q: Q) => { h.staff.push(q) } }),
    asTenant: async <T>(_ctx: unknown, fn: (tx: unknown) => Promise<T>) => {
      inTenant = true
      try {
        return await fn({ execute: async (q: Q) => { h.tenant.push(q) } })
      } finally {
        inTenant = false
      }
    },
    readOrNull: async <T>(_l: string, fn: () => Promise<T>) => fn(),
    isMissingSchemaObject: () => false,
    isNotGranted: () => false,
    toIso: (v: unknown) => (v == null ? null : String(v)),
    toIsoDate: (v: unknown) => (v == null ? null : String(v).slice(0, 10)),
  }
})
// Round 4 · Part 3 (L4): the vendor's case is opened AFTER the check is written (lib/identity/applicant.ts, its own tests).
vi.mock('@/lib/identity/applicant', () => ({
  openApplicant: async (_s: unknown, _t: string, checkId: string) => {
    h.vendor.push({ checkId })
    return { caseId: 'kyc-1' }
  },
}))
vi.mock('@/lib/actions/onboarding/payout-notices', () => ({
  identityReverificationPending: async () => false,
  noticePayoutAdded: async () => {},
  noticePayoutChangeRequested: async () => {},
}))
vi.mock('@/adapters', () => ({
  adapters: async () => ({
    // The screen by the mock's rule (adapters/mock/rules.ts): `SANCTIONED` in the name hits.
    sanctions: {
      screen: async (subjects: { name: string }[]) => {
        h.screened.push(...subjects)
        const hit = subjects[0]!.name.toUpperCase().includes('SANCTIONED')
        return {
          status: 'complete',
          hits: hit ? [{ subject: subjects[0], list: 'OFAC', matchScore: { toString: () => '1.0000' }, result: 'hit' }] : [],
          screenedAt: '2026-09-25T09:00:00.000Z',
          listVersion: 'v1',
        }
      },
    },
    blobs: {
      put: async (key: string) => {
        h.blobs.push(key)
        return { storageKey: key, sha256: 'a'.repeat(64), byteSize: 10 }
      },
    },
  }),
}))

const { savePersonalProfileAction } = await import('@/lib/actions/onboarding/profile')
const { submitKybTierAction, declareOwnAccountAction } = await import('@/lib/actions/onboarding/kyb')
const { signAcknowledgementAction } = await import('@/lib/actions/onboarding/acknowledgements')
const { OWN_ACCOUNT_VERSION } = await import('@/components/auth/acknowledgement-versions')
const { addPayoutAccountAction } = await import('@/lib/actions/onboarding/payout')
const { SystemClock } = await import('@/lib/clock')

let seq = 0
function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries({ idempotencyKey: `personal-key-${++seq}`, locale: 'tr', ...fields })) if (v !== '') f.append(k, v)
  return f
}
const details = (over: Record<string, string> = {}) =>
  form({
    legalName: 'Deniz Kaya',
    dateOfBirth: '1990-04-12',
    nationality: 'tr',
    addressLine1: 'Moda Caddesi 12',
    addressCity: 'İstanbul',
    addressPostalCode: '34710',
    residence: 'tr',
    taxIdScheme: 'tr_tckn',
    taxId: '10000000146',
    ...over,
  })
const PERSON = {
  legal_name: 'Deniz Kaya',
  date_of_birth: '1990-04-12',
  nationality: 'TR',
  residence: 'TR',
  tax_id_scheme: 'tr_tckn',
  tax_id: '10000000146',
  trading_name: null,
  complete: true,
  line1: 'Moda Caddesi 12',
  city: 'İstanbul',
  postal: '34710',
}
const save = () => h.staff.find((q) => q.text.startsWith('select core.save_personal_identity('))

beforeEach(() => {
  h.audited.length = 0
  h.staff.length = 0
  h.tenant.length = 0
  h.vendor.length = 0
  h.screened.length = 0
  h.blobs.length = 0
  h.person = null
  h.pending = false
  session.accountKind = 'personal'
  session.stepUpAt = null
})

describe('the details', () => {
  it('a TCKN that fails its digits is invalid at the field, and nothing is written', async () => {
    expect(await savePersonalProfileAction({ status: 'idle' }, details({ taxId: '10000000147' }))).toMatchObject({ status: 'invalid', fields: { taxId: expect.any(String) } })
    expect(save()).toBeUndefined()
  })

  it('writes only through core.save_personal_identity: the canonical number, a keyed person key, never the name as a key', async () => {
    expect(await savePersonalProfileAction({ status: 'idle' }, details({ taxId: '1000000 0146' }))).toMatchObject({ status: 'ok', code: 'saved' })
    const call = save()!
    expect(call.values.slice(0, 7)).toEqual([TENANT, 'Deniz Kaya', '1990-04-12', 'TR', 'TR', 'tr_tckn', '10000000146'])
    expect(String(call.values[8])).toMatch(/^[0-9a-f]{64}$/)
    expect(h.staff.some((q) => /insert into core\.personal_identity|update core\.personal_identity/.test(q.text))).toBe(false)
    // The account is named after the person and resident where they live.
    const t = h.staff.find((q) => q.text.startsWith('update core.tenant'))!
    expect(t.values).toEqual(['Deniz Kaya', expect.stringContaining('"country":"TR"'), 'TR', 'TR', TENANT])
  })

  it('reads the prior values in the tenant session (J30)', async () => {
    await savePersonalProfileAction({ status: 'idle' }, details())
    expect(h.tenant.some((q) => q.text.includes('from core.personal_identity'))).toBe(true)
    expect(h.staff.some((q) => q.text.includes('from core.personal_identity'))).toBe(false)
  })

  it('a second change asks "Confirm it\'s you" first', async () => {
    h.person = PERSON
    expect(await savePersonalProfileAction({ status: 'idle' }, details({ legalName: 'Deniz Yılmaz' }))).toMatchObject({ status: 'refused', code: 'step_up_required' })
    expect(save()).toBeUndefined()
  })

  it('a company session is refused', async () => {
    session.accountKind = 'company'
    expect(await savePersonalProfileAction({ status: 'idle' }, details())).toMatchObject({ status: 'refused', code: 'org_creation_refused' })
  })

  it('SEC2-009: a change while a check is pending is kyb_in_review — before the step-up, nothing written', async () => {
    h.person = PERSON
    h.pending = true
    expect(await savePersonalProfileAction({ status: 'idle' }, details({ taxId: '12345678950' }))).toMatchObject({ status: 'refused', code: 'kyb_in_review' })
    expect(save()).toBeUndefined()
    expect(h.staff.find((q) => q.text.startsWith('select 1 as one from compliance.kyb_check'))?.values).toEqual([TENANT])
  })

  it('SEC2-009: the same details again while a check is pending still save (nothing moved)', async () => {
    h.person = PERSON
    h.pending = true
    expect(await savePersonalProfileAction({ status: 'idle' }, details())).toMatchObject({ status: 'ok', code: 'saved' })
  })

  it('B1-S H-5: the next step is Settings › Company', async () => {
    const { routes } = await import('@/lib/routes')
    expect(await savePersonalProfileAction({ status: 'idle' }, details())).toMatchObject({ status: 'ok', to: routes.settings.section('company') })
  })

  it('J31: a second person with the same TCKN saves with the same answer as anyone', async () => {
    const a = await savePersonalProfileAction({ status: 'idle' }, details())
    const b = await savePersonalProfileAction({ status: 'idle' }, details({ legalName: 'Başka Kişi' }))
    expect(a).toEqual(b)
  })
})

describe('T1: the identity check', () => {
  it('without the details and the statement: profile_incomplete, nothing opened', async () => {
    h.person = { ...PERSON, complete: false }
    const s = await submitKybTierAction({ status: 'idle' }, form({ tier: 'T1', idDocumentKind: 'national_id', idDocumentCountry: 'TR', pep: 'no' }))
    expect(s).toMatchObject({ status: 'refused', code: 'profile_incomplete' })
    expect(h.staff.some((q) => q.text.startsWith('insert into compliance.kyb_check'))).toBe(false)
  })

  it('the ID, the PEP answer: one person case, one owner row at 100 %, a person screen — results on the staff chain only', async () => {
    h.person = { ...PERSON, legal_name: 'Deniz SANCTIONED Kaya' }
    expect(await submitKybTierAction({ status: 'idle' }, form({ tier: 'T1', idDocumentKind: 'national_id', idDocumentCountry: 'tr', pep: 'no' }))).toMatchObject({ status: 'ok', code: 'kyb_submitted' })
    // The vendor's case is opened for THIS check, after it is written; the person is screened by the adapter.
    expect(h.vendor).toEqual([{ checkId: '77777777-7777-4777-8777-777777777777' }])
    expect(h.screened).toEqual([{ name: 'Deniz SANCTIONED Kaya', country: 'TR', dob: '1990-04-12', kind: 'person' }])
    const check = h.staff.find((q) => q.text.startsWith('insert into compliance.kyb_check'))!
    expect(check.text).toContain("'person'")
    expect(check.values).toEqual(expect.arrayContaining(['national_id', 'TR']))
    const screen = h.staff.find((q) => q.text.startsWith('insert into compliance.sanctions_screen'))!
    expect(screen.values).toContain('person')
    expect(screen.values).toContain('hit')
    const ubos = h.staff.filter((q) => q.text.startsWith('insert into compliance.kyb_ubo'))
    expect(ubos).toHaveLength(1)
    expect(ubos[0].values).toContain('100')
    // The applicant's chain: what they submitted, nothing any check found.
    const own = h.audited.filter((a) => a.tenantId === TENANT)
    expect(JSON.stringify(own)).not.toMatch(/hit|near_miss|identityMatched|screen/)
    expect(h.audited.find((a) => a.tenantId === null)?.meta).toMatchObject({ screen: 'hit', vendorCase: 'opened', personal: true })
  })

  it('the ID questions are required, never defaulted', async () => {
    h.person = PERSON
    expect(await submitKybTierAction({ status: 'idle' }, form({ tier: 'T1' }))).toMatchObject({ status: 'invalid', fields: { idDocumentKind: 'required', idDocumentCountry: 'required', pep: 'required' } })
  })

  it('T2 is refused while the personal texts are pending (D11)', async () => {
    h.person = PERSON
    expect(await submitKybTierAction({ status: 'idle' }, form({ tier: 'T2', bankAccountInOwnName: 'yes', bankJurisdiction: 'TR' }))).toMatchObject({ status: 'refused', code: 'personal_texts_pending' })
    expect(h.staff.some((q) => q.text.startsWith('insert into compliance.kyb_check'))).toBe(false)
  })

  it('J31: the same TCKN on another account submits with the same answer — the flag is the database\'s, never read back', async () => {
    h.person = PERSON
    const a = await submitKybTierAction({ status: 'idle' }, form({ tier: 'T1', idDocumentKind: 'passport', idDocumentCountry: 'TR', pep: 'no' }))
    const b = await submitKybTierAction({ status: 'idle' }, form({ tier: 'T1', idDocumentKind: 'passport', idDocumentCountry: 'TR', pep: 'no' }))
    expect(a).toEqual(b)
    expect([...h.staff, ...h.tenant].some((q) => q.text.includes('duplicate_identity'))).toBe(false)
  })
})

describe('the own-account statement (J29): a declaration, signable now', () => {
  it('is stored as a document and stamped at OWN_ACCOUNT_VERSION through the DEFINER, while the personal texts are pending', async () => {
    expect(await declareOwnAccountAction({ status: 'idle' }, form({ ownAccount: 'on' }))).toMatchObject({ status: 'ok', code: 'own_account_declared' })
    expect(h.blobs[0]).toContain(`/${OWN_ACCOUNT_VERSION}/`)
    const stamp = h.staff.find((q) => q.text.startsWith('select core.declare_own_account('))!
    expect(stamp.values).toEqual([TENANT, OWN_ACCOUNT_VERSION, '88888888-8888-4888-8888-888888888888'])
  })

  it('unticked: invalid, and nothing stored', async () => {
    expect(await declareOwnAccountAction({ status: 'idle' }, form({}))).toMatchObject({ status: 'invalid', fields: { ownAccount: 'required' } })
    expect(h.blobs).toHaveLength(0)
  })
})

describe('R32: every other legal act refuses personal_texts_pending first', () => {
  it('the acknowledgements: refused, nothing written', async () => {
    expect(await signAcknowledgementAction({ status: 'idle' }, form({ kind: 'finality' }))).toMatchObject({ status: 'refused', code: 'personal_texts_pending' })
    expect(h.staff.some((q) => q.text.includes('core.acknowledgement'))).toBe(false)
  })

  it('a company signs as before', async () => {
    session.accountKind = 'company'
    expect(await signAcknowledgementAction({ status: 'idle' }, form({ kind: 'finality' }))).toMatchObject({ status: 'ok' })
  })
})

describe('the payout account in the person\'s own name (J30)', () => {
  const add = (holder: string, country = 'TR') =>
    addPayoutAccountAction({ status: 'idle' }, form({ accountHolderName: holder, bankJurisdiction: country, accountReference: 'acct-4411' }))

  beforeEach(() => {
    session.stepUpAt = new SystemClock().iso()
    h.person = { legal_name: 'Deniz Kaya', residence: 'TR' }
  })

  it('the legal name is read in the tenant session, then the holder is compared by the person fold', async () => {
    expect(await add('DENİZ KAYA')).toMatchObject({ status: 'ok', code: 'payout_added' })
    expect(h.tenant.some((q) => q.text.includes('select legal_name, residence from core.personal_identity'))).toBe(true)
    expect(h.staff.some((q) => q.text.includes('personal_identity'))).toBe(false)
  })

  it('a joint holder is not the person: refused, and TM4 raised', async () => {
    expect(await add('Deniz Kaya & Ali Kaya')).toMatchObject({ status: 'refused', code: 'payout_name_mismatch' })
    expect(h.audited.find((a) => a.action === 'compliance.tm_alert')?.meta).toMatchObject({ reason: 'holder_name_mismatch' })
    expect(h.staff.some((q) => q.text.startsWith('insert into compliance.trusted_payout_account'))).toBe(false)
  })

  it('a bank outside the country of residence is refused', async () => {
    expect(await add('Deniz Kaya', 'DE')).toMatchObject({ status: 'refused', code: 'payout_name_mismatch' })
    expect(h.audited.find((a) => a.action === 'compliance.tm_alert')?.meta).toMatchObject({ reason: 'jurisdiction_mismatch' })
  })

  it('no details on file: profile_incomplete, never a comparison against nothing', async () => {
    h.person = null
    expect(await add('Deniz Kaya')).toMatchObject({ status: 'refused', code: 'profile_incomplete' })
  })
})
