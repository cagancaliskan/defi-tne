/* /admin/users (P5I brief: "users, status, trading-prohibition status for staff/index"). GOV4
   (04 §8): a staff/index seat needs a `trading_prohibition_record` younger than 365 days — the
   age comparison runs in SQL against `ops.now()` (`lib/auth/session.ts#checkTradingProhibition`'s
   own convention), never in TypeScript, so a demo that has jumped the clock ages a seat exactly
   the way the guard itself would.

   SECURITY-R1 SEC-015: the age is the later of `signed_at` and `reaffirmed_at`, and the record is
   the one for THAT seat's organisation, the rule the session hold applies. A two-step column
   (SEC-011) says whether the person has two-step sign-in on, so the page can offer the reset.

   SUPPORT FINDS PEOPLE BY SEARCHING, NEVER BY BROWSING (25 Sep 2026, founder answer Q-F2;
   DECISIONS-SPEC §8, ADR-0012). This page listed every person in every organisation with their
   full email, and fetched their locale. Now:

     · `listUsers` — the operating side only (te_staff, benchmark_admin, regulator_readonly
       seats): the people IT administers, whose prohibition and two-step it keeps current. The
       /admin hub's stale-prohibition tile counts it. With `{ staleOnly: true }` it is only the
       staff and index seats whose trading prohibition is out of date (the same test the hub
       counts, run in SQL): a work list, and the ONE list /admin/users shows before a search
       (lane F, 25 Sep 2026 — "never an unfiltered list");
     · `findPeople` — anyone, by part of a name, part of an email or the organisation's name. A
       search box, never an unfiltered list: at least three characters, at most twenty rows,
       and every search is written to the actor's audit chain (the query and how many rows it
       showed) BEFORE a row reaches the page — a search that cannot be recorded shows nothing;
     · the email is cut in SQL to its first character and its domain (`d•••@northwind.example`)
       on every row of both. The full address is read one person at a time, with a reason, by
       `revealEmailAction` (lib/actions/admin/users.ts), which writes its own audit row first.
       No bulk export exists, and none is to be added.

   THE MASK IS THE DATABASE'S (Round 4 · Part 2, debt register #60; 0110; SEC2-047). app_staff
   holds no SELECT on `auth."user".email` any more: the rows come from `auth.v_user_masked`, whose
   `email_masked` is the only form of the address a staff statement can read, and "is this query
   someone's whole address?" is `auth.user_id_by_email`, which answers an id and never an address.
   tests/perimeter/staff-email-reads.test.ts holds every staff read of the address to those doors.

   `locale` is no longer selected: a per-person preference nobody administers from here.

   SECURITY-R2 (SEC2-019, SEC2-020, SEC2-015):
     · AN ADDRESS IS NOT A SEARCH KEY. Matching part of an email read a masked address back with
       no reason: seeing "d•••@northwind.example", searching `dana.kaya@northwind.example` and
       getting one row confirmed it, and suffix probes recovered unknown local parts. Now names
       and organisations match by part, and an email never does. A query that IS someone's whole
       address is refused `full_address_is_a_reveal` ("open the person and use Open details with a reason") — the
       reveal, with its reason on the record, is the one door to an address;
     · THE CHAIN KEEPS A KEYED HASH, its length and its shape, never the text
       (`searchAuditFacts`, lib/actions/admin/search.ts; founder Q7);
     · A BUDGET: sixty searches an hour per operator, people and organisations together
       (`takeSearchBudget`), then `search_budget`, and compliance is paged once (`search_burst`);
     · `{ orgId }` narrows a search to one organisation's seats — W6's "Find people in …" from the
       organisation sheet, which no longer lists members (`orgSheet`, lib/queries/admin/orgs.ts).
   A refused search is recorded too (`outcome: 'refused'`, the reason and the hash), reads no
   person, and answers `{ refused, rows: [] }`.

   A PERSON WITH TWO MEMBERSHIPS IS TWO ROWS (one per seat). `seatOrgTypes` carries every
   organisation type the person sits in, read in SQL, so the impersonation predicate sees the
   whole person even when a search matched only one of their rows. */
import type { AppSession } from '@/lib/auth/session'
import { searchAuditFacts, takeSearchBudget } from '@/lib/actions/admin/search'
import { TRADING_PROHIBITION_MAX_AGE_DAYS } from '@/lib/auth/roles'
import { isUuid } from '@/lib/ids'
import { writeAudit } from '@/lib/queries/auth/audit'
import { requireRead } from '@/lib/queries/read-refused'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, readAsAdmin, rows, toIso } from './sql'

export type AdminUserRow = {
  userId: string
  name: string
  /** `d•••@northwind.example`: the first character of the local part and the domain, cut in
   *  SQL. The full address never leaves the database on a list. */
  emailMasked: string
  status: string
  orgType: string | null
  role: string | null
  organizationName: string | null
  /** Every organisation type the person holds a seat in, whichever row this is. */
  seatOrgTypes: string[]
  prohibitionRequired: boolean
  prohibitionOk: boolean | null
  prohibitionSignedAt: string | null
  /** SEC-011: two-step sign-in is on for this person. */
  twoStepEnabled: boolean
}

/** The shortest search that runs. Shorter matches most of the venue: a list by another name. */
export const PEOPLE_QUERY_MIN = 3
/** The longest a search is taken (an email is rarely longer; nothing longer is a search). */
export const PEOPLE_QUERY_MAX = 100
/** At most this many rows answer a search (founder, 25 Sep 2026). */
export const PEOPLE_CAP = 20

/** The operating side: the organisation types whose people IT administers by default. */
const OPERATING_SIDE = ['te_staff', 'benchmark_admin', 'regulator_readonly'] as const

type UserDbRow = {
  user_id: string
  name: string
  email_masked: string
  status: string
  org_type: string | null
  role: string | null
  org_name: string | null
  signed_at: string | null
  within_max_age: boolean | null
  two_factor_enabled: boolean | null
  seat_org_types: string | null
}

/** One row per seat (a person with no seat is one row with no organisation), filtered by
 *  `where` and ordered by `orderBy`. The email arrives masked, from the view (0110). */
function peopleSql(where: ReturnType<typeof raw>, orderBy: ReturnType<typeof raw>, limit: number | null) {
  return raw`select u.id::text as user_id, u.name, u.email_masked,
                    u.status::text, t.org_type::text as org_type, m.role, o.name as org_name,
                    p.signed_at::text as signed_at,
                    (p.signed_at is not null and p.signed_at >= ops.now() - (${TRADING_PROHIBITION_MAX_AGE_DAYS}::text || ' days')::interval) as within_max_age,
                    u.two_factor_enabled,
                    (select string_agg(t2.org_type::text, ',' order by t2.org_type::text)
                       from auth.member m2 join core.tenant t2 on t2.id = m2.organization_id
                      where m2.user_id = u.id) as seat_org_types
               from auth.v_user_masked u
               left join auth.member m on m.user_id = u.id
               left join auth.organization o on o.id = m.organization_id
               left join core.tenant t on t.id = m.organization_id
               left join lateral (
                 select max(greatest(p.signed_at, coalesce(p.reaffirmed_at, p.signed_at))) as signed_at
                   from core.trading_prohibition_record p
                  where p.user_id = u.id and p.tenant_id = m.organization_id
               ) p on true
              where ${where}
              order by ${orderBy}
              ${limit === null ? raw`` : raw`limit ${limit}`}`
}

function toRow(r: UserDbRow): AdminUserRow {
  const required = r.org_type === 'te_staff' || r.org_type === 'benchmark_admin'
  return {
    userId: r.user_id,
    name: r.name,
    emailMasked: r.email_masked,
    status: r.status,
    orgType: r.org_type,
    role: r.role,
    organizationName: r.org_name,
    seatOrgTypes: r.seat_org_types ? r.seat_org_types.split(',') : [],
    prohibitionRequired: required,
    prohibitionOk: required ? (r.within_max_age ?? false) : null,
    prohibitionSignedAt: toIso(r.signed_at),
    twoStepEnabled: r.two_factor_enabled === true,
  }
}

export type ListUsersOptions = {
  /** Only the staff and index seats whose trading prohibition is missing or older than
   *  `TRADING_PROHIBITION_MAX_AGE_DAYS` — exactly the rows `toRow` marks `prohibitionOk: false`.
   *  A regulator seat needs no record and is never on it. */
  staleOnly?: boolean
}

/** The operating side's seats: staff, index and regulator. Customer and provider people are
 *  found only by `findPeople`. */
export async function listUsers(session: AppSession, opts: ListUsersOptions = {}): Promise<AdminUserRow[]> {
  const where = opts.staleOnly
    ? raw`t.org_type::text in (${OPERATING_SIDE[0]}, ${OPERATING_SIDE[1]})
          and (p.signed_at is null or p.signed_at < ops.now() - (${TRADING_PROHIBITION_MAX_AGE_DAYS}::text || ' days')::interval)`
    : raw`t.org_type::text in (${OPERATING_SIDE[0]}, ${OPERATING_SIDE[1]}, ${OPERATING_SIDE[2]})`
  const found = await readAsAdmin(session, needOf('admin/users.listUsers'), (tx) =>
    rows<UserDbRow>(tx, peopleSql(where, raw`u.status, u.name, o.name, u.id`, null)),
  )
  return found.map(toRow)
}

/** The search as it will run: trimmed, and null when it is too short or too long to be one. */
export function peopleQuery(v: unknown): string | null {
  if (typeof v !== 'string') return null
  const q = v.trim()
  return q.length >= PEOPLE_QUERY_MIN && q.length <= PEOPLE_QUERY_MAX ? q : null
}

/** Why a search that reached the database showed nobody (SEC2-019): a whole address is the
 *  reveal's, and the operator's hourly budget is spent. */
export type SearchRefusal = 'full_address_is_a_reveal' | 'search_budget'

export type PeopleFound = {
  /** The search as it ran (trimmed). */
  query: string
  /** At most `PEOPLE_CAP` rows; none when refused. */
  rows: AdminUserRow[]
  /** True when more rows matched than are shown. */
  more: boolean
  /** Null when the search ran; else why it showed nobody (`admin.shared.refused.<code>`). */
  refused: SearchRefusal | null
}

export type FindPeopleOptions = {
  /** Only this organisation's seats: "Find people in …" from the organisation sheet. */
  orgId?: string
}

/** Anyone whose name contains `query`, or who sits in an organisation whose name does
 *  (case-insensitive; no pattern characters — `strpos`, not `like`); with `orgId`, only that
 *  organisation's seats. Null, with nothing read and nothing recorded, for a query too short or
 *  too long to be a search, or an `orgId` that is not an id.
 *
 *  The row goes to the actor's audit chain after the read and before the rows are returned, and
 *  it is required: when it cannot be written this throws `AuditUnavailable` and the page shows
 *  nothing (SEC-033's rule, applied to a read of people). */
export async function findPeople(session: AppSession, query: unknown, opts: FindPeopleOptions = {}): Promise<PeopleFound | null> {
  const need = needOf('admin/users.findPeople')
  requireRead(session, need)
  const q = peopleQuery(query)
  if (q === null) return null
  if (opts.orgId !== undefined && !isUuid(opts.orgId)) return null
  const facts = searchAuditFacts(q)
  const scope: Record<string, string> = opts.orgId === undefined ? {} : { orgId: opts.orgId }
  const record = (meta: Record<string, string | number | boolean | null>) =>
    writeAudit({ tenantId: session.organizationId, actorUserId: session.userId, action: 'admin.users.search', ip: session.ip, meta: { ...facts, ...scope, ...meta }, required: true })

  if (!(await takeSearchBudget(session))) {
    await record({ outcome: 'refused', reason: 'search_budget' })
    return { query: q, rows: [], more: false, refused: 'search_budget' }
  }

  const found = await readAsAdmin(session, need, async (tx) => {
    // A whole address is the reveal's (SEC2-019): asked here, it is refused, whoever it names.
    // 0110: asked of the database's door, which answers whose account it is — never the address.
    if (q.includes('@')) {
      const whole = await rows<{ hit: boolean }>(tx, raw`select auth.user_id_by_email(${q}::text) is not null as hit`)
      if (whole[0]?.hit === true) return null
    }
    return rows<UserDbRow>(
      tx,
      peopleSql(
        opts.orgId === undefined
          ? raw`u.id in (
                  select u2.id
                    from auth.v_user_masked u2
                    left join auth.member m3 on m3.user_id = u2.id
                    left join auth.organization o3 on o3.id = m3.organization_id
                   where strpos(lower(u2.name), lower(${q}::text)) > 0
                      or strpos(lower(o3.name), lower(${q}::text)) > 0)`
          : raw`m.organization_id = ${opts.orgId}::uuid
                and strpos(lower(u.name), lower(${q}::text)) > 0`,
        raw`u.name, o.name, u.id`,
        PEOPLE_CAP + 1,
      ),
    )
  })

  if (found === null) {
    await record({ outcome: 'refused', reason: 'full_address_is_a_reveal' })
    return { query: q, rows: [], more: false, refused: 'full_address_is_a_reveal' }
  }
  const more = found.length > PEOPLE_CAP
  const shown = found.slice(0, PEOPLE_CAP)
  await record({ results: shown.length, more })
  return { query: q, rows: shown.map(toRow), more, refused: null }
}
