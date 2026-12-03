/* The one ingest path's pure parts (lib/actions/register/ingest.ts) and the CSV front door's
   gate (16 §5.2–§5.3): the adapter is chosen, the header is check 1, the load is idempotent
   by construction of its key, and a TRY cost carries a dated USD reference. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))

import { CSV_ADAPTERS } from '@/adapters/csv'
import { dec } from '@/domain/decimal'
import { naturalKey, validate } from '@/domain/ingest'
import { CSV_ADAPTER_HEADERS, CSV_ADAPTER_IDS } from '@/lib/actions/register/csv-adapters'
import { attributeLine, canonicalSha256, groupByMonth, monthOf, toRaw, usdRef, type AttributionRuleRow, type IngestLine } from '@/lib/actions/register/ingest'

const ROOT = join(__dirname, '..', '..', '..')
const fixture = (dir: string, file = 'sample.csv') => new Uint8Array(readFileSync(join(ROOT, 'adapters', 'fixtures', 'csv', dir, file)))

const FIXTURE_DIR: Record<string, string> = {
  anthropic_console_csv: 'anthropic-console',
  openai_usage_export: 'openai-usage',
  azure_cost_management_export: 'azure-cm',
  aws_cur_v2: 'aws-cur',
  gcp_billing_export_csv: 'gcp-billing',
  litellm_spend_logs: 'litellm-spend-logs',
  openrouter_activity: 'openrouter-activity',
  passthrough: 'passthrough',
}

function line(over: Partial<IngestLine> = {}): IngestLine {
  return {
    occurredOn: '2026-08-03',
    provider: 'anthropic',
    accountRef: 'org-1',
    projectRef: 'search',
    model: 'claude-sonnet-4-5',
    billingClass: 'input_uncached',
    quantity: dec('1000'),
    unit: 'token',
    cost: dec('0.003'),
    currency: 'USD',
    sourceLineId: 'l-1',
    statementVersion: 1,
    ...over,
  } as IngestLine
}

describe('the CSV adapters the upload form offers', () => {
  it('are exactly the six 16 §5.2 names plus the two gateways (row 8), each with the header check 1 compares', () => {
    expect([...CSV_ADAPTER_IDS].sort()).toEqual(Object.keys(CSV_ADAPTERS).sort())
    for (const id of CSV_ADAPTER_IDS) expect(CSV_ADAPTER_HEADERS[id].length, id).toBeGreaterThan(0)
  })

  it('every fixture parses with its own adapter and passes check 1 against the declared header', () => {
    for (const id of CSV_ADAPTER_IDS) {
      const parsed = CSV_ADAPTERS[id].parse(fixture(FIXTURE_DIR[id]), { timezone: 'UTC' })
      expect(parsed.rows.length, id).toBeGreaterThan(0)
      const report = validate(parsed.rows.map((r) => toRaw({ ...r, sourceLineId: naturalKey(r), statementVersion: 1 } as IngestLine)), { name: id, header: CSV_ADAPTER_HEADERS[id], timezone: 'UTC' }, {
        today: '2026-09-14',
        header: CSV_ADAPTER_HEADERS[id],
        pricePoints: new Set(parsed.rows.map((r) => r.model).filter((m): m is string => !!m)),
      })
      expect(report.checks.find((c) => c.n === 1)?.passed, id).toBe(true)
      expect(report.checks.map((c) => c.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    }
  })

  it('the wrong adapter is refused, never guessed (16 §5.2 "no sniffing")', () => {
    expect(() => CSV_ADAPTERS.openai_usage_export.parse(fixture('anthropic-console'), { timezone: 'UTC' })).toThrow()
  })

  it('a header that is not the adapter’s fails check 1 as a hard check', () => {
    const report = validate([], { name: 'passthrough', header: CSV_ADAPTER_HEADERS.passthrough, timezone: 'UTC' }, { today: '2026-09-14', header: ['date', 'cost'], pricePoints: new Set() })
    const one = report.checks.find((c) => c.n === 1)
    expect(one).toMatchObject({ level: 'hard', passed: false })
    expect(report.blocked).toBe(true)
  })

  it('a stated invoice more than 2% away blocks at check 10; within 0.5% passes', () => {
    const rows = [toRaw(line({ cost: dec('100.00') }))]
    const schema = { name: 'passthrough', header: CSV_ADAPTER_HEADERS.passthrough, timezone: 'UTC' }
    const ctx = { today: '2026-09-14', header: CSV_ADAPTER_HEADERS.passthrough, pricePoints: new Set(['claude-sonnet-4-5']) }
    const pass = validate(rows, schema, { ...ctx, statedInvoice: { total: dec('100.20'), currency: 'USD' } }).checks.find((c) => c.n === 10)
    const block = validate(rows, schema, { ...ctx, statedInvoice: { total: dec('103.00'), currency: 'USD' } }).checks.find((c) => c.n === 10)
    expect(pass?.passed).toBe(true)
    expect(block?.passed).toBe(false)
  })
})

describe('ingest helpers', () => {
  it('groups by calendar month, months in order (check 10 is monthly)', () => {
    const g = groupByMonth([line({ occurredOn: '2026-08-31' }), line({ occurredOn: '2026-07-01' }), line({ occurredOn: '2026-08-01' })])
    expect(g.map(([m, ls]) => [m, ls.length])).toEqual([['2026-07', 1], ['2026-08', 2]])
    expect(monthOf('2026-02-28')).toBe('2026-02')
  })

  it('the canonical hash is order-independent and moves with a cost change (the replay contract)', () => {
    const a = line({ sourceLineId: 'a' })
    const b = line({ sourceLineId: 'b', model: 'claude-haiku-4-5' })
    expect(canonicalSha256([a, b])).toBe(canonicalSha256([b, a]))
    expect(canonicalSha256([a, b])).not.toBe(canonicalSha256([a, { ...b, cost: dec('0.004') }]))
  })

  it('attribution takes the first rule whose every key matches, in seq order', () => {
    const rules: AttributionRuleRow[] = [
      { seq: 1, match: { project_ref: 'search', model: 'claude-opus-4' }, team: 'Research', workloadKey: null, workloadTeam: null },
      { seq: 2, match: { project_ref: 'search' }, team: null, workloadKey: 'search-api', workloadTeam: 'Search' },
      { seq: 3, match: {}, team: 'Everything', workloadKey: null, workloadTeam: null },
    ]
    expect(attributeLine(line(), rules)).toEqual({ team: 'Search', workload: 'search-api' })
    expect(attributeLine(line({ projectRef: 'other' }), rules)).toEqual({ team: null, workload: null })
  })

  it('a TRY cost gets a USD reference from the nearest PRIOR fx row, and says which row (05 §6)', () => {
    const fx = [
      { rateDate: '2026-08-01', rate: dec('41.5'), id: 'fx-1' },
      { rateDate: '2026-08-03', rate: dec('42'), id: 'fx-3' },
      { rateDate: '2026-08-05', rate: dec('43'), id: 'fx-5' },
    ]
    expect(usdRef(dec('4200'), 'TRY', '2026-08-04', fx)).toEqual({ usd: dec('100'), fxRateId: 'fx-3' })
    expect(usdRef(dec('10'), 'USD', '2026-08-04', fx)).toEqual({ usd: dec('10'), fxRateId: null })
    expect(usdRef(dec('10'), 'TRY', '2026-07-01', fx)).toEqual({ usd: null, fxRateId: null })
    expect(usdRef(dec('10'), 'EUR', '2026-08-04', fx)).toEqual({ usd: null, fxRateId: null })
  })
})
