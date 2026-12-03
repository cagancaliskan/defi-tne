/* Commitments: save the terms (every save a revision), and verify them as a second human
   (16 §4.4; PRD §2.2.3; ADR-14).

   B1-S N-2 (w3-register.md §4.4–§4.5, §5.4; BUILD-SPEC-W3-7 V4): a commitment is entered in two
   acts. `saveCommitmentAction` stores the seven basics — with the Order Form the upload handler
   already stored when there is one (`documentId` — never a file in this body; optional, and no
   citation is asked for since 9 Oct 2026, plan 3a) — and marks every other term "Not entered
   yet"; `saveCommitmentTermAction` then saves one term per screen against the version the screen
   read. Only the two terms a transfer reads (`SELL_TERMS`: committed rate, model lock) stand
   between a commitment and a sale; the rest are optional details, and verification — still
   offered, no longer required to sell — waits for them. The full record in one go is `pnpm te
   commitment load` only (commitment-core.ts `saveCommitmentIn`).

   `verifyCommitmentAction` refuses, in this order (`verifyRefusalOf`,
   lib/queries/register/terms-check.ts — the order verify mode is drawn from):
     impersonation_refused / permission_denied   (the guard)
     not_found · already_verified
     terms_not_entered              (F5: every term entered or marked first)
     committed_rate_not_positive · attested_rate_implausible   (SEC-024, P5-A#4)
     verifier_must_differ           (16 §4.4, 0101: the verifier authored no term)
     verification_needs_compliance  (SEC2-027: nobody is recorded as entering it)
     tier_required                  (founder Q3: nobody verifies for an unverified organisation)
     verifier_unconfirmed           (SEC2-006: a signer compliance has not reviewed yet)
     order_form_not_opened          (N-11: the verifier opened the Order Form after this version)
   0205 holds the database's half of each; a race lands on the same codes. */
'use server'

import { z } from 'zod'

import { isPendingTerm, type PendingTerm } from '@/domain/register/terms'
import {
  CommitmentBasicsSchema,
  basicsProblem,
  clauseRefsFromForm,
  lockForTermIn,
  registerCode,
  saveBasicsIn,
  saveTermIn,
  stepChangesFromText,
  termValueFrom,
  type Sr2RegisterRefusal,
} from '@/lib/actions/register/commitment-core'
import { Refused, guardedRegister, invalid, ok } from '@/lib/actions/register/guard'
import { enteredByIn } from '@/lib/queries/register/computations'
import { standingFactsIn, verifyRefusalOf } from '@/lib/queries/register/terms-check'
import { asRegisterTenant, one, raw } from '@/lib/queries/register/sql'
import type { RegisterState } from '@/components/register/action-state'
import type { RegisterRefusalCode } from '@/components/register/refusals'

const Envelope = z.object({ idempotencyKey: z.string().min(8) }).passthrough()

/** A refusal the save functions throw as a plain `Error(code)`, read back as this area's code. */
function saveRefusal(e: unknown): Refused | null {
  if (!(e instanceof Error)) return null
  if (e.message === 'commitment_not_found' || e.message === 'document_not_found') return new Refused('not_found')
  if (e.message === 'commitment_changed') return new Refused('commitment_changed')
  return null
}

function issuesOf(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const issue of error.issues) {
    const path = issue.path.join('.') || '_'
    if (!(path in fields)) fields[path] = issue.message
  }
  return fields
}

/** The first save — the Order Form and the seven basics — or an edit of the basics. */
export async function saveCommitmentAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.commitment.save.request', permission: 'register.commitment.write', schema: Envelope, form },
    async ({ tenant, input, audit }) => {
      const record: Record<string, unknown> = { ...input }
      delete record.idempotencyKey
      delete record.locale
      for (const k of Object.keys(record)) if (k.startsWith('clause.')) delete record[k]
      record.clauseRefs = clauseRefsFromForm(form)
      if (form.has('stepChanges')) record.stepChanges = stepChangesFromText(String(form.get('stepChanges') ?? ''))
      else delete record.stepChanges
      const parsed = CommitmentBasicsSchema.safeParse(record)
      if (!parsed.success) return invalid(issuesOf(parsed.error))
      const basics = parsed.data
      const problem = basicsProblem(basics)
      if (problem) throw new Refused(registerCode(problem.code), problem.code === 'clause_ref_required' ? problem.field : undefined)

      const saved = await asRegisterTenant(tenant, async (tx) => {
        try {
          return await saveBasicsIn(tx, tenant.tenantId, basics)
        } catch (e) {
          throw saveRefusal(e) ?? e
        }
      })
      await audit('register.commitment.save', `commitment:${saved.id}`, {
        outcome: 'ok',
        step: 'basics',
        version: saved.version,
        created: saved.created,
        reopened_verification: saved.reopened,
        document_id: basics.documentId ?? null,
      })
      // `detail` is the version now on file: the next screen of the flow saves against it.
      return ok(saved.created ? 'commitment_created' : saved.reopened ? 'commitment_saved_reopened' : 'commitment_saved', saved.id, String(saved.version))
    },
  )
}

const TermInput = z.object({
  commitmentId: z.string().uuid(),
  field: z
    .string()
    .refine((v) => isPendingTerm(v), { message: 'not a term that is entered' })
    .transform((v) => v as PendingTerm),
  version: z.coerce.number().int().min(1),
  idempotencyKey: z.string().min(8),
  value: z.string().optional(),
  unit: z.string().optional(),
  currency: z.string().optional(),
  models: z.string().optional(),
})

/** One term: its value, where the Order Form says it, and its removal from the terms not
 *  entered yet — against the version the screen read (`commitment_changed` otherwise). */
export async function saveCommitmentTermAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.commitment.save.request', permission: 'register.commitment.write', schema: TermInput, form },
    async ({ tenant, input, audit }) => {
      const read = termValueFrom(input.field, input)
      const clause = clauseRefsFromForm(form)[input.field]
      const saved = await asRegisterTenant(tenant, async (tx) => {
        try {
          const locked = await lockForTermIn(tx, input.commitmentId, input.version)
          if (!read.ok) return read
          return { ok: true as const, ...(await saveTermIn(tx, input.commitmentId, input.field, read.value, clause, locked)) }
        } catch (e) {
          throw saveRefusal(e) ?? e
        }
      })
      if (!saved.ok) {
        if ('refusal' in saved) throw new Refused(saved.refusal)
        return invalid(saved.fields)
      }
      await audit('register.commitment.save', `commitment:${input.commitmentId}`, {
        outcome: 'ok',
        step: input.field,
        version: saved.version,
        reopened_verification: saved.reopened,
        pending: saved.pending.length,
      })
      return ok(saved.reopened ? 'commitment_saved_reopened' : 'commitment_saved', input.commitmentId, String(saved.version))
    },
  )
}

const VerifyInput = z.object({
  commitmentId: z.string().uuid(),
  confirm: z.literal('on', { message: 'confirm that each term matches its quote' }),
  confirmNote: z.string().trim().max(1000).optional(),
  idempotencyKey: z.string().min(8),
})

/** 0205's refusals of a verification, read back as this area's codes when a race beats the
 *  checks above (a review opened, a term saved, between the read and the update). */
const VERIFY_DB_CODES: readonly (RegisterRefusalCode | Sr2RegisterRefusal)[] = [
  'verifier_must_differ', 'verification_needs_compliance', 'verifier_unconfirmed', 'terms_not_entered',
]

function verifyDbRefusal(e: unknown): Refused | null {
  for (let c: unknown = e, depth = 0; c && typeof c === 'object' && depth < 4; c = (c as { cause?: unknown }).cause, depth++) {
    const head = String((c as { message?: unknown }).message ?? '').split(':')[0]
    if ((VERIFY_DB_CODES as readonly string[]).includes(head)) return new Refused(registerCode(head as Sr2RegisterRefusal))
  }
  return null
}

export async function verifyCommitmentAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.commitment.verify.request', permission: 'register.commitment.verify', schema: VerifyInput, form },
    async ({ session, tenant, input, audit }) => {
      const outcome = await asRegisterTenant(tenant, async (tx) => {
        // Every fact under the row lock; the two rate checks are compared in SQL on the `numeric`
        // columns themselves (CLAUDE.md rule 3; lib/queries/register/terms-check.ts).
        const facts = await standingFactsIn(tx, input.commitmentId, session.userId, true)
        if (!facts) throw new Refused('not_found')
        const refusal = verifyRefusalOf(facts, { holdsVerb: true, tier: tenant.kybTier }, { atSubmit: true })
        if (refusal === 'committed_rate_not_positive') throw new Refused('committed_rate_not_positive')
        if (refusal === 'attested_rate_implausible') throw new Refused('attested_rate_implausible')
        if (refusal) throw new Refused(registerCode(refusal))
        const entered = await enteredByIn(tx, input.commitmentId)
        try {
          await tx.execute(
            raw`update register.commitment set data_quality = 'verified', verified_by = ${session.userId}::uuid, verified_at = ops.now()
                 where id = ${input.commitmentId}::uuid`,
          )
        } catch (e) {
          throw verifyDbRefusal(e) ?? e
        }
        // ADR-14 / 16 §4.4: the attested rate becomes one observed_bilateral reference, through
        // the one SECURITY DEFINER door (0201), under the provider's instrument (0205). NULL when
        // there is nothing to observe.
        const ref = await one<{ ref: string | null }>(tx, raw`select register.record_observed_bilateral(${input.commitmentId}::uuid)::text as ref`)
        return { marketReferenceId: ref?.ref ?? null, enteredBy: entered.userId }
      })
      await audit('register.commitment.verify', `commitment:${input.commitmentId}`, {
        outcome: 'ok',
        entered_by: outcome.enteredBy,
        market_reference_id: outcome.marketReferenceId,
        confirm_note: input.confirmNote ? 'present' : null,
      })
      return ok(outcome.marketReferenceId ? 'commitment_verified_reference' : 'commitment_verified', input.commitmentId, outcome.marketReferenceId ?? undefined)
    },
  )
}
