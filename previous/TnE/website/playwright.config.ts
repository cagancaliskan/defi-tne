import { defineConfig, devices } from '@playwright/test'

/* The gates. §16 Phase 8.

   Served by scripts/dev/serve.mjs rather than `next start`, because that server applies
   the real §12 header set and does the clean-URL mapping a static host does. Testing
   against `next start` would test a server this site never runs on. */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['line']] : [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4321',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node scripts/dev/serve.mjs',
    url: 'http://127.0.0.1:4321/',
    reuseExistingServer: true,
    timeout: 30_000,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // 320px is the §18 launch check: the narrowest width anyone actually uses.
    { name: 'mobile-320', use: { ...devices['Desktop Chrome'], viewport: { width: 320, height: 720 } } },
  ],
})
