/* View-model for `/compliance/payouts` — 08 §6: payout-destination change requests, the
   24h first-settlement hold and the trusted-account list. A request is
   `ops.four_eyes_action` kind `payout_destination_change`, subject_ref
   `payout_account:<trusted_payout_account.id>`, made by the organisation's owner and
   approved-and-applied here by a second person. */
import { clock } from '@/lib/clock'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, rows, toIso, readAsCompliance } from './sql'
import type { AppSession } from '@/lib/auth/session'

export interface TrustedAccountRow {
  id: string
  tenantId: string
  tenantName: string
  accountHolderName: string
  bankJurisdiction: string | null
  addedAt: string
  firstSettlementHoldUntil: string
  active: boolean
}

/** One side of a change: where payouts go now, or where the request asks them to go.
 *
 *  `refTail` is the last four characters of the processor reference, cut in SQL; the whole
 *  reference is never selected (25 Sep 2026, founder answer 5; ADR-0012). The approver does
 *  not need to read it to be safe: what binds the approval to exactly this change is the
 *  database's full-value comparison (0902's four-eyes binding, 0905's destination guard), not
 *  the officer's eyes. The page prints it as `…` and the four. */
export interface PayoutDestination {
  refTail: string | null
  holder: string
  jurisdiction: string | null
}

export interface PendingPayoutChangeRow {
  fourEyesActionId: string
  accountId: string
  tenantId: string
  tenantName: string
  /* WHO asked, as an id. 08 §6 needs a second pair of eyes, and the approver may never be
     the requester. The requester is the organisation's owner, so this is never a compliance
     seat in practice; the page still compares it to `session.userId` rather than trust that. */
  requestedByUserId: string | null
  requestedByName: string | null
  requestedAt: string
  note: string | null
  /** The account as it is now. */
  from: PayoutDestination
  /** What the request asks for — the values the approval applies, and nothing else. */
  to: PayoutDestination
  /* A newer request for the same account lists this one as replaced, or the account's
     reference is no longer the one this request was made against. Either way it cannot be
     applied (`payout_request_stale`), and the page says so instead of offering the button. */
  superseded: boolean
}

export async function trustedAccounts(session: AppSession): Promise<TrustedAccountRow[]> {
  const out = await readAsCompliance(session, needOf('compliance/payouts.trustedAccounts'), (tx) =>
    rows<{ id: string; tenant_id: string; tenant_name: string; account_holder_name: string; bank_jurisdiction: string | null; added_at: unknown; first_settlement_hold_until: unknown; active: boolean }>(
      tx,
      raw`
        select a.id, a.tenant_id, t.display_name as tenant_name, a.account_holder_name, a.bank_jurisdiction,
               a.added_at, a.first_settlement_hold_until, a.active
          from compliance.trusted_payout_account a
          join core.tenant t on t.id = a.tenant_id
         order by a.added_at desc
      `,
    ),
  )
  return out.map((r) => ({
    id: r.id, tenantId: r.tenant_id, tenantName: r.tenant_name, accountHolderName: r.account_holder_name,
    bankJurisdiction: r.bank_jurisdiction, addedAt: toIso(r.added_at as never) as string,
    firstSettlementHoldUntil: toIso(r.first_settlement_hold_until as never) as string, active: r.active,
  }))
}

/* THE QUEUE READS THE REQUEST (Wave 0, 24 Sep 2026). It used to join
   `split_part(subject_ref, ':', 2)` to an account id, which for a customer's request —
   written as `tenant:<tenantId>:payout:<ref>` — joined a tenant id to an account id and
   found nothing, so no owner's request ever reached this page; and it carried no
   destination, so the officer approved a change without seeing what it changed. Now the
   subject is `payout_account:<uuid>` everywhere, the row carries the account as it is and
   the values the request asks for, and a request that can no longer be applied says so.
   Approved-but-unexecuted rows are not listed: approval and apply are one step now. */
export async function pendingPayoutChanges(session: AppSession): Promise<PendingPayoutChangeRow[]> {
  const out = await readAsCompliance(session, needOf('compliance/payouts.pendingPayoutChanges'), (tx) =>
    rows<{
      id: string; account_id: string; tenant_id: string; tenant_name: string | null
      requested_by: string | null; requested_by_name: string | null; requested_at: unknown; note: string | null
      from_ref_tail: string | null; from_holder: string; from_jurisdiction: string | null
      to_ref_tail: string | null; to_holder: string | null; to_jurisdiction: string | null
      superseded: boolean
    }>(
      tx,
      raw`
        select f.id::text as id, a.id::text as account_id, a.tenant_id::text as tenant_id, t.display_name as tenant_name,
               f.requested_by::text as requested_by, ru.name as requested_by_name, f.requested_at, f.note,
               right(a.processor_external_account_ref, 4) as from_ref_tail, a.account_holder_name as from_holder, a.bank_jurisdiction::text as from_jurisdiction,
               right(f.payload ->> 'processor_ref', 4) as to_ref_tail, f.payload ->> 'holder' as to_holder, f.payload ->> 'jurisdiction' as to_jurisdiction,
               (coalesce(f.payload ->> 'from_ref', '') <> a.processor_external_account_ref
                or exists (select 1 from ops.four_eyes_action g
                            where g.kind = 'payout_destination_change' and g.subject_ref = f.subject_ref and g.id <> f.id
                              and (g.payload -> 'supersedes') @> jsonb_build_array(f.id::text))) as superseded
          from ops.four_eyes_action f
          join compliance.trusted_payout_account a on f.subject_ref = 'payout_account:' || a.id::text
          left join core.tenant t on t.id = a.tenant_id
          left join auth."user" ru on ru.id = f.requested_by
         where f.kind = 'payout_destination_change' and f.executed_at is null and f.approved_at is null and f.returned_at is null
         order by f.requested_at desc, f.id
      `,
    ),
  )
  return out.map((r) => ({
    fourEyesActionId: r.id, accountId: r.account_id, tenantId: r.tenant_id, tenantName: r.tenant_name ?? '—',
    requestedByUserId: r.requested_by, requestedByName: r.requested_by_name,
    requestedAt: toIso(r.requested_at as never) as string, note: r.note,
    from: { refTail: r.from_ref_tail, holder: r.from_holder, jurisdiction: r.from_jurisdiction },
    to: { refTail: r.to_ref_tail, holder: r.to_holder ?? '—', jurisdiction: r.to_jurisdiction },
    superseded: r.superseded === true,
  }))
}

export function nowIso(): string {
  return clock().iso()
}
