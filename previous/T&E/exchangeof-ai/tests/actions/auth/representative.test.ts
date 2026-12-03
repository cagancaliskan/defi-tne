/* The registry path (lib/actions/auth/representative.ts; DECISIONS-SPEC D9, J32, J38).

   What is asserted:
     1. no consent tick → `liveness_consent_missing`, nothing read, nothing started (J32);
     2. the applicant's OWN undecided application only — found by the session's address;
     3. a domain application with no proof switches to the registry path in ONE statement, with
        the registration number, its domain cleared (J38); without a number, `invalid` asks for it;
     4. the vendor is asked, the video check started, and `representative_verified_at` stamped only
        when both passed — and the applicant's answer is the same "Done" either way;
     5. a second press inside 24 hours starts nothing and answers the same;
     6. a personal application, or a proven domain, has no registry check.

   SECURITY-R2 SEC2-001 (26 Sep 2026) — a person, not a typed name:
     7. the vendor is sent the date of birth and the ID document (a regression lock: never the
        name alone), and the video is started for THIS case (`referenceCaseId`);
     8. without the three fields: `invalid` at each, and nothing starts — the path fails closed;
     9. the registry naming the applicant is not enough: without the identity match nothing is
        verified, and the identity stamp and the registry's name are recorded when there is one.

   Round 4 · Part 3 (lane L4, migration 0115): the vendor may answer later. The action stamps the two
   references (`<vendor>:<id>`) with the review `pending` and hands the answer to
   lib/identity/record.ts `settleRepresentative` — replaced here by a stand-in that answers as the
   mock vendor would; the stamps it writes (verified, identity matched, the registry's name) are held
   on a real database by tests/db/kyb-vendor-verdict.test.ts. */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Row = Record<string, unknown>

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId?: string | null; meta?: Record<string, unknown> }[],
  queried: [] as { text: string; values: unknown[] }[],
  executed: [] as { text: string; values: unknown[] }[],
  entry: null as Record<string, unknown> | null,
  switchFinds: true,
  vendor: { calls: 0, officerMatch: true, identityMatched: true, liveness: 'passed' as 'passed' | 'failed' },
  asked: [] as Record<string, unknown>[],
  started: [] as Record<string, unknown>[],
  caseOpts: [] as Record<string, unknown>[],
  settled: [] as string[],
}))

const session = {
  sessionId: 's1',
  userId: '11111111-1111-4111-8111-111111111111',
  name: 'Ayşe Demir',
  email: 'ayse@gmail.com',
  status: 'waitlisted' as const,
  locale: 'tr' as const,
  organizationId: null,
  organizationName: null,
  role: null,
  orgType: null,
  kybTier: 'T0' as const,
  grants: [],
  accountKind: 'company' as const,
  activeMembers: 0,
  memberships: [],
  impersonatedBy: null,
  ip: '203.0.113.7',
}

vi.mock('@/lib/auth/session', () => ({
  NotSignedIn: class extends Error {},
  NotPermitted: class extends Error {},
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
vi.mock('@/lib/queries/auth/sql', () => ({
  raw: (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?').replace(/\s+/g, ' ').trim(), values }),
  rows: async (_tx: unknown, q: { text: string; values: unknown[] }) => {
    h.queried.push(q)
    if (q.text.startsWith('select id::text as id, company')) return h.entry ? [h.entry] : []
    if (q.text.startsWith("update core.waitlist_entry set admission_basis = 'representative_check'")) return h.switchFinds ? [{ id: h.entry?.id }] : []
    return []
  },
  asStaff: async <T>(_actor: string | null, fn: (tx: unknown) => Promise<T>) =>
    fn({ execute: async (q: { text: string; values: unknown[] }) => { h.executed.push(q) } }),
  toIso: (v: unknown) => (v == null ? null : String(v)),
}))
vi.mock('@/adapters', () => ({
  adapters: async () => ({
    kyb: {
      representative: async (input: Record<string, unknown>, opts: Record<string, unknown>) => {
        h.vendor.calls++
        h.asked.push(input)
        h.caseOpts.push(opts)
        return { caseId: 'case-1' }
      },
      poll: async () => ({
        status: h.vendor.officerMatch && h.vendor.identityMatched ? 'cleared' : 'failed',
        officerMatch: h.vendor.officerMatch,
        officerIdentityMatched: h.vendor.identityMatched,
        registryLegalName: 'Demir Yazılım Ltd',
        ubos: [],
        bankAccountInOwnName: true,
        incorporatedOn: null,
        findings: [],
      }),
    },
    liveness: {
      start: async (subject: Record<string, unknown>) => {
        h.started.push(subject)
        return { sessionId: 'live-1' }
      },
      result: async () => ({ status: h.vendor.liveness, at: '2026-09-25T09:00:00.000Z' }),
    },
  }),
}))

// The vendor's answer, as the mock vendor gives it at once (settleRepresentative's own stamps: the DB test).
vi.mock('@/lib/identity/record', () => ({
  settleRepresentative: async (entryId: string) => {
    h.settled.push(entryId)
    return { outcome: 'recorded', completed: true, verified: h.vendor.officerMatch && h.vendor.identityMatched && h.vendor.liveness === 'passed' }
  },
}))

const { startRepresentativeCheckAction } = await import('@/lib/actions/auth/representative')

const ENTRY = '55555555-5555-4555-8555-555555555555'
let seq = 0
function start(over: Record<string, string> = {}) {
  const f = new FormData()
  const fields = {
    livenessConsent: 'on',
    idempotencyKey: `rep-key-${++seq}-xxxx`,
    locale: 'tr',
    dateOfBirth: '1980-05-17',
    idDocumentKind: 'national_id',
    idDocumentCountry: 'tr',
    ...over,
  }
  for (const [k, v] of Object.entries(fields)) if (v !== '') f.append(k, v)
  return startRepresentativeCheckAction({ status: 'idle' }, f)
}
const stamp = () => h.executed.find((q) => q.text.startsWith('update core.waitlist_entry set representative_case_ref'))

beforeEach(() => {
  h.audited.length = 0
  h.queried.length = 0
  h.executed.length = 0
  h.switchFinds = true
  h.vendor = { calls: 0, officerMatch: true, identityMatched: true, liveness: 'passed' }
  h.asked.length = 0
  h.started.length = 0
  h.caseOpts.length = 0
  h.settled.length = 0
  h.entry = {
    id: ENTRY,
    company: 'Demir Yazılım',
    jurisdiction: 'TR',
    account_kind: 'company',
    admission_basis: 'representative_check',
    registration_number: '0123-4567',
    domain_dns_proof_at: null,
    representative_verified_at: null,
  } satisfies Row
})

describe('J32: the consent comes first', () => {
  it('without the tick: refused, nothing read, nothing started', async () => {
    expect(await start({ livenessConsent: '' })).toMatchObject({ status: 'refused', code: 'liveness_consent_missing' })
    expect(h.queried).toHaveLength(0)
    expect(h.vendor.calls).toBe(0)
  })
})

describe('the applicant\'s own application', () => {
  it('is found by the session\'s address, undecided only', async () => {
    await start()
    const read = h.queried[0]
    expect(read.text).toContain('where lower(email) = lower(?) and approved_at is null and rejected_at is null')
    expect(read.values).toEqual(['ayse@gmail.com'])
  })

  it('a registry application: the consent stamped, the vendor asked, the video started, verified when both pass', async () => {
    expect(await start()).toMatchObject({ status: 'ok', code: 'representative_started' })
    const sw = h.queried.find((q) => q.text.startsWith("update core.waitlist_entry set admission_basis = 'representative_check'"))
    expect(sw?.text).toContain('representative_liveness_consent_at = ops.now()')
    expect(sw?.text).toContain("interval '24 hours'")
    expect(h.vendor.calls).toBe(1)
    // The case carries the entry's id as the vendor's own reference for it (0115).
    expect(h.caseOpts).toEqual([{ externalRef: ENTRY }])
    // the case and the video session as `<vendor>:<id>`, the review pending, the entry
    expect(stamp()?.values).toEqual([expect.stringMatching(/^(mock|sumsub):case-1$/), expect.stringMatching(/^(mock|sumsub):live-1$/), ENTRY])
    expect(stamp()?.text).toContain("representative_review_state = 'pending'")
    expect(h.settled).toEqual([ENTRY])
    expect(h.audited.find((a) => a.action === 'auth.waitlist.representative_check' && a.meta?.consent)?.meta).toMatchObject({ verified: true, reviewed: true, switchedFrom: null })
  })

  it('the registry does not name them: stamped unverified, and the applicant hears the same "Done"', async () => {
    h.vendor.officerMatch = false
    const answer = await start()
    expect(answer).toMatchObject({ status: 'ok', code: 'representative_started' })
    expect(h.audited.find((a) => a.meta?.consent)?.meta).toMatchObject({ verified: false })
  })

  it('inside 24 hours: nothing new starts, the same answer', async () => {
    h.switchFinds = false
    expect(await start()).toMatchObject({ status: 'ok', code: 'representative_started' })
    expect(h.vendor.calls).toBe(0)
  })
})

describe('J38: a domain application may take the registry path', () => {
  it('switches in one statement with its number, clearing the unproved domain', async () => {
    h.entry = { ...(h.entry as Row), admission_basis: 'domain_proof', registration_number: null }
    expect(await start({ registrationNumber: 'MERSIS-0001' })).toMatchObject({ status: 'ok' })
    const sw = h.queried.find((q) => q.text.startsWith("update core.waitlist_entry set admission_basis = 'representative_check'"))
    expect(sw?.text).toContain('corporate_domain = null')
    expect(sw?.values[0]).toBe('MERSIS-0001')
    expect(h.audited.find((a) => a.meta?.consent)?.meta).toMatchObject({ switchedFrom: 'domain_proof' })
  })

  it('without a number, asks for it (invalid) and starts nothing', async () => {
    h.entry = { ...(h.entry as Row), admission_basis: 'domain_proof', registration_number: null }
    expect(await start()).toMatchObject({ status: 'invalid', fields: { registrationNumber: 'required' } })
    expect(h.vendor.calls).toBe(0)
  })

  it('a proven domain, or a personal application, has no registry check', async () => {
    h.entry = { ...(h.entry as Row), admission_basis: 'domain_proof', domain_dns_proof_at: '2026-09-20T09:00:00Z' }
    expect(await start()).toMatchObject({ status: 'refused', code: 'org_creation_refused' })
    h.entry = { ...(h.entry as Row), account_kind: 'personal', admission_basis: 'personal_email', domain_dns_proof_at: null }
    expect(await start()).toMatchObject({ status: 'refused', code: 'org_creation_refused' })
    expect(h.vendor.calls).toBe(0)
  })
})

describe('SEC2-001: a person, not a typed name', () => {
  it('the vendor gets the date of birth and the ID document — never the name alone (regression lock)', async () => {
    await start()
    expect(h.asked).toHaveLength(1)
    const person = h.asked[0].person as { name: string; dateOfBirth: string; idDocument: { kind: string; country: string } }
    expect(person).toEqual({ name: 'Ayşe Demir', dateOfBirth: '1980-05-17', idDocument: { kind: 'national_id', country: 'TR' } })
    expect(person.dateOfBirth).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(person.idDocument.kind.length).toBeGreaterThan(0)
  })

  it('the video is started for THIS case', async () => {
    await start()
    expect(h.started).toEqual([{ userId: session.userId, name: 'Ayşe Demir', referenceCaseId: 'case-1' }])
  })

  it('without the date of birth or the document: invalid at each field, and nothing starts', async () => {
    const answer = await start({ dateOfBirth: '', idDocumentKind: '', idDocumentCountry: '' })
    expect(answer).toMatchObject({ status: 'invalid', fields: { dateOfBirth: 'required', idDocumentKind: 'required', idDocumentCountry: 'required' } })
    expect(h.vendor.calls).toBe(0)
    expect(h.queried.some((q) => q.text.startsWith("update core.waitlist_entry set admission_basis = 'representative_check'"))).toBe(false)
  })

  it('a date of birth that is not in the past is invalid', async () => {
    expect(await start({ dateOfBirth: '2099-01-01' })).toMatchObject({ status: 'invalid', fields: { dateOfBirth: 'a date in the past' } })
    expect(h.vendor.calls).toBe(0)
  })

  it('named by the registry but the identity does not match: not verified, no identity stamp — and the same "Done"', async () => {
    h.vendor.identityMatched = false
    expect(await start()).toMatchObject({ status: 'ok', code: 'representative_started' })
    expect(h.audited.find((a) => a.meta?.consent)?.meta).toMatchObject({ verified: false })
  })

  it('identity matched but the video failed: the entry is not verified (the stamps: tests/db/kyb-vendor-verdict.test.ts)', async () => {
    h.vendor.liveness = 'failed'
    expect(await start()).toMatchObject({ status: 'ok', code: 'representative_started' })
    expect(h.audited.find((a) => a.meta?.consent)?.meta).toMatchObject({ verified: false })
  })
})
