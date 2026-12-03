/* The seven-field save and the one-term save (B1-S N-2; w3-register.md §4.4–§4.5, §5.4; BUILD-SPEC-
   W3-7 V4, V5) — lib/actions/register/commitments.ts through `guardedRegister()` with the database
   replaced by a scripted transaction (the harness of tests/actions/register/terms-check.test.ts).

   Pinned here:
     · the first save takes a STORED Order Form (`documentId`, this organisation's `order_form`
       document or `not_found`) and never a file; it marks every PENDING_TERMS key "Not entered
       yet"; the instrument follows the provider; amount and end are quoted or marked;
     · an edit of the basics, and every one-term save, carries the version the screen read —
       another version is `commitment_changed` and nothing is written;
     · each kind of term is read by its kind (`termValueFrom`): yes/no needs an answer, a model lock
       names a model, a rate is a triple above zero (SEC-024), rollover needs a value;
     · a term save writes its column, its clause and `array_remove(terms_pending, field)`, re-opens a
       verified record, and is audited `register.commitment.save { step: <field> }`;
     · an impersonated session saves nothing.
   Against a real Postgres (the CHECK, the column grant, the revision): tests/db/commitment-terms-
   pending.test.ts. */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { PENDING_TERMS, TERM_ORDER } from '@/domain/register/terms'

type Row = Record<string, unknown>
type Responder = (text: string, params: unknown[]) => Row[] | Error | undefined

const h = vi.hoisted(() => ({
  audited: [] as { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }[],
  executed: [] as { text: string; params: unknown[] }[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | Error | undefined)[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Sam Lee',
    email: 'sam@northwind.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Northwind Systems',
    role: 'finops' as string,
    orgType: 'customer',
    kybTier: 'T2',
    grants: [] as string[],
    accountKind: 'company',
    activeMembers: 4,
    memberships: [],
    impersonatedBy: null as string | null,
    ip: '203.0.113.9',
  },
}))

class NotSignedIn extends Error {}
class NotPermitted extends Error {
  readonly code: string
  constructor(code: string) {
    super(code)
    this.code = code
  }
}

vi.mock('@/lib/db/client', () => ({
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  runtimeSql: () => {
    throw new Error('no database')
  },
  authSql: () => {
    throw new Error('no database')
  },
  migratorSql: () => {
    throw new Error('no database')
  },
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/auth/session', () => ({
  NotSignedIn,
  NotPermitted,
  requireSession: async () => h.session,
  getSession: async () => h.session,
  activeTenant: (s: { organizationId: string; orgType: string; role: string; kybTier: string; userId: string }) => ({
    tenantId: s.organizationId, orgType: s.orgType, dbRole: 'app_tenant', role: s.role, kybTier: s.kybTier, userId: s.userId, grants: [], accountKind: 'company', activeMembers: 4,
  }),
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; tenantId?: string | null; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, tenantId: i.tenantId, resource: i.resource, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/register/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/register/sql')>()
  const dialect = new PgDialect()
  function run(query: Parameters<typeof dialect.sqlToQuery>[0]): Row[] {
    const { sql, params } = dialect.sqlToQuery(query)
    const text = sql.replace(/\s+/g, ' ').trim()
    h.executed.push({ text, params })
    for (const r of h.responders) {
      const out = r(text, params)
      if (out instanceof Error) throw out
      if (out) return out
    }
    return []
  }
  const tx = { execute: async (q: unknown) => run(q as never) }
  return {
    ...actual,
    asRegisterTenant: async (_c: unknown, fn: (t: unknown) => Promise<unknown>) => fn(tx),
    rows: async (_tx: unknown, q: unknown) => run(q as never),
    one: async (_tx: unknown, q: unknown) => run(q as never)[0] ?? null,
  }
})

const { saveCommitmentAction, saveCommitmentTermAction } = await import('@/lib/actions/register/commitments')
const { termValueFrom } = await import('@/lib/actions/register/commitment-core')

const KEY = 'idem-key-0001'
const COMMITMENT = '44444444-4444-4444-8444-444444444444'
const DOCUMENT = '55555555-5555-4555-8555-555555555555'
const IDLE = { status: 'idle' } as const

const respond = (r: Responder) => h.responders.push(r)
const ran = (prefix: string) => h.executed.filter((e) => e.text.startsWith(prefix))

function form(fields: Record<string, string>, file?: File): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  if (file) f.append('orderForm', file)
  return f
}

const BASICS = {
  idempotencyKey: KEY,
  label: 'OpenAI prepaid credits 2026',
  provider: 'openai',
  kind: 'prepaid_credit',
  amount: '90000.00',
  currency: 'USD',
  startsOn: '2026-03-01',
  endsOn: '2027-01-10',
  'clause.amount.page': '2',
  'clause.amount.quote': 'USD 90,000 payable in advance',
  'clause.ends_on.unknown': 'on',
}

/** The locked row a term save reads: its version, quality and currency. */
function locked(o: { version?: number; quality?: string } = {}) {
  respond((t) => (t.startsWith('select version, data_quality::text as data_quality, currency from register.commitment') ? [{ version: o.version ?? 3, data_quality: o.quality ?? 'unverified', currency: 'USD' }] : undefined))
  respond((t) => (t.startsWith('update register.commitment set') ? [{ version: (o.version ?? 3) + 1, terms_pending: ['rollover'] }] : undefined))
}

const term = (fields: Record<string, string>) => saveCommitmentTermAction(IDLE, form({ idempotencyKey: KEY, commitmentId: COMMITMENT, version: '3', ...fields }))

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.session.role = 'finops'
  h.session.impersonatedBy = null
})

describe('saveCommitmentAction — the seven basics against a stored Order Form', () => {
  it('creates the record with every term not entered yet, the provider’s instrument, and the stored document', async () => {
    respond((t) => (t.startsWith('select id::text from core.document') ? [{ id: DOCUMENT }] : undefined))
    respond((t) => (t.startsWith('insert into register.commitment') ? [{ id: COMMITMENT, version: 1, terms_pending: [...PENDING_TERMS] }] : undefined))
    const out = await saveCommitmentAction(IDLE, form({ ...BASICS, documentId: DOCUMENT }))
    expect(out).toMatchObject({ status: 'ok', code: 'commitment_created', ref: COMMITMENT, detail: '1' })
    const doc = ran('select id::text from core.document')[0]
    expect(doc.text).toContain("kind = 'order_form'")
    const insert = ran('insert into register.commitment')[0]
    expect(insert.text).toContain('register.instrument_for_provider(')
    expect(insert.text).toContain('terms_pending')
    expect(insert.params).toContain(JSON.stringify(PENDING_TERMS))
    expect(insert.params).toContain(DOCUMENT)
    expect(h.audited.find((a) => a.meta?.step)).toMatchObject({ action: 'register.commitment.save', resource: `commitment:${COMMITMENT}`, meta: { step: 'basics', version: 1, created: true, document_id: DOCUMENT } })
  })

  it('a document that is not this organisation’s Order Form reads as none: `not_found`, nothing written', async () => {
    expect(await saveCommitmentAction(IDLE, form({ ...BASICS, documentId: DOCUMENT }))).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(ran('insert into register.commitment')).toHaveLength(0)
  })

  it('never reads a file from the body (V4): an Order Form posted inline is ignored', async () => {
    respond((t) => (t.startsWith('insert into register.commitment') ? [{ id: COMMITMENT, version: 1, terms_pending: [...PENDING_TERMS] }] : undefined))
    const pdf = new File([new TextEncoder().encode('%PDF-1.7 inline')], 'order-form.pdf', { type: 'application/pdf' })
    expect(await saveCommitmentAction(IDLE, form(BASICS, pdf))).toMatchObject({ status: 'ok', code: 'commitment_created' })
    expect(ran('insert into core.document')).toHaveLength(0)
    expect(ran('insert into register.commitment')[0].params).not.toContain(DOCUMENT)
  })

  it('a term ends after it starts; no citation and no Order Form are asked for (plan 3a, 9 Oct 2026)', async () => {
    expect(await saveCommitmentAction(IDLE, form({ ...BASICS, endsOn: '2026-02-01' }))).toMatchObject({ status: 'refused', code: 'term_invalid' })
    expect(h.executed).toHaveLength(0)
    const bare = { ...BASICS } as Record<string, string>
    for (const k of Object.keys(bare)) if (k.startsWith('clause.') || k === 'documentId') delete bare[k]
    respond((t) => (t.startsWith('insert into register.commitment') ? [{ id: COMMITMENT, version: 1, terms_pending: [...PENDING_TERMS] }] : undefined))
    expect(await saveCommitmentAction(IDLE, form(bare))).toMatchObject({ status: 'ok', code: 'commitment_created' })
  })

  it('an edit of the basics carries the version read; another version is `commitment_changed`', async () => {
    expect(await saveCommitmentAction(IDLE, form({ ...BASICS, id: COMMITMENT }))).toMatchObject({ status: 'invalid' })
    respond((t) => (t.startsWith('select version, data_quality::text as data_quality, source_document_id') ? [{ version: 5, data_quality: 'verified', source_document_id: DOCUMENT }] : undefined))
    expect(await saveCommitmentAction(IDLE, form({ ...BASICS, id: COMMITMENT, version: '4' }))).toMatchObject({ status: 'refused', code: 'commitment_changed' })
    expect(ran('update register.commitment')).toHaveLength(0)
    respond((t) => (t.startsWith('update register.commitment set') ? [{ version: 6, terms_pending: [] }] : undefined))
    expect(await saveCommitmentAction(IDLE, form({ ...BASICS, id: COMMITMENT, version: '5' }))).toMatchObject({ status: 'ok', code: 'commitment_saved_reopened', detail: '6' })
    const upd = ran('update register.commitment set')[0]
    expect(upd.text).toContain("clause_refs = (clause_refs - 'amount' - 'starts_on' - 'ends_on')")
    // The optional details the form did not carry are left alone.
    expect(upd.text).not.toContain('provider_account_id =')
    expect(upd.text).not.toContain('parent_commitment_id =')
  })
})

describe('termValueFrom — each term by its kind', () => {
  it.each([
    ['rollover', { value: '' }, false],
    ['rollover', { value: 'forfeit' }, true],
    ['rollover', { value: 'sometimes' }, false],
    ['overage_rate_basis', { value: '' }, true],
    ['economic_structure', { value: 'take_or_pay' }, true],
    ['exchangeable', { value: '' }, false],
    ['exchangeable', { value: 'no' }, true],
    ['promotional', { value: 'yes' }, true],
    ['true_up_right', { value: 'unknown' }, true],
    ['true_up_right', { value: 'maybe' }, false],
    ['model_locked', { value: 'yes', models: '' }, false],
    ['model_locked', { value: 'yes', models: 'gpt-5.6, gpt-5.6-mini' }, true],
    ['model_locked', { value: 'no' }, true],
    ['termination_fee', { value: '25000.00' }, true],
    ['termination_fee', { value: '-1' }, false],
    ['exchange_policy_cliff', { value: '2027-02-01' }, true],
    ['exchange_policy_cliff', { value: '1 Feb 2027' }, false],
    ['committed_rate', { value: '0.0240', unit: 'per_million_dtok' }, false],
    ['committed_rate', { value: '0.0240', unit: 'per_million_dtok', currency: 'USD' }, true],
    ['committed_rate', { value: '', unit: '', currency: '' }, true],
    ['region', { value: 'westeurope' }, true],
    ['region', { value: 'x'.repeat(61) }, false],
  ] as const)('%s %j → %s', (field, post, good) => {
    expect(termValueFrom(field, post).ok).toBe(good)
  })

  it('a rate of zero or below is refused by code (SEC-024), not as a typo', () => {
    expect(termValueFrom('committed_rate', { value: '0', unit: 'per_ptu_month', currency: 'USD' })).toEqual({ ok: false, refusal: 'committed_rate_not_positive' })
  })

  it('every pending term has a reader', () => {
    for (const k of TERM_ORDER) expect(termValueFrom(k, { value: 'x' }), k).not.toEqual({ ok: false, fields: { value: 'not a term that is entered' } })
  })
})

describe('saveCommitmentTermAction — one term, against the version read', () => {
  it('writes the column, the clause, removes the key from terms_pending, and audits the step', async () => {
    locked()
    const out = await term({ field: 'rollover', value: 'forfeit', 'clause.rollover.page': '2', 'clause.rollover.quote': 'Unused Committed Spend shall not carry forward' })
    expect(out).toMatchObject({ status: 'ok', code: 'commitment_saved', ref: COMMITMENT, detail: '4' })
    const upd = ran('update register.commitment set')[0]
    expect(upd.text).toContain('rollover = $1::register.rollover_treatment')
    expect(upd.text).toContain('terms_pending = array_remove(terms_pending,')
    expect(upd.text).toContain("data_quality = 'unverified'")
    expect(upd.params).toEqual(expect.arrayContaining(['forfeit', 'rollover', 2, 'Unused Committed Spend shall not carry forward']))
    expect(h.audited.find((a) => a.meta?.step)).toMatchObject({ action: 'register.commitment.save', resource: `commitment:${COMMITMENT}`, meta: { step: 'rollover', version: 4, reopened_verification: false } })
  })

  it('a stale screen is `commitment_changed` and writes nothing', async () => {
    locked({ version: 7 })
    expect(await term({ field: 'rollover', value: 'forfeit' })).toMatchObject({ status: 'refused', code: 'commitment_changed' })
    expect(ran('update register.commitment')).toHaveLength(0)
  })

  it('another organisation’s commitment reads as none', async () => {
    expect(await term({ field: 'rollover', value: 'forfeit' })).toMatchObject({ status: 'refused', code: 'not_found' })
  })

  it('a verified record re-opens (16 §4.4)', async () => {
    locked({ quality: 'verified' })
    expect(await term({ field: 'portable', value: 'no' })).toMatchObject({ status: 'ok', code: 'commitment_saved_reopened' })
  })

  it('a value its kind does not take is `invalid` at its field; a rate at zero is refused by code', async () => {
    locked()
    expect(await term({ field: 'model_locked', value: 'yes' })).toMatchObject({ status: 'invalid', fields: { models: expect.any(String) } })
    expect(ran('update register.commitment')).toHaveLength(0)
    expect(await term({ field: 'committed_rate', value: '0', unit: 'per_ptu_month', currency: 'USD' })).toMatchObject({ status: 'refused', code: 'committed_rate_not_positive' })
  })

  it('a term that is not one to enter (a basic, the instrument, anything else) is `invalid`', async () => {
    for (const field of ['amount', 'instrument', 'data_quality']) {
      expect(await term({ field, value: 'x' })).toMatchObject({ status: 'invalid' })
    }
    expect(h.executed).toHaveLength(0)
  })

  it('a term with no citation (promotional) never touches clause_refs', async () => {
    locked()
    await term({ field: 'promotional', value: 'no', 'clause.promotional.page': '3' })
    expect(ran('update register.commitment set')[0].text).not.toContain('clause_refs')
  })

  it('an impersonated session saves nothing', async () => {
    h.session.impersonatedBy = '77777777-7777-4777-8777-777777777777'
    locked()
    expect(await term({ field: 'rollover', value: 'forfeit' })).toMatchObject({ status: 'refused', code: 'impersonation_refused' })
    expect(h.executed).toHaveLength(0)
  })
})
