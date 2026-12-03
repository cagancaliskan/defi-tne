/* The index Server Actions, end to end through `guarded()` with the database replaced by a
   scripted transaction.

   Each case is a rule the corpus states and the action must turn into a named REFUSAL (not an
   error, not an empty success) with an audit row:

     intake       accept refuses an incomplete pack and a UBO-overlap trade; P5-E's refusal is
                  lifted with its code; accept records the decision; reject needs a reason
                  (20 §9; ADR-03; Invariant 10; 04 §8.4 P18)
     publish      an open index_publication halt refuses first (08 §11 CB5/CB9); the database's
                  GOV1 guard (`gov1_entity_missing`, 04 §8.4.1 (1)) and `series_suspended` are
                  lifted verbatim; a flagged draft publishes as an assessment (04 §8.3)
     revise       once, within 48 hours, a data error, never after settlement (04 §8.5)
     oversight    the composition trigger refuses an unconstituted committee; minutes are
                  required; a subject is decided once (04 §8.4.1 (2); ADR-16)
     restore      four eyes: not the requester, not the index revenue owner, not while
                  impersonated; the request is locked, and a second approver racing the first
                  is refused `four_eyes_already_approved`, never an error (08 §6)
     permissions  a customer seat is refused and audited (integrity §2.3) */
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

type Row = Record<string, unknown>
type Responder = (text: string, params: unknown[]) => Row[] | Error | undefined

const h = vi.hoisted(() => ({
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  executed: [] as string[],
  responders: [] as ((text: string, params: unknown[]) => Record<string, unknown>[] | Error | undefined)[],
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Ayşe Korkmaz',
    email: 'index-admin@benchmark.example',
    status: 'active',
    locale: 'tr',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Exchange of AI Index Administration',
    role: 'index_admin' as string,
    orgType: 'benchmark_admin',
    kybTier: 'T0',
    memberships: [],
    impersonatedBy: null as string | null,
    /* SECURITY-R1 SEC-011: a confirmation inside the last ten minutes (lib/auth/step-up.ts),
       stamped fresh in beforeEach from the wall clock; a case that needs it stale sets it. */
    stepUpAt: null as string | null,
    ip: '203.0.113.7',
  },
  read: {} as Record<string, unknown>,
  enterPrint: { result: { status: 'ok', code: 'printed', data: { marketReferenceId: '99999999-9999-4999-8999-999999999999' } } as Record<string, unknown> },
  revenueTag: false,
  /* What computeWindow / writeDraft answer when a case sets them (SEC-018's assess-meta case). */
  write: {} as { computeWindow?: () => unknown; writeDraft?: () => unknown },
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
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; meta?: Record<string, unknown> }) => {
    h.audited.push({ action: i.action, meta: i.meta })
    return `audit-${h.audited.length}`
  },
}))
/* SECURITY-R1 SEC-034: the security notices a request or an apply queues, captured instead
   of reaching the outbox (lib/notify/security.ts has its own tests). */
const notices = vi.hoisted(() => [] as Record<string, unknown>[])
vi.mock('@/lib/notify/security', () => ({
  notifySecurity: async (n: Record<string, unknown>) => {
    notices.push(n)
    return { queued: 1, failed: 0 }
  },
}))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/auth/sql', () => ({
  asStaff: async (_u: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}),
  raw: (s: TemplateStringsArray) => s.join('?'),
  rows: async () => [{ n: h.revenueTag ? 1 : 0 }],
}))
vi.mock('@/adapters', () => ({ adapters: async () => ({}) }))
vi.mock('@/lib/actions/transfers/actor', () => ({ actorFromSession: (s: { userId: string }, key: string) => ({ userId: s.userId, idempotencyKey: key }) }))
vi.mock('@/lib/actions/transfers/core/evidence', () => ({ enterPrint: async () => h.enterPrint.result }))
vi.mock('@/lib/queries/index/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/index/sql')>()
  const dialect = new PgDialect()
  return {
    ...actual,
    asIndex: async (_u: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}),
    asReader: async (_s: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}),
    rows: async (_tx: unknown, q: Parameters<typeof dialect.sqlToQuery>[0]) => {
      const { sql, params } = dialect.sqlToQuery(q)
      const text = sql.replace(/\s+/g, ' ').trim()
      h.executed.push(text)
      for (const r of h.responders) {
        const out = r(text, params)
        if (out instanceof Error) throw out
        if (out) return out
      }
      return []
    },
  }
})
vi.mock('@/lib/queries/index/read', () => ({
  dbNow: async () => h.read.now ?? { now: '2026-09-14T09:00:00.000Z', today: '2026-09-14' },
  pointById: async () => h.read.point ?? null,
  openPublicationHalt: async () => h.read.halt ?? null,
  seriesByIdOrCode: async () => h.read.series ?? null,
  intakeRow: async () => h.read.intake ?? null,
  currentMethodology: async () => null,
  methodologyProposals: async () => h.read.proposals ?? [],
  methodologies: async () => [],
}))
vi.mock('@/lib/queries/index/write', () => ({
  storeIndexDocument: async () => ({ id: '33333333-3333-4333-8333-333333333333', sha256: 'a'.repeat(64), storageKey: 'index/minutes/a' }),
  readDocumentText: async () => null,
  computeWindow: async () => {
    if (h.write.computeWindow) return h.write.computeWindow()
    throw new Error('not used')
  },
  writeDraft: async () => {
    if (h.write.writeDraft) return h.write.writeDraft()
    throw new Error('not used')
  },
  normaliseValue: (v: string) => v,
}))

const intake = await import('@/lib/actions/index/intake')
const series = await import('@/lib/actions/index/series')
const publication = await import('@/lib/actions/index/publication')
const oversight = await import('@/lib/actions/index/oversight')

const KEY = 'idem-key-0001'
const SLICE = '44444444-4444-4444-8444-444444444444'
const POINT = '55555555-5555-4555-8555-555555555555'
const SERIES = '66666666-6666-4666-8666-666666666666'

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const IDLE = { status: 'idle' } as const
const respond = (r: Responder) => h.responders.push(r)
const pgError = (message: string) => Object.assign(new Error(message), { code: '23514' })

function intakeRow(over: Record<string, unknown> = {}) {
  return { sliceId: SLICE, state: 'settled', complete: true, isPrint: true, uboOverlapResult: false, evidencePackId: '77777777-7777-4777-8777-777777777777', packSha256: 'b'.repeat(64), referenceId: null, decision: null, decisionSha: null, ...over }
}
function publishedPoint(over: Record<string, unknown> = {}) {
  return { id: POINT, seriesId: SERIES, asOf: '2026-09-13', revisionNo: 0, value: '0.6253562500', currency: 'USD', flagged: false, publishedAt: '2026-09-13T18:00:00.000Z', lockedAt: null, ...over }
}

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.responders.length = 0
  h.read = {}
  h.session.role = 'index_admin'
  h.session.userId = '11111111-1111-4111-8111-111111111111'
  h.revenueTag = false
  h.write = {}
  h.session.impersonatedBy = null
  h.session.stepUpAt = new SystemClock().now().toISOString()
  notices.length = 0
  h.enterPrint.result = { status: 'ok', code: 'printed', data: { marketReferenceId: '99999999-9999-4999-8999-999999999999' } }
})

describe('permissions (integrity §2.3)', () => {
  it('a customer seat is refused with the permission code, and the refusal is audited', async () => {
    h.session.role = 'owner'
    const s = await series.suspendSeriesAction(IDLE, form({ idempotencyKey: KEY, seriesId: SERIES, reason: 'test reason' }))
    expect(s).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'permission_denied' })
  })

  it('the analyst reads but cannot publish', async () => {
    h.session.role = 'index_analyst'
    const s = await series.publishPointAction(IDLE, form({ idempotencyKey: KEY, pointId: POINT }))
    expect(s).toMatchObject({ status: 'refused', code: 'permission_denied' })
  })
})

describe('intake (20 §9; ADR-03; Invariant 10)', () => {
  it('refuses an incomplete pack', async () => {
    h.read.intake = intakeRow({ complete: false })
    expect(await intake.acceptIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE }))).toMatchObject({ status: 'refused', code: 'evidence_pack_incomplete' })
  })

  it('refuses a related-party trade — recorded, never printed', async () => {
    h.read.intake = intakeRow({ uboOverlapResult: true })
    expect(await intake.acceptIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE }))).toMatchObject({ status: 'refused', code: 'ubo_overlap_not_a_print' })
  })

  it('lifts the print operation\'s own refusal with its code', async () => {
    h.read.intake = intakeRow()
    h.enterPrint.result = { status: 'refused', code: 'not_settled', rule: '20 §3', detail: 'the slice is at executed' }
    expect(await intake.acceptIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE }))).toMatchObject({ status: 'refused', code: 'not_settled' })
  })

  it('accepts through enterPrint and records the decision against the pack hash', async () => {
    h.read.intake = intakeRow()
    respond((t) => (t.includes('from index.market_reference where id') ? [{ rate: '99', instrument: 'azure_ptu', region: 'westeurope', data_class: 'D2' }] : undefined))
    const s = await intake.acceptIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE }))
    expect(s).toMatchObject({ status: 'ok', code: 'accepted', ref: '99999999-9999-4999-8999-999999999999' })
    const decision = h.executed.find((t) => t.startsWith('insert into index.intake_decision'))
    expect(decision).toContain("'accepted'")
  })

  it('holds an accepted print outside the band of the last unflagged point (20 §5 (ii))', async () => {
    h.read.intake = intakeRow()
    respond((t) => (t.includes('from index.market_reference where id') ? [{ rate: '150', instrument: 'azure_ptu', region: 'westeurope', data_class: 'D2' }] : undefined))
    respond((t) => (t.includes('from index.series_point p join index.series s') ? [{ value: '97' }] : undefined))
    const s = await intake.acceptIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE }))
    expect(s).toMatchObject({ status: 'ok', code: 'accepted_held' })
    expect(h.executed.some((t) => t.startsWith('update index.market_reference set held_for_review = true'))).toBe(true)
  })

  it('reject needs a reason — the zod boundary, before any work', async () => {
    const s = await intake.rejectIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE, reason: '' }))
    expect(s.status).toBe('invalid')
    expect(h.executed).toEqual([])
  })

  it('reject writes the decision and pages the desk', async () => {
    h.read.intake = intakeRow()
    respond((t) => (t.startsWith('insert into index.intake_decision') ? [{ id: 'decision-1' }] : undefined))
    const s = await intake.rejectIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE, reason: 'settled price document unsigned by the buyer' }))
    expect(s).toMatchObject({ status: 'ok', code: 'rejected' })
    expect(h.executed.some((t) => t.startsWith('insert into ops.internal_alert'))).toBe(true)
    // Fix round (verifier 2 #5): the reject RETURNS the pack, so the desk can seal it again.
    expect(h.executed.some((t) => t.includes('select market.return_evidence_pack('))).toBe(true)
  })

  it('fix round: the very pack this administrator rejected is not accepted — only its re-seal (a new hash) is', async () => {
    h.read.intake = intakeRow({ decision: 'rejected', decisionSha: intakeRow().packSha256 })
    expect(await intake.acceptIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE }))).toMatchObject({ status: 'refused', code: 'already_decided' })
  })
})

describe('publish (04 §8.3; 08 §11; ADR-16)', () => {
  it('an open index_publication halt refuses first, in its own name', async () => {
    h.read.halt = { id: 'h', trigger: 'CB9', haltedAt: '2026-09-14T08:00:00.000Z' }
    h.read.point = publishedPoint({ publishedAt: null })
    expect(await series.publishPointAction(IDLE, form({ idempotencyKey: KEY, pointId: POINT }))).toMatchObject({ status: 'refused', code: 'publication_halted' })
  })

  it('the GOV1 guard in the database is lifted verbatim: no entity record, no first unflagged point', async () => {
    h.read.point = publishedPoint({ publishedAt: null })
    respond((t) =>
      t.startsWith('update index.series_point set published_at')
        ? pgError('gov1_entity_missing: the first unflagged point needs an index.entity_record with a registration number, an incorporation date and an independent chair (04 §8.2)')
        : undefined,
    )
    const s = await series.publishPointAction(IDLE, form({ idempotencyKey: KEY, pointId: POINT }))
    expect(s).toMatchObject({ status: 'refused', code: 'gov1_entity_missing' })
    expect(h.audited.at(-1)?.meta).toMatchObject({ outcome: 'refused', reason: 'gov1_entity_missing' })
  })

  it('a suspended series does not publish (the database guard)', async () => {
    h.read.point = publishedPoint({ publishedAt: null, flagged: true })
    respond((t) => (t.startsWith('update index.series_point set published_at') ? pgError('series_suspended: a suspended or de-listed series does not publish (Invariant 20)') : undefined))
    expect(await series.publishPointAction(IDLE, form({ idempotencyKey: KEY, pointId: POINT }))).toMatchObject({ status: 'refused', code: 'series_suspended' })
  })

  it('a flagged draft publishes as an assessment; an unflagged one as the index', async () => {
    h.read.point = publishedPoint({ publishedAt: null, flagged: true })
    expect(await series.publishPointAction(IDLE, form({ idempotencyKey: KEY, pointId: POINT }))).toMatchObject({ status: 'ok', code: 'published_flagged' })
    h.read.point = publishedPoint({ publishedAt: null, flagged: false })
    expect(await series.publishPointAction(IDLE, form({ idempotencyKey: 'idem-key-0002', pointId: POINT }))).toMatchObject({ status: 'ok', code: 'published_unflagged' })
  })

  it('a point is published once', async () => {
    h.read.point = publishedPoint()
    expect(await series.publishPointAction(IDLE, form({ idempotencyKey: KEY, pointId: POINT }))).toMatchObject({ status: 'refused', code: 'already_published' })
  })

  it('computing a window on a suspended series is refused', async () => {
    h.read.series = { id: SERIES, suspendedAt: '2026-09-10T00:00:00.000Z', delistedAt: null }
    expect(await series.computeWindowAction(IDLE, form({ idempotencyKey: KEY, seriesId: SERIES }))).toMatchObject({ status: 'refused', code: 'series_suspended' })
  })
})

describe('revise — once, within 48 hours, a data error, never after settlement (04 §8.5)', () => {
  const revise = (over: Record<string, string> = {}) =>
    publication.revisePointAction(IDLE, form({ idempotencyKey: KEY, pointId: POINT, newValue: '0.6243562500', reason: 'data error: a print entered the window twice', dataError: 'on', ...over }))

  it('refuses without the data-error attestation', async () => {
    const s = await publication.revisePointAction(IDLE, form({ idempotencyKey: KEY, pointId: POINT, newValue: '0.62', reason: 'data error: a print entered the window twice' }))
    expect(s.status).toBe('invalid')
  })

  it('refuses an unpublished point', async () => {
    h.read.point = publishedPoint({ publishedAt: null })
    expect(await revise()).toMatchObject({ status: 'refused', code: 'not_published' })
  })

  it('refuses a second revision', async () => {
    h.read.point = publishedPoint({ revisionNo: 1 })
    expect(await revise()).toMatchObject({ status: 'refused', code: 'revision_limit' })
  })

  it('refuses when a later revision row already exists for the day', async () => {
    h.read.point = publishedPoint()
    respond((t) => (t.includes('revision_no >') ? [{ n: 1 }] : undefined))
    expect(await revise()).toMatchObject({ status: 'refused', code: 'revision_limit' })
  })

  it('refuses after a contract settled against the point, ever', async () => {
    h.read.point = publishedPoint({ lockedAt: '2026-09-14T00:00:00.000Z' })
    expect(await revise()).toMatchObject({ status: 'refused', code: 'revision_after_settlement' })
  })

  it('refuses at 49 hours', async () => {
    h.read.point = publishedPoint({ publishedAt: '2026-09-12T08:00:00.000Z' })
    h.read.now = { now: '2026-09-14T09:00:00.000Z', today: '2026-09-14' }
    expect(await revise()).toMatchObject({ status: 'refused', code: 'revision_window_closed' })
  })

  it('revises at 47 hours: a revision_no 1 row, the trail copied, the reason published', async () => {
    h.read.point = publishedPoint({ publishedAt: '2026-09-12T10:00:00.000Z' })
    respond((t) => (t.startsWith('insert into index.series_point (') ? [{ id: 'revised-1' }] : undefined))
    const s = await revise()
    expect(s).toMatchObject({ status: 'ok', code: 'revised', ref: 'revised-1' })
    expect(h.executed.some((t) => t.startsWith('insert into index.series_point_input'))).toBe(true)
    expect(h.executed.some((t) => t.startsWith('insert into index.revision'))).toBe(true)
  })
})

describe('oversight — minuted, constituted, once (04 §8.4.1 (2); ADR-16)', () => {
  const PROPOSAL = `methodology_proposal:${'8'.repeat(8)}-8888-4888-8888-888888888888`
  const decide = (over: Record<string, string> = {}) =>
    oversight.decideOversightAction(
      IDLE,
      form({ idempotencyKey: KEY, kind: 'methodology_change', subjectRef: PROPOSAL, outcome: 'rejected', minutes: 'The committee rejects the proposal; a wider band admits wash prints.', ...over }),
    )

  it('minutes are required', async () => {
    h.session.role = 'oversight_independent'
    expect((await decide({ minutes: 'no' })).status).toBe('invalid')
  })

  it('an unconstituted committee cannot decide — the trigger is lifted as REF', async () => {
    h.session.role = 'oversight_independent'
    respond((t) =>
      t.startsWith('insert into index.oversight_decision')
        ? pgError('oversight_composition: a majority must be independent of the venue and the panel (1 of 3) (04 §8.3)')
        : undefined,
    )
    expect(await decide()).toMatchObject({ status: 'refused', code: 'oversight_composition' })
  })

  it('a documented rejection is recorded with minutes and the rejecting member', async () => {
    h.session.role = 'oversight_independent'
    respond((t) => (t.startsWith('insert into index.oversight_decision') ? [{ id: 'decision-9' }] : undefined))
    const s = await decide()
    expect(s).toMatchObject({ status: 'ok', code: 'rejected', ref: 'decision-9' })
    expect(h.audited.map((a) => a.action)).toContain('methodology.reject')
  })

  it('a subject is decided once', async () => {
    h.session.role = 'oversight_member'
    respond((t) => (t.startsWith('select id::text from index.oversight_decision') ? [{ id: 'earlier' }] : undefined))
    expect(await decide()).toMatchObject({ status: 'refused', code: 'already_decided' })
  })

  it('the index administrator does not sit on the committee', async () => {
    expect(await decide()).toMatchObject({ status: 'refused', code: 'permission_denied' })
  })
})

describe('restore — four eyes (08 §6)', () => {
  const approve = () => series.approveRestoreAction(IDLE, form({ idempotencyKey: KEY, seriesId: SERIES, minutes: 'Restored after the data gap was closed and reviewed.' }))

  beforeEach(() => {
    h.session.role = 'oversight_member'
    h.read.series = { id: SERIES, suspendedAt: '2026-09-10T00:00:00.000Z', delistedAt: null }
  })

  it('needs a request first', async () => {
    expect(await approve()).toMatchObject({ status: 'refused', code: 'four_eyes_required' })
  })

  it('the approver may not be the requester', async () => {
    respond((t) => (t.includes('from ops.four_eyes_action') ? [{ id: 'fe-1', requested_by: h.session.userId }] : undefined))
    expect(await approve()).toMatchObject({ status: 'refused', code: 'four_eyes_same_person' })
  })

  it('the approver may not own the index revenue line', async () => {
    h.revenueTag = true
    respond((t) => (t.includes('from ops.four_eyes_action') ? [{ id: 'fe-1', requested_by: 'someone-else' }] : undefined))
    expect(await approve()).toMatchObject({ status: 'refused', code: 'four_eyes_revenue_owner' })
  })

  it('a second member restores, minuted', async () => {
    respond((t) => (t.includes('from ops.four_eyes_action') ? [{ id: 'fe-1', requested_by: 'someone-else' }] : undefined))
    respond((t) => (t.startsWith('update ops.four_eyes_action set approved_by') ? [{ id: 'fe-1' }] : undefined))
    respond((t) => (t.startsWith('insert into index.oversight_decision') ? [{ id: 'decision-r' }] : undefined))
    expect(await approve()).toMatchObject({ status: 'ok', code: 'restored', ref: 'decision-r' })
  })

  it('locks the newest request, pending ones first, and signs it only while it is unsigned', async () => {
    respond((t) => (t.includes('from ops.four_eyes_action') ? [{ id: 'fe-1', requested_by: 'someone-else' }] : undefined))
    respond((t) => (t.startsWith('update ops.four_eyes_action set approved_by') ? [{ id: 'fe-1' }] : undefined))
    respond((t) => (t.startsWith('insert into index.oversight_decision') ? [{ id: 'decision-r' }] : undefined))
    await approve()
    const read = h.executed.find((t) => t.includes('from ops.four_eyes_action'))
    expect(read).toContain('order by (approved_at is null) desc, requested_at desc limit 1 for update')
    const sign = h.executed.find((t) => t.startsWith('update ops.four_eyes_action set approved_by'))
    expect(sign).toContain('and approved_at is null')
  })

  it('a second approver racing the first is refused `four_eyes_already_approved`, not an error', async () => {
    respond((t) => (t.includes('from ops.four_eyes_action') ? [{ id: 'fe-1', requested_by: 'someone-else' }] : undefined))
    // The row was signed between this member's read and write: the UPDATE finds nothing.
    expect(await approve()).toMatchObject({ status: 'refused', code: 'four_eyes_already_approved' })
    expect(h.executed.some((t) => t.startsWith('insert into index.oversight_decision'))).toBe(false)
  })

  it('a restore approved while the page was open reads as `four_eyes_already_approved`', async () => {
    // What the lock hands the second approver: the request now signed, the series restored.
    respond((t) => (t.includes('from ops.four_eyes_action') ? [{ id: 'fe-1', requested_by: 'someone-else', approved_at: '2026-09-14 09:00:00+00' }] : undefined))
    h.read.series = { id: SERIES, suspendedAt: null, delistedAt: null }
    expect(await approve()).toMatchObject({ status: 'refused', code: 'four_eyes_already_approved' })
  })

  it('a suspended series whose newest request is already spent needs a new request', async () => {
    respond((t) => (t.includes('from ops.four_eyes_action') ? [{ id: 'fe-old', requested_by: 'someone-else', approved_at: '2026-09-01 09:00:00+00' }] : undefined))
    expect(await approve()).toMatchObject({ status: 'refused', code: 'four_eyes_required' })
  })

  it('an impersonated member is `impersonation_refused` before anything is read, and audited', async () => {
    h.session.impersonatedBy = '77777777-7777-4777-8777-777777777777'
    expect(await approve()).toMatchObject({ status: 'refused', code: 'impersonation_refused', detail: 'index.override' })
    expect(h.executed).toHaveLength(0)
    expect(h.audited.at(-1)?.meta).toMatchObject({ reason: 'impersonation_refused', permission: 'index.override', impersonatedBy: '77777777-7777-4777-8777-777777777777' })
  })

  it('the database’s own write-once refusal is lifted as `four_eyes_already_approved`', async () => {
    respond((t) => (t.includes('from ops.four_eyes_action') ? [{ id: 'fe-1', requested_by: 'someone-else' }] : undefined))
    respond((t) =>
      t.startsWith('update ops.four_eyes_action set approved_by')
        ? Object.assign(new Error('four_eyes_already_approved: the second signature is written once (08 §6)'), { code: '42501' })
        : undefined,
    )
    expect(await approve()).toMatchObject({ status: 'refused', code: 'four_eyes_already_approved' })
  })

  it('only a suspended series can be restored', async () => {
    h.read.series = { id: SERIES, suspendedAt: null, delistedAt: null }
    expect(await approve()).toMatchObject({ status: 'refused', code: 'series_not_suspended' })
  })
})

/* SECURITY-R1 SEC-011 / SEC-034 — the second member confirms it is them; the request is announced. */
describe('restore — the approval needs a confirmation, the request tells the approvers', () => {
  const approve = () => series.approveRestoreAction(IDLE, form({ idempotencyKey: KEY, seriesId: SERIES, minutes: 'Restored after the data gap was closed and reviewed.' }))
  const request = () => series.requestRestoreAction(IDLE, form({ idempotencyKey: KEY, seriesId: SERIES }))

  beforeEach(() => {
    h.session.role = 'oversight_member'
    h.read.series = { id: SERIES, suspendedAt: '2026-09-10T00:00:00.000Z', delistedAt: null }
  })

  it('approving without a confirmation in the last ten minutes is `step_up_required`, audited, and reads nothing', async () => {
    h.session.stepUpAt = null
    expect(await approve()).toMatchObject({ status: 'refused', code: 'step_up_required', ref: 'audit-1' })
    expect(h.executed).toHaveLength(0)
    expect(h.audited).toEqual([{ action: 'index.series.restore', meta: { outcome: 'refused', reason: 'step_up_required', confirmedBefore: false } }])
  })

  it('a new request queues `four_eyes_requested` to the holders of index.override, keyed to its own audit row', async () => {
    respond((t) => (t.startsWith('insert into ops.four_eyes_action') ? [{ id: 'fe-new' }] : undefined))
    expect(await request()).toMatchObject({ status: 'ok', code: 'restore_requested', ref: 'fe-new' })
    expect(notices).toEqual([
      {
        event: 'four_eyes_requested',
        tenantId: h.session.organizationId,
        subjectUserId: null,
        actorUserId: h.session.userId,
        auditRowId: 'audit-1',
        meta: { permission: 'index.override', kind: 'index_override', subjectRef: `series:${SERIES}` },
      },
    ])
    expect(h.audited[0]).toEqual({ action: 'index.series.restore_request', meta: { fourEyesActionId: 'fe-new' } })
  })

  it('a request already pending is answered with its id and announced to nobody a second time', async () => {
    respond((t) => (t.startsWith('select id::text from ops.four_eyes_action') ? [{ id: 'fe-pending' }] : undefined))
    expect(await request()).toMatchObject({ status: 'ok', code: 'restore_requested', ref: 'fe-pending' })
    expect(notices).toEqual([])
  })
})

/* SECURITY-R1 SEC-018 — nothing pre-publication, and no free text, reaches the benchmark chain
   (ops.audit_event is readable by app_staff). */
describe('the benchmark chain carries no pre-publication counts and no hold text (SEC-018)', () => {
  it('assess records as_of, methodology_version and replaced — never n_tx, n_pairs, flagged or candidates', async () => {
    h.read.series = { id: SERIES, suspendedAt: null, delistedAt: null }
    h.write.computeWindow = () => ({ asOf: '2026-09-13', candidates: 7, params: { version: 'ref-v0' }, assessment: { draft: { nTx: 4, nPairs: 3, flagged: true } } })
    h.write.writeDraft = () => ({ pointId: POINT, replaced: false })
    expect(await series.computeWindowAction(IDLE, form({ idempotencyKey: KEY, seriesId: SERIES }))).toMatchObject({ status: 'ok', code: 'draft_flagged', ref: POINT })
    const row = h.audited.find((a) => a.action === 'index.point.assess' && a.meta && 'as_of' in a.meta)
    expect(row?.meta).toEqual({ as_of: '2026-09-13', replaced: false, methodology_version: 'ref-v0' })
  })

  it('a hold records a reason CODE; the administrator’s words stay on the index row', async () => {
    const REF = '99999999-9999-4999-8999-999999999999'
    respond((t) => (t.startsWith('update index.market_reference set held_for_review = true') ? [{ id: REF }] : undefined))
    const text = 'seller-02 printed twice at an odd price'
    const reference = await import('@/lib/actions/index/reference')
    expect(await reference.holdReferenceAction(IDLE, form({ idempotencyKey: KEY, referenceId: REF, direction: 'hold', reason: text }))).toMatchObject({ status: 'ok', code: 'held' })
    expect(h.audited.find((a) => a.action === 'index.reference.hold')?.meta).toEqual({ reason: 'outlier_review' })
    expect(JSON.stringify(h.audited)).not.toContain('seller-02')
  })
})
