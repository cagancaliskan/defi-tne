/* The vendor's verdict as the app reads it, the founder's F6 default, the vendor references and Sumsub's webhook events
   (Round 4 · Part 3 · Stage A, lane L4; lib/identity/{policy,vendor-ref,events}.ts, lib/webhooks/handlers/sumsub.ts;
   ADR-0017 §3 decision 6). Pure, no database. What is held:
     1. verdictOf — the vendor's own review when it gave one, else derived from the three-word status;
     2. F6 — ONLY a T1 check on a completed GREEN with nothing to look at clears; every other case says why it waits;
     3. vendor references — `<vendor>:<id>`, an unprefixed one is the mock's, the pre-0916 company literal is no case,
        and a reference is read only by the vendor that holds it;
     4. events — which Sumsub events make the app look again, and where the applicant id is (the payload, or the event
        id once the payload is nulled);
     5. the handler — re-fetches through the identity doors and throws to be retried when no record holds the applicant. */
import { describe, expect, it, vi } from 'vitest'

import type { KybPoll } from '@/adapters/types'
import { SANCTIONS_LIST } from '@/domain/enums'
import { applicantIdOf, isRefreshType, SUMSUB_REFRESH_TYPES } from '@/lib/identity/events'
import { authorityToConfirm, f6Decision, isFindingLabel, verdictOf, worstResult, type PolicyFacts } from '@/lib/identity/policy'
import { identitySource, ownRef, parseVendorRef, vendorRef } from '@/lib/identity/vendor-ref'

// The screen writer and the registry reach lib/db/client, which reads its URL at import; nothing here connects.
vi.stubEnv('DATABASE_URL', 'postgres://placeholder@127.0.0.1:1/none')
vi.stubEnv('DATABASE_AUTH_URL', 'postgres://placeholder@127.0.0.1:1/none')
const { ALL_SCREEN_LISTS } = await import('@/lib/identity/screen')
const { sumsubApplicantHandler } = await import('@/lib/webhooks/handlers/sumsub')
const { handlerFor, WEBHOOK_HANDLERS } = await import('@/lib/webhooks/registry')

const poll = (over: Partial<KybPoll>): KybPoll => ({ status: 'pending', ubos: [], bankAccountInOwnName: true, incorporatedOn: null, findings: [], ...over })

describe('1 · verdictOf', () => {
  it('takes the vendor\'s review as given', () => {
    expect(verdictOf(poll({ review: { state: 'init', labels: [] } }))).toEqual({ state: 'init', answer: null, rejectType: null, labels: [] })
    expect(verdictOf(poll({ status: 'failed', review: { state: 'completed', answer: 'red', rejectType: 'retry', labels: ['X'] } }))).toEqual({
      state: 'completed',
      answer: 'red',
      rejectType: 'retry',
      labels: ['X'],
    })
    // A RED without a reject type is final; a GREEN never carries one.
    expect(verdictOf(poll({ review: { state: 'completed', answer: 'red', labels: [] } })).rejectType).toBe('final')
    expect(verdictOf(poll({ review: { state: 'completed', answer: 'green', rejectType: 'retry', labels: [] } })).rejectType).toBeNull()
  })

  it('derives it from the status when the vendor gave none', () => {
    expect(verdictOf(poll({ status: 'pending' })).state).toBe('pending')
    expect(verdictOf(poll({ status: 'cleared' }))).toEqual({ state: 'completed', answer: 'green', rejectType: null, labels: [] })
    expect(verdictOf(poll({ status: 'failed', findings: ['identity_document_mismatch'] }))).toEqual({
      state: 'completed',
      answer: 'red',
      rejectType: 'final',
      labels: ['IDENTITY_DOCUMENT_MISMATCH'],
    })
  })
})

const CLEAN: PolicyFacts = {
  tierRequested: 'T1',
  verdict: { state: 'completed', answer: 'green', rejectType: null, labels: [] },
  openScreenFindings: 0,
  pendingScreens: 0,
  pep: false,
  duplicateIdentity: false,
  authorityToConfirm: false,
}

describe('2 · F6 (pending the founder\'s line): T1 clears on GREEN with nothing to look at', () => {
  it('the one case that clears', () => {
    expect(f6Decision(CLEAN)).toEqual({ clear: true })
  })

  it.each([
    ['not completed', { verdict: { ...CLEAN.verdict, state: 'pending' as const, answer: null } }, 'not_completed'],
    ['RED', { verdict: { state: 'completed' as const, answer: 'red' as const, rejectType: 'final' as const, labels: [] as string[] } }, 'red'],
    ['T2', { tierRequested: 'T2' as const }, 'not_t1'],
    ['T3', { tierRequested: 'T3' as const }, 'not_t1'],
    ['a PEP label on GREEN', { verdict: { ...CLEAN.verdict, labels: ['PEP'] } }, 'vendor_finding'],
    ['an adverse-media label', { verdict: { ...CLEAN.verdict, labels: ['ADVERSE_MEDIA'] } }, 'vendor_finding'],
    ['a hit or near miss on file', { openScreenFindings: 1 }, 'screen_finding'],
    ['a screen still running', { pendingScreens: 1 }, 'screen_pending'],
    ['a PEP answer', { pep: true }, 'pep'],
    ['a duplicate person', { duplicateIdentity: true }, 'duplicate_identity'],
    ['signing authority to confirm (J41)', { authorityToConfirm: true }, 'authority_to_confirm'],
  ] as const)('%s → the compliance queue', (_what, over, why) => {
    expect(f6Decision({ ...CLEAN, ...over })).toEqual({ clear: false, why })
  })

  it('J41 as decideKybAction reads it', () => {
    expect(authorityToConfirm([])).toBe(false)
    expect(authorityToConfirm([{ registryMatched: true }, { registryMatched: true }])).toBe(false)
    expect(authorityToConfirm([{ registryMatched: true }, { registryMatched: false }])).toBe(true)
  })

  it('finding labels, the worst result, and every list a clear row names', () => {
    expect(isFindingLabel('SANCTIONS')).toBe(true)
    expect(isFindingLabel('criminal_records')).toBe(true)
    expect(isFindingLabel('DOCUMENT_PAGE_MISSING')).toBe(false)
    expect(worstResult([])).toBe('clear')
    expect(worstResult([{ result: 'near_miss' }])).toBe('near_miss')
    expect(worstResult([{ result: 'near_miss' }, { result: 'hit' }])).toBe('hit')
    expect([...ALL_SCREEN_LISTS]).toEqual([...SANCTIONS_LIST])
  })
})

describe('3 · vendor references', () => {
  it('are <vendor>:<id>', () => {
    expect(vendorRef('sumsub', '64a1')).toBe('sumsub:64a1')
    expect(parseVendorRef('sumsub:64a1')).toEqual({ source: 'sumsub', id: '64a1' })
    expect(parseVendorRef('mock:case-1')).toEqual({ source: 'mock', id: 'case-1' })
    expect(parseVendorRef('legacy-session-id')).toEqual({ source: 'mock', id: 'legacy-session-id' })
    expect(parseVendorRef('mock-kyb:tenant:T1')).toBeNull()
    expect(parseVendorRef(null)).toBeNull()
    expect(parseVendorRef('  ')).toBeNull()
  })

  it('are read only by the vendor that holds them', () => {
    const real = { APP_ENV: 'staging', ADAPTER_KYB: 'real' }
    const mock = { APP_ENV: 'dev', ADAPTER_KYB: 'mock' }
    expect(identitySource('KYB', real)).toBe('sumsub')
    expect(identitySource('KYB', mock)).toBe('mock')
    expect(ownRef('sumsub:64a1', 'KYB', real)).toBe('64a1')
    expect(ownRef('mock:case-1', 'KYB', real)).toBeNull()
    expect(ownRef('mock:case-1', 'KYB', mock)).toBe('case-1')
    expect(ownRef('sumsub:64a1', 'KYB', mock)).toBeNull()
  })
})

describe('4 · Sumsub\'s events', () => {
  it('the applicant moved: the types that make the app look again', () => {
    expect(SUMSUB_REFRESH_TYPES).toEqual(expect.arrayContaining(['applicantReviewed', 'applicantPending', 'applicantOnHold']))
    expect(isRefreshType('applicantReviewed')).toBe(true)
    expect(isRefreshType('applicantCreated')).toBe(false)
  })

  it('the applicant id: the payload\'s, else the event id\'s (a processed Sumsub payload is null)', () => {
    expect(applicantIdOf('applicantReviewed:64a1b2:1760000000000', { applicantId: '64ffee' })).toBe('64ffee')
    expect(applicantIdOf('applicantReviewed:64a1b2:1760000000000', null)).toBe('64a1b2')
    expect(applicantIdOf('applicantReviewed:sha256:abcdef', null)).toBeNull()
    expect(applicantIdOf('applicantReviewed:../x:1', null)).toBeNull()
  })
})

describe('5 · the Sumsub handler', () => {
  const event = (eventId: string, payload: Record<string, unknown> | null) => ({ id: 'e1', provider: 'sumsub' as const, eventId, eventType: 'applicantReviewed', scope: null, payload, attempts: 1 })

  it('is registered for every refresh type, beside the other areas\' handlers', () => {
    for (const t of SUMSUB_REFRESH_TYPES) expect(handlerFor('sumsub', t)?.provider).toBe('sumsub')
    expect(handlerFor('sumsub', 'applicantCreated')).toBeNull()
    expect(WEBHOOK_HANDLERS.filter((h) => h.provider === 'sumsub')).toHaveLength(1)
  })

  it('re-fetches by the applicant, payload or not', async () => {
    const asked: string[] = []
    const h = sumsubApplicantHandler({ refresh: async (source, id) => (asked.push(`${source}:${id}`), { found: 1, detail: [] }) })
    await h.handle(event('applicantReviewed:64a1b2:1760000000000', { applicantId: '64a1b2', reviewResult: { reviewAnswer: 'GREEN' } }))
    await h.handle(event('applicantReviewed:64a1b2:1760000000001', null))
    expect(asked).toEqual(['sumsub:64a1b2', 'sumsub:64a1b2'])
  })

  it('throws to be retried when nothing holds the applicant, or the event names none', async () => {
    const h = sumsubApplicantHandler({ refresh: async () => ({ found: 0, detail: [] }) })
    await expect(h.handle(event('applicantReviewed:64a1b2:1', null))).rejects.toMatchObject({ code: 'sumsub.applicant_unknown' })
    await expect(h.handle(event('applicantReviewed:sha256:ab', null))).rejects.toMatchObject({ code: 'sumsub.applicant_missing' })
  })
})
