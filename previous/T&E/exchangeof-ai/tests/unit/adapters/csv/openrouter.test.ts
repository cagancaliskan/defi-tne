/* adapters/csv/openrouter-activity — debt-register row 8. The header is OpenRouter's own
   `ActivityItem` field list (GET /activity, cited in the adapter and the README). Tokens are
   classified (cached ⊂ prompt, reasoning ⊂ completion); the one cost per row rides an
   unclassified dollar line; a bucket whose split cannot hold, or that carries BYOK traffic,
   is one unclassified line; the counts are native, never recounted, so qty_reference is null. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ACCOUNT_REF, HEADER, openRouterActivity, parseOpenRouterActivity } from '@/adapters/csv/openrouter-activity'
import { ZERO } from '@/domain/decimal'
import { naturalKey, validate, type RawCanonicalRow } from '@/domain/ingest'

const FIXTURE = join(process.cwd(), 'adapters/fixtures/csv/openrouter-activity/sample.csv')
const sample = () => new Uint8Array(readFileSync(FIXTURE))
const csv = (...lines: string[]) => new TextEncoder().encode(`${HEADER.join(',')}\n${lines.join('\n')}\n`)
type Row = ReturnType<typeof parseOpenRouterActivity>['rows'][number]

function toRaw(r: Row): RawCanonicalRow {
  return { occurred_on: r.occurredOn, provider: r.provider, account_ref: r.accountRef, project_ref: r.projectRef, model: r.model, billing_class: r.billingClass, quantity: r.quantity.toString(), unit: r.unit, cost: r.cost.toString(), currency: r.currency }
}
const shape = (r: Row) => [r.occurredOn, r.model, r.billingClass, r.unit, r.quantity.toString(), r.cost.toString(), r.servedProvider]

describe('adapters/csv/openrouter-activity', () => {
  it('pins exactly the ActivityItem field names, in the reference’s order', () => {
    expect([...HEADER]).toEqual(['date', 'model', 'model_permaslug', 'endpoint_id', 'provider_name', 'usage', 'byok_usage_inference', 'requests', 'prompt_tokens', 'completion_tokens', 'reasoning_tokens', 'cached_tokens'])
    expect(openRouterActivity.adapter).toBe('openrouter_activity')
  })

  it('classifies tokens, puts the cost on one unclassified dollar line, and sums endpoints of one model', () => {
    const { rows, header } = parseOpenRouterActivity(sample(), { timezone: 'UTC' })
    expect(header).toEqual([...HEADER])
    expect(rows.map(shape)).toEqual([
      // cached_tokens ⊂ prompt_tokens: 300 000 prompt, 120 000 of them cache reads.
      ['2026-08-14', 'anthropic/claude-sonnet-4.5', 'input_uncached', 'token', '180000', '0', 'Anthropic'],
      ['2026-08-14', 'anthropic/claude-sonnet-4.5', 'input_cache_read', 'token', '120000', '0', 'Anthropic'],
      ['2026-08-14', 'anthropic/claude-sonnet-4.5', 'output_visible', 'token', '20000', '0', 'Anthropic'],
      ['2026-08-14', 'anthropic/claude-sonnet-4.5', null, 'usd', '1.2345', '1.2345', 'Anthropic'],
      // Two endpoints of one model on one day: summed, served by two → served_provider empty.
      ['2026-08-14', 'openai/gpt-4.1', 'input_uncached', 'token', '200000', '0', null],
      ['2026-08-14', 'openai/gpt-4.1', 'input_cache_read', 'token', '50000', '0', null],
      ['2026-08-14', 'openai/gpt-4.1', 'output_visible', 'token', '37000', '0', null],
      ['2026-08-14', 'openai/gpt-4.1', null, 'usd', '1', '1', null],
      // cached_tokens > prompt_tokens (a replayed response-cache hit): one unclassified line.
      ['2026-08-15', 'anthropic/claude-sonnet-4.5', null, 'token', '109000', '0.5', 'Anthropic'],
      // reasoning_tokens ⊂ completion_tokens: 60 000 completion, 45 000 of them reasoning.
      ['2026-08-15', 'deepseek/deepseek-r1', 'input_uncached', 'token', '80000', '0', 'DeepInfra'],
      ['2026-08-15', 'deepseek/deepseek-r1', 'output_visible', 'token', '15000', '0', 'DeepInfra'],
      ['2026-08-15', 'deepseek/deepseek-r1', 'output_reasoning', 'token', '45000', '0', 'DeepInfra'],
      ['2026-08-15', 'deepseek/deepseek-r1', null, 'usd', '0.3', '0.3', 'DeepInfra'],
      // BYOK traffic: unclassified, and the BYOK estimate (1.75) is never cost.
      ['2026-08-16', 'google/gemini-2.5-pro', null, 'token', '72000', '0.05', 'Google Vertex'],
    ])
    for (const r of rows) {
      expect(r.provider).toBe('openrouter')
      expect(r.accountRef).toBe(ACCOUNT_REF)
      expect(r.projectRef).toBeNull()
      expect(r.currency).toBe('USD')
    }
  })

  it('the file’s cost is exactly the sum of usage; byok_usage_inference never enters it', () => {
    const { rows, warnings } = parseOpenRouterActivity(sample(), { timezone: 'UTC' })
    const total = rows.reduce((s, r) => s.plus(r.cost), ZERO)
    expect(total.toString()).toBe('3.0845') // 1.2345 + 0.80 + 0.20 + 0.30 + 0.50 + 0.05
    expect(warnings.join('\n')).toMatch(/BYOK inference estimate \(1\.75 USD in this file\) is not counted as cost/)
  })

  it('a bucket’s token lines add back to its prompt + completion exactly', () => {
    const { rows } = parseOpenRouterActivity(sample(), { timezone: 'UTC' })
    const gpt = rows.filter((r) => r.model === 'openai/gpt-4.1' && r.unit === 'token')
    expect(gpt.reduce((s, r) => s.plus(r.quantity), ZERO).toString()).toBe(String(200000 + 30000 + 50000 + 7000))
  })

  it('native counts only: qty_reference is null on every line (never a recount without the text)', () => {
    const { rows } = parseOpenRouterActivity(sample(), { timezone: 'UTC' })
    for (const r of rows) expect(r.qtyReference).toBeNull()
  })

  it('a reasoning count above the completion count withholds the split', () => {
    const { rows, warnings } = parseOpenRouterActivity(csv('2026-08-14,x/m,x/m-1,ep-1,P,0.10,0,1,100,10,20,0'), { timezone: 'UTC' })
    expect(rows.map(shape)).toEqual([['2026-08-14', 'x/m', null, 'token', '110', '0.1', 'P']])
    expect(warnings.join('\n')).toMatch(/more reasoning_tokens than completion_tokens/)
  })

  it('passes the hard checks of the ingest gate (16 §5.3) with no duplicate natural key', () => {
    const { rows } = parseOpenRouterActivity(sample(), { timezone: 'UTC' })
    const keys = rows.map(naturalKey)
    expect(new Set(keys).size).toBe(keys.length)
    const report = validate(rows.map(toRaw), { name: 'openrouter_activity', header: HEADER, timezone: 'UTC' }, { today: '2026-09-14', header: [...HEADER], pricePoints: new Set() })
    expect(report.blocked).toBe(false)
    expect(report.checks.find((c) => c.n === 9)).toMatchObject({ level: 'soft', passed: false })
  })

  it('refuses a doubled endpoint-day, a negative amount, a fractional count and an empty model', () => {
    const ok = '2026-08-14,x/m,x/m-1,ep-1,P,0.10,0,1,100,10,0,0'
    expect(() => parseOpenRouterActivity(csv(ok, ok), { timezone: 'UTC' })).toThrow(/appears twice/)
    expect(() => parseOpenRouterActivity(csv('2026-08-14,x/m,x/m-1,ep-1,P,-0.10,0,1,100,10,0,0'), { timezone: 'UTC' })).toThrow(/non-negative/)
    expect(() => parseOpenRouterActivity(csv('2026-08-14,x/m,x/m-1,ep-1,P,0.10,0,1,100.5,10,0,0'), { timezone: 'UTC' })).toThrow(/prompt_tokens/)
    expect(() => parseOpenRouterActivity(csv('2026-08-14,,x/m-1,ep-1,P,0.10,0,1,100,10,0,0'), { timezone: 'UTC' })).toThrow(/model is empty/)
    expect(() => parseOpenRouterActivity(csv('2026-02-30,x/m,x/m-1,ep-1,P,0.10,0,1,100,10,0,0'), { timezone: 'UTC' })).toThrow(/calendar date/)
  })

  it('header mismatch throws, never a best-effort guess (16 §5.2)', () => {
    const litellm = new Uint8Array(readFileSync(join(process.cwd(), 'adapters/fixtures/csv/litellm-spend-logs/sample.csv')))
    expect(() => openRouterActivity.parse(litellm, { timezone: 'UTC' })).toThrow(/header mismatch/)
    // The same names with workspace_id (group_by=workspace) are a different file.
    const withWorkspace = new TextEncoder().encode(`${[...HEADER, 'workspace_id'].join(',')}\n`)
    expect(() => openRouterActivity.parse(withWorkspace, { timezone: 'UTC' })).toThrow(/header mismatch/)
  })
})
