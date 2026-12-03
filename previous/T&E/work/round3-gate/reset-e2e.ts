/* Reset the e2e database (exchangeof_ai_e2e ONLY) to the gate seed, exactly as Playwright's global setup does. */
import '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/node_modules/dotenv/config'
import { applyE2eDatabase, assertE2eTarget } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/scripts/lib/e2e-database'
import { resetWalkthroughDatabase } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/e2e/fixtures/db'
process.env.MOCK_CLOCK = '1'
process.env.CLOCK_EPOCH ??= '2026-09-14T09:00:00Z'
applyE2eDatabase()
assertE2eTarget()
console.log('target', (process.env.DATABASE_URL ?? '').replace(/\/\/.*@/, '//***@'))
resetWalkthroughDatabase()
console.log('reset done')
