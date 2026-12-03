/* View-model for Provider › Requests (`/provider`) and its request sheet (Wave 5, W5-L4, 26 Sep
   2026; w5-staff-lists.md §4.7, §5.9–5.10). A page query of this lane (BUILD-SPEC-W3-7 V2: a new
   query file belongs to the lane that creates it).

     requestRows(session)        every consent request addressed to this provider, with what the
                                 list needs and `inbox()` never carried: the region, the SLICE's
                                 state (a consented request is a delivery to record only while
                                 the slice is still `consented`), when it was consented, and the
                                 named authority — who alone can answer it (19 §5). One read of
                                 `market.v_provider_consent_request` (0016, 0802), RLS-scoped to
                                 this provider tenant, and the authority's own register name;
     resolveRequest(session, id) a request id or a slice id → the request's id, or null. The
                                 retired /provider/consents/:id and /provider/executions/:sliceId
                                 both land on the sheet (A5 §7.2), so the sheet takes either. A
                                 malformed id answers null without a query;
     carveOutRequestIds(session) the requests whose consent stands under the provider's standing
                                 carve-out (0609), so the facts carry it (the sheet says so);
     deliveryRefOf(session, id)  the buyer's own account reference with this provider, the
                                 default of "Record delivery" (debt #88, Round 4 · Part 2):
                                 one read of `market.v_provider_delivery_ref` (0804), which
                                 answers only for a slice this provider tenant is delivering
                                 and only when the buyer holds exactly one live account with
                                 it — null otherwise, and the engineer types it as before;
     colleaguesOf(session)       this provider organisation's active people — a name and a role,
                                 never an email — so a row that waits on someone else names who
                                 can act ("Sam Ito can record the delivery."). `auth.member` ×
                                 `auth.user` are bootstrap tables a tenant session cannot read for
                                 its colleagues, so this is the staff-shaped read with the
                                 organisation filter FIRST, from the session itself — the shape of
                                 `seatNamesOf` (lib/queries/work.ts), which keeps customer roles
                                 only.

   What never leaves here: the seller (a verification word at most, and not even that on the
   list), the buyer, either tenant id, the price. */
import { asProvider, asProviderStaff, raw, readOrNull, rows, toIso } from './sql'
import { PROVIDER_ROLES, type Role } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'

export interface RequestRow {
  consentRequestId: string
  sliceId: string
  instrument: string
  region: string
  units: string
  unit: string
  /** YYYY-MM-DD, or null when the listing named none. */
  transferBy: string | null
  state: 'sent' | 'consented' | 'refused' | 'expired'
  sliceState: string
  sentAt: string
  /** Whole days since it was sent, on the business clock (`ops.now()`). */
  daysSinceSent: number
  consentedAt: string | null
  /** The one person who can answer it: the named authority, active and verified on the register. */
  authorityUserId: string | null
  authorityName: string | null
  authorityAnswers: boolean
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** True for a provider session with an organisation — the only one `asProvider` accepts. */
function isProviderSession(session: AppSession): boolean {
  return !!session.organizationId && session.orgType === 'provider'
}

export async function requestRows(session: AppSession): Promise<RequestRow[]> {
  if (!isProviderSession(session)) return []
  const found = await asProvider(session, (tx) =>
    rows<{
      id: string; slice_id: string; instrument: string; region: string; units: string; unit: string
      transfer_by: string | null; state: string; slice_state: string; sent_at: unknown; days_since_sent: number
      consented_at: unknown; authority_user_id: string | null; authority_active: boolean; authority_verified: boolean
      person_name: string | null
    }>(
      tx,
      raw`
        select v.consent_request_id as id, v.slice_id, v.instrument::text as instrument, v.region,
               v.units::text as units, v.unit, to_char(v.transfer_by, 'YYYY-MM-DD') as transfer_by,
               v.state, v.slice_state::text as slice_state, v.sent_at,
               floor(extract(epoch from (ops.now() - v.sent_at)) / 86400)::int as days_since_sent,
               v.consented_at, v.authority_user_id, v.authority_active, v.authority_verified,
               a.person_name
          from market.v_provider_consent_request v
          left join market.consent_authority a on a.id = v.authority_id
         order by v.sent_at desc
      `,
    ),
  )
  return found.map((r) => ({
    consentRequestId: r.id,
    sliceId: r.slice_id,
    instrument: r.instrument,
    region: r.region,
    units: r.units,
    unit: r.unit,
    transferBy: r.transfer_by,
    state: r.state as RequestRow['state'],
    sliceState: r.slice_state,
    sentAt: toIso(r.sent_at as never) ?? '',
    daysSinceSent: r.days_since_sent,
    consentedAt: toIso(r.consented_at as never),
    authorityUserId: r.authority_user_id,
    authorityName: r.person_name,
    authorityAnswers: r.authority_active && r.authority_verified && r.authority_user_id !== null,
  }))
}

/** The requests whose consent was recorded under this provider's standing carve-out (0609:
 *  `market.consent_instrument.basis`), by consent request id. One read under the provider's own
 *  session (`provider_r`: only instruments signed by its own authorities), bounded to the requests
 *  the list draws (a consent to answer, a delivery to record) — it grows with the open work, not
 *  with the provider's history. A database 0609 has not
 *  reached reads as none, with the `schema_pending` log line (`readOrNull`) — the list then draws
 *  the ordinary sentences; any other failure throws to the page's error state. */
export async function carveOutRequestIds(session: AppSession): Promise<Set<string>> {
  if (!isProviderSession(session)) return new Set()
  const found = await readOrNull('provider.carve_out_requests', () =>
    asProvider(session, (tx) =>
      rows<{ id: string }>(
        tx,
        raw`select ci.consent_request_id::text as id
              from market.consent_instrument ci
             where ci.basis = 'standing_carve_out'
               and ci.consent_request_id in (
                     select v.consent_request_id from market.v_provider_consent_request v
                      where v.state = 'sent' or (v.state = 'consented' and v.slice_state = 'consented'))`,
      ),
    ),
  )
  return new Set((found ?? []).map((r) => r.id))
}

/** A request id or a slice id → the request's id, under this provider's own session; null for
 *  anything else, and for a malformed id without asking the database. */
export async function resolveRequest(session: AppSession, id: string): Promise<string | null> {
  if (!UUID.test(id) || !isProviderSession(session)) return null
  const found = await asProvider(session, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`select v.consent_request_id as id
            from market.v_provider_consent_request v
           where v.consent_request_id = ${id}::uuid or v.slice_id = ${id}::uuid
           order by (v.consent_request_id = ${id}::uuid) desc, v.sent_at desc
           limit 1`,
    ),
  )
  return found[0]?.id ?? null
}

/** The reference the buyer's own account carries with this provider, for the delivery of
 *  `sliceId` (debt #88). The view answers only while the slice is consented and still to be
 *  delivered, only for this provider tenant's own request, and only when the buyer holds exactly
 *  one live account with the provider; anything else is null, and the field starts empty. A
 *  database the 0804 view has not reached yet reads null with the `schema_pending` log line
 *  (`readOrNull`); any other failure throws to the sheet's error state. Never a buyer tenant id,
 *  an account id or the account's name: the value alone. */
export async function deliveryRefOf(session: AppSession, sliceId: string): Promise<string | null> {
  if (!UUID.test(sliceId) || !isProviderSession(session)) return null
  const found = await readOrNull('provider.delivery_ref', () =>
    asProvider(session, (tx) =>
      rows<{ ref: string | null }>(
        tx,
        raw`select v.buyer_provider_tenant_ref as ref
              from market.v_provider_delivery_ref v
             where v.slice_id = ${sliceId}::uuid`,
      ),
    ),
  )
  const ref = found?.[0]?.ref?.trim()
  // A value the action would refuse (`buyerProviderTenantRef` is 1–200 characters,
  // lib/actions/transfers/execution.ts) is no default: the field starts empty instead.
  return ref && ref.length <= 200 ? ref : null
}

/** This provider organisation's active people: id, name and role. */
export async function colleaguesOf(session: AppSession): Promise<{ userId: string; name: string; role: Role }[]> {
  if (!isProviderSession(session)) return []
  const found = await readOrNull('provider.colleagues', () =>
    asProviderStaff(session, (tx) =>
      rows<{ user_id: string; name: string | null; role: string }>(
        tx,
        raw`select u.id::text as user_id, u.name, m.role
              from auth.member m
              join auth."user" u on u.id = m.user_id
             where m.organization_id = ${session.organizationId}::uuid
               and u.status = 'active'
             order by u.name nulls last, m.created_at`,
      ),
    ),
  )
  return (found ?? [])
    .filter((r): r is { user_id: string; name: string; role: Role } => r.name !== null && (PROVIDER_ROLES as readonly string[]).includes(r.role))
    .map((r) => ({ userId: r.user_id, name: r.name, role: r.role }))
}
