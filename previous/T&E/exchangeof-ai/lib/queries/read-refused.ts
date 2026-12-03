/* THE QUERY BELT — a staff read names its verb and refuses before it opens a transaction
   (25 Sep 2026, founder answer 5; ADR-0012 staff least privilege).

   The page gate (components/auth/customer-gate.tsx, `PAGE_READ` in lib/auth/page-read.ts)
   decides which staff pages a seat opens. It is the first layer, and it is only as good as every
   page remembering to call it first. This is the second: every staff query in
   lib/queries/{desk,compliance,admin} runs through `readAsDesk` / `readAsCompliance` /
   `readAsAdmin` / `readAsRegulator` with the verbs it needs (lib/queries/staff-reads.ts is the
   registry), and `requireRead` throws here, before `withSession` is called, when the session
   holds none of them.

   THROW, DON'T ANSWER EMPTY. An empty sanctions list reads as "no open hits"; a query that
   answered a refused seat with no rows would render a false zero. Pages gate before they read,
   so a `ReadRefused` means a page that forgot its gate — an error digest in the tests, never a
   plausible empty table in production.

   `holdsVerb` is `can` (lib/auth/access.ts), restated from lib/auth/roles.ts the way `shellCan`
   restates it: a held session holds no verb, a seat whose role does not fit its organisation
   holds none, and an impersonated session keeps its reads only (only a customer seat is ever
   impersonated, and no customer role holds a staff read). Restated, not imported, because the
   staff `sql.ts` modules are loaded by the jobs runner outside Next, and access.ts reaches the
   session, Better Auth and the shell. tests/perimeter/staff-reads.test.ts holds the two equal
   for every role, organisation type, verb, hold and impersonation flag. */
import { isReadVerb, permits, type Permission, type Role } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'

/** `can(session, p)`, restated (see above). */
export function holdsVerb(session: Pick<AppSession, 'role' | 'orgType' | 'hold' | 'impersonatedBy'>, p: Permission): boolean {
  if (session.hold) return false
  if (!permits(session, p)) return false
  return (session.impersonatedBy ?? null) === null || isReadVerb(p)
}

/** Thrown by `requireRead` when the session holds none of the read's verbs. `need` is the
 *  read's any-of list; `role` the seat that asked. */
export class ReadRefused extends Error {
  readonly code = 'read_refused' as const
  constructor(
    readonly need: readonly Permission[],
    readonly role: Role | null,
  ) {
    super(`read_refused: ${role ?? 'no role'} holds none of ${need.join(', ')}`)
    this.name = 'ReadRefused'
  }
}

/** Throws `ReadRefused` unless the session holds one of `anyOf`. An empty list is a programming
 *  error, not an open door: a read with no verb opens for nobody. */
export function requireRead(session: AppSession, anyOf: readonly Permission[]): void {
  if (anyOf.length === 0) throw new ReadRefused(anyOf, session.role)
  if (!anyOf.some((p) => holdsVerb(session, p))) throw new ReadRefused(anyOf, session.role)
}

/** True for a `ReadRefused`, across module copies (instanceof alone is not enough under a
 *  bundler that duplicates the module). */
export function isReadRefused(e: unknown): e is ReadRefused {
  return e instanceof ReadRefused || (typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'read_refused')
}
