/* Payout destination change request (08 §6: trusted account list, 24-hour first-settlement
   hold, four eyes on every change). The request is a platform record
   (`ops.four_eyes_action`) the organisation cannot approve itself: compliance approves AND
   applies it in one step on /compliance/payouts, never the requester (CHECK
   four_eyes_two_people). The first destination is added at onboarding (P2); this is the
   change path, and only the owner holds `settings.payout.write`.

   THE REQUEST CARRIES THE CHANGE (Wave 0, 24 Sep 2026). This file wrote
   `tenant:<tenantId>:payout:<ref>` while compliance applied against `payout_account:<uuid>`,
   so no customer request was ever reachable from the compliance queue; and compliance then
   TYPED the new reference, holder and jurisdiction itself, after approval, so what was
   approved and what was applied were never compared. Now the request names the account
   (`payout_account:<uuid>`, this organisation's ACTIVE account) and stores what it asks for
   in `payload` — the new reference, holder and jurisdiction, and the reference it replaces.
   The database refuses to move the account to anything else (0902).

   A NEWER REQUEST SUPERSEDES AN OLDER ONE. There is no "cancel", and the owner who made a
   mistake needs a way out: every request lists, in `payload.supersedes`, the requests still
   open for the same account when it was made, and compliance cannot apply a superseded one
   (`payout_request_stale`). Listed by id rather than compared by `requested_at`, because the
   demo's business clock is parked and two requests made minutes apart carry the same stamp.

   SECURITY-R1, 24 Sep 2026 — the same three conditions as the onboarding add
   (lib/actions/onboarding/payout.ts): the owner confirmed it's them in the last ten minutes
   (SEC-011, `step_up_required`); no request while the legal name, jurisdiction or
   registration TM4 compares with is being re-verified (SEC-004,
   `identity_reverification_pending`); and the organisation's people, and the staff who can
   approve, are told (SEC-034). Both refusals are thrown as this guard's `Refused`, so each is a
   code, a sentence and an audit row here too. */
'use server'

import { z } from 'zod'

import { foldEntityName as fold } from '@/components/auth/name-fold'
import { personHolderMatches } from '@/domain/identity/person-holder'

import { hasControlCharacter } from '@/domain/identity/names'
import { identityReverificationPending, noticePayoutChangeRequested } from '@/lib/actions/onboarding/payout-notices'
import { Refused, guardedRegister, ok } from '@/lib/actions/register/guard'
import type { AppSession } from '@/lib/auth/session'
import { isStepUpRequired, requireStepUp, STEP_UP_REQUIRED } from '@/lib/auth/step-up'
import { writeAudit } from '@/lib/queries/auth/audit'
import { payoutSubject } from '@/lib/queries/register/governance'
import { asRegisterStaff, asRegisterTenant, one, raw, rows } from '@/lib/queries/register/sql'
import type { RegisterState } from '@/components/register/action-state'

const noControl = (s: string) => !hasControlCharacter(s)

const Input = z.object({
  /** The trusted account this request replaces — hidden on the form, checked below. */
  accountId: z.string().uuid(),
  accountHolderName: z.string().trim().min(2).max(200).refine(noControl, 'must not contain a line break or a control character'),
  bankJurisdiction: z.string().trim().length(2),
  accountReference: z.string().trim().min(2).max(64).refine(noControl, 'must not contain a line break or a control character'),
  note: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().min(8),
})

/* The name fold is shared with the ADD path (lib/actions/onboarding/payout.ts).

   This file had its own copy, and that copy deleted Turkish: `ı` (U+0131) has no NFD
   decomposition, so the ASCII filter removed it outright, while the locale-less
   `toLowerCase()` maps `I` to `i` and not to `ı`. "Işık Teknoloji A.Ş." and the same name as
   a bank prints it, "IŞIK TEKNOLOJİ A.Ş.", did not fold to the same string — and a mismatch
   here is not a validation message, it refuses the account and writes a `compliance.tm_alert`
   rule TM4 against the organisation. An honest Turkish seller changing their own payout
   account was refused and reported. Işık, Sabancı and Yılmaz all failed; Şişecam and Doğuş
   passed, because ş, ğ and ö decompose and ı does not.

   One fold now, so the add path and the change path cannot disagree about whether a name
   matches — which they also did on company suffixes. */

/* THE ALERT IS COMPLIANCE'S, NOT THE CUSTOMER'S (Wave 0, 24 Sep 2026).

   The TM4 alert was written through the guard's `audit`, i.e. into this organisation's own
   chain — and /register/audit prints every action name on that chain to the organisation, so
   the customer read that a transaction-monitoring alert had been raised about it. The
   refusal itself stays on the tenant's chain (the guard writes it: the owner was told
   `payout_name_mismatch` on screen and may read that back); the ALERT goes to the platform
   chain, which no tenant session reads, with the tenant named in its detail.

   AND IT IS AN ALERT (Wave 0 round 3, verdict2-0 #4 / verdict2-1 #9). That audit row was all
   there was: nothing reached `compliance.tm_alert`, so /compliance/tm never showed it and
   the control did not fire. The row is written now, as staff (the table has no tenant
   policy and 0020 revokes it from the tenant), with the organisation as its subject and the
   reason as its evidence — one open alert per organisation and reason, the rule the
   onboarding add follows (lib/actions/onboarding/payout.ts), under the same lock key. The
   audit row names the alert it raised or joined. */
type Tm4Reason = 'holder_name_mismatch' | 'jurisdiction_mismatch'

async function tmAlert(session: AppSession, tenantId: string, reason: Tm4Reason): Promise<void> {
  const alert = await asRegisterStaff(async (tx) => {
    await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended('tm4:' || ${tenantId}::uuid::text, 0))`)
    // The alert's contents are compliance's (0907): the definer answers only which one is open.
    const open = await one<{ id: string | null }>(
      tx,
      raw`select compliance.open_alert_id('TM4', ${tenantId}::uuid, 'reason', ${reason})::text as id`,
    )
    if (open?.id) return { id: open.id, raised: false }
    const made = await one<{ id: string }>(
      tx,
      raw`insert into compliance.tm_alert (rule, subject_tenant_id, evidence)
          values ('TM4'::compliance.tm_rule, ${tenantId}::uuid, jsonb_build_object('reason', ${reason}::text))
          returning id::text as id`,
    )
    return { id: made?.id ?? null, raised: true }
  })
  await writeAudit({
    tenantId: null,
    actorUserId: session.userId,
    actorRole: session.role,
    action: 'compliance.tm_alert',
    resource: alert.id ? `tm_alert:${alert.id}` : `tenant:${tenantId}`,
    ip: session.ip,
    meta: { rule: 'TM4', reason, tenantId, alertId: alert.id, raised: alert.raised },
  })
}

export async function requestPayoutChangeAction(_prev: RegisterState, form: FormData): Promise<RegisterState> {
  return guardedRegister(
    { action: 'settings.payout.change_request', permission: 'settings.payout.write', schema: Input, form },
    async ({ session, tenant, input, audit }) => {
      // SEC-011, before anything is read. This guard answers a thrown `NotPermitted` as a bare
      // `permission_denied` with no row, so the step-up refusal is re-thrown as its own code.
      try {
        requireStepUp(session)
      } catch (e) {
        if (isStepUpRequired(e)) throw new Refused(STEP_UP_REQUIRED, 'step_up_required')
        throw e
      }
      const accountId = input.accountId.toLowerCase()
      const jurisdiction = input.bankJurisdiction.toUpperCase()

      // SEC-004: the facts TM4 compares with are under review; nothing is requested.
      if (await asRegisterStaff((tx) => identityReverificationPending(tx, tenant.tenantId))) {
        throw new Refused('identity_reverification_pending', 'the company details are being checked again')
      }

      const found = await asRegisterTenant(tenant, async (tx) => ({
        t: await one<{ display_name: string; jurisdiction: string }>(
          tx,
          raw`select display_name, jurisdiction from core.tenant t where t.id = ${tenant.tenantId}::uuid`,
        ),
        /* W2-L7 (D10, J30): a personal account's own name is the person's identity-verified name,
           and its bank's country their residence — read here, in the tenant session. */
        person:
          tenant.accountKind === 'personal'
            ? await one<{ legal_name: string; residence: string }>(
                tx,
                raw`select legal_name, residence from core.personal_identity where tenant_id = ${tenant.tenantId}::uuid`,
              )
            : null,
        // THIS organisation's ACTIVE account, or nothing: a foreign or retired id is the
        // same answer as no account at all.
        account: await one<{ ref: string }>(
          tx,
          raw`select processor_external_account_ref as ref from compliance.trusted_payout_account
               where id = ${accountId}::uuid and tenant_id = ${tenant.tenantId}::uuid and active`,
        ),
        // The (tenant_id, ref) UNIQUE would otherwise refuse the change only at apply, as an
        // error on compliance's screen instead of a sentence on this one.
        inUse: await one<{ id: string }>(
          tx,
          raw`select id::text from compliance.trusted_payout_account
               where tenant_id = ${tenant.tenantId}::uuid and processor_external_account_ref = ${input.accountReference}
                 and id <> ${accountId}::uuid
               limit 1`,
        ),
      }))
      if (!found.t) throw new Refused('not_found')
      if (!found.account) throw new Refused('payout_no_account')
      if (tenant.accountKind === 'personal' && !found.person) throw new Refused('not_found')
      const nameMatches = found.person
        ? personHolderMatches(input.accountHolderName, found.person.legal_name)
        : fold(input.accountHolderName) === fold(found.t.display_name)
      const ownCountry = found.person ? found.person.residence.toUpperCase() : found.t.jurisdiction.toUpperCase()
      if (!nameMatches || jurisdiction !== ownCountry) {
        await tmAlert(session, tenant.tenantId, !nameMatches ? 'holder_name_mismatch' : 'jurisdiction_mismatch')
        throw new Refused('payout_name_mismatch')
      }
      if (found.inUse) throw new Refused('payout_reference_in_use')

      const subject = payoutSubject(accountId)
      const row = await asRegisterStaff(async (tx) => {
        const open = await rows<{ id: string }>(
          tx,
          // Open = neither decided nor returned (0912, W5-S): a returned request supersedes nothing.
          raw`select id::text from ops.four_eyes_action
               where kind = 'payout_destination_change' and subject_ref = ${subject}
                 and executed_at is null and approved_at is null and returned_at is null`,
        )
        const payload = {
          processor_ref: input.accountReference,
          holder: input.accountHolderName,
          jurisdiction,
          from_ref: found.account!.ref,
          supersedes: open.map((o) => o.id),
        }
        return one<{ id: string }>(
          tx,
          raw`insert into ops.four_eyes_action (kind, subject_ref, requested_by, note, payload)
              values ('payout_destination_change', ${subject}, ${session.userId}::uuid, ${input.note ?? null}, ${JSON.stringify(payload)}::jsonb)
              returning id::text`,
        )
      })
      // The audit row names the request, never the references (08 §6: the full account
      // number never reaches this system, and the log is not where a reference lives).
      const ref = await audit('settings.payout.change_requested', `four_eyes_action:${row?.id}`, { outcome: 'ok', four_eyes: 'required' })
      await noticePayoutChangeRequested(session, tenant.tenantId, row?.id ?? null, ref, (fn) => asRegisterStaff(fn))
      return ok('payout_change_requested', row?.id)
    },
  )
}
