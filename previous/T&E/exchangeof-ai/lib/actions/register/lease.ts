/* Lease screen: the finance review that turns a DRAFT verdict into one a disclosure export
   may read (05 §2.7; Invariant 18: "lease verdicts draft until reviewed_by; export reads
   reviewed rows only"). The verdict itself is immutable — 0012 opens only the two review
   columns.

   WHO REVIEWS (DECISIONS-SPEC D14, J17, J35; W2-L6). A finance seat. An owner holds the verb
   too (C0) so a company with nobody in finance is not left with drafts nobody may sign — but an
   owner is REFUSED `finance_reviews` whenever the company has an active finance seat, here in the
   action and not only by a hidden button: the separation between running the account and
   signing its accounts off stays for every team. The refusal names who reviews. It is the
   handler's first question, before any row is read.

   NOTHING IS SIGNED OFF ON TERMS NOT ENTERED YET (B1-S N-2; plan F5; w3-register.md §5.4). A
   commitment whose terms are still "Not entered yet" (`register.commitment.terms_pending`, 0206)
   has a verdict built on terms nobody entered, so the review refuses `terms_not_entered` — after
   `finance_reviews` and `not_found`, before the stamp. The nightly lease engine skips such a
   commitment (B1-I, N-8); this is the defence for a verdict written before a term went pending. */
'use server'

import { z } from 'zod'

import { Refused, guardedRegister, ok } from '@/lib/actions/register/guard'
import { listOf } from '@/lib/fmt/list'
import { financeReviewersOf, mayReviewLease } from '@/lib/queries/register/lease-review'
import { asRegisterTenant, one, raw } from '@/lib/queries/register/sql'
import type { RegisterState } from '@/components/register/action-state'

const Input = z.object({
  assessmentId: z.string().uuid(),
  idempotencyKey: z.string().min(8),
  /** The page's locale (RegisterForm posts it): the language the refusal's names are joined in. */
  locale: z.enum(['en', 'tr']).optional(),
})

export async function reviewLeaseAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.lease.review.request', permission: 'register.lease.review', schema: Input, form },
    async ({ session, tenant, input, audit }) => {
      // D14 / J17: an owner signs off only where the company has no active finance seat. A read
      // that fails throws (action_failed) — it never lets the owner through.
      if (tenant.role === 'owner') {
        const reviewers = await financeReviewersOf(tenant.tenantId)
        if (!mayReviewLease(tenant.role, true, reviewers)) throw new Refused('finance_reviews', listOf(reviewers, input.locale ?? 'en'))
      }
      const row = await asRegisterTenant(tenant, (tx) =>
        one<{ id: string; commitment_id: string; reviewed_by: string | null; pending: number | string | null }>(
          tx,
          raw`select id::text, commitment_id::text, reviewed_by::text as reviewed_by,
                     (select cardinality(c.terms_pending) from register.commitment c where c.id = lease_assessment.commitment_id) as pending
                from register.lease_assessment where id = ${input.assessmentId}::uuid`,
        ),
      )
      if (!row) throw new Refused('not_found')
      // F5: a verdict on terms not entered yet is not signed off (a count, never money).
      if (Number.parseInt(String(row.pending ?? 0), 10) > 0) throw new Refused('terms_not_entered')
      if (row.reviewed_by) return ok('lease_already_reviewed', row.id)
      await asRegisterTenant(tenant, (tx) =>
        tx.execute(
          raw`update register.lease_assessment set reviewed_by = ${session.userId}::uuid, reviewed_at = ops.now()
               where id = ${input.assessmentId}::uuid and reviewed_by is null`,
        ),
      )
      await audit('register.lease.review', `commitment:${row.commitment_id}`, { outcome: 'ok', assessment_id: row.id })
      return ok('lease_reviewed', row.id)
    },
  )
}
