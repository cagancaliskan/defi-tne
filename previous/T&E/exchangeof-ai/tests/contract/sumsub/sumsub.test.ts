/* The Sumsub contract (Round 4 · Part 3 · Stage A, lane L4; CONNECT LIST rows 12–15; ADR-0017 §3 decision 6).

   Stage A has no sandbox (F21), so the fixtures are HAND-WRITTEN from Sumsub's public API reference (their `source`
   says SYNTHETIC) and replayed through adapters/shared/http.ts exactly as a recording would be: the allowlist applies,
   nothing reaches the network, an unrecorded request throws. The adapters are built with `sumsubFetch` — the send stage
   E wires in place of `notBuiltSend` — so what is held here is what stage E switches on:
     · REQUEST SHAPE: the signed headers (token, timestamp, a 64-hex signature), the path and query, the JSON body;
     · MAPPING: the applicant → KybPoll (GREEN cleared), a 409 → the existing applicant → a WebSDK link on Sumsub's host,
       an AML applicant → `pending`, then RED with its lists, the video check → passed;
     · ERROR MAPPING: 401 → VendorHttpError (not retryable), with the request id;
     · REPLAY SAMENESS: the same fixture twice gives the same answer.
   Stage E records the same scenario names against the sandbox (scenarios.ts) and these assertions must still hold. */
import { describe, expect, it } from 'vitest'

import { VendorHttpError } from '@/adapters/errors'
import { createSumsubKyb, createSumsubLiveness, createSumsubSanctions, sumsubFetch } from '@/adapters/real/identity/sumsub'
import { FixedClock } from '@/lib/clock'
import { loadFixture } from '../_harness/fixture'
import { replayFixture } from '../_harness/replay'

const ENV = {
  SUMSUB_APP_TOKEN: 'sbx:contract-token',
  SUMSUB_SECRET_KEY: 'contract-secret',
  SUMSUB_LEVEL_PERSON_T1: 'person-t1',
  SUMSUB_LEVEL_PERSON_T2: 'person-t2',
  SUMSUB_LEVEL_COMPANY_T1: 'company-t1',
  SUMSUB_LEVEL_AML_ONLY: 'aml-only',
}
const clock = new FixedClock('2026-10-12T09:00:00.000Z')
const deps = { env: ENV, send: sumsubFetch(ENV), clock }

async function replay<T>(scenario: string, run: () => Promise<T>) {
  const r = replayFixture(loadFixture('sumsub', scenario))
  try {
    const out = await run()
    r.assertAllConsumed()
    return { out, sent: r.sent }
  } finally {
    r.done()
  }
}

function signed(h: Record<string, string>) {
  expect(h['x-app-token']).toBe('sbx:contract-token')
  expect(h['x-app-access-ts']).toMatch(/^\d{10}$/)
  expect(h['x-app-access-sig']).toMatch(/^[0-9a-f]{64}$/)
}

const PERSON = {
  subject: 'person' as const,
  legalName: 'Deniz Kaya',
  dateOfBirth: '1990-04-12',
  nationality: 'TR',
  residence: 'TR',
  residentialAddress: { line1: 'x', city: 'İstanbul', postalCode: '34710', country: 'TR' },
  idDocument: { kind: 'national_id' as const, country: 'TR' },
}

describe('sumsub — the hand-written replay (stage A; recorded in stage E)', () => {
  it('a person: the applicant is created at the person level, keyed by the check, and its GREEN review clears', async () => {
    const run = async () => {
      const kyb = createSumsubKyb(deps)
      const { caseId } = await kyb.startCase(PERSON, 'T1', { externalRef: 'check-1', hosted: true })
      return { caseId, poll: await kyb.poll(caseId) }
    }
    const a = await replay('person-case', run)
    expect(a.out.caseId).toBe('64a1b2c3d4e5f60718293a4b')
    expect(a.out.poll).toMatchObject({ status: 'cleared', identityMatched: true, review: { state: 'completed', answer: 'green' } })
    expect(a.sent[0]!.method).toBe('POST')
    expect(a.sent[0]!.url).toBe('https://api.sumsub.com/resources/applicants?levelName=person-t1')
    signed(a.sent[0]!.headers)
    expect(JSON.parse(a.sent[0]!.body!)).toMatchObject({ externalUserId: 'check-1', type: 'individual', fixedInfo: { dob: '1990-04-12', country: 'TUR' } })
    // Replay sameness.
    const b = await replay('person-case', run)
    expect(b.out).toEqual(a.out)
  })

  it('a company that exists already: the 409 reads the applicant by externalUserId, and the link is on Sumsub\'s host', async () => {
    const { out, sent } = await replay('company-conflict-link', async () => {
      const kyb = createSumsubKyb(deps)
      const company = { legalName: 'Northwind Systems Inc', registrationNumber: 'C-1001', jurisdiction: 'US', registeredAddress: {}, officers: [] }
      const { caseId } = await kyb.startCase(company, 'T1', { externalRef: 'check-2', hosted: true })
      return { caseId, link: await kyb.hostedLink(caseId, { locale: 'en', ttlSec: 1800, returnUrl: 'https://app.example/en/back/verify' }) }
    })
    expect(out.caseId).toBe('64c0ffee00112233445566aa')
    expect(out.link).toEqual({ url: 'https://in.sumsub.com/websdk/p/sbx_uni_abcdef0123456789', expiresAt: '2026-10-12T09:30:00.000Z' })
    expect(sent.map((s) => `${s.method} ${new URL(s.url).pathname}`)).toEqual([
      'POST /resources/applicants',
      'GET /resources/applicants/-;externalUserId=check-2/one',
      'GET /resources/applicants/64c0ffee00112233445566aa/one',
      'POST /resources/sdkIntegrations/levels/-/websdkLink',
    ])
    expect(JSON.parse(sent[3]!.body!)).toMatchObject({ levelName: 'company-t1', userId: 'check-2', ttlInSecs: 1800 })
  })

  it('an AML subject: created, sent for review (pending), then RED with the lists the check names', async () => {
    const { out, sent } = await replay('aml-screen', async () => {
      const sanctions = createSumsubSanctions(deps)
      const first = await sanctions.screen([{ name: 'Imogen Hart', country: 'GB', kind: 'person' }], { reason: 'onboarding' })
      const later = first.status === 'pending' ? await sanctions.result(first.caseRef) : first
      return { first, later }
    })
    expect(out.first).toEqual({ status: 'pending', caseRef: '64aa11bb22cc33dd44ee55ff' })
    expect(out.later.status).toBe('complete')
    if (out.later.status !== 'complete') return
    expect(out.later.hits.map((h) => [h.list, h.result])).toEqual([
      ['OFAC', 'hit'],
      ['EU', 'near_miss'],
    ])
    expect(out.later.caseRef).toBe('64aa11bb22cc33dd44ee55ff')
    // No name in any URL: the subject is a hash.
    for (const s of sent) expect(s.url).not.toMatch(/Imogen|Hart/)
    expect(JSON.parse(sent[0]!.body!).externalUserId).toMatch(/^aml-[0-9a-f]{32}$/)
  })

  it('the video check: an applicant at the person T2 level bound to the check, its link, then passed', async () => {
    const { out } = await replay('liveness', async () => {
      const live = createSumsubLiveness(deps)
      const started = await live.start({ userId: 'u1', name: 'Dana Whitfield', referenceCaseId: 'check-3' }, { hosted: true, locale: 'tr' })
      return { started, result: await live.result(started.sessionId) }
    })
    expect(out.started).toEqual({ sessionId: '64dd00112233445566778899', hostedUrl: 'https://in.sumsub.com/websdk/p/sbx_uni_liveness0123' })
    expect(out.result.status).toBe('passed')
  })

  it('a refused signature: 401 → VendorHttpError, not retryable, with the request id', async () => {
    const r = replayFixture(loadFixture('sumsub', 'unauthorised'))
    try {
      const e = await createSumsubKyb(deps).poll('64a1b2c3d4e5f60718293a4b').catch((x: unknown) => x)
      expect(e).toBeInstanceOf(VendorHttpError)
      expect(e).toMatchObject({ status: 401, retryable: false, requestId: 'req-401' })
      r.assertAllConsumed()
    } finally {
      r.done()
    }
  })
})
