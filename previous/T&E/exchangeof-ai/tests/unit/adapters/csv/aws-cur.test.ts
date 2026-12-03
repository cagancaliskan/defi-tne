import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { awsCurV2, HEADER } from '@/adapters/csv/aws-cur'
import { compareReload, naturalKey } from '@/domain/ingest'

const SAMPLE = join(process.cwd(), 'adapters/fixtures/csv/aws-cur/sample.csv')
const RESTATED = join(process.cwd(), 'adapters/fixtures/csv/aws-cur/restated.csv')

describe('adapters/csv/aws-cur', () => {
  it('maps Bedrock UsageType to a model id, and unresolved lines to null (never a guess)', () => {
    const file = new Uint8Array(readFileSync(SAMPLE))
    const { rows, header, warnings } = awsCurV2.parse(file, { timezone: 'UTC' })
    expect(header).toEqual([...HEADER])
    expect(rows).toHaveLength(3)
    for (const r of rows) {
      expect(r.provider).toBe('aws_bedrock')
      expect(r.billingClass).toBeNull()
      expect(r.unit).toBe('usd')
    }
    expect(rows[0].model).toBe('anthropic.claude-sonnet-5-20260722')
    expect(rows[1].model).toBe('anthropic.claude-sonnet-5-20260722')
    expect(rows[2].model).toBeNull() // "APN1-UnrecognisedMeter" has no ':'
    expect(warnings.some((w) => /could not resolve a Bedrock model/.test(w))).toBe(true)
    expect(warnings.some((w) => /reservation/.test(w))).toBe(true) // row 2: DiscountedUsage + ReservationARN
  })

  it('reproduces the file’s own UnblendedCost column exactly', () => {
    const file = new Uint8Array(readFileSync(SAMPLE))
    const { rows } = awsCurV2.parse(file, { timezone: 'UTC' })
    const total = rows.reduce((acc, r) => acc.plus(r.cost), rows[0].cost.minus(rows[0].cost))
    expect(total.toString()).toBe('559.94') // 144.64 + 412.80 + 2.50
  })

  it('restatement: same naturalKeys, changed cost — the idempotency contract without a version field', () => {
    const v1 = awsCurV2.parse(new Uint8Array(readFileSync(SAMPLE)), { timezone: 'UTC' }).rows
    const v2 = awsCurV2.parse(new Uint8Array(readFileSync(RESTATED)), { timezone: 'UTC' }).rows

    expect(v2.map(naturalKey).sort()).toEqual(v1.map(naturalKey).sort())

    const cmp = compareReload(v1, v2)
    expect(cmp.newRowCount).toBe(0) // no new rows — restatement is a cost change on the same key
    expect(cmp.costDelta.toString()).toBe('1.46') // 146.10 - 144.64
  })

  it('extracts the date-only part of an ISO-8601 UsageStartDate timestamp', () => {
    const file = new Uint8Array(readFileSync(SAMPLE))
    const { rows } = awsCurV2.parse(file, { timezone: 'UTC' })
    expect(rows.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.occurredOn))).toBe(true)
    expect(rows[0].occurredOn).toBe('2026-08-14')
  })

  it('header mismatch throws with the exact expected header', () => {
    const bad = new TextEncoder().encode('bill/BillingPeriodStartDate\n2026-08-01T00:00:00Z\n')
    expect(() => awsCurV2.parse(bad, { timezone: 'UTC' })).toThrow(/header mismatch/)
  })
})
