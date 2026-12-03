'use server'
/* `/compliance/kyb` + `/compliance/kyb/[orgId]` — the tier decision (08 §2.1; 09 §6(d) 15-bd
   SLA). Approve grants a tier (the 0009 trigger enforces the T2 bank-in-own-name/jurisdiction
   rule and raises `kyb_t2_bank_own_name`/`kyb_t2_bank_jurisdiction`, caught below and turned
   into the compliance package's own refusal code); Defer records conditions without closing
   the queue item; Reject fails the check with a reason, visible to the applicant.

   THE BANK FACTS ARE THE APPLICANT'S (SECURITY-R1 SEC-041). The approver used to TYPE
   "bank account in own name" and the bank's jurisdiction into the approval form, and the T2
   trigger checked what the approver typed — one person could grant T2, where money moves,
   to an organisation that never said it banks in its own name. The facts now come from the
   applicant's own KYB record: the ones this check was submitted with (lib/actions/onboarding/
   kyb.ts writes them), else — for a check an event re-opened (a payout change, an identity
   edit), which carries none — the latest the applicant stated on an earlier check. Nothing
   the approver posts reaches those columns. Whether a T2+ approval also needs a second person
   is founder question 5 (not built).

   A PAYOUT CHANGE RE-OPENS THE CHECK FOR THE NEW ACCOUNT (fix round, verifier 3 #10). A check
   opened by `payout_destination_change` (0902) exists because the account money goes to
   changed — so the previous check's bank facts describe the OLD account, and copying them
   forward approved the new one on the old one's word. For that trigger the facts are read from
   the account now active: in the applicant's own name when its holder folds to the
   organisation's name (the TM4 rule, `foldEntityName`), and that account's jurisdiction.

   A decision is made once: each branch updates only a `pending` check and answers
   `already_decided` when there was none to update, instead of a success that changed nothing.

   25 Sep 2026 (W2-L7; DECISIONS-SPEC J31, J41) — TWO MORE THINGS BEFORE A CLEAR.
     · AUTHORITY IS PROVED BEFORE ANYTHING TRADES (J41). A T1-or-higher clear of a customer
       COMPANY that has any live `sign`/`buy` GRANT needs `authorityConfirmed: 'on'` — "The
       signing-authority evidence names these people." — unless every holder was named by the
       registry at admission (`representative_verified_at`, the applicant's own). Otherwise
       `sole_member_unconfirmed` when a sole-member grant is among them, else
       `authority_unconfirmed`. Officer seats keep today's review; a personal account's identity
       check is its own proof. The decision's audit row records `authorityConfirmed`.
     · ONE PERSON, ONE ACCOUNT (J31). A person's check flagged `duplicate_identity` cannot be
       cleared — 0908's trigger refuses it, and the refusal is this package's
       `duplicate_identity`: compliance declines the check, and the applicant reads the ordinary
       decline.

   SECURITY-R2 (26 Sep 2026, SEC2-L2):
     · SEC2-002 — an officer seat carries exactly what a grant carries, so J41 counts it: a
       company whose only signer is a `signing_officer` needs the tick like one whose signer
       holds a grant (`authority_unconfirmed`).
     · SEC2-001 — "named by the registry" is the identity match (`representative_identity_matched_at`,
       L1's 0050), not a typed name that matched; `grantHoldersIn` reads it.
     · SEC2-006 — a check 0106 opened for `authority_change` (someone new can sign or buy after
       T1) is cleared here, with the same tick.
     · SEC2-030 — the tick names the people the page SHOWED: whenever it is posted the form posts
       `authorityDigest`, the fingerprint `kybOrgDetail` rendered, and a clear whose holders
       changed in between is refused `authority_changed` — open the file again. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { KYB_TIER } from '@/domain/enums'
import { foldEntityName } from '@/components/auth/name-fold'
import { routes } from '@/lib/routes'
import { asCompliance, raw, rows } from '@/lib/queries/compliance/sql'
import { authorityDigest, grantHoldersIn, type GrantHolderRow } from '@/lib/queries/compliance/kyb'
import { blank } from './input'
import { guarded, ok, Refused, type Handler } from './guard'
import type { ComplianceActionState } from '@/components/compliance/action-state'

const DecideKybInput = z.object({
  kybCheckId: z.string().uuid(),
  tenantId: z.string().uuid(),
  decision: z.enum(['approve', 'defer', 'reject']),
  tierGranted: z.enum(KYB_TIER).optional(),
  note: blank(z.string().max(1000)),
  /** J41: "The signing-authority evidence names these people." — the stock Checkbox, `on` or absent. */
  authorityConfirmed: blank(z.literal('on')),
  /** SEC2-030: `kybOrgDetail(...).authority.digest` as the page rendered it, posted with the tick. */
  authorityDigest: blank(z.string().regex(/^[0-9a-f]{64}$/)),
  idempotencyKey: z.string().min(8),
})

/** SEC2-030's refusal: the holders changed while the file was open. Its sentence is
 *  `compliance.shared.refused.authority_changed`; it joins COMPLIANCE_REFUSALS with the lane that
 *  owns components/compliance/refusals.ts (hand-off H-15). */
const AUTHORITY_CHANGED = 'authority_changed'

function isKybConstraintError(e: unknown): 'kyb_t2_bank_own_name' | 'kyb_t2_bank_jurisdiction' | null {
  if (typeof e !== 'object' || e === null) return null
  const msg = String((e as { message?: unknown; cause?: { message?: unknown } }).message ?? (e as { cause?: { message?: unknown } }).cause?.message ?? '')
  if (msg.includes('kyb_t2_bank_own_name')) return 'kyb_t2_bank_own_name'
  if (msg.includes('kyb_t2_bank_jurisdiction')) return 'kyb_t2_bank_jurisdiction'
  return null
}

/** 0908's refusal of a clear: the person is already on another account (J31). */
function isDuplicateIdentity(e: unknown): boolean {
  if (typeof e !== 'object' || e === null) return false
  const err = e as { message?: unknown; cause?: { message?: unknown } }
  return `${String(err.message ?? '')} ${String(err.cause?.message ?? '')}`.includes('duplicate_identity')
}

/** J41: the refusal a T1+ clear of this company meets without the tick, or null when none is
 *  needed (nobody can sign or buy, or every holder was named by the registry at admission). An
 *  officer seat counts like an owner-given grant (SEC2-002). */
function authorityRefusal(
  holders: readonly Pick<GrantHolderRow, 'basis' | 'registryMatched'>[],
): 'sole_member_unconfirmed' | 'authority_unconfirmed' | null {
  if (holders.length === 0 || holders.every((h) => h.registryMatched)) return null
  return holders.some((h) => h.basis === 'sole_member') ? 'sole_member_unconfirmed' : 'authority_unconfirmed'
}

const handler: Handler<z.output<typeof DecideKybInput>, ComplianceActionState> = async ({ session, input, audit }) => {
  const resource = `kyb_check:${input.kybCheckId}`
  if (input.decision === 'approve') {
    if (!input.tierGranted) throw new Refused('not_found', 'a tier is required to approve')
    const tierGranted = input.tierGranted
    let approved: { id: string }[]
    let authorityChecked = false
    try {
      approved = await asCompliance(session, async (tx) => {
        /* J41, before the clear: a customer company's grant holders, named by the evidence. */
        if (tierGranted !== 'T0') {
          const kind = (await rows<{ org_type: string; account_kind: string }>(
            tx,
            raw`select org_type::text as org_type, account_kind::text as account_kind from core.tenant where id = ${input.tenantId}::uuid`,
          ))[0]
          if (kind?.org_type === 'customer' && kind.account_kind === 'company') {
            const holders = await grantHoldersIn(tx, input.tenantId)
            // SEC2-030: a posted tick names the holders the page showed, or nobody.
            if (input.authorityConfirmed === 'on' && input.authorityDigest !== authorityDigest(holders)) {
              throw new Refused(AUTHORITY_CHANGED, input.authorityDigest ? 'holders changed since the file was opened' : 'no authority digest posted')
            }
            const refusal = authorityRefusal(holders)
            if (refusal !== null) {
              if (input.authorityConfirmed !== 'on') throw new Refused(refusal)
              authorityChecked = true
            }
          }
        }
        // The new account's own facts, for a check a payout change re-opened (fix round).
        const opened = (await rows<{ event_trigger: string | null; holder: string | null; account_jurisdiction: string | null; legal_name: string | null }>(
          tx,
          raw`select k.event_trigger::text as event_trigger, a.account_holder_name as holder, a.bank_jurisdiction as account_jurisdiction,
                     t.display_name as legal_name
                from compliance.kyb_check k
                join core.tenant t on t.id = k.tenant_id
                left join lateral (select account_holder_name, bank_jurisdiction from compliance.trusted_payout_account
                                    where tenant_id = k.tenant_id and active order by added_at desc limit 1) a on true
               where k.id = ${input.kybCheckId}::uuid and k.tenant_id = ${input.tenantId}::uuid`,
        ))[0]
        const fromAccount = opened?.event_trigger === 'payout_destination_change' && opened.holder !== null
        const derivedOwnName = fromAccount ? foldEntityName(opened!.holder!) === foldEntityName(opened!.legal_name ?? '') : null
        const derivedJurisdiction = fromAccount ? (opened!.account_jurisdiction?.toUpperCase() ?? null) : null
        return rows<{ id: string }>(
          tx,
          raw`
          update compliance.kyb_check k
             set status = 'cleared',
                 tier_granted = ${input.tierGranted}::core.kyb_tier,
                 bank_account_in_own_name = coalesce(k.bank_account_in_own_name, ${derivedOwnName}::boolean, (
                   select p.bank_account_in_own_name from compliance.kyb_check p
                    where p.tenant_id = k.tenant_id and p.id <> k.id and p.bank_account_in_own_name is not null
                    order by p.created_at desc limit 1)),
                 bank_jurisdiction = coalesce(k.bank_jurisdiction, ${derivedJurisdiction}::text, (
                   select p.bank_jurisdiction from compliance.kyb_check p
                    where p.tenant_id = k.tenant_id and p.id <> k.id and p.bank_jurisdiction is not null
                    order by p.created_at desc limit 1)),
                 checked_at = ops.now(),
                 expires_at = ops.now() + interval '1 year',
                 collected = k.collected || jsonb_build_object('approve_note', ${input.note ?? null}::text)
           where k.id = ${input.kybCheckId}::uuid and k.status = 'pending' and k.tenant_id = ${input.tenantId}::uuid
          returning k.id::text as id
        `,
        )
      })
    } catch (e) {
      if (e instanceof Refused) throw e
      const constraint = isKybConstraintError(e)
      if (constraint) throw new Refused('kyb_t2_bank_mismatch', constraint)
      if (isDuplicateIdentity(e)) throw new Refused('duplicate_identity')
      throw e
    }
    if (!approved[0]) throw new Refused('already_decided')
    await audit('compliance.kyb.approve', resource, {
      tenantId: input.tenantId,
      tierGranted: input.tierGranted,
      bankFacts: 'applicant',
      authorityConfirmed: authorityChecked,
      // SEC2-030: which holders the tick named — the fingerprint of the list the page showed.
      authorityDigest: authorityChecked ? (input.authorityDigest ?? null) : null,
    })
    revalidatePath(routes.compliance.members)
    revalidatePath(routes.compliance.root)
    return ok('kyb_approved')
  }

  if (input.decision === 'reject') {
    const rejected = await asCompliance(session, (tx) =>
      rows<{ id: string }>(
        tx,
        raw`
        update compliance.kyb_check
           set status = 'failed', checked_at = ops.now(),
               collected = collected || jsonb_build_object('reject_reason', ${input.note ?? 'reasons not recorded'}::text)
         where id = ${input.kybCheckId}::uuid and status = 'pending' and tenant_id = ${input.tenantId}::uuid
        returning id::text as id
      `,
      ),
    )
    if (!rejected[0]) throw new Refused('already_decided')
    await audit('compliance.kyb.reject', resource, { tenantId: input.tenantId, reason: input.note ?? null })
    revalidatePath(routes.compliance.members)
    revalidatePath(routes.compliance.root)
    return ok('kyb_rejected')
  }

  // defer: record the conditions, keep the check in the pending queue so it is decided again.
  const deferred = await asCompliance(session, (tx) =>
    rows<{ id: string }>(
      tx,
      raw`
      update compliance.kyb_check
         set collected = collected || jsonb_build_object('deferred_conditions', ${input.note ?? ''}::text, 'deferred_at', ops.now()::text)
       where id = ${input.kybCheckId}::uuid and status = 'pending' and tenant_id = ${input.tenantId}::uuid
      returning id::text as id
    `,
    ),
  )
  if (!deferred[0]) throw new Refused('already_decided')
  await audit('compliance.kyb.defer', resource, { tenantId: input.tenantId, conditions: input.note ?? null })
  revalidatePath(routes.compliance.members)
  return ok('kyb_deferred')
}

export async function decideKybAction(_prev: ComplianceActionState, form: FormData): Promise<ComplianceActionState> {
  return guarded({ action: 'compliance.kyb.decide', permission: 'compliance.kyb.decide', schema: DecideKybInput, form }, handler)
}
