/* The one database handle the mock adapters use, and the two things they all need: a
   deterministic id and the CB7 halt check.

   The handle is postgres.js on the application's login role, and every mock statement runs
   OUTSIDE the caller's transaction. That is deliberate: Stripe is not enlisted in your
   transaction either. `fundOnConsent` (ADR-04) has to handle "the collect succeeded and the
   transaction then rolled back", and a mock that quietly joined the caller's transaction
   would hide exactly that case.

   Ids are uuid v5 over the input that produced the row (`stableId`), never uuid v4: calling
   `collect` twice with one idempotency key must produce one row and one id, and a Playwright
   fixture must be able to name a payment before it exists. */
import { Decimal, dec } from '@/domain/decimal'
import { clock } from '@/lib/clock'
import { stableId } from '@/lib/ids'
import type { IsoZ } from '@/adapters/types'
import { HaltError } from '@/adapters/errors'

// Defined in adapters/errors.ts; re-exported where it always was.
export { HaltError }

import { adapterSql, setAdapterSql, type Sql } from '@/adapters/shared/db'

export type { Sql }

/** The mock adapters' connection — adapters/shared/db.ts's one handle (the token bucket and the CB7 gate read
 *  through it too). Lazily opened so importing an adapter never opens a pool. */
export function mockSql(): Sql {
  return adapterSql()
}

/** Tests inject a handle (the template-cloned database) instead of DATABASE_URL's. */
export function setMockSql(next: Sql | undefined): void {
  setAdapterSql(next)
}

/** `now`, as the one ISO-Z string every mock row is stamped with. */
export function nowIso(): IsoZ {
  return clock().iso()
}

/** A deterministic id for a mock row: uuid v5 of `<kind>:<key>` in the project namespace. */
export function mockId(kind: string, key: string): string {
  return stableId(`mock_${kind}`, key)
}

/* ── the CB7 gate (08 §11; critic A9) ────────────────────────────────────────────────
   A credential-store compromise halts secret reads globally. The halt is a row in
   `ops.halt` with scope `secret_reads` or `all` and no `restored_at`; while one is open
   `SecretStore.withSecret` refuses, every ingest that needs a credential stops, and the
   refusal is the visible behaviour on `/compliance/halts`. */
/* THE GATE FAILS CLOSED (SECURITY-R1 SEC-055, fix round; verifier 3 #4). This connection is
   `app_login`, which since SEC-055 no longer INHERITS the runtime roles: it sees `ops.halt` only
   through the `login_r` policy 1202 adds. Role memberships are cluster-wide, so a database that
   has 1201's SELECT grant but not 1202's policy — the live preview database, the day the test
   template was rebuilt — answered "no halt" to every question: RLS without a policy is zero
   rows, not an error, and the gate failed OPEN with a secret_reads halt standing. So before it
   reads, the gate asks whether it CAN see the table: row security off for this role, or a
   SELECT policy that names it (or PUBLIC). If neither, no halt could ever be seen, and the
   answer is a refusal — `policy_missing` — never "none". */
export const HALT_VISIBILITY_UNKNOWN = 'policy_missing'

async function haltsVisible(): Promise<boolean> {
  const [row] = await mockSql()<{ visible: boolean }[]>`
    SELECT (NOT row_security_active('ops.halt'::regclass))
        OR EXISTS (SELECT 1 FROM pg_catalog.pg_policies p
                    WHERE p.schemaname = 'ops' AND p.tablename = 'halt' AND p.cmd IN ('SELECT', 'ALL')
                      AND (p.roles @> ARRAY['public']::name[] OR p.roles @> ARRAY[current_user]::name[]))
           AS visible`
  return row?.visible === true
}

export async function openHalt(scopes: readonly string[]): Promise<{ id: string; scope: string } | null> {
  if (!(await haltsVisible())) return { id: 'none', scope: HALT_VISIBILITY_UNKNOWN }
  const rows = await mockSql()<{ id: string; scope: string }[]>`
    SELECT id, scope::text AS scope
      FROM ops.halt
     WHERE restored_at IS NULL
       AND scope::text = ANY(${scopes as string[]})
     ORDER BY halted_at
     LIMIT 1
  `
  return rows[0] ?? null
}

/** Throw if a halt covering any of `scopes` is open. */
export async function assertNoHalt(scopes: readonly string[]): Promise<void> {
  const halt = await openHalt(scopes)
  if (halt) throw new HaltError(halt.scope, halt.id)
}

/* ── numerics ────────────────────────────────────────────────────────────────────────
   postgres.js hands a NUMERIC back as a string, which is correct and lossless. These two
   helpers are the only conversion the mocks do, so no float ever exists. */
export function toDecimal(v: string | null): Decimal | null {
  return v === null ? null : dec(v)
}

export function money6(v: Decimal | string): string {
  return dec(v).toDP(6, Decimal.ROUND_HALF_EVEN).toString()
}

export function rate10(v: Decimal | string): string {
  return dec(v).toDP(10, Decimal.ROUND_HALF_EVEN).toString()
}

/* postgres.js hands a `jsonb` column back as its TEXT form on this connection
   configuration, not as a parsed value. Parsing it here — once, with a fallback — is the
   difference between a typed read and a `row.ubos.map is not a function` at runtime. */
export function fromJsonb<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T
    } catch {
      return fallback
    }
  }
  return value as T
}

/** postgres.js returns `timestamptz` as a Date; every mock hands ISO-Z strings outward. */
export function isoOf(v: Date | string | null): IsoZ | null {
  if (v === null) return null
  return typeof v === 'string' ? v : v.toISOString()
}

/** Non-null form, for columns declared NOT NULL. */
export function isoOfRequired(v: Date | string): IsoZ {
  return typeof v === 'string' ? v : v.toISOString()
}
