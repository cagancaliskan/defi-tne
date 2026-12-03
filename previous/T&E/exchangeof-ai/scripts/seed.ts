#!/usr/bin/env tsx
/* `pnpm db:seed [--scenario=default|walkthrough|gate] [--only <name[,name]>]`.

   Idempotent: every insert is keyed on a stable uuid (db/seed/ids.ts) with ON CONFLICT, so
   running it twice changes nothing.

   --scenario   `default` | `walkthrough` | `gate` (db/seed/scenario.ts; P6's reset passes it).
                `gate` is `walkthrough` plus the coverage-<role> seats, used by the e2e reset.
   --only       run just these seed files (names as in db/seed/registry.ts SEED_ORDER, or any
                other db/seed/<name>.ts), still in dependency order. The files they depend on
                must already have run once — `--only` narrows a re-run, it does not build a
                database from nothing. An unknown name is refused. Repeatable and
                comma-separated: `--only register,desk` = `--only register --only desk`. */
import 'dotenv/config'
import { parseSeedArgs, runSeed } from '../db/seed/index'

let args: ReturnType<typeof parseSeedArgs>
try {
  args = parseSeedArgs(process.argv.slice(2))
} catch (err) {
  console.error(`\n  db:seed: ${err instanceof Error ? err.message : String(err)}\n`)
  process.exit(2)
}
if (args.scenario) process.env.SEED_SCENARIO = args.scenario

runSeed({ only: args.only })
  .then(() => {
    console.log('  db:seed: done')
    process.exit(0)
  })
  .catch((err: unknown) => {
    console.error(`\n  db:seed failed: ${err instanceof Error ? err.message : String(err)}\n`)
    if (err instanceof Error && err.stack) console.error(err.stack.split('\n').slice(1, 5).join('\n'))
    process.exit(1)
  })
