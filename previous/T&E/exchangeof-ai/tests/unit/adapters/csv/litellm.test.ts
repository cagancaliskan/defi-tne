/* adapters/csv/litellm-spend-logs — debt-register row 8. The header is a subset of LiteLLM's
   own `LiteLLM_SpendLogs` columns (schema.prisma, cited in the adapter and the README); the
   per-request rows become one unclassified line per (UTC day × team × model) bucket; the
   counts are the provider's, never recounted, so qty_reference is null. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ACCOUNT_REF, HEADER, liteLlmSpendLogs, parseLiteLlmSpendLogs, utcDayOf } from '@/adapters/csv/litellm-spend-logs'
import { naturalKey, validate, type RawCanonicalRow } from '@/domain/ingest'

const FIXTURE = join(process.cwd(), 'adapters/fixtures/csv/litellm-spend-logs/sample.csv')
const sample = () => new Uint8Array(readFileSync(FIXTURE))
const csv = (...lines: string[]) => new TextEncoder().encode(`${HEADER.join(',')}\n${lines.join('\n')}\n`)

function toRaw(r: ReturnType<typeof parseLiteLlmSpendLogs>['rows'][number]): RawCanonicalRow {
  return { occurred_on: r.occurredOn, provider: r.provider, account_ref: r.accountRef, project_ref: r.projectRef, model: r.model, billing_class: r.billingClass, quantity: r.quantity.toString(), unit: r.unit, cost: r.cost.toString(), currency: r.currency }
}

describe('adapters/csv/litellm-spend-logs', () => {
  it('pins exactly the vendor column names, in order', () => {
    expect([...HEADER]).toEqual(['request_id', 'startTime', 'model', 'model_group', 'custom_llm_provider', 'team_id', 'prompt_tokens', 'completion_tokens', 'total_tokens', 'spend', 'cache_hit'])
    expect(liteLlmSpendLogs.adapter).toBe('litellm_spend_logs')
  })

  it('sums requests into one unclassified line per (UTC day × team × model) bucket', () => {
    const { rows, header } = parseLiteLlmSpendLogs(sample(), { timezone: 'UTC' })
    expect(header).toEqual([...HEADER])
    expect(rows.map((r) => [r.occurredOn, r.projectRef, r.model, r.unit, r.quantity.toString(), r.cost.toString(), r.servedProvider])).toEqual([
      ['2026-08-14', 'team-search', 'claude-sonnet-4-5-20250929', 'token', '23000', '0.093', 'anthropic'],
      ['2026-08-14', 'team-support', 'gpt-4.1-2025-04-14', 'token', '8800', '0.0224', null],
      ['2026-08-15', null, 'text-embedding-3-small', 'token', '40000', '0.0008', 'openai'],
      ['2026-08-15', 'team-search', 'claude-sonnet-4-5-20250929', 'token', '21000', '0.075', 'anthropic'],
      ['2026-08-16', 'team-search', 'claude-haiku', 'token', '1200', '0.0018', 'anthropic'],
      ['2026-08-16', 'team-search', 'claude-sonnet-4-5-20250929', 'token', '4600', '0.021', 'anthropic'],
    ])
    for (const r of rows) {
      expect(r.provider).toBe('litellm')
      expect(r.accountRef).toBe(ACCOUNT_REF)
      expect(r.billingClass).toBeNull()
      expect(r.currency).toBe('USD')
    }
  })

  it('native counts only: qty_reference is null on every line (never a recount without the text)', () => {
    const { rows } = parseLiteLlmSpendLogs(sample(), { timezone: 'UTC' })
    expect(rows.length).toBeGreaterThan(0)
    for (const r of rows) expect(r.qtyReference).toBeNull()
  })

  it('leaves a LiteLLM cache hit’s tokens out and keeps its spend; says so', () => {
    const { rows, warnings } = parseLiteLlmSpendLogs(
      csv('r1,2026-08-14T09:00:00Z,m,g,anthropic,t,100,10,110,0.5,False', 'r2,2026-08-14T10:00:00Z,m,g,anthropic,t,100,10,110,0.25,True'),
      { timezone: 'UTC' },
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].quantity.toString()).toBe('110')
    expect(rows[0].cost.toString()).toBe('0.75')
    expect(warnings.join('\n')).toMatch(/1 request\(s\) were LiteLLM cache hits/)
  })

  it('a bucket of priced cache hits alone is a dollar line, not a token line', () => {
    const { rows } = parseLiteLlmSpendLogs(csv('r1,2026-08-14T09:00:00Z,m,g,anthropic,t,100,10,110,0.25,true'), { timezone: 'UTC' })
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ unit: 'usd', billingClass: null })
    expect(rows[0].quantity.toString()).toBe('0.25')
  })

  it('every parse says the spend is LiteLLM’s estimate and loading both exports counts twice', () => {
    const { warnings } = parseLiteLlmSpendLogs(sample(), { timezone: 'UTC' })
    expect(warnings[0]).toMatch(/LiteLLM's own estimate/)
    expect(warnings[0]).toMatch(/counts it twice/)
    expect(warnings.join('\n')).toMatch(/1 bucket\(s\) were served by more than one upstream/)
  })

  it('passes the hard checks of the ingest gate (16 §5.3) with no duplicate natural key', () => {
    const { rows } = parseLiteLlmSpendLogs(sample(), { timezone: 'UTC' })
    const keys = rows.map(naturalKey)
    expect(new Set(keys).size).toBe(keys.length)
    const report = validate(rows.map(toRaw), { name: 'litellm_spend_logs', header: HEADER, timezone: 'UTC' }, { today: '2026-09-14', header: [...HEADER], pricePoints: new Set() })
    expect(report.blocked).toBe(false)
    // Nothing is classified, and the gate says so (check 9 is soft).
    expect(report.checks.find((c) => c.n === 9)).toMatchObject({ level: 'soft', passed: false })
  })

  it('is idempotent: the same file parses to the same lines', () => {
    const a = parseLiteLlmSpendLogs(sample(), { timezone: 'UTC' }).rows.map((r) => `${naturalKey(r)}=${r.cost.toString()}`)
    const b = parseLiteLlmSpendLogs(sample(), { timezone: 'UTC' }).rows.map((r) => `${naturalKey(r)}=${r.cost.toString()}`)
    expect(b).toEqual(a)
  })

  it('refuses a doubled request, a non-UTC offset, a negative spend and an unknown cache_hit', () => {
    const ok = 'r1,2026-08-14T09:00:00Z,m,g,anthropic,t,100,10,110,0.5,False'
    expect(() => parseLiteLlmSpendLogs(csv(ok, ok), { timezone: 'UTC' })).toThrow(/appears twice/)
    expect(() => parseLiteLlmSpendLogs(csv('r1,2026-08-14T23:30:00+03:00,m,g,anthropic,t,1,1,2,0.1,False'), { timezone: 'UTC' })).toThrow(/offset \+03:00/)
    expect(() => parseLiteLlmSpendLogs(csv('r1,2026-08-14T09:00:00Z,m,g,anthropic,t,1,1,2,-0.1,False'), { timezone: 'UTC' })).toThrow(/non-negative/)
    expect(() => parseLiteLlmSpendLogs(csv('r1,2026-08-14T09:00:00Z,m,g,anthropic,t,1,1,2,0.1,maybe'), { timezone: 'UTC' })).toThrow(/cache_hit/)
    expect(() => parseLiteLlmSpendLogs(csv('r1,2026-08-14T09:00:00Z,m,g,anthropic,t,1.5,1,2,0.1,False'), { timezone: 'UTC' })).toThrow(/prompt_tokens/)
  })

  it('reads the UTC day as a string split, accepting T or a space and a UTC designator', () => {
    expect(utcDayOf('2026-08-14T23:59:59.999Z', 0)).toBe('2026-08-14')
    expect(utcDayOf('2026-08-14 00:00:00', 0)).toBe('2026-08-14')
    expect(utcDayOf('2026-08-14T00:00:00+00:00', 0)).toBe('2026-08-14')
    expect(() => utcDayOf('2026-02-30T00:00:00Z', 0)).toThrow(/calendar date/)
    expect(() => utcDayOf('14/08/2026', 0)).toThrow(/not a timestamp/)
  })

  it('header mismatch throws, never a best-effort guess (16 §5.2)', () => {
    const openrouter = new Uint8Array(readFileSync(join(process.cwd(), 'adapters/fixtures/csv/openrouter-activity/sample.csv')))
    expect(() => liteLlmSpendLogs.parse(openrouter, { timezone: 'UTC' })).toThrow(/header mismatch/)
  })

  it('a requested timezone that is not UTC is recorded and does not shift the day', () => {
    const { rows, warnings } = parseLiteLlmSpendLogs(sample(), { timezone: 'Europe/Istanbul' })
    expect(rows[0].occurredOn).toBe('2026-08-14')
    expect(warnings.join('\n')).toMatch(/does not shift occurred_on/)
  })
})
