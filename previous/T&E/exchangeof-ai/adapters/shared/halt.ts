/* THE CB7 GATE FOR REAL ADAPTERS (08 §11; critic A9; Round 4 · Part 3 · Stage A, lane L1; plan "halt (CB7 gate through
   `asStaff`)").

   A credential-store compromise halts secret reads globally: a row in `ops.halt` with scope `secret_reads` or `all`
   and no `restored_at`. While one is open, `SecretStore.withSecret` refuses, every ingest that needs a credential
   stops, and the refusal is what /compliance/halts shows. The mock vault asks this on its own connection
   (adapters/mock/db.ts `assertNoHalt`, which fails closed when its login role cannot see the table — SEC-055). A
   real adapter has no mock schema and no login-role policy to lean on, so it asks as `app_staff` through
   `asStaff` — the role the compliance pages read halts with — inside its own short transaction, BEFORE it reads a
   secret or calls a vendor (L7's `withSecret` = halt gate → read → decrypt → callback → zero).

   Fails closed: a read that throws is a refusal (`HaltError` with scope `unknown`), never "no halt". */
import { HaltError } from '@/adapters/errors'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'

/** The halt scopes that close the vault. CB7 is `secret_reads`; `all` is the global stop. */
export const SECRET_READ_HALT_SCOPES = ['secret_reads', 'all'] as const

export type OpenHalt = { id: string; scope: string }

/** The first open halt covering any of `scopes`, or null. Throws `HaltError('unknown')` when the read itself fails. */
export async function openHaltAsStaff(scopes: readonly string[]): Promise<OpenHalt | null> {
  if (scopes.length === 0) return null
  try {
    // `in ${list}`, not `= any(${list})`: drizzle renders an array parameter as a list `($1, $2)`, which `any()` refuses
    // (it wants an array) — so the gate failed closed on every read until lane L7's database test called it (12 Oct).
    const found = await asStaff(null, (tx) =>
      rows<OpenHalt>(
        tx,
        raw`select id::text as id, scope::text as scope from ops.halt where restored_at is null and scope::text in ${[...scopes]} order by halted_at limit 1`,
      ),
    )
    return found[0] ?? null
  } catch {
    throw new HaltError('unknown', 'unreadable')
  }
}

/** Throw `HaltError` if a halt covering any of `scopes` is open (or the gate cannot tell). */
export async function assertNoHaltAsStaff(scopes: readonly string[] = SECRET_READ_HALT_SCOPES): Promise<void> {
  const halt = await openHaltAsStaff(scopes)
  if (halt) throw new HaltError(halt.scope, halt.id)
}
