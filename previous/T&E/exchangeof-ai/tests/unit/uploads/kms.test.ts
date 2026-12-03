/* adapters/real/aws/kms.ts — KMS's request and answer shapes, built now; the network half is AdapterNotBuiltError until
   stage C (Round 4 · Part 3 · Stage A, lane L7; ADR-0017 §3 decision 9; CONNECT LIST row 5). */
import { describe, expect, it } from 'vitest'

import { AdapterNotBuiltError } from '@/adapters/errors'
import { egressRefusal } from '@/adapters/shared/http'
import { kmsDecrypt, kmsGenerateDataKey, kmsRequest, parseKmsResponse } from '@/adapters/real/aws/kms'

const CTX = { purpose: 'secret', name: 'te/acme/openai_admin' }

describe('the request', () => {
  it('GenerateDataKey: AES_256 under the key, with the context as EncryptionContext', () => {
    const r = kmsRequest('GenerateDataKey', { region: 'eu-central-1', keyId: 'alias/te-secrets', context: CTX })
    expect(r.url).toBe('https://kms.eu-central-1.amazonaws.com/')
    expect(r.headers).toEqual({ 'content-type': 'application/x-amz-json-1.1', 'x-amz-target': 'TrentService.GenerateDataKey' })
    expect(JSON.parse(r.body)).toEqual({ KeyId: 'alias/te-secrets', KeySpec: 'AES_256', EncryptionContext: CTX })
  })

  it('Decrypt: the blob in base64, the key and the same context', () => {
    const r = kmsRequest('Decrypt', { region: 'eu-central-1', keyId: 'arn:aws:kms:eu-central-1:000000000000:key/k', context: CTX, ciphertextBlob: new Uint8Array([1, 2, 3]) })
    expect(JSON.parse(r.body)).toEqual({ KeyId: 'arn:aws:kms:eu-central-1:000000000000:key/k', EncryptionContext: CTX, CiphertextBlob: 'AQID' })
    expect(r.headers['x-amz-target']).toBe('TrentService.Decrypt')
  })

  it('is admitted by the allowlist (vendor s3: the KMS host, POST /)', () => {
    expect(egressRefusal('s3', 'POST', 'https://kms.eu-central-1.amazonaws.com/', { APP_ENV: 'production' })).toBeNull()
    expect(egressRefusal('s3', 'POST', 'https://kms.us-east-1.amazonaws.com/', { APP_ENV: 'production' })?.reason).toBe('host')
  })
})

describe('the answer', () => {
  it('maps Plaintext, CiphertextBlob and KeyId to bytes, without echoing a body on failure', () => {
    const out = parseKmsResponse('GenerateDataKey', { Plaintext: Buffer.alloc(32, 7).toString('base64'), CiphertextBlob: 'AQID', KeyId: 'arn:k' })
    expect(out.plaintext.equals(Buffer.alloc(32, 7))).toBe(true)
    expect([...out.ciphertextBlob!]).toEqual([1, 2, 3])
    expect(out.keyId).toBe('arn:k')
    expect(() => parseKmsResponse('GenerateDataKey', { Plaintext: 'AA==', KeyId: 'arn:k' })).toThrow(/no CiphertextBlob/)
    expect(() => parseKmsResponse('Decrypt', { KeyId: 'arn:k', Secret: 'should-not-appear' })).toThrow(/^aws kms: the Decrypt answer has no Plaintext or KeyId$/)
  })
})

describe('the network half', () => {
  it('is AdapterNotBuiltError until stage C', async () => {
    await expect(kmsGenerateDataKey({ keyId: 'alias/te-secrets', context: CTX }, { AWS_REGION: 'eu-central-1' })).rejects.toBeInstanceOf(AdapterNotBuiltError)
    await expect(kmsDecrypt({ keyId: 'alias/te-secrets', context: CTX, ciphertextBlob: new Uint8Array(1) }, {})).rejects.toBeInstanceOf(AdapterNotBuiltError)
  })
})
