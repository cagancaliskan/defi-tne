/* The terms record (lib/actions/register/commitment-core.ts) — 16 §4.4's intake ritual as
   rules: every term carries its clause or is UNKNOWN, the two forecast-sensitive terms must
   be quoted, a rate is a triplet or nothing, and the form and the CLI share one schema. */
import { describe, expect, it, vi } from 'vitest'

// No database in the unit config: commitment-core imports the query layer, whose client opens a
// pool at import. The functions exercised here never touch it.
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))

import {
  CLAUSE_FIELDS,
  CommitmentTermsSchema,
  QUOTE_REQUIRED,
  clauseRefsFromForm,
  stepChangesFromText,
  termsProblem,
} from '@/lib/actions/register/commitment-core'

const base = {
  provider: 'anthropic',
  kind: 'spend_minimum',
  label: 'Anthropic minimum',
  amount: '300000.00',
  currency: 'USD',
  startsOn: '2026-04-01',
  endsOn: '2027-03-31',
  rollover: 'forfeit',
  clauseRefs: {
    amount: { page: 1, quote: 'Committed Spend: USD 300,000.', unknown: false },
    ends_on: { page: 1, quote: 'Term: twelve (12) months', unknown: false },
  },
}

describe('CommitmentTermsSchema', () => {
  it('accepts the corpus example and turns form strings into typed terms', () => {
    const r = CommitmentTermsSchema.parse({ ...base, trueUpRight: 'yes', portable: 'unknown', exchangeable: 'on', terminationFee: '' })
    expect(r.trueUpRight).toBe(true)
    expect(r.portable).toBeNull()
    expect(r.exchangeable).toBe(true)
    expect(r.terminationFee).toBeNull()
    expect(r.amount).toBe('300000.00')
    expect(typeof r.amount).toBe('string')
  })

  it('refuses a model lock with no model named', () => {
    const r = CommitmentTermsSchema.safeParse({ ...base, modelLocked: 'on', lockedModels: '' })
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error.issues[0].path).toEqual(['lockedModels'])
  })

  it('an attested rate is rate + unit + currency together, or none of them (ADR-14)', () => {
    expect(CommitmentTermsSchema.safeParse({ ...base, committedRate: '138.00' }).success).toBe(false)
    expect(CommitmentTermsSchema.safeParse({ ...base, committedRate: '138.00', committedRateUnit: 'per_ptu_month', committedRateCurrency: 'USD' }).success).toBe(true)
  })

  it('an amount is a decimal string, never a float with an exponent', () => {
    expect(CommitmentTermsSchema.safeParse({ ...base, amount: '3e5' }).success).toBe(false)
  })

  it('a commitment cannot be its own umbrella', () => {
    const id = '00000000-0000-4000-8000-000000000001'
    expect(CommitmentTermsSchema.safeParse({ ...base, id, parentCommitmentId: id }).success).toBe(false)
  })
})

describe('termsProblem — the refusals that are rules (16 §4.4)', () => {
  it('amount and ends_on are the quote-required terms', () => {
    expect([...QUOTE_REQUIRED]).toEqual(['amount', 'ends_on'])
  })

  it('an unquoted end date is refused as clause_ref_required, naming the field', () => {
    const t = CommitmentTermsSchema.parse({ ...base, clauseRefs: { amount: base.clauseRefs.amount } })
    expect(termsProblem(t)).toEqual({ code: 'clause_ref_required', field: 'ends_on' })
  })

  it('"unknown, not a guess" satisfies the rule', () => {
    const t = CommitmentTermsSchema.parse({ ...base, clauseRefs: { amount: base.clauseRefs.amount, ends_on: { page: null, quote: null, unknown: true } } })
    expect(termsProblem(t)).toBeNull()
  })

  it('a term that ends before it starts is term_invalid', () => {
    const t = CommitmentTermsSchema.parse({ ...base, endsOn: '2026-03-31' })
    expect(termsProblem(t)).toEqual({ code: 'term_invalid' })
  })

  it('SEC2-007: an instrument is the provider’s, or none — another provider’s is refused', () => {
    expect(termsProblem(CommitmentTermsSchema.parse({ ...base, instrument: 'anthropic_pt' }))).toBeNull()
    expect(termsProblem(CommitmentTermsSchema.parse({ ...base, instrument: '' }))).toBeNull()
    expect(termsProblem(CommitmentTermsSchema.parse({ ...base, instrument: 'openai_gc' }))).toEqual({ code: 'instrument_provider_mismatch' })
    // A provider with no capacity instrument carries none.
    expect(termsProblem(CommitmentTermsSchema.parse({ ...base, provider: 'mistral', instrument: 'anthropic_pt' }))).toEqual({ code: 'instrument_provider_mismatch' })
    expect(termsProblem(CommitmentTermsSchema.parse({ ...base, provider: 'mistral' }))).toBeNull()
  })
})

describe('form helpers', () => {
  it('every citable term of the one list is a clause field (domain/register/terms.ts)', async () => {
    const { CITABLE_TERMS } = await import('@/domain/register/terms')
    for (const k of CITABLE_TERMS) expect(CLAUSE_FIELDS as readonly string[], k).toContain(k)
  })

  it('collects clause.<field>.{page,quote,unknown} for the known fields only', () => {
    const f = new FormData()
    f.set('clause.ends_on.page', '2')
    f.set('clause.ends_on.quote', 'Term: one year')
    f.set('clause.rollover.unknown', 'on')
    f.set('clause.not_a_field.quote', 'ignored')
    const refs = clauseRefsFromForm(f)
    expect(refs).toEqual({ ends_on: { page: 2, quote: 'Term: one year', unknown: false }, rollover: { page: null, quote: null, unknown: true } })
    expect(CLAUSE_FIELDS).toContain('committed_rate')
    // B1-C0: region and data class are cited like every other term (VERIFIABLE_TERMS).
    expect(CLAUSE_FIELDS).toEqual(expect.arrayContaining(['region', 'data_class']))
  })

  it('parses one step change per line: "2026-10-01 1.40 +40% from October" (16 §6.2 weakness 5)', () => {
    expect(stepChangesFromText('2026-10-01 1.40 +40% from October\n\n2027-01-01 0.90')).toEqual([
      { effectiveOn: '2026-10-01', factor: '1.40', note: '+40% from October' },
      { effectiveOn: '2027-01-01', factor: '0.90', note: null },
    ])
  })
})
