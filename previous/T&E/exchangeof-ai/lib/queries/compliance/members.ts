/* Compliance › Members (Wave 6, W6-C0, 26 Sep 2026; w6-staff-merges.md §5.3, §6.6): the member
   list and one member's file. W6-C0 lands the reads (lease L-reads, reviewed by the security-round
   owner); W6-L2 draws them.

   A MEMBER is a customer organisation, a company or a personal account. The file is what
   compliance knows about it and whether it may trade — and nothing compliance does not need:

     memberList(session, { nameContains, page })
         name · kind · verified to · standing · last check, sorted by name, 25 a page. No email, no
         address, no person. `nameContains` narrows by part of the name; whoever passes a search
         term is the page's audited search (BUILD-SPEC-W3-7 V15: the query travels by POST and an
         opaque token, never `?q=` in a URL) — this read only filters.
     memberFile(session, tenantId)
         the member's summary (kind, jurisdiction, verified to, joined, how many people, card use
         this month against its cap), WHAT WAITS in To do for it (each item as the To do sheet's
         kind and id, so the file links to the one place a decision is taken — the file decides
         nothing), its checks (business checks and re-verifications, name-match dispositions, a
         personal account's identity check), its payout accounts (holder, bank country, the last
         four characters of the processor reference — cut in SQL, the whole reference is never
         selected) and its history (lib/queries/compliance/records.ts `decisionRows`).

   STANDING is one word, the most serious that holds: `suspended` (the admin suspension, or a
   sanction step of suspended or delisted not lifted), `penalty` (any other sanction step not
   lifted), `review` (a business check, a name match, an unusual-activity alert, a low-price hold,
   a provenance review or an appeal waiting on compliance), else `active`. LAST CHECK is the latest
   business check or sanctions screen.

   Runs as `app_compliance`, through the belt: `compliance.case.read` (lib/queries/staff-reads.ts). */
import { fact } from '@/content/facts'
import type { KybStatus, KybTier, ScreenResult } from '@/domain/enums'
import type { AppSession } from '@/lib/auth/session'
import { needOf } from '@/lib/queries/staff-reads'
import { decisionRows, type DecisionRow } from './records'
import { raw, readAsCompliance, rows, toIso } from './sql'

export type MemberKind = 'company' | 'personal'
export const MEMBER_STANDINGS = ['active', 'review', 'penalty', 'suspended'] as const
export type MemberStanding = (typeof MEMBER_STANDINGS)[number]

/** One page of the member list. */
export const MEMBER_PAGE_SIZE = 25

export interface MemberRow {
  tenantId: string
  name: string
  kind: MemberKind
  /** Verified to: T0 read, T1 buy, T2 sell, T3 (the page words T0–T2 and keeps T3's code). */
  tier: KybTier
  standing: MemberStanding
  /** The latest business check or sanctions screen (UTC ISO), or null when none ran. */
  lastCheckAt: string | null
}

/** A To do item about this member — the To do sheet's own kind and id
 *  (`routes.compliance.sheet(kind, id)`), and since when it waits. */
export const MEMBER_WAITING_KINDS = ['kyb', 'sanctions', 'provenance', 'holds', 'tm', 'appeals', 'payouts', 'terms'] as const
export type MemberWaitingKind = (typeof MEMBER_WAITING_KINDS)[number]
export interface MemberWaiting {
  kind: MemberWaitingKind
  id: string
  since: string
}

export interface MemberBusinessCheck {
  kybCheckId: string
  tierRequested: KybTier
  tierGranted: KybTier | null
  status: KybStatus
  /** Set on a re-verification: what reopened the check (a payout-destination change …). */
  eventTrigger: string | null
  createdAt: string
  checkedAt: string | null
  expiresAt: string | null
}

export interface MemberScreening {
  screenId: string
  result: ScreenResult
  screenedAt: string
  /** The disposition as recorded, and its outcome (`confirmed` / `false_positive`); null while open. */
  disposition: string | null
  outcome: string | null
  disposedAt: string | null
  disposedByName: string | null
}

/** A personal account's identity check, from its newest check about a person. */
export interface MemberIdentity {
  checkedAt: string | null
  documentKind: string | null
  documentCountry: string | null
  /** The same person already holds another account (0908); a flag on the check, never a refusal. */
  duplicate: boolean
}

export interface MemberPayoutAccount {
  accountId: string
  holder: string
  bankCountry: string | null
  /** The last four characters of the processor reference; the whole reference is never read. */
  endingIn: string | null
  addedAt: string
  holdUntil: string | null
  active: boolean
  /** A change to this account waits in To do (a two-person request, not returned). */
  pendingChange: boolean
}

export interface MemberFile {
  member: MemberRow & { jurisdiction: string; joinedAt: string; people: number }
  waiting: MemberWaiting[]
  checks: { business: MemberBusinessCheck[]; screening: MemberScreening[]; identity: MemberIdentity | null }
  payouts: MemberPayoutAccount[]
  /** Card payments collected from this member as a buyer this calendar month, against the monthly
   *  card cap (content/facts.ts `payments.card_buyer_monthly_cap_usd`), both USD decimal strings. */
  cardUse: { usedUsd: string; capUsd: string }
  history: DecisionRow[]
}

/* The standing and the last check of the tenant aliased `t`, as SQL — the list and the file say
   the same thing about one member. */
const STANDING = raw`
  case
    when t.admin_suspended_at is not null
      or exists (select 1 from compliance.sanction_event e
                  where e.tenant_id = t.id and e.lifted_at is null and e.step in ('suspended', 'delisted'))
      then 'suspended'
    when exists (select 1 from compliance.sanction_event e where e.tenant_id = t.id and e.lifted_at is null)
      then 'penalty'
    when exists (select 1 from compliance.kyb_check k where k.tenant_id = t.id and k.status = 'pending')
      or exists (select 1 from compliance.sanctions_screen s where s.tenant_id = t.id and s.disposition is null and s.result <> 'clear')
      or exists (select 1 from compliance.tm_alert a where a.subject_tenant_id = t.id and a.disposition is null)
      or exists (select 1 from compliance.screen_review r where r.tenant_id = t.id and r.outcome is null)
      or exists (select 1 from compliance.provenance_declaration d where d.tenant_id = t.id and d.manual_review and d.decision is null)
      or exists (select 1 from compliance.appeal a where a.tenant_id = t.id and a.decision is null)
      then 'review'
    else 'active'
  end`
const LAST_CHECK = raw`
  greatest(
    (select max(k.checked_at) from compliance.kyb_check k where k.tenant_id = t.id),
    (select max(s.screened_at) from compliance.sanctions_screen s where s.tenant_id = t.id)
  )`

type MemberSqlRow = { tenant_id: string; name: string; kind: string; tier: KybTier; standing: MemberStanding; last_check_at: unknown }

function toMember(r: MemberSqlRow): MemberRow {
  return {
    tenantId: r.tenant_id,
    name: r.name,
    kind: r.kind === 'personal' ? 'personal' : 'company',
    tier: r.tier,
    standing: r.standing,
    lastCheckAt: toIso(r.last_check_at as never),
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The member list: customer organisations by name, `MEMBER_PAGE_SIZE` a page (page 1 first), with
 *  the total the filter matches. `nameContains` (trimmed; empty is none) keeps the names that
 *  contain it, case-insensitively. */
export async function memberList(
  session: AppSession,
  opts: { nameContains?: string | null; page?: number } = {},
): Promise<{ rows: MemberRow[]; total: number; page: number; pageSize: number }> {
  const needle = opts.nameContains?.trim() ? opts.nameContains.trim() : null
  const page = Math.max(1, Math.floor(opts.page ?? 1))
  return readAsCompliance(session, needOf('compliance/members.memberList'), async (tx) => {
    const counted = await rows<{ total: number }>(
      tx,
      raw`select count(*)::int as total
            from core.tenant t
           where t.org_type = 'customer'
             and (${needle}::text is null or position(lower(${needle}::text) in lower(t.display_name)) > 0)`,
    )
    const found = await rows<MemberSqlRow>(
      tx,
      raw`select t.id::text as tenant_id, t.display_name as name, t.account_kind::text as kind, t.kyb_tier::text as tier,
                 ${STANDING} as standing, ${LAST_CHECK} as last_check_at
            from core.tenant t
           where t.org_type = 'customer'
             and (${needle}::text is null or position(lower(${needle}::text) in lower(t.display_name)) > 0)
           order by lower(t.display_name), t.id
           limit ${MEMBER_PAGE_SIZE} offset ${(page - 1) * MEMBER_PAGE_SIZE}`,
    )
    return { rows: found.map(toMember), total: counted[0]?.total ?? 0, page, pageSize: MEMBER_PAGE_SIZE }
  })
}

/** One member's file, or null for an id that is not a customer organisation (a pasted
 *  non-uuid included: the sheet's not-found sentence, never a crash in `::uuid`). */
export async function memberFile(session: AppSession, tenantId: string): Promise<MemberFile | null> {
  if (!UUID.test(tenantId)) return null
  const capUsd = String(fact('payments.card_buyer_monthly_cap_usd').value)
  return readAsCompliance(session, needOf('compliance/members.memberFile'), async (tx): Promise<MemberFile | null> => {
    const head = await rows<MemberSqlRow & { jurisdiction: string; created_at: unknown; people: number }>(
      tx,
      raw`select t.id::text as tenant_id, t.display_name as name, t.account_kind::text as kind, t.kyb_tier::text as tier,
                 ${STANDING} as standing, ${LAST_CHECK} as last_check_at,
                 t.jurisdiction::text as jurisdiction, t.created_at,
                 (select count(*)::int from auth.member m where m.organization_id = t.id) as people
            from core.tenant t
           where t.id = ${tenantId}::uuid and t.org_type = 'customer'`,
    )
    const h = head[0]
    if (!h) return null

    const waiting = await rows<{ kind: MemberWaitingKind; id: string; since: unknown }>(
      tx,
      raw`select w.kind, w.id, min(w.since) as since
            from (
              select 'kyb'::text as kind, k.tenant_id::text as id, k.created_at as since
                from compliance.kyb_check k where k.tenant_id = ${tenantId}::uuid and k.status = 'pending'
              union all
              select 'sanctions', s.id::text, s.screened_at
                from compliance.sanctions_screen s where s.tenant_id = ${tenantId}::uuid and s.disposition is null and s.result <> 'clear'
              union all
              select 'provenance', d.id::text, d.signed_at
                from compliance.provenance_declaration d where d.tenant_id = ${tenantId}::uuid and d.manual_review and d.decision is null
              union all
              select 'holds', r.id::text, r.opened_at
                from compliance.screen_review r where r.tenant_id = ${tenantId}::uuid and r.outcome is null
              union all
              select 'tm', a.id::text, a.opened_at
                from compliance.tm_alert a where a.subject_tenant_id = ${tenantId}::uuid and a.disposition is null
              union all
              select 'appeals', a.id::text, a.filed_at
                from compliance.appeal a where a.tenant_id = ${tenantId}::uuid and a.decision is null
              union all
              select 'payouts', f.id::text, f.requested_at
                from ops.four_eyes_action f
                join compliance.trusted_payout_account p on f.subject_ref = 'payout_account:' || p.id::text
               where p.tenant_id = ${tenantId}::uuid and f.kind = 'payout_destination_change'
                 and f.executed_at is null and f.approved_at is null and f.returned_at is null
              union all
              select 'terms', v.id::text, v.requested_at
                from register.verification_request v where v.tenant_id = ${tenantId}::uuid and v.state = 'open'
            ) w
           group by w.kind, w.id
           order by min(w.since), w.kind, w.id`,
    )

    const business = await rows<{
      id: string; tier_requested: KybTier; tier_granted: KybTier | null; status: KybStatus; event_trigger: string | null
      created_at: unknown; checked_at: unknown; expires_at: unknown
      subject_kind: string; identity_checked_at: unknown; id_document_kind: string | null; id_document_country: string | null; duplicate_identity: boolean
    }>(
      tx,
      raw`select k.id::text as id, k.tier_requested::text as tier_requested, k.tier_granted::text as tier_granted, k.status::text as status,
                 k.event_trigger, k.created_at, k.checked_at, k.expires_at,
                 k.subject_kind, k.identity_checked_at, k.id_document_kind, k.id_document_country::text as id_document_country, k.duplicate_identity
            from compliance.kyb_check k
           where k.tenant_id = ${tenantId}::uuid
           order by k.created_at desc, k.id
           limit 50`,
    )

    const screening = await rows<{
      id: string; result: ScreenResult; screened_at: unknown; disposition: string | null; outcome: string | null; disposed_at: unknown; disposed_by_name: string | null
    }>(
      tx,
      raw`select s.id::text as id, s.result::text as result, s.screened_at, s.disposition, s.disposition_outcome as outcome,
                 s.disposed_at, u.name as disposed_by_name
            from compliance.sanctions_screen s
            left join auth."user" u on u.id = s.disposed_by
           where s.tenant_id = ${tenantId}::uuid and s.result <> 'clear'
           order by s.screened_at desc, s.id
           limit 50`,
    )

    const payouts = await rows<{
      id: string; holder: string; bank_country: string | null; ending_in: string | null; added_at: unknown; hold_until: unknown; active: boolean; pending_change: boolean
    }>(
      tx,
      raw`select p.id::text as id, p.account_holder_name as holder, p.bank_jurisdiction::text as bank_country,
                 right(p.processor_external_account_ref, 4) as ending_in, p.added_at, p.first_settlement_hold_until as hold_until, p.active,
                 exists (select 1 from ops.four_eyes_action f
                          where f.subject_ref = 'payout_account:' || p.id::text and f.kind = 'payout_destination_change'
                            and f.executed_at is null and f.approved_at is null and f.returned_at is null) as pending_change
            from compliance.trusted_payout_account p
           where p.tenant_id = ${tenantId}::uuid
           order by p.added_at desc, p.id`,
    )

    const card = await rows<{ used: string }>(
      tx,
      raw`select coalesce(sum(pe.amount), 0)::text as used
            from market.payment_event pe
            join market.settlement s on s.id = pe.settlement_id
           where s.buyer_tenant_id = ${tenantId}::uuid and pe.kind = 'collect'
             and pe.at >= date_trunc('month', ops.now())`,
    )

    const history = await decisionRows(tx, tenantId, 50)

    const person = h.kind === 'personal' ? business.find((b) => b.subject_kind === 'person') : undefined
    return {
      member: { ...toMember(h), jurisdiction: h.jurisdiction, joinedAt: toIso(h.created_at as never) as string, people: h.people },
      waiting: waiting.map((w) => ({ kind: w.kind, id: w.id, since: toIso(w.since as never) as string })),
      checks: {
        business: business.map((b) => ({
          kybCheckId: b.id,
          tierRequested: b.tier_requested,
          tierGranted: b.tier_granted,
          status: b.status,
          eventTrigger: b.event_trigger,
          createdAt: toIso(b.created_at as never) as string,
          checkedAt: toIso(b.checked_at as never),
          expiresAt: toIso(b.expires_at as never),
        })),
        screening: screening.map((s) => ({
          screenId: s.id,
          result: s.result,
          screenedAt: toIso(s.screened_at as never) as string,
          disposition: s.disposition,
          outcome: s.outcome,
          disposedAt: toIso(s.disposed_at as never),
          disposedByName: s.disposed_by_name,
        })),
        identity: person
          ? { checkedAt: toIso(person.identity_checked_at as never), documentKind: person.id_document_kind, documentCountry: person.id_document_country, duplicate: person.duplicate_identity === true }
          : null,
      },
      payouts: payouts.map((p) => ({
        accountId: p.id,
        holder: p.holder,
        bankCountry: p.bank_country,
        endingIn: p.ending_in,
        addedAt: toIso(p.added_at as never) as string,
        holdUntil: toIso(p.hold_until as never),
        active: p.active,
        pendingChange: p.pending_change === true,
      })),
      cardUse: { usedUsd: card[0]?.used ?? '0', capUsd },
      history,
    }
  })
}
