/* STAGING PROOF · the database (CONNECT LIST row 1; Round 4 · Part 3 · Stage A, lane L8 — written now, run by hand in
   stage B against the staging deployment on its own Neon project, aws-eu-central-1, F13).

   Skipped unless STAGING_URL names the staging deployment (never a key in this file). What it proves through the
   deployment's own door: /api/health answers 200 with the database `ok` over the pooled endpoint (lib/db/urls.ts:
   app_login, sslmode=verify-full), the tier `staging`, and the migration head and count the checkout has on disk — the
   staging database is exactly as `pnpm db:migrate` left it on the direct endpoint. Record the run date on row 1. */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'

const STAGING_URL = process.env.STAGING_URL ?? ''

test.skip(!STAGING_URL, 'a staging proof: set STAGING_URL (stage B)')
test.use({ baseURL: STAGING_URL })

test('the staging database answers, as staging, at the migration head on disk', async ({ request }) => {
  const files = readdirSync(join(process.cwd(), 'db', 'migrations')).filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f)).sort()
  const res = await request.get('/api/health')
  expect(res.status()).toBe(200)
  expect(res.headers()['cache-control']).toContain('no-store')
  const body = (await res.json()) as { tier: string; database: string; migrations: { head: string; applied: number } }
  expect(body.tier).toBe('staging')
  expect(body.database).toBe('ok')
  expect(body.migrations).toEqual({ head: files[files.length - 1], applied: files.length })
})
