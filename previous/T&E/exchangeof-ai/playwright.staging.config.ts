/* THE STAGING PROOFS (Round 4 · Part 3 · Stage A; CONNECT LIST "Proof path" column; docs/connect-list.md §1).

   `pnpm exec playwright test --config playwright.staging.config.ts`

   A second Playwright config, not a fourth project in playwright.config.ts, because that file's webServer (build and
   start :3100 on the mocks) and globalSetup (the e2e database reset) are top-level: Playwright runs both for every
   project it is asked for, and a staging proof needs neither. This config starts nothing, resets nothing and pins no
   clock: it drives the browser at STAGING_URL, the staging deployment an operator names, with a storage state that
   operator saved by signing in (each spec names its own, STAGING_STORAGE_STATE and the like; never a key in a file).

   Every spec under e2e/staging/ skips itself unless its variables are set, so this config lists them anywhere and runs
   them nowhere by accident. One worker, no retries: a proof that passes on a retry is not a proof. Not a gate line:
   the orchestrator runs it by hand per vendor from stage C on (the connect list's "Proof path" rows), and CI never
   sets STAGING_URL. */
import 'dotenv/config'
import { defineConfig, devices } from '@playwright/test'

const STAGING_URL = (process.env.STAGING_URL ?? '').trim()

export default defineConfig({
  testDir: './e2e/staging',
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 0,
  reporter: [['list']],
  use: {
    // Empty when unset: every staging spec is skipped then, and `--list` still shows what would run.
    baseURL: STAGING_URL || undefined,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'staging', use: { ...devices['Desktop Chrome'] }, testMatch: /.*\.spec\.ts/ }],
})
