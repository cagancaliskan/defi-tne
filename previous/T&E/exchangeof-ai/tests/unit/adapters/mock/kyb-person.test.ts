/* The mock KYB vendor's person and registry cases (adapters/mock/kyb.ts, rules.ts; W2-L7, D9, D10):
   `FAIL-ID` fails a person's document match, `NOT-OFFICER` fails the registry naming the applicant,
   `FAIL-KYB` fails either case outright. The findings are what `poll` turns into
   `identityMatched` / `officerMatch`. */
import { describe, expect, it, vi } from 'vitest'

// The findings are pure; the case store (mock.kyb_case) is not touched here.
vi.mock('@/adapters/mock/db', () => ({ fromJsonb: () => [], isoOf: () => null, mockId: () => 'id', mockSql: () => { throw new Error('no database') }, nowIso: () => '' }))

import { personFindings, representativeFindings } from '@/adapters/mock/kyb'
import { identityMatches, officerMatches, registryLegalNameFor, representativeIdentityMatches } from '@/adapters/mock/rules'

/** The registry path's person (SEC2-001): a name, a date of birth, an ID document. */
const ayse = (over: Partial<{ name: string; dateOfBirth: string | null; idDocument: { kind: string; country: string } | null }> = {}) => ({
  name: 'Ayşe Demir',
  dateOfBirth: '1980-05-17',
  idDocument: { kind: 'national_id', country: 'TR' },
  ...over,
})

describe('a person\'s ID document', () => {
  it('matches unless the name carries FAIL-ID or FAIL-KYB', () => {
    expect(personFindings('Deniz Kaya')).toEqual(['identity_document_matched'])
    expect(personFindings('Deniz FAIL-ID Kaya')).toEqual(['identity_document_mismatch'])
    expect(personFindings('Deniz FAIL-KYB Kaya')).toContain('identity_document_mismatch')
    expect(identityMatches('Deniz Kaya')).toBe(true)
    expect(identityMatches('fail-id deniz')).toBe(false)
  })
})

describe('the registry path', () => {
  it('names the applicant unless the person carries NOT-OFFICER, or the company FAIL-KYB', () => {
    expect(representativeFindings('Demir Yazılım', ayse())).toEqual(['registry_record_found', 'officer_match', 'officer_identity_matched'])
    expect(representativeFindings('Demir Yazılım', ayse({ name: 'Ayşe NOT-OFFICER Demir' }))).toEqual(['registry_record_found', 'officer_not_found'])
    expect(representativeFindings('Demir FAIL-KYB', ayse())).toEqual(['registry_record_not_found', 'officer_not_found'])
    expect(officerMatches('Ayşe Demir')).toBe(true)
    expect(officerMatches('not-officer')).toBe(false)
  })

  it('SEC2-001: the officer is matched to the ID document — FAIL-ID, or no document or date, fails it', () => {
    expect(representativeFindings('Demir Yazılım', ayse({ name: 'Ayşe FAIL-ID Demir' }))).toEqual(['registry_record_found', 'officer_match', 'officer_identity_mismatch'])
    expect(representativeFindings('Demir Yazılım', ayse({ idDocument: null }))).toContain('officer_identity_mismatch')
    expect(representativeFindings('Demir Yazılım', ayse({ dateOfBirth: null }))).toContain('officer_identity_mismatch')
    expect(representativeIdentityMatches(ayse())).toBe(true)
    expect(representativeIdentityMatches({ name: 'Ayşe Demir' })).toBe(false)
    expect(representativeIdentityMatches(ayse({ idDocument: { kind: 'library_card', country: 'TR' } }))).toBe(false)
  })

  it('SEC2-001: the registry names the company — the typed name, tidied; REGISTRY-DIFFERS makes it another', () => {
    expect(registryLegalNameFor('  Demir   Yazılım Ltd ')).toBe('Demir Yazılım Ltd')
    const differs = registryLegalNameFor('Demir Yazılım REGISTRY-DIFFERS')
    expect(differs).not.toContain('REGISTRY')
    expect(differs).not.toBe('Demir Yazılım')
    expect(registryLegalNameFor('Demir registry-differs Yazılım')).toBe(registryLegalNameFor('Demir Yazılım REGISTRY-DIFFERS'))
  })
})
