/* adapters/real/aws/sigv4.ts against the AWS Signature Version 4 test suite (Round 4 · Part 3 · Stage A, lane L7).
   `get-vanilla` and `get-vanilla-query-order-key-case` are the suite's published requests and signatures (credentials
   AKIDEXAMPLE, 2015-08-30T12:36:00Z, us-east-1, service `service`) — the algorithm is right or these fail. The S3 rules
   (the content hash header, single-encoded paths, the session token and every x-amz-* header signed) are held below. */
import { describe, expect, it } from 'vitest'

import { amzDates, EMPTY_SHA256, signRequest, uriEncode } from '@/adapters/real/aws/sigv4'

const CREDS = { accessKeyId: 'AKIDEXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY' }
// The suite's own instant: a protocol timestamp handed in by the test, as the adapters hand in the wall clock.
const AT = { toISOString: () => '2015-08-30T12:36:00.000Z' } as Date
const base = { method: 'GET', headers: {}, payloadSha256: EMPTY_SHA256, region: 'us-east-1', service: 'service', credentials: CREDS, now: AT }

describe('the AWS SigV4 suite', () => {
  it('get-vanilla', () => {
    const h = signRequest({ ...base, url: 'https://example.amazonaws.com/' })
    expect(h.authorization).toBe('AWS4-HMAC-SHA256 Credential=AKIDEXAMPLE/20150830/us-east-1/service/aws4_request, SignedHeaders=host;x-amz-date, Signature=5fa00fa31553b73ebf1942676e86291e8372ff2a2260956d9b8aae1d763fbf31')
    expect(h['x-amz-date']).toBe('20150830T123600Z')
    expect(h.host).toBeUndefined()
  })

  it('get-vanilla-query-order-key-case', () => {
    const h = signRequest({ ...base, url: 'https://example.amazonaws.com/?Param2=value2&Param1=value1' })
    expect(h.authorization).toMatch(/Signature=b97d918cfa904a5beff61c982a1b6f458b799221646efd99d3219ec94cdf2500$/)
  })
})

describe('the S3 rules', () => {
  const s3 = { ...base, method: 'PUT', service: 's3', region: 'eu-central-1', contentSha256Header: true }

  it('sends and signs the content hash, the session token and every x-amz-* header', () => {
    const h = signRequest({
      ...s3,
      url: 'https://s3.eu-central-1.amazonaws.com/te-documents/tenant/a/0f.pdf',
      headers: { 'Content-Type': 'application/pdf', 'x-amz-checksum-sha256': 'abc=', 'x-amz-server-side-encryption': 'aws:kms', 'x-custom': 'not signed' },
      payloadSha256: 'f'.repeat(64),
      credentials: { ...CREDS, sessionToken: 'session-token' },
    })
    expect(h['x-amz-content-sha256']).toBe('f'.repeat(64))
    expect(h['x-amz-security-token']).toBe('session-token')
    expect(h.authorization).toContain('SignedHeaders=content-type;host;x-amz-checksum-sha256;x-amz-content-sha256;x-amz-date;x-amz-security-token;x-amz-server-side-encryption,')
    expect(h.authorization).toContain('/20150830/eu-central-1/s3/aws4_request')
  })

  it('signs a different signature for a different payload, path or header', () => {
    const one = signRequest({ ...s3, url: 'https://s3.eu-central-1.amazonaws.com/b/k', payloadSha256: 'a'.repeat(64) }).authorization
    expect(signRequest({ ...s3, url: 'https://s3.eu-central-1.amazonaws.com/b/k', payloadSha256: 'b'.repeat(64) }).authorization).not.toBe(one)
    expect(signRequest({ ...s3, url: 'https://s3.eu-central-1.amazonaws.com/b/k2', payloadSha256: 'a'.repeat(64) }).authorization).not.toBe(one)
    expect(signRequest({ ...s3, url: 'https://s3.eu-central-1.amazonaws.com/b/k', payloadSha256: 'a'.repeat(64), headers: { 'x-amz-object-lock-mode': 'COMPLIANCE' } }).authorization).not.toBe(one)
  })

  it('encodes as AWS does', () => {
    expect(uriEncode("a b/c~d!*'()")).toBe('a%20b%2Fc~d%21%2A%27%28%29')
    expect(amzDates(AT)).toEqual({ amzDate: '20150830T123600Z', dateStamp: '20150830' })
  })
})
