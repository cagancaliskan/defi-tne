/* How the provider package talks to the database. `raw`/`rows`/`toIso`/`toIsoDate`/
   `readOrNull` are P2's generic, provider-agnostic helpers (lib/queries/auth/sql.ts) —
   reused, not duplicated, the same convention every wave-2 package follows.

   Two transaction shapes, because a provider portal genuinely needs both:

     asProvider        the person's own session, as `app_tenant` (ADR-10) — RLS scopes every
                        read/write to rows addressed to this provider tenant
                        (`market.consent_request`/`consent_instrument`/`execution_confirmation`
                        /`slice`'s `provider_r` policies, 0013_rls.sql).

     asProviderStaff    a platform-context read for the handful of things RLS cannot scope
                         because the underlying table carries no `tenant_id` at all
                         (`desk.provider_record`, `desk.offer_ladder_entry` — provider-LEVEL,
                         not provider-tenant-level, per 0300_desk_provider.sql's own note) or
                         because the aggregate is deliberately cross-tenant
                         (`register.commitment`/`register.stranding_forecast`, for the
                         k-anonymised briefing). Every caller of this MUST resolve and filter
                         by the session's own `providerKind` first — see `providerKindFor()`
                         below — so a platform-context read never becomes a cross-provider
                         leak. This is the same "authorise precisely in TypeScript, then run
                         the broad-grant query" shape `lib/actions/transfers/actor.ts`'s
                         header comment describes for the Transfers package; a provider
                         session reading another provider's internal desk notes would be
                         exactly the cross-tenant read Invariant 14 exists to stop, and
                         `providerKindFor` is the one gate every such read goes through. */
import { asStaff, asTenant, raw, readOrNull, rows, toIso, toIsoDate } from '@/lib/queries/auth/sql'
import type { Tx } from '@/lib/queries/auth/sql'
import type { AppSession } from '@/lib/auth/session'

export { raw, rows, toIso, toIsoDate, readOrNull }
export type { Tx }

export class NotAProviderSession extends Error {
  constructor() {
    super('not_a_provider_session')
    this.name = 'NotAProviderSession'
  }
}

/** A provider tenant's own session, RLS-scoped to rows addressed to it. */
export function asProvider<T>(session: AppSession, fn: (tx: Tx) => Promise<T>): Promise<T> {
  if (!session.organizationId || session.orgType !== 'provider') throw new NotAProviderSession()
  return asTenant({ tenantId: session.organizationId, userId: session.userId, orgType: 'provider', role: session.role }, fn)
}

/** A platform-context read/write, for the tables `asProvider` cannot reach (see header).
 *  ALWAYS pair with `providerKindFor` and filter by the resolved kind — this function does
 *  not itself narrow anything. */
export function asProviderStaff<T>(session: AppSession, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return asStaff(session.userId, fn)
}

/** Which `register.provider_kind`(s) this session's tenant is the registered authority
 *  organisation for, via `market.consent_authority.provider_tenant_id` (19 §5). Read under
 *  the session's OWN tenant context — `market.consent_authority` carries no RLS of its own
 *  (0300's note), so this is a table-grant read, not a bypass. A tenant not linked to any
 *  authority row (a `provider_engineer`/`provider_viewer` seat whose org has no active
 *  authority yet) gets an empty list and every page renders its E0. */
export async function providerKindsFor(session: AppSession): Promise<string[]> {
  if (!session.organizationId || session.orgType !== 'provider') return []
  const found = await asProvider(session, (tx) =>
    rows<{ provider: string }>(tx, raw`select distinct provider::text from market.consent_authority where provider_tenant_id = ${session.organizationId}::uuid`),
  )
  return found.map((r) => r.provider)
}

/** The session's single provider kind, or null when the tenant has none (or more than one
 *  — the portal renders per-kind pages, so ambiguity is treated the same as "none yet" and
 *  the page names it). */
export async function primaryProviderKind(session: AppSession): Promise<string | null> {
  const kinds = await providerKindsFor(session)
  return kinds.length === 1 ? kinds[0]! : null
}
