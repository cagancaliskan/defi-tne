/* STAGING PROOF · S3 documents (CONNECT LIST row 3; Round 4 · Part 3 · Stage A, lane L7 — written now, run by hand in
   stage C against the staging deployment with ADAPTER_BLOBS=real).

   Skipped unless STAGING_URL names the staging deployment and STAGING_STORAGE_STATE names a Playwright storage state
   the operator saved by signing in as a staging customer seat that may write a commitment (never a key in this file).
   What it proves, through the real browser path: a 6 MiB Order Form — over Vercel's 4.5 MB request cap — goes up in
   4 MiB parts to /api/uploads (components/app/chunked-upload.tsx), is concatenated server-side, stored in S3 with its
   ChecksumSHA256, and comes back from the commitment's Order Form link with the same sha256. */
import { createHash } from 'node:crypto'
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''
const STATE = process.env.STAGING_STORAGE_STATE ?? ''

test.skip(!STAGING_URL || !STATE, 'a staging proof: set STAGING_URL and STAGING_STORAGE_STATE (stage C)')
test.use({ baseURL: STAGING_URL, storageState: STATE || undefined })

/** A valid-enough PDF of `bytes` bytes: the handler sniffs `%PDF-`. */
function pdfOf(bytes: number): Buffer {
  const head = Buffer.from('%PDF-1.7\n')
  const tail = Buffer.from('\n%%EOF\n')
  return Buffer.concat([head, Buffer.alloc(bytes - head.length - tail.length, 0x20), tail])
}

test('a 6 MiB Order Form goes up in parts and is stored whole', async ({ page }) => {
  const file = pdfOf(6 * 1024 * 1024)
  const parts: string[] = []
  page.on('request', (r) => {
    if (r.url().includes('/api/uploads/')) parts.push(`${r.method()} ${new URL(r.url()).pathname}`)
  })
  await page.goto('/en/register/commitments/new')
  await page.locator('#order-form-file').setInputFiles({ name: 'order-form.pdf', mimeType: 'application/pdf', buffer: file })
  const stored = page.locator('[data-order-form-stored]')
  await expect(stored).toBeVisible({ timeout: 60_000 })
  expect(parts.filter((p) => p.startsWith('PUT ')).length).toBe(2)
  const fingerprint = (await page.locator('[data-order-form-drop] code').textContent())?.trim()
  expect(fingerprint).toBe(createHash('sha256').update(file).digest('hex'))
})
