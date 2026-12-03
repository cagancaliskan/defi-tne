/* Playwright global setup (P6): the run starts from the `gate` scenario — the walkthrough's demo set
   (db/seed/demo-set.ts) plus one `coverage-<role>` seat per role it lacks (db/seed/scenario.ts;
   Round 3 · Gate prep), so the smoke sweep opens every page as every role. The reset itself is
   `resetWalkthroughDatabase()` (e2e/fixtures/db.ts), which passes `--scenario=gate` and SEED_SCENARIO=gate.

   `pnpm db:reset --scenario=gate --e2e` (truncate → migrate → every area seed in SEED_ORDER →
   db/seed/walkthrough.ts, which fails loudly if a precondition of the demo does not hold),
   then the cached sessions are forgotten, because the truncate removed the rows they named.
   Sessions are minted lazily, per seeded user, through Better Auth's own sign-in API
   (e2e/fixtures/auth.ts) — never by copying a cookie.

   The database is the run's own, `exchangeof_ai_e2e` (scripts/lib/e2e-database.ts): created
   here if `pnpm db:e2e:create` has not been run, and refused unless its name ends in `_e2e`.

   `E2E_SKIP_RESET=1` skips the reset for a local re-run against a database you have just
   reset yourself; the gate never sets it. */
import { assertE2eTarget, ensureE2eDatabase } from '../scripts/lib/e2e-database'
import { clearStorageStates } from './fixtures/auth'
import { resetWalkthroughDatabase } from './fixtures/db'

export default async function globalSetup(): Promise<void> {
  assertE2eTarget()
  await ensureE2eDatabase()
  if (process.env.E2E_SKIP_RESET) {
    clearStorageStates()
    return
  }
  resetWalkthroughDatabase()
}
