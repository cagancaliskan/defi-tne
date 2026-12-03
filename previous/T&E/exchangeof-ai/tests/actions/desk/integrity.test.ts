/* SECURITY-R1 lane L4 (desk) — the action half. The database half is
   tests/db/desk-integrity.test.ts (0304's triggers, the UNIQUE, the alert filter as SQL).

     SEC-006  a consent authority is registered unverified and confirmed by a SECOND person —
              desk_lead or compliance, never its creator — against the channel evidence; a
              consent the desk records needs the provider's own document, which reaches the
              core as a `documentId` bound to the slice.
     SEC-009  an invoice bills only what is new (a duplicate click bills nothing; a top-up is
              not blocked); the independent recompute is the database's arithmetic; the
              baseline is frozen once countersigned and generated only from the deal's own
              organisation's forecast; a recovery counts once a second desk person confirms it.
     SEC-018  the desk's alert read leaves the index's pages out, except intake returns.
     SEC-041  the desk instrument writer closes the current row and inserts its successor
              with `::market.price_mode`, like the admin path.
     SEC-064  the desk jobs audit into the staff chain, never the customer's.
     SEC2-003 (security round 2) the confirmer confirms what it was shown — the posted fingerprint
              — and only after opening the evidence (tests/actions/desk/authorities.test.ts has
              the refusals; here the confirming cases carry both).
     SEC2-014 the desk's alert read leaves compliance's titles out.
     SEC2-025 recording a consent, confirming a recovery, issuing an invoice (and confirming an
              authority, tests/actions/desk/authorities.test.ts) ask for a fresh step-up.

   Pure TypeScript, no database (tests/actions/** convention): the session, the permission
   check, the audit writer, idempotency, the adapters, the Transfers core and
   lib/queries/desk/sql are replaced; each SQL statement is answered by what it asks for,
   and every statement the action ran is kept so a test can read the SQL it would send. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Stmt = { text: string; params: unknown[] }
type Answer = (text: string, params: unknown[]) => unknown[] | Error

const dialect = new PgDialect()

const h = vi.hoisted(() => {
  const base = {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Deniz Masa',
    email: 'staff-desk@te-staff.example',
    status: 'active' as const,
    locale: 'en' as const,
    organizationId: '33333333-3333-4333-8333-333333333333',
    organizationName: 'Exchange of AI',
    role: 'desk' as string,
    orgType: 'te_staff' as const,
    kybTier: 'T0' as const,
    memberships: [],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
    // SEC2-025: a fresh confirmation, set in beforeEach from the wall clock (lib/auth/step-up.ts).
    stepUpAt: null as string | null,
  }
  return {
    base,
    session: { ...base },
    audited: [] as { tenantId: string | null; action: string; resource?: string; meta?: Record<string, unknown> }[],
    sql: [] as { text: string; params: unknown[] }[],
    answer: (() => []) as (text: string, params: unknown[]) => unknown[] | Error,
    blobs: [] as { key: string; bytes: number; mime: string }[],
    invoices: [] as { idempotencyKey: string; amount: string; currency: string }[],
    documents: [] as { tenantId: string | null; kind: string; body: Record<string, unknown> }[],
    responses: [] as Record<string, unknown>[],
  }
})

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

vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }))

/* The real rule, small: the seat's role carries the verb, and an impersonation holds reads only. */
vi.mock('@/lib/auth/access', async () => {
  const { hasPermission, isReadVerb } = await import('@/lib/auth/roles')
  return {
    IMPERSONATION_REFUSED: 'impersonation_refused',
    assert: (s: typeof h.session, p: Parameters<typeof hasPermission>[1]) => {
      if (!hasPermission(s.role as Parameters<typeof hasPermission>[0], p)) throw new NotPermitted(p)
      if (s.impersonatedBy !== null && !isReadVerb(p)) throw new NotPermitted('impersonation_refused')
    },
    permissionRefusal: (s: typeof h.session, code: string) =>
      code === 'impersonation_refused'
        ? { code: 'impersonation_refused', meta: { outcome: 'refused', reason: 'impersonation_refused' }, detail: code }
        : { code: 'permission_denied', meta: { outcome: 'refused', reason: 'permission_denied', permission: code, role: s.role }, detail: code },
  }
})

vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { tenantId: string | null; action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ tenantId: i.tenantId, action: i.action, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/log', () => ({ log: { error: () => {}, warn: () => {}, info: () => {}, debug: () => {} } }))
vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  authSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  migratorSql: () => {
    throw new Error('tests/actions: no database in this suite')
  },
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('next/cache', () => ({ revalidatePath: () => {} }))
// The business clock is pinned; the wall clock (`SystemClock`, what step-up reads) stays real.
vi.mock('@/lib/clock', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/clock')>()),
  clock: () => ({ iso: () => '2026-09-14T09:00:00.000Z', today: () => '2026-09-14' }),
}))

async function run(q: unknown): Promise<unknown[]> {
  const { sql: text, params } = dialect.sqlToQuery(q as Parameters<PgDialect['sqlToQuery']>[0])
  h.sql.push({ text, params })
  const out = h.answer(text, params)
  if (out instanceof Error) throw out
  return out
}
vi.mock('@/lib/queries/desk/sql', async () => {
  const { sql } = await import('drizzle-orm')
  const tx = { execute: (q: unknown) => run(q) }
  return {
    raw: sql,
    rows: (_tx: unknown, q: unknown) => run(q),
    asDesk: async (_s: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx),
    // The read belt (ADR-0012), real: a desk read checks its verbs before the fake transaction.
    readAsDesk: async (s: never, need: readonly never[], fn: (t: unknown) => Promise<unknown>) => {
      const { requireRead } = await import('@/lib/queries/read-refused')
      requireRead(s, need)
      return fn(tx)
    },
    asDeskJob: async (fn: (t: unknown) => Promise<unknown>) => fn(tx),
    toIso: (v: unknown) => (v == null ? null : String(v)),
    toIsoDate: (v: unknown) => (v == null ? null : String(v).slice(0, 10)),
    readOrNull: async <T,>(_w: string, fn: () => Promise<T>) => fn(),
  }
})

vi.mock('@/adapters', () => ({
  adapters: async () => ({
    blobs: {
      put: async (key: string, bytes: Uint8Array, mime: string) => {
        h.blobs.push({ key, bytes: bytes.byteLength, mime })
        return { storageKey: `${key}/blob`, sha256: 'b'.repeat(64), byteSize: bytes.byteLength }
      },
    },
    invoicing: {
      issue: async (req: { idempotencyKey: string; lines: { amount: { toString(): string } }[]; currency: string }) => {
        h.invoices.push({ idempotencyKey: req.idempotencyKey, amount: req.lines[0].amount.toString(), currency: req.currency })
        return { invoiceId: 'inv-1', number: 'DESK-0001' }
      },
    },
    esign: { createEnvelope: async () => ({ envelopeId: 'env-1' }), status: async () => ({ state: 'sent' }) },
  }),
}))

/* Round 4 · Part 3 (lane L9; deviation 4, migration 0611): the invoice row is written pending in the deal's transaction and
   the issuer is asked after the commit (lib/invoicing/issue.ts), under the key `desk.fee_invoice:<deal>:<recovered>`, for
   the bill the row carries. This stand-in asks with what the row's INSERT wrote, so "who was billed what, under which
   key" is still what these tests hold. */
vi.mock('@/lib/invoicing/issue', () => ({
  issueInvoice: async () => {
    const insert = [...h.sql].reverse().find((x) => /insert into desk\.fee_invoice/.test(x.text))
    if (!insert) throw new Error('issueInvoice before any desk.fee_invoice insert')
    const p = insert.params as unknown[]
    h.invoices.push({ idempotencyKey: `desk.fee_invoice:${String(p[1])}:${String(p[2])}`, amount: String(p[5]), currency: String(p[6]) })
    return { outcome: 'issued', number: 'DESK-0001' }
  },
}))
vi.mock('@/lib/actions/transfers/core/common', () => ({
  recordDocument: async (_tx: unknown, d: { tenantId: string | null; kind: string; body: Record<string, unknown> }) => {
    h.documents.push({ tenantId: d.tenantId, kind: d.kind, body: d.body })
    return { id: 'manifest-doc', sha256: 'c'.repeat(64) }
  },
}))
vi.mock('@/lib/actions/transfers/core/consent', () => ({
  sendConsentRequest: async () => ({ status: 'ok', code: 'consent_requested', data: {} }),
  recordProviderResponse: async (input: Record<string, unknown>) => {
    h.responses.push(input)
    return { status: 'ok', code: 'consented', data: {} }
  },
}))
vi.mock('@/lib/actions/transfers/core/execution', () => ({
  recordExecution: async () => {
    h.responses.push({ executed: true })
    return { status: 'ok', code: 'executed', data: {} }
  },
  reportExecutionFailure: async () => ({ status: 'ok', code: 'reported', data: {} }),
}))
vi.mock('@/lib/actions/transfers/actor', () => ({
  actorFromSession: (s: { userId: string }, key: string) => ({ userId: s.userId, idempotencyKey: key }),
  jobActor: (k: string) => ({ userId: null, idempotencyKey: k }),
  systemCtx: () => ({}),
}))

const { SystemClock } = await import('@/lib/clock')
const { authorityFingerprint } = await import('@/lib/queries/desk/reference')
const { COMPLIANCE_ALERT_TITLES } = await import('@/lib/queries/compliance/alerts')
const authorities = await import('@/lib/actions/desk/authorities')
const deals = await import('@/lib/actions/desk/deals')
const consents = await import('@/lib/actions/desk/consents')
const executions = await import('@/lib/actions/desk/executions')
const instruments = await import('@/lib/actions/desk/instruments')
const { internalAlerts } = await import('@/lib/queries/desk/ops')
const jobs = await import('@/lib/jobs/desk')

const CREATOR = '22222222-2222-4222-8222-222222222222'
const AUTHORITY = '44444444-4444-4444-8444-444444444444'
const DEAL = '55555555-5555-4555-8555-555555555555'
const TENANT = '66666666-6666-4666-8666-666666666666'
const EVENT = '77777777-7777-4777-8777-777777777777'
const REQUEST = '88888888-8888-4888-8888-888888888888'
const SLICE = '99999999-9999-4999-8999-999999999999'
const RULE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

let n = 0
function form(fields: Record<string, string>, files: Record<string, File> = {}): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  for (const [k, v] of Object.entries(files)) f.append(k, v)
  f.append('idempotencyKey', `idem-${String(++n).padStart(8, '0')}`)
  return f
}
const pdf = () => new File([new Uint8Array([37, 80, 68, 70, 45])], 'consent.pdf', { type: 'application/pdf' })
const as = (role: string, over: Partial<typeof h.session> = {}) => {
  h.session = { ...h.base, role, ...over }
}
const stmts = (re: RegExp): Stmt[] => h.sql.filter((s) => re.test(s.text.replace(/\s+/g, ' ')))
const answer = (a: Answer) => {
  h.answer = a
}

/** The authority row the confirm action locks, and the fingerprint the page would have drawn. */
const FACTS = { person_name: 'J. Doe', role: 'Counsel', email: 'j.doe@openai.com', provider: 'openai', instrument: null }
const fingerprintOf = (evidence: string | null) =>
  authorityFingerprint({ personName: FACTS.person_name, role: FACTS.role, email: FACTS.email, provider: FACTS.provider, instrument: FACTS.instrument, evidenceDocumentId: evidence })

beforeEach(() => {
  h.base.stepUpAt = new SystemClock().now().toISOString()
  h.session = { ...h.base }
  h.audited = []
  h.sql = []
  h.blobs = []
  h.invoices = []
  h.documents = []
  h.responses = []
  h.answer = () => []
})

// ── SEC-006 · the consent authority register ─────────────────────────────────────────────
describe('SEC-006 · a consent authority takes two people', () => {
  it('registering never verifies: no verified_at is written, the creator is the session, the tick is only a claim', async () => {
    answer((t) => (/insert into market\.consent_authority/.test(t) ? [{ id: AUTHORITY }] : []))
    const state = await authorities.createAuthorityAction({ status: 'idle' }, form({ provider: 'openai', personName: 'J. Doe', channelEstablishedIndependently: 'true' }))
    expect(state).toMatchObject({ status: 'ok', code: 'created' })
    const [insert] = stmts(/insert into market\.consent_authority/)
    expect(insert.text).not.toMatch(/verified_at|verified_by|ops\.now\(\)/)
    expect(insert.params).toContain(h.base.userId)
  })

  it('an empty optional box is a field not given: no instrument is null, never an empty enum', async () => {
    answer((t) => (/insert into market\.consent_authority/.test(t) ? [{ id: AUTHORITY }] : []))
    const state = await authorities.createAuthorityAction({ status: 'idle' }, form({ provider: 'openai', instrument: '', personName: 'J. Doe', role: '', email: '', channelEstablishedIndependently: 'false' }))
    expect(state).toMatchObject({ status: 'ok', code: 'created' })
    const [insert] = stmts(/insert into market\.consent_authority/)
    expect(insert.params).not.toContain('')
  })

  it('a plain desk seat cannot confirm — the role that registers names does not verify them', async () => {
    const state = await authorities.confirmAuthorityAction({ status: 'idle' }, form({ authorityId: AUTHORITY }))
    expect(state).toMatchObject({ status: 'refused', code: 'permission_denied', detail: 'desk.authority.confirm' })
    expect(stmts(/consent_authority/)).toHaveLength(0)
    expect(h.audited.at(-1)).toMatchObject({ action: 'desk.authorities.confirmed', meta: { outcome: 'refused', reason: 'permission_denied' } })
  })

  it('the creator cannot confirm their own entry, even as a desk lead', async () => {
    as('desk_lead')
    answer((t) => (/from market\.consent_authority/.test(t) ? [{ created_by: h.base.userId, verified_at: null, active: true, channel_evidence_document_id: 'doc-1' }] : []))
    const state = await authorities.confirmAuthorityAction({ status: 'idle' }, form({ authorityId: AUTHORITY }))
    expect(state).toMatchObject({ status: 'refused', code: 'authority_second_person' })
    expect(stmts(/update market\.consent_authority/)).toHaveLength(0)
    expect(h.audited.at(-1)).toMatchObject({ action: 'desk.authorities.confirmed', meta: { outcome: 'refused', reason: 'authority_second_person' } })
  })

  it('no channel evidence, attached then or now, is refused', async () => {
    as('desk_lead')
    answer((t) => (/from market\.consent_authority/.test(t) ? [{ ...FACTS, created_by: CREATOR, verified_at: null, active: true, channel_evidence_document_id: null }] : []))
    const state = await authorities.confirmAuthorityAction({ status: 'idle' }, form({ authorityId: AUTHORITY, fingerprint: fingerprintOf(null) }))
    expect(state).toMatchObject({ status: 'refused', code: 'authority_evidence_required' })
    expect(stmts(/update market\.consent_authority/)).toHaveLength(0)
  })

  it('compliance confirms someone else\'s entry with the document attached now: stored, bound, verified by the session', async () => {
    as('compliance')
    answer((t) => {
      if (/from market\.consent_authority/.test(t)) return [{ ...FACTS, created_by: CREATOR, verified_at: null, active: true, channel_evidence_document_id: null }]
      if (/insert into core\.document/.test(t)) return [{ id: 'evidence-doc' }]
      return []
    })
    // The confirmer attaches the document now: its own, so no evidence read is asked for.
    const state = await authorities.confirmAuthorityAction({ status: 'idle' }, form({ authorityId: AUTHORITY, fingerprint: fingerprintOf(null) }, { channelEvidence: pdf() }))
    expect(state).toMatchObject({ status: 'ok', code: 'confirmed' })
    expect(h.blobs).toHaveLength(1)
    const [lock] = stmts(/from market\.consent_authority/)
    expect(lock.text).toMatch(/for update/)
    const [update] = stmts(/update market\.consent_authority/)
    expect(update.text).toMatch(/verified_by = \$\d+::uuid/)
    expect(update.params).toEqual(expect.arrayContaining(['evidence-doc', h.base.userId, AUTHORITY]))
    expect(h.audited.map((a) => a.action)).toContain('desk.authorities.confirmed')
  })

  it('an impersonated confirmer is refused even though the guard asked for a read', async () => {
    as('desk_lead', { impersonatedBy: 'ops-admin' })
    const state = await authorities.confirmAuthorityAction({ status: 'idle' }, form({ authorityId: AUTHORITY }))
    expect(state).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(stmts(/consent_authority/)).toHaveLength(0)
  })

  it('confirming an already verified authority changes nothing', async () => {
    as('head_compliance')
    answer((t) => (/from market\.consent_authority/.test(t) ? [{ created_by: CREATOR, verified_at: '2026-09-01', active: true, channel_evidence_document_id: 'd' }] : []))
    const state = await authorities.confirmAuthorityAction({ status: 'idle' }, form({ authorityId: AUTHORITY }))
    expect(state).toMatchObject({ status: 'ok', code: 'already_confirmed' })
    expect(stmts(/update market\.consent_authority/)).toHaveLength(0)
  })
})

describe('SEC-006 · a consent the desk records carries the provider\'s own document', () => {
  const request = (t: string) => (/from market\.consent_request/.test(t) ? [{ slice_id: SLICE, authority_id: AUTHORITY, seller_tenant_id: TENANT }] : null)

  it('a consent without the provider\'s document is refused before the core is called', async () => {
    answer((t) => request(t) ?? [])
    const state = await consents.recordConsentResponseAction({ status: 'idle' }, form({ consentRequestId: REQUEST, outcome: 'accepted', responseText: 'Approved by email.' }))
    expect(state).toMatchObject({ status: 'refused', code: 'consent_needs_document' })
    expect(h.responses).toHaveLength(0)
  })

  it('with the document: the bytes are filed under the seller, the instrument names the slice and the bytes, the core gets its id', async () => {
    answer((t) => request(t) ?? (/insert into core\.document/.test(t) ? [{ id: 'provider-bytes' }] : []))
    const state = await consents.recordConsentResponseAction(
      { status: 'idle' },
      form({ consentRequestId: REQUEST, outcome: 'accepted', responseText: 'Approved by counsel.' }, { providerDocument: pdf() }),
    )
    expect(state).toMatchObject({ status: 'ok', code: 'consented' })
    const [stored] = stmts(/insert into core\.document/)
    expect(stored.params).toEqual(expect.arrayContaining([TENANT, 'consent_written_response']))
    expect(h.documents).toEqual([
      expect.objectContaining({
        tenantId: TENANT,
        kind: 'consent_instrument',
        body: expect.objectContaining({ slice_id: SLICE, consent_request_id: REQUEST, authority_id: AUTHORITY, provider_document: { document_id: 'provider-bytes', sha256: 'b'.repeat(64) } }),
      }),
    ])
    expect(h.responses).toEqual([expect.objectContaining({ sliceId: SLICE, outcome: 'consented', documentId: 'manifest-doc' })])
  })

  it('fix round (verifier 2 #6): a refusal recorded for the provider needs the provider\'s written answer too — its text alone is refused, the core never called', async () => {
    answer((t) => request(t) ?? [])
    const state = await consents.recordConsentResponseAction({ status: 'idle' }, form({ consentRequestId: REQUEST, outcome: 'refused', responseText: 'Declined.' }))
    expect(state).toMatchObject({ status: 'refused', code: 'refusal_needs_document' })
    expect(h.responses).toEqual([])
  })

  it('a refusal with the provider\'s document reaches the core as a bound document', async () => {
    answer((t) => request(t) ?? (/insert into core\.document/.test(t) ? [{ id: 'provider-bytes' }] : []))
    const state = await consents.recordConsentResponseAction(
      { status: 'idle' },
      form({ consentRequestId: REQUEST, outcome: 'refused', responseText: 'Declined.' }, { providerDocument: pdf() }),
    )
    expect(state.status).toBe('ok')
    expect(h.documents).toEqual([expect.objectContaining({ kind: 'consent_refusal', body: expect.objectContaining({ provider_document: { document_id: 'provider-bytes', sha256: 'b'.repeat(64) } }) })])
    expect(h.responses).toEqual([expect.objectContaining({ outcome: 'refused', documentId: 'manifest-doc' })])
  })
})

// ── SEC-009 · the fee, the baseline, the recoveries ──────────────────────────────────────
type DealRow = { baseline_stranded: string | null; baseline_signed_at: unknown; realised_stranded: string | null; fee_floor?: string | null; fee_cap?: string | null; baseline_currency?: string; residency?: string }
type FxAnswer = { id: string; base: string; quote: string; rate: string; rate_date: string }

function invoiceWorld(o: { deal?: Partial<DealRow>; recovered?: string; issued?: string[]; independentDue?: string; insert?: unknown[] | Error; fx?: FxAnswer[] }): Answer {
  const deal = { tenant_id: TENANT, baseline_currency: 'USD', fee_rate: '0.15', fee_floor: null, fee_cap: null, residency: 'US', baseline_stranded: '100000', baseline_signed_at: '2026-09-01', realised_stranded: null, ...o.deal }
  return (t) => {
    if (/for update of d/.test(t)) return [deal]
    if (/as total/.test(t)) return [{ total: o.recovered ?? '0' }]
    if (/select fee::text from desk\.fee_invoice/.test(t)) return (o.issued ?? []).map((fee) => ({ fee }))
    if (/with d as/.test(t)) return [{ due: o.independentDue ?? '0' }]
    if (/insert into desk\.fee_invoice/.test(t)) return o.insert ?? [{ id: 'invoice-row' }]
    if (/from register\.fx_rate/.test(t)) return o.fx ?? []
    return []
  }
}

describe('SEC-009 · an invoice bills only what is new', () => {
  beforeEach(() => as('desk'))

  it('a second click with nothing new bills nothing — the processor is never called', async () => {
    answer(invoiceWorld({ recovered: '60000', issued: ['9000'] }))
    const state = await deals.issueInvoiceAction({ status: 'idle' }, form({ dealId: DEAL }))
    expect(state).toMatchObject({ status: 'refused', code: 'invoice_nothing_new' })
    expect(h.invoices).toHaveLength(0)
    expect(stmts(/insert into desk\.fee_invoice/)).toHaveLength(0)
  })

  it('a top-up after a new recovery is billed, as the difference, keyed on what is billed', async () => {
    answer(invoiceWorld({ recovered: '80000', issued: ['9000'], independentDue: '3000' }))
    const state = await deals.issueInvoiceAction({ status: 'idle' }, form({ dealId: DEAL }))
    expect(state).toMatchObject({ status: 'ok', code: 'invoiced' })
    expect(h.invoices).toEqual([{ idempotencyKey: `desk.fee_invoice:${DEAL}:80000`, amount: '3000', currency: 'USD' }])
    const [insert] = stmts(/insert into desk\.fee_invoice/)
    expect(insert.params).toEqual(expect.arrayContaining(['80000', '3000']))
  })

  it('only recoveries a second person confirmed, in the baseline currency, count; the deal row is locked', async () => {
    answer(invoiceWorld({ recovered: '60000', independentDue: '9000' }))
    await deals.issueInvoiceAction({ status: 'idle' }, form({ dealId: DEAL }))
    const [sum] = stmts(/as total/)
    expect(sum.text.replace(/\s+/g, ' ')).toMatch(/join desk\.recovery_confirmation c on c\.recovery_event_id = e\.id/)
    expect(sum.text).toMatch(/e\.currency = \$\d+/)
    expect(stmts(/for update of d/)).toHaveLength(1)
  })

  it('the independent recompute is the database\'s arithmetic, and more than 1 % apart blocks', async () => {
    answer(invoiceWorld({ recovered: '60000', independentDue: '9100' }))
    const state = await deals.issueInvoiceAction({ status: 'idle' }, form({ dealId: DEAL }))
    expect(state).toMatchObject({ status: 'refused', code: 'recompute_blocked' })
    expect(h.invoices).toHaveLength(0)
  })

  it('a race that reaches the UNIQUE (deal_id, recovered) is nothing new, not an error', async () => {
    answer(invoiceWorld({ recovered: '60000', independentDue: '9000', insert: Object.assign(new Error('duplicate key'), { code: '23505' }) }))
    const state = await deals.issueInvoiceAction({ status: 'idle' }, form({ dealId: DEAL }))
    expect(state).toMatchObject({ status: 'refused', code: 'invoice_nothing_new' })
  })

  it('an unsigned baseline is not invoiced', async () => {
    answer(invoiceWorld({ deal: { baseline_signed_at: null } }))
    const state = await deals.issueInvoiceAction({ status: 'idle' }, form({ dealId: DEAL }))
    expect(state).toMatchObject({ status: 'refused', code: 'baseline_incomplete' })
  })
})

describe('fix round (verifier 2 #4) · the fee in the baseline\'s currency, the bill in the party\'s', () => {
  beforeEach(() => as('desk'))
  const USDTRY: FxAnswer = { id: 'fx-usdtry', base: 'USD', quote: 'TRY', rate: '40', rate_date: '2026-09-01' }

  it('a TR customer with a USD baseline is billed the fee CONVERTED to TRY at the dated rate, and the row names it', async () => {
    answer(invoiceWorld({ deal: { residency: 'TR', baseline_currency: 'USD' }, recovered: '80000', issued: ['9000'], independentDue: '3000', fx: [USDTRY] }))
    const state = await deals.issueInvoiceAction({ status: 'idle' }, form({ dealId: DEAL }))
    expect(state).toMatchObject({ status: 'ok', code: 'invoiced' })
    expect(h.invoices).toEqual([{ idempotencyKey: `desk.fee_invoice:${DEAL}:80000`, amount: '120000', currency: 'TRY' }])
    const [insert] = stmts(/insert into desk\.fee_invoice/)
    // fee and currency stay the baseline's; the invoiced pair and the rate are the bill's.
    expect(insert.params).toEqual(expect.arrayContaining(['80000', '3000', 'USD', '120000', 'TRY', 'fx-usdtry']))
    const [fx] = stmts(/from register\.fx_rate/)
    expect(fx.text).toMatch(/rate_date <= ops\.today\(\)/)
  })

  it('a US customer with a TRY baseline is billed the fee converted to USD — never the TRY number labelled USD', async () => {
    answer(invoiceWorld({ deal: { residency: 'US', baseline_currency: 'TRY', baseline_stranded: '4000000' }, recovered: '80000', issued: ['9000'], independentDue: '3000', fx: [USDTRY] }))
    expect(await deals.issueInvoiceAction({ status: 'idle' }, form({ dealId: DEAL }))).toMatchObject({ status: 'ok', code: 'invoiced' })
    expect(h.invoices).toEqual([{ idempotencyKey: `desk.fee_invoice:${DEAL}:80000`, amount: '75', currency: 'USD' }])
  })

  it('no dated rate, no invoice: fx_rate_missing, and the processor is never called', async () => {
    answer(invoiceWorld({ deal: { residency: 'TR', baseline_currency: 'USD' }, recovered: '80000', issued: ['9000'], independentDue: '3000', fx: [] }))
    expect(await deals.issueInvoiceAction({ status: 'idle' }, form({ dealId: DEAL }))).toMatchObject({ status: 'refused', code: 'fx_rate_missing' })
    expect(h.invoices).toHaveLength(0)
    expect(stmts(/insert into desk\.fee_invoice/)).toHaveLength(0)
  })

  it('the same currency on both sides bills the fee as it is, with no conversion named', async () => {
    answer(invoiceWorld({ deal: { residency: 'TR', baseline_currency: 'TRY' }, recovered: '80000', issued: ['9000'], independentDue: '3000', fx: [USDTRY] }))
    expect(await deals.issueInvoiceAction({ status: 'idle' }, form({ dealId: DEAL }))).toMatchObject({ status: 'ok' })
    expect(h.invoices).toEqual([{ idempotencyKey: `desk.fee_invoice:${DEAL}:80000`, amount: '3000', currency: 'TRY' }])
    const [insert] = stmts(/insert into desk\.fee_invoice/)
    expect(insert.params).not.toContain('fx-usdtry')
  })
})

describe('SEC-009 · the baseline is the deal\'s own and stays signed', () => {
  beforeEach(() => as('desk'))

  it('a countersigned baseline is not generated again', async () => {
    answer((t) => (/from desk\.deal/.test(t) ? [{ tenant_id: TENANT, baseline_signed_at: '2026-09-01' }] : []))
    const state = await deals.generateBaselineDocumentAction({ status: 'idle' }, form({ dealId: DEAL, forecastId: SLICE }))
    expect(state).toMatchObject({ status: 'refused', code: 'baseline_frozen' })
    expect(stmts(/stranding_forecast/)).toHaveLength(0)
    expect(stmts(/from desk\.deal/)[0].text).toMatch(/for update/)
  })

  it('SEC2-029: the countersigner is an ACTIVE person who can sign — a suspended one is never named on a baseline', async () => {
    answer((t) => {
      if (/from desk\.deal/.test(t)) return [{ tenant_id: TENANT, baseline_signed_at: null }]
      if (/from register\.stranding_forecast/.test(t)) return [{ tenant_id: TENANT, stranded_p50: '1000', currency: 'USD' }]
      return []
    })
    const state = await deals.generateBaselineDocumentAction({ status: 'idle' }, form({ dealId: DEAL, forecastId: SLICE }))
    // Nobody active can sign here: refused, and no envelope is opened.
    expect(state).toMatchObject({ status: 'refused', code: 'not_found' })
    const [pick] = stmts(/from core\.v_member_authority v join auth\."user" u/)
    expect(pick.text.replace(/\s+/g, ' ')).toMatch(/v\.authority = 'sign' and u\.status = 'active'/)
  })

  it('another organisation\'s forecast is answered exactly like a missing one — the read is bound to the deal\'s tenant', async () => {
    answer((t) => (/from desk\.deal/.test(t) ? [{ tenant_id: TENANT, baseline_signed_at: null }] : []))
    const foreign = await deals.generateBaselineDocumentAction({ status: 'idle' }, form({ dealId: DEAL, forecastId: SLICE }))
    const [read] = stmts(/from register\.stranding_forecast/)
    expect(read.text).toMatch(/tenant_id = \$\d+::uuid/)
    expect(read.params).toEqual([SLICE, TENANT])
    expect(foreign).toMatchObject({ status: 'refused', code: 'not_found', detail: 'forecast' })
  })

  it('a deal on another organisation\'s commitment is not opened', async () => {
    const state = await deals.createDealAction({ status: 'idle' }, form({ tenantId: TENANT, commitmentId: SLICE }))
    expect(state).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(stmts(/insert into desk\.deal/)).toHaveLength(0)
  })
})

describe('SEC-009 · a recovery counts once a second desk person confirms it', () => {
  beforeEach(() => as('desk'))
  const recordForm = (currency = 'USD') => form({ dealId: DEAL, kind: 'reallocated', amount: '5000', currency, evidenceUri: 'https://blob.example/e.pdf', occurredOn: '2026-09-10' })

  it('is recorded only against a countersigned baseline, in its currency, by the session\'s person', async () => {
    answer((t) => {
      if (/from desk\.deal/.test(t)) return [{ tenant_id: TENANT, baseline_signed_at: '2026-09-01', baseline_currency: 'USD' }]
      if (/insert into core\.document/.test(t)) return [{ id: 'ev-doc' }]
      if (/insert into desk\.recovery_event/.test(t)) return [{ id: EVENT }]
      return []
    })
    expect(await deals.recordRecoveryEventAction({ status: 'idle' }, recordForm('EUR'))).toMatchObject({ status: 'refused', code: 'recovery_currency_mismatch' })
    expect(await deals.recordRecoveryEventAction({ status: 'idle' }, recordForm('usd'))).toMatchObject({ status: 'ok', code: 'recorded' })
    const [insert] = stmts(/insert into desk\.recovery_event/)
    expect(insert.params).toContain(h.base.userId)
  })

  it('is not recorded before the baseline is countersigned', async () => {
    answer((t) => (/from desk\.deal/.test(t) ? [{ tenant_id: TENANT, baseline_signed_at: null, baseline_currency: 'USD' }] : []))
    expect(await deals.recordRecoveryEventAction({ status: 'idle' }, recordForm())).toMatchObject({ status: 'refused', code: 'baseline_incomplete' })
  })

  it('the recorder cannot confirm it', async () => {
    answer((t) => (/from desk\.recovery_event/.test(t) ? [{ deal_id: DEAL, recorded_by: h.base.userId, confirmed: false }] : []))
    const state = await deals.confirmRecoveryEventAction({ status: 'idle' }, form({ recoveryEventId: EVENT }))
    expect(state).toMatchObject({ status: 'refused', code: 'recovery_second_person' })
    expect(stmts(/insert into desk\.recovery_confirmation/)).toHaveLength(0)
  })

  it('another desk person confirms it once; a second confirmation changes nothing', async () => {
    answer((t) => {
      if (/from desk\.recovery_event/.test(t)) return [{ deal_id: DEAL, recorded_by: CREATOR, confirmed: false }]
      if (/insert into desk\.recovery_confirmation/.test(t)) return [{ id: EVENT }]
      return []
    })
    expect(await deals.confirmRecoveryEventAction({ status: 'idle' }, form({ recoveryEventId: EVENT }))).toMatchObject({ status: 'ok', code: 'confirmed' })
    expect(h.audited.map((a) => a.action)).toContain('desk.deal.recovery_confirmed')
    answer((t) => (/from desk\.recovery_event/.test(t) ? [{ deal_id: DEAL, recorded_by: CREATOR, confirmed: true }] : []))
    expect(await deals.confirmRecoveryEventAction({ status: 'idle' }, form({ recoveryEventId: EVENT }))).toMatchObject({ status: 'ok', code: 'already_confirmed' })
  })

  it('the database\'s own refusal of a racing recorder comes back as the same code', async () => {
    answer((t) => {
      if (/from desk\.recovery_event/.test(t)) return [{ deal_id: DEAL, recorded_by: CREATOR, confirmed: false }]
      if (/insert into desk\.recovery_confirmation/.test(t)) return Object.assign(new Error('recovery_second_person: the person who recorded a recovery does not confirm it (05 §3 rule 3)'), { code: '42501' })
      return []
    })
    expect(await deals.confirmRecoveryEventAction({ status: 'idle' }, form({ recoveryEventId: EVENT }))).toMatchObject({ status: 'refused', code: 'recovery_second_person' })
  })
})

// ── SEC-018 · the desk's alert board ─────────────────────────────────────────────────────
describe('SEC-018 · the desk reads no index page but the intake return', () => {
  it('filters on the subject, exactly', async () => {
    await internalAlerts(h.session as never)
    const [q] = stmts(/from ops\.internal_alert/)
    const text = q.text.replace(/\s+/g, ' ')
    expect(text).toContain("subject_ref is null or not starts_with(subject_ref, 'index') or starts_with(subject_ref, 'index_intake:')")
  })

  it('SEC2-014: and no page of compliance\'s — every compliance title is excluded by name', async () => {
    await internalAlerts(h.session as never)
    const [q] = stmts(/from ops\.internal_alert/)
    expect(q.text.replace(/\s+/g, ' ')).toMatch(/and title not in \(\$\d+(, \$\d+)*\)/)
    for (const title of COMPLIANCE_ALERT_TITLES) expect(q.params, title).toContain(title)
    expect(COMPLIANCE_ALERT_TITLES).toEqual(expect.arrayContaining(['sanctions_hit', 'sla_breach']))
  })
})

// ── SEC2-025 · the staff acts that move money or verify ask for a fresh step-up ─────────
describe('SEC2-025 · a stale or missing step-up is refused before anything is read', () => {
  it.each([
    ['recordConsentResponseAction', 'desk', 'desk.consents.response_recorded', () => consents.recordConsentResponseAction({ status: 'idle' }, form({ consentRequestId: REQUEST, outcome: 'accepted', responseText: 'Approved.' }, { providerDocument: pdf() }))],
    ['recordExecutionAction', 'desk', 'desk.executions.confirmed', () => executions.recordExecutionAction({ status: 'idle' }, form({ sliceId: SLICE, opProvisioned: 'true', opBillingReattributed: 'true', opObligationNetted: 'true', buyerProviderTenantRef: 'azure/sub-buyer' }))],
    ['confirmRecoveryEventAction', 'desk', 'desk.deal.recovery_confirmed', () => deals.confirmRecoveryEventAction({ status: 'idle' }, form({ recoveryEventId: EVENT }))],
    ['issueInvoiceAction', 'desk', 'desk.deal.invoice_issued', () => deals.issueInvoiceAction({ status: 'idle' }, form({ dealId: DEAL }))],
    ['confirmAuthorityAction', 'desk_lead', 'desk.authorities.confirmed', () => authorities.confirmAuthorityAction({ status: 'idle' }, form({ authorityId: AUTHORITY, fingerprint: fingerprintOf('doc-1') }))],
  ] as const)('%s → step_up_required, with its row, and no statement', async (_name, role, action, run) => {
    for (const stale of [null, '2026-01-01T00:00:00.000Z']) {
      as(role, { stepUpAt: stale })
      h.sql = []
      h.audited = []
      const state = await run()
      expect(state).toMatchObject({ status: 'refused', code: 'step_up_required' })
      expect(h.sql).toEqual([])
      expect(h.audited).toEqual([expect.objectContaining({ action, meta: { outcome: 'refused', reason: 'step_up_required', confirmedBefore: stale !== null } })])
    }
    expect(h.responses).toEqual([])
    expect(h.invoices).toEqual([])
  })

  it('an unrelated desk act (registering a name) asks for none', async () => {
    as('desk', { stepUpAt: null })
    answer((t) => (/insert into market\.consent_authority/.test(t) ? [{ id: AUTHORITY }] : []))
    const state = await authorities.createAuthorityAction({ status: 'idle' }, form({ provider: 'openai', personName: 'J. Doe', channelEstablishedIndependently: 'true' }))
    expect(state).toMatchObject({ status: 'ok', code: 'created' })
  })
})

// ── SEC-041 · the desk instrument writer ─────────────────────────────────────────────────
describe('SEC-041 · a mode flip keeps its history, like the admin path', () => {
  beforeEach(() => as('ops_admin'))
  const current = {
    id: RULE, provider: 'openai', instrument: 'api_usage', region: 'us', data_class: 'usage', price_mode: 'desk', market_form: 'assignment',
    integration_depth: 'consented', consent_status: 'standing', refused_in_writing: false, refusal_document_id: null, min_lot: null,
    unit: 'usd', divisible: true, buyer_guarantee: false, consent_cycle_days_p50: null, refused_classes: ['promotional', 'trial'],
  }

  it('closes the current row and inserts its successor with a schema-qualified cast', async () => {
    answer((t) => (/^select/.test(t.trim()) ? [current] : /insert into market\.instrument_rule/.test(t) ? [{ id: 'successor' }] : []))
    const state = await instruments.changeInstrumentModeAction({ status: 'idle' }, form({ instrumentRuleId: RULE, priceMode: 'rfq', triggerFacts: 'twenty RFQs in a month' }))
    expect(state).toMatchObject({ status: 'ok', code: 'changed', ref: 'successor' })
    const [read] = stmts(/from market\.instrument_rule/)
    expect(read.text).toMatch(/effective_to is null or effective_to > /)
    expect(read.text).toMatch(/for update/)
    expect(stmts(/update market\.instrument_rule set effective_to/)).toHaveLength(1)
    const [insert] = stmts(/insert into market\.instrument_rule/)
    // Every cast to the type names its schema: `::price_mode` alone does not resolve.
    expect(insert.text.match(/::(\w+\.)?price_mode\b/g)).toEqual(['::market.price_mode'])
    expect(stmts(/set price_mode/)).toHaveLength(0)
    expect(h.audited.find((a) => a.action === 'desk.instruments.mode_changed')?.meta).toMatchObject({ from_price_mode: 'desk', to_price_mode: 'rfq', successor_rule: 'successor' })
  })

  it('a row that is no longer current is not found — history is not edited', async () => {
    answer(() => [])
    const state = await instruments.changeInstrumentModeAction({ status: 'idle' }, form({ instrumentRuleId: RULE, priceMode: 'rfq', triggerFacts: 'facts' }))
    expect(state).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(stmts(/update market\.instrument_rule|insert into market\.instrument_rule/)).toHaveLength(0)
  })
})

// ── SEC-064 · the desk jobs audit into the staff chain ──────────────────────────────────
describe('SEC-064 · the desk CRM jobs write to the staff chain, naming the organisation in the detail', () => {
  it('realise_at_expiry, desk_handoff_leads and desk_sla_breach', async () => {
    answer((t) => {
      if (/from desk\.deal d/.test(t)) return [{ deal_id: DEAL, tenant_id: TENANT, baseline_stranded: '1000', baseline_currency: 'USD', commitment_id: SLICE, provider: 'openai', starts_on: '2026-01-01', ends_on: '2026-06-30' }]
      if (/from register\.usage_line/.test(t)) return []
      if (/distinct on \(c\.id\)/.test(t)) return [{ commitment_id: SLICE, tenant_id: TENANT, provider: 'azure_foundry', projected_stranding_usd: '200000', currency: 'USD' }]
      if (/from core\.tenant t/.test(t)) return [{ tenant_id: TENANT, tenant_name: 'Northwind', first_run: '2026-01-01T00:00:00Z', last_success: null }]
      return []
    })
    await jobs.realiseAtExpiry()
    await jobs.deskHandoffLeads()
    await jobs.deskSlaBreach()
    // The instrument follows the provider, never the commitment kind (round 3 Stage 1).
    const [lead] = stmts(/insert into desk\.lead/)
    expect(lead.params).toContain('azure_ptu')
    const rows = h.audited.filter((a) => ['desk.deal.realised', 'desk.lead.auto_created', 'desk.register_ops.sla_breached'].includes(a.action))
    expect(rows.map((r) => r.action).sort()).toEqual(['desk.deal.realised', 'desk.lead.auto_created', 'desk.register_ops.sla_breached'])
    for (const r of rows) {
      expect(r.tenantId, r.action).toBeNull()
      expect(r.meta?.tenantId, r.action).toBe(TENANT)
    }
  })
})
