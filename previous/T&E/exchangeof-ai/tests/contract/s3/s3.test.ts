/* The S3 contract (Round 4 · Part 3 · Stage A, lane L7; CONNECT LIST rows 3 and 4; tests/contract/README.md).

   REPLAY (CI): tests/contract/s3/fixtures/put-get.json, recorded by scripts/record-vendor.ts from MinIO (the dev tier on
   loopback) or the staging bucket, replayed through adapters/shared/http.ts. Until a recording is committed the replay
   SKIPS with its reason — the fixture is never hand-written (README). Lane L7 could not record it on 12 Oct 2026: the
   MinIO image is not on the build machine, and the pinned `minio/minio` tag is no longer served from Docker Hub or
   dl.min.io (checked 12 Oct 2026 by registry metadata only; docker-compose.yml's `minio` profile says what was checked),
   so the recording waits for the founder to name an image this machine may pull, or for the staging bucket (stage C).
   LIVE (`CONTRACT_LIVE=1`): the same scenario against the endpoint the environment names.

   What it asserts: the request shape (HEAD → PUT → HEAD → GET → GET; path-style key under the bucket; the PUT carries
   `x-amz-checksum-sha256` of the payload and a SigV4 Authorization, and the content hash), the mapping (bytes back,
   re-hashed; a missing key is null) and replay sameness. */
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetAwsCredentials } from '@/adapters/real/aws/credentials'
import { contractMode, replayFixture } from '../_harness/replay'
import { fixturePath, loadFixture } from '../_harness/fixture'
import { S3_PAYLOAD, S3_PREFIX, SCENARIOS } from './scenarios'

const FIXTURE = fixturePath('s3', 'put-get')
const recorded = existsSync(FIXTURE)
const live = contractMode() === 'live'

beforeEach(() => {
  if (!live) {
    // The recording's own endpoint and bucket (MinIO on loopback, dev tier): the replay matches on origin and path.
    vi.stubEnv('APP_ENV', 'dev')
    vi.stubEnv('S3_ENDPOINT', 'http://127.0.0.1:9000')
    vi.stubEnv('S3_BUCKET_DOCUMENTS', 'te-documents')
  }
})

afterEach(() => {
  vi.unstubAllEnvs()
  resetAwsCredentials()
})

describe.skipIf(live || !recorded)('s3 put-get — replay', () => {
  it('speaks S3 the way the recording answered it, twice the same', async () => {
    for (let round = 0; round < 2; round++) {
      const r = replayFixture(loadFixture('s3', 'put-get'))
      try {
        await SCENARIOS['put-get']!()
        r.assertAllConsumed()
        const sha = createHash('sha256').update(S3_PAYLOAD).digest('hex')
        expect(r.sent.map((s) => s.method)).toEqual(['HEAD', 'PUT', 'HEAD', 'GET', 'GET'])
        const put = r.sent[1]!
        expect(new URL(put.url).pathname).toBe(`/te-documents/${S3_PREFIX}/${sha}`)
        expect(put.headers['x-amz-checksum-sha256']).toBe(Buffer.from(sha, 'hex').toString('base64'))
        expect(put.headers['x-amz-content-sha256']).toBe(sha)
        expect(put.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=[^/]+\/\d{8}\/[a-z0-9-]+\/s3\/aws4_request, SignedHeaders=[a-z0-9;-]+, Signature=[0-9a-f]{64}$/)
      } finally {
        r.done()
      }
    }
  })
})

describe.skipIf(live || recorded)('s3 put-get — no recording yet', () => {
  it.skip('replays tests/contract/s3/fixtures/put-get.json once it is recorded from MinIO or the staging bucket', () => {})
})

describe.skipIf(!live)('s3 put-get — live', () => {
  it('runs against the endpoint the environment names', async () => {
    await SCENARIOS['put-get']!()
  })
})
