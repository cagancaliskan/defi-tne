import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { attribute, leafTotal, umbrellaTotal, VERSION, type CommitmentWindow, type UsageLine } from '@/domain/attribution'

const commitments: CommitmentWindow[] = [
  { commitmentId: 'leaf-a', providerAccountId: 'pa-azure-1', modelLock: null, startsOn: '2026-08-01', endsOn: '2026-08-15', parentCommitmentId: 'parent-1' },
  { commitmentId: 'leaf-b', providerAccountId: 'pa-azure-1', modelLock: null, startsOn: '2026-08-16', endsOn: '2026-08-31', parentCommitmentId: 'parent-1' },
  { commitmentId: 'tied-a', providerAccountId: 'pa-openai-1', modelLock: null, startsOn: '2026-08-01', endsOn: '2026-08-31' },
  { commitmentId: 'tied-b', providerAccountId: 'pa-openai-1', modelLock: null, startsOn: '2026-08-01', endsOn: '2026-08-31' },
  { commitmentId: 'locked-c', providerAccountId: 'pa-bedrock-1', modelLock: ['claude-sonnet-5-20260722'], startsOn: '2026-08-01', endsOn: '2026-08-31' },
]

const usageLines: UsageLine[] = [
  { id: 'L1', providerAccountId: 'pa-azure-1', occurredOn: '2026-08-05', model: null, projectRef: null, workload: null, cost: '100' },
  { id: 'L2', providerAccountId: 'pa-azure-1', occurredOn: '2026-08-20', model: null, projectRef: null, workload: null, cost: '200' },
  { id: 'L3', providerAccountId: 'pa-openai-1', occurredOn: '2026-08-10', model: null, projectRef: null, workload: null, cost: '100' },
  { id: 'L4', providerAccountId: 'pa-bedrock-1', occurredOn: '2026-08-12', model: 'claude-sonnet-5-20260722', projectRef: null, workload: null, cost: '50' },
  { id: 'L5', providerAccountId: 'pa-bedrock-1', occurredOn: '2026-08-13', model: 'claude-opus-5', projectRef: null, workload: null, cost: '5' },
  { id: 'L6', providerAccountId: 'pa-unknown-2', occurredOn: '2026-08-01', model: null, projectRef: null, workload: null, cost: '640' },
]

describe('domain/attribution', () => {
  it('carries a version', () => {
    expect(VERSION).toBe('attribution-v0')
  })

  it('coverage reaches ≥95% on the fixture (05 §2.10 criterion 4)', () => {
    const r = attribute(usageLines, commitments, [])
    // (450 attributed + 640 on-demand) / 1095 total
    expect(r.coverage.times(10000).round().div(10000).toString()).toBe('0.9954')
    expect(r.coverage.gte('0.95')).toBe(true)
    expect(r.unattributed.map((l) => l.id)).toEqual(['L5'])
    expect(r.onDemand.map((l) => l.id)).toEqual(['L6'])
  })

  it('pro-rata splits a tied line across candidates and marks it derived', () => {
    const r = attribute(usageLines, commitments, [])
    const tiedA = r.attributed.get('tied-a')!
    const tiedB = r.attributed.get('tied-b')!
    expect(tiedA).toHaveLength(1)
    expect(tiedB).toHaveLength(1)
    expect(tiedA[0].quality).toBe('derived')
    expect(tiedB[0].quality).toBe('derived')
    expect(tiedA[0].share.toString()).toBe('0.5')
    expect(tiedB[0].share.toString()).toBe('0.5')
    expect(leafTotal('tied-a', r.attributed).toString()).toBe('50')
    expect(leafTotal('tied-b', r.attributed).toString()).toBe('50')
  })

  it('an unambiguous single candidate attributes whole, marked measured', () => {
    const r = attribute(usageLines, commitments, [])
    const leafA = r.attributed.get('leaf-a')!
    expect(leafA).toHaveLength(1)
    expect(leafA[0].quality).toBe('measured')
    expect(leafA[0].share.toString()).toBe('1')
    expect(leafTotal('leaf-a', r.attributed).toString()).toBe('100')
  })

  it('umbrella total sums its leaves without double-counting (05 §2.4 ①)', () => {
    const r = attribute(usageLines, commitments, [])
    const leafASum = leafTotal('leaf-a', r.attributed)
    const leafBSum = leafTotal('leaf-b', r.attributed)
    const umbrella = umbrellaTotal('parent-1', r.attributed, commitments)
    expect(umbrella.toString()).toBe(leafASum.plus(leafBSum).toString())
    expect(umbrella.toString()).toBe('300')
    // Every attributed line for the umbrella's leaves appears exactly once, at exactly
    // one leaf — L1 is under leaf-a only, never also counted under leaf-b.
    const leafAIds = (r.attributed.get('leaf-a') ?? []).map((e) => e.line.id)
    const leafBIds = (r.attributed.get('leaf-b') ?? []).map((e) => e.line.id)
    expect(leafAIds).toEqual(['L1'])
    expect(leafBIds).toEqual(['L2'])
    expect(leafAIds.some((id) => leafBIds.includes(id))).toBe(false)
  })

  it('an explicit rule routes a line to a commitment among its candidates', () => {
    const rule = { commitmentId: 'tied-b', projectRef: 'proj-routed' }
    const routed: UsageLine = { id: 'L7', providerAccountId: 'pa-openai-1', occurredOn: '2026-08-11', model: null, projectRef: 'proj-routed', workload: null, cost: '40' }
    const r = attribute([routed], commitments, [rule])
    const tiedB = r.attributed.get('tied-b')!
    expect(tiedB).toHaveLength(1)
    expect(tiedB[0].quality).toBe('measured')
    expect(tiedB[0].share.toString()).toBe('1')
    expect(r.attributed.has('tied-a')).toBe(false)
  })

  it('a line outside every window and account is on-demand, not unattributed', () => {
    const line: UsageLine = { id: 'L8', providerAccountId: 'pa-nowhere', occurredOn: '2026-08-01', model: null, projectRef: null, workload: null, cost: '1' }
    const r = attribute([line], [], [])
    expect(r.onDemand.map((l) => l.id)).toEqual(['L8'])
    expect(r.unattributed).toEqual([])
  })

  it('coverage is 1 (not NaN) when there are no usage lines', () => {
    const r = attribute([], commitments, [])
    expect(r.coverage.toString()).toBe(new Decimal(1).toString())
  })
})
