/* The mock decision rules, and the property the whole package rests on: an outcome is a
   function of its input, not of a random draw. Every trigger string named in
   `docs/design/mocks.md` has a line here. */
import { describe, expect, it } from 'vitest'
import {
  ATTESTATION_FAIL_TRIGGER, KYB_FAIL_TRIGGER, LIVENESS_FAIL_TRIGGER, MOCK_ADAPTERS, MOCK_PROVIDERS,
  READ_ONLY_SCOPES, SANCTIONS_HIT_TRIGGER, SANCTIONS_NEAR_TRIGGER, addDaysToIsoDate, addDaysToIsoZ,
  attestationResult, bankAccountInOwnName, classifySecret, defaultStrength,
  holdIsActive, invoiceNumber, isFreeMailDomain, kybClears, kybFindings, livenessPasses, matchScore,
  normaliseZ, parseSecretName, payoutRefusedForDeadline, screenSubjects, secretNameFor, secretPrefix,
  type SanctionsEntry,
} from '@/adapters/mock/rules'

const NOW = '2026-09-14T09:00:00.000Z'

describe('secret classification (Invariant 1 and 16; 16 §10.3)', () => {
  it('refuses a write-capable key', () => {
    const r = classifySecret('anthropic', 'sk-write-abc123456789')
    expect(r.writeCapable).toBe(true)
    expect(r.requestPathKey).toBe(false)
  })

  it('refuses a request-path (inference) key for both providers that have one', () => {
    expect(classifySecret('anthropic', 'sk-ant-api03-XXXXXXXXXXXX').requestPathKey).toBe(true)
    expect(classifySecret('openai', 'sk-proj-XXXXXXXXXXXX').requestPathKey).toBe(true)
  })

  it('grants exactly the PRD §2.2.1 read-only scopes otherwise, per provider', () => {
    for (const provider of MOCK_PROVIDERS) {
      const r = classifySecret(provider, 'sk-ant-admin-01-fixture')
      expect(r.writeCapable).toBe(false)
      expect(r.requestPathKey).toBe(false)
      expect(r.scopes).toEqual([...READ_ONLY_SCOPES[provider]])
    }
  })

  it('never grants a scope the read_only_scopes CHECK would refuse', () => {
    const refused = ['write', 'admin', 'billing.write', 'iam.write', '*']
    for (const provider of MOCK_PROVIDERS) {
      const scopes = classifySecret(provider, 'sk-ant-admin-01-fixture').scopes
      expect(scopes.filter((s) => refused.includes(s))).toEqual([])
    }
  })

  it('keeps the prefix and nothing else', () => {
    expect(secretPrefix('sk-ant-api03-SECRETSECRET')).toBe('sk-ant-api03-')
    expect(secretPrefix('sk-proj-SECRETSECRET')).toBe('sk-proj-')
    expect(secretPrefix('sk-ant-api03-SECRETSECRET')).not.toContain('SECRET')
  })

  it('is deterministic: the same value classifies the same way twice', () => {
    expect(classifySecret('openai', 'sk-write-x1234')).toEqual(classifySecret('openai', 'sk-write-x1234'))
  })
})

describe('the secret-name convention', () => {
  it('round-trips', () => {
    const name = secretNameFor('northwind', MOCK_ADAPTERS.azure_foundry)
    expect(name).toBe('te/northwind/azure_cm_export')
    expect(parseSecretName(name)).toEqual({ tenantSlug: 'northwind', adapter: 'azure_cm_export', attempt: null })
  })

  it('refuses anything else', () => {
    expect(parseSecretName('northwind/azure_cm_export')).toBeNull()
    expect(parseSecretName('te//azure_cm_export')).toBeNull()
    expect(parseSecretName('te/Northwind/azure_cm_export')).toBeNull()
    expect(parseSecretName('te/northwind/azure_cm_export/not-a-uuid')).toBeNull()
    expect(parseSecretName('te/northwind/azure_cm_export/1b4e28ba-2fa1-11d2-883f-0016d3cca427/x')).toBeNull()
  })

  /* SECURITY-R1 SEC-047: every connect attempt is its own vault entry, so two tenants that alias
     one fixture slug (harbourline → seller-04) never share one, and a refused rotation cannot
     touch the live credential. */
  it('names each connect attempt apart, and still parses the tenant and adapter from it', () => {
    const a = '1b4e28ba-2fa1-11d2-883f-0016d3cca427'
    const b = '6fa459ea-ee8a-3ca4-894e-db77e160355e'
    const first = secretNameFor('seller-04', MOCK_ADAPTERS.azure_foundry, a)
    const second = secretNameFor('seller-04', MOCK_ADAPTERS.azure_foundry, b)
    expect(first).toBe(`te/seller-04/azure_cm_export/${a}`)
    expect(first).not.toBe(second)
    expect(parseSecretName(first)).toEqual({ tenantSlug: 'seller-04', adapter: 'azure_cm_export', attempt: a })
  })
})

describe('KYB (08 §2.1, §6)', () => {
  it(`fails on ${KYB_FAIL_TRIGGER} and clears otherwise`, () => {
    expect(kybClears('Northwind Systems Inc')).toBe(true)
    expect(kybClears('FAIL-KYB Holdings Ltd')).toBe(false)
    expect(kybFindings('FAIL-KYB Holdings Ltd', 'T2')).toContain('registry_record_not_found')
  })

  it('adds the tier findings the compliance queue dispositions', () => {
    expect(kybFindings('Northwind Systems Inc', 'T1')).toEqual([])
    expect(kybFindings('Northwind Systems Inc', 'T2')).toEqual(['ubo_register_checked'])
    expect(kybFindings('Northwind Systems Inc', 'T3')).toEqual(['ubo_register_checked', 'adverse_media_screened'])
  })

  it('flags a payout account that is not in the entity name (08 §6)', () => {
    expect(bankAccountInOwnName('Northwind Systems Inc', 'NORTHWIND SYSTEMS INC.')).toBe(true)
    expect(bankAccountInOwnName('Northwind Systems Inc', 'Northwind Treasury Services')).toBe(false)
    expect(bankAccountInOwnName('Northwind Systems Inc', undefined)).toBe(true)
  })
})

describe('sanctions (08 §5)', () => {
  const entries: SanctionsEntry[] = [
    { list: 'OFAC', entryName: 'SANCTIONED HOLDINGS LLC', country: 'RU', listVersion: '2026-09-01' },
    { list: 'OFAC', entryName: 'SANCTION-NEAR INDUSTRIES', country: 'AE', listVersion: '2026-09-01' },
  ]

  it(`hits on ${SANCTIONS_HIT_TRIGGER}, near-misses on ${SANCTIONS_NEAR_TRIGGER}, clears otherwise`, () => {
    const out = screenSubjects(
      [
        { name: 'SANCTIONED HOLDINGS LLC', country: 'RU' },
        { name: 'SANCTION-NEAR INDUSTRIES', country: 'AE' },
        { name: 'Northwind Systems Inc', country: 'US' },
      ],
      entries,
      NOW,
    )
    expect(out.hits.map((h) => h.result)).toEqual(['hit', 'near_miss'])
    expect(out.listVersion).toBe('2026-09-01')
    expect(out.screenedAt).toBe(NOW)
  })

  it('scores a hit at 1.0000 and a near miss inside the review band, deterministically', () => {
    expect(matchScore('SANCTIONED HOLDINGS LLC', 'SANCTIONED HOLDINGS LLC', 'hit').toString()).toBe('1')
    const a = matchScore('SANCTION-NEAR INDUSTRIES', 'SANCTION-NEAR INDUSTRIES', 'near_miss')
    const b = matchScore('SANCTION-NEAR INDUSTRIES', 'SANCTION-NEAR INDUSTRIES', 'near_miss')
    expect(a.toString()).toBe(b.toString())
    expect(a.lessThanOrEqualTo('0.94')).toBe(true)
    expect(a.greaterThanOrEqualTo('0.72')).toBe(true)
  })

  it('is deterministic across two identical screens', () => {
    const subjects = [{ name: 'SANCTIONED HOLDINGS LLC', country: 'RU' }]
    expect(JSON.stringify(screenSubjects(subjects, entries, NOW))).toBe(JSON.stringify(screenSubjects(subjects, entries, NOW)))
  })
})

describe('domain proof and liveness', () => {
  it('no longer exports the unbound te-verify challenge (the one scheme is domain/identity/domain-proof.ts)', async () => {
    expect('domainChallengeRecord' in (await import('@/adapters/mock/rules'))).toBe(false)
  })

  it('refuses free mail', () => {
    expect(isFreeMailDomain('gmail.com')).toBe(true)
    expect(isFreeMailDomain('northwind.example')).toBe(false)
  })

  it(`fails liveness on ${LIVENESS_FAIL_TRIGGER}`, () => {
    expect(livenessPasses('Dilek Yıldız')).toBe(true)
    expect(livenessPasses('FAIL-LIVENESS Tester')).toBe(false)
  })
})

describe('attestation (08 §2.2, §2.5)', () => {
  it('is weak for the two instruments with no read-only surface until a probe receipt exists', () => {
    expect(defaultStrength('openai_gc', false)).toBe('weak')
    expect(defaultStrength('anthropic_pt', false)).toBe('weak')
    expect(defaultStrength('openai_gc', true)).toBe('strong')
    expect(defaultStrength('azure_ptu', false)).toBe('strong')
  })

  it(`fails on ${ATTESTATION_FAIL_TRIGGER}, on a non-active status, and past fail_after`, () => {
    expect(attestationResult({ commitmentRef: 'cmt-1', failAfter: null, nowIso: NOW, status: 'active' })).toBe('ok')
    expect(attestationResult({ commitmentRef: 'cmt-FAIL-ATTEST', failAfter: null, nowIso: NOW, status: 'active' })).toBe('fail')
    expect(attestationResult({ commitmentRef: 'cmt-1', failAfter: null, nowIso: NOW, status: 'exhausted' })).toBe('fail')
    expect(attestationResult({ commitmentRef: 'cmt-1', failAfter: '2026-09-20T00:00:00.000Z', nowIso: NOW, status: 'active' })).toBe('ok')
    expect(attestationResult({ commitmentRef: 'cmt-1', failAfter: '2026-09-10T00:00:00.000Z', nowIso: NOW, status: 'active' })).toBe('fail')
  })
})

describe('payout deadline and holds (Invariant 2; 08 §6)', () => {
  it('refuses a payout past the deadline and allows it before', () => {
    expect(payoutRefusedForDeadline('2026-09-13T09:00:00Z', NOW)).toBe(true)
    expect(payoutRefusedForDeadline('2026-10-12T09:00:00Z', NOW)).toBe(false)
    // The boundary is inclusive: at exactly the deadline the payout still goes.
    expect(payoutRefusedForDeadline(NOW, NOW)).toBe(false)
  })

  it('holds while the hold is in the future', () => {
    expect(holdIsActive('2026-09-15T09:00:00Z', NOW)).toBe(true)
    expect(holdIsActive('2026-09-13T09:00:00Z', NOW)).toBe(false)
    expect(holdIsActive(null, NOW)).toBe(false)
  })

  it('normalises `Z` timestamps so lexical comparison is an instant comparison', () => {
    expect(normaliseZ('2026-09-14T09:00:00Z')).toBe('2026-09-14T09:00:00.000Z')
    expect(normaliseZ('2026-09-14T09:00:00.5Z')).toBe('2026-09-14T09:00:00.500Z')
    expect(() => normaliseZ('2026-09-14T09:00:00+03:00')).toThrow()
  })
})

describe('invoice numbering (20 §6)', () => {
  it('is stable in the idempotency key and carries the issuing entity', () => {
    const a = invoiceNumber('TR', 'idem-key-1')
    expect(a).toBe(invoiceNumber('TR', 'idem-key-1'))
    expect(a).toMatch(/^TE-TR-\d{6}$/)
    expect(invoiceNumber('US', 'idem-key-1')).toMatch(/^TE-US-\d{6}$/)
    expect(invoiceNumber('TR', 'idem-key-2')).not.toBe(a)
  })
})

describe('date arithmetic without a Date (Invariant 9)', () => {
  it('adds days across a month, a year and a leap day', () => {
    expect(addDaysToIsoDate('2026-09-14', 1)).toBe('2026-09-15')
    expect(addDaysToIsoDate('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysToIsoDate('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDaysToIsoDate('2026-02-28', 1)).toBe('2026-03-01')
    expect(addDaysToIsoDate('2026-09-14', -14)).toBe('2026-08-31')
  })

  it('keeps the time of day when shifting an instant', () => {
    expect(addDaysToIsoZ('2026-09-14T09:00:00Z', 28)).toBe('2026-10-12T09:00:00.000Z')
  })
})
