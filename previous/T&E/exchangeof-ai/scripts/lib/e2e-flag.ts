/* Side-effect import for scripts that take `--e2e`: point the database variables at the e2e
   database BEFORE anything that reads them at import time (lib/db/client.ts, via the seed)
   is loaded. ES imports run in order, so a script puts this right after `dotenv/config`.
   Without the flag it does nothing. */
import { applyE2eDatabase, assertE2eTarget } from './e2e-database'

if (process.argv.includes('--e2e')) {
  applyE2eDatabase()
  assertE2eTarget()
}
