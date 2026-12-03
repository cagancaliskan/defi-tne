/* The demo clock is a test-environment pin, not a default: the app now runs on the real date
   unless MOCK_CLOCK=1 (round 3), and the journeys, the clock-isolation fixture and the
   walkthrough offsets all assume the pinned one. Set first thing, before anything in this file
   or a fixture reads them; the webServer below gets the same pair explicitly. */
process.env.MOCK_CLOCK = '1'
process.env.CLOCK_EPOCH ??= '2026-09-14T09:00:00Z'

import 'dotenv/config'
import { defineConfig, devices } from '@playwright/test'

import { applyE2eDatabase } from './scripts/lib/e2e-database'

/* The gate's own database. DATABASE_URL / _MIGRATOR_ / _SUPERUSER_ / _AUTH_ are pointed at
   `exchangeof_ai_e2e` (E2E_DATABASE_URL … override; scripts/lib/e2e-database.ts) here, in the
   process every fixture, subprocess (`pnpm db:reset`, `pnpm clock`, `pnpm jobs`) and the
   production server below inherit from, so the founder's preview database is never reset. */
applyE2eDatabase()

/* The journeys run against a PRODUCTION build (`pnpm build && pnpm start`) with every
   adapter mocked and the clock pinned, in both locales, plus an axe project. Never
   `reuseExistingServer`: a test that passes against whatever happened to be on :3000 is
   not a test.

   One worker. Every journey reads and writes the same database (the walkthrough scenario on
   :5432), so two journeys running at once would each be testing the other's side effects.
   e2e/global-setup.ts resets the scenario (in the run's own database, exchangeof_ai_e2e) before the run; e2e/journeys/full-lifecycle.spec.ts
   resets it again around itself (its steps are one-time events). Sessions are minted per
   seeded user through Better Auth's API (e2e/fixtures/auth.ts). e2e/routes.ts is the page map
   the smoke sweep walks.

   Between files, e2e/fixtures/isolation.ts (`isolateJourney(test)` at the top of every
   journey) puts the business clock and the parked clocks back on the walkthrough offsets
   before and after the file, so a journey that moves the clock (admin.spec.ts) cannot shift
   "now" under a later one. With one worker, no parallelism and no retries, the order is the
   file order and the same on every run (tests/perimeter/journey-isolation.test.ts). */
const PORT = 3100 // 3000 is the live dev server (COMMON rule 11); the journeys build+start their own on 3100
// localhost, not 127.0.0.1: Better Auth checks the request origin against BETTER_AUTH_URL
const HOST = `http://localhost:${PORT}`

const mockEnv = {
  NODE_ENV: 'production',
  // A production BUILD running as the dev TIER (lib/env/app-env.ts): adapters/select.ts refuses a mock in the
  // production tier, and
  // ops.clock_override's trigger refuses a write unless app.env = 'dev' (withSession sets it
  // from APP_ENV): the journeys move the demo clock through /admin/clock, so 'dev', not 'test'.
  APP_ENV: 'dev',
  BETTER_AUTH_URL: HOST,
  /* Every adapter switch named, as staging and production name them (Round 4 · Part 3, adapters/select.ts): the
     journeys run on the mocks, said out loud. The MOCK_* aliases below stay honoured in the dev tier and are kept for
     the modules that still read them (lib/auth/personal-texts.ts `mockBundleInForce`). */
  ADAPTER_PROVIDERS: 'mock', ADAPTER_SECRETS: 'mock', ADAPTER_KYB: 'mock', ADAPTER_SANCTIONS: 'mock', ADAPTER_DOMAIN_PROOF: 'mock',
  ADAPTER_LIVENESS: 'mock', ADAPTER_ESIGN: 'mock', ADAPTER_PAYMENTS: 'mock', ADAPTER_INVOICING: 'mock', ADAPTER_MAILER: 'mock',
  ADAPTER_PAGER: 'mock', ADAPTER_FX: 'mock', ADAPTER_BLOBS: 'mock', ADAPTER_ATTESTATION: 'mock',
  MOCK_PROVIDERS: '1', MOCK_SECRET_STORE: '1', MOCK_KYB: '1', MOCK_SANCTIONS: '1', MOCK_DOMAIN_PROOF: '1',
  MOCK_LIVENESS: '1', MOCK_ESIGN: '1', MOCK_PAYMENTS: '1', MOCK_INVOICING: '1', MOCK_MAILER: '1',
  MOCK_PAGER: '1', MOCK_FX: '1', MOCK_BLOBS: '1', MOCK_ATTESTATION: '1', MOCK_CLOCK: '1',
  CLOCK_EPOCH: process.env.CLOCK_EPOCH ?? '2026-09-14T09:00:00Z',
  LOG_REDACT: '1',
  // the e2e database (applyE2eDatabase above); the production server must not read `.env`'s
  ...Object.fromEntries(
    (['DATABASE_URL', 'DATABASE_MIGRATOR_URL', 'DATABASE_SUPERUSER_URL', 'DATABASE_AUTH_URL'] as const)
      .filter((k) => process.env[k])
      .map((k) => [k, process.env[k] as string]),
  ),
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['line'], ['html', { open: 'never' }]] : [['list']],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: HOST,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `pnpm ports ${PORT} && pnpm build && pnpm start -p ${PORT}`,
    url: `${HOST}/en`,
    reuseExistingServer: false,
    timeout: 300_000,
    env: { ...mockEnv, PORT: String(PORT) },
  },
  projects: [
    { name: 'en', use: { ...devices['Desktop Chrome'], locale: 'en-US' }, testMatch: /journeys\/.*\.spec\.ts/ },
    { name: 'tr', use: { ...devices['Desktop Chrome'], locale: 'tr-TR' }, testMatch: /journeys\/.*\.spec\.ts/ },
    // `pnpm test:a11y`: the axe + keyboard pass over the walkthrough pages, both locales in one project.
    { name: 'a11y', use: { ...devices['Desktop Chrome'] }, testMatch: /(journeys\/a11y|a11y\/.*)\.spec\.ts/ },
  ],
})
