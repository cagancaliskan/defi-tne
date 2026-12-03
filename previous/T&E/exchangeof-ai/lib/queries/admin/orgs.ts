/* /admin/orgs + /admin/orgs/[id] (P5I-admin-dashboards.md build item 1). Reads run as
   `app_staff` — staff SELECT policy is `USING (true)` (integrity §1.14), so this sees
   every tenant regardless of the acting session's own organisation.

   "Suspended" reads `core.tenant.admin_suspended_at` (1001_admin_org_suspend.sql) — this
   package's own field, not `ops.halt`. See that migration's header and
   lib/actions/admin/orgs.ts's header for why: `ops.halt`'s restore path is unconditionally
   four-eyes, and `admin.orgs` (held only by `ops_admin`, one seeded account) cannot
   satisfy that.

   WHAT IT DOES NOT SELECT (25 Sep 2026, founder answer 5; ADR-0012). The identity tier, the
   jurisdiction, the tax residency, the registered address and the domain-proof date are
   compliance's facts about a customer, and IT administers accounts, not KYB files: none of
   them is selected, so none can reach a prop. A member's email is cut in the database to its first
   character and its domain (`d•••@northwind.example`, `auth.v_user_masked` — 0110, debt #60:
   app_staff reads no whole address); the full address is read one person
   at a time, with a reason, by `revealEmailAction` (lib/actions/admin/users.ts). What stays
   is what account support acts on: the name, the type, who sits in it with which role and
   status, whether their two-step sign-in is on, and whether the organisation is suspended.

   SEARCH FIRST, AND EVERY READ ON THE RECORD (SECURITY-R2 SEC2-015; lens LP2-01; founder Q-F2:
   "a search box, never an unfiltered list … each search audited … capped at 20"). `listOrgs`
   was every organisation, unfiltered, uncapped and unrecorded — a personal account's name is
   the person's — and `orgById` every member of any of them. For W6's Organisations view (V15):
     · `findOrgs(session, q)` — three to a hundred characters, part of the name or the slug, at
       most twenty shown (twenty-one read, to say "more"), the operator's search budget
       (lib/actions/admin/search.ts), and a REQUIRED `admin.orgs.search` row (the keyed hash of
       the query, its length and shape, the count) written before a row is returned;
     · `orgSheet(session, id)` — the organisation's facts and how many people sit in it, and NO
       member rows ("Find people in …" is `findPeople(…, { orgId })`), behind a REQUIRED
       `admin.orgs.view` row.
   Until W6 swaps the pages, `listOrgs` and `orgById` stay, and each writes its required row
   first — `admin.orgs.list` (the count) and `admin.orgs.view` (the organisation, its people
   count) — so no read of the list or of an organisation is off the record. */
import type { AppObservation } from '@/lib/fmt/figure'
import type { AppSession } from '@/lib/auth/session'
import { searchAuditFacts, takeSearchBudget } from '@/lib/actions/admin/search'
import { isUuid } from '@/lib/ids'
import { writeAudit } from '@/lib/queries/auth/audit'
import { requireRead } from '@/lib/queries/read-refused'
import { needOf } from '@/lib/queries/staff-reads'
import { countObs, raw, readAsAdmin, rows, toIso } from './sql'

/** `memberCount` is an `AppObservation`, not a bare number (wave-2 review P5-I#1) — a live
 *  roster size with no "as of" timestamp of its own, so `observedAt` defaults to the
 *  current clock reading. */
export type OrgRow = {
  id: string
  slug: string
  displayName: string
  orgType: string
  memberCount: AppObservation
  /** `core.tenant.admin_suspended_at` is set: this package's suspension is in force. */
  suspended: boolean
  createdAt: string | null
}

export async function listOrgs(session: AppSession): Promise<OrgRow[]> {
  const found = await readAsAdmin(session, needOf('admin/orgs.listOrgs'), (tx) =>
    rows<{
      id: string
      slug: string
      display_name: string
      org_type: string
      member_count: string
      suspended: boolean
      created_at: string
    }>(
      tx,
      raw`select t.id::text, t.slug, t.display_name, t.org_type::text,
                 (select count(*) from auth.member m where m.organization_id = t.id)::text as member_count,
                 (t.admin_suspended_at is not null) as suspended,
                 t.created_at::text
          from core.tenant t
          order by t.org_type, t.display_name`,
    ),
  )
  // SEC2-015 (interim, until W6's search-first page): the whole list is on the record first.
  await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    action: 'admin.orgs.list',
    ip: session.ip,
    meta: { results: found.length },
    required: true,
  })
  return found.map(toOrgRow)
}

type OrgDbRow = { id: string; slug: string; display_name: string; org_type: string; member_count: string; suspended: boolean; created_at: string }

function toOrgRow(r: OrgDbRow): OrgRow {
  return {
    id: r.id,
    slug: r.slug,
    displayName: r.display_name,
    orgType: r.org_type,
    memberCount: countObs(Number(r.member_count)), // lint-fmt-allow: integer count, not money
    suspended: r.suspended === true,
    createdAt: toIso(r.created_at),
  }
}

/** The shortest organisation search that runs, the longest, and how many rows answer it (Q-F2). */
export const ORGS_QUERY_MIN = 3
export const ORGS_QUERY_MAX = 100
export const ORGS_CAP = 20

/** The search as it will run: trimmed, and null when it is too short or too long to be one. */
export function orgsQuery(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const q = v.trim()
  return q.length >= ORGS_QUERY_MIN && q.length <= ORGS_QUERY_MAX ? q : null
}

export type OrgsFound = {
  query: string
  /** At most `ORGS_CAP` rows; none when refused. */
  rows: OrgRow[]
  more: boolean
  /** Null when the search ran; `search_budget` when the operator's hourly budget is spent. */
  refused: 'search_budget' | null
}

/** Organisations whose name or slug contains `query` (case-insensitive, `strpos` — no pattern
 *  characters). Null, with nothing read and nothing recorded, for a query too short or too long.
 *  The required `admin.orgs.search` row is written after the read and before any row is returned. */
export async function findOrgs(session: AppSession, query: unknown): Promise<OrgsFound | null> {
  const need = needOf('admin/orgs.findOrgs')
  requireRead(session, need)
  const q = orgsQuery(query)
  if (q === null) return null
  const facts = searchAuditFacts(q)
  const record = (meta: Record<string, string | number | boolean | null>) =>
    writeAudit({ tenantId: session.organizationId, actorUserId: session.userId, action: 'admin.orgs.search', ip: session.ip, meta: { ...facts, ...meta }, required: true })

  if (!(await takeSearchBudget(session))) {
    await record({ outcome: 'refused', reason: 'search_budget' })
    return { query: q, rows: [], more: false, refused: 'search_budget' }
  }
  const found = await readAsAdmin(session, need, (tx) =>
    rows<OrgDbRow>(
      tx,
      raw`select t.id::text, t.slug, t.display_name, t.org_type::text,
                 (select count(*) from auth.member m where m.organization_id = t.id)::text as member_count,
                 (t.admin_suspended_at is not null) as suspended,
                 t.created_at::text
            from core.tenant t
           where strpos(lower(t.display_name), lower(${q}::text)) > 0
              or strpos(lower(t.slug), lower(${q}::text)) > 0
           order by t.display_name, t.id
           limit ${ORGS_CAP + 1}`,
    ),
  )
  const more = found.length > ORGS_CAP
  const shown = found.slice(0, ORGS_CAP)
  await record({ results: shown.length, more })
  return { query: q, rows: shown.map(toOrgRow), more, refused: null }
}

/** One organisation's facts and its people count — no member rows (SEC2-015). Null for an id
 *  that is not a uuid (after the belt) or names no organisation; the required `admin.orgs.view`
 *  row is written before the facts are returned. */
export async function orgSheet(session: AppSession, id: string): Promise<OrgRow | null> {
  const need = needOf('admin/orgs.orgSheet')
  requireRead(session, need)
  if (!isUuid(id)) return null
  const found = await readAsAdmin(session, need, (tx) =>
    rows<OrgDbRow>(
      tx,
      raw`select t.id::text, t.slug, t.display_name, t.org_type::text,
                 (select count(*) from auth.member m where m.organization_id = t.id)::text as member_count,
                 (t.admin_suspended_at is not null) as suspended,
                 t.created_at::text
            from core.tenant t
           where t.id = ${id}::uuid`,
    ),
  )
  const row = found[0]
  if (!row) return null
  const sheet = toOrgRow(row)
  await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    action: 'admin.orgs.view',
    resource: `tenant:${row.id}`,
    ip: session.ip,
    meta: { people: Number(row.member_count), members: false }, // lint-fmt-allow: integer count, not money
    required: true,
  })
  return sheet
}

export type OrgMemberRow = {
  userId: string
  name: string
  /** `d•••@northwind.example`, cut in SQL. */
  emailMasked: string
  role: string
  status: string
  /** SEC-011: two-step sign-in is on for this member. */
  twoStepEnabled: boolean
}
export type OrgDetail = OrgRow & { members: OrgMemberRow[] }

/** Null for an id that is not a uuid (SECURITY-R1 SEC-016): `/admin/orgs/<anything>` used to
 *  reach Postgres with the raw segment and 500 on the cast, with no refusal row. It is simply
 *  no organisation, read nowhere — after the belt, so a seat without the verb is refused
 *  whatever id it sends. */
export async function orgById(session: AppSession, id: string): Promise<OrgDetail | null> {
  const need = needOf('admin/orgs.orgById')
  requireRead(session, need)
  if (!isUuid(id)) return null
  const t = await readAsAdmin(session, need, (tx) =>
    rows<{
      id: string
      slug: string
      display_name: string
      org_type: string
      created_at: string
      suspended: boolean
    }>(
      tx,
      raw`select id::text, slug, display_name, org_type::text, created_at::text,
                 (admin_suspended_at is not null) as suspended
          from core.tenant where id = ${id}::uuid`,
    ),
  )
  const row = t[0]
  if (!row) return null

  const members = await readAsAdmin(session, need, (tx) =>
    rows<{ user_id: string; name: string; email_masked: string; role: string; status: string; two_factor_enabled: boolean | null }>(
      tx,
      raw`select m.user_id::text, u.name, u.email_masked,
                 m.role, u.status::text, u.two_factor_enabled
          from auth.member m join auth.v_user_masked u on u.id = m.user_id
          where m.organization_id = ${id}::uuid
          order by m.role, u.name`,
    ),
  )

  // SEC2-015 (interim, until W6's organisation sheet): the organisation and its member list are
  // on the record before they are returned.
  await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    action: 'admin.orgs.view',
    resource: `tenant:${row.id}`,
    ip: session.ip,
    meta: { people: members.length, members: true },
    required: true,
  })

  return {
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    orgType: row.org_type,
    memberCount: countObs(members.length),
    suspended: row.suspended === true,
    createdAt: toIso(row.created_at),
    members: members.map((m) => ({
      userId: m.user_id,
      name: m.name,
      emailMasked: m.email_masked,
      role: m.role,
      status: m.status,
      twoStepEnabled: m.two_factor_enabled === true,
    })),
  }
}
