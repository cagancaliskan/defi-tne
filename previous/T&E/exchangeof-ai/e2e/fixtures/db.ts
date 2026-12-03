/* The journeys' two database doors.

   1. `resetWalkthroughDatabase()` — `pnpm db:reset --scenario=gate --e2e`, the one
      scenario every area agreed to (P6), against the run's own database `exchangeof_ai_e2e`
      (scripts/lib/e2e-database.ts; playwright.config.ts points DATABASE_* at it, so the
      founder's preview database is never reset by the gate). The reset IS the fixture: truncate → migrate →
      seed, every timestamp relative to CLOCK_EPOCH. It forgets the cached sessions too,
      because the truncate removed the rows they name.
   2. `readDb(fn)` — a READ-ONLY look at the rows a page claims to have written (the audit
      row behind a refusal, the slice a form created). It runs as the cluster superuser
      because the question "did the application write this row?" must not be answered
      through the same RLS policy that decides what the application can see. It never
      writes: every call runs inside `BEGIN READ ONLY`. DATABASE_SUPERUSER_URL is the e2e
      database's by the time any fixture runs (playwright.config.ts). */
import 'dotenv/config'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import postgres from 'postgres'

import { clearStorageStates } from './auth'

const ROOT = join(__dirname, '..', '..')

export function resetWalkthroughDatabase(): void {
  // `gate` = the walkthrough plus one seat per role the demo set lacks (db/seed/scenario.ts;
  // round 3, Stage 3): the smoke sweep opens every page as every role.
  execFileSync('pnpm', ['db:reset', '--scenario=gate', '--e2e'], {
    cwd: ROOT,
    env: { ...process.env, CONFIRM_DB_RESET: '1', SEED_SCENARIO: 'gate' },
    stdio: process.env.E2E_RESET_LOG ? 'inherit' : 'pipe',
    timeout: 600_000,
  })
  clearStorageStates()
}

type Sql = ReturnType<typeof postgres>

export async function readDb<T>(fn: (sql: Sql) => Promise<T>): Promise<T> {
  const url = process.env.DATABASE_SUPERUSER_URL
  if (!url) throw new Error('e2e/fixtures/db: DATABASE_SUPERUSER_URL is not set (copy .env.example to .env)')
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} })
  try {
    return (await sql.begin('read only', (tx) => fn(tx as unknown as Sql))) as T
  } finally {
    await sql.end({ timeout: 5 })
  }
}

/** The highest audit id right now. `ops.audit_event.at` is BUSINESS time (ops.now(), pinned
 *  by the demo clock), so "written after this moment" is asked by id, never by timestamp. */
export async function auditHighWater(): Promise<number> {
  return readDb(async (sql) => Number((await sql<{ id: string | null }[]>`SELECT max(id)::text AS id FROM ops.audit_event`)[0]?.id ?? 0))
}

export type AuditRow = { id: string; action: string; resource_type: string | null; resource_id: string | null; actor_user_id: string | null; detail: Record<string, unknown> }

/** Audit rows for `action` written after `afterId` (a refusal page's evidence). */
export async function auditRowsAfter(action: string | string[], afterId: number): Promise<AuditRow[]> {
  const actions = Array.isArray(action) ? action : [action]
  return readDb((sql) => sql<AuditRow[]>`
    SELECT id::text, action, resource_type, resource_id, actor_user_id::text, detail FROM ops.audit_event
     WHERE action = ANY(${actions}::text[]) AND id > ${afterId}
     ORDER BY id DESC LIMIT 50`)
}
