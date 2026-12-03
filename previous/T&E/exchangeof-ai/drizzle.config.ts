/* drizzle-kit is used for `check` and introspection ONLY. It is never allowed to `push`:
   the hand-written SQL in db/migrations is the truth (every CHECK, trigger, EXCLUDE,
   policy, GRANT and deferred constraint trigger lives there and drizzle cannot express
   them), and lib/db/schema/*.ts is a typed mirror of it. tests/db/schema-drift.test.ts is
   what keeps the two honest.

   `pnpm dlx drizzle-kit check` validates the mirror; `pnpm dlx drizzle-kit introspect`
   regenerates a draft after a migration lands. Neither is wired into a package script,
   deliberately — there is no command in this repository that can rewrite the database from
   TypeScript. */
import 'dotenv/config'
import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'postgresql',
  schema: './lib/db/schema/index.ts',
  out: './db/.drizzle-introspect',
  schemaFilter: ['auth', 'core', 'register', 'desk', 'market', 'index', 'compliance', 'ledger', 'ops'],
  entities: { roles: true },
  dbCredentials: { url: process.env.DATABASE_MIGRATOR_URL ?? '' },
  verbose: true,
  strict: true,
})
