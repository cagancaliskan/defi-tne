import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CSV_ADAPTERS, type CsvAdapterId } from '@/adapters/csv'

const EXPECTED_IDS: CsvAdapterId[] = ['anthropic_console_csv', 'openai_usage_export', 'azure_cost_management_export', 'aws_cur_v2', 'gcp_billing_export_csv', 'litellm_spend_logs', 'openrouter_activity', 'passthrough']

describe('adapters/csv registry', () => {
  it('carries exactly the six v0 adapters plus the two gateways (debt row 8), keyed by their own id (16 §5.2)', () => {
    expect(Object.keys(CSV_ADAPTERS).sort()).toEqual([...EXPECTED_IDS].sort())
    for (const id of EXPECTED_IDS) expect(CSV_ADAPTERS[id].adapter).toBe(id)
  })

  it('no auto-detection: the wrong adapter on another provider’s export throws a header mismatch, never a silent best-effort parse', () => {
    const anthropicFile = new Uint8Array(readFileSync(join(process.cwd(), 'adapters/fixtures/csv/anthropic-console/sample.csv')))
    expect(() => CSV_ADAPTERS.openai_usage_export.parse(anthropicFile, { timezone: 'UTC' })).toThrow(/header mismatch/)
    expect(() => CSV_ADAPTERS.azure_cost_management_export.parse(anthropicFile, { timezone: 'UTC' })).toThrow(/header mismatch/)
    expect(() => CSV_ADAPTERS.passthrough.parse(anthropicFile, { timezone: 'UTC' })).toThrow(/header mismatch/)

    const azureFile = new Uint8Array(readFileSync(join(process.cwd(), 'adapters/fixtures/csv/azure-cm/sample.csv')))
    expect(() => CSV_ADAPTERS.aws_cur_v2.parse(azureFile, { timezone: 'UTC' })).toThrow(/header mismatch/)
    expect(() => CSV_ADAPTERS.gcp_billing_export_csv.parse(azureFile, { timezone: 'UTC' })).toThrow(/header mismatch/)
    expect(() => CSV_ADAPTERS.litellm_spend_logs.parse(azureFile, { timezone: 'UTC' })).toThrow(/header mismatch/)
    expect(() => CSV_ADAPTERS.openrouter_activity.parse(anthropicFile, { timezone: 'UTC' })).toThrow(/header mismatch/)
  })

  it('every adapter parses its own sample fixture without throwing', () => {
    const dirs: Record<CsvAdapterId, string> = {
      anthropic_console_csv: 'anthropic-console',
      openai_usage_export: 'openai-usage',
      azure_cost_management_export: 'azure-cm',
      aws_cur_v2: 'aws-cur',
      gcp_billing_export_csv: 'gcp-billing',
      litellm_spend_logs: 'litellm-spend-logs',
      openrouter_activity: 'openrouter-activity',
      passthrough: 'passthrough',
    }
    for (const id of EXPECTED_IDS) {
      const file = new Uint8Array(readFileSync(join(process.cwd(), `adapters/fixtures/csv/${dirs[id]}/sample.csv`)))
      const { rows } = CSV_ADAPTERS[id].parse(file, { timezone: 'UTC' })
      expect(rows.length).toBeGreaterThan(0)
    }
  })

  it('no gateway adapter tokenises: nothing under adapters/csv imports a tokenizer (never a recount without the text)', () => {
    for (const f of ['litellm-spend-logs.ts', 'openrouter-activity.ts', '_csv.ts', 'types.ts', 'index.ts']) {
      const src = readFileSync(join(process.cwd(), 'adapters/csv', f), 'utf8')
      expect(src, f).not.toMatch(/from ['"][^'"]*(tiktoken|tokenizer|gpt-tokenizer|js-tiktoken)[^'"]*['"]/)
    }
  })
})
