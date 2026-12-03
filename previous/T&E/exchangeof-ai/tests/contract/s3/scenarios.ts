/* The S3 contract scenarios (Round 4 · Part 3 · Stage A, lane L7; CONNECT LIST rows 3–4; tests/contract/README.md).
   Each calls the REAL adapter (adapters/real/aws/s3.ts) exactly as tests/contract/s3/s3.test.ts does, so
   scripts/record-vendor.ts can record it against MinIO (dev tier, loopback) or the staging bucket:

     RECORD_VENDOR=1 APP_ENV=dev ADAPTER_BLOBS=real S3_ENDPOINT=http://127.0.0.1:9000 S3_BUCKET_DOCUMENTS=te-documents \
       pnpm tsx scripts/record-vendor.ts s3 put-get --source "MinIO <release>, docker compose --profile minio, 127.0.0.1"

   The payload is a fixed, harmless text (a fixture is committed, and the scrubber reads response bodies as text). */
import { createS3Blobs } from '@/adapters/real/aws/s3'

export const S3_PAYLOAD = 'occurred_on,provider,model,quantity,unit,cost,currency\n2026-09-01,anthropic,claude,10,mtok,1.00,USD\n'
export const S3_PREFIX = 'contract/s3/usage-csv'

export const SCENARIOS: Record<string, () => Promise<void>> = {
  /** HEAD (absent) → PUT with the checksum → HEAD (present) → GET → GET of a key that is not there. */
  'put-get': async () => {
    const blobs = createS3Blobs()
    const put = await blobs.put(S3_PREFIX, new TextEncoder().encode(S3_PAYLOAD), 'text/csv')
    if (!(await blobs.exists(put.storageKey))) throw new Error('s3 put-get: the object is not there after the PUT')
    const back = await blobs.get(put.storageKey)
    if (!back || new TextDecoder().decode(back) !== S3_PAYLOAD) throw new Error('s3 put-get: the object read back differs')
    if ((await blobs.get(`${S3_PREFIX}/${'0'.repeat(64)}`)) !== null) throw new Error('s3 put-get: a missing key answered bytes')
  },
}
