/* domain/fx/record — the policy of the rate of record (Round 4 · Part 3 · Stage A, lane L6; ADR-0017 §3 decision 11). */
import { describe, expect, it } from 'vitest'

import { dec } from '@/domain/decimal'
import { crossCheck, ecbUsdTry, effectiveDate, FxPolicyError, isCalendarDate, parseRecordPolicy, policyTag } from '@/domain/fx/record'

describe('parseRecordPolicy — the accountant\'s line, from the environment', () => {
  it('defaults to tcmb, buying, same day and 1.5 percent when nothing is set', () => {
    const p = parseRecordPolicy({})
    expect(p).toMatchObject({ source: 'tcmb', kind: 'forex_buying', day: 'same_day' })
    expect(p.tolerancePct.toString()).toBe('1.5')
    expect(policyTag(p)).toBe('tcmb/forex_buying/same_day')
  })

  it('reads a blank variable as unset, and ignores case, spaces and hyphens', () => {
    const p = parseRecordPolicy({ FX_RECORD_SOURCE: '  ', FX_RECORD_KIND: ' Selling ', FX_RECORD_DAY: 'previous-day', FX_CROSSCHECK_TOLERANCE_PCT: ' ' })
    expect(policyTag(p)).toBe('tcmb/forex_selling/previous_day')
    expect(p.tolerancePct.toString()).toBe('1.5')
  })

  it.each([
    ['buying', 'forex_buying'], ['selling', 'forex_selling'], ['forex_buying', 'forex_buying'], ['forex_selling', 'forex_selling'],
    ['banknote_buying', 'banknote_buying'], ['banknote_selling', 'banknote_selling'],
  ])('FX_RECORD_KIND=%s is the %s figure', (word, kind) => {
    expect(parseRecordPolicy({ FX_RECORD_KIND: word }).kind).toBe(kind)
  })

  it('takes a tolerance of its own', () => {
    expect(parseRecordPolicy({ FX_CROSSCHECK_TOLERANCE_PCT: '0.75' }).tolerancePct.toString()).toBe('0.75')
  })

  it.each([
    [{ FX_RECORD_SOURCE: 'ecb' }, 'FX_RECORD_SOURCE'],
    [{ FX_RECORD_KIND: 'mid' }, 'FX_RECORD_KIND'],
    [{ FX_RECORD_KIND: 'constructor' }, 'FX_RECORD_KIND'],
    [{ FX_RECORD_DAY: 'next_day' }, 'FX_RECORD_DAY'],
    [{ FX_CROSSCHECK_TOLERANCE_PCT: 'abc' }, 'FX_CROSSCHECK_TOLERANCE_PCT'],
    [{ FX_CROSSCHECK_TOLERANCE_PCT: '0' }, 'FX_CROSSCHECK_TOLERANCE_PCT'],
    [{ FX_CROSSCHECK_TOLERANCE_PCT: '-1' }, 'FX_CROSSCHECK_TOLERANCE_PCT'],
    [{ FX_CROSSCHECK_TOLERANCE_PCT: '51' }, 'FX_CROSSCHECK_TOLERANCE_PCT'],
    [{ FX_CROSSCHECK_TOLERANCE_PCT: 'Infinity' }, 'FX_CROSSCHECK_TOLERANCE_PCT'],
  ])('refuses %j, naming the variable', (env, variable) => {
    try {
      parseRecordPolicy(env)
      expect.unreachable('a bad word must throw')
    } catch (e) {
      expect(e).toBeInstanceOf(FxPolicyError)
      expect((e as FxPolicyError).variable).toBe(variable)
    }
  })
})

describe('effectiveDate — the day a bulletin is the rate of', () => {
  it('same_day files a bulletin under its own date', () => {
    expect(effectiveDate('2026-10-09', 'same_day')).toBe('2026-10-09')
  })
  it('previous_day files it under the next calendar day (a Friday bulletin is Saturday\'s row; the lookup carries it over the weekend)', () => {
    expect(effectiveDate('2026-10-09', 'previous_day')).toBe('2026-10-10')
    expect(effectiveDate('2026-12-31', 'previous_day')).toBe('2027-01-01')
  })
})

describe('the ECB cross-check', () => {
  it('derives TRY per USD from the two euro quotes', () => {
    expect(ecbUsdTry(dec('55.1033'), dec('1.1206')).toDP(4).toString()).toBe('49.173')
    expect(() => ecbUsdTry(dec('55'), dec('0'))).toThrow(RangeError)
  })

  it('passes a rate inside the tolerance and reports how far apart they are', () => {
    const c = crossCheck(dec('49.1274'), ecbUsdTry(dec('55.1033'), dec('1.1206')), dec('1.5'))
    expect(c.ok).toBe(true)
    expect(c.diffPct.toString()).toBe('0.0928')
  })

  it('refuses a rate outside it, in either direction', () => {
    expect(crossCheck(dec('50.5'), dec('49.173'), dec('1.5'))).toMatchObject({ ok: false })
    expect(crossCheck(dec('48.0'), dec('49.173'), dec('1.5'))).toMatchObject({ ok: false })
  })

  it('the boundary is inclusive', () => {
    expect(crossCheck(dec('101.5'), dec('100'), dec('1.5')).ok).toBe(true)
    expect(crossCheck(dec('101.5001'), dec('100'), dec('1.5')).ok).toBe(false)
  })

  it('has no float in it: 0.1 + 0.2 style rates compare exactly', () => {
    expect(crossCheck(dec('0.3'), dec('0.3'), dec('0.0001')).diffPct.toString()).toBe('0')
  })
})

describe('isCalendarDate — the date a feed claims', () => {
  it.each(['2026-10-09', '2028-02-29', '2026-12-31'])('%s is a date', (d) => expect(isCalendarDate(d)).toBe(true))
  it.each(['2026-02-29', '2026-02-31', '2026-13-01', '2026-00-10', '2026-10-00', '2026-10-32', '26-10-09', '2026-1-9', '', 'tomorrow'])('%s is not', (d) => expect(isCalendarDate(d)).toBe(false))
})
