/* The obligation leg's decisions (Round 4 · Part 3 · Stage A, lane L10; CONNECT LIST row 33 names this folder as its
   proof). Pure: lib/recon/obligation.ts. The bands are domain/reconcile's month bands — ≤ 0.5 % pass, ≤ 2 % warn,
   > 2 % break — the buyer's connector measured against the provider's statement; nothing on the buyer's side is
   `unobserved` (a Sev-3 note), another currency is `currency_mismatch` (nothing converted), and a period still open or
   not yet ingested is `observing` (nothing written). */
import { describe, expect, it } from 'vitest'

import { dec } from '@/domain/decimal'

import {
  OBLIGATION_INGEST_LAG_DAYS, OBLIGATION_UNOBSERVED_GIVE_UP_DAYS, OBLIGATION_WINDOW_DAYS, obligationTiming, obligationReading,
  obligationSeverity, statementPeriod,
} from '@/lib/recon/obligation'

const side = (byCurrency: Record<string, string>, rows = 3, connected = true) => ({ byCurrency: new Map(Object.entries(byCurrency)), rows, connected })
const statement = { amount: '1000.000000', currency: 'USD' }

describe('the bands (16 §5.3 check 10, applied to the statement)', () => {
  it.each([
    ['1000.000000', 'pass', '0'],
    ['995.000000', 'pass', '0.5'],
    ['994.990000', 'warn', '0.501'],
    ['980.000000', 'warn', '2'],
    ['979.990000', 'break', '2.001'],
    ['500.000000', 'break', '50'],
  ])('a connector total of %s against a statement of 1000 is %s', (connector, verdict, pct) => {
    const r = obligationReading(statement, side({ USD: connector }))
    expect(r.verdict).toBe(verdict)
    expect(r.connectorAmount?.eq(dec(connector))).toBe(true)
    expect(r.deltaPct?.toDP(3).toString()).toBe(pct)
    expect(r.deltaAbs?.toString()).toBe(r.connectorAmount!.minus(1000).abs().toString())
  })

  it('caps the percentage at the column\'s range (a tiny connector total against a large statement stays inside it)', () => {
    const r = obligationReading({ amount: '1000000', currency: 'USD' }, side({ USD: '0.000001' }))
    expect(r.verdict).toBe('break')
    expect(r.deltaPct?.lte(dec('9999.9999'))).toBe(true)
  })

  it('is one-sided: a connector above the statement may hold unattributed usage, so it is a pass, never a block', () => {
    for (const connector of ['1005.000000', '1020.010000', '1500.000000', '90000.000000']) {
      const r = obligationReading(statement, side({ USD: connector }))
      expect(r.verdict).toBe('pass')
      expect(r.connectorAmount?.eq(dec(connector))).toBe(true)
      expect(r.deltaPct).not.toBeNull()
    }
    expect(obligationReading({ amount: '0', currency: 'USD' }, side({ USD: '12.50' })).verdict).toBe('pass')
  })

  it('a zero statement against a zero bill is a pass, not a guess', () => {
    expect(obligationReading({ amount: '0', currency: 'USD' }, side({ USD: '0' }, 2)).verdict).toBe('pass')
  })
})

describe('nothing to compare is said, never guessed', () => {
  it('no connector account at that provider: unobserved (no_connector)', () => {
    expect(obligationReading(statement, side({}, 0, false))).toMatchObject({ verdict: 'unobserved', reason: 'no_connector', connectorAmount: null, deltaPct: null })
  })
  it('a connector with no rows in the period: unobserved (no_rows)', () => {
    expect(obligationReading(statement, side({}, 0))).toMatchObject({ verdict: 'unobserved', reason: 'no_rows' })
  })
  it('rows in another currency only: currency_mismatch, nothing converted', () => {
    expect(obligationReading(statement, side({ EUR: '920.00' }))).toMatchObject({ verdict: 'currency_mismatch', connectorAmount: null })
  })
  it('the statement currency is matched case-insensitively and trimmed (char(3) columns)', () => {
    expect(obligationReading({ amount: '10', currency: 'usd ' }, side({ USD: '10' })).verdict).toBe('pass')
  })
})

describe('when a statement is judged', () => {
  const period = statementPeriod('2026-09-15')
  it(`covers ${OBLIGATION_WINDOW_DAYS} days from the execution day, the end exclusive`, () => {
    expect(period).toEqual({ start: '2026-09-15', end: '2026-10-15' })
  })
  it('observing until the last day plus the ingest lag; then due', () => {
    // last day 2026-10-14; due from 2026-10-14 + lag
    expect(obligationTiming(period.end, '2026-10-01', null)).toBe('observing')
    expect(obligationTiming(period.end, '2026-10-16', null)).toBe('observing')
    expect(OBLIGATION_INGEST_LAG_DAYS).toBe(3)
    expect(obligationTiming(period.end, '2026-10-17', null)).toBe('due')
  })
  it('a judged statement is final; an unobserved one is asked again until the give-up horizon', () => {
    expect(obligationTiming(period.end, '2026-12-01', 'pass')).toBe('final')
    expect(obligationTiming(period.end, '2026-12-01', 'break')).toBe('final')
    expect(obligationTiming(period.end, '2026-10-20', 'unobserved')).toBe('due')
    expect(OBLIGATION_UNOBSERVED_GIVE_UP_DAYS).toBe(30)
    expect(obligationTiming(period.end, '2026-11-13', 'unobserved')).toBe('due')
    expect(obligationTiming(period.end, '2026-11-14', 'unobserved')).toBe('given_up')
  })
})

describe('what each verdict pages', () => {
  it('a break is Sev-2; a warn, unobserved and currency mismatch are Sev-3 notes; a pass says nothing', () => {
    expect(obligationSeverity('break')).toBe('sev2')
    expect(obligationSeverity('warn')).toBe('sev3')
    expect(obligationSeverity('unobserved')).toBe('sev3')
    expect(obligationSeverity('currency_mismatch')).toBe('sev3')
    expect(obligationSeverity('pass')).toBeNull()
  })
})
