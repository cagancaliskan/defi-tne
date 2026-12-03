/* Wave 4 (fix:J §3 finding 4) — ADR-19: the `payout.sent` mail vars arrive formatted
   through fmt-v0, never as a raw `${currency} ${amount}` string or a raw ISO instant. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { payoutSentVars } from '@/lib/actions/transfers/mail-vars'

const root = fileURLToPath(new URL('../../../', import.meta.url))

describe('payoutSentVars', () => {
  it('formats USD money and the payout instant through fmt-v0', () => {
    expect(payoutSentVars({ sliceRef: 's1', amount: '1250000.000000', currency: 'USD', paidAtIso: '2026-08-26T14:00:00.000Z' })).toEqual({
      sliceRef: 's1',
      value: '$1,250,000.00',
      paidAt: '26 Aug 2026 14:00 UTC',
    })
  })

  it('renders TRY as the ISO code (ADR-06)', () => {
    expect(payoutSentVars({ sliceRef: 's2', amount: '48210.505000', currency: 'TRY', paidAtIso: '2026-09-01T09:05:00.000Z' }).value).toBe('TRY 48,210.50')
  })

  it('refuses a currency the settlement CHECK does not allow', () => {
    expect(() => payoutSentVars({ sliceRef: 's3', amount: '1', currency: 'EUR', paidAtIso: '2026-09-01T09:05:00.000Z' })).toThrow(RangeError)
  })

  it('refuses a non-Z instant instead of shipping it raw', () => {
    expect(() => payoutSentVars({ sliceRef: 's4', amount: '1', currency: 'USD', paidAtIso: '2026-09-01 09:05:00' })).toThrow()
  })

  it('settle builds the payout.sent vars through the helper, not a raw template string', () => {
    const c = readFileSync(`${root}lib/actions/transfers/core/settlement.ts`, 'utf8')
    expect(c).toMatch(/vars:\s*payoutSentVars\(/)
    expect(c).not.toMatch(/value:\s*`\$\{settled\.currency\} \$\{settled\.amount\}`/)
  })
})
