#!/usr/bin/env tsx
/* `pnpm db:e2e:create` — make the end-to-end run's own database, `exchangeof_ai_e2e`
   (scripts/lib/e2e-database.ts), if it is missing, and migrate it if the schema is not there (the gate's reset migrates it from then on).

   The gate (`pnpm test:e2e` / `test:a11y`) resets this database, never the one `.env` names,
   so it can run while the founder is looking at the preview. Idempotent: running it twice
   creates nothing the second time. The gate's own global setup calls the same function, so
   this command is only needed to make the database before the first run. */
import 'dotenv/config'
import { applyE2eDatabase, assertE2eTarget, databaseOf, ensureE2eDatabase } from './lib/e2e-database'

async function main() {
  applyE2eDatabase()
  assertE2eTarget()
  const created = await ensureE2eDatabase(process.env, (s) => console.log(s))
  console.log(`  db:e2e:create: ${databaseOf(process.env.DATABASE_SUPERUSER_URL as string)} ${created ? 'created and migrated' : 'already exists'}`)
}

main().then(
  () => process.exit(0),
  (err: unknown) => {
    console.error(`\n  db:e2e:create failed: ${err instanceof Error ? err.message : String(err)}\n`)
    process.exit(1)
  },
)
