/* STAGING PROOF · the audit archive (CONNECT LIST row 4; Round 4 · Part 3 · Stage A, lane L7 — written now, run by hand
   in stage C against the staging deployment, whose S3_BUCKET_AUDIT has Object Lock with a short retention).

   Skipped unless STAGING_URL and STAGING_CRON_SECRET are set (the staging deployment's own CRON_SECRET, pasted into the
   operator's shell for the run — never into this file). It runs the hourly `audit_ship` job once and checks the job
   shipped to S3 rather than refusing: `detail.dir` is the bucket and `detail.refused` is null. The second half of the
   live proof — a DELETE of the shipped object is refused by Object Lock — is done in the AWS console and its version id
   recorded in docs/connect-list.md row 4. */
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''
const CRON = process.env.STAGING_CRON_SECRET ?? ''

test.skip(!STAGING_URL || !CRON, 'a staging proof: set STAGING_URL and STAGING_CRON_SECRET (stage C)')

test('audit_ship ships to the Object Lock bucket in the staging tier', async ({ request }) => {
  const res = await request.post(`${STAGING_URL}/api/jobs/audit_ship`, { headers: { authorization: `Bearer ${CRON}` } })
  expect(res.status()).toBe(200)
  const outcome = (await res.json()) as { detail?: { detail?: { dir?: string; refused?: string | null } } }
  const detail = outcome.detail?.detail ?? {}
  expect(detail.refused ?? null).toBeNull()
  expect(detail.dir ?? '').toMatch(/^s3:\/\/[a-z0-9.-]+\/audit-ship\/$/)
})
