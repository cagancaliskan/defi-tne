/* /compliance/terms — the terms checks customers asked for (DECISIONS-SPEC D8, J36;
   decisions/solo.md §3.2; W2-L6). A compliance seat — never the desk, IT, the officers or the
   index — opens an OPEN request, compares every term and the party named with the Order Form,
   and confirms or returns it (lib/actions/compliance/terms-check.ts).

   WHAT THE CHECKER SEES, AND NOTHING ELSE (answer 5; J36). The terms in words, the party the
   Order Form must name (the customer's legal name) and the Order Form itself — what the customer
   consented to show when it asked ("this commitment and its Order Form"). No attestation
   snapshot, no billed rate, no other signal: those were outside the consent. And only while the
   request is OPEN: a closed request's detail and its Order Form are refused (null), so after the
   decision only the request row — outcome, who, when, reason code — remains.

   THE SELL TERMS, NOT EIGHTEEN (0209; founder 9 Oct 2026 — Round 3 · Stage 5 lane D; was
   SECURITY-R2 SEC2-007's every term). The check is the remedy for an out-of-range committed rate,
   and a confirm verifies what it compared: the two sell terms (`SELL_TERMS`) and the party, against
   the Order Form's rate. `terms.all` is those two `VERIFIABLE_TERMS` rows (domain/register/terms.ts
   — the list verify mode draws too) with their value, whether still "Not entered yet" (never, on
   an open request — 0209), and where the Order Form says it. The seven `terms.*` fields stay,
   additive, for the sheet as it is today.

   THE PARTY AS ASKED, THE TIER, AND WHAT WAS DECIDED BEFORE (SEC2-022, SEC2-023). `party` is the
   legal name the request was asked under (0205 snapshot; the live name only for a request older
   than the snapshot), `kybTier` the organisation's verification tier, and `decisions` the earlier
   checks of the same commitment — who decided, when, what, and whether it was these very terms —
   so the next checker never meets a returned request without its history.

   EVERY READ OF A REQUEST'S DETAIL IS AUDITED. `termsCheckDetail` and `termsCheckOrderForm`
   write `register.terms_check.read` on the staff chain (`what`: `detail` | `order_form`) with
   SEC-033's `required` contract: a read the chain cannot record is not answered.

   All three reads are registered in lib/queries/staff-reads.ts (`compliance.case.read`) and run
   on the belt (`readAsCompliance`): a seat without the verb is refused (`ReadRefused`) before a
   transaction, never answered empty; a compliance seat reads as `app_compliance`, the one role
   0204 lets read a request (`compliance_r`) — the desk and ops read no row. */
import type { AppSession } from '@/lib/auth/session'
import { SELL_TERMS, VERIFIABLE_TERMS, type TermGroup, type TermKey, type TermKind } from '@/domain/register/terms'
import { writeAudit } from '@/lib/queries/auth/audit'
import { needOf } from '@/lib/queries/staff-reads'
import { raw, readAsCompliance, rows, toIso, toIsoDate } from './sql'

export type OpenTermsCheck = {
  requestId: string
  commitmentId: string
  commitmentLabel: string
  orgName: string
  requestedAt: string
  /** The commitment's provider and kind codes — the row's one line of context. */
  provider: string
  kind: string
}

/** One term as the checker compares it (SEC2-007): its value in the record's own shape — a
 *  decimal or date string, a yes/no, a list code — and where the Order Form says it. */
export type CheckedTerm = {
  key: TermKey
  group: TermGroup
  kind: TermKind
  /** The term's label, as a message key (domain/register/terms.ts). */
  label: string
  /** Decimal and date strings, list codes and text as strings; yes/no as a boolean; null for
   *  nothing entered (or the Order Form not saying, for a yes/no/not stated term). */
  value: string | boolean | null
  /** A rate's unit; a money term's or a rate's currency. */
  unit?: string | null
  currency?: string | null
  /** The models a model lock names. */
  models?: string[]
  /** Still "Not entered yet" (0206 `terms_pending`). A request is never open with a sell term
   *  pending (0209), and only the sell terms are listed. */
  pending: boolean
  /** Where the Order Form says it: a page and sentence, or marked as not saying; null when the
   *  customer cited nothing (or the term carries no citation). */
  clause: { page: number | null; quote: string | null; unknown: boolean } | null
}

/** An earlier decision on the same commitment (SEC2-022): who, when, what, and whether it was of
 *  the terms now in front of the checker. */
export type EarlierDecision = {
  state: 'verified' | 'returned'
  reason: string | null
  decidedAt: string | null
  decidedBy: string | null
  sameTerms: boolean
}

export type TermsCheckDetail = OpenTermsCheck & {
  /** The terms in words, as the customer entered them — decimal strings, formatted by the page. */
  terms: {
    provider: string
    kind: string
    amount: string | null
    currency: string | null
    committedRate: string | null
    committedRateUnit: string | null
    committedRateCurrency: string | null
    economicStructure: string | null
    startsOn: string
    endsOn: string
    /** The terms the confirm compares — the two sell terms — in verify order (0209). */
    all: CheckedTerm[]
  }
  /** The party the Order Form must name: the customer's legal name as the request was asked. */
  party: string
  /** The organisation's verification tier (SEC2-023) — asking needs T1. */
  kybTier: string
  /** Earlier decisions on this commitment, newest first (SEC2-022). */
  decisions: EarlierDecision[]
  /** The Order Form's document, opened through `routes.compliance.termsOrderForm(requestId)`. */
  orderFormDocumentId: string
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** At most this many open checks on the work list, oldest first. */
const OPEN_CAP = 200

type OpenRow = { id: string; commitment_id: string; label: string; org_name: string; requested_at: unknown; provider: string; kind: string }

function toOpen(r: OpenRow): OpenTermsCheck {
  return { requestId: r.id, commitmentId: r.commitment_id, commitmentLabel: r.label, orgName: r.org_name, requestedAt: toIso(r.requested_at as string) ?? '', provider: r.provider, kind: r.kind }
}

/** The open requests, oldest first: the compliance work list. No term, no party, no document. */
export async function openTermsChecks(session: AppSession): Promise<OpenTermsCheck[]> {
  const found = await readAsCompliance(session, needOf('compliance/terms-check.openTermsChecks'), (tx) =>
    rows<OpenRow>(
      tx,
      raw`select r.id::text as id, r.commitment_id::text as commitment_id, c.label, t.display_name as org_name,
                 r.requested_at, c.provider::text as provider, c.kind::text as kind
            from register.verification_request r
            join register.commitment c on c.id = r.commitment_id
            join core.tenant t on t.id = r.tenant_id
           where r.state = 'open'
           order by r.requested_at, r.id
           limit ${OPEN_CAP}`,
    ),
  )
  return found.map(toOpen)
}

type DetailRow = OpenRow & {
  tenant_id: string
  version: number
  amount: string | null
  currency: string | null
  committed_rate: string | null
  committed_rate_unit: string | null
  committed_rate_currency: string | null
  economic_structure: string | null
  starts_on: unknown
  ends_on: unknown
  source_document_id: string | null
  min_draw_per_period: string | null
  overage_rate_basis: string | null
  termination_fee: string | null
  termination_fee_currency: string | null
  rollover: string | null
  true_up_right: boolean | null
  early_cancel_terms: string | null
  model_locked: boolean | null
  locked_models: string[] | null
  exchangeable: boolean | null
  final_exchange_used: boolean | null
  exchange_policy_cliff: unknown
  dedicated_hardware: boolean | null
  instrument: string | null
  region: string | null
  data_class: string | null
  scope_changeable: boolean | null
  portable: boolean | null
  promotional: boolean | null
  clause_refs: Record<string, { page?: number | null; quote?: string | null; unknown?: boolean | null }> | null
  terms_pending: string[] | null
  party_name: string | null
  kyb_tier: string
}

type DecisionRow = { state: string; return_reason: string | null; decided_at: unknown; decided_by: string | null; commitment_version: number }

/** One term's value out of the row, in its own shape (the column names are VERIFIABLE_TERMS's keys). */
function termValue(r: DetailRow, key: TermKey): Pick<CheckedTerm, 'value' | 'unit' | 'currency' | 'models'> {
  switch (key) {
    case 'amount':
      return { value: r.amount, currency: r.currency?.trim() ?? null }
    case 'starts_on':
      return { value: toIsoDate(r.starts_on as string) }
    case 'ends_on':
      return { value: toIsoDate(r.ends_on as string) }
    case 'committed_rate':
      return { value: r.committed_rate, unit: r.committed_rate_unit, currency: r.committed_rate_currency?.trim() ?? null }
    case 'min_draw_per_period':
      return { value: r.min_draw_per_period, currency: r.currency?.trim() ?? null }
    case 'termination_fee':
      return { value: r.termination_fee, currency: r.termination_fee_currency?.trim() ?? null }
    case 'exchange_policy_cliff':
      return { value: toIsoDate(r.exchange_policy_cliff as string) }
    case 'model_locked':
      return { value: r.model_locked, models: r.locked_models ?? [] }
    default:
      return { value: (r as unknown as Record<string, string | boolean | null>)[key] ?? null }
  }
}

function checkedTerms(r: DetailRow): CheckedTerm[] {
  const pending = new Set(r.terms_pending ?? [])
  return VERIFIABLE_TERMS.filter((t) => (SELL_TERMS as readonly string[]).includes(t.key)).map((t) => {
    const ref = t.clause ? r.clause_refs?.[t.key] : undefined
    return {
      key: t.key,
      group: t.group,
      kind: t.kind,
      label: t.label,
      ...termValue(r, t.key),
      pending: pending.has(t.key),
      clause: ref ? { page: ref.page ?? null, quote: ref.quote ?? null, unknown: ref.unknown === true } : null,
    }
  })
}

/** One OPEN request, for the checker: the terms, the party, the Order Form's id. Null for an id
 *  that is not an open request (closed, unknown, malformed) — and nothing is audited then,
 *  because nothing was read. */
export async function termsCheckDetail(session: AppSession, requestId: string): Promise<TermsCheckDetail | null> {
  if (!UUID.test(requestId)) {
    // The belt still decides first: a seat without the verb is refused, never answered null.
    await readAsCompliance(session, needOf('compliance/terms-check.termsCheckDetail'), async () => null)
    return null
  }
  const { found, earlier } = await readAsCompliance(session, needOf('compliance/terms-check.termsCheckDetail'), async (tx) => {
    const found = await rows<DetailRow>(
      tx,
      raw`select r.id::text as id, r.commitment_id::text as commitment_id, r.tenant_id::text as tenant_id, c.label,
                 t.display_name as org_name, r.requested_at, c.provider::text as provider, c.kind::text as kind, c.version,
                 c.amount::text as amount, c.currency::text as currency, c.committed_rate::text as committed_rate,
                 c.committed_rate_unit, c.committed_rate_currency::text as committed_rate_currency,
                 c.economic_structure::text as economic_structure, c.starts_on, c.ends_on,
                 c.source_document_id::text as source_document_id,
                 c.min_draw_per_period::text as min_draw_per_period, c.overage_rate_basis,
                 c.termination_fee::text as termination_fee, c.termination_fee_currency::text as termination_fee_currency,
                 c.rollover::text as rollover, c.true_up_right, c.early_cancel_terms, c.model_locked, c.locked_models,
                 c.exchangeable, c.final_exchange_used, c.exchange_policy_cliff, c.dedicated_hardware,
                 register.instrument_for_provider(c.provider)::text as instrument,
                 c.region, c.data_class, c.scope_changeable, c.portable, c.promotional, c.clause_refs, c.terms_pending,
                 r.party_name, t.kyb_tier::text as kyb_tier
            from register.verification_request r
            join register.commitment c on c.id = r.commitment_id
            join core.tenant t on t.id = r.tenant_id
           where r.id = ${requestId}::uuid and r.state = 'open'`,
    )
    // The earlier decisions on the same commitment (SEC2-022), newest first.
    const earlier = found[0]
      ? await rows<DecisionRow>(
          tx,
          raw`select d.state, d.return_reason, d.decided_at, u.name as decided_by, d.commitment_version
                from register.verification_request d
                left join auth."user" u on u.id = d.decided_by
               where d.commitment_id = ${found[0].commitment_id}::uuid and d.id <> ${found[0].id}::uuid and d.state in ('verified', 'returned')
               order by d.decided_at desc nulls last, d.id
               limit 20`,
        )
      : []
    return { found, earlier }
  })
  const r = found[0]
  if (!r || !r.source_document_id) return null
  await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    actorRole: session.role,
    action: 'register.terms_check.read',
    resource: `verification_request:${r.id}`,
    ip: session.ip,
    meta: { what: 'detail', tenant_id: r.tenant_id, commitment_id: r.commitment_id },
    required: true,
  })
  return {
    ...toOpen(r),
    terms: {
      provider: r.provider,
      kind: r.kind,
      amount: r.amount,
      currency: r.currency,
      committedRate: r.committed_rate,
      committedRateUnit: r.committed_rate_unit,
      committedRateCurrency: r.committed_rate_currency,
      economicStructure: r.economic_structure,
      startsOn: toIsoDate(r.starts_on as string) ?? '',
      endsOn: toIsoDate(r.ends_on as string) ?? '',
      all: checkedTerms(r),
    },
    party: r.party_name ?? r.org_name,
    kybTier: r.kyb_tier,
    decisions: earlier.map((d) => ({
      state: d.state === 'verified' ? 'verified' : 'returned',
      reason: d.return_reason,
      decidedAt: toIso(d.decided_at as string),
      decidedBy: d.decided_by,
      sameTerms: Number.parseInt(String(d.commitment_version), 10) === Number.parseInt(String(r.version), 10),
    })),
    orderFormDocumentId: r.source_document_id,
  }
}

export type TermsCheckOrderForm = { storageKey: string; mime: string; label: string }

/** The Order Form of one OPEN request, for the GET handler beside the page
 *  (`routes.compliance.termsOrderForm(id)`): where its bytes are, and nothing about the customer
 *  but the commitment's name for the file. Null for anything but an open request. Audited as a
 *  read (`what: 'order_form'`) before the bytes are served. */
export async function termsCheckOrderForm(session: AppSession, requestId: string): Promise<TermsCheckOrderForm | null> {
  const need = needOf('compliance/terms-check.termsCheckOrderForm')
  if (!UUID.test(requestId)) {
    await readAsCompliance(session, need, async () => null)
    return null
  }
  const found = await readAsCompliance(session, need, (tx) =>
    rows<{ id: string; tenant_id: string; commitment_id: string; label: string; storage_key: string; mime: string | null }>(
      tx,
      raw`select r.id::text as id, r.tenant_id::text as tenant_id, r.commitment_id::text as commitment_id, c.label,
                 d.storage_key, d.mime
            from register.verification_request r
            join register.commitment c on c.id = r.commitment_id
            join core.document d on d.id = c.source_document_id
           where r.id = ${requestId}::uuid and r.state = 'open'`,
    ),
  )
  const r = found[0]
  if (!r) return null
  await writeAudit({
    tenantId: session.organizationId,
    actorUserId: session.userId,
    actorRole: session.role,
    action: 'register.terms_check.read',
    resource: `verification_request:${r.id}`,
    ip: session.ip,
    meta: { what: 'order_form', tenant_id: r.tenant_id, commitment_id: r.commitment_id },
    required: true,
  })
  return { storageKey: r.storage_key, mime: r.mime ?? 'application/pdf', label: r.label }
}
