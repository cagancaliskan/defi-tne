/* STAGING PROOF · Sentry, server-only (CONNECT LIST row 35; Round 4 · Part 3 · Stage A, lane L8; ADR-0017 §3 decision 14
   — written now, run by hand in stage B with SENTRY_DSN set on the staging project, F15).

   Skipped unless STAGING_URL names the staging deployment. What the browser can prove, it proves here: a signed-out
   page makes no request to any other origin — no Sentry SDK, no tunnel, no beacon (instrumentation.ts starts Sentry in
   the Node.js runtime only, and there is no client config). What only Sentry can show is checked by hand and recorded
   on row 35: an error raised on staging arrives as one event with no cookie, header, body, query string, user or e-mail
   address, and every credential shape redacted (lib/log.ts redactEvent). */
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''

test.skip(!STAGING_URL, 'a staging proof: set STAGING_URL (stage B)')
test.use({ baseURL: STAGING_URL })

test('a signed-out page asks no other origin for anything (no browser telemetry)', async ({ page }) => {
  const origin = new URL(STAGING_URL).origin
  const elsewhere: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    if (u.protocol.startsWith('http') && u.origin !== origin) elsewhere.push(u.host)
  })
  await page.goto('/en/login')
  await page.waitForLoadState('networkidle')
  expect(elsewhere).toEqual([])
  expect(await page.evaluate(() => Object.keys(window).filter((k) => /sentry/i.test(k)))).toEqual([])
})
