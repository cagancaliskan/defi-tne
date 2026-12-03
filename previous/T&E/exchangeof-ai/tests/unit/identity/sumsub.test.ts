/* The Sumsub adapter's request shapes and answer mappings (Round 4 · Part 3 · Stage A, lane L4; adapters/real/identity/
   sumsub.ts; ADR-0017 §3 decision 6). Pure: no database, no network. What is held:
     1. THE SIGNATURE — hex HMAC-SHA256(secret, ts + METHOD + path-with-query + body), the three headers, and a refusal
        naming the configuration when the token or secret is missing;
     2. LEVELS — every SUMSUB_LEVEL_* by subject and tier; a missing one refuses with its variable's name;
     3. REQUESTS — each builder's method, path and body, every one admitted by http.ts's sumsub allowlist; no name in an
        id or a URL (AML subjects are hashed);
     4. MAPPINGS — the review (init/pending/on hold/completed GREEN|RED, FINAL|RETRY, labels), the poll per kind, the
        owners Sumsub collected, the liveness result, the AML screen (lists mapped, an unknown source never guessed);
     5. STAGE A — the adapters the factories build refuse before the network (`AdapterNotBuiltError`), and nothing is
        sent. */
import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'

import { AdapterNotBuiltError } from '@/adapters/errors'
import { egressRefusal, setTransportForTests } from '@/adapters/shared/http'
import {
  alpha3,
  amlApplicantRequest,
  amlCheckRequest,
  amlExternalUserId,
  applicantByExternalIdRequest,
  applicantRequest,
  createApplicantRequest,
  createSumsubKyb,
  createSumsubLiveness,
  createSumsubSanctions,
  levelFor,
  listOfSource,
  livenessApplicantRequest,
  livenessOf,
  nameParts,
  pollOf,
  representativeApplicantRequest,
  requestReviewRequest,
  reviewOf,
  screenOf,
  signedHeaders,
  sumsubBaseUrl,
  sumsubSignature,
  UnmappedSanctionsListError,
  websdkLinkRequest,
  type SumsubRequest,
} from '@/adapters/real/identity/sumsub'

const ENV = {
  SUMSUB_APP_TOKEN: 'sbx:test-token',
  SUMSUB_SECRET_KEY: 'test-secret',
  SUMSUB_LEVEL_PERSON_T1: 'person-t1',
  SUMSUB_LEVEL_PERSON_T2: 'person-t2',
  SUMSUB_LEVEL_COMPANY_T1: 'company-t1',
  SUMSUB_LEVEL_COMPANY_T2: 'company-t2',
  SUMSUB_LEVEL_COMPANY_T3: 'company-t3',
  SUMSUB_LEVEL_AML_ONLY: 'aml-only',
  SUMSUB_LEVEL_REPRESENTATIVE: 'representative',
  APP_ENV: 'staging',
}

const PERSON = {
  subject: 'person' as const,
  legalName: 'Deniz Ayşe Kaya',
  dateOfBirth: '1990-04-12',
  nationality: 'TR',
  residence: 'TR',
  residentialAddress: { line1: 'Moda Caddesi 12', city: 'İstanbul', postalCode: '34710', country: 'TR' },
  idDocument: { kind: 'national_id' as const, country: 'TR' },
}
const COMPANY = { legalName: 'Northwind Systems Inc', registrationNumber: 'C-1001', jurisdiction: 'US', registeredAddress: { line1: '1 Canal Street' }, officers: [] }

const allowed = (r: SumsubRequest) => egressRefusal('sumsub', r.method, `https://api.sumsub.com${r.path}`, ENV)

describe('1 · the signature', () => {
  it('is hex HMAC-SHA256 over ts + METHOD + path-with-query + body', () => {
    const expected = createHmac('sha256', 'test-secret').update('1760000000POST/resources/applicants?levelName=person-t1{"a":1}').digest('hex')
    expect(sumsubSignature('test-secret', 1760000000, 'post', '/resources/applicants?levelName=person-t1', '{"a":1}')).toBe(expected)
    expect(sumsubSignature('test-secret', 1760000000, 'GET', '/resources/applicants/abc/one', null)).toBe(
      createHmac('sha256', 'test-secret').update('1760000000GET/resources/applicants/abc/one').digest('hex'),
    )
  })

  it('carries the token, the timestamp and the signature — and a body type only with a body', () => {
    const req: SumsubRequest = { method: 'POST', path: '/resources/applicants?levelName=x', body: '{}' }
    const h = signedHeaders(req, ENV, 1760000000)
    expect(h['X-App-Token']).toBe('sbx:test-token')
    expect(h['X-App-Access-Ts']).toBe('1760000000')
    expect(h['X-App-Access-Sig']).toBe(sumsubSignature('test-secret', 1760000000, 'POST', req.path, '{}'))
    expect(h['Content-Type']).toBe('application/json')
    expect(signedHeaders({ method: 'GET', path: '/x', body: null }, ENV, 1)['Content-Type']).toBeUndefined()
  })

  it('refuses without a token or a secret, naming the configuration, never calling', () => {
    expect(() => signedHeaders({ method: 'GET', path: '/x', body: null }, { SUMSUB_APP_TOKEN: '', SUMSUB_SECRET_KEY: 's' }, 1)).toThrow(AdapterNotBuiltError)
    expect(() => signedHeaders({ method: 'GET', path: '/x', body: null }, { SUMSUB_APP_TOKEN: 't' }, 1)).toThrow(/SUMSUB_APP_TOKEN and SUMSUB_SECRET_KEY/)
  })

  it('the base URL is SUMSUB_BASE_URL or the public API host, without a trailing slash', () => {
    expect(sumsubBaseUrl({})).toBe('https://api.sumsub.com')
    expect(sumsubBaseUrl({ SUMSUB_BASE_URL: 'https://api.sumsub.com/ ' })).toBe('https://api.sumsub.com')
  })
})

describe('2 · levels', () => {
  it('by subject and tier', () => {
    expect(levelFor('person', 'T1', ENV)).toBe('person-t1')
    expect(levelFor('person', 'T2', ENV)).toBe('person-t2')
    expect(levelFor('company', 'T1', ENV)).toBe('company-t1')
    expect(levelFor('company', 'T2', ENV)).toBe('company-t2')
    expect(levelFor('company', 'T3', ENV)).toBe('company-t3')
    expect(levelFor('aml', null, ENV)).toBe('aml-only')
    expect(levelFor('representative', null, ENV)).toBe('representative')
    expect(levelFor('liveness', null, ENV)).toBe('person-t2')
  })

  it('a missing level refuses with its variable', () => {
    expect(() => levelFor('company', 'T3', { ...ENV, SUMSUB_LEVEL_COMPANY_T3: ' ' })).toThrow(/SUMSUB_LEVEL_COMPANY_T3/)
    expect(() => levelFor('aml', null, {})).toThrow(AdapterNotBuiltError)
  })
})

describe('3 · the requests', () => {
  it('a person: an individual applicant at the person level, keyed by the check, alpha-3 country', () => {
    const r = createApplicantRequest(PERSON, 'T1', 'check-1', ENV)
    expect(r.method).toBe('POST')
    expect(r.path).toBe('/resources/applicants?levelName=person-t1')
    expect(JSON.parse(r.body!)).toEqual({
      externalUserId: 'check-1',
      type: 'individual',
      fixedInfo: { firstName: 'Deniz Ayşe', lastName: 'Kaya', dob: '1990-04-12', country: 'TUR', nationality: 'TUR' },
    })
    expect(allowed(r)).toBeNull()
  })

  it('a company: a company applicant with its registry facts', () => {
    const r = createApplicantRequest(COMPANY, 'T2', 'check-2', ENV)
    expect(r.path).toBe('/resources/applicants?levelName=company-t2')
    expect(JSON.parse(r.body!)).toEqual({
      externalUserId: 'check-2',
      type: 'company',
      fixedInfo: { companyInfo: { companyName: 'Northwind Systems Inc', registrationNumber: 'C-1001', country: 'USA' } },
    })
    expect(allowed(r)).toBeNull()
  })

  it('the registry path: the person is the applicant, the company travels as metadata', () => {
    const r = representativeApplicantRequest(COMPANY, { name: 'Dana Whitfield', dateOfBirth: '1980-05-17', idDocument: { kind: 'passport', country: 'GB' } }, 'entry-1', ENV)
    const body = JSON.parse(r.body!)
    expect(r.path).toBe('/resources/applicants?levelName=representative')
    expect(body.fixedInfo).toEqual({ firstName: 'Dana', lastName: 'Whitfield', dob: '1980-05-17' })
    expect(body.metadata).toEqual(expect.arrayContaining([{ key: 'registrationNumber', value: 'C-1001' }, { key: 'idDocCountry', value: 'GBR' }]))
    expect(allowed(r)).toBeNull()
  })

  it('an AML subject: hashed id (no name in any id or URL), person or organisation', () => {
    const subject = { name: 'Imogen Hart', country: 'GB', dob: '1975-01-02' }
    const id = amlExternalUserId(subject)
    expect(id).toMatch(/^aml-[0-9a-f]{32}$/)
    expect(id).toBe(amlExternalUserId({ ...subject, name: ' imogen hart ' }))
    expect(id).not.toBe(amlExternalUserId({ ...subject, kind: 'entity' }))
    const person = amlApplicantRequest(subject, id, ENV)
    expect(person.path).toBe('/resources/applicants?levelName=aml-only')
    expect(JSON.parse(person.body!)).toEqual({ externalUserId: id, type: 'individual', fixedInfo: { firstName: 'Imogen', lastName: 'Hart', dob: '1975-01-02', country: 'GBR' } })
    const org = amlApplicantRequest({ name: 'Northwind Systems Inc', country: 'US', kind: 'entity' }, 'aml-x', ENV)
    expect(JSON.parse(org.body!)).toEqual({ externalUserId: 'aml-x', type: 'company', fixedInfo: { companyInfo: { companyName: 'Northwind Systems Inc', country: 'USA' } } })
    expect(person.path).not.toContain('Imogen')
    for (const r of [person, org]) expect(allowed(r)).toBeNull()
  })

  it('the reads, the review request, the WebSDK link and the AML check are on the allowlist', () => {
    const reqs = [
      applicantRequest('64a1b2c3d4'),
      applicantByExternalIdRequest('aml-0123'),
      requestReviewRequest('64a1b2c3d4'),
      websdkLinkRequest({ levelName: 'person-t1', userId: 'check-1', ttlSec: 1800, locale: 'tr', returnUrl: 'https://app.example/tr/back/verify' }),
      amlCheckRequest('64a1b2c3d4'),
      livenessApplicantRequest({ name: 'Dana Whitfield' }, 'liveness-check-1', ENV),
    ]
    for (const r of reqs) expect(allowed(r), `${r.method} ${r.path}`).toBeNull()
    expect(applicantByExternalIdRequest('aml-0123').path).toBe('/resources/applicants/-;externalUserId=aml-0123/one')
    expect(JSON.parse(reqs[3]!.body!)).toEqual({
      levelName: 'person-t1',
      userId: 'check-1',
      ttlInSecs: 1800,
      lang: 'tr',
      redirect: { successUrl: 'https://app.example/tr/back/verify', rejectUrl: 'https://app.example/tr/back/verify' },
    })
    expect(() => applicantRequest('../x')).toThrow()
  })

  it('a path outside the allowlist is refused before the network', () => {
    expect(egressRefusal('sumsub', 'DELETE', 'https://api.sumsub.com/resources/applicants/abc', ENV)).not.toBeNull()
    expect(egressRefusal('sumsub', 'GET', 'https://evil.example/resources/applicants/abc/one', ENV)).not.toBeNull()
  })

  it('names and countries', () => {
    expect(nameParts('Cher')).toEqual({ firstName: 'Cher', lastName: 'Cher' })
    expect(nameParts('  Ali  Veli Yılmaz ')).toEqual({ firstName: 'Ali Veli', lastName: 'Yılmaz' })
    expect(alpha3('tr')).toBe('TUR')
    expect(alpha3('ZZ')).toBeNull()
  })
})

const applicant = (review: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ id: '64a1b2c3d4', externalUserId: 'check-1', review, ...extra })

describe('4 · the answers', () => {
  it('the review: init, pending (and its synonyms), on hold, completed GREEN or RED', () => {
    expect(reviewOf(applicant({ reviewStatus: 'init' }))).toEqual({ state: 'init', labels: [] })
    for (const s of ['pending', 'prechecked', 'queued', 'awaitingService']) expect(reviewOf(applicant({ reviewStatus: s })).state).toBe('pending')
    expect(reviewOf(applicant({ reviewStatus: 'onHold' })).state).toBe('on_hold')
    expect(reviewOf(applicant({ reviewStatus: 'completed', reviewResult: { reviewAnswer: 'GREEN' } }))).toEqual({ state: 'completed', answer: 'green', labels: [] })
    expect(reviewOf(applicant({ reviewStatus: 'completed', reviewResult: { reviewAnswer: 'RED', reviewRejectType: 'RETRY', rejectLabels: ['DOCUMENT_PAGE_MISSING', 'bad label!'] } }))).toEqual({
      state: 'completed',
      answer: 'red',
      rejectType: 'retry',
      labels: ['DOCUMENT_PAGE_MISSING'],
    })
    expect(reviewOf({}).state).toBe('init')
  })

  it('the poll per kind: a person, a company with its owners, the registry path', () => {
    const green = { reviewStatus: 'completed', reviewResult: { reviewAnswer: 'GREEN' } }
    expect(pollOf(applicant(green), 'person')).toMatchObject({ status: 'cleared', identityMatched: true, review: { state: 'completed', answer: 'green' } })
    const company = pollOf(
      applicant(green, {
        type: 'company',
        info: { companyInfo: { companyName: 'Northwind', country: 'USA', beneficiaries: [{ info: { firstName: 'Imogen', lastName: 'Hart', country: 'GBR' }, shareSize: 40 }, { info: {} }] } },
      }),
      'entity',
    )
    expect(company.ubos.map((u) => ({ ...u, sharePct: u.sharePct.toString() }))).toEqual([{ name: 'Imogen Hart', sharePct: '40', country: 'GBR' }])
    const rep = pollOf(applicant({ reviewStatus: 'completed', reviewResult: { reviewAnswer: 'RED', reviewRejectType: 'FINAL' } }, { info: { companyInfo: { companyName: 'Demir Yazılım Ltd' } } }), 'representative')
    expect(rep).toMatchObject({ status: 'failed', officerMatch: false, officerIdentityMatched: false, registryLegalName: 'Demir Yazılım Ltd' })
    expect(pollOf(applicant({ reviewStatus: 'pending' }), 'person').status).toBe('pending')
  })

  it('the video check', () => {
    expect(livenessOf(applicant({ reviewStatus: 'pending' }), 'T')).toEqual({ status: 'pending', at: 'T' })
    expect(livenessOf(applicant({ reviewStatus: 'completed', reviewResult: { reviewAnswer: 'GREEN' } }), 'T').status).toBe('passed')
    expect(livenessOf(applicant({ reviewStatus: 'completed', reviewResult: { reviewAnswer: 'RED' } }), 'T').status).toBe('failed')
  })

  it('the AML screen: GREEN is no hit; RED names its lists; an unknown source is never guessed', () => {
    const subject = { name: 'Imogen Hart', country: 'GB' }
    const green = screenOf(subject, applicant({ reviewStatus: 'completed', reviewResult: { reviewAnswer: 'GREEN' } }), null, 'T')
    expect(green).toMatchObject({ status: 'complete', hits: [] })
    const red = applicant({ reviewStatus: 'completed', reviewResult: { reviewAnswer: 'RED', rejectLabels: ['SANCTIONS'] } })
    const check = { createdAt: '2026-10-12', amlData: { hits: [{ listName: 'OFAC SDN List', score: 0.97 }, { listName: 'EU Consolidated', matchStatus: 'possible' }, { listName: 'OFAC SDN', score: 1 }] } }
    const out = screenOf(subject, red, check, 'T')
    expect(out.hits.map((h) => [h.list, h.result, h.matchScore.toString()])).toEqual([
      ['OFAC', 'hit', '0.97'],
      ['EU', 'near_miss', '0.8'],
    ])
    expect(out.listVersion).toBe('2026-10-12')
    expect(() => screenOf(subject, red, { amlData: { hits: [{ listName: 'Some regional list' }] } }, 'T')).toThrow(UnmappedSanctionsListError)
    expect(() => screenOf(subject, red, { amlData: { hits: [] } }, 'T')).toThrow(UnmappedSanctionsListError)
    for (const [source, list] of [['US Treasury OFAC', 'OFAC'], ['UN Security Council', 'UN'], ['HM Treasury (OFSI)', 'UK'], ['MASAK 6415', 'TR_6415'], ['7262 sayılı', 'TR_7262'], ['BIS Entity List', 'BIS']] as const) {
      expect(listOfSource(source), source).toBe(list)
    }
  })
})

describe('5 · stage A: the factories refuse before the network', () => {
  it('KYB, liveness and sanctions throw AdapterNotBuiltError, and nothing is sent', async () => {
    let called = false
    setTransportForTests(async () => {
      called = true
      return new Response('{}')
    })
    try {
      await expect(createSumsubKyb({ env: ENV }).startCase(PERSON, 'T1', { externalRef: 'check-1' })).rejects.toBeInstanceOf(AdapterNotBuiltError)
      await expect(createSumsubKyb({ env: ENV }).poll('64a1b2c3d4')).rejects.toBeInstanceOf(AdapterNotBuiltError)
      await expect(createSumsubLiveness({ env: ENV }).start({ userId: 'u', name: 'Dana Whitfield', referenceCaseId: 'check-1' })).rejects.toBeInstanceOf(AdapterNotBuiltError)
      await expect(createSumsubSanctions({ env: ENV }).screen([{ name: 'Imogen Hart', country: 'GB' }])).rejects.toBeInstanceOf(AdapterNotBuiltError)
      expect(called).toBe(false)
    } finally {
      setTransportForTests(null)
    }
  })
})
