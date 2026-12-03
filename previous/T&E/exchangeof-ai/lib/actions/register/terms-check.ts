/* The terms check, asked by the customer (DECISIONS-SPEC D8, J24, J34; decisions/solo.md §3.2;
   W2-L6). Where no colleague can verify a commitment — no active `sign` holder who authored
   none of its terms — a person who keeps the commitments (`register.commitment.write`) asks
   Exchange of AI to compare its terms with the Order Form. The request IS the customer's
   consent: "we read this commitment and its Order Form to check its terms".

   Since 9 Oct 2026 (founder; plan 3a) nobody HAS to check a commitment before it is sold: an
   unverified commitment's committed rate is checked automatically against the list rate
   (lib/actions/market-seller/rules.ts `committedRateCheck`). This check is the remedy when that
   automatic check refuses (`committed_rate_out_of_range`), and since 0209 (Round 3 · Stage 5) it
   is the exception path WITHOUT PAPERWORK: it needs only the two sell terms (`SELL_TERMS`: the
   committed rate and the model lock) and the Order Form — the one place the Order Form is still
   required, because the person who checks compares the rate with it. The other terms may still be
   "Not entered yet". A commitment it verifies skips the automatic check from then on, and becomes
   an index rate reference (0204 observe_commitment).

   `requestTermsCheckAction` refuses, in this order:
     impersonation_refused  (the guard: a write verb in an impersonated session)
     tier_required          (SEC2-023: the organisation is verified — T1 — first, so the name we
                             compare with the Order Form is one compliance has seen)
     not_found              (not this organisation's commitment — RLS answers both the same)
     already_verified       (nothing to check)
     terms_not_entered      (0209: the committed rate and the model lock entered first; the
                             detail is the sell terms still missing, comma-joined)
     order_form_required    (the rate is checked against the contract: "To check the rate we
                             need the contract. Upload it and ask again." The database's own
                             word for it is `commitment_unevidenced`, read back as this one)
     already_requested      (one open request per commitment)
     terms_check_returned_unchanged
                            (SEC2-022: we returned it for its party or another reason, and
                             neither the terms nor the name has changed since)
     colleague_can_verify   (a CONFIRMED colleague can — the refusal names them; SEC2-006 —
                             only when every term is entered, since a colleague verifies them
                             all: with one pending there is no colleague to point at, 0209)
     terms_check_ask_limit  (SEC2-022: at most TEN asks a day per organisation — checker
                             shopping costs a day; a refusal above spends nothing)
   then writes one `open` row at the commitment's current version (0204/0205 re-check the
   database's half of these, and a race lands on the same codes). The order up to the colleague
   question is `askRefusalOf` (lib/queries/register/terms-check.ts), which `verifierStanding`
   answers pages from. `withdrawTermsCheckAction` takes an open request back (`request_not_open`
   otherwise).

   The names in `colleague_can_verify` travel in the refusal's `detail` for the sentence
   "{names} can check its terms. Ask them." — to the person who asked and nowhere else: the audit
   row carries the code, and a refusal is never stored as an idempotent replay (the guard throws
   past `withIdempotency`). */
'use server'

import { z } from 'zod'

import { registerCode, type Sr2RegisterRefusal } from '@/lib/actions/register/commitment-core'
import { Refused, guardedRegister, ok } from '@/lib/actions/register/guard'
import { listOf } from '@/lib/fmt/list'
import { takeToken } from '@/lib/queries/auth/rate-limit'
import { askRefusalOf, colleagueVerifiers, standingFactsIn, type AskRefusal } from '@/lib/queries/register/terms-check'
import { asRegisterTenant, one, raw } from '@/lib/queries/register/sql'
import type { RegisterState } from '@/components/register/action-state'
import type { RegisterRefusalCode } from '@/components/register/refusals'

/** SEC2-022: asks per organisation per day (a rate-limit bucket in the database, business time).
 *  A corpus-free house number, named once; the refusal's sentence carries no digit. */
const ASKS_PER_DAY = 10
const ASK_WINDOW_MINUTES = 24 * 60

const RequestInput = z.object({
  commitmentId: z.string().uuid(),
  idempotencyKey: z.string().min(8),
  /** The page's locale (RegisterForm posts it): the language the colleagues' names are joined in. */
  locale: z.enum(['en', 'tr']).optional(),
})

const WithdrawInput = z.object({
  requestId: z.string().uuid(),
  idempotencyKey: z.string().min(8),
})

/** An `askRefusalOf` answer as the Register's refusal code. `order_form_required` (0209) is a
 *  code of components/register/refusals.ts like the rest; its sentence is
 *  `register.refusals.order_form_required`. */
function askCode(refusal: AskRefusal): RegisterRefusalCode {
  return registerCode(refusal)
}

/** The database's own refusal of a request (0204/0205/0206 §2, 0209 §2), read back as this area's
 *  code — the race between the checks above and the insert lands on the same words. The
 *  database's `commitment_unevidenced` is the customer's `order_form_required`. */
const DB_CODES: readonly (RegisterRefusalCode | Sr2RegisterRefusal)[] = [
  'already_verified', 'commitment_unevidenced', 'terms_changed', 'tier_required', 'terms_not_entered', 'terms_check_returned_unchanged',
]

function dbRefusal(e: unknown): RegisterRefusalCode | null {
  // Drizzle wraps the driver's error (`cause`); read down the chain.
  for (let c: unknown = e, depth = 0; c && typeof c === 'object' && depth < 4; c = (c as { cause?: unknown }).cause, depth++) {
    const err = c as { code?: unknown; message?: unknown }
    if (err.code === '23505') return 'already_requested'
    const head = String(err.message ?? '').split(':')[0]
    if (head === 'commitment_unevidenced') return 'order_form_required'
    if ((DB_CODES as readonly string[]).includes(head)) return registerCode(head as RegisterRefusalCode)
  }
  return null
}

export async function requestTermsCheckAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.terms_check.request', permission: 'register.commitment.write', schema: RequestInput, form },
    async ({ session, tenant, input, audit }) => {
      if (tenant.kybTier === 'T0') throw new Refused('tier_required')
      const c = await asRegisterTenant(tenant, (tx) => standingFactsIn(tx, input.commitmentId, session.userId))
      if (!c) throw new Refused('not_found')
      const refusal = askRefusalOf(c, { holdsVerb: true, tier: tenant.kybTier })
      // `terms_not_entered` names the sell terms still missing, comma-joined (the market's own
      // `terms_not_entered` carries the same detail).
      if (refusal) throw new Refused(askCode(refusal), refusal === 'terms_not_entered' ? (c.sellPending ?? []).join(',') || undefined : undefined)
      const colleagues = await colleagueVerifiers(tenant.tenantId, input.commitmentId)
      if (colleagues.length > 0) throw new Refused('colleague_can_verify', listOf(colleagues.map((p) => p.name), input.locale ?? 'en'))
      // SEC2-022: the day's asks, taken only by an ask that would otherwise be written.
      const budget = await takeToken(`register.terms_check.request:tenant:${tenant.tenantId}`, ASKS_PER_DAY, ASK_WINDOW_MINUTES)
      if (!budget.allowed) throw new Refused(registerCode('terms_check_ask_limit'))

      const row = await asRegisterTenant(tenant, async (tx) => {
        try {
          return await one<{ id: string }>(
            tx,
            raw`insert into register.verification_request (tenant_id, commitment_id, commitment_version, requested_by)
                values (${tenant.tenantId}::uuid, ${input.commitmentId}::uuid, ${c.version}, ${session.userId}::uuid)
                returning id::text`,
          )
        } catch (e) {
          const code = dbRefusal(e)
          if (code) throw new Refused(code)
          throw e
        }
      })
      await audit('register.terms_check.request', `commitment:${input.commitmentId}`, { outcome: 'ok', request_id: row?.id ?? null, commitment_version: c.version })
      return ok('terms_check_requested', input.commitmentId)
    },
  )
}

export async function withdrawTermsCheckAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'register.terms_check.withdraw', permission: 'register.commitment.write', schema: WithdrawInput, form },
    async ({ tenant, input, audit }) => {
      // RLS (0204 tenant_u) admits only this organisation's OPEN request; anything else is no row.
      const row = await asRegisterTenant(tenant, (tx) =>
        one<{ id: string; commitment_id: string }>(
          tx,
          raw`update register.verification_request set state = 'withdrawn', decided_at = ops.now()
               where id = ${input.requestId}::uuid and state = 'open'
           returning id::text, commitment_id::text`,
        ),
      )
      if (!row) throw new Refused('request_not_open')
      await audit('register.terms_check.withdraw', `commitment:${row.commitment_id}`, { outcome: 'ok', request_id: row.id })
      return ok('terms_check_withdrawn', row.commitment_id)
    },
  )
}
