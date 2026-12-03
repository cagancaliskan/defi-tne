/* The index intake's commitment hold (Round 3 · Stage 4, plan 3b; migration 1004).

   Selling no longer waits for a person to verify the commitment, so an offer can stand on the
   automatic committed-rate check alone (`market.listing.commitment_check = 'auto'`, 0402). The
   print of such an offer is held out of the series inputs AT THE PRINT by the database (1004's
   trigger — the index role may not read market.listing); `acceptIntakeAction` reads the hold back
   from the reference row:

     · the accept still succeeds — the print is recorded — and answers `accepted_held`;
     · `index.point.hold` is audited with the reason CODE (`commitment_unverified`), never text;
     · when the band hold (20 §5 (ii)) applies as well, both codes are kept, in order, so the
       release after verification leaves the band hold standing;
     · a print the database did not hold, inside the band, is a plain `accepted`.

   The vocabulary itself (lib/queries/index/intake.ts) is pure and tested here too, with the EN/TR
   sentence each code needs on the index pages.

   Same scripted-transaction harness as tests/actions/index/actions.test.ts. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SystemClock } from '@/lib/clock'

type Row = Record<string, unknown>
type Responder = (text: string, params: unknown[]) => Row[] | Error | undefined

const h = vi.hoisted(() => ({
  audited: [] as { action: string; meta?: Record<string, unknown> }[],
  executed: [] as string[],
  params: [] as { text: string; params: unknown[] }[],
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
      h.params.push({ text, params })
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
const vocab = await import('@/lib/queries/index/intake')

const KEY = 'idem-key-0001'
const SLICE = '44444444-4444-4444-8444-444444444444'
const REF = '99999999-9999-4999-8999-999999999999'

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const IDLE = { status: 'idle' } as const
const respond = (r: Responder) => h.responders.push(r)

function intakeRow(over: Record<string, unknown> = {}) {
  return { sliceId: SLICE, state: 'settled', complete: true, isPrint: true, uboOverlapResult: false, evidencePackId: '77777777-7777-4777-8777-777777777777', packSha256: 'b'.repeat(64), referenceId: null, decision: null, decisionSha: null, ...over }
}

/** The reference row as the print left it: held by 1004's trigger or not. */
function printed(over: { rate?: string; held?: boolean; reason?: string | null } = {}) {
  respond((t) =>
    t.includes('from index.market_reference where id')
      ? [{ rate: over.rate ?? '99', instrument: 'azure_ptu', region: 'westeurope', data_class: 'D2', held_for_review: over.held ?? false, hold_reason: over.reason ?? null }]
      : undefined,
  )
}
const lastPublished = (value: string) => respond((t) => (t.includes('from index.series_point p join index.series s') ? [{ value }] : undefined))
const paramsOf = (text: string) => h.params.find((p) => p.text === text)?.params ?? []
const holdUpdate = () => h.executed.find((t) => t.startsWith('update index.market_reference set held_for_review = true'))

beforeEach(() => {
  h.audited.length = 0
  h.executed.length = 0
  h.params.length = 0
  h.responders.length = 0
  h.read = { intake: intakeRow() }
  h.session.role = 'index_admin'
  h.session.impersonatedBy = null
  h.session.stepUpAt = new SystemClock().now().toISOString()
  notices.length = 0
  h.enterPrint.result = { status: 'ok', code: 'printed', data: { marketReferenceId: REF } }
})

describe('accept · a print the database held for an unchecked commitment', () => {
  it('still accepts — the print is recorded — and answers accepted_held', async () => {
    printed({ held: true, reason: 'commitment_unverified' })
    const s = await intake.acceptIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE }))
    expect(s).toMatchObject({ status: 'ok', code: 'accepted_held', ref: REF })
    expect(h.executed.find((t) => t.startsWith('insert into index.intake_decision'))).toContain("'accepted'")
  })

  it('audits index.point.hold with the reason code, and writes nothing over the database\'s hold', async () => {
    printed({ held: true, reason: 'commitment_unverified' })
    await intake.acceptIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE }))
    expect(h.audited.find((a) => a.action === 'index.point.hold')?.meta).toEqual({ reason: 'commitment_unverified' })
    expect(holdUpdate()).toBeUndefined()
  })

  it('outside the band as well: both codes, in order, so the release leaves the band hold', async () => {
    printed({ rate: '150', held: true, reason: 'commitment_unverified' })
    lastPublished('97')
    const s = await intake.acceptIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE }))
    expect(s).toMatchObject({ status: 'ok', code: 'accepted_held' })
    expect(holdUpdate()).toBeDefined()
    const params = paramsOf(holdUpdate()!)
    expect(params).toContain('commitment_unverified,outlier_band')
    expect(h.audited.find((a) => a.action === 'index.point.hold')?.meta).toEqual({ reason: 'commitment_unverified,outlier_band' })
  })
})

describe('accept · a print the database did not hold', () => {
  it('inside the band: accepted, no hold, no hold audit', async () => {
    printed()
    lastPublished('97')
    const s = await intake.acceptIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE }))
    expect(s).toMatchObject({ status: 'ok', code: 'accepted' })
    expect(holdUpdate()).toBeUndefined()
    expect(h.audited.some((a) => a.action === 'index.point.hold')).toBe(false)
  })

  it('outside the band: held for outlier_band alone, as before', async () => {
    printed({ rate: '150' })
    lastPublished('97')
    const s = await intake.acceptIntakeAction(IDLE, form({ idempotencyKey: KEY, sliceId: SLICE }))
    expect(s).toMatchObject({ status: 'ok', code: 'accepted_held' })
    expect(paramsOf(holdUpdate()!)).toContain('outlier_band')
    expect(h.audited.find((a) => a.action === 'index.point.hold')?.meta).toEqual({ reason: 'outlier_band' })
  })
})

describe('the hold vocabulary (lib/queries/index/intake.ts)', () => {
  it('reads intake codes in canonical order, and nothing out of free text or a release', () => {
    expect(vocab.holdReasonsOf('commitment_unverified')).toEqual(['commitment_unverified'])
    expect(vocab.holdReasonsOf('outlier_band,commitment_unverified')).toEqual(['commitment_unverified', 'outlier_band'])
    expect(vocab.holdReasonsOf('released: commitment_verified')).toEqual([])
    expect(vocab.holdReasonsOf('price looks wrong, outlier_band')).toEqual([])
    expect(vocab.holdReasonsOf(null)).toEqual([])
  })

  it('adds a code beside a held row\'s codes, and starts afresh on a row that is not held', () => {
    expect(vocab.withHoldReason({ held: true, reason: 'commitment_unverified' }, 'outlier_band')).toBe('commitment_unverified,outlier_band')
    expect(vocab.withHoldReason({ held: false, reason: 'released: commitment_verified' }, 'outlier_band')).toBe('outlier_band')
    expect(vocab.withHoldReason({ held: true, reason: 'outlier_band' }, 'outlier_band')).toBe('outlier_band')
  })

  it('every code has its sentence in both locales, at index.reference.heldBecause.<code>', () => {
    for (const locale of ['en', 'tr']) {
      const m = JSON.parse(readFileSync(join(process.cwd(), 'messages', locale, 'index.json'), 'utf8')) as { reference: { heldBecause: Record<string, string> } }
      expect(Object.keys(m.reference.heldBecause).sort(), locale).toEqual([...vocab.INTAKE_HOLD_REASONS].sort())
      for (const code of vocab.INTAKE_HOLD_REASONS) {
        expect(m.reference.heldBecause[code], `${locale}: ${code}`).toBeTruthy()
        expect(m.reference.heldBecause[code], `${locale}: ${code}`).not.toMatch(/[a-z]+_[a-z_]+|\d/)
      }
    }
    expect(vocab.holdReasonKeys('commitment_unverified,outlier_band')).toEqual(['reference.heldBecause.commitment_unverified', 'reference.heldBecause.outlier_band'])
  })
})
