/* `listing_advance` (lib/jobs/listing-advance.ts; Round 3 · Stage 4, 1004) — the job that moves a
   held offer on once its hold has cleared, and refuses nothing.

     · `stepsAfter`  the job takes an offer on only from attested / kyb_cleared / consent_precheck,
                     never from intake (the seller's flow and the desk own it) and never past listed;
     · `heldOn`      the first failing guard over EVERY remaining step, in chain order — except the
                     fresh-poll condition of `listed`, which the transition re-polls itself;
     · the run       an offer still waiting is left alone (no transition attempted) and counted by
                     its code; a clear one goes through `advanceListing`; a move the transition
                     service still holds is counted, not retried; the index's commitment holds are
                     released through `index.release_commitment_holds()` with one audit row each.

   No database: the session, the preflight, the advance and the audit are replaced. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GuardResult } from '@/domain/lifecycle'

const h = vi.hoisted(() => ({
  candidates: [] as { id: string; state: string }[],
  guards: {} as Record<string, Record<string, GuardResult[]>>,
  advance: {} as Record<string, unknown>,
  advanced: [] as { id: string; from: string; ctx: Record<string, unknown> }[],
  released: [] as { reference_id: string; still_held: boolean }[],
  audited: [] as { action: string; resource?: string; meta?: Record<string, unknown> }[],
  indexCalls: [] as string[],
  told: [] as Record<string, unknown>[],
}))

vi.mock('@/lib/db/client', () => ({
  runtimeSql: () => ({}),
  authSql: () => ({}),
  migratorSql: () => ({}),
  db: {},
  authDb: () => ({}),
  migratorDb: () => ({}),
  closeDb: async () => {},
  loadClockOverride: async () => null,
  unloadClockOverride: () => {},
}))
vi.mock('@/lib/db/withSession', () => ({ withSession: async (_ctx: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}) }))
vi.mock('@/lib/queries/transfers/sql', () => ({
  raw: (s: TemplateStringsArray) => s.join('?'),
  rows: async (_tx: unknown, q: string) => {
    if (q.includes('from market.listing')) return h.candidates
    if (q.includes('index.release_commitment_holds()')) {
      h.indexCalls.push(q)
      return h.released
    }
    return []
  },
}))
vi.mock('@/lib/queries/index/sql', () => ({
  asIndex: async (_u: unknown, fn: (tx: unknown) => Promise<unknown>) => fn({}),
}))
vi.mock('@/lib/actions/lifecycle/guards', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/actions/lifecycle/guards')>()
  return { ...actual, preflight: async (_tx: unknown, _k: string, id: string, to: string) => h.guards[id]?.[to] ?? [] }
})
vi.mock('@/lib/actions/market-seller/advance', () => ({
  advanceListing: async (id: string, from: string, ctx: Record<string, unknown>) => {
    h.advanced.push({ id, from, ctx })
    if (h.advance[id] === 'throw') throw new Error('connection reset')
    return h.advance[id] ?? { kind: 'listed', state: 'listed' }
  },
}))
vi.mock('@/lib/market/wants', () => ({
  tellFollowers: async (event: Record<string, unknown>) => {
    h.told.push(event)
    return 0
  },
}))
vi.mock('@/lib/queries/auth/audit', () => ({
  writeAudit: async (i: { action: string; resource?: string; meta?: Record<string, unknown> }) => {
    h.audited.push(i)
    return 'audit-1'
  },
}))

const job = await import('@/lib/jobs/listing-advance')

const pass = (guard: string): GuardResult => ({ guard, passed: true })
const fail = (guard: string, reasonCode?: string): GuardResult => ({ guard, passed: false, ...(reasonCode ? { reasonCode } : {}) })

beforeEach(() => {
  h.candidates = []
  h.guards = {}
  h.advance = {}
  h.advanced.length = 0
  h.released = []
  h.audited.length = 0
  h.indexCalls.length = 0
  h.told.length = 0
})

describe('stepsAfter — where the job picks an offer up', () => {
  it('from attested, kyb_cleared and consent_precheck, every step left to listed', () => {
    expect(job.stepsAfter('attested')).toEqual(['kyb_cleared', 'consent_precheck', 'listed'])
    expect(job.stepsAfter('kyb_cleared')).toEqual(['consent_precheck', 'listed'])
    expect(job.stepsAfter('consent_precheck')).toEqual(['listed'])
  })

  it('never from intake (the seller and the desk own it), listed or an exit', () => {
    for (const s of ['intake', 'listed', 'rejected', 'withdrawn', 'expired'] as const) expect(job.stepsAfter(s)).toEqual([])
  })
})

describe('heldOn — what the offer still waits on', () => {
  it('nothing when every remaining step passes', () => {
    expect(job.heldOn([{ to: 'consent_precheck', results: [pass('g_precheck.provenance_declaration')] }, { to: 'listed', results: [pass('g_listed.corridor_open')] }])).toBeNull()
  })

  it('the first failure in chain order, by its own code or the catalogue code', () => {
    expect(
      job.heldOn([
        { to: 'kyb_cleared', results: [pass('g_kyb.tier_t2_plus'), fail('g_kyb.trusted_payout_account')] },
        { to: 'listed', results: [fail('g_listed.provenance_review')] },
      ]),
    ).toEqual({ to: 'kyb_cleared', code: 'no_trusted_payout_account' })
    expect(job.heldOn([{ to: 'listed', results: [fail('g_listed.screen_ok', 'amber_review_pending')] }])).toEqual({ to: 'listed', code: 'amber_review_pending' })
  })

  it('an old poll is not a hold at listed — the transition re-polls — but every other listed guard is', () => {
    expect(job.heldOn([{ to: 'listed', results: [fail('g_listed.fresh_poll')] }])).toBeNull()
    expect(job.heldOn([{ to: 'listed', results: [fail('g_listed.fresh_poll'), fail('g_listed.provenance_review')] }])).toEqual({ to: 'listed', code: 'provenance_review_pending' })
  })

  it('a terminal condition is a hold too: the job never takes an offer into a rejection', () => {
    expect(job.heldOn([{ to: 'listed', results: [fail('g_listed.corridor_open')] }])).toEqual({ to: 'listed', code: 'corridor_empty' })
  })
})

describe('the run', () => {
  it('advances the clear offers, leaves the waiting ones alone and counts them by code', async () => {
    h.candidates = [
      { id: 'clear', state: 'consent_precheck' },
      { id: 'review', state: 'consent_precheck' },
      { id: 'kyb', state: 'attested' },
    ]
    h.guards = {
      clear: { listed: [pass('g_listed.corridor_open'), fail('g_listed.fresh_poll')] },
      review: { listed: [fail('g_listed.provenance_review')] },
      kyb: { kyb_cleared: [fail('g_kyb.tier_t2_plus')], consent_precheck: [], listed: [] },
    }
    const s = await job.listingAdvance()
    expect(h.advanced.map((a) => [a.id, a.from])).toEqual([['clear', 'consent_precheck']])
    expect(s).toMatchObject({ kind: 'listing_advance', examined: 3, changed: 1, detail: { waiting: { provenance_review_pending: 1, kyb_failed: 1 }, stillHeld: 0, other: 0 } })
  })

  it('moves as the broker with no idempotency key — a held move must be tried again next run', async () => {
    h.candidates = [{ id: 'clear', state: 'kyb_cleared' }]
    await job.listingAdvance()
    expect(h.advanced[0]!.ctx).toMatchObject({ orgType: 'te_staff', tenantId: null, userId: null })
    expect(h.advanced[0]!.ctx.idempotencyKey).toBeUndefined()
  })

  it('a move the transition service still holds is counted, not rejected and not retried in the run', async () => {
    h.candidates = [{ id: 'stale', state: 'consent_precheck' }]
    h.advance.stale = { kind: 'held', state: 'consent_precheck', code: 'attestation_stale', rule: '08 §2.5' }
    const s = await job.listingAdvance()
    expect(h.advanced).toHaveLength(1)
    expect(s).toMatchObject({ changed: 0, detail: { stillHeld: 1 } })
  })

  it('tells the buyers who follow the instrument for each offer it lists — and for no other', async () => {
    h.candidates = [{ id: 'listed', state: 'consent_precheck' }, { id: 'stale', state: 'consent_precheck' }, { id: 'waits', state: 'attested' }]
    h.guards = { waits: { kyb_cleared: [fail('g_kyb.tier_t2_plus')], consent_precheck: [], listed: [] } }
    h.advance.stale = { kind: 'held', state: 'consent_precheck', code: 'attestation_stale', rule: '08 §2.5' }
    await job.listingAdvance()
    expect(h.told).toEqual([{ kind: 'offered', listingId: 'listed' }])
  })

  it('one failing offer does not stop the others', async () => {
    h.candidates = [{ id: 'boom', state: 'consent_precheck' }, { id: 'clear', state: 'consent_precheck' }]
    h.advance.boom = 'throw'
    const s = await job.listingAdvance()
    expect(s).toMatchObject({ examined: 2, changed: 1, detail: { other: 1 } })
  })
})

describe('the index half — 1004 §3, in an app_index session', () => {
  it('asks the release function once a run, and audits each row it touched with the reason code', async () => {
    h.released = [
      { reference_id: 'ref-a', still_held: false },
      { reference_id: 'ref-b', still_held: true },
    ]
    const s = await job.listingAdvance()
    expect(h.indexCalls).toHaveLength(1)
    expect(s.detail).toMatchObject({ released: 2, releasedStillHeld: 1 })
    expect(h.audited).toEqual([
      expect.objectContaining({ action: 'index.reference.release', resource: 'market_reference:ref-a', meta: { reason: 'commitment_verified', still_held: false } }),
      expect.objectContaining({ action: 'index.reference.release', resource: 'market_reference:ref-b', meta: { reason: 'commitment_verified', still_held: true } }),
    ])
  })

  it('nothing released, nothing audited', async () => {
    const s = await job.listingAdvance()
    expect(s.detail).toMatchObject({ released: 0, releasedStillHeld: 0 })
    expect(h.audited).toEqual([])
  })
})
