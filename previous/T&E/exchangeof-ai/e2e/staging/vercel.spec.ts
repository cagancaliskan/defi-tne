/* STAGING PROOF · hosting (CONNECT LIST row 2; Round 4 · Part 3 · Stage A, lane L8 — written now, run by hand in stage B
   against the staging Vercel project, region fra1, F12).

   Skipped unless STAGING_URL names the staging deployment. What it proves: the function answers from Frankfurt
   (Vercel's `x-vercel-id` names the regions a request passed through; vercel.json `regions: ["fra1"]`), the app renders
   with the house CSP (`connect-src 'self'`, rule 8), `/` lands on a locale, the job routes refuse a caller without the
   cron secret, and the Staging chip is in the shell (the tier is `staging`, lib/env/app-env.ts). */
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''

test.skip(!STAGING_URL, 'a staging proof: set STAGING_URL (stage B)')
test.use({ baseURL: STAGING_URL })

test('the staging deployment answers from fra1, with the house CSP, and keeps its job routes closed', async ({ request }) => {
  const login = await request.get('/en/login', { maxRedirects: 0 })
  expect(login.status()).toBe(200)
  expect(login.headers()['content-security-policy'] ?? '').toContain("connect-src 'self'")
  expect(login.headers()['x-vercel-id'] ?? '').toContain('fra1')

  const root = await request.get('/', { maxRedirects: 0 })
  expect([301, 302, 307, 308]).toContain(root.status())
  expect(root.headers().location ?? '').toMatch(/\/(en|tr)(\/|$)/)

  expect((await request.get('/api/jobs/retention', { maxRedirects: 0 })).status()).toBe(401)
})

test('the health reading says staging', async ({ request }) => {
  const body = (await (await request.get('/api/health')).json()) as { tier: string; status: string }
  expect(body.tier).toBe('staging')
  expect(['ok', 'degraded']).toContain(body.status)
})
