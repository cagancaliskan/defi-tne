/* Reads over `core.tenant`, `core.waitlist_entry`, `core.acknowledgement` and the `auth`
   tables that the auth, onboarding and settings surfaces need.

   Column names are P1's `0002_auth.sql` and `0004_core.sql`, not a guess: this file is
   written against the migrations on disk. */
import type { AccountKind, AcknowledgementKind, KybTier, OrgType } from '@/domain/enums'
import { AUTHORITY_GRANTS, roleFits, type AuthorityGrant, type GrantBasis, type Role } from '@/lib/auth/roles'
import { isUuid } from '@/lib/ids'
import { parseInvitationLink } from '@/lib/auth/invitation-link'
import { log } from '@/lib/log'
import { asStaff, raw, readBootstrap, readOrNull, rows, toIso, toIsoDate } from './sql'

// ── tenant ────────────────────────────────────────────────────────────────

export type TenantRow = {
  id: string
  slug: string
  displayName: string
  orgType: OrgType
  kybTier: KybTier
  jurisdiction: string
  taxResidency: string
  registrationNumber: string | null
  corporateDomain: string | null
  domainProvedAt: string | null
  primaryTimezone: string
  registeredAddress: Record<string, string> | null
  sellerSince: string | null
}

type TenantSqlRow = {
  id: string
  slug: string
  display_name: string
  org_type: OrgType
  kyb_tier: KybTier
  jurisdiction: string
  tax_residency: string
  registration_number: string | null
  corporate_domain: string | null
  domain_dns_proof_at: Date | string | null
  primary_timezone: string
  registered_address: Record<string, string> | null
  seller_since: Date | string | null
}

function toTenant(r: TenantSqlRow): TenantRow {
  return {
    id: r.id,
    slug: r.slug,
    displayName: r.display_name,
    orgType: r.org_type,
    kybTier: r.kyb_tier,
    jurisdiction: r.jurisdiction,
    taxResidency: r.tax_residency,
    registrationNumber: r.registration_number,
    corporateDomain: r.corporate_domain,
    domainProvedAt: toIso(r.domain_dns_proof_at),
    primaryTimezone: r.primary_timezone,
    registeredAddress: r.registered_address,
    sellerSince: toIsoDate(r.seller_since),
  }
}

export async function tenantById(organizationId: string): Promise<TenantRow | null> {
  const result = await readBootstrap('core.tenant', () =>
    asStaff(null, (tx) =>
      rows<TenantSqlRow>(
        tx,
        raw`select id, slug, display_name, org_type, kyb_tier, jurisdiction, tax_residency,
                   registration_number, corporate_domain, domain_dns_proof_at, primary_timezone,
                   registered_address, seller_since
            from core.tenant where id = ${organizationId}::uuid`,
      ),
    ),
  )
  const row = result?.[0]
  return row ? toTenant(row) : null
}

/** Only the org type — the barrier check and the DB-role mapping need nothing else. */
export async function tenantOrgType(organizationId: string): Promise<OrgType | null> {
  const result = await readBootstrap('core.tenant.org_type', () =>
    asStaff(null, (tx) => rows<{ org_type: OrgType }>(tx, raw`select org_type from core.tenant where id = ${organizationId}::uuid`)),
  )
  return result?.[0]?.org_type ?? null
}

/** Every org type this person holds a seat in. ADR-09's exclusivity hook reads it. */
export async function memberOrgTypes(userId: string): Promise<OrgType[]> {
  const result = await readBootstrap('auth.member × core.tenant', () =>
    asStaff(null, (tx) =>
      rows<{ org_type: OrgType }>(
        tx,
        raw`select distinct t.org_type
            from auth.member m join core.tenant t on t.id = m.organization_id
            where m.user_id = ${userId}::uuid`,
      ),
    ),
  )
  return (result ?? []).map((r) => r.org_type)
}

/** The account an address names, or null. Read as the bootstrap role for the audit rows of a
 *  sign-in (SEC-033): a failed attempt keeps the platform chain and names its target there,
 *  never to the requester. Through `auth.user_id_by_email` (0110, debt #60): staff read no address. */
export async function userIdByEmail(email: string): Promise<string | null> {
  const result = await readBootstrap('auth.user by email', () =>
    asStaff(null, (tx) => rows<{ id: string }>(tx, raw`select id::text from (select auth.user_id_by_email(${email}) as id) found where id is not null`)),
  )
  return result?.[0]?.id ?? null
}

export type MembershipRow = {
  organizationId: string
  organizationName: string
  slug: string
  role: Role
  orgType: OrgType
  kybTier: KybTier
  /** 0048 (DECISIONS-SPEC D6): who the account is for. Every organisation that is not a
   *  customer is a `company`. */
  accountKind: AccountKind
  /** Members of the organisation whose person is not suspended — the one fact a one-person
   *  company is derived from (lib/ui/audience.ts `isSolo`), never a stored flag. */
  activeMembers: number
  /** The W2 grants this seat holds (ADR-0003 #9): the live rows of `core.member_grant` (0101) for
   *  an owner of a customer organisation, `[]` for every other seat. `permits` (lib/auth/roles.ts)
   *  counts them only for a customer owner as well — two locks on one door. */
  grants: readonly AuthorityGrant[]
  /** Live departments of the organisation (0107 `core.department`, `archived_at is null`) — the
   *  one fact the Departments experience is derived from (lib/ui/audience.ts `experienceOf`), never
   *  a stored flag. Counted for a customer COMPANY only; absent or 0 for every other seat. */
  departments?: number
}

const GRANT_SET: ReadonlySet<string> = new Set(AUTHORITY_GRANTS)

/* THE LIVE GRANTS OF ONE PERSON, BY ORGANISATION (W2-L1, 0101).

   Read beside the seats, not inside their statement: a database that has not run 0101 yet has no
   `core.member_grant`, and folding the read into `membershipsOf`'s one statement would turn that
   missing table into "this person holds no seats" — the waitlist lie the comment below describes.
   Here a missing table, or a missing grant, is logged and answers NO grant: fail closed, the seat
   keeps exactly its role's verbs. Only an owner's seat in a customer organisation can hold one
   (the trigger refuses anything else); values outside `AUTHORITY_GRANTS` are dropped, not trusted. */
async function liveGrantsOf(userId: string): Promise<Map<string, AuthorityGrant[]>> {
  const found = await readBootstrap('core.member_grant (live, own)', () =>
    asStaff(null, (tx) =>
      rows<{ tenant_id: string; authority: string }>(
        tx,
        raw`select g.tenant_id::text as tenant_id, g.authority
              from core.member_grant g
              join auth.member m on m.organization_id = g.tenant_id and m.user_id = g.user_id and m.role = 'owner'
              join core.tenant t on t.id = g.tenant_id and t.org_type = 'customer'
             where g.user_id = ${userId}::uuid
               and g.revoked_at is null
             order by g.authority`,
      ),
    ),
  )
  const out = new Map<string, AuthorityGrant[]>()
  for (const r of found ?? []) {
    if (!GRANT_SET.has(r.authority)) continue
    const list = out.get(r.tenant_id) ?? []
    if (!list.includes(r.authority as AuthorityGrant)) list.push(r.authority as AuthorityGrant)
    out.set(r.tenant_id, list)
  }
  return out
}

/* THE LIVE DEPARTMENTS OF EACH COMPANY THIS PERSON SITS IN (Round 3 · Stage 3, 0107).

   Read beside the seats, like the grants above and for the same reason: a database that has not run
   0107 yet has no `core.department`, and folding the count into `membershipsOf`'s one statement
   would turn that missing table into "this person holds no seats". Here a missing table answers 0
   departments for every company — the Team or Just me experience, which is the true answer there. */
async function liveDepartmentCounts(userId: string): Promise<Map<string, number>> {
  const found = await readBootstrap('core.department (live, by seat)', () =>
    asStaff(null, (tx) =>
      rows<{ tenant_id: string; n: number }>(
        tx,
        raw`select d.tenant_id::text as tenant_id, count(*)::int as n
              from core.department d
              join auth.member m on m.organization_id = d.tenant_id and m.user_id = ${userId}::uuid
              join core.tenant t on t.id = d.tenant_id and t.org_type = 'customer' and t.account_kind = 'company'
             where d.archived_at is null
             group by d.tenant_id`,
      ),
    ),
  )
  const out = new Map<string, number>()
  for (const r of found ?? []) {
    const n = typeof r.n === 'number' ? r.n : Number.parseInt(String(r.n ?? '0'), 10)
    if (typeof r.tenant_id === 'string' && Number.isInteger(n) && n > 0) out.set(r.tenant_id, n)
  }
  return out
}

/* The seats a person holds: the org switcher and `requireRole` both read this.

   `readOrNull`, NOT `readBootstrap` (21 Sep 2026). The two differ in one case and it is the
   one that matters here: `readBootstrap` also swallows 42501, a MISSING GRANT, and returns
   null — which `?? []` below then turns into "this person holds no seats". `getSession`
   reads that as a null role, and `landingForRole` sends a null role to the WAITLIST. So a
   grant that had not been applied logged one warn line and then told a seated person, on
   every page, that they were waitlisted.

   That is not hypothetical in this repo: `0012_grants.sql:40` gave `app_staff` SELECT and
   nothing else on every `auth.*` table, and it silently disabled `createTenant`, renaming an
   organisation, changing a seat's role and activating an account on invitation acceptance
   until 0022 fixed it (docs/walkthrough.md §4).

   A pending MIGRATION is still tolerated — `readOrNull` warns and returns null, and there is
   genuinely nothing to read before the table exists. A missing GRANT now propagates, because
   an error page is honest and the waitlist is a lie. The other bootstrap reads keep
   `readBootstrap`: for `seatsOf`, `pendingInvitations` and `invitationById` an empty list IS
   a legitimate answer. */
export async function membershipsOf(userId: string): Promise<MembershipRow[]> {
  const result = await readOrNull('auth.member × auth.organization × core.tenant', () =>
    asStaff(null, (tx) =>
      rows<{
        organization_id: string
        name: string
        slug: string
        role: Role
        org_type: OrgType | null
        kyb_tier: KybTier | null
        account_kind: AccountKind | null
        active_members: number | null
      }>(
        tx,
        /* `active_members`: the organisation's seats whose person is not suspended (SEC-001: a
           suspended person holds no session, so they are nobody's colleague). One subquery per
           seat — a person holds a handful — read with the seat, so no page asks again. */
        raw`select m.organization_id, o.name, o.slug, m.role, t.org_type, t.kyb_tier, t.account_kind,
                   (select count(*)::int
                      from auth.member m2
                      join auth."user" u2 on u2.id = m2.user_id
                     where m2.organization_id = m.organization_id
                       and u2.status <> 'suspended') as active_members
            from auth.member m
            join auth.organization o on o.id = m.organization_id
            left join core.tenant t on t.id = m.organization_id
            where m.user_id = ${userId}::uuid
              and t.admin_suspended_at is null
            order by o.name`,
      ),
    ),
  )
  /* A SEAT IN A SUSPENDED ORGANISATION IS NOT A SEAT (SECURITY-R1 SEC-001). `suspendOrgAction`
     stamps `core.tenant.admin_suspended_at`, and the admin copy promises the organisation stops
     trading; until this filter nothing read the stamp, so every member kept every seat. The
     `where` above drops the seat on the next request — the org switcher, `getSession` and every
     guard read this list — and the person whose only seat it was lands on the waitlist page.

     A seat whose role is not a role of its organisation's type is not a seat (0100, the
     membership perimeter). The database refuses one at COMMIT from 0100 on, so a row here
     means data written before it or around it — and handing it to `getSession` would give a
     customer organisation's member the verbs of `ops_admin` or `index_admin`. It is dropped
     and logged, never silently: the log line is how somebody finds it. */
  const seats: MembershipRow[] = []
  const grants = (result ?? []).some((r) => r.role === 'owner' && r.org_type === 'customer') ? await liveGrantsOf(userId) : new Map<string, AuthorityGrant[]>()
  const departments = (result ?? []).some((r) => r.org_type === 'customer' && r.account_kind !== 'personal') ? await liveDepartmentCounts(userId) : new Map<string, number>()
  for (const r of result ?? []) {
    if (r.org_type === null) continue
    if (!roleFits(r.org_type, r.role)) {
      log.warn('auth.member.role_misfit', { userId, organizationId: r.organization_id, orgType: r.org_type, role: r.role })
      continue
    }
    seats.push({
      organizationId: r.organization_id,
      organizationName: r.name,
      slug: r.slug,
      role: r.role,
      orgType: r.org_type,
      kybTier: r.kyb_tier ?? 'T0',
      accountKind: r.account_kind ?? 'company',
      activeMembers: r.active_members ?? 0,
      grants: r.role === 'owner' && r.org_type === 'customer' ? (grants.get(r.organization_id) ?? []) : [],
      departments: departments.get(r.organization_id) ?? 0,
    })
  }
  return seats
}

/** GOV4: a seat in `te_staff` / `benchmark_admin` needs a prohibition record younger than
 *  365 days. The age is computed in SQL against `ops.now()` — the clock `pnpm clock
 *  advance` moves — so no `Date` is built in application code (Invariant 9). */
export async function latestTradingProhibition(userId: string, tenantId?: string): Promise<{ signedAt: string; ageDays: number } | null> {
  // SEC-015: bound to the seat's organisation when one is named — a record signed for another
  // organisation does not cover this one.
  const forTenant = tenantId ? raw` and tenant_id = ${tenantId}::uuid` : raw``
  const result = await readOrNull('core.trading_prohibition_record', () =>
    asStaff(null, (tx) =>
      rows<{ at: Date | string; age_days: string }>(
        tx,
        raw`select greatest(signed_at, coalesce(reaffirmed_at, signed_at)) as at,
                   floor(extract(epoch from (ops.now() - greatest(signed_at, coalesce(reaffirmed_at, signed_at)))) / 86400)::text as age_days
            from core.trading_prohibition_record
            where user_id = ${userId}::uuid${forTenant}
            order by at desc limit 1`,
      ),
    ),
  )
  const row = result?.[0]
  return row ? { signedAt: toIso(row.at) as string, ageDays: Number.parseInt(row.age_days, 10) } : null
}

// ── acknowledgements (ADR-15) ─────────────────────────────────────────────

export type AcknowledgementRow = { kind: AcknowledgementKind; version: string; signedAt: string; signedBy: string }

export async function acknowledgementsOf(tenantId: string): Promise<AcknowledgementRow[]> {
  const result = await readOrNull('core.acknowledgement', () =>
    asStaff(null, (tx) =>
      rows<{ kind: AcknowledgementKind; version: string; signed_at: Date | string; signed_by: string }>(
        tx,
        raw`select kind, version, signed_at, signed_by from core.acknowledgement
            where tenant_id = ${tenantId}::uuid order by signed_at`,
      ),
    ),
  )
  return (result ?? []).map((r) => ({ kind: r.kind, version: r.version, signedAt: toIso(r.signed_at) as string, signedBy: r.signed_by }))
}

// ── waitlist ──────────────────────────────────────────────────────────────

export type WaitlistRow = {
  id: string
  email: string
  company: string | null
  corporateDomain: string | null
  /** The country the applicant declared at signup, carried in `core.waitlist_entry.note`
   *  until that table has a `jurisdiction` column of its own (see P2's report). */
  declaredJurisdiction: string | null
  requestedAt: string
  approvedAt: string | null
  rejectedAt: string | null
  rejectedReason: string | null
  createdOrgId: string | null
}

type WaitlistSqlRow = {
  id: string
  email: string
  company: string | null
  corporate_domain: string | null
  note: string | null
  requested_at: Date | string
  approved_at: Date | string | null
  rejected_at: Date | string | null
  rejected_reason: string | null
  created_org_id: string | null
}

const NOTE_JURISDICTION = /(?:^|;)\s*jurisdiction=([A-Z]{2})\s*(?:;|$)/

export function encodeWaitlistNote(jurisdiction: string): string {
  return `jurisdiction=${jurisdiction.toUpperCase()}`
}

/** The country the applicant declared on the signup form, read back out of the note.
 *  `core.waitlist_entry.jurisdiction` (migration 0015) is the column for it and signup now
 *  writes it; the note is the fallback for rows filed before that, and for the seed. */
export function declaredJurisdiction(note: string | null): string | null {
  return note ? (NOTE_JURISDICTION.exec(note)?.[1] ?? null) : null
}

function toWaitlist(r: WaitlistSqlRow): WaitlistRow {
  return {
    id: r.id,
    email: r.email,
    company: r.company,
    corporateDomain: r.corporate_domain,
    declaredJurisdiction: declaredJurisdiction(r.note),
    requestedAt: toIso(r.requested_at) as string,
    approvedAt: toIso(r.approved_at),
    rejectedAt: toIso(r.rejected_at),
    rejectedReason: r.rejected_reason,
    createdOrgId: r.created_org_id,
  }
}

const WAITLIST_COLUMNS = raw`id, email, company, corporate_domain, note, requested_at, approved_at,
  rejected_at, rejected_reason, created_org_id`

export async function waitlistEntryFor(email: string): Promise<WaitlistRow | null> {
  const result = await readOrNull('core.waitlist_entry', () =>
    asStaff(null, (tx) =>
      rows<WaitlistSqlRow>(tx, raw`select ${WAITLIST_COLUMNS} from core.waitlist_entry where lower(email) = lower(${email})`),
    ),
  )
  const row = result?.[0]
  return row ? toWaitlist(row) : null
}

export async function openWaitlistEntries(): Promise<WaitlistRow[]> {
  const result = await readOrNull('core.waitlist_entry (open)', () =>
    asStaff(null, (tx) =>
      rows<WaitlistSqlRow>(
        tx,
        raw`select ${WAITLIST_COLUMNS} from core.waitlist_entry
            where approved_at is null and rejected_at is null order by requested_at`,
      ),
    ),
  )
  return (result ?? []).map(toWaitlist)
}

/* NO SCREENING READ LIVES HERE (Wave 0, 24 Sep 2026). `entityScreenFor` read the entity's
   latest `compliance.sanctions_screen` row for the applicant's own /waitlist page, which
   then printed the result and the lists screened — telling an applicant that a possible
   match was with compliance is tipping off. The screen still runs and is still recorded;
   its result is read by staff (`lib/queries/compliance/waitlist.ts`, /compliance/waitlist)
   and nowhere an applicant can reach.
   tests/perimeter/tipping-off.test.ts keeps the reader from coming back. */

// ── the auth-side reads ───────────────────────────────────────────────────

/** A live grant on a seat (0101): which authority, who gave it when, and on what basis (0105:
 *  `owner`, or `sole_member` — the account's own opening, which Members reads "since the account
 *  opened"). */
export type SeatGrant = {
  authority: AuthorityGrant
  grantId: string
  grantedBy: string
  grantedByName: string | null
  grantedAt: string
  basis: GrantBasis
}

export type SeatRow = {
  userId: string
  name: string
  /** Null unless the reader may see it (LP-5 hand-off, DECISIONS-SPEC §3.3 L1 (d)): every
   *  colleague's address for a seat that manages members, and otherwise the reader's own only.
   *  The address never leaves the database for anyone else; it is read through
   *  `auth.seat_email(org, person)` (0110, debt #60), a seat-holder's address for that
   *  organisation's own list — the staff role the read runs as holds no address of its own. */
  email: string | null
  role: Role
  status: string
  joinedAt: string
  /** The seat's live authority grants — an owner's in a customer organisation, else `[]`. */
  grants: SeatGrant[]
}

/** Whose addresses a seats read returns: `all` for a seat that manages members
 *  (`settings.members.write`), `own` for everyone else — the reader's own row only. */
export type SeatEmails = { emails: 'all' | 'own'; viewerId: string | null }

export async function seatsOf(organizationId: string, who: SeatEmails): Promise<SeatRow[]> {
  const everyone = who.emails === 'all'
  const viewer = who.viewerId ?? ''
  const result = await readBootstrap('auth.member seats', () =>
    asStaff(null, (tx) =>
      rows<{ user_id: string; name: string; email: string | null; role: Role; status: string; created_at: Date | string }>(
        tx,
        raw`select m.user_id, u.name,
                   case when ${everyone}::boolean or m.user_id::text = ${viewer} then auth.seat_email(m.organization_id, m.user_id) else null end as email,
                   m.role, u.status, m.created_at
            from auth.member m join auth."user" u on u.id = m.user_id
            where m.organization_id = ${organizationId}::uuid
            order by m.created_at`,
      ),
    ),
  )
  const grants = await seatGrantsOf(organizationId)
  return (result ?? []).map((r) => ({
    userId: r.user_id,
    name: r.name,
    email: r.email,
    role: r.role,
    status: r.status,
    joinedAt: toIso(r.created_at) as string,
    grants: r.role === 'owner' ? (grants.get(r.user_id) ?? []) : [],
  }))
}

/** The live grants of one organisation's owners, by person (0101). Read apart from the seats so
 *  a database without `core.member_grant` yet still lists its people — with no grant, which is
 *  the true answer there. */
async function seatGrantsOf(organizationId: string): Promise<Map<string, SeatGrant[]>> {
  const found = await readBootstrap('core.member_grant (live, organisation)', () =>
    asStaff(null, (tx) =>
      rows<{ user_id: string; authority: string; id: string; granted_by: string; granted_by_name: string | null; granted_at: Date | string; basis: string }>(
        tx,
        raw`select g.user_id::text as user_id, g.authority, g.id::text as id, g.granted_by::text as granted_by,
                   gb.name as granted_by_name, g.granted_at, g.basis
              from core.member_grant g
              join core.tenant t on t.id = g.tenant_id and t.org_type = 'customer'
              left join auth."user" gb on gb.id = g.granted_by
             where g.tenant_id = ${organizationId}::uuid
               and g.revoked_at is null
             order by g.authority`,
      ),
    ),
  )
  const out = new Map<string, SeatGrant[]>()
  for (const r of found ?? []) {
    if (!GRANT_SET.has(r.authority)) continue
    const list = out.get(r.user_id) ?? []
    list.push({
      authority: r.authority as AuthorityGrant,
      grantId: r.id,
      grantedBy: r.granted_by,
      grantedByName: r.granted_by_name,
      grantedAt: toIso(r.granted_at) as string,
      basis: r.basis === 'sole_member' ? 'sole_member' : 'owner',
    })
    out.set(r.user_id, list)
  }
  return out
}

export type PendingInvitation = { id: string; email: string; role: Role | null; expiresAt: string }

export async function pendingInvitations(organizationId: string): Promise<PendingInvitation[]> {
  const result = await readBootstrap('auth.invitation (pending)', () =>
    asStaff(null, (tx) =>
      rows<{ id: string; email: string; role: Role | null; expires_at: Date | string }>(
        tx,
        raw`select id, email, role, expires_at from auth.invitation
            where organization_id = ${organizationId}::uuid and status = 'pending'
            order by created_at desc`,
      ),
    ),
  )
  return (result ?? []).map((r) => ({ id: r.id, email: r.email, role: r.role, expiresAt: toIso(r.expires_at) as string }))
}

export type InvitationDetail = {
  id: string
  email: string
  role: Role | null
  status: string
  expiresAt: string
  expired: boolean
  organizationId: string
  organizationName: string
  inviterName: string
}

export async function invitationById(token: string): Promise<InvitationDetail | null> {
  /* The token in `/invite/[token]` is whatever the visitor typed. `auth.invitation.id` is a
     uuid, so a token that is not one cannot name a row — but casting it in SQL raises 22P02
     and the page answers 500 instead of rendering the `invitation_expired` REF the route map
     declares (verified 16 Sep on :3000: `/en/invite/walkthrough-unknown-invitation` → 500,
     which is the shape e2e/journeys/smoke.spec.ts opens it with). A shape that cannot be an
     id is a miss, not an error. */
  /* SEC-002 fix round: the mailed link is `<id>.<proof>` (lib/auth/invitation-link.ts); a bare
     id still names the invitation (a signed-in invitee's own path). A proof that is WRONG is a
     miss, like any other token that cannot be one. The detail's `id` is the token as presented,
     so the page's accept form posts the proof on to `acceptInvitationAction`, whose new-account
     branch needs it. */
  const link = parseInvitationLink(token)
  if (!link || !isUuid(link.id)) return null
  const id = link.id
  const result = await readBootstrap('auth.invitation', () =>
    asStaff(null, (tx) =>
      rows<{
        id: string
        email: string
        role: Role | null
        status: string
        expires_at: Date | string
        expired: boolean
        organization_id: string
        name: string
        inviter_name: string
      }>(
        tx,
        raw`select i.id, i.email, i.role, i.status, i.expires_at,
                   (i.expires_at <= ops.now()) as expired,
                   i.organization_id, o.name, u.name as inviter_name
            from auth.invitation i
            join auth.organization o on o.id = i.organization_id
            join auth."user" u on u.id = i.inviter_id
            where i.id = ${id}::uuid`,
      ),
    ),
  )
  const row = result?.[0]
  if (!row) return null
  return {
    id: link.proven ? token.trim() : row.id,
    email: row.email,
    role: row.role,
    status: row.status,
    expiresAt: toIso(row.expires_at) as string,
    expired: row.expired,
    organizationId: row.organization_id,
    organizationName: row.name,
    inviterName: row.inviter_name,
  }
}

/* No "sessions of this person" read lives here (SECURITY-R2 SEC2-049). `sessionsOf()` read them
   through Better Auth's `listSessions`, mapped every live session TOKEN into its rows, and had
   no caller left. Account › Security reads lib/queries/account/security.ts `accountSessions`,
   which never selects the token — a session token is the session. */
