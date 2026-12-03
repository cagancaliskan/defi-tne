/* The KMS contract (Round 4 · Part 3 · Stage A, lane L7; CONNECT LIST row 5; ADR-0017 §3 decision 9).

   Stage A builds KMS's request and answer shapes (adapters/real/aws/kms.ts) and leaves the network half as
   `AdapterNotBuiltError`: there is no key to record against until the founder's CloudFormation stack (F17). Stage C
   records `generate-data-key` and `decrypt` against T&E's staging key with scripts/record-vendor.ts and replaces this
   file's pending scenario with the replay (request shape: `X-Amz-Target`, the JSON body, SigV4 service `kms`; mapping:
   Plaintext/CiphertextBlob/KeyId to bytes; error mapping: AccessDenied, DisabledException → the kill switch). Until then
   this file holds the one promise that must not regress: nothing reaches KMS. */
import { describe, expect, it } from 'vitest'

import { AdapterNotBuiltError } from '@/adapters/errors'
import { setTransportForTests } from '@/adapters/shared/http'
import { kmsDecrypt, kmsGenerateDataKey } from '@/adapters/real/aws/kms'

describe('kms — stage A', () => {
  it('refuses before the network until stage C proves it', async () => {
    let called = false
    setTransportForTests(async () => {
      called = true
      return new Response('{}')
    })
    try {
      const ctx = { purpose: 'secret', name: 'te/acme/anthropic_admin' }
      await expect(kmsGenerateDataKey({ keyId: 'alias/te-secrets', context: ctx }, { APP_ENV: 'staging', AWS_REGION: 'eu-central-1' })).rejects.toBeInstanceOf(AdapterNotBuiltError)
      await expect(kmsDecrypt({ keyId: 'alias/te-secrets', context: ctx, ciphertextBlob: new Uint8Array(8) }, { APP_ENV: 'staging' })).rejects.toBeInstanceOf(AdapterNotBuiltError)
      expect(called).toBe(false)
    } finally {
      setTransportForTests(null)
    }
  })

  it.skip('generate-data-key and decrypt replay a staging recording (stage C, F17)', () => {})
})
