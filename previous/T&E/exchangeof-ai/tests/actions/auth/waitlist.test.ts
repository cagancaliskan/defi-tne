/* `/compliance/waitlist` → Approve, Verify domain, Decline.

   THE REGRESSION THIS FILE STARTED WITH. The approve form asked the approver for four
   particulars nobody had a source for — the legal name and a three-line registered address —
   while `<AuthForm>` renders with `noValidate`, so the browser posted them EMPTY. `''` is not
   `undefined`, every `min()` failed, `guarded()` answered `invalid`, and the compliance banner
   renders nothing for `invalid`. The button therefore did nothing, silently (WAVE3-FIX items 3
   and 4; e2e/journeys/full-lifecycle.spec.ts:439).

   What is asserted here:
     1. Approve with nothing typed creates the T0 tenant from the APPLICATION — the company
        and the country the applicant declared at signup — and stamps `approved_at`.
     2. The arguments it hands `createTenant()` still satisfy the real `CreateTenantInput`.
     3. An approver override wins over the application and is still held to its own rule —
        including SEC-039's: no line break in a legal name.
     4. An application that names no organisation is REFUSED with a code.
     5. An application with no APPLICANT ACCOUNT behind it is refused, creates nothing and
        decides nothing (WAVE4 item 2).

   AND SECURITY-R1 SEC-040 (24 Sep 2026) — corporate identity is proved before it is granted:
     6. Approve refuses `email_unverified`, `domain_unproven` and `domain_already_tenant`, each
        with nothing created, nothing decided and nobody mailed.
     7. The decision is taken INSIDE the transaction that creates the organisation: the entry
        is locked and re-read, the domain is re-checked under a lock, and the stamp is
        conditional on "still undecided" — a race is a refusal, not a second tenant.
     8. The proof is carried onto the organisation (`domainDnsProofAt`).
     9. Verify asks the DomainProof adapter about THIS entry's value (the one scheme) and
        stamps `domain_dns_proof_at` only when the adapter says yes; otherwise
        `domain_unproven`, audited, nothing written.
    10. Both decision mails go in the applicant's language, with a link in it (SEC-039).

   AND SECURITY-R2 (26 Sep 2026, SEC2-L1):
    11. SEC2-001 — the registry path needs the vendor's identity match too, and the tenant takes the
        REGISTRY's name; a typed name that differs is `registry_name_mismatch` unless the approver
        posts a name and a note (both on the staff chain).
    12. SEC2-010 — the applicant's company domain is checked on the registry path too (free mail
        skipped); the registry's number cannot be swapped by the approver; a number known on the
        domain path is compared.
    13. SEC2-046 — a decline mails the reason code's sentence only; the typed words are a staff note
        and the applicant's reason column stays empty. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { Role } from '@/lib/auth/roles'

type Row = Record<string, unknown>

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId?: string | null; meta?: Record<string, unknown> }[],
  executed: [] as string[],
  queried: [] as { text: string; values: unknown[] }[],
  outbox: [] as { template: string; locale: string; vars: Record<string, string> }[],
  createdWith: [] as Record<string, unknown>[],
  /** What the in-transaction re-read of the entry answers; null = same as `entry`. */
  inTxEntry: null as Record<string, unknown> | null,
  /** A tenant already holding the domain: before the transaction, inside it, or never. */
  heldBefore: false,
  heldInTx: false,
  /** Whether the conditional stamp inside the transaction finds the entry undecided. */
  stampFinds: true,
  inTx: false,
  proof: { issued: [] as { domain: string; binding?: { entryId: string; issuedOn: string } }[], checked: [] as { domain: string; record: string }[], verified: true },
  /** W2-L7: the registry path's vendor answers, the registration already held, the first grants. */
  rep: { officerMatch: true, identityMatched: true, cleared: true, liveness: 'passed' as 'passed' | 'failed', registryName: 'Cartwright Analytics Ltd' as string | null },
  registrationHeld: false,
  grants: [] as { tenantId: string; userId: string }[],
}))

/** What `core.waitlist_entry` holds for the row under test; a test mutates it. */
let entry: Row | null = null
let applicant: Row | null = null

const session = {
  sessionId: 's1',
  userId: '11111111-1111-4111-8111-111111111111',
  name: 'Ada Okonjo',
  email: 'staff-compliance@te-staff.example',
  status: 'active' as const,
  locale: 'en' as const,
  organizationId: '22222222-2222-4222-8222-222222222222',
  organizationName: 'T&E Operations',
  role: 'compliance' as Role,
  orgType: 'te_staff' as const,
  kybTier: 'T0' as const,
  memberships: [],
  impersonatedBy: null,
  ip: '203.0.113.7',
}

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

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => session,
}))

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (input: { action: string; tenantId?: string | null; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: input.action, tenantId: input.tenantId, meta: input.meta })
    return `audit-${h.audited.length}`
  },
}))

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => { throw new Error('tests/actions: no database in this suite') },
  authSql: () => { throw new Error('tests/actions: no database in this suite') },
  migratorSql: () => { throw new Error('tests/actions: no database in this suite') },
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

/* The SQL layer, faked at the seam the action actually uses: `raw` builds a statement, and
   `rows`/`execute` answer from the fixture above. Which statement is which is decided by
   its own text, so a query that is rewritten has to be rewritten here too. */
vi.mock('@/lib/queries/auth/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?').replace(/\s+/g, ' ').trim(), values }),
  rows: async (_tx: unknown, q: { text: string; values: unknown[] }) => {
    h.queried.push(q)
    if (q.text.startsWith('update core.waitlist_entry set domain_dns_proof_at')) return entry ? [{ id: entry.id }] : []
    if (q.text.startsWith('update core.waitlist_entry set approved_at')) return h.stampFinds ? [{ id: entry?.id }] : []
    if (q.text.includes('for update')) return [h.inTxEntry ?? entry]
    if (q.text.includes('core.waitlist_entry')) return entry ? [entry] : []
    if (q.text.includes('auth."user"')) return applicant ? [applicant] : []
    if (q.text.includes('from core.tenant where org_type = \'customer\' and upper(btrim(jurisdiction))')) {
      return h.registrationHeld ? [{ id: '88888888-8888-4888-8888-888888888888' }] : []
    }
    if (q.text.includes('from core.tenant where lower(btrim(corporate_domain))')) {
      const held = h.inTx ? h.heldInTx : h.heldBefore
      return held ? [{ id: '99999999-9999-4999-8999-999999999999' }] : []
    }
    return []
  },
  asStaff: async <T>(_actor: string | null, fn: (tx: unknown) => Promise<T>) =>
    fn({ execute: async (q: { text: string }) => { h.executed.push(q.text) } }),
  readOrNull: async <T>(_label: string, fn: () => Promise<T>) => fn(),
  isMissingSchemaObject: () => false,
  isNotGranted: () => false,
  toIso: (v: unknown) => (v == null ? null : String(v)),
}))

vi.mock('@/lib/queries/auth/outbox', () => ({
  enqueueOutbox: async (m: { template: string; locale: string; vars: Record<string, string> }) => { h.outbox.push(m) },
}))

vi.mock('@/lib/auth/server', () => ({ appUrl: () => 'http://localhost:3000', auth: {} }))

// SEC2-046: the decline mail's reason is the code's sentence, in the applicant's language.
vi.mock('next-intl/server', () => ({
  getTranslations: async ({ locale, namespace }: { locale: string; namespace: string }) => (k: string) => `${namespace}.${k}@${locale}`,
}))

vi.mock('@/lib/actions/auth/sole-member', () => ({
  grantSoleMember: async (_tx: unknown, a: { tenantId: string; userId: string }) => {
    h.grants.push(a)
    return {
      grantIds: ['g-sign', 'g-buy'],
      grants: [
        { id: 'g-sign', authority: 'sign' },
        { id: 'g-buy', authority: 'buy' },
      ],
    }
  },
}))

vi.mock('@/adapters', () => ({
  adapters: async () => ({
    kyb: {
      poll: async () => ({
        status: h.rep.cleared ? 'cleared' : 'failed',
        officerMatch: h.rep.officerMatch,
        officerIdentityMatched: h.rep.identityMatched,
        registryLegalName: h.rep.registryName,
        ubos: [],
        bankAccountInOwnName: true,
        incorporatedOn: null,
        findings: [],
      }),
    },
    liveness: { result: async () => ({ status: h.rep.liveness, at: '2026-09-12T10:00:00.000Z' }) },
    domainProof: {
      challenge: async (domain: string, binding?: { entryId: string; issuedOn: string }) => {
        h.proof.issued.push({ domain, binding })
        return { record: 'unused', expiresAt: '2026-10-01T00:00:00.000Z' }
      },
      verify: async (domain: string, record: string) => {
        h.proof.checked.push({ domain, record })
        return { verified: h.proof.verified, checkedAt: '2026-09-14T09:00:00.000Z' }
      },
    },
  }),
}))

/* `createTenant` is stubbed — but it runs the hooks the action hands it, inside a fake
   transaction, the way the real one does; everything else in that module — `CreateTenantInput`,
   `slugify`, `ownerRoleFor` — stays real, because they are what the action is held to. */
vi.mock('@/lib/actions/auth/create-tenant', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/actions/auth/create-tenant')>()
  return {
    ...original,
    createTenant: async (
      args: Record<string, unknown>,
      hooks: { before?: (tx: unknown) => Promise<void>; after?: (tx: unknown, m: { organizationId: string; memberId: string }) => Promise<void> } = {},
    ) => {
      const tx = { execute: async (q: { text: string }) => { h.executed.push(q.text) } }
      h.inTx = true
      try {
        if (hooks.before) await hooks.before(tx)
        h.createdWith.push(args)
        if (hooks.after) await hooks.after(tx, { organizationId: '44444444-4444-4444-8444-444444444444', memberId: 'm' })
      } finally {
        h.inTx = false
      }
      return { organizationId: '44444444-4444-4444-8444-444444444444', slug: 'x', orgType: 'customer', kybTier: 'T0', memberId: 'm' }
    },
  }
})

const { approveWaitlistEntryAction, declineWaitlistEntryAction, verifyDomainAction } = await import('@/lib/actions/auth/waitlist')
const { CreateTenantInput } = await import('@/lib/actions/auth/create-tenant')
const { domainChallenge } = await import('@/components/auth/domain-proof')

const ENTRY = '55555555-5555-4555-8555-555555555555'

/** Exactly what `<ApproveWaitlistForm>` posts when the approver only clicks the button:
 *  every rendered field, empty. */
function clickApprove(over: Record<string, string> = {}): FormData {
  const f = new FormData()
  const fields: Record<string, string> = {
    entryId: ENTRY,
    idempotencyKey: 'k'.repeat(12),
    locale: 'en',
    displayName: '',
    jurisdiction: '',
    taxResidency: '',
    addressLine1: '',
    addressCity: '',
    addressPostalCode: '',
    addressCountry: '',
    ...over,
  }
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

function simpleForm(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

const refusedWith = (state: { status: string; code?: string }, code: string) => {
  expect(state.status, JSON.stringify(state)).toBe('refused')
  expect(state.code).toBe(code)
}

/** Nothing created, nothing decided, nobody mailed. */
function nothingHappened() {
  expect(h.createdWith).toHaveLength(0)
  expect(h.queried.some((q) => q.text.startsWith('update core.waitlist_entry set approved_at'))).toBe(false)
  expect(h.outbox).toHaveLength(0)
}

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.queried.length = 0
  h.outbox.length = 0
  h.createdWith.length = 0
  h.inTxEntry = null
  h.heldBefore = false
  h.heldInTx = false
  h.stampFinds = true
  h.proof.issued.length = 0
  h.proof.checked.length = 0
  h.proof.verified = true
  h.rep = { officerMatch: true, identityMatched: true, cleared: true, liveness: 'passed', registryName: 'Cartwright Analytics Ltd' }
  h.registrationHeld = false
  h.grants.length = 0
  applicant = { id: '33333333-3333-4333-8333-333333333333', name: 'Rosalind Beck', email_verified: true, locale: 'en' }
  entry = {
    id: ENTRY,
    email: 'rosalind.beck@cartwright.example',
    company: 'Cartwright Analytics Ltd',
    corporate_domain: 'cartwright.example',
    jurisdiction: 'GB',
    note: 'jurisdiction=GB',
    requested_at: '2026-09-11T09:00:00.000Z',
    approved_at: null,
    rejected_at: null,
    domain_dns_proof_at: '2026-09-12T10:00:00.000Z',
  }
})

describe('approve, with nothing typed', () => {
  it('approves from the application rather than answering `invalid` in silence', async () => {
    const state = await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(state.status, JSON.stringify(state)).toBe('ok')
  })

  it('stamps approved_at on the still-undecided entry and activates the applicant, inside the transaction', async () => {
    await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    const stamp = h.queried.find((q) => q.text.startsWith('update core.waitlist_entry set approved_at'))
    expect(stamp?.text).toContain('approved_at = ops.now()')
    expect(stamp?.text).toContain('where id = ?::uuid and approved_at is null and rejected_at is null')
    expect(h.executed.some((s) => s.includes('auth."user"') && s.includes("status = 'active'"))).toBe(true)
  })

  it('creates the tenant from the declared company and country, at T0, with the proved domain and its proof', async () => {
    await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(h.createdWith).toHaveLength(1)
    expect(h.createdWith[0]).toMatchObject({
      displayName: 'Cartwright Analytics Ltd',
      jurisdiction: 'GB',
      taxResidency: 'GB',
      kybTier: 'T0',
      reason: 'waitlist_approval',
      corporateDomain: 'cartwright.example',
      domainDnsProofAt: '2026-09-12T10:00:00.000Z',
    })
    expect(h.createdWith[0].registeredAddress).toEqual({
      line1: undefined, line2: undefined, city: undefined, postalCode: undefined, country: 'GB',
    })
  })

  it('hands createTenant() arguments the real CreateTenantInput accepts', async () => {
    await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(() => CreateTenantInput.parse(h.createdWith[0])).not.toThrow()
  })

  it('records in the audit row that the particulars came from the application, and the two proofs', async () => {
    await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    const row = h.audited.find((a) => a.action === 'auth.waitlist.approve' && a.meta?.outcome === 'approved')
    expect(row?.meta).toMatchObject({ source: 'application', registeredAddress: 'declared_country_only', emailVerified: true, domainProven: true })
  })

  it('sends the applicant the approval mail once, in English with an /en link', async () => {
    await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(h.outbox.map((m) => m.template)).toEqual(['waitlist.approved'])
    expect(h.outbox[0]).toMatchObject({ locale: 'en', vars: { inviteUrl: 'http://localhost:3000/en/login' } })
  })

  it('writes the mail in the applicant’s language when it is Turkish (SEC-039)', async () => {
    applicant = { ...applicant!, locale: 'tr' }
    await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(h.outbox[0]).toMatchObject({ locale: 'tr', vars: { inviteUrl: 'http://localhost:3000/tr/login' } })
  })
})

describe('the approver overrides', () => {
  it('takes a typed legal name and address over the application', async () => {
    await approveWaitlistEntryAction(
      { status: 'idle' },
      clickApprove({ displayName: 'Cartwright Analytics Limited', addressLine1: '14 Bream Street', addressCity: 'London', addressPostalCode: 'E3 3DF' }),
    )
    expect(h.createdWith[0]).toMatchObject({ displayName: 'Cartwright Analytics Limited' })
    expect(h.createdWith[0].registeredAddress).toMatchObject({ line1: '14 Bream Street', city: 'London', postalCode: 'E3 3DF', country: 'GB' })
    expect(h.audited.find((a) => a.action === 'auth.waitlist.approve' && a.meta?.outcome === 'approved')?.meta).toMatchObject({ registeredAddress: 'approver_supplied' })
  })

  it('still holds an override to its own rule', async () => {
    const state = await approveWaitlistEntryAction({ status: 'idle' }, clickApprove({ jurisdiction: 'GBR' }))
    expect(state.status).toBe('invalid')
    expect(h.createdWith).toHaveLength(0)
  })

  it('refuses a legal name carrying a line break (SEC-039)', async () => {
    const state = await approveWaitlistEntryAction({ status: 'idle' }, clickApprove({ displayName: 'Cartwright\r\nBcc: x@y.example' }))
    expect(state.status).toBe('invalid')
    expect(h.createdWith).toHaveLength(0)
  })
})

describe('an application that cannot be approved', () => {
  it('refuses with a code when it names no organisation', async () => {
    entry = { ...entry!, company: null }
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'waitlist_application_incomplete')
    expect(h.createdWith).toHaveLength(0)
  })

  it('refuses with a code when it declares no country', async () => {
    entry = { ...entry!, jurisdiction: null, note: null }
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'waitlist_application_incomplete')
  })

  it('falls back to the note for a row filed before migration 0015', async () => {
    entry = { ...entry!, jurisdiction: null }
    await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(h.createdWith[0]).toMatchObject({ jurisdiction: 'GB' })
  })

  it('refuses when the applicant has no account, and neither creates nor decides anything', async () => {
    applicant = null
    const state = await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    refusedWith(state, 'org_creation_refused')
    if (state.status === 'refused') expect(state.detail).toBe('the applicant has no account')
    nothingHappened()
  })

  it('refuses a second decision on an entry already approved', async () => {
    entry = { ...entry!, approved_at: '2026-09-10T00:00:00Z' }
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'org_creation_refused')
  })
})

describe('SEC-040: identity is proved before it is granted', () => {
  it('refuses `email_unverified` while the applicant has not confirmed the address', async () => {
    applicant = { ...applicant!, email_verified: false }
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'email_unverified')
    nothingHappened()
  })

  it('refuses `domain_unproven` while the entry carries no DNS proof', async () => {
    entry = { ...entry!, domain_dns_proof_at: null }
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'domain_unproven')
    nothingHappened()
  })

  it('refuses `domain_already_tenant` when an organisation on the venue holds the domain', async () => {
    h.heldInTx = true
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'domain_already_tenant')
    nothingHappened()
    // Checked under a per-domain lock, inside the transaction.
    const lock = h.executed.find((s) => s.includes('pg_advisory_xact_lock'))
    expect(lock).toContain("hashtextextended('tenant_domain:' || ?, 0)")
  })

  it('every refusal is audited with its code', async () => {
    entry = { ...entry!, domain_dns_proof_at: null }
    await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'domain_unproven' })
  })
})

describe('SEC-040: one decision per entry, taken in the transaction that creates the organisation', () => {
  it('locks and re-reads the entry first; decided meanwhile is a refusal and nothing is created', async () => {
    h.inTxEntry = { approved_at: null, rejected_at: '2026-09-14T09:00:00Z' }
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'org_creation_refused')
    expect(h.createdWith).toHaveLength(0)
    expect(h.queried.find((q) => q.text.includes('for update'))?.text).toContain('from core.waitlist_entry where id = ?::uuid for update')
  })

  it('a stamp that finds the entry decided rolls the organisation back (a refusal, no mail)', async () => {
    h.stampFinds = false
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'org_creation_refused')
    expect(h.outbox).toHaveLength(0)
    expect(h.executed.some((s) => s.includes("status = 'active'"))).toBe(false)
  })
})

describe('SEC-040: verify the domain through the adapter, stamp only on a true verify', () => {
  const verify = () => verifyDomainAction({ status: 'idle' }, simpleForm({ entryId: ENTRY, idempotencyKey: 'v'.repeat(12) }))

  beforeEach(() => {
    entry = { ...entry!, domain_dns_proof_at: null }
  })

  it('asks the adapter about THIS entry’s value, and stamps the proof when it says yes', async () => {
    expect(await verify()).toMatchObject({ status: 'ok', code: 'domain_checked' })
    const expected = domainChallenge({ entryId: ENTRY, domain: 'cartwright.example', requestedAt: '2026-09-11T09:00:00.000Z', now: (await import('@/lib/clock')).clock().iso() })
    expect(h.proof.issued).toEqual([{ domain: 'cartwright.example', binding: { entryId: ENTRY, issuedOn: expected.issuedOn } }])
    expect(h.proof.checked).toEqual([{ domain: 'cartwright.example', record: expected.value }])
    const stamp = h.queried.find((q) => q.text.startsWith('update core.waitlist_entry set domain_dns_proof_at'))
    expect(stamp?.text).toContain('domain_dns_proof_at = ops.now()')
    expect(stamp?.text).toContain('approved_at is null and rejected_at is null and domain_dns_proof_at is null')
    expect(h.audited.find((a) => a.meta?.outcome === 'proven')?.meta).toMatchObject({ domain: 'cartwright.example' })
  })

  it('refuses `domain_unproven` when the adapter says no, and writes nothing', async () => {
    h.proof.verified = false
    refusedWith(await verify(), 'domain_unproven')
    expect(h.queried.some((q) => q.text.startsWith('update core.waitlist_entry'))).toBe(false)
    expect(h.audited.map((a) => a.meta?.outcome)).toEqual(['unproven', 'refused'])
  })

  it('an entry already proved is not re-checked', async () => {
    entry = { ...entry!, domain_dns_proof_at: '2026-09-12T10:00:00.000Z' }
    expect(await verify()).toMatchObject({ status: 'ok' })
    expect(h.proof.checked).toHaveLength(0)
  })

  it('a decided entry is refused before the adapter is asked', async () => {
    entry = { ...entry!, approved_at: '2026-09-13T00:00:00Z' }
    refusedWith(await verify(), 'org_creation_refused')
    expect(h.proof.checked).toHaveLength(0)
  })

  it('an entry with no domain of its own is checked on its address’s domain', async () => {
    entry = { ...entry!, corporate_domain: null }
    await verify()
    expect(h.proof.checked[0].domain).toBe('cartwright.example')
  })
})

describe('decline', () => {
  it('mails the decision in the applicant’s language', async () => {
    const f = simpleForm({ entryId: ENTRY, reasonCode: 'not_eligible', reason: 'Not a fit for the venue yet.', idempotencyKey: 'd'.repeat(12) })
    entry = { email: 'rosalind.beck@cartwright.example', name: 'Rosalind Beck', locale: 'tr' }
    expect(await declineWaitlistEntryAction({ status: 'idle' }, f)).toMatchObject({ status: 'ok', code: 'declined' })
    expect(h.outbox[0]).toMatchObject({ template: 'waitlist.declined', locale: 'tr' })
  })

  it('SEC2-046: the mail carries the code\'s sentence only; the typed words are a staff note', async () => {
    const f = simpleForm({ entryId: ENTRY, reasonCode: 'cannot_confirm', reason: 'Already on the venue as Cartwright UK.', idempotencyKey: 'd2'.repeat(6) })
    entry = { email: 'rosalind.beck@cartwright.example', name: 'Rosalind Beck', locale: 'en' }
    expect(await declineWaitlistEntryAction({ status: 'idle' }, f)).toMatchObject({ status: 'ok', code: 'declined' })
    expect(h.outbox[0].vars.reason).toBe('mail.waitlist.declineReason.cannot_confirm@en')
    expect(JSON.stringify(h.outbox)).not.toContain('Already on the venue')
    const stamp = h.queried.find((q) => q.text.startsWith('update core.waitlist_entry set rejected_at'))
    expect(stamp?.text).toContain('rejected_reason = null')
    expect(stamp?.values).not.toContain('Already on the venue as Cartwright UK.')
    expect(h.audited.find((a) => a.action === 'auth.waitlist.decline' && a.meta?.outcome === 'declined')?.meta).toMatchObject({
      reasonCode: 'cannot_confirm',
      note: 'Already on the venue as Cartwright UK.',
    })
  })

  it('debt #64: with no code the decline is invalid and nothing is decided — never a silent not_eligible', async () => {
    entry = { email: 'rosalind.beck@cartwright.example', name: 'Rosalind Beck', locale: 'tr' }
    for (const reasonCode of [undefined, '', '   ']) {
      const fields: Record<string, string> = { entryId: ENTRY, reason: '', idempotencyKey: 'd3'.repeat(6) }
      if (reasonCode !== undefined) fields.reasonCode = reasonCode
      const state = await declineWaitlistEntryAction({ status: 'idle' }, simpleForm(fields))
      expect(state.status).toBe('invalid')
    }
    expect(h.outbox).toHaveLength(0)
    expect(h.queried.find((q) => q.text.startsWith('update core.waitlist_entry set rejected_at'))).toBeUndefined()
  })

  it('SEC2-046: with a code and no words, no note', async () => {
    entry = { email: 'rosalind.beck@cartwright.example', name: 'Rosalind Beck', locale: 'tr' }
    await declineWaitlistEntryAction({ status: 'idle' }, simpleForm({ entryId: ENTRY, reasonCode: 'not_eligible', reason: '', idempotencyKey: 'd3'.repeat(6) }))
    expect(h.outbox[0].vars.reason).toBe('mail.waitlist.declineReason.not_eligible@tr')
    expect(h.audited.find((a) => a.action === 'auth.waitlist.decline' && a.meta?.outcome === 'declined')?.meta).toMatchObject({ reasonCode: 'not_eligible', note: null })
  })

  it('SEC2-046: a code outside the three is invalid, and nothing is decided', async () => {
    entry = { email: 'rosalind.beck@cartwright.example', name: 'Rosalind Beck', locale: 'en' }
    const state = await declineWaitlistEntryAction({ status: 'idle' }, simpleForm({ entryId: ENTRY, reasonCode: 'already_customer', idempotencyKey: 'd4'.repeat(6) }))
    expect(state.status).toBe('invalid')
    expect(h.outbox).toHaveLength(0)
  })
})


/* ── W2-L7 (25 Sep 2026; DECISIONS-SPEC D7, D9, J31) ───────────────────────────────────── */
describe('three honest bases, one decision (W2-L7)', () => {
  const representative = (over: Row = {}) => {
    entry = {
      ...(entry as Row),
      email: 'rosalind@gmail.com',
      corporate_domain: null,
      domain_dns_proof_at: null,
      account_kind: 'company',
      admission_basis: 'representative_check',
      registration_number: '0123-4567',
      representative_case_ref: 'case-1',
      representative_liveness_ref: 'live-1',
      representative_verified_at: '2026-09-12T10:00:00.000Z',
      representative_identity_matched_at: '2026-09-12T10:00:00.000Z',
      registry_legal_name: 'Cartwright Analytics Ltd',
      acts_for_company_declared_at: '2026-09-11T09:00:00.000Z',
      ...over,
    }
  }
  const personal = (over: Row = {}) => {
    entry = {
      ...(entry as Row),
      email: 'deniz.kaya@gmail.com',
      company: null,
      corporate_domain: null,
      domain_dns_proof_at: null,
      jurisdiction: 'TR',
      note: 'jurisdiction=TR',
      account_kind: 'personal',
      admission_basis: 'personal_email',
      acts_for_company_declared_at: null,
      ...over,
    }
    applicant = { id: '33333333-3333-4333-8333-333333333333', name: 'Deniz Kaya', email_verified: true, locale: 'tr' }
  }

  it('a free-mail domain is never approved as a company\'s domain', async () => {
    entry = { ...(entry as Row), corporate_domain: 'gmail.com', email: 'x@gmail.com' }
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'domain_unproven')
    nothingHappened()
  })

  it('the registry path: no domain, the registration number, locked by country and number', async () => {
    representative()
    const state = await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(state.status, JSON.stringify(state)).toBe('ok')
    expect(h.createdWith[0]).toMatchObject({ displayName: 'Cartwright Analytics Ltd', registrationNumber: '0123-4567', accountKind: 'company', admissionBasis: 'representative_check', domainDnsProofAt: null })
    expect(h.createdWith[0].corporateDomain).toBeUndefined()
    // The registration lock (its key a parameter), and no domain lock.
    expect(h.executed).toContain('select pg_advisory_xact_lock(hashtextextended(?, 0))')
    expect(h.queried.find((q) => q.text.includes('upper(btrim(jurisdiction))'))?.values).toEqual(['GB', '01234567'])
    expect(h.executed.some((t) => t.includes('tenant_domain:'))).toBe(false)
    expect(() => CreateTenantInput.parse(h.createdWith[0])).not.toThrow()
  })

  it('the registry path re-reads the vendor: not named, or the video check not passed → representative_unverified', async () => {
    representative()
    h.rep.officerMatch = false
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'representative_unverified')
    nothingHappened()
    h.rep.officerMatch = true
    h.rep.liveness = 'failed'
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove({ idempotencyKey: 'k2'.repeat(6) })), 'representative_unverified')
    nothingHappened()
  })

  it('a registration already on the venue is refused to compliance (J31), creating nothing', async () => {
    representative()
    h.registrationHeld = true
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'registration_already_tenant')
    expect(h.queried.some((q) => q.text.startsWith('update core.waitlist_entry set approved_at'))).toBe(false)
  })

  it('a person: a personal account named after them, resident where they live, no domain', async () => {
    personal()
    const state = await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(state.status, JSON.stringify(state)).toBe('ok')
    expect(h.createdWith[0]).toMatchObject({ displayName: 'Deniz Kaya', jurisdiction: 'TR', taxResidency: 'TR', accountKind: 'personal', admissionBasis: 'personal_email' })
    expect(h.createdWith[0].corporateDomain).toBeUndefined()
    expect(h.createdWith[0].registrationNumber).toBeUndefined()
    expect(() => CreateTenantInput.parse(h.createdWith[0])).not.toThrow()
  })

  it('two Gmail applicants are both approved: no domain is shared between people', async () => {
    personal()
    expect((await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())).status).toBe('ok')
    personal({ id: '66666666-6666-4666-8666-666666666666', email: 'ali.kaya@gmail.com' })
    expect((await approveWaitlistEntryAction({ status: 'idle' }, clickApprove({ entryId: '66666666-6666-4666-8666-666666666666', idempotencyKey: 'k3'.repeat(6) }))).status).toBe('ok')
    expect(h.createdWith).toHaveLength(2)
    expect(h.queried.some((q) => q.text.includes('from core.tenant where lower(btrim(corporate_domain))'))).toBe(false)
  })
})

describe('the first person acts (W2-L7, D7): sole-member grants iff declared or personal', () => {
  it('a company that declared: two grants in the approval, one audit row each on the NEW chain', async () => {
    entry = { ...(entry as Row), account_kind: 'company', admission_basis: 'domain_proof', acts_for_company_declared_at: '2026-09-11T09:00:00.000Z' }
    await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(h.grants).toEqual([{ tenantId: '44444444-4444-4444-8444-444444444444', userId: '33333333-3333-4333-8333-333333333333' }])
    const rows = h.audited.filter((a) => a.action === 'auth.member.grant_authority')
    expect(rows).toHaveLength(2)
    for (const r of rows) {
      expect(r.tenantId).toBe('44444444-4444-4444-8444-444444444444')
      expect(r.meta).toMatchObject({ basis: 'sole_member', member: '33333333-3333-4333-8333-333333333333', declaredAt: '2026-09-11T09:00:00.000Z' })
    }
    expect(rows.map((r) => r.meta?.authority).sort()).toEqual(['buy', 'sign'])
    expect(h.audited.find((a) => a.action === 'auth.waitlist.approve' && a.meta?.outcome === 'approved')?.meta).toMatchObject({ soleMember: true, basis: 'domain_proof' })
  })

  it('a personal account: the grants without a declaration (the account is the person)', async () => {
    entry = { ...(entry as Row), email: 'deniz.kaya@gmail.com', company: null, corporate_domain: null, domain_dns_proof_at: null, account_kind: 'personal', admission_basis: 'personal_email', acts_for_company_declared_at: null }
    await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(h.grants).toHaveLength(1)
    expect(h.audited.filter((a) => a.action === 'auth.member.grant_authority').every((a) => a.meta?.implicit === true)).toBe(true)
  })

  it('an application filed before the declaration existed: no grants (its owner turns them on)', async () => {
    await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(h.grants).toHaveLength(0)
    expect(h.audited.some((a) => a.action === 'auth.member.grant_authority')).toBe(false)
    expect(h.audited.find((a) => a.action === 'auth.waitlist.approve' && a.meta?.outcome === 'approved')?.meta).toMatchObject({ soleMember: false })
  })
})

/* ── SECURITY-R2 (26 Sep 2026; SEC2-001, SEC2-010) ───────────────────────────────────────── */
describe('SEC2-001: the registry path proves a person and names the company', () => {
  const representative = (over: Row = {}) => {
    entry = {
      ...(entry as Row),
      email: 'rosalind@gmail.com',
      corporate_domain: null,
      domain_dns_proof_at: null,
      account_kind: 'company',
      admission_basis: 'representative_check',
      registration_number: '0123-4567',
      representative_case_ref: 'case-1',
      representative_liveness_ref: 'live-1',
      representative_verified_at: '2026-09-12T10:00:00.000Z',
      representative_identity_matched_at: '2026-09-12T10:00:00.000Z',
      registry_legal_name: 'Cartwright Analytics Ltd',
      acts_for_company_declared_at: '2026-09-11T09:00:00.000Z',
      ...over,
    }
  }

  it('named by the registry, but the identity did not match → representative_unverified, nothing created', async () => {
    representative()
    h.rep.identityMatched = false
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'representative_unverified')
    nothingHappened()
  })

  it('an entry with no identity stamp is not verified, whatever the vendor says now', async () => {
    representative({ representative_identity_matched_at: null })
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'representative_unverified')
    nothingHappened()
  })

  it('the tenant takes the registry\'s name, in the registry\'s form', async () => {
    representative({ company: 'CARTWRIGHT ANALYTICS LIMITED' })
    const state = await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(state.status, JSON.stringify(state)).toBe('ok')
    expect(h.createdWith[0]).toMatchObject({ displayName: 'Cartwright Analytics Ltd' })
    expect(h.audited.find((a) => a.action === 'auth.waitlist.approve' && a.meta?.outcome === 'approved')?.meta).toMatchObject({ source: 'registry' })
  })

  it('a typed name the registry does not hold → registry_name_mismatch; a name alone is not enough', async () => {
    representative({ company: 'Cartwright Holdings Group' })
    h.rep.registryName = 'Beacon Freight Ltd'
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'registry_name_mismatch')
    nothingHappened()
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove({ displayName: 'Cartwright Holdings Group', idempotencyKey: 'mm'.repeat(6) })), 'registry_name_mismatch')
    nothingHappened()
  })

  it('with the name and a note, approved under that name, the note on the staff row', async () => {
    representative({ company: 'Cartwright Holdings Group' })
    h.rep.registryName = 'Beacon Freight Ltd'
    const state = await approveWaitlistEntryAction(
      { status: 'idle' },
      clickApprove({ displayName: 'Beacon Freight Ltd', overrideNote: 'Trading name on the form; the registry name is the legal one.' }),
    )
    expect(state.status, JSON.stringify(state)).toBe('ok')
    expect(h.createdWith[0]).toMatchObject({ displayName: 'Beacon Freight Ltd' })
    expect(h.audited.find((a) => a.action === 'auth.waitlist.approve' && a.meta?.outcome === 'approved')?.meta).toMatchObject({
      source: 'approver_override',
      overrideNote: 'Trading name on the form; the registry name is the legal one.',
    })
  })

  it('an approver\'s name that differs from a matching registry name also needs the note', async () => {
    representative()
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove({ displayName: 'Someone Else Ltd' })), 'registry_name_mismatch')
    nothingHappened()
  })

  it('no registry name on the case → representative_unverified (the registry did not answer)', async () => {
    representative({ registry_legal_name: null })
    h.rep.registryName = null
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'representative_unverified')
  })
})

describe('SEC2-010: one company, one tenant', () => {
  const switched = (over: Row = {}) => {
    entry = {
      ...(entry as Row),
      email: 'rosalind.beck@cartwright.example',
      corporate_domain: null,
      domain_dns_proof_at: null,
      account_kind: 'company',
      admission_basis: 'representative_check',
      registration_number: '0123-4567',
      representative_case_ref: 'case-1',
      representative_liveness_ref: 'live-1',
      representative_verified_at: '2026-09-12T10:00:00.000Z',
      representative_identity_matched_at: '2026-09-12T10:00:00.000Z',
      registry_legal_name: 'Cartwright Analytics Ltd',
      acts_for_company_declared_at: '2026-09-11T09:00:00.000Z',
      ...over,
    }
  }

  it('an applicant who switched to the registry path from a company address meets the domain check (and a suspended tenant\'s people too)', async () => {
    switched()
    h.heldInTx = true
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'domain_already_tenant')
    nothingHappened()
    expect(h.executed.find((t) => t.includes('tenant_domain:'))).toBeDefined()
    expect(h.queried.find((q) => q.text.includes('from core.tenant where lower(btrim(corporate_domain))'))?.values).toEqual(['cartwright.example'])
  })

  it('a free-mail registry applicant is never refused on gmail.com', async () => {
    switched({ email: 'rosalind@gmail.com' })
    h.heldInTx = true
    const state = await approveWaitlistEntryAction({ status: 'idle' }, clickApprove())
    expect(state.status, JSON.stringify(state)).toBe('ok')
    expect(h.queried.some((q) => q.text.includes('from core.tenant where lower(btrim(corporate_domain))'))).toBe(false)
  })

  it('on the registry path the approver cannot swap the checked number', async () => {
    switched({ email: 'rosalind@gmail.com' })
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove({ registrationNumber: '9999-0000' })), 'registration_override_refused')
    nothingHappened()
  })

  it('the same number typed another way is the same number', async () => {
    switched({ email: 'rosalind@gmail.com' })
    const state = await approveWaitlistEntryAction({ status: 'idle' }, clickApprove({ registrationNumber: '0123 4567' }))
    expect(state.status, JSON.stringify(state)).toBe('ok')
    expect(h.createdWith[0]).toMatchObject({ registrationNumber: '0123-4567' })
  })

  it('on the domain path a number the application names is compared too', async () => {
    entry = { ...(entry as Row), registration_number: '0123-4567' }
    h.registrationHeld = true
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove()), 'registration_already_tenant')
    expect(h.queried.find((q) => q.text.includes('upper(btrim(jurisdiction))'))?.values).toEqual(['GB', '01234567'])
  })

  it('on the domain path an approver-typed number is compared', async () => {
    h.registrationHeld = true
    refusedWith(await approveWaitlistEntryAction({ status: 'idle' }, clickApprove({ registrationNumber: '0123/4567' })), 'registration_already_tenant')
  })
})
