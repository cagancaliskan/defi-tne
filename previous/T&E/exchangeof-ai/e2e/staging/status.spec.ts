/* STAGING PROOF · the status page (CONNECT LIST row 36; Round 4 · Part 3 · Stage A, lane L8 — written now, run by hand
   in stage B once the Better Stack status page exists, F16).

   Skipped unless STAGING_URL names the staging deployment AND STATUS_PAGE_URL names the status page (an https origin
   the founder's account publishes, `status.<domain>`; never a key). What it proves: the page is up, and the reading it
   monitors — /api/health on the deployment — answers 200 with a status word the monitor understands (`ok` or
   `degraded`; `down` is a 503, which is what a monitor pages on). A test incident is opened and closed by hand and
   recorded on row 36. */
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''
const STATUS_PAGE_URL = process.env.STATUS_PAGE_URL ?? ''

test.skip(!STAGING_URL || !STATUS_PAGE_URL, 'a staging proof: set STAGING_URL and STATUS_PAGE_URL (stage B)')
test.use({ baseURL: STAGING_URL })

test('the status page is up and the reading it monitors answers', async ({ request }) => {
  expect(new URL(STATUS_PAGE_URL).protocol).toBe('https:')
  expect((await request.get(STATUS_PAGE_URL)).ok()).toBe(true)
  const res = await request.get('/api/health')
  expect(res.status()).toBe(200)
  expect(['ok', 'degraded']).toContain(((await res.json()) as { status: string }).status)
})
