import { describe, expect, it } from 'vitest'
import { leaseScreen } from '@/domain/lease'
import type { CommitmentInstrumentKind } from '@/domain/lease'

const SERVICE_KINDS: CommitmentInstrumentKind[] = [
  'token_rate',
  'ptu',
  'gsu',
  'prepaid_credit',
  'spend_minimum',
  'guaranteed_capacity',
  'priority_tier',
]

describe('leaseScreen — 05 §2.7', () => {
  it.each(SERVICE_KINDS)('%s is a service contract (IFRS 16.B20)', (kind) => {
    const out = leaseScreen({ instrumentKind: kind, framework: 'ifrs16' })
    expect(out.verdict).toBe('service')
    expect(out.precedent).toContain('IFRS16.B20')
    expect(out.precedent).toContain('IFRIC-2019-03-saas')
    expect(out.draft).toBe(true)
  })

  it('dedicated_hardware is judgement_required, not a guess', () => {
    const out = leaseScreen({ instrumentKind: 'dedicated_hardware', framework: 'ifrs16' })
    expect(out.verdict).toBe('judgement_required')
    expect(out.draft).toBe(true)
  })

  it('the screen never returns lease for any instrument kind', () => {
    const kinds: CommitmentInstrumentKind[] = [...SERVICE_KINDS, 'dedicated_hardware']
    for (const kind of kinds) {
      expect(leaseScreen({ instrumentKind: kind, framework: 'ifrs16' }).verdict).not.toBe('lease')
      expect(leaseScreen({ instrumentKind: kind, framework: 'asc842' }).verdict).not.toBe('lease')
    }
  })

  it('the framework is a column, not a fork — same verdict under asc842', () => {
    const ifrs = leaseScreen({ instrumentKind: 'ptu', framework: 'ifrs16' })
    const asc = leaseScreen({ instrumentKind: 'ptu', framework: 'asc842' })
    expect(ifrs.verdict).toBe(asc.verdict)
    expect(asc.framework).toBe('asc842')
  })
})
