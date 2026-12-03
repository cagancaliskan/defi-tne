/* The payee's payout account, as the PROCESSOR verified it (Round 4 · Part 3 · Stage A, lane L3b; plan "PART 3",
   "Payments": "The payout-account webhook writes `trusted_payout_account` from the processor-verified account; any
   change opens four-eyes + re-KYB + the 24 h hold"; ADR-0017 §3 decision 5; migration 0917; 08 §6).

   THE TRIP. `/go/payout-account` (lib/payments/doors.ts) asks `payments.onboardPayee` for the processor's hosted page —
   Stripe Express Account Links; iyzico has none and creates its sub-merchant from an IBAN (stage F); the mock hosted page
   in dev and e2e — and records the account on `market.processor_party` (0610: `account_ref`, `origin = 'onboarded'`).
   The person names their bank account THERE, and comes back to `/back/payout-account`.

   ONE WRITER (`applyPayeeStatus`). Whoever learns the account's state — the return (`/back/payout-account`), the Stripe
   `account.updated` webhook (lib/transfers/webhook-handlers.ts, lane L3a's handler, which now calls this) and
   `processor_sync`'s payee refresh (lib/actions/transfers/core/processor-sync.ts) — hands the processor's answer
   (`payeeStatus`, always re-fetched, never a payload) to this one function, so the three cannot disagree:

     1. the processor's external account vs the organisation's trusted destinations (`compliance.trusted_payout_account`,
        under the same per-organisation lock the onboarding action and 0905's trigger take):
          · NONE ON FILE  → the first destination is INSERTED from the processor's account (reference, holder, country,
                            last four, processor) — no second person (0905), the 24-hour hold starts (the generated
                            `first_settlement_hold_until`). TM4 first: a holder or country that is not the organisation's
                            (the person's own legal name and residence for a personal account, J30) is NOT written; a TM4
                            alert goes to compliance, as the onboarding form does it;
          · THE SAME      → the row learns the processor, its payouts switch and the last four digits (0917; none of the
                            columns the change trigger judges);
          · A DIFFERENT ONE (a new account id, holder or country) → NEVER written onto the row. It is filed as the
                            `payout_destination_change` four-eyes request with 0902's payload, requested by the person
                            who came back from the processor's page; the compliance apply then moves the destination,
                            re-opens KYB and restarts the 24-hour hold (0905). Without a person (a webhook, a job) the
                            request cannot name a requester, so nothing is filed: payouts stay off, a Sev-3 page tells the
                            desk, and the owner's next trip through `/go/payout-account` files it;
          · while an identity re-verification TM4 depends on is pending (SEC-004), nothing is written.
     2. the payouts switch the release reads (`market.processor_party.payouts_enabled`, the `payee_payouts_disabled`
        blocker, lane L3a) is ON only when the processor says payouts are enabled AND the account it pays into IS the
        organisation's trusted active destination — so no release reaches a bank account nobody approved, whatever the
        processor would do with it.

   A party the MOCK processor adopted (`origin = 'adopted'`: a destination typed before Part 3, lane L3a) keeps the old
   behaviour: its switch is the processor's, and its typed destination is not rewritten.

   Not "use server": called by the doors, the webhook handler and the job. */
import type { AppAdapters } from '@/adapters'
import type { PayeeStatus, Processor } from '@/adapters/types'
import { foldEntityName } from '@/components/auth/name-fold'
import { personHolderMatches } from '@/domain/identity/person-holder'
import { identityReverificationPending, noticePayoutChangeRequested } from '@/lib/actions/onboarding/payout-notices'
import type { AppSession } from '@/lib/auth/session'
import { withSession } from '@/lib/db/withSession'
import { log } from '@/lib/log'
import { notifySecurity } from '@/lib/notify/security'
import { writeAudit } from '@/lib/queries/auth/audit'
import { asStaff, raw, rows, toIso, type Tx } from '@/lib/queries/auth/sql'

export type PayeeDeps = { adapters?: () => Promise<Pick<AppAdapters, 'payments' | 'pager'>> }

async function bundle(deps: PayeeDeps) {
  return (deps.adapters ?? (async () => (await import('@/adapters')).adapters()))()
}

export type PayeeOutcome =
  /** The processor reports no bank account yet (onboarding not finished). */
  | 'no_account'
  /** A mock-adopted party: the switch is the processor's, the typed destination untouched. */
  | 'adopted'
  /** An identity re-verification TM4 reads is pending, or a person's details are not on file: nothing written. */
  | 'identity_pending'
  /** TM4: the account's holder or country is not the organisation's. Not written; compliance is alerted. */
  | 'mismatch'
  /** The first destination, written from the processor's account; the 24-hour hold starts. */
  | 'added'
  /** The processor's account is the trusted active destination. */
  | 'on_file'
  /** A different account; its four-eyes request is already open. */
  | 'change_open'
  /** A different account; the four-eyes request was filed now, by the person who came back. */
  | 'change_requested'
  /** A different account, learned without a person (a webhook, a job): payouts off, the desk paged, nothing filed. */
  | 'change_unfiled'

export type PayeeResult = { outcome: PayeeOutcome; payoutsEnabled: boolean; changed: boolean }

type Party = { id: string; tenant_id: string; processor: Processor; account_ref: string | null; origin: 'onboarded' | 'adopted'; payouts_enabled: boolean }
type Tenant = { display_name: string; jurisdiction: string; account_kind: string }
type Destination = { id: string; ref: string; holder: string; jurisdiction: string | null; active: boolean }
type Tm4Reason = 'holder_name_mismatch' | 'jurisdiction_mismatch'
type Ext = NonNullable<PayeeStatus['externalAccount']>

const upper = (s: string | null | undefined) => (s ?? '').trim().toUpperCase()

/** TM4 against the processor's account: the organisation's name and country — or, for a personal account, the person's
 *  legal name and residence (J30). Null when it matches. Pure. */
export function tm4Of(ext: Ext, tenant: Pick<Tenant, 'display_name' | 'jurisdiction'>, person: { legalName: string; residence: string } | null): Tm4Reason | null {
  const nameOk = person ? personHolderMatches(ext.holderName, person.legalName) : foldEntityName(ext.holderName) === foldEntityName(tenant.display_name)
  if (!nameOk) return 'holder_name_mismatch'
  return upper(ext.country) === upper(person ? person.residence : tenant.jurisdiction) ? null : 'jurisdiction_mismatch'
}

/** Whether the processor's account IS this destination (the values 0902's payload binds). Pure. */
export function sameDestination(ext: Ext, d: Pick<Destination, 'ref' | 'holder' | 'jurisdiction'>): boolean {
  return d.ref === ext.ref && d.holder === ext.holderName && upper(d.jurisdiction) === upper(ext.country)
}

/** One open TM4 alert per organisation and reason — the onboarding action's rule (lib/actions/onboarding/payout.ts
 *  `raiseTm4`, which a "use server" module cannot export as a helper), restated with the same lock and definer. */
async function raiseTm4Alert(tx: Tx, tenantId: string, reason: Tm4Reason): Promise<{ alertId: string | null; raised: boolean }> {
  await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended('tm4:' || ${tenantId}::uuid::text, 0))`)
  const open = await rows<{ id: string | null }>(tx, raw`select compliance.open_alert_id('TM4', ${tenantId}::uuid, 'reason', ${reason})::text as id`)
  if (open[0]?.id) return { alertId: open[0].id, raised: false }
  const made = await rows<{ id: string }>(
    tx,
    raw`insert into compliance.tm_alert (rule, subject_tenant_id, evidence)
        values ('TM4'::compliance.tm_rule, ${tenantId}::uuid, jsonb_build_object('reason', ${reason}::text, 'source', 'processor'))
        returning id::text as id`,
  )
  return { alertId: made[0]?.id ?? null, raised: true }
}

/** The person's own legal name and residence, read in the TENANT's session (0049: app_staff reads no person's identity). */
async function personOf(tenantId: string, userId: string | null): Promise<{ legalName: string; residence: string } | null> {
  const found = await withSession({ tenantId, userId, orgType: 'customer', role: null }, (tx) =>
    rows<{ legal_name: string; residence: string }>(tx, raw`select legal_name, residence from core.personal_identity where tenant_id = ${tenantId}::uuid`),
  )
  return found[0] ? { legalName: found[0].legal_name, residence: upper(found[0].residence) } : null
}

type Decision =
  | { outcome: 'no_account' | 'identity_pending' | 'on_file' | 'change_open' | 'change_unfiled' | 'adopted'; destinationId?: string }
  | { outcome: 'mismatch'; reason: Tm4Reason; alertId: string | null; raised: boolean }
  | { outcome: 'added'; destinationId: string; holdUntil: string | null }
  | { outcome: 'change_requested'; requestId: string }

/** THE writer (header): the processor's answer about one party's account → the trusted destination and the payouts
 *  switch. `session` is the person who came back from the processor's page; null for a webhook or a job. */
export async function applyPayeeStatus(partyId: string, status: PayeeStatus, opts: { session?: AppSession | null } = {}, deps: PayeeDeps = {}): Promise<PayeeResult> {
  const session = opts.session ?? null
  const userId = session?.userId ?? null
  const head = await asStaff(userId, async (tx) => {
    const p = await rows<Party>(
      tx,
      raw`select id::text as id, tenant_id::text as tenant_id, processor, account_ref, origin, payouts_enabled
            from market.processor_party where id = ${partyId}::uuid`,
    )
    const t = p[0] ? await rows<Tenant>(tx, raw`select display_name, jurisdiction, account_kind::text as account_kind from core.tenant where id = ${p[0].tenant_id}::uuid`) : []
    return { party: p[0] ?? null, tenant: t[0] ?? null }
  })
  const { party, tenant } = head
  if (!party || !tenant) return { outcome: 'no_account', payoutsEnabled: false, changed: false }
  const ext = status.externalAccount

  // A personal account's TM4 compares with the person, read in the tenant's own session first (J30).
  const person = party.origin === 'onboarded' && ext && tenant.account_kind === 'personal' ? await personOf(party.tenant_id, userId) : null

  const decision = await asStaff(userId, async (tx): Promise<Decision> => {
    if (party.origin === 'adopted') return { outcome: 'adopted' }
    if (!ext) return { outcome: 'no_account' }
    // The key the onboarding action and 0905's insert trigger take: one writer of an organisation's destinations at a time.
    await tx.execute(raw`select pg_advisory_xact_lock(hashtextextended('payout_first:' || ${party.tenant_id}::uuid::text, 0))`)
    if (await identityReverificationPending(tx, party.tenant_id)) return { outcome: 'identity_pending' }
    if (tenant.account_kind === 'personal' && !person) return { outcome: 'identity_pending' }

    const all = await rows<Destination>(
      tx,
      raw`select p.id::text as id, p.processor_external_account_ref as ref, p.account_holder_name as holder,
                 btrim(p.bank_jurisdiction::text) as jurisdiction, p.active
            from compliance.trusted_payout_account p
           where p.tenant_id = ${party.tenant_id}::uuid
           order by p.active desc, p.added_at desc, p.id`,
    )
    const current = all.find((d) => d.active) ?? null
    if (current && sameDestination(ext, current)) {
      await rows(
        tx,
        raw`update compliance.trusted_payout_account
               set processor = ${party.processor}, payouts_enabled = ${status.payoutsEnabled}, last4 = ${ext.last4}
             where id = ${current.id}::uuid`,
      )
      return { outcome: 'on_file', destinationId: current.id }
    }

    const tm4 = tm4Of(ext, tenant, person)
    if (tm4) return { outcome: 'mismatch', reason: tm4, ...(await raiseTm4Alert(tx, party.tenant_id, tm4)) }

    if (all.length === 0) {
      const made = await rows<{ id: string; hold: Date | string | null }>(
        tx,
        raw`insert into compliance.trusted_payout_account
              (tenant_id, processor_external_account_ref, account_holder_name, bank_jurisdiction, verified_at, processor, payouts_enabled, last4)
            values (${party.tenant_id}::uuid, ${ext.ref}, ${ext.holderName}, ${upper(ext.country)}, ops.now(), ${party.processor}, ${status.payoutsEnabled}, ${ext.last4})
            returning id::text as id, first_settlement_hold_until as hold`,
      )
      return { outcome: 'added', destinationId: made[0]!.id, holdUntil: toIso(made[0]!.hold ?? null) }
    }

    // A change. The request is filed against the account that already carries this reference (so the apply cannot
    // collide with the (tenant, reference) UNIQUE), else the active one settlement pays, else the newest (0905's order).
    const target = all.find((d) => d.ref === ext.ref) ?? current ?? all[0]!
    const subject = `payout_account:${target.id}`
    const open = await rows<{ id: string; ref: string | null }>(
      tx,
      raw`select f.id::text as id, f.payload ->> 'processor_ref' as ref from ops.four_eyes_action f
           where f.kind = 'payout_destination_change' and f.subject_ref = ${subject}
             and f.executed_at is null and f.approved_at is null and f.returned_at is null`,
    )
    if (open.some((o) => o.ref === ext.ref)) return { outcome: 'change_open' }
    if (!userId) return { outcome: 'change_unfiled' }
    const payload = {
      processor_ref: ext.ref,
      holder: ext.holderName,
      jurisdiction: upper(ext.country),
      from_ref: target.ref,
      supersedes: open.map((o) => o.id),
      source: 'processor',
      processor: party.processor,
      last4: ext.last4,
    }
    const request = await rows<{ id: string }>(
      tx,
      raw`insert into ops.four_eyes_action (kind, subject_ref, requested_by, payload)
          values ('payout_destination_change', ${subject}, ${userId}::uuid, ${JSON.stringify(payload)}::jsonb)
          returning id::text as id`,
    )
    return { outcome: 'change_requested', requestId: request[0]!.id }
  })

  // The switch the release reads: the processor's, and only while it pays into the trusted active destination.
  const payoutsEnabled = decision.outcome === 'adopted' ? status.payoutsEnabled : status.payoutsEnabled && (decision.outcome === 'added' || decision.outcome === 'on_file')
  await asStaff(userId, (tx) =>
    rows(
      tx,
      raw`update market.processor_party
             set payouts_enabled = ${payoutsEnabled},
                 requirements_due = array(select jsonb_array_elements_text(${JSON.stringify(status.requirementsDue)}::jsonb)),
                 status_checked_at = ops.now(), updated_at = ops.now()
           where id = ${party.id}::uuid`,
    ),
  )

  await tell(party, decision, ext, session, deps)
  return { outcome: decision.outcome, payoutsEnabled, changed: payoutsEnabled !== party.payouts_enabled }
}

/** After the commit: the audit row, the notices, the alert — never before the write they describe. */
async function tell(party: Party, d: Decision, ext: Ext | null, session: AppSession | null, deps: PayeeDeps): Promise<void> {
  const actor = { actorUserId: session?.userId ?? null, actorRole: session?.role ?? null, ip: session?.ip ?? null }
  if (d.outcome === 'added') {
    const ref = await writeAudit({
      tenantId: party.tenant_id,
      ...actor,
      action: 'onboarding.payout.add',
      resource: `trusted_payout_account:${d.destinationId}`,
      meta: { first: true, source: 'processor', processor: party.processor, bankJurisdiction: upper(ext?.country), holdUntil: d.holdUntil },
    })
    await notifySecurity({ event: 'payout_change_applied', tenantId: party.tenant_id, subjectUserId: session?.userId ?? null, actorUserId: session?.userId ?? null, auditRowId: ref })
    return
  }
  if (d.outcome === 'change_requested' && session) {
    // The request, never the references (08 §6).
    const ref = await writeAudit({
      tenantId: party.tenant_id,
      ...actor,
      action: 'onboarding.payout.change_requested',
      resource: `four_eyes_action:${d.requestId}`,
      meta: { fourEyes: 'required', source: 'processor', processor: party.processor },
    })
    await noticePayoutChangeRequested(session, party.tenant_id, d.requestId, ref, (fn) => asStaff(null, fn))
    return
  }
  if (d.outcome === 'mismatch' && d.raised) {
    // compliance's, on the platform chain (the onboarding action's row).
    await writeAudit({
      tenantId: null,
      ...actor,
      action: 'compliance.tm_alert',
      resource: d.alertId ? `tm_alert:${d.alertId}` : `tenant:${party.tenant_id}`,
      meta: { rule: 'TM4', reason: d.reason, source: 'processor', tenantId: party.tenant_id, alertId: d.alertId, raised: true },
    })
    return
  }
  if (d.outcome === 'change_unfiled' && ext) {
    try {
      await (await bundle(deps)).pager.page({
        severity: 'sev3',
        code: 'payout.destination_changed',
        summary: `the processor pays a new bank account ending ${ext.last4}; payouts stay off until the owner sends it for approval`,
        ref: `tenant:${party.tenant_id}`,
      })
    } catch (e) {
      log.warn('payments.payee.page_failed', { error: e instanceof Error ? e.name : 'unknown' })
    }
  }
}

/** Ask the processor about this organisation's onboarded account at `processor`, then apply the answer. Null when the
 *  organisation has no account there. */
export async function syncPayee(tenantId: string, processor: Processor, opts: { session?: AppSession | null } = {}, deps: PayeeDeps = {}): Promise<PayeeResult | null> {
  const party = await asStaff(opts.session?.userId ?? null, (tx) =>
    rows<{ id: string; account_ref: string | null }>(
      tx,
      raw`select id::text as id, account_ref from market.processor_party where tenant_id = ${tenantId}::uuid and processor = ${processor}`,
    ),
  )
  const p = party[0]
  if (!p?.account_ref) return null
  const status = await (await bundle(deps)).payments.payeeStatus(p.account_ref)
  return applyPayeeStatus(p.id, status, opts, deps)
}

export type PayeePartyView = { processor: Processor; onboarded: boolean; payoutsEnabled: boolean; requirementsDue: number }

/** Where this organisation stands with the processor that pays it, for Settings › Payments: the onboarded party (the
 *  one `/go/payout-account` opened), or null when it has none — a destination typed before Part 3 and adopted by the
 *  mock processor reads as no party. Read as the platform (0610: no tenant grant on `market.processor_party`). */
export async function payeePartyOf(tenantId: string): Promise<PayeePartyView | null> {
  const found = await asStaff(null, (tx) =>
    rows<{ processor: Processor; payouts_enabled: boolean; due: number }>(
      tx,
      raw`select processor, payouts_enabled, cardinality(requirements_due)::int as due
            from market.processor_party
           where tenant_id = ${tenantId}::uuid and origin = 'onboarded' and account_ref is not null
           order by updated_at desc limit 1`,
    ),
  )
  const p = found[0]
  return p ? { processor: p.processor, onboarded: true, payoutsEnabled: p.payouts_enabled, requirementsDue: p.due } : null
}
