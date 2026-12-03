/* The commitment form's closed "More details" fold (Round 3 · Stage 4; founder, 9 Oct 2026; plan 3a):
   components/register/commitment-labels.ts `moreDetails`, pure.

   What is proved:
     · the fold holds every term but the basics — the two a transfer reads first, marked "needed to
       sell", then the optional details — and no citation;
     · on a new commitment every term is "Not entered yet" and none is a link (there is no record to
       open yet); the note says they come after the save;
     · on an existing one each term carries its state in words (none when entered) and opens its own
       screen; the hint counts what is still not entered. */
import { describe, expect, it } from 'vitest'

import { moreDetails } from '@/components/register/commitment-labels'
import { DETAIL_TERMS, PENDING_TERMS, SELL_TERMS } from '@/domain/register/terms'
import type { CommitmentRow } from '@/lib/queries/register/commitments'
import { routes } from '@/lib/routes'

const t = (key: string, values?: Record<string, string>) => (values ? `${key}(${JSON.stringify(values)})` : key)
const root = (key: string) => `label:${key}`
const n = (v: number) => `#${v}`

const ROW = {
  id: '11111111-1111-4111-8111-111111111111',
  currency: 'USD',
  provider: 'azure_foundry',
  committedRate: '138',
  committedRateUnit: 'per_ptu_month',
  committedRateCurrency: 'USD',
  minDrawPerPeriod: null,
  overageRateBasis: null,
  terminationFee: null,
  rollover: 'unknown',
  trueUpRight: null,
  earlyCancelTerms: null,
  modelLocked: false,
  lockedModels: [],
  exchangeable: false,
  finalExchangeUsed: false,
  exchangePolicyCliff: null,
  economicStructure: null,
  dedicatedHardware: false,
  region: null,
  dataClass: null,
  scopeChangeable: null,
  portable: null,
  promotional: false,
  clauseRefs: {},
} as unknown as CommitmentRow

describe('moreDetails — the fold on a new commitment', () => {
  const m = moreDetails(t, root, n)

  it('every term but the basics, the two a transfer reads first', () => {
    expect(m.rows.map((r) => r.key)).toEqual([...SELL_TERMS, ...DETAIL_TERMS])
    expect(m.rows).toHaveLength(PENDING_TERMS.length)
    expect(m.rows.filter((r) => r.sell).map((r) => r.key)).toEqual([...SELL_TERMS])
  })

  it('each "Not entered yet", none a link, and the note says they come after the save', () => {
    expect(m.rows.every((r) => r.state === 'terms.notEntered' && r.href === undefined)).toBe(true)
    expect(m.note).toBe('form.more.note')
    expect(m.summary).toBe('form.more.summary')
    expect(m.hint).toBe(`form.more.hint(${JSON.stringify({ n: `#${PENDING_TERMS.length}` })})`)
  })
})

describe('moreDetails — the fold on an existing commitment', () => {
  const pending = ['model_locked', 'region']
  const m = moreDetails(t, root, n, { row: ROW, pending })

  it('each term opens its own screen, with its state in words; an entered one says nothing', () => {
    for (const r of m.rows) expect(r.href).toBe(routes.register.commitmentTerm(ROW.id, r.key))
    expect(m.rows.find((r) => r.key === 'model_locked')?.state).toBe('terms.notEntered')
    expect(m.rows.find((r) => r.key === 'region')?.state).toBe('terms.notEntered')
    expect(m.rows.find((r) => r.key === 'committed_rate')?.state).toBeNull()
    // `rollover = 'unknown'` is the entered answer "the Order Form doesn't say".
    expect(m.rows.find((r) => r.key === 'rollover')?.state).toBe('form.cite.silentShort')
    expect(m.note).toBeUndefined()
    expect(m.hint).toBe(`form.more.hint(${JSON.stringify({ n: '#2' })})`)
  })

  it('nothing left: no hint', () => {
    expect(moreDetails(t, root, n, { row: ROW, pending: [] }).hint).toBeUndefined()
  })
})
