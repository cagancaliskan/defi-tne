/* Step 4 — the payout account, and the highest-value control in the whole risk playbook.

   08 §6 adopts the EU ETS Union Registry's surviving controls almost verbatim, and two of
   them live here:

     · TRUSTED ACCOUNT LIST — a settlement may only reach a destination on the list, and
       adding one requires re-verification.
     · THE 24-HOUR HOLD on the first settlement to any newly added destination. "Costs an
       honest seller one day, once — and converts an irreversible theft into a reversible
       one. Pound for pound the highest-value control in this document." The hold is a
       GENERATED column on `compliance.trusted_payout_account`, so it is arithmetic, not a
       policy someone can be talked out of.

   The FIRST destination is added without a second approver, because there is nothing yet to
   change and requiring four eyes to open an account would mean nobody can onboard alone.
   Every later change needs two named people (08 §6 four-eyes) AND re-opens know-your-
   business as an event (08 §2.1 T2 "event-driven on … payout change").

   TM4: the holder name or the jurisdiction not matching the entity on file is refused and
   raised as an alert, not saved and flagged. An account in someone else's name is the exact
   shape the T2 bank requirement exists to remove.

   SECURITY-R1, 24 Sep 2026 — THREE MORE THINGS BEFORE ANY DESTINATION MOVES.
     · SEC-011: the person confirmed it's them in the last ten minutes (`requireStepUp`), on
       the first add and on every change request alike. A payout destination is where the
       money goes; an open laptop is not the owner.
     · SEC-004: TM4 compares the holder with the LIVE legal name and jurisdiction, so while a
       change of either (or of the registration) is being re-verified — the pending check
       db/migrations/0044 opens — nothing is added or requested:
       `identity_reverification_pending`. Rename, add a third party's account, rename back no
       longer works: the rename holds the payout door shut until compliance clears it.
     · SEC-034: the organisation's owners, admins and finance are told, and a change request
       reaches the staff who can approve it (lib/actions/onboarding/payout-notices.ts).

   25 Sep 2026 (W2-L7; DECISIONS-SPEC D10, J30) — A PERSONAL ACCOUNT'S OWN NAME IS THE PERSON'S.
   TM4 compares the holder with the identity-verified legal name by the person fold
   (domain/identity/person-holder.ts), and the bank's country with the country of residence; a
   joint holder is `holder_name_mismatch`. The legal name is read in the TENANT session before
   the staff-shaped transaction (0049: app_staff reads no person's identity); a person with no
   details on file is `profile_incomplete`, never a comparison against nothing. The 24-hour
   hold, SEC-007 and the maker–checker on changes are unchanged. */
'use server'

import { z } from 'zod'

import { ok, type ActionState } from '@/components/auth/action-state'
import { foldEntityName } from '@/components/auth/name-fold'
import type { AuthRefusalCode } from '@/components/auth/refusals'
import { hasControlCharacter } from '@/domain/identity/names'
import { personHolderMatches } from '@/domain/identity/person-holder'
import { Refused, guarded } from '@/lib/actions/onboarding/guard'
import { identityReverificationPending, noticePayoutAdded, noticePayoutChangeRequested } from '@/lib/actions/onboarding/payout-notices'
import { requireStepUp } from '@/lib/auth/step-up'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asStaff, asTenant, raw, rows, toIso, type Tx } from '@/lib/queries/auth/sql'

/* `identity_reverification_pending` joins AUTH_REFUSALS with the Wave 1 lane that owns
   components/auth/refusals.ts (SECURITY-R1 §5); its sentence is
   `onboarding.refusals.identity_reverification_pending`. Widened here until then. */
const IDENTITY_REVERIFICATION_PENDING = 'identity_reverification_pending' as string as AuthRefusalCode

const noControl = (s: string) => !hasControlCharacter(s)

const AddPayoutInput = z.object({
  accountHolderName: z.string().trim().min(2).max(200).refine(noControl, 'must not contain a line break or a control character'),
  bankJurisdiction: z.string().trim().length(2),
  /** Only a reference — the last characters. The full number never reaches this system. */
  accountReference: z.string().trim().min(2).max(64).refine(noControl, 'must not contain a line break or a control character'),
  idempotencyKey: z.string().min(8),
})

/* ONE TRANSACTION, ONE TENANT AT A TIME (Wave 0, 24 Sep 2026).

   "Is this the first destination?" and the insert were two transactions, so two adds sent at
   the same moment both counted none, both skipped four eyes, and the organisation ended up
   with two trusted destinations and no second person on either. The count and the insert now
   run in one transaction that first takes a per-tenant advisory lock: the second add waits,
   then counts the first one's row, and is sent down the four-eyes path. The database takes
   the same lock and refuses the same insert itself (0905), for a writer that is not this
   action.

   EVERY DESTINATION COUNTS, RETIRED ONES TOO (Wave 0 round 3, verdict2-0 #3). The count read
   only ACTIVE accounts, so an organisation whose destination had been retired was "first"
   again and added a new one with nobody else looking — a destination change in two steps,
   neither of them approved. "First" now means the organisation has never had one.

   ANY OTHER ADD IS A CHANGE REQUEST, AND IS FILED AS ONE. This path used to refuse with
   `payout_change_four_eyes`, whose sentence says "the change is with compliance and needs a
   second named approver" — and file nothing, so the sentence was false, and an organisation
   whose only destination was retired (which /settings/payout answers with this very form)
   could neither add nor request. The same values are now recorded as the four-eyes request
   /settings/payout records (lib/actions/register/payout.ts; the payload 0902 binds and the
   compliance apply writes), against:
     · the organisation's account that already carries this reference, when one does — so
       the request cannot collide with the (tenant_id, reference) UNIQUE at apply;
     · otherwise its newest ACTIVE account, the one settlement pays;
     · otherwise its newest account, which the apply re-opens (reactivation is four-eyes).
   Values identical to the active destination on file are not a change: nothing is written
   and the answer is `ok('payout_on_file')`, which the form says in words. A filed request
   answers `ok('payout_change_requested')` — it is not a refusal, and is not audited as one.

   The TM4 alert is compliance's, not the customer's: a `compliance.tm_alert` row for the
   /compliance/tm queue, and its audit row on the platform chain (tenant named in the
   detail), never the tenant chain /register/audit prints to the organisation. The refusal
   the owner read on screen stays on the tenant chain, written by the guard. */
type Tm4Reason = 'holder_name_mismatch' | 'jurisdiction_mismatch'

type AddOutcome =
  | { kind: 'no_tenant' }
  | { kind: 'identity_pending' }
  | { kind: 'mismatch'; reason: Tm4Reason; alertId: string | null; raised: boolean }
  | { kind: 'on_file' }
  | { kind: 'change_requested'; id: string | null }
  | { kind: 'added'; id: string | null; holdUntil: Date | string | null }

type AccountRow = { id: string; ref: string; holder: string; jurisdiction: string | null; active: boolean }

/* One open TM4 alert per organisation and reason: a second mismatch while the first is still
   untriaged is the same finding, and its staff-chain audit row names the alert it joined. The
   lock makes "is one open?" and the insert one step for the onboarding path and the change
   request path (lib/actions/register/payout.ts) alike. */
async function raiseTm4(tx: Tx, tenantId: string, reason: Tm4Reason): Promise<{ alertId: string | null; raised: boolean }> {
  await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended('tm4:' || ${tenantId}::uuid::text, 0))`)
  // The alert's contents are compliance's (0907): the definer answers only which one is open.
  const open = await rows<{ id: string | null }>(
    tx,
    raw`select compliance.open_alert_id('TM4', ${tenantId}::uuid, 'reason', ${reason})::text as id`,
  )
  if (open[0]?.id) return { alertId: open[0].id, raised: false }
  const made = await rows<{ id: string }>(
    tx,
    raw`insert into compliance.tm_alert (rule, subject_tenant_id, evidence)
        values ('TM4'::compliance.tm_rule, ${tenantId}::uuid, jsonb_build_object('reason', ${reason}::text))
        returning id::text as id`,
  )
  return { alertId: made[0]?.id ?? null, raised: true }
}

export async function addPayoutAccountAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  return guarded(
    { action: 'onboarding.payout.add', permission: 'settings.payout.write', schema: AddPayoutInput, form },
    async ({ session, input, audit }) => {
      const tenantId = session.organizationId
      if (!tenantId) throw new Refused('org_creation_refused', 'no active organisation')
      // SEC-011: before anything is read or written.
      requireStepUp(session)
      const jurisdiction = input.bankJurisdiction.toUpperCase()

      // A person's own name and residence, in the tenant session (J30).
      let person: { legalName: string; residence: string } | null = null
      if (session.accountKind === 'personal') {
        const found = await asTenant({ tenantId, userId: session.userId, orgType: 'customer', role: session.role }, (tx) =>
          rows<{ legal_name: string; residence: string }>(tx, raw`select legal_name, residence from core.personal_identity where tenant_id = ${tenantId}::uuid`),
        )
        if (!found[0]) throw new Refused('profile_incomplete', 'the person\'s details come first')
        person = { legalName: found[0].legal_name, residence: found[0].residence.toUpperCase() }
      }

      const outcome = await asStaff(session.userId, async (tx): Promise<AddOutcome> => {
        // The key 0905's insert trigger takes too: the canonical uuid text, whatever case the
        // session carries it in.
        await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended('payout_first:' || ${tenantId}::uuid::text, 0))`)
        const found = await rows<{ display_name: string; jurisdiction: string }>(
          tx,
          raw`select t.display_name, t.jurisdiction from core.tenant t where t.id = ${tenantId}::uuid`,
        )
        const tenant = found[0]
        if (!tenant) return { kind: 'no_tenant' }

        // SEC-004: the name and country TM4 compares with are under review; nothing moves.
        if (await identityReverificationPending(tx, tenantId)) return { kind: 'identity_pending' }

        // `foldEntityName` (components/auth/name-fold.ts) replaced a local fold that deleted
        // Turkish dotless ı before comparing, so "Işık" and "IŞIK" — one company, two ways of
        // typing it — were not the same name and the refusal below fired with a TM4 alert.
        const nameMatches = person
          ? personHolderMatches(input.accountHolderName, person.legalName)
          : foldEntityName(input.accountHolderName) === foldEntityName(tenant.display_name)
        const jurisdictionMatches = jurisdiction === (person ? person.residence : tenant.jurisdiction.toUpperCase())
        if (!nameMatches || !jurisdictionMatches) {
          const reason: Tm4Reason = !nameMatches ? 'holder_name_mismatch' : 'jurisdiction_mismatch'
          return { kind: 'mismatch', reason, ...(await raiseTm4(tx, tenantId, reason)) }
        }

        // Every destination the organisation has ever had — active first, newest first.
        const accounts = await rows<AccountRow>(
          tx,
          raw`select p.id::text as id, p.processor_external_account_ref as ref, p.account_holder_name as holder,
                     p.bank_jurisdiction::text as jurisdiction, p.active
                from compliance.trusted_payout_account p
               where p.tenant_id = ${tenantId}::uuid
               order by p.active desc, p.added_at desc, p.id`,
        )

        if (accounts.length === 0) {
          const inserted = await rows<{ id: string; first_settlement_hold_until: Date | string }>(
            tx,
            raw`insert into compliance.trusted_payout_account
                  (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction)
                values (${tenantId}::uuid, ${input.accountReference}, ${input.accountHolderName}, ${jurisdiction})
                returning id, first_settlement_hold_until`,
          )
          return { kind: 'added', id: inserted[0]?.id ?? null, holdUntil: inserted[0]?.first_settlement_hold_until ?? null }
        }

        // 08 §6: a change of destination needs two named people. Nothing is inserted; the
        // request is recorded here and approved on /compliance/payouts.
        const target = accounts.find((a) => a.ref === input.accountReference) ?? accounts[0]
        if (
          target.active &&
          target.ref === input.accountReference &&
          target.holder === input.accountHolderName &&
          (target.jurisdiction ?? '').toUpperCase() === jurisdiction
        ) {
          return { kind: 'on_file' }
        }
        const subject = `payout_account:${target.id}`
        const open = await rows<{ id: string }>(
          tx,
          // Open = neither decided nor returned (0912, W5-S): a returned request supersedes nothing.
          raw`select f.id::text as id from ops.four_eyes_action f
               where f.kind = 'payout_destination_change' and f.subject_ref = ${subject}
                 and f.executed_at is null and f.approved_at is null and f.returned_at is null`,
        )
        const payload = {
          processor_ref: input.accountReference,
          holder: input.accountHolderName,
          jurisdiction,
          from_ref: target.ref,
          supersedes: open.map((o) => o.id),
        }
        const request = await rows<{ id: string }>(
          tx,
          raw`insert into ops.four_eyes_action (kind, subject_ref, requested_by, payload)
              values ('payout_destination_change', ${subject}, ${session.userId}::uuid, ${JSON.stringify(payload)}::jsonb)
              returning id::text as id`,
        )
        return { kind: 'change_requested', id: request[0]?.id ?? null }
      })

      if (outcome.kind === 'no_tenant') throw new Refused('org_creation_refused', 'no tenant row')
      if (outcome.kind === 'identity_pending') throw new Refused(IDENTITY_REVERIFICATION_PENDING, 'the company details are being checked again')
      if (outcome.kind === 'mismatch') {
        await writeAudit({
          tenantId: null,
          actorUserId: session.userId,
          actorRole: session.role,
          action: 'compliance.tm_alert',
          resource: outcome.alertId ? `tm_alert:${outcome.alertId}` : `tenant:${tenantId}`,
          ip: session.ip,
          meta: { rule: 'TM4', reason: outcome.reason, declaredJurisdiction: jurisdiction, tenantId, alertId: outcome.alertId, raised: outcome.raised },
        })
        throw new Refused('payout_name_mismatch')
      }
      if (outcome.kind === 'on_file') return ok('payout_on_file')
      if (outcome.kind === 'change_requested') {
        // The request, never the references (08 §6: a reference is not something the log keeps).
        const ref = await audit('onboarding.payout.change_requested', outcome.id ? `four_eyes_action:${outcome.id}` : `tenant:${tenantId}`, { fourEyes: 'required' })
        await noticePayoutChangeRequested(session, tenantId, outcome.id, ref, (fn) => asStaff(null, fn))
        // A request that was FILED is a success, and says so (Wave 0 round 4, verdict3-1 #7):
        // it used to come back as `refused('payout_change_four_eyes')`, so the page printed
        // "REFUSED … this refusal is recorded" over a request that had just been recorded, and
        // the guard wrote a refused outcome row for it. Same code and meaning as
        // /settings/payout's request (lib/actions/register/payout.ts); the idempotency key
        // still replays this answer on a double submit instead of filing a second request.
        return ok('payout_change_requested')
      }

      const ref = await audit('onboarding.payout.add', outcome.id ? `trusted_payout_account:${outcome.id}` : `tenant:${tenantId}`, {
        first: true,
        bankJurisdiction: jurisdiction,
        holdUntil: toIso(outcome.holdUntil),
      })
      await noticePayoutAdded(session, tenantId, ref)
      return ok('payout_added')
    },
  )
}
