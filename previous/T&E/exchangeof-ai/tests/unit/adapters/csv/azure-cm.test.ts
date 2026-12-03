import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MAX_RECORD_SIZE } from '@/adapters/csv/_csv'
import { azureCostManagementExport, guessModel, HEADER } from '@/adapters/csv/azure-cm'
import { ZERO } from '@/domain/decimal'
import { CanonicalRowSchema, MAX_MODEL_LENGTH, MAX_REF_LENGTH, naturalKey } from '@/domain/ingest'

const FIXTURE = join(process.cwd(), 'adapters/fixtures/csv/azure-cm/sample.csv')

describe('adapters/csv/azure-cm', () => {
  it('maps every row to billing_class: null, unit: usd — the unclassified-cost-line convention', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const { rows, header, warnings } = azureCostManagementExport.parse(file, { timezone: 'UTC' })
    expect(header).toEqual([...HEADER])
    expect(rows).toHaveLength(3)
    for (const r of rows) {
      expect(r.billingClass).toBeNull()
      expect(r.unit).toBe('usd')
      expect(r.provider).toBe('azure_foundry')
    }
    // reproduces the file's own cost column exactly
    const total = rows.reduce((acc, r) => acc.plus(r.cost), ZERO)
    expect(total.toString()).toBe('884.04') // 412.80 + 412.80 + 58.44

    // reservation/PTU lines flagged (rows 1-2: MeterSubCategory "Provisioned Throughput")
    expect(warnings.some((w) => /reservation/.test(w) && /2/.test(w))).toBe(true)
    // PAYG token meter's model resolved from "<model> Tokens"
    const payg = rows.find((r) => r.model !== null)
    expect(payg?.model).toBe('gpt-4o')
    // the two PTU rows could not resolve a model — flagged, not guessed
    expect(warnings.some((w) => /could not resolve a model/.test(w))).toBe(true)
  })

  it('falls back to ResourceGroupName when ResourceId is empty', () => {
    const noResourceId = new TextEncoder().encode(
      `${HEADER.join(',')}\n2026-08-14,sub-1,rg-fallback,,Azure OpenAI,Pay-As-You-Go,gpt-4o Tokens,Count,100,1.00,USD\n`,
    )
    const { rows } = azureCostManagementExport.parse(noResourceId, { timezone: 'UTC' })
    expect(rows[0].projectRef).toBe('rg-fallback')
  })

  it('flags mixed currencies within one file (check 3)', () => {
    const mixed = new TextEncoder().encode(
      [
        HEADER.join(','),
        '2026-08-14,sub-1,rg-1,res-1,Azure OpenAI,Pay-As-You-Go,gpt-4o Tokens,Count,100,1.00,USD',
        '2026-08-14,sub-1,rg-1,res-1,Azure OpenAI,Pay-As-You-Go,gpt-4o Tokens,Count,100,1.00,EUR',
      ].join('\n') + '\n',
    )
    const { warnings } = azureCostManagementExport.parse(mixed, { timezone: 'UTC' })
    expect(warnings.some((w) => /mixed currencies/.test(w))).toBe(true)
  })

  it('is idempotent: re-parsing the same file twice yields identical naturalKeys', () => {
    const file = new Uint8Array(readFileSync(FIXTURE))
    const first = azureCostManagementExport.parse(file, { timezone: 'UTC' }).rows.map(naturalKey).sort()
    const second = azureCostManagementExport.parse(file, { timezone: 'UTC' }).rows.map(naturalKey).sort()
    expect(second).toEqual(first)
  })

  it('header mismatch throws with the exact expected header', () => {
    const bad = new TextEncoder().encode('Date,SubscriptionId\n2026-08-14,sub-1\n')
    expect(() => azureCostManagementExport.parse(bad, { timezone: 'UTC' })).toThrow(/header mismatch/)
  })
})

/* SECURITY-R1 SEC-038 — the model guess is linear, and one record cannot be huge. The old
   `/^(.*?)\s+Tokens$/i` took 15.7 s on 160 000 characters of whitespace. */
describe('adapters/csv/azure-cm — SEC-038', () => {
  const REGEX = (name: string): string | null => {
    const m = /^(.*?)\s+Tokens$/i.exec(name.trim())
    return m ? m[1] : null
  }

  it('answers exactly what the old regex answered on ordinary and edge names', () => {
    const names = [
      'gpt-4o Tokens', 'gpt-4o  tokens', 'gpt-4o\tTOKENS', 'Tokens', ' Tokens', 'xTokens', 'a b  tokens',
      'gpt-4o Tokens Tokens', 'Provisioned Throughput Unit', '', '   ', 'o1 Tokens', 'a\nb Tokens', 'tokens tokens',
    ]
    for (const n of names) expect(guessModel(n), JSON.stringify(n)).toBe(REGEX(n))
  })

  it('stays linear on a megabyte of whitespace (under 50 ms)', () => {
    const hostile = 'a' + ' '.repeat(1_000_000) + 'b'
    // Wall clock through performance.now, the one timer a unit test may read.
    const started = performance.now()
    expect(guessModel(hostile)).toBeNull()
    expect(guessModel('a' + ' '.repeat(1_000_000) + 'Tokens')).toBe('a')
    expect(performance.now() - started).toBeLessThan(50)
  })

  it('refuses a record over 64 KiB at parse, as a parse error rather than a stall', () => {
    const cell = 'x'.repeat(MAX_RECORD_SIZE + 1)
    const file = new TextEncoder().encode(`${HEADER.join(',')}\n2026-08-14,sub-1,rg-1,res-1,Azure OpenAI,Pay-As-You-Go,"${cell}",Count,100,1.00,USD\n`)
    expect(() => azureCostManagementExport.parse(file, { timezone: 'UTC' })).toThrow(/max_record_size|MAX_RECORD_SIZE|record/i)
  })

  it('caps the free-text identity columns in the canonical schema', () => {
    const base = { occurred_on: '2026-08-14', provider: 'azure_foundry', account_ref: 'sub-1', project_ref: null, model: null, billing_class: null, quantity: '1', unit: 'usd', cost: '1', currency: 'USD' }
    expect(CanonicalRowSchema.safeParse(base).success).toBe(true)
    expect(CanonicalRowSchema.safeParse({ ...base, account_ref: 'a'.repeat(MAX_REF_LENGTH) }).success).toBe(true)
    expect(CanonicalRowSchema.safeParse({ ...base, account_ref: 'a'.repeat(MAX_REF_LENGTH + 1) }).success).toBe(false)
    expect(CanonicalRowSchema.safeParse({ ...base, project_ref: 'p'.repeat(MAX_REF_LENGTH + 1) }).success).toBe(false)
    expect(CanonicalRowSchema.safeParse({ ...base, model: 'm'.repeat(MAX_MODEL_LENGTH + 1) }).success).toBe(false)
  })
})
