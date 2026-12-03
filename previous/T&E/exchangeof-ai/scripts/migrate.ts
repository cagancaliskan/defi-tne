#!/usr/bin/env tsx
/* `pnpm db:migrate` — apply db/roles.sql, then every db/migrations/NNNN_*.sql not yet
   recorded in ops.schema_migration. Idempotent: running it twice applies nothing. */
import 'dotenv/config'
import { join } from 'node:path'
import { migrate } from '../lib/db/migrate'

const root = process.cwd()

migrate({ migrationsDir: join(root, 'db', 'migrations'), rolesPath: join(root, 'db', 'roles.sql') })
  .then((r) => {
    console.log(`  db:migrate: ${r.applied.length} applied, ${r.skipped.length} already present`)
    process.exit(0)
  })
  .catch((err: unknown) => {
    console.error(`\n  db:migrate failed: ${err instanceof Error ? err.message : String(err)}\n`)
    if (err instanceof Error && err.stack) console.error(err.stack.split('\n').slice(1, 4).join('\n'))
    process.exit(1)
  })
