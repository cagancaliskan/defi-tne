import { describe, expect, it } from 'vitest'
import { Decimal } from '@/domain/decimal'
import { columnSpec, figureFromRow, machineRow, VERSION } from '@/domain/fmt'
import { display, machine } from '@/lib/fmt/fmt-v0'

const AT = '2026-09-14T09:00:00Z'

describe('domain/fmt', () => {
  it('carries a version', () => {
    expect(VERSION).toBe('fmt-domain-v0')
  })

  it('columnSpec rejects a bad precision', () => {
    expect(columnSpec('USD', 2)).toEqual({ unit: 'USD', decimals: 2 })
    expect(() => columnSpec('USD', -1)).toThrow(/non-negative integer/)
    expect(() => columnSpec('USD', 1.5)).toThrow(/non-negative integer/)
  })

  it('figureFromRow assembles a Figure from a row + column', () => {
    const col = columnSpec('$/M dTok', 2)
    const f = figureFromRow({ value: '2.19', observedAt: AT, quality: 'measured', n: 5 }, col)
    expect(f.unit).toBe('$/M dTok')
    expect(f.decimals).toBe(2)
    expect(display(f)).toBe('$2.19/M dTok')
  })

  it('machineRow never rounds — a stored 2.190000 stays 2.190000', () => {
    const col = columnSpec('$/M dTok', 2)
    const f = figureFromRow({ value: '2.190000', observedAt: AT, quality: 'measured', n: 5 }, col)
    expect(machineRow([f], [col])).toEqual(['2.190000'])
    // fmt-v0's own machine() underneath: full Decimal precision, not the column's 2 d.p.
    expect(machine(f).value).toBe('2.190000')
    const f2 = figureFromRow({ value: new Decimal('2.1900001'), observedAt: AT, quality: 'measured', n: 5 }, col)
    expect(machineRow([f2], [col])).toEqual(['2.1900001'])
  })

  it('machineRow spans several figures sharing one column layout', () => {
    const cUsd = columnSpec('USD', 6)
    const cPct = columnSpec('%', 1)
    const rowUsd = figureFromRow({ value: '1250.5', observedAt: AT, quality: 'measured' }, cUsd)
    const rowPct = figureFromRow({ value: '29.04', observedAt: AT, quality: 'derived' }, cPct)
    expect(machineRow([rowUsd, rowPct], [cUsd, cPct])).toEqual(['1250.5', '29.04'])
  })

  it('machineRow throws on a length mismatch and a unit mismatch (a wiring bug, not a format choice)', () => {
    const col = columnSpec('USD', 2)
    const f = figureFromRow({ value: '1', observedAt: AT, quality: 'measured' }, col)
    expect(() => machineRow([f], [])).toThrow(/length mismatch/)
    const wrongCol = columnSpec('TRY', 2)
    expect(() => machineRow([f], [wrongCol])).toThrow(/unit/)
  })

  it('display() throws on a published price without n (fmt-v0 rule 5), reached through figureFromRow', () => {
    const col = columnSpec('$/M dTok', 2)
    const f = figureFromRow({ value: '2.19', observedAt: AT, quality: 'measured', published: true }, col)
    expect(() => display(f)).toThrow(/published/)
    const withN = figureFromRow({ value: '2.19', observedAt: AT, quality: 'measured', published: true, n: 5 }, col)
    expect(display(withN)).toBe('$2.19/M dTok')
  })
})
