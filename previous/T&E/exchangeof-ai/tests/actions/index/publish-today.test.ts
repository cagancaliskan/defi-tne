/* "Publish today's value…" — one index act (Round 4 · Part 2, debt register #65; A6 §13 debt 1).

   `publishTodayAction` computes today's window, records it (the draft point and its input trail)
   and publishes it in ONE `asIndex` transaction, checked against the hash of the preview the reader
   saw (lib/index/preview.ts). Driven end to end through `guarded()` with the database replaced by a
   scripted transaction that logs BEGIN / COMMIT / ROLLBACK, so "one transaction" and "nothing
   written on a refusal" are facts the test reads, not comments it trusts.

     the hash     the same window hashes the same whatever order its candidates arrive in; a new
                  print, a newly excluded row, another day or another methodology changes it;
     the act      compute + record + publish inside one transaction, the series locked first;
                  ok `published_unflagged` / `published_flagged` with the point's id;
     audit        both step rows kept — `index.point.assess` (exactly computeWindowAction's meta,
                  SEC-018) and `index.point.publish` — naming the point, then the guard's outcome;
     refusals     `preview_changed` (nothing written), an open halt first and before any compute,
                  `series_suspended`, `not_found`, `already_published`, the database's GOV1 guard
                  lifted with the draft rolled back; a malformed hash is `invalid`; the analyst is
                  refused;
     the page     the series page draws this act alone, with the hash of the window it showed. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PgDialect } from 'drizzle-orm/pg-core'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { dec } from '@/domain/decimal'
import { previewHash, previewText } from '@/lib/index/preview'
import type { ComputedWindow } from '@/lib/queries/index/write'

const h = vi.hoisted(() => ({
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  /** Every statement and every transaction boundary, in order. */
  log: [] as string[],
  transactions: 0,
  halt: null as unknown,
  series: null as unknown,
  /** What computeWindow answers inside the action's transaction. */
  window: null as unknown,
  computed: 0,
  draft: { result: null as unknown, error: null as unknown },
  publishError: null as unknown,
  session: {
    sessionId: 's1',
    userId: '11111111-1111-4111-8111-111111111111',
    name: 'Ayşe Korkmaz',
    email: 'index-admin@benchmark.example',
    status: 'active',
    locale: 'en',
    organizationId: '22222222-2222-4222-8222-222222222222',
    organizationName: 'Exchange of AI Index Administration',
    role: 'index_admin' as string,
    orgType: 'benchmark_admin',
    kybTier: 'T0',
    memberships: [],
    impersonatedBy: null as string | null,
    stepUpAt: null as string | null,
    ip: '203.0.113.7',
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
vi.mock('@/lib/auth/session', () => ({ NotSignedIn, NotPermitted, requireSession: async () => h.session, getSession: async () => h.session }))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown>; chain?: string }) => {
    h.audited.push({ action: i.action, resource: i.resource, meta: i.meta })
    h.log.push(`audit ${i.action} ${i.chain ?? 'own'}`)
    return `audit-${h.audited.length}`
  },
}))
vi.mock('@/lib/notify/security', () => ({ notifySecurity: async () => ({ queued: 0, failed: 0 }) }))
vi.mock('@/lib/queries/auth/idempotency', () => ({
  withIdempotency: async <T,>(_k: string, _a: string, fn: () => Promise<T>) => ({ replayed: false, value: await fn() }),
}))
vi.mock('@/lib/queries/auth/sql', () => ({ asStaff: async (_u: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}), raw: (s: TemplateStringsArray) => s.join('?'), rows: async () => [] }))
vi.mock('@/adapters', () => ({ adapters: async () => ({}) }))
vi.mock('@/lib/queries/index/sql', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/queries/index/sql')>()
  const dialect = new PgDialect()
  return {
    ...actual,
    // One scripted transaction: BEGIN, the handler, then COMMIT — or ROLLBACK when it throws.
    asIndex: async (_u: unknown, fn: (tx: unknown) => Promise<unknown>) => {
      h.transactions++
      h.log.push('BEGIN')
      try {
        const out = await fn({})
        h.log.push('COMMIT')
        return out
      } catch (e) {
        h.log.push('ROLLBACK')
        throw e
      }
    },
    rows: async (_tx: unknown, q: Parameters<typeof dialect.sqlToQuery>[0]) => {
      const { sql } = dialect.sqlToQuery(q)
      const text = sql.replace(/\s+/g, ' ').trim()
      h.log.push(text)
      if (text.startsWith('select id::text from index.series where id')) return h.series ? [{ id: (h.series as { id: string }).id }] : []
      if (text.startsWith('update index.series_point set published_at') && h.publishError) throw h.publishError
      return []
    },
  }
})
vi.mock('@/lib/queries/index/read', () => ({
  openPublicationHalt: async () => h.halt,
  seriesByIdOrCode: async () => h.series,
  pointById: async () => null,
  dbNow: async () => ({ now: '2026-09-14T09:00:00.000Z', today: '2026-09-14' }),
}))
vi.mock('@/lib/queries/index/write', () => ({
  storeIndexDocument: async () => ({ id: 'doc', sha256: 'a'.repeat(64), storageKey: 'index/x' }),
  readDocumentText: async () => null,
  computeWindow: async () => {
    h.computed++
    h.log.push('computeWindow')
    return h.window
  },
  writeDraft: async () => {
    h.log.push('writeDraft')
    if (h.draft.error) throw h.draft.error
    return h.draft.result
  },
  normaliseValue: (v: string) => v,
}))

const series = await import('@/lib/actions/index/series')

const KEY = 'idem-key-0001'
const SERIES = '66666666-6666-4666-8666-666666666666'
const POINT = '55555555-5555-4555-8555-555555555555'
const IDLE = { status: 'idle' } as const
const R1 = 'aaaaaaaa-0000-4000-8000-000000000001'
const R2 = 'aaaaaaaa-0000-4000-8000-000000000002'
const R3 = 'aaaaaaaa-0000-4000-8000-000000000003'

type Decision = { referenceId: string; included: boolean; exclusionReason: string | null; weight: string | null }

/** A computed window in computeWindow's real shape (Decimals where the draft carries them). */
function windowOf(over: { asOf?: string; version?: string; value?: string; flagged?: boolean; decisions?: Decision[]; nTx?: number } = {}): ComputedWindow {
  const decisions: Decision[] = over.decisions ?? [
    { referenceId: R1, included: true, exclusionReason: null, weight: '0.6000' },
    { referenceId: R2, included: true, exclusionReason: null, weight: '0.4000' },
  ]
  const flagged = over.flagged ?? false
  return {
    asOf: over.asOf ?? '2026-09-14',
    candidates: decisions.length,
    params: { version: over.version ?? 'ref-v0', windowDays: 30 },
    assessment: {
      draft: {
        value: dec(over.value ?? '0.6251'),
        p10: dec('0.6100'),
        p90: dec('0.6400'),
        nTx: over.nTx ?? 6,
        nPairs: 4,
        maxPairShare: dec('0.25'),
        maxContributorShare: dec('0.20'),
        basisComposition: {},
        flagged,
        flagReason: flagged ? ['n_tx'] : [],
      },
      decisions,
      counterparties: 5,
      basket: [],
    },
    attribution: {},
  } as unknown as ComputedWindow
}

function form(fields: Record<string, string>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}
const publish = (hash: string, over: Record<string, string> = {}) => series.publishTodayAction(IDLE, form({ idempotencyKey: KEY, seriesId: SERIES, previewHash: hash, ...over }))
const wrote = () => h.log.filter((l) => l === 'writeDraft' || l.startsWith('update ') || l.startsWith('insert ') || l.startsWith('delete '))

beforeEach(() => {
  h.audited.length = 0
  h.log.length = 0
  h.transactions = 0
  h.computed = 0
  h.halt = null
  h.series = { id: SERIES, suspendedAt: null, delistedAt: null }
  h.window = windowOf()
  h.draft = { result: { pointId: POINT, replaced: null }, error: null }
  h.publishError = null
  h.session.role = 'index_admin'
})

describe('the preview hash (lib/index/preview.ts)', () => {
  it('is a SHA-256 of a canonical text, and candidate order does not move it', () => {
    const a = windowOf()
    const b = windowOf({ decisions: [...(windowOf().assessment.decisions as Decision[])].reverse() })
    expect(previewHash(a)).toMatch(/^[0-9a-f]{64}$/)
    expect(previewHash(b)).toBe(previewHash(a))
    expect(previewText(a)).toContain('"2026-09-14"')
    expect(previewText(a)).toContain('"0.6251"')
  })

  it('moves with anything that decides the published row or its trail', () => {
    const base = previewHash(windowOf())
    // a new print: the value moves
    expect(previewHash(windowOf({ value: '0.6260' }))).not.toBe(base)
    // a held row: the value can stay, the trail does not
    expect(
      previewHash(
        windowOf({
          decisions: [
            { referenceId: R1, included: true, exclusionReason: null, weight: '0.6000' },
            { referenceId: R2, included: true, exclusionReason: null, weight: '0.4000' },
            { referenceId: R3, included: false, exclusionReason: 'held_for_review', weight: null },
          ],
        }),
      ),
    ).not.toBe(base)
    // the day turned; the methodology changed; the flag flipped
    expect(previewHash(windowOf({ asOf: '2026-09-15' }))).not.toBe(base)
    expect(previewHash(windowOf({ version: 'ref-v1' }))).not.toBe(base)
    expect(previewHash(windowOf({ flagged: true }))).not.toBe(base)
  })

  it('an empty window hashes without a value (nothing to publish but the flag)', () => {
    const empty = windowOf({ nTx: 0, flagged: true, decisions: [] })
    expect(JSON.parse(previewText(empty))[3]).toBeNull()
  })
})

describe('compute + record + publish in ONE index transaction (#65)', () => {
  it('publishes the window the reader saw: one transaction, the series locked first, then the draft, then the publish', async () => {
    const s = await publish(previewHash(windowOf()))
    expect(s).toMatchObject({ status: 'ok', code: 'published_unflagged', ref: POINT })
    expect(h.transactions).toBe(1)
    const inTx = h.log.slice(h.log.indexOf('BEGIN'), h.log.indexOf('COMMIT') + 1)
    expect(inTx[1]).toMatch(/^select id::text from index\.series where id = \$1::uuid for update$/)
    const order = ['computeWindow', 'writeDraft']
      .map((x) => inTx.indexOf(x))
      .concat(inTx.findIndex((l) => l.startsWith('update index.series_point set published_at = ops.now()')))
    expect(order.every((i) => i > 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(inTx.at(-1)).toBe('COMMIT')
    // Nothing is audited inside the transaction: the rows follow the commit.
    expect(inTx.some((l) => l.startsWith('audit '))).toBe(false)
  })

  it('a flagged window publishes as an assessment', async () => {
    h.window = windowOf({ flagged: true })
    expect(await publish(previewHash(windowOf({ flagged: true })))).toMatchObject({ status: 'ok', code: 'published_flagged', ref: POINT })
  })

  it('keeps both audit rows, each naming the point, on the index chain; assess carries no pre-publication count (SEC-018)', async () => {
    h.draft.result = { pointId: POINT, replaced: 'old-draft' }
    await publish(previewHash(windowOf()))
    expect(h.audited.map((a) => [a.action, a.resource])).toEqual([
      ['index.point.assess', `series_point:${POINT}`],
      ['index.point.publish', `series_point:${POINT}`],
      ['index.point.publish', `series:${SERIES}`],
    ])
    expect(h.audited[0]!.meta).toEqual({ as_of: '2026-09-14', replaced: 'old-draft', methodology_version: 'ref-v0' })
    expect(h.audited[1]!.meta).toEqual({ as_of: '2026-09-14', flagged: false, methodology_version: 'ref-v0' })
    expect(h.audited[2]!.meta).toEqual({ outcome: 'ok' })
    // An index seat's rows go on the index administrator's chain (debt #46).
    expect(h.log.filter((l) => l.startsWith('audit ')).every((l) => l.endsWith(' index'))).toBe(true)
  })
})

describe('refusals — each before any write, and audited', () => {
  it('preview_changed: the window moved since the page drew it; nothing is written', async () => {
    const seen = previewHash(windowOf())
    h.window = windowOf({ value: '0.6299' })
    const s = await publish(seen)
    expect(s).toMatchObject({ status: 'refused', code: 'preview_changed' })
    expect(wrote()).toEqual([])
    expect(h.log).toContain('ROLLBACK')
    expect(h.audited).toEqual([{ action: 'index.point.publish', resource: `series:${SERIES}`, meta: { outcome: 'refused', reason: 'preview_changed' } }])
  })

  it('preview_changed when only the trail moved (a row held since) or the day turned', async () => {
    const seen = previewHash(windowOf())
    h.window = windowOf({ asOf: '2026-09-15' })
    expect(await publish(seen)).toMatchObject({ status: 'refused', code: 'preview_changed' })
    h.window = windowOf({
      decisions: [
        { referenceId: R1, included: true, exclusionReason: null, weight: '0.6000' },
        { referenceId: R2, included: false, exclusionReason: 'held_for_review', weight: null },
      ],
    })
    expect(await publish(seen)).toMatchObject({ status: 'refused', code: 'preview_changed' })
    expect(wrote()).toEqual([])
  })

  it('an open index_publication halt refuses first, before anything is computed', async () => {
    h.halt = { id: 'h', trigger: 'CB9', haltedAt: '2026-09-14T08:00:00.000Z' }
    expect(await publish(previewHash(windowOf()))).toMatchObject({ status: 'refused', code: 'publication_halted' })
    expect(h.computed).toBe(0)
    expect(wrote()).toEqual([])
  })

  it('a suspended or de-listed series does not publish; an unknown one is not_found', async () => {
    h.series = { id: SERIES, suspendedAt: '2026-09-10T00:00:00.000Z', delistedAt: null }
    expect(await publish(previewHash(windowOf()))).toMatchObject({ status: 'refused', code: 'series_suspended' })
    h.series = null
    expect(await publish(previewHash(windowOf()))).toMatchObject({ status: 'refused', code: 'not_found' })
    expect(h.computed).toBe(0)
    expect(wrote()).toEqual([])
  })

  it('a day already published (a second administrator, after the lock) is already_published, and nothing is updated', async () => {
    h.draft.error = Object.assign(new Error('already_published'), { indexRefusal: 'already_published' })
    expect(await publish(previewHash(windowOf()))).toMatchObject({ status: 'refused', code: 'already_published' })
    expect(h.log.some((l) => l.startsWith('update '))).toBe(false)
    expect(h.log).toContain('ROLLBACK')
  })

  it('the database GOV1 guard on the publish is lifted verbatim, and the draft goes with the transaction', async () => {
    h.publishError = Object.assign(new Error('gov1_entity_missing: the first unflagged point needs an index.entity_record with a registration number, an incorporation date and an independent chair (04 §8.2)'), { code: '23514' })
    const s = await publish(previewHash(windowOf()))
    expect(s).toMatchObject({ status: 'refused', code: 'gov1_entity_missing' })
    // The draft was written inside the very transaction that rolled back: no draft is left behind.
    const draftAt = h.log.indexOf('writeDraft')
    expect(draftAt).toBeGreaterThan(h.log.indexOf('BEGIN'))
    expect(h.log.indexOf('ROLLBACK')).toBeGreaterThan(draftAt)
    expect(h.log).not.toContain('COMMIT')
    expect(h.audited.map((a) => a.action)).toEqual(['index.point.publish'])
    expect(h.audited[0]!.meta).toEqual({ outcome: 'refused', reason: 'gov1_entity_missing' })
  })

  it('a missing or malformed hash is invalid at the zod boundary, before any work', async () => {
    expect((await series.publishTodayAction(IDLE, form({ idempotencyKey: KEY, seriesId: SERIES }))).status).toBe('invalid')
    expect((await publish('not-a-hash')).status).toBe('invalid')
    expect((await publish('A'.repeat(64))).status).toBe('invalid')
    expect(h.transactions).toBe(0)
  })

  it('the analyst reads but cannot publish', async () => {
    h.session.role = 'index_analyst'
    expect(await publish(previewHash(windowOf()))).toMatchObject({ status: 'refused', code: 'permission_denied' })
    expect(h.transactions).toBe(0)
  })
})

describe('the series page draws this act alone, with the hash of what it shows', () => {
  const page = readFileSync(join(process.cwd(), 'app/[locale]/(index)/index/series/[id]/page.tsx'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

  it('imports publishTodayAction and neither half of the old two-step act', () => {
    expect(page).toMatch(/publishTodayAction/)
    expect(page).not.toMatch(/computeWindowAction|publishPointAction/)
    expect(page.match(/<IndexActionForm\s+id="publish"/g)?.length).toBe(1)
  })

  it('the hash it sends is computed over the very window it shows', () => {
    expect(page).toMatch(/const preview = await computeWindow\(tx, series\)/)
    expect(page).toMatch(/previewHash: previewHash\(preview\)/)
    expect(page).toMatch(/hidden=\{\{ seriesId: s\.id, previewHash: data\.previewHash \}\}/)
    // The confirm names the figure the page shows: one observation for both.
    expect(page).toMatch(/o=\{previewObs\}/)
    expect(page).toMatch(/display\(previewObs\)/)
  })
})
