/* SECURITY-R1 SEC-024 (a committed rate is a price above zero) and SEC-061 (an upload is what
   its bytes say, and a stored file is named by its exact key). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), authSql: () => ({}), loadClockOverride: async () => null }))

import { CommitmentTermsSchema, isPositiveDecimal, sniffOrderForm, termsProblem } from '@/lib/actions/register/commitment-core'
import { Refused } from '@/lib/actions/register/guard'
import { isRegisterRefusalCode } from '@/components/register/refusals'
import { isOwnUsageCsvKey } from '@/lib/actions/register/storage-key'

const base = {
  provider: 'azure_foundry',
  kind: 'reserved_throughput',
  label: 'Azure PTU',
  amount: '300000.00',
  currency: 'USD',
  startsOn: '2026-04-01',
  endsOn: '2027-03-31',
  rollover: 'forfeit',
  committedRateUnit: 'per_ptu_month',
  committedRateCurrency: 'USD',
  clauseRefs: {
    amount: { page: 1, quote: 'Committed Spend: USD 300,000.', unknown: false },
    ends_on: { page: 1, quote: 'Term: twelve (12) months', unknown: false },
  },
}

describe('SEC-024: a committed rate is greater than zero', () => {
  it.each(['0', '0.0000000000', '-1', '-0.5', '00.00'])('refuses %s at save (and so at `pnpm te commitment load`)', (rate) => {
    // Every one of these is a well-formed decimal: the schema lets it through, the rule refuses it.
    const t = CommitmentTermsSchema.parse({ ...base, committedRate: rate })
    expect(termsProblem(t)).toEqual({ code: 'committed_rate_not_positive' })
  })

  it.each(['138.0000000000', '0.0000000001', '3.2', '1'])('accepts %s', (rate) => {
    const t = CommitmentTermsSchema.parse({ ...base, committedRate: rate })
    expect(termsProblem(t)).toBeNull()
  })

  it('a commitment with no rate at all is not a refusal', () => {
    const t = CommitmentTermsSchema.parse({ ...base, committedRateUnit: '', committedRateCurrency: '' })
    expect(t.committedRate).toBeNull()
    expect(termsProblem(t)).toBeNull()
  })

  it('reads the sign and the digits without a number type', () => {
    expect(isPositiveDecimal('12')).toBe(true)
    expect(isPositiveDecimal('-12')).toBe(false)
    expect(isPositiveDecimal('0.000')).toBe(false)
  })

  it('the verify path refuses a stored non-positive rate before anything else about the rate', () => {
    // The facts and their order live with verify mode's (lib/queries/register/terms-check.ts
    // `standingFactsIn` / `verifyRefusalOf`), so the page and the action cannot disagree.
    const facts = readFileSync(join(process.cwd(), 'lib/queries/register/terms-check.ts'), 'utf8')
    expect(facts).toMatch(/\(c\.committed_rate is not null and c\.committed_rate <= 0\) as rate_not_positive/)
    expect(facts.indexOf("return 'committed_rate_not_positive'")).toBeGreaterThan(-1)
    expect(facts.indexOf("return 'committed_rate_not_positive'")).toBeLessThan(facts.indexOf("return 'attested_rate_implausible'"))
    const src = readFileSync(join(process.cwd(), 'lib/actions/register/commitments.ts'), 'utf8')
    expect(src.indexOf("throw new Refused('committed_rate_not_positive')")).toBeGreaterThan(-1)
    expect(src.indexOf("throw new Refused('committed_rate_not_positive')")).toBeLessThan(src.indexOf("throw new Refused('attested_rate_implausible')"))
  })

  it('is a refusal with its own code, and the Register catalogue knows it', () => {
    expect(isRegisterRefusalCode('committed_rate_not_positive')).toBe(true)
    expect(new Refused('committed_rate_not_positive').code).toBe('committed_rate_not_positive')
  })
})

describe('SEC-061: the order form is a PDF by its own bytes', () => {
  const enc = (s: string) => new TextEncoder().encode(s)
  it('accepts a %PDF- header, whatever the browser claimed', () => {
    expect(sniffOrderForm(enc('%PDF-1.7\n%âãÏÓ\n1 0 obj'))).toBe('application/pdf')
  })
  it('refuses anything else, including a PDF header that is not at the start', () => {
    for (const s of ['<html><script>', 'GIF89a', 'PK\u0003\u0004', ' %PDF-1.7', '%PDF', '']) expect(sniffOrderForm(enc(s))).toBeNull()
  })
  it('order_form_not_pdf is a code the Register catalogue knows', () => {
    expect(isRegisterRefusalCode('order_form_not_pdf')).toBe(true)
  })
})

describe('SEC-061: a usage CSV is loaded by its exact key only', () => {
  const tenant = '22222222-2222-4222-8222-222222222222'
  const sha = 'a'.repeat(64)
  it('accepts tenant/<own id>/usage-csv/<sha256>', () => {
    expect(isOwnUsageCsvKey(`tenant/${tenant}/usage-csv/${sha}`, tenant)).toBe(true)
  })
  it.each([
    `tenant/${tenant}/usage-csv/${sha}/../../other`,
    `tenant/${tenant}/usage-csv/../order-forms/${sha}`,
    `tenant/${tenant}/usage-csv/${'A'.repeat(64)}`,
    `tenant/${tenant}/usage-csv/${sha}x`,
    `tenant/33333333-3333-4333-8333-333333333333/usage-csv/${sha}`,
    `tenant/${tenant}/usage-csv/`,
    '',
  ])('refuses %s', (key) => {
    expect(isOwnUsageCsvKey(key, tenant)).toBe(false)
  })
  it('refuses a missing key', () => {
    expect(isOwnUsageCsvKey(undefined, tenant)).toBe(false)
    expect(isOwnUsageCsvKey(null, tenant)).toBe(false)
  })
})
