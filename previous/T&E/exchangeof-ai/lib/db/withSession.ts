/* Every database read and write in the application goes through here. Nothing else opens
   a transaction; nothing else sets a GUC (ADR-10, Invariant 14).

   One call does four things, in one transaction, and they are all `LOCAL` so the pooled
   connection is clean again at COMMIT:

     1. SET LOCAL ROLE     the DB role for the session (`dbRoleFor`): its org_type's, except
                           that compliance and head_compliance run as app_compliance (LP-6,
                           ADR-0012) — app_staff plus the case tables. The runtime login role
                           (app_login) owns nothing; the policies are written against
                           app_tenant / app_staff / app_index / app_regulator.
     2. app.tenant_id      what `core.current_tenant()` reads — the RLS boundary. A
                           connection that has not been through withSession has it unset,
                           so `tenant_id = core.current_tenant()` is NULL = false and a
                           leaked query returns zero rows rather than everything.
     3. app.user_id / app.role   the actor the DB triggers stamp into state-event rows.
     4. app.now / app.env  the clock (ADR-17) and the dev gate on ops.clock_override.

   Usage (a Server Action):

     await withSession(ctx, async (tx) => {
       const rows = await tx.select().from(commitment)      // own tenant only, by policy
       …
     })

   `withStaff`, `withIndex`, `withRegulator` are the same thing with the org_type fixed,
   for jobs and staff tools that have no customer tenant. */
import { sql } from 'drizzle-orm'
import type { PgTransaction } from 'drizzle-orm/pg-core'
import type { OrgType } from '@/domain/enums'
import { clock } from '@/lib/clock'
import { db } from '@/lib/db/client'
import { appEnv as tierOf } from '@/lib/env/app-env'

/** ADR-10 §2.2: org_type → the role the transaction runs as. */
export const DB_ROLE_BY_ORG_TYPE = {
  customer: 'app_tenant',
  provider: 'app_tenant',
  te_staff: 'app_staff',
  benchmark_admin: 'app_index',
  regulator_readonly: 'app_regulator',
} as const satisfies Record<OrgType, string>

/** The staff seats that run as `app_compliance` (0907): the compliance function reads the case
 *  tables and columns app_staff no longer holds. Every other te_staff seat stays app_staff. */
export const COMPLIANCE_DB_SEATS: ReadonlySet<string> = new Set(['compliance', 'head_compliance'])

export type DbRole = (typeof DB_ROLE_BY_ORG_TYPE)[OrgType] | 'app_compliance'

export interface SessionContext {
  /** Better Auth's active organization = `core.tenant.id`. Null only for platform jobs. */
  tenantId: string | null
  userId: string | null
  orgType: OrgType
  /** The role slug from `auth.member.role` (`desk`, `index_admin`, `owner`, …). */
  role: string | null
  /** `dev` | `test` | `production`. Only `dev` may touch ops.clock_override. */
  env?: string
  /** Only `asComplianceJob` (lib/queries/compliance/sql.ts) sets it: a compliance job has no
   *  seat, and runs as the compliance function. A closed union, never user input, and honoured
   *  for te_staff only. (Not `dbRole`: a `TenantContext` already carries that name, for the
   *  role its org type maps to.) */
  jobDbRole?: 'app_compliance'
}

/* The transaction handle callers receive. Deliberately structural: P2 and wave 2 pass it
   to query modules without importing the whole drizzle type surface. */
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
export type AnyTx = PgTransaction<never, never, never> | Tx

const ROLE_NAMES = new Set<string>([...Object.values(DB_ROLE_BY_ORG_TYPE), 'app_compliance'])

/** The DB role a transaction runs as: the org type's (ADR-10), except that a compliance seat —
 *  or a compliance job, by `ctx.jobDbRole` — runs as `app_compliance` (LP-6, ADR-0012).
 *  Undefined for an unknown org type: `withSession` refuses before touching the database. */
export function dbRoleFor(ctx: Pick<SessionContext, 'orgType' | 'role' | 'jobDbRole'>): DbRole | undefined {
  const byOrg: DbRole | undefined = DB_ROLE_BY_ORG_TYPE[ctx.orgType]
  if (byOrg !== 'app_staff') return byOrg
  if (ctx.jobDbRole === 'app_compliance' || (ctx.role !== null && COMPLIANCE_DB_SEATS.has(ctx.role))) return 'app_compliance'
  return byOrg
}

/* `app.env` is the TIER (lib/env/app-env.ts: dev · staging · production; Round 4 · Part 3, ADR-0017 §3 decision 1), so
   SQL asks the same question TypeScript asks: `ops.clock_override`'s trigger refuses a write unless it is 'dev', and
   `core.current_env()` reads it. A context may still pin its own (`ctx.env`, the tests). */
function appEnv(ctx: SessionContext): string {
  return ctx.env ?? tierOf()
}

/**
 * Run `fn` inside one transaction as the DB role for `ctx` (`dbRoleFor`), with the RLS GUCs set.
 * Throws before touching the database if the org type is unknown — fail closed.
 */
export async function withSession<T>(ctx: SessionContext, fn: (tx: Tx) => Promise<T>): Promise<T> {
  const dbRole = dbRoleFor(ctx)
  if (!dbRole || !ROLE_NAMES.has(dbRole)) {
    throw new Error(`withSession: unknown org_type ${JSON.stringify(ctx.orgType)} — no database role to assume.`)
  }
  return db.transaction(async (tx) => {
    // The role name is from the closed set above, never from user input.
    await tx.execute(sql.raw(`SET LOCAL ROLE ${dbRole}`))
    await tx.execute(sql`
      SELECT set_config('app.tenant_id', ${ctx.tenantId ?? ''}, true),
             set_config('app.user_id',   ${ctx.userId ?? ''}, true),
             set_config('app.role',      ${ctx.role ?? ''}, true),
             set_config('app.org_type',  ${ctx.orgType}, true),
             set_config('app.env',       ${appEnv(ctx)}, true),
             set_config('app.now',       ${clock().iso()}, true)
    `)
    return fn(tx)
  })
}

/** te_staff. `tenantId` stays null: staff policies are `USING (true)` for SELECT. */
export function withStaff<T>(ctx: Omit<SessionContext, 'orgType' | 'tenantId'> & { tenantId?: string | null }, fn: (tx: Tx) => Promise<T>) {
  return withSession({ ...ctx, tenantId: ctx.tenantId ?? null, orgType: 'te_staff' }, fn)
}

/** benchmark_admin. Default-deny on register/desk/market except the barrier views (ADR-10). */
export function withIndex<T>(ctx: Omit<SessionContext, 'orgType' | 'tenantId'> & { tenantId?: string | null }, fn: (tx: Tx) => Promise<T>) {
  return withSession({ ...ctx, tenantId: ctx.tenantId ?? null, orgType: 'benchmark_admin' }, fn)
}

/** regulator_readonly. SELECT everywhere, no grant to write anything. */
export function withRegulator<T>(ctx: Omit<SessionContext, 'orgType' | 'tenantId'> & { tenantId?: string | null }, fn: (tx: Tx) => Promise<T>) {
  return withSession({ ...ctx, tenantId: ctx.tenantId ?? null, orgType: 'regulator_readonly' }, fn)
}
