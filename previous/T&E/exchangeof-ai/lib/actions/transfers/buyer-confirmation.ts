'use server'
/* Server Actions: the buyer's confirmation of a Mode 1 price and units (founder decision 4, D4;
   decisions/buyer-confirm.md §4.5; DECISIONS-SPEC J20).

     confirmBuyerTermsAction    the signed act (X1): the terms and the words the buyer saw, and
                                the tick — an unticked submit is `invalid` on the field (the page
                                never disables the button; ActTick guards it on the client)
     declineBuyerTermsAction    matched → withdrawn (`buyer_declined`), an optional reason code,
                                never free text
     setBuyerConfirmationAction the organisation's option, on or off: an owner or an admin
                                (`settings.org.write`), a customer only, a fresh step-up (SEC-011),
                                under the exclusive advisory lock `createMatch` takes shared;
                                append-only (a new row per change), audited
                                `settings.buyer_confirmation.set`, every owner and admin told
                                (`buyer_confirmation_changed`, cannot be turned off)

   The first two are `quote.accept` — the buy authority: a buyer officer, or an owner holding the
   F1 `buy` grant. No `alsoPermits: ['slice.withdraw']`: an owner holds that verb without being
   able to buy. Registered in ./registry.ts. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { refused as authRefused, ok as authOk, type ActionState } from '@/components/auth/action-state'
import { DECLINE_REASONS } from '@/domain/lifecycle/buyer-confirmation'
import { Refused, guarded } from '@/lib/actions/auth/guard'
import { requireStepUp } from '@/lib/auth/step-up'
import { notifySecurity } from '@/lib/notify/security'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import { routes } from '@/lib/routes'
import { confirmBuyerTerms, declineBuyerTerms, policyLockKey } from './core/buyer-confirmation'
import { signedDecimal, unitsDecimal } from './doors'
import { runForm } from './form'
import type { TransferState } from './state'

type Out = Record<string, string | number | boolean | null>
const uuid = z.string().uuid()
const key = z.string().min(8)

const ConfirmInput = z.object({
  idempotencyKey: key,
  sliceId: uuid,
  expectedPrice: signedDecimal,
  expectedUnits: unitsDecimal,
  expectedCurrency: z.string().trim().length(3),
  textVersion: z.string().min(1).max(20),
  textSha256: z.string().regex(/^[0-9a-f]{64}$/),
  locale: z.enum(['en', 'tr']),
  // An unticked submit is `invalid` on the field, never an act (X1).
  tick: z.literal('on'),
})

export async function confirmBuyerTermsAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  const state = await runForm(ConfirmInput, form, (i, actor) => confirmBuyerTerms(i, actor))
  if (state.status === 'ok') revalidatePath(routes.market.root)
  return state
}

const DeclineInput = z.object({
  idempotencyKey: key,
  sliceId: uuid,
  // Optional, one of four codes; anything else — free text included — is dropped, not refused.
  reason: z.preprocess((v) => (typeof v === 'string' && (DECLINE_REASONS as readonly string[]).includes(v) ? v : undefined), z.enum(DECLINE_REASONS).optional()),
})

export async function declineBuyerTermsAction(_prev: TransferState<Out>, form: FormData): Promise<TransferState<Out>> {
  const state = await runForm(DeclineInput, form, (i, actor) => declineBuyerTerms({ sliceId: i.sliceId, reason: i.reason ?? null }, actor))
  if (state.status === 'ok') revalidatePath(routes.market.root)
  return state
}

const SettingInput = z.object({
  required: z.enum(['on', 'off']),
  idempotencyKey: key,
})

/* The database's own words for a refused change (0606 §1), raised in the transaction: the same
   code the action would have answered, so a path the TypeScript did not foresee still reads as
   the rule. `policy_owner_admin_only` and `policy_not_the_session` cannot be reached through the
   guard (the verb is the owner's and the admin's, the row is the session's); they read as the
   permission they are. */
function policyRefusalOf(e: unknown): 'confirmer_missing' | 'policy_customer_only' | 'permission_denied' | null {
  const messages = [(e as { message?: unknown } | null)?.message, (e as { cause?: { message?: unknown } } | null)?.cause?.message]
  for (const m of messages) {
    if (typeof m !== 'string') continue
    if (m.startsWith('confirmer_missing')) return 'confirmer_missing'
    if (m.startsWith('policy_customer_only')) return 'policy_customer_only'
    if (m.startsWith('policy_owner_admin_only') || m.startsWith('policy_not_the_session')) return 'permission_denied'
  }
  return null
}

/** An owner or an admin turns the organisation's buyer confirmation on or off. */
export async function setBuyerConfirmationAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'settings.buyer_confirmation.set', permission: 'settings.org.write', schema: SettingInput, form },
    async ({ session, input, audit }) => {
      if (!session.organizationId || session.orgType !== 'customer') throw new Refused('policy_customer_only', `org_type:${session.orgType ?? 'none'}`)
      const tenantId = session.organizationId
      requireStepUp(session)
      const required = input.required === 'on'

      let previous: boolean
      try {
        previous = await asStaff(session.userId, async (tx) => {
          // The same key createMatch takes SHARED: a match and a switch never interleave.
          await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended(${policyLockKey(tenantId)}, 0))`)
          const now = await rows<{ required: boolean; holders: number }>(
            tx,
            raw`select market.buyer_confirmation_required(${tenantId}::uuid) as required,
                       (select count(distinct a.user_id)::int from core.v_member_authority a join auth."user" u on u.id = a.user_id
                         where a.tenant_id = ${tenantId}::uuid and a.authority = 'buy' and u.status = 'active') as holders`,
          )
          const was = now[0]?.required === true
          if (was === required) throw new Refused('already_set')
          if (required && (now[0]?.holders ?? 0) === 0) throw new Refused('confirmer_missing')
          await rows(
            tx,
            raw`insert into market.buyer_confirmation_policy (tenant_id, required, set_by)
                values (${tenantId}::uuid, ${required}, ${session.userId}::uuid)`,
          )
          return was
        })
      } catch (e) {
        if (e instanceof Refused) throw e
        const code = policyRefusalOf(e)
        if (code) return authRefused(code)
        throw e
      }

      const ref = await audit('settings.buyer_confirmation.set', `tenant:${tenantId}`, { tenantId, required, previous })
      await notifySecurity({
        event: 'buyer_confirmation_changed',
        tenantId,
        subjectUserId: session.userId,
        actorUserId: session.userId,
        auditRowId: ref,
        meta: { state: required ? 'on' : 'off' },
      })
      // W4 H-3 (B1-S N-6): the option lives in the one Settings page, People section.
      revalidatePath(routes.settings.root)
      return authOk(required ? 'buyer_confirmation_on' : 'buyer_confirmation_off')
    },
  )
}
