/* `pnpm te commitment load|dump` — the 16 §4.4 file (lib/actions/register/commitment-yaml.ts).
   The corpus's own example parses; the file never verifies itself; a dump loads back to the
   same record; anything outside the YAML subset is an error with a line number. */
import { describe, expect, it, vi } from 'vitest'

// No database in the unit config: commitment-core imports the query layer, whose client opens a
// pool at import. The functions exercised here never touch it.
vi.mock('@/lib/db/client', () => ({ db: {}, runtimeSql: () => ({}), migratorSql: () => ({}), loadClockOverride: async () => null }))

import { CommitmentTermsSchema, termsProblem } from '@/lib/actions/register/commitment-core'
import { commitmentFromYaml, commitmentToYaml, parseYaml, YamlError, type DumpableCommitment } from '@/lib/actions/register/commitment-yaml'

const CORPUS_EXAMPLE = `
# commitments/acme/anthropic-2026-enterprise.yaml
commitment_id: 9d1f0c6e-...        # stable, generated once
tenant: acme
source: anthropic-org-main
kind: spend_minimum                # prepaid_credit | spend_minimum |
                                   # reserved_throughput | guaranteed_capacity |
amount: 2400000.00
currency: USD
starts_on: 2026-04-01
ends_on:   2027-03-31
rollover: forfeit                  # forfeit | rollover | partial_rollover | unknown
model_locked: false
locked_models: null
min_draw_per_period: null
overage_rate_basis: list           # list | contracted | unknown
true_up_right: true
early_cancel_terms: "No termination for convenience. Sec 8.2."
termination_fee_usd: null          # unknown -> spread ceiling suppressed
source_document: s3://te-docs/acme/anthropic-orderform-2026-03-18.pdf
source_document_sha256: 4f2a...
clause_refs:
  ends_on:  {page: 1, quote: "Term: twelve (12) months from the Effective Date"}
  rollover: {page: 2, quote: "Unused Committed Spend shall not carry forward"}
data_quality: verified             # unverified until the customer confirms in writing
verified_by: "deniz@acme.example"
verified_at: 2026-09-15T14:20:00Z
`

describe('parseYaml', () => {
  it('reads the 16 §4.4 example: comments, flow maps with quoted colons, nulls, booleans, numbers as text', () => {
    const doc = parseYaml(CORPUS_EXAMPLE)
    expect(doc.amount).toBe('2400000.00')
    expect(doc.model_locked).toBe(false)
    expect(doc.locked_models).toBeNull()
    expect(doc.early_cancel_terms).toBe('No termination for convenience. Sec 8.2.')
    expect(doc.clause_refs).toEqual({
      ends_on: { page: '1', quote: 'Term: twelve (12) months from the Effective Date' },
      rollover: { page: '2', quote: 'Unused Committed Spend shall not carry forward' },
    })
    expect(doc.verified_at).toBe('2026-09-15T14:20:00Z')
  })

  it('reads block lists and flow lists', () => {
    expect(parseYaml('a:\n  - x\n  - {k: v}\nb: [1, "two, three"]')).toEqual({ a: ['x', { k: 'v' }], b: ['1', 'two, three'] })
  })

  it('refuses what is outside the subset, with the line', () => {
    expect(() => parseYaml('a: 1\n  b: 2')).toThrow(YamlError)
    expect(() => parseYaml('a: 1\na: 2')).toThrow(/line 2: duplicate key/)
    expect(() => parseYaml('a: &anchor x')).toThrow(/outside the supported subset/)
    expect(() => parseYaml('a: "unterminated')).toThrow(/unterminated/)
  })
})

describe('commitmentFromYaml', () => {
  it('maps the corpus file onto the terms record and never honours verification or a typed hash', () => {
    const loaded = commitmentFromYaml(parseYaml(CORPUS_EXAMPLE))
    expect(loaded.tenantSlug).toBe('acme')
    expect(loaded.source).toBe('anthropic-org-main')
    expect(loaded.commitmentId).toBeNull() // "9d1f0c6e-..." is not a uuid: a new record, not a guess at one
    expect(loaded.ignored.map((i) => i.field).sort()).toEqual(['data_quality', 'source_document', 'source_document_sha256', 'verified_at', 'verified_by'])
    expect(loaded.record).not.toHaveProperty('dataQuality')
    const terms = CommitmentTermsSchema.parse({ ...loaded.record, provider: 'anthropic', label: 'Acme Anthropic' })
    expect(terms.terminationFee).toBeNull()
    expect(terms.trueUpRight).toBe(true)
    // The example quotes ends_on but not amount: the same refusal the form gives.
    expect(termsProblem(terms)).toEqual({ code: 'clause_ref_required', field: 'amount' })
  })
})

describe('dump → load round trip', () => {
  const c: DumpableCommitment = {
    id: '00000000-0000-4000-8000-0000000000aa',
    tenantSlug: 'northwind',
    source: 'org-northwind',
    provider: 'azure_foundry',
    kind: 'reserved_throughput',
    label: 'Azure PTU: West Europe "gpt"',
    amount: '1656000.000000',
    currency: 'USD',
    startsOn: '2026-02-01',
    endsOn: '2027-01-31',
    rollover: 'unknown',
    modelLocked: true,
    lockedModels: ['gpt-5.6'],
    minDrawPerPeriod: null,
    overageRateBasis: 'contracted',
    trueUpRight: null,
    earlyCancelTerms: 'Line one\nline two',
    terminationFee: '12000.000000',
    exchangeable: true,
    exchangePolicyCliff: '2027-02-01',
    finalExchangeUsed: false,
    scopeChangeable: false,
    portable: null,
    parentCommitmentId: null,
    dedicatedHardware: false,
    promotional: false,
    economicStructure: 'prepaid',
    instrument: 'azure_ptu',
    region: 'westeurope',
    dataClass: 'D2',
    committedRate: '138.0000000000',
    committedRateUnit: 'per_ptu_month',
    committedRateCurrency: 'USD',
    clauseRefs: { amount: { page: 1, quote: 'USD 1,656,000' }, ends_on: { unknown: true } },
    stepChanges: [{ effectiveOn: '2026-10-01', factor: '1.4000', note: '+40% from October' }],
    sourceDocumentSha256: 'ab'.repeat(32),
    dataQuality: 'verified',
    verifiedAt: '2026-09-01T09:00:00.000Z',
  }

  it('every term survives, verification does not', () => {
    const loaded = commitmentFromYaml(parseYaml(commitmentToYaml(c)))
    const t = CommitmentTermsSchema.parse(loaded.record)
    expect(t.id).toBe(c.id)
    expect(t.label).toBe(c.label)
    expect(t.earlyCancelTerms).toBe('Line one\nline two')
    expect(t.lockedModels).toEqual(['gpt-5.6'])
    expect(t.trueUpRight).toBeNull()
    expect(t.scopeChangeable).toBe(false)
    expect(t.exchangePolicyCliff).toBe('2027-02-01')
    expect(t.committedRate).toBe('138.0000000000')
    expect(t.clauseRefs).toEqual({ amount: { page: 1, quote: 'USD 1,656,000', unknown: false }, ends_on: { page: null, quote: null, unknown: true } })
    expect(t.stepChanges).toEqual([{ effectiveOn: '2026-10-01', factor: '1.4000', note: '+40% from October' }])
    expect(termsProblem(t)).toBeNull()
    expect(loaded.ignored.map((i) => i.field).sort()).toEqual(['data_quality', 'source_document_sha256', 'verified_at'])
  })
})
