'use server'
/* `/desk/deals` + `/desk/deals/[id]` — the engagement pipeline (P5B-desk.md build item 4).

   Three non-negotiable rules from 05 §3 / PRD §3, enforced here rather than only in SQL so
   the refusal carries a corpus rule the UI can render:
     1. `baseline_before_engagement` — engaged only after forecast + countersigned document
        + signed_at all exist (`domain/desk-fee.baselineFreezeCheck`).
     2. A recovery event never records without `evidence_uri` (05 §3 rule 3).
     3. `deskFeeRecompute`'s independent recompute blocks invoicing above a 1% discrepancy
        (`domain/desk-fee.recomputeDue`, Invariant 19) — the DB's own
        `desk_fee_invoice_not_issued_while_blocked` CHECK is the authority; this mirrors it
        in TypeScript so the refusal is readable before the INSERT is even attempted.

   SECURITY-R1 SEC-009 (desk fee invoicing duplicates; a signed baseline is rewritable):
     · an invoice bills only what is NEW — the fee to date less every fee already issued
       (`domain/desk-fee.invoiceDue`); nothing new is `invoice_nothing_new`. The deal row is
       locked for the whole issue, the processor call is keyed on (deal, recovered amount), and
       0304's UNIQUE (deal_id, recovered) stops a second invoice for the same amount whatever
       idempotency key a second click carries;
     · the independent recompute is the database's own arithmetic over its own rows, compared
       with what this code is about to bill — it used to compare the new cumulative fee with the
       LAST invoice, which passed a duplicate at 0 % and blocked every real top-up;
     · the baseline is generated only from the deal's OWN organisation's forecast (a foreign
       forecast is answered exactly like a missing one), under the deal's row lock, and never
       again once the customer has countersigned it (`baseline_frozen`; 0304 freezes the
       columns in the database as well);
     · a recovery counts toward the fee only once a SECOND desk person confirms it
       (`confirmRecoveryEventAction`; `recovery_second_person`), is recorded against a signed
       baseline and in the baseline's currency. */
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { adapters } from '@/adapters'
import { baselineFreezeCheck, canAdvance, invoiceDue, recomputeDue } from '@/domain/desk-fee'
import { convertAmount, usdRef as computeUsdRef, invoiceCurrencyForParty } from '@/domain/fx'
import { Decimal, dec } from '@/domain/decimal'
import type { DealStage } from '@/domain/enums'
import { invoiceTax, taxRegimeFor } from '@/domain/fees/tax'
import { clock } from '@/lib/clock'
import { invoiceCustomerOf, taxIdentityGap } from '@/lib/invoicing/customer'
import { issueInvoice } from '@/lib/invoicing/issue'
import { stripeTaxEnabled } from '@/lib/invoicing/stripe-tax'
import { log } from '@/lib/log'
import { routes } from '@/lib/routes'
import { asDesk, raw, rows } from '@/lib/queries/desk/sql'
import { Refused, dbRefusal, guarded, isUniqueViolation, ok, type Handler } from './guard'
import type { DeskActionState } from '@/components/desk/action-state'

// ── create ───────────────────────────────────────────────────────────────────────────────
const CreateDealInput = z.object({ tenantId: z.uuid(), commitmentId: z.uuid().optional(), idempotencyKey: z.string().min(8) })

const createHandler: Handler<z.output<typeof CreateDealInput>, DeskActionState> = async ({ session, input, audit }) => {
  const id = await asDesk(session, async (tx) => {
    // The commitment is the organisation's own (0304 holds the same rule): another
    // customer's commitment is answered exactly like one that does not exist.
    if (input.commitmentId) {
      const own = await rows<{ id: string }>(tx, raw`select id::text from register.commitment where id = ${input.commitmentId}::uuid and tenant_id = ${input.tenantId}::uuid`)
      if (!own[0]) throw new Refused('not_found')
    }
    return rows<{ id: string }>(
      tx,
      raw`insert into desk.deal (tenant_id, commitment_id, owner_user_id) values (${input.tenantId}::uuid, ${input.commitmentId ?? null}::uuid, ${session.userId}::uuid) returning id::text`,
    ).then((r) => r[0].id)
  })
  await audit('desk.deal.created', `deal:${id}`)
  revalidatePath(routes.desk.deals)
  return ok('created', id)
}
export async function createDealAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.deal.created', permission: 'desk.deal.write', schema: CreateDealInput, form }, createHandler)
}

// ── advance stage (a stage move; forward-only, one step, closed_lost from anywhere but realised) ──
const AdvanceStageInput = z.object({
  dealId: z.uuid(),
  toStage: z.enum(['identified', 'qualified', 'baseline_frozen', 'engaged', 'provider_submitted', 'provider_approved', 'realised', 'closed_lost']),
  idempotencyKey: z.string().min(8),
})

const advanceHandler: Handler<z.output<typeof AdvanceStageInput>, DeskActionState> = async ({ session, input, audit }) => {
  const to = input.toStage as DealStage
  await asDesk(session, async (tx) => {
    const deal = (await rows<{ stage: DealStage; baseline_forecast_id: string | null; baseline_document_id: string | null; baseline_signed_at: unknown }>(
      tx, raw`select stage, baseline_forecast_id, baseline_document_id, baseline_signed_at from desk.deal where id = ${input.dealId}::uuid`,
    ))[0]
    if (!deal) throw new Refused('not_found')
    if (!canAdvance(deal.stage, to)) throw new Refused('stage_not_forward', `${deal.stage} → ${to}`)
    if (to === 'engaged') {
      const guard = baselineFreezeCheck({
        baselineForecastId: deal.baseline_forecast_id,
        baselineDocumentId: deal.baseline_document_id,
        baselineSignedAt: deal.baseline_signed_at ? String(deal.baseline_signed_at) : null,
      })
      if (!guard.passed) throw new Refused('baseline_incomplete', guard.detail)
    }
    const closedAt = to === 'realised' || to === 'closed_lost' ? raw`ops.now()` : raw`null`
    await tx.execute(raw`update desk.deal set stage = ${to}::desk.deal_stage, closed_at = ${closedAt} where id = ${input.dealId}::uuid`)
    await tx.execute(raw`insert into desk.deal_stage_event (deal_id, from_stage, to_stage, actor) values (${input.dealId}::uuid, ${deal.stage}::desk.deal_stage, ${to}::desk.deal_stage, ${session.userId}::uuid)`)
  })
  await audit('desk.deal.stage_advanced', `deal:${input.dealId}`, { to })
  revalidatePath(routes.desk.deals)
  return ok('advanced')
}
export async function advanceStageAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.deal.stage_advanced', permission: 'desk.deal.write', schema: AdvanceStageInput, form }, advanceHandler)
}

// ── freeze the baseline: generate the document, open the e-sign envelope ─────────────────
const GenerateBaselineInput = z.object({ dealId: z.uuid(), forecastId: z.uuid(), idempotencyKey: z.string().min(8) })

const generateBaselineHandler: Handler<z.output<typeof GenerateBaselineInput>, DeskActionState> = async ({ session, input, audit }) => {
  const a = await adapters()
  const result = await asDesk(session, async (tx) => {
    // Locked for the whole generation: two generations of one deal queue here, and a
    // countersignature recorded meanwhile is seen.
    const deal = (await rows<{ tenant_id: string; baseline_signed_at: unknown }>(
      tx, raw`select tenant_id::text, baseline_signed_at from desk.deal where id = ${input.dealId}::uuid for update`,
    ))[0]
    if (!deal) throw new Refused('not_found')
    if (deal.baseline_signed_at) throw new Refused('baseline_frozen')
    // The deal's own organisation's forecast only. A forecast of another customer gets the
    // same answer as a forecast that does not exist — no detail tells the two apart.
    const forecast = (await rows<{ tenant_id: string; stranded_p50: string | null; currency: string }>(
      tx, raw`select tenant_id::text, stranded_p50::text, currency from register.stranding_forecast where id = ${input.forecastId}::uuid and tenant_id = ${deal.tenant_id}::uuid`,
    ))[0]
    if (!forecast) throw new Refused('not_found', 'forecast')
    // The countersigner: one person who can sign for the customer — a signing officer, or an owner
    // holding the `sign` grant (W2-L1, F1; 0101 core.v_member_authority) — the officer seat first,
    // then the longest-standing, then the id, so the same memberships always name the same person.
    // An ACTIVE person only (SECURITY-R2 SEC2-029): a suspended signer is never named on a
    // baseline that, once countersigned, is frozen for good.
    const officer = (await rows<{ user_id: string; name: string; email: string }>(
      tx, raw`select v.user_id::text as user_id, u.name, auth.email_for_mail(u.id) as email
                from core.v_member_authority v join auth."user" u on u.id = v.user_id
               where v.tenant_id = ${deal.tenant_id}::uuid and v.authority = 'sign' and u.status = 'active'
               order by (v.via = 'role') desc, v.since, v.user_id
               limit 1`,
    ))[0]
    if (!officer) throw new Refused('not_found', 'signing_officer')

    const bodyText = `T&E Exchange of AI — Frozen Baseline\nDeal ${input.dealId}\nForecast ${input.forecastId}\nBaseline stranded: ${forecast.stranded_p50 ?? '0'} ${forecast.currency}\nGenerated ${clock().iso()}\n`
    const bytes = new TextEncoder().encode(bodyText)
    const blob = await a.blobs.put(`desk/baseline/${input.dealId}.txt`, bytes, 'text/plain')
    const doc = await rows<{ id: string }>(
      tx,
      raw`insert into core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by)
            values (${deal.tenant_id}::uuid, 'desk_baseline', ${blob.storageKey}, ${blob.sha256}, ${blob.byteSize}, 'text/plain', ${session.userId}::uuid)
            returning id::text`,
    ).then((r) => r[0].id)

    const envelope = await a.esign.createEnvelope({
      title: `Frozen baseline — deal ${input.dealId}`,
      sha256: blob.sha256,
      signers: [
        { userId: session.userId, name: session.name, email: session.email, role: 'signer' },
        { userId: officer.user_id, name: officer.name, email: officer.email, role: 'countersigner' },
      ],
    })

    await tx.execute(raw`
      update desk.deal
         set baseline_forecast_id = ${input.forecastId}::uuid,
             baseline_document_id = ${doc}::uuid,
             baseline_stranded = ${forecast.stranded_p50},
             baseline_currency = ${forecast.currency},
             baseline_envelope_id = ${envelope.envelopeId},
             baseline_countersigner = ${officer.user_id}::uuid
       where id = ${input.dealId}::uuid and baseline_signed_at is null
    `)
    return { documentId: doc, envelopeId: envelope.envelopeId }
  }).catch((e: unknown) => {
    throw dbRefusal(e, ['baseline_frozen']) ?? e
  })
  await audit('desk.deal.baseline_document_generated', `deal:${input.dealId}`, { documentId: result.documentId, envelopeId: result.envelopeId })
  revalidatePath(routes.desk.deals)
  return ok('generated')
}
export async function generateBaselineDocumentAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.deal.baseline_document_generated', permission: 'desk.deal.baseline_freeze', schema: GenerateBaselineInput, form }, generateBaselineHandler)
}

const FreezeBaselineInput = z.object({ dealId: z.uuid(), idempotencyKey: z.string().min(8) })

const freezeHandler: Handler<z.output<typeof FreezeBaselineInput>, DeskActionState> = async ({ session, input, audit }) => {
  const a = await adapters()
  const outcome = await asDesk(session, async (tx) => {
    const deal = (await rows<{ baseline_envelope_id: string | null; baseline_signed_at: unknown; baseline_countersigner: string | null }>(
      tx, raw`select baseline_envelope_id, baseline_signed_at, baseline_countersigner::text from desk.deal where id = ${input.dealId}::uuid for update`,
    ))[0]
    if (!deal) throw new Refused('not_found')
    if (deal.baseline_signed_at) return { alreadySigned: true, signedAt: null as string | null }
    if (!deal.baseline_envelope_id) throw new Refused('baseline_incomplete', 'no envelope — generate the document first')
    const status = await a.esign.status(deal.baseline_envelope_id)
    if (status.state !== 'countersigned') throw new Refused('baseline_incomplete', `envelope is ${status.state}, not countersigned`)
    // The signature is the customer's countersigner's — the officer the envelope named — not the
    // desk user recording it (fix round, verifier 2 #11; 0304 §2 holds the same line). An
    // envelope generated before 0304 named nobody here, and keeps the old attribution.
    await tx.execute(raw`
      update desk.deal set baseline_signed_at = ${status.signedAt ?? clock().iso()}::timestamptz,
                           baseline_signed_by = ${deal.baseline_countersigner ?? session.userId}::uuid
       where id = ${input.dealId}::uuid
    `)
    return { alreadySigned: false, signedAt: status.signedAt ?? clock().iso() }
  })
  await audit('desk.deal.baseline_countersigned', `deal:${input.dealId}`, { alreadySigned: outcome.alreadySigned })
  revalidatePath(routes.desk.deals)
  return ok('frozen')
}
export async function freezeBaselineAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.deal.baseline_countersigned', permission: 'desk.deal.baseline_freeze', schema: FreezeBaselineInput, form }, freezeHandler)
}

// ── recovery events (evidence required, never a bare assertion) ──────────────────────────
// A decimal string (numeric(20,6)), never `z.coerce.number()` (CLAUDE.md rule 3; COMMON
// rule 4; wave-2 review P5-B#4) — a JS number floats money.
const AMOUNT_DECIMAL = /^\d{1,14}(\.\d{1,6})?$/
const RecordRecoveryInput = z.object({
  dealId: z.uuid(),
  kind: z.enum(['reallocated', 'exchanged', 'scope_changed', 'repointed', 'renegotiated', 'reassigned']),
  amount: z.string().trim().regex(AMOUNT_DECIMAL, 'a decimal amount with at most six places').refine((v) => dec(v).greaterThan(0), 'amount must be positive'),
  currency: z.string().length(3),
  evidenceUri: z.string().min(1),
  occurredOn: z.iso.date(),
  idempotencyKey: z.string().min(8),
})

const recoveryHandler: Handler<z.output<typeof RecordRecoveryInput>, DeskActionState> = async ({ session, input, audit }) => {
  if (!input.evidenceUri.trim()) throw new Refused('evidence_required')
  const a = await adapters()
  const currency = input.currency.toUpperCase()
  const eventId = await asDesk(session, async (tx) => {
    const deal = (await rows<{ tenant_id: string; baseline_signed_at: unknown; baseline_currency: string }>(
      tx, raw`select tenant_id::text, baseline_signed_at, baseline_currency from desk.deal where id = ${input.dealId}::uuid`,
    ))[0]
    if (!deal) throw new Refused('not_found')
    // A recovery is measured against the countersigned baseline, in its currency: an amount in
    // another currency would be summed into the fee as if it were the baseline's.
    if (!deal.baseline_signed_at) throw new Refused('baseline_incomplete')
    if (currency !== deal.baseline_currency.trim().toUpperCase()) throw new Refused('recovery_currency_mismatch')
    const doc = await a.blobs.put(`desk/recovery/${input.dealId}/${input.idempotencyKey}.txt`, new TextEncoder().encode(input.evidenceUri), 'text/plain')
    const docId = await rows<{ id: string }>(
      tx,
      raw`insert into core.document (tenant_id, kind, storage_key, sha256, byte_size, mime, uploaded_by)
            values (${deal.tenant_id}::uuid, 'desk_recovery_evidence', ${doc.storageKey}, ${doc.sha256}, ${doc.byteSize}, 'text/plain', ${session.userId}::uuid)
            returning id::text`,
    ).then((r) => r[0].id)
    // `recorded_by` is the session's person; 0304 stamps it in the database as well.
    return rows<{ id: string }>(
      tx,
      raw`insert into desk.recovery_event (tenant_id, deal_id, kind, amount, currency, evidence_document_id, evidence_uri, occurred_on, recorded_by)
            values (${deal.tenant_id}::uuid, ${input.dealId}::uuid, ${input.kind}::desk.recovery_kind, ${dec(input.amount).toDP(6).toString()}::numeric, ${currency}, ${docId}::uuid, ${input.evidenceUri}, ${input.occurredOn}::date, ${session.userId}::uuid)
            returning id::text`,
    ).then((r) => r[0].id)
  })
  await audit('desk.deal.recovery_recorded', `deal:${input.dealId}`, { eventId, kind: input.kind, amount: input.amount })
  revalidatePath(routes.desk.deals)
  return ok('recorded', eventId)
}
export async function recordRecoveryEventAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.deal.recovery_recorded', permission: 'desk.deal.recovery_event', schema: RecordRecoveryInput, form }, recoveryHandler)
}

// ── the second desk person behind a recovery (SEC-009) ──────────────────────────────────
/* A recovery is what the fee is earned on, and one desk seat used to both enter it and
   invoice it. It counts toward the fee only once another desk person has confirmed it: one
   insert-only `desk.recovery_confirmation` row, never by the person who recorded the event
   (0304 holds that for every writer). A second confirmation of the same event changes
   nothing. The customer countersigning each recovery is the founder's alternative. */
const ConfirmRecoveryInput = z.object({ recoveryEventId: z.uuid(), idempotencyKey: z.string().min(8) })

const confirmRecoveryHandler: Handler<z.output<typeof ConfirmRecoveryInput>, DeskActionState> = async ({ session, input, audit }) => {
  const outcome = await asDesk(session, async (tx) => {
    const event = (await rows<{ deal_id: string; recorded_by: string | null; confirmed: boolean }>(
      tx,
      raw`select e.deal_id::text, e.recorded_by::text,
                 exists (select 1 from desk.recovery_confirmation c where c.recovery_event_id = e.id) as confirmed
            from desk.recovery_event e where e.id = ${input.recoveryEventId}::uuid`,
    ))[0]
    if (!event) throw new Refused('not_found')
    if (event.confirmed) return { dealId: event.deal_id, code: 'already_confirmed' as const }
    if (event.recorded_by === null || event.recorded_by === session.userId) throw new Refused('recovery_second_person')
    const inserted = await rows<{ id: string }>(
      tx,
      raw`insert into desk.recovery_confirmation (recovery_event_id, confirmed_by)
            values (${input.recoveryEventId}::uuid, ${session.userId}::uuid)
            on conflict (recovery_event_id) do nothing
            returning recovery_event_id::text as id`,
    )
    return { dealId: event.deal_id, code: inserted[0] ? ('confirmed' as const) : ('already_confirmed' as const) }
  }).catch((e: unknown) => {
    throw dbRefusal(e, ['recovery_second_person']) ?? e
  })
  if (outcome.code === 'confirmed') {
    await audit('desk.deal.recovery_confirmed', `deal:${outcome.dealId}`, { eventId: input.recoveryEventId })
    revalidatePath(routes.desk.deals)
  }
  return ok(outcome.code, input.recoveryEventId)
}
export async function confirmRecoveryEventAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  // SECURITY-R2 SEC2-025: a confirmed recovery is what the fee is billed on — a fresh step-up.
  return guarded({ action: 'desk.deal.recovery_confirmed', permission: 'desk.deal.recovery_event', schema: ConfirmRecoveryInput, form, stepUp: true }, confirmRecoveryHandler)
}

// ── the fee invoice: only what is new, recomputed first, >1% blocks (PRD §3 step 6) ──────
const IssueInvoiceInput = z.object({ dealId: z.uuid(), idempotencyKey: z.string().min(8) })

const invoiceHandler: Handler<z.output<typeof IssueInvoiceInput>, DeskActionState> = async ({ session, input, audit }) => {
  const outcome = await asDesk(session, async (tx) => {
    // The deal row is locked until the invoice row is written: a second "Issue invoice" waits
    // here, then finds this invoice among the issued ones and has nothing new to bill.
    const deal = (await rows<{
      tenant_id: string; baseline_stranded: string | null; baseline_signed_at: unknown; baseline_currency: string
      realised_stranded: string | null; fee_rate: string; fee_floor: string | null; fee_cap: string | null; residency: string
    }>(
      tx,
      raw`select d.tenant_id::text, d.baseline_stranded::text, d.baseline_signed_at, d.baseline_currency, d.realised_stranded::text,
                 d.fee_rate::text, d.fee_floor::text, d.fee_cap::text, t.tax_residency as residency
            from desk.deal d join core.tenant t on t.id = d.tenant_id where d.id = ${input.dealId}::uuid
             for update of d`,
    ))[0]
    if (!deal) throw new Refused('not_found')
    if (deal.baseline_stranded === null || !deal.baseline_signed_at) throw new Refused('baseline_incomplete', 'no frozen baseline')

    // Only recoveries a second person confirmed, in the baseline's currency (SEC-009).
    const recoveredToDate = (await rows<{ total: string }>(
      tx,
      raw`select coalesce(sum(e.amount), 0)::text as total
            from desk.recovery_event e join desk.recovery_confirmation c on c.recovery_event_id = e.id
           where e.deal_id = ${input.dealId}::uuid and e.currency = ${deal.baseline_currency}`,
    ))[0].total
    const realised = deal.realised_stranded ?? new Decimal(deal.baseline_stranded).minus(recoveredToDate).toString()
    // Round 4 · Part 3 (lane L9, 0611): every invoice row already written is billed — issued, or pending/failed and
    // being issued by the invoice_issue job — so "what is new" subtracts them all; a pending one is never billed twice.
    const issued = await rows<{ fee: string }>(tx, raw`select fee::text from desk.fee_invoice where deal_id = ${input.dealId}::uuid`)
    const bill = invoiceDue(deal.baseline_stranded, realised, issued.map((i) => i.fee), deal.fee_rate, deal.fee_floor ?? '0', deal.fee_cap ?? undefined)
    if (bill.due.lte(0)) throw new Refused('invoice_nothing_new')

    // The independent recompute: the database's own arithmetic over its own rows — the
    // formula of domain/desk-fee written again in SQL, read again from the locked deal.
    const independentDue = (await rows<{ due: string }>(
      tx,
      raw`with d as (select baseline_stranded as b, realised_stranded as r, fee_rate, coalesce(fee_floor, 0) as fl, fee_cap, baseline_currency
                       from desk.deal where id = ${input.dealId}::uuid),
               rec as (select coalesce(sum(e.amount), 0) as s
                         from desk.recovery_event e join desk.recovery_confirmation c on c.recovery_event_id = e.id, d
                        where e.deal_id = ${input.dealId}::uuid and e.currency = d.baseline_currency),
               iss as (select coalesce(sum(fee), 0) as s from desk.fee_invoice where deal_id = ${input.dealId}::uuid),
               x as (select d.*, greatest(0, least(d.b - coalesce(d.r, d.b - rec.s), d.b)) as recovered from d, rec)
          select (greatest(x.fl, case when x.fee_cap is null then x.fee_rate * x.recovered else least(x.fee_rate * x.recovered, x.fee_cap) end) - iss.s)::text as due
            from x, iss`,
    ))[0].due
    const recomp = recomputeDue(bill.due, independentDue)
    if (recomp.blocked) throw new Refused('recompute_blocked')

    /* ONE CURRENCY UNDER THE FEE, ANOTHER ON THE BILL (fix round, verifier 2 #4). The fee is
       earned in the BASELINE's currency — `fee`, `recovered`, the independent recompute and
       the UNIQUE (deal_id, recovered) all stay in it, and `currency` now says so. The bill goes
       out in the invoiced PARTY's currency (03 §4: TRY to a TR resident), and until this round
       the baseline-currency number was simply relabelled: a TR customer with a USD baseline
       was invoiced 12,000 TRY for a 12,000 USD fee, a US customer with a TRY baseline forty
       times too much. Now a different party currency is a CONVERSION at the latest dated rate
       on or before today, named on the row (`fx_rate_id`); no rate, no invoice
       (`fx_rate_missing`) — a silent 1:1 would be a fabricated rate. */
    const feeCurrency = deal.baseline_currency.trim()
    const invoiceCurrency = invoiceCurrencyForParty(deal.residency)
    type FxRow = { id: string; base: string; quote: string; rate: string; rate_date: unknown }
    const fxAgainstUsd = async (ccy: string): Promise<FxRow | undefined> =>
      (await rows<FxRow>(
        tx,
        raw`select id, base, quote, rate::text, rate_date from register.fx_rate
             where ((base = 'USD' and quote = ${ccy}) or (base = ${ccy} and quote = 'USD')) and rate_date <= ops.today()
             order by rate_date desc limit 1`,
      ))[0]
    const asFx = (r: FxRow) => ({ id: r.id, base: r.base, quote: r.quote, rate: r.rate, rateDate: r.rate_date as string })

    let invoiced = bill.due.toDP(6)
    let conversion: FxRow | undefined
    if (invoiceCurrency !== feeCurrency) {
      // Only USD ↔ <quote> is priced (domain/fx): the non-USD side names the pair.
      conversion = await fxAgainstUsd(invoiceCurrency === 'USD' ? feeCurrency : invoiceCurrency)
      if (!conversion) throw new Refused('fx_rate_missing', `${feeCurrency}→${invoiceCurrency}`)
      try {
        invoiced = convertAmount(bill.due, feeCurrency, invoiceCurrency, asFx(conversion)).toDP(6)
      } catch {
        // A pair the dated USD rates do not price (neither side is USD): no invoice, not a guess.
        throw new Refused('fx_rate_missing', `${feeCurrency}→${invoiceCurrency} is not priced against USD`)
      }
    }
    let usdRefValue: string | undefined
    if (invoiceCurrency !== 'USD') {
      const fxRow = conversion ?? (await fxAgainstUsd(invoiceCurrency))
      if (fxRow) usdRefValue = computeUsdRef(invoiced, invoiceCurrency, asFx(fxRow)).usdRef.toDP(6).toString()
    }

    /* Round 4 · Part 3 (lane L9; deviation 4, migration 0611): the invoice is WRITTEN here, pending, with its issuer
       (Invariant 7) and its tax (domain/fees/tax.ts — KDV on top for a TR customer, none or Stripe Tax for the US
       entity), and ISSUED after this commit (`issueInvoice` below; the invoice_issue job retries what is left).
       A TR customer without its tax details waits `tax_identity_missing` and Home asks them. The issuer key is
       still what is billed, not the click — `desk.fee_invoice:<deal>:<recovered>` (lib/invoicing/issue.ts). */
    const recovered = bill.recovered.toDP(6).toString()
    const issuer = invoiceCurrency === 'TRY' ? 'TR' : 'US'
    const tax = invoiceTax(invoiced, taxRegimeFor({ issuer, partyResidency: deal.residency.trim(), stripeTax: stripeTaxEnabled() }))
    const gap = taxIdentityGap(issuer, await invoiceCustomerOf(tx, deal.tenant_id))

    const row = await rows<{ id: string }>(
      tx,
      raw`insert into desk.fee_invoice (tenant_id, deal_id, recovered, fee, currency, invoiced_amount, invoiced_currency, fx_rate_id,
                                        usd_ref, recompute_fee, recompute_delta_pct, issued_at, status, issuer,
                                        net_amount, tax_amount, gross_amount, tax_rate, tax_regime, tax_exemption_code, waiting_on)
            values (${deal.tenant_id}::uuid, ${input.dealId}::uuid, ${recovered}, ${bill.due.toString()}, ${feeCurrency},
                    ${invoiced.toString()}, ${invoiceCurrency}, ${conversion?.id ?? null},
                    ${usdRefValue ?? null}, ${dec(independentDue).toDP(6).toString()}, ${recomp.deltaPct.toDP(4).toString()},
                    null, 'pending', ${issuer}, ${tax.net.toString()}::numeric, ${tax.tax?.toString() ?? null}::numeric,
                    ${tax.gross?.toString() ?? null}::numeric, ${tax.rate?.toString() ?? null}::numeric, ${tax.regime},
                    ${tax.exemptionCode}, ${gap === null ? null : 'tax_identity_missing'})
            returning id::text`,
    )
    return { invoiceId: row[0].id }
  }).catch((e: unknown) => {
    // 0304's UNIQUE (deal_id, recovered): this amount is already invoiced.
    if (isUniqueViolation(e)) throw new Refused('invoice_nothing_new')
    throw e
  })
  // After the commit: ask the issuer now; whatever it cannot take yet stays pending for the invoice_issue job.
  await issueInvoice('desk', outcome.invoiceId).catch((e: unknown) => log.warn('desk.deal.invoice_pending', { dealId: input.dealId, invoiceId: outcome.invoiceId, error: e }))
  await audit('desk.deal.invoice_issued', `deal:${input.dealId}`, { invoiceId: outcome.invoiceId })
  revalidatePath(routes.desk.deals)
  return ok('invoiced', outcome.invoiceId)
}
export async function issueInvoiceAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  // SECURITY-R2 SEC2-025: an invoice bills the customer — a fresh step-up.
  return guarded({ action: 'desk.deal.invoice_issued', permission: 'desk.deal.invoice', schema: IssueInvoiceInput, form, stepUp: true }, invoiceHandler)
}

// ── close lost ─────────────────────────────────────────────────────────────────────────
const CloseLostInput = z.object({ dealId: z.uuid(), reason: z.string().min(1).max(500), idempotencyKey: z.string().min(8) })

const closeLostHandler: Handler<z.output<typeof CloseLostInput>, DeskActionState> = async ({ session, input, audit }) => {
  await asDesk(session, async (tx) => {
    const deal = (await rows<{ stage: DealStage }>(tx, raw`select stage from desk.deal where id = ${input.dealId}::uuid`))[0]
    if (!deal) throw new Refused('not_found')
    if (!canAdvance(deal.stage, 'closed_lost')) throw new Refused('stage_not_forward', `${deal.stage} → closed_lost`)
    await tx.execute(raw`update desk.deal set stage = 'closed_lost', closed_at = ops.now() where id = ${input.dealId}::uuid`)
    await tx.execute(raw`insert into desk.deal_stage_event (deal_id, from_stage, to_stage, actor, note) values (${input.dealId}::uuid, ${deal.stage}::desk.deal_stage, 'closed_lost', ${session.userId}::uuid, ${input.reason})`)
  })
  await audit('desk.deal.closed_lost', `deal:${input.dealId}`, { reason: input.reason })
  revalidatePath(routes.desk.deals)
  return ok('closed')
}
export async function closeLostAction(_prev: DeskActionState, form: FormData): Promise<DeskActionState> {
  return guarded({ action: 'desk.deal.closed_lost', permission: 'desk.deal.write', schema: CloseLostInput, form }, closeLostHandler)
}
