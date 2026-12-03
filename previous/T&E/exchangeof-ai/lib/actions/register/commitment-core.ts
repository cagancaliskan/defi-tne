/* The commitment terms record (16 §4.4; PRD §2.2.1 last row, §2.3.3; ADR-14), shared by
   the terms form (`commitments.ts`) and `pnpm te commitment load <yaml>` (scripts/te.ts),
   so the two can never accept different shapes.

   The rules that make it an intake ritual rather than a data-entry form:
     · every term may carry the clause it was read from — `{page, quote}` — or be marked
       UNKNOWN. "Anything you cannot find in the document gets unknown, not a guess."
     · on the FULL-RECORD path (`pnpm te commitment load`, `termsProblem`) the amount and the
       end date — the forecast's most sensitive inputs — must carry a quote (or an explicit
       unknown), because a stranding figure built on an unquoted end date is the confident
       wrong number the corpus warns about. The customer's form no longer asks for any
       citation (founder, 9 Oct 2026, plan 3a: "every paperwork step goes"): `basicsProblem`
       has no quote gate, and the Order Form upload is optional.
     · every save of an existing record is a new `commitment_revision` (the 0005 trigger),
       and a change to a verified record re-opens it: `data_quality` returns to
       `unverified` until a second human confirms again.

   NOT a `"use server"` module. */
import { PROVIDER_COMMITMENT_KINDS, providerRefShapeOk } from '@/domain/register/provider-ref'
import { z } from 'zod'

import { COMMITMENT_KIND, INSTRUMENT_KIND, PROVIDER_KIND, ROLLOVER_TREATMENT } from '@/domain/enums'
import { PENDING_TERMS, TERM_CHOICES, termOf, type PendingTerm } from '@/domain/register/terms'
import { instrumentFor } from '@/lib/actions/market-seller/rules'
import { one, raw, type Tx } from '@/lib/queries/register/sql'
import type { RegisterRefusalCode } from '@/components/register/refusals'

/* THE CODES SECURITY-R2 ADDS TO THIS AREA (SEC2-006, 007, 022, 027; B1-S N-11). Each one's
   sentence is `register.refusals.<code>` (S/sec-r2/msgs/L3.json, merged at the SR2 gate), and
   components/register/refusals.ts — a closed list this lane does not own — gains the code and its
   corpus rule in hand-off H-15. Until then a refusal carries its code through this one widening,
   the way lib/actions/admin/guard.ts `adminCode` does for its area. */
export const SR2_REGISTER_REFUSALS = [
  'verifier_unconfirmed', 'verification_needs_compliance', 'instrument_provider_mismatch',
  'terms_check_returned_unchanged', 'order_form_not_opened', 'terms_check_ask_limit',
] as const
export type Sr2RegisterRefusal = (typeof SR2_REGISTER_REFUSALS)[number]

/** A register refusal code, the SR2 codes included (see above). */
export function registerCode(code: RegisterRefusalCode | Sr2RegisterRefusal): RegisterRefusalCode {
  return code as RegisterRefusalCode
}

/** The terms a clause reference may be attached to (the form's per-field quote rows). `region`
 *  and `data_class` are cited too since B1-C0 (domain/register/terms.ts VERIFIABLE_TERMS). */
export const CLAUSE_FIELDS = [
  'amount', 'starts_on', 'ends_on', 'rollover', 'min_draw_per_period', 'overage_rate_basis', 'true_up_right',
  'early_cancel_terms', 'termination_fee', 'model_locked', 'exchangeable', 'exchange_policy_cliff',
  'final_exchange_used', 'scope_changeable', 'portable', 'committed_rate', 'economic_structure', 'dedicated_hardware',
  'region', 'data_class',
] as const
export type ClauseField = (typeof CLAUSE_FIELDS)[number]

/** 16 §4.4: the two inputs the forecast is most sensitive to must be quoted or declared unknown —
 *  on the full-record path (`termsProblem`, the YAML loader) only. The customer's form asks for no
 *  citation since 9 Oct 2026 (`basicsProblem`). */
export const QUOTE_REQUIRED: readonly ClauseField[] = ['amount', 'ends_on']

const decimal = z.string().trim().regex(/^-?\d+(\.\d{1,10})?$/, 'a decimal number, e.g. 250000.00')
const optionalDecimal = z
  .union([decimal, z.literal('')])
  .optional()
  .transform((v) => (v === '' || v === undefined ? null : v))
const isoDate = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD')
const optionalDate = z
  .union([isoDate, z.literal('')])
  .optional()
  .transform((v) => (v === '' || v === undefined ? null : v))
const tri = z
  .enum(['yes', 'no', 'unknown', ''])
  .optional()
  .transform((v) => (v === 'yes' ? true : v === 'no' ? false : null))
const flag = z
  .union([z.literal('on'), z.literal('true'), z.literal('yes'), z.literal(''), z.literal('false'), z.literal('no')])
  .optional()
  .transform((v) => v === 'on' || v === 'true' || v === 'yes')
const optionalText = z
  .string()
  .trim()
  .max(2000)
  .optional()
  .transform((v) => (v ? v : null))

export const ClauseRefSchema = z.object({
  page: z.number().int().min(1).max(10_000).nullable(),
  quote: z.string().trim().max(1000).nullable(),
  unknown: z.boolean(),
})
export type ClauseRefInput = z.infer<typeof ClauseRefSchema>

export const StepChangeSchema = z.object({
  effectiveOn: isoDate,
  factor: z.string().trim().regex(/^\d+(\.\d{1,4})?$/, 'a factor such as 1.4000'),
  note: z.string().trim().max(300).nullable(),
})

export const CommitmentTermsSchema = z
  .object({
    id: z.string().uuid().optional(),
    provider: z.enum(PROVIDER_KIND),
    providerAccountId: z
      .union([z.string().uuid(), z.literal('')])
      .optional()
      .transform((v) => (v ? v : null)),
    kind: z.enum(COMMITMENT_KIND),
    label: z.string().trim().min(2).max(200),
    amount: decimal,
    currency: z.enum(['USD', 'TRY']),
    startsOn: isoDate,
    endsOn: isoDate,
    rollover: z.enum(ROLLOVER_TREATMENT),
    modelLocked: flag,
    lockedModels: z
      .string()
      .optional()
      .transform((v) => (v ?? '').split(/[\s,]+/).map((m) => m.trim()).filter(Boolean)),
    minDrawPerPeriod: optionalDecimal,
    overageRateBasis: z
      .enum(['list', 'contracted', 'unknown', ''])
      .optional()
      .transform((v) => (v ? v : null)),
    trueUpRight: tri,
    earlyCancelTerms: optionalText,
    terminationFee: optionalDecimal,
    exchangeable: flag,
    exchangePolicyCliff: optionalDate,
    finalExchangeUsed: flag,
    scopeChangeable: tri,
    portable: tri,
    parentCommitmentId: z
      .union([z.string().uuid(), z.literal('')])
      .optional()
      .transform((v) => (v ? v : null)),
    dedicatedHardware: flag,
    promotional: flag,
    economicStructure: z
      .enum(['prepaid', 'take_or_pay', ''])
      .optional()
      .transform((v) => (v ? v : null)),
    instrument: z
      .union([z.enum(INSTRUMENT_KIND), z.literal('')])
      .optional()
      .transform((v) => (v ? v : null)),
    region: optionalText,
    dataClass: optionalText,
    committedRate: optionalDecimal,
    committedRateUnit: optionalText,
    committedRateCurrency: z
      .enum(['USD', 'TRY', ''])
      .optional()
      .transform((v) => (v ? v : null)),
    clauseRefs: z.record(z.string(), ClauseRefSchema).default({}),
    stepChanges: z.array(StepChangeSchema).default([]),
  })
  .superRefine((v, ctx) => {
    if (v.modelLocked && v.lockedModels.length === 0) ctx.addIssue({ code: 'custom', path: ['lockedModels'], message: 'name at least one model, or clear model lock' })
    const triplet = [v.committedRate, v.committedRateUnit, v.committedRateCurrency].filter((x) => x !== null).length
    if (triplet !== 0 && triplet !== 3) ctx.addIssue({ code: 'custom', path: ['committedRate'], message: 'rate, unit and currency together, or none of them' })
    if (v.parentCommitmentId && v.id && v.parentCommitmentId === v.id) ctx.addIssue({ code: 'custom', path: ['parentCommitmentId'], message: 'a commitment cannot be its own umbrella' })
  })

export type CommitmentTerms = z.output<typeof CommitmentTermsSchema>

export type TermsProblem =
  | { code: 'term_invalid' }
  | { code: 'clause_ref_required'; field: ClauseField }
  | { code: 'committed_rate_not_positive' }
  | { code: 'instrument_provider_mismatch' }

/** A committed rate is a per-unit PRICE: it is greater than zero (SECURITY-R1 SEC-024).
 *  Downstream it sets the buyer's billing, the corridor ceiling, the seller's fee base and the
 *  own-rate red limb of the screen; a zero or negative rate zeroes the fee, disables the red
 *  limb and lifts the ceiling above list. The string is the schema's own decimal shape
 *  (`-?\d+(\.\d{1,10})?`), so the sign and the digits are read without a number type. */
export function isPositiveDecimal(v: string): boolean {
  const s = v.trim()
  if (s.startsWith('-')) return false
  return /[1-9]/.test(s)
}

/** ISO 32000-1 §7.5.2: a PDF file begins with the header `%PDF-`. */
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] as const

/* SEC-061: the order form's type is decided by its own first bytes, never by the browser's
   `file.type` (client-declared; the old fallback stored anything as `application/pdf`). The
   allowlist is one entry long because 16 §4.4 asks for the Order Form PDF, and the stored mime
   is the sniffed one. */
export function sniffOrderForm(bytes: Uint8Array): 'application/pdf' | null {
  if (bytes.length < PDF_MAGIC.length) return null
  return PDF_MAGIC.every((b, i) => bytes[i] === b) ? 'application/pdf' : null
}

/** SECURITY-R2 SEC2-007: a commitment's capacity instrument is its provider's (20 §2), or none.
 *  The database holds the same rule as a CHECK (0205 `commitment_instrument_of_provider`). */
export function instrumentMismatch(provider: (typeof PROVIDER_KIND)[number], instrument: string | null): boolean {
  return instrument !== null && instrument !== instrumentFor(provider)
}

/** The refusals that are rules, not typos (16 §4.4). */
export function termsProblem(t: CommitmentTerms): TermsProblem | null {
  if (t.endsOn <= t.startsOn) return { code: 'term_invalid' }
  if (t.committedRate !== null && !isPositiveDecimal(t.committedRate)) return { code: 'committed_rate_not_positive' }
  if (instrumentMismatch(t.provider, t.instrument)) return { code: 'instrument_provider_mismatch' }
  for (const f of QUOTE_REQUIRED) {
    const ref = t.clauseRefs[f]
    const quoted = !!ref && !!ref.quote && ref.quote.length > 0
    if (!quoted && !(ref?.unknown ?? false)) return { code: 'clause_ref_required', field: f }
  }
  return null
}

/** `clause.<field>.page|quote|unknown` form fields → the record the schema takes. */
export function clauseRefsFromForm(form: FormData): Record<string, ClauseRefInput> {
  const out: Record<string, ClauseRefInput> = {}
  for (const f of CLAUSE_FIELDS) {
    const page = String(form.get(`clause.${f}.page`) ?? '').trim()
    const quote = String(form.get(`clause.${f}.quote`) ?? '').trim()
    const unknown = form.get(`clause.${f}.unknown`) === 'on'
    if (!page && !quote && !unknown) continue
    const n = /^\d+$/.test(page) ? Number.parseInt(page, 10) : null
    out[f] = { page: n, quote: quote || null, unknown }
  }
  return out
}

/** One `YYYY-MM-DD factor note…` per line (16 §6.2 weakness 5: "+40% from 2026-10-01"). */
export function stepChangesFromText(text: string): { effectiveOn: string; factor: string; note: string | null }[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [effectiveOn = '', factor = '', ...rest] = l.split(/\s+/)
      return { effectiveOn, factor, note: rest.join(' ') || null }
    })
}

function clauseRefsJson(refs: Record<string, ClauseRefInput>, documentId: string | null): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, r] of Object.entries(refs)) {
    out[k] = r.unknown && !r.quote ? { unknown: true } : { document_id: documentId, page: r.page, quote: r.quote }
  }
  return out
}

/** Insert or update, as the tenant. Returns the id and whether a verified record re-opened. */
export async function saveCommitmentIn(
  tx: Tx,
  tenantId: string,
  t: CommitmentTerms,
  documentId: string | null,
): Promise<{ id: string; created: boolean; reopened: boolean; version: number }> {
  const usdRef = t.currency === 'USD'
    ? t.amount
    : (await one<{ v: string | null }>(
        tx,
        raw`select round(${t.amount}::numeric / rate, 6)::text as v from register.fx_rate
             where base = 'USD' and quote = 'TRY' and rate_date <= ${t.startsOn}::date order by rate_date desc limit 1`,
      ))?.v ?? null
  const refs = JSON.stringify(clauseRefsJson(t.clauseRefs, documentId))
  const locked = JSON.stringify(t.modelLocked ? t.lockedModels : [])

  let id: string
  let created = false
  let reopened = false
  if (t.id) {
    const prior = await one<{ data_quality: string; source_document_id: string | null }>(
      tx,
      raw`select data_quality::text as data_quality, source_document_id::text as source_document_id from register.commitment where id = ${t.id}::uuid`,
    )
    if (!prior) throw new Error('commitment_not_found')
    reopened = prior.data_quality === 'verified'
    const doc = documentId ?? prior.source_document_id
    const row = await one<{ id: string }>(
      tx,
      raw`update register.commitment set
            provider = ${t.provider}::register.provider_kind, provider_account_id = ${t.providerAccountId}::uuid,
            kind = ${t.kind}::register.commitment_kind, label = ${t.label}, amount = ${t.amount}::numeric, currency = ${t.currency},
            amount_usd_ref = ${usdRef}::numeric, starts_on = ${t.startsOn}::date, ends_on = ${t.endsOn}::date,
            rollover = ${t.rollover}::register.rollover_treatment, model_locked = ${t.modelLocked},
            locked_models = array(select jsonb_array_elements_text(${locked}::jsonb)),
            min_draw_per_period = ${t.minDrawPerPeriod}::numeric, overage_rate_basis = ${t.overageRateBasis},
            true_up_right = ${t.trueUpRight}, early_cancel_terms = ${t.earlyCancelTerms},
            termination_fee = ${t.terminationFee}::numeric, termination_fee_currency = ${t.terminationFee ? t.currency : null},
            exchangeable = ${t.exchangeable}, exchange_policy_cliff = ${t.exchangePolicyCliff}::date, final_exchange_used = ${t.finalExchangeUsed},
            scope_changeable = ${t.scopeChangeable}, portable = ${t.portable}, parent_commitment_id = ${t.parentCommitmentId}::uuid,
            dedicated_hardware = ${t.dedicatedHardware}, promotional = ${t.promotional}, source_document_id = ${doc}::uuid,
            clause_refs = ${refs}::jsonb, committed_rate = ${t.committedRate}::numeric, committed_rate_unit = ${t.committedRateUnit},
            committed_rate_currency = ${t.committedRateCurrency},
            economic_structure = ${t.economicStructure}::market.economic_structure, instrument = ${t.instrument}::market.instrument_kind,
            region = ${t.region}, data_class = ${t.dataClass},
            terms_pending = '{}'::text[],
            data_quality = 'unverified', verified_by = null, verified_at = null
          where id = ${t.id}::uuid
          returning id::text`,
    )
    if (!row) throw new Error('commitment_not_found')
    id = row.id
  } else {
    const row = await one<{ id: string }>(
      tx,
      raw`insert into register.commitment
            (tenant_id, provider, provider_account_id, kind, label, amount, currency, amount_usd_ref, starts_on, ends_on, rollover,
             model_locked, locked_models, min_draw_per_period, overage_rate_basis, true_up_right, early_cancel_terms,
             termination_fee, termination_fee_currency, exchangeable, exchange_policy_cliff, final_exchange_used, scope_changeable,
             portable, parent_commitment_id, dedicated_hardware, promotional, source_document_id, clause_refs,
             committed_rate, committed_rate_unit, committed_rate_currency, economic_structure, instrument, region, data_class)
          values (${tenantId}::uuid, ${t.provider}::register.provider_kind, ${t.providerAccountId}::uuid, ${t.kind}::register.commitment_kind,
                  ${t.label}, ${t.amount}::numeric, ${t.currency}, ${usdRef}::numeric, ${t.startsOn}::date, ${t.endsOn}::date,
                  ${t.rollover}::register.rollover_treatment, ${t.modelLocked}, array(select jsonb_array_elements_text(${locked}::jsonb)),
                  ${t.minDrawPerPeriod}::numeric, ${t.overageRateBasis}, ${t.trueUpRight}, ${t.earlyCancelTerms},
                  ${t.terminationFee}::numeric, ${t.terminationFee ? t.currency : null}, ${t.exchangeable}, ${t.exchangePolicyCliff}::date,
                  ${t.finalExchangeUsed}, ${t.scopeChangeable}, ${t.portable}, ${t.parentCommitmentId}::uuid, ${t.dedicatedHardware},
                  ${t.promotional}, ${documentId}::uuid, ${refs}::jsonb, ${t.committedRate}::numeric, ${t.committedRateUnit},
                  ${t.committedRateCurrency}, ${t.economicStructure}::market.economic_structure, ${t.instrument}::market.instrument_kind,
                  ${t.region}, ${t.dataClass})
          returning id::text`,
    )
    if (!row) throw new Error('commitment_insert_failed')
    id = row.id
    created = true
  }

  for (const s of t.stepChanges) {
    await tx.execute(
      raw`insert into register.commitment_step_change (tenant_id, commitment_id, effective_on, factor, source, note)
          values (${tenantId}::uuid, ${id}::uuid, ${s.effectiveOn}::date, ${s.factor}::numeric, 'customer_declared', ${s.note})
          on conflict (commitment_id, effective_on) do update set factor = excluded.factor, note = excluded.note`,
    )
  }
  const v = await one<{ version: number }>(tx, raw`select version from register.commitment where id = ${id}::uuid`)
  return { id, created, reopened, version: Number.parseInt(String(v?.version ?? 1), 10) }
}

/* ── B1-S N-2: the seven-field save and the one-term save (w3-register.md §4.4–§4.5, §5.4) ───

   A commitment starts from its Order Form and seven BASICS (domain/register/terms.ts `BASICS`):
   the first save stores them and marks every other term "Not entered yet" (`terms_pending`,
   0206). Each later screen saves ONE term — its value, where the Order Form says it, and its
   removal from `terms_pending` — against the version the screen read, so a stale tab meets
   `commitment_changed` instead of writing over a colleague. `saveCommitmentIn` above stays the
   full-record path of `pnpm te commitment load`, which enters every term at once (pending '{}').

   The Order Form is never in this body (BUILD-SPEC-W3-7 V4): the upload handler stores it
   (L9, `order-form-handler.ts`) and the save names it by `documentId` — a document of this
   organisation's, of kind `order_form`, or the save is `not_found`. */

/** `''` clears, absent leaves alone: the optional details of an existing commitment change only
 *  when the form carries them. */
const presentUuid = z
  .union([z.string().uuid(), z.literal('')])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === '' ? null : v))

/** `''` clears, absent leaves alone (as `presentUuid`). */
const presentText = z
  .union([z.string().trim().max(512), z.literal('')])
  .optional()
  .transform((v) => (v === undefined ? undefined : v === '' ? null : v))

export const CommitmentBasicsSchema = z
  .object({
    id: z.string().uuid().optional(),
    /** The version the screen read; required to edit an existing commitment's basics. */
    version: z.coerce.number().int().min(1).optional(),
    documentId: presentUuid,
    label: z.string().trim().min(2).max(200),
    provider: z.enum(PROVIDER_KIND),
    kind: z.enum(COMMITMENT_KIND),
    amount: decimal,
    currency: z.enum(['USD', 'TRY']),
    startsOn: isoDate,
    endsOn: isoDate,
    providerAccountId: presentUuid,
    parentCommitmentId: presentUuid,
    /* 0213 (the SEAMS lane, item 15): the provider's own id for this commitment, and which kind it is — the pair the
       real attestation asks the provider about. An empty id clears both (the kind select cannot hold an empty value). */
    providerCommitmentRef: presentText,
    providerCommitmentKind: z.union([z.enum(PROVIDER_COMMITMENT_KINDS), z.literal('')]).optional().transform((v) => (v === undefined ? undefined : v === '' ? null : v)),
    clauseRefs: z.record(z.string(), ClauseRefSchema).default({}),
    stepChanges: z.array(StepChangeSchema).optional(),
  })
  .transform((v) => (v.providerCommitmentRef === null ? { ...v, providerCommitmentKind: v.providerCommitmentKind === undefined ? undefined : null } : v))
  .superRefine((v, ctx) => {
    // 0213: both or neither, and the id in its kind's shape.
    if (v.providerCommitmentRef && !v.providerCommitmentKind) ctx.addIssue({ code: 'custom', path: ['providerCommitmentKind'], message: 'provider_ref_kind_required' })
    if (v.providerCommitmentRef && v.providerCommitmentKind && !providerRefShapeOk(v.providerCommitmentKind, v.providerCommitmentRef)) {
      ctx.addIssue({ code: 'custom', path: ['providerCommitmentRef'], message: 'provider_ref_shape' })
    }
    if (v.id && v.version === undefined) ctx.addIssue({ code: 'custom', path: ['version'], message: 'the version this screen read' })
    if (v.parentCommitmentId && v.id && v.parentCommitmentId === v.id) ctx.addIssue({ code: 'custom', path: ['parentCommitmentId'], message: 'a commitment cannot be its own umbrella' })
  })
export type CommitmentBasics = z.output<typeof CommitmentBasicsSchema>

/** The basics' own clauses. The form no longer draws a citation (9 Oct 2026), but one already on
 *  file — a record loaded by `pnpm te`, or cited before — is carried by the save untouched. */
const BASIC_CLAUSES = ['amount', 'starts_on', 'ends_on'] as const

/** The basics' rule: a term that ends after it starts. No citation is required (founder, 9 Oct
 *  2026; plan 3a): the Order Form is optional and the form has no Cite. */
export function basicsProblem(b: CommitmentBasics): TermsProblem | null {
  if (b.endsOn <= b.startsOn) return { code: 'term_invalid' }
  return null
}

async function usdRefIn(tx: Tx, amount: string, currency: string, startsOn: string): Promise<string | null> {
  if (currency === 'USD') return amount
  return (
    (await one<{ v: string | null }>(
      tx,
      raw`select round(${amount}::numeric / rate, 6)::text as v from register.fx_rate
           where base = 'USD' and quote = 'TRY' and rate_date <= ${startsOn}::date order by rate_date desc limit 1`,
    ))?.v ?? null
  )
}

export type SavedCommitment = { id: string; created: boolean; reopened: boolean; version: number; pending: string[] }

/** The first save, or an edit of the basics. Throws `Error('commitment_not_found' |
 *  'document_not_found' | 'commitment_changed')`; the action turns each into its refusal. The
 *  instrument follows the provider (0205 CHECK; domain/register/terms.ts: nobody enters it). */
export async function saveBasicsIn(tx: Tx, tenantId: string, b: CommitmentBasics): Promise<SavedCommitment> {
  if (b.documentId) {
    const doc = await one<{ id: string }>(tx, raw`select id::text from core.document where id = ${b.documentId}::uuid and kind = 'order_form'`)
    if (!doc) throw new Error('document_not_found')
  }
  const usdRef = await usdRefIn(tx, b.amount, b.currency, b.startsOn)
  const basicRefs: Record<string, ClauseRefInput> = {}
  for (const f of BASIC_CLAUSES) if (b.clauseRefs[f]) basicRefs[f] = b.clauseRefs[f]

  if (!b.id) {
    const refs = JSON.stringify(clauseRefsJson(basicRefs, b.documentId ?? null))
    const row = await one<{ id: string; version: number; terms_pending: string[] }>(
      tx,
      raw`insert into register.commitment
            (tenant_id, provider, provider_account_id, kind, label, amount, currency, amount_usd_ref, starts_on, ends_on,
             parent_commitment_id, source_document_id, clause_refs, instrument, terms_pending,
             provider_commitment_ref, provider_commitment_kind)
          values (${tenantId}::uuid, ${b.provider}::register.provider_kind, ${b.providerAccountId ?? null}::uuid,
                  ${b.kind}::register.commitment_kind, ${b.label}, ${b.amount}::numeric, ${b.currency}, ${usdRef}::numeric,
                  ${b.startsOn}::date, ${b.endsOn}::date, ${b.parentCommitmentId ?? null}::uuid, ${b.documentId ?? null}::uuid,
                  ${refs}::jsonb, register.instrument_for_provider(${b.provider}::register.provider_kind),
                  array(select jsonb_array_elements_text(${JSON.stringify(PENDING_TERMS)}::jsonb)),
                  ${b.providerCommitmentRef ?? null}, ${b.providerCommitmentRef ? (b.providerCommitmentKind ?? null) : null})
          returning id::text, version, terms_pending`,
    )
    if (!row) throw new Error('commitment_insert_failed')
    await upsertStepChanges(tx, tenantId, row.id, b.stepChanges ?? [])
    return { id: row.id, created: true, reopened: false, version: Number.parseInt(String(row.version), 10), pending: row.terms_pending ?? [] }
  }

  const prior = await one<{ version: number; data_quality: string; source_document_id: string | null }>(
    tx,
    raw`select version, data_quality::text as data_quality, source_document_id::text as source_document_id
          from register.commitment where id = ${b.id}::uuid for update`,
  )
  if (!prior) throw new Error('commitment_not_found')
  if (Number.parseInt(String(prior.version), 10) !== b.version) throw new Error('commitment_changed')
  const doc = b.documentId ?? prior.source_document_id
  const refs = JSON.stringify(clauseRefsJson(basicRefs, doc))
  const details = raw.join(
    [
      b.providerAccountId === undefined ? null : raw`provider_account_id = ${b.providerAccountId}::uuid`,
      b.parentCommitmentId === undefined ? null : raw`parent_commitment_id = ${b.parentCommitmentId}::uuid`,
      // 0213: the pair moves together (an empty id clears both).
      b.providerCommitmentRef === undefined
        ? null
        : raw`provider_commitment_ref = ${b.providerCommitmentRef}, provider_commitment_kind = ${b.providerCommitmentRef ? (b.providerCommitmentKind ?? null) : null}`,
    ].filter((x): x is NonNullable<typeof x> => x !== null).map((x) => raw`${x}, `),
  )
  const row = await one<{ version: number; terms_pending: string[] }>(
    tx,
    raw`update register.commitment set
          ${details}
          label = ${b.label}, provider = ${b.provider}::register.provider_kind, kind = ${b.kind}::register.commitment_kind,
          amount = ${b.amount}::numeric, currency = ${b.currency}, amount_usd_ref = ${usdRef}::numeric,
          starts_on = ${b.startsOn}::date, ends_on = ${b.endsOn}::date, source_document_id = ${doc}::uuid,
          instrument = register.instrument_for_provider(${b.provider}::register.provider_kind),
          clause_refs = (clause_refs - 'amount' - 'starts_on' - 'ends_on') || ${refs}::jsonb,
          data_quality = 'unverified', verified_by = null, verified_at = null
        where id = ${b.id}::uuid
        returning version, terms_pending`,
  )
  if (!row) throw new Error('commitment_not_found')
  await upsertStepChanges(tx, tenantId, b.id, b.stepChanges ?? [])
  return { id: b.id, created: false, reopened: prior.data_quality === 'verified', version: Number.parseInt(String(row.version), 10), pending: row.terms_pending ?? [] }
}

async function upsertStepChanges(tx: Tx, tenantId: string, id: string, steps: readonly z.output<typeof StepChangeSchema>[]): Promise<void> {
  for (const s of steps) {
    await tx.execute(
      raw`insert into register.commitment_step_change (tenant_id, commitment_id, effective_on, factor, source, note)
          values (${tenantId}::uuid, ${id}::uuid, ${s.effectiveOn}::date, ${s.factor}::numeric, 'customer_declared', ${s.note})
          on conflict (commitment_id, effective_on) do update set factor = excluded.factor, note = excluded.note`,
    )
  }
}

/* ── one term ──────────────────────────────────────────────────────────────────────────── */

/** One term's value as the flow posts it, read by its kind (domain/register/terms.ts). */
export type TermValue =
  | { kind: 'money'; value: string | null }
  | { kind: 'date'; value: string | null }
  | { kind: 'rate'; value: string | null; unit: string | null; currency: 'USD' | 'TRY' | null }
  | { kind: 'choice'; value: string | null }
  | { kind: 'tri'; value: boolean | null }
  | { kind: 'flag'; value: boolean }
  | { kind: 'models'; value: boolean; models: string[] }
  | { kind: 'text'; value: string | null }

/** The posted fields of one term's screen: `value`, and for a rate `unit` and `currency`, for a
 *  model lock `models` (names split on commas or spaces). */
export type TermPost = { value?: string; unit?: string; currency?: string; models?: string }

const TEXT_MAX: Partial<Record<PendingTerm, number>> = { region: 60, data_class: 60 }

/** Reads one term's screen, or names the field that is wrong. `rollover` and every yes/no term
 *  need an answer — "Not entered yet" is Skip, never a saved value (A3 W3-D1: a `false` nobody
 *  chose cannot say a person chose it). A rate is a price above zero (SEC-024), refused by code. */
export function termValueFrom(field: PendingTerm, post: TermPost): { ok: true; value: TermValue } | { ok: false; fields: Record<string, string> } | { ok: false; refusal: 'committed_rate_not_positive' } {
  const kind = termOf(field)?.kind
  const v = (post.value ?? '').trim()
  const bad = (message: string, at = 'value') => ({ ok: false as const, fields: { [at]: message } })
  switch (kind) {
    case 'money': {
      if (v === '') return { ok: true, value: { kind, value: null } }
      if (!/^\d+(\.\d{1,10})?$/.test(v)) return bad('a decimal number of zero or more, e.g. 25000.00')
      return { ok: true, value: { kind, value: v } }
    }
    case 'date': {
      if (v === '') return { ok: true, value: { kind, value: null } }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return bad('YYYY-MM-DD')
      return { ok: true, value: { kind, value: v } }
    }
    case 'rate': {
      const unit = (post.unit ?? '').trim()
      const currency = (post.currency ?? '').trim()
      const given = [v, unit, currency].filter((x) => x !== '').length
      if (given === 0) return { ok: true, value: { kind, value: null, unit: null, currency: null } }
      if (given !== 3) return bad('rate, unit and currency together, or none of them')
      if (!/^-?\d+(\.\d{1,10})?$/.test(v)) return bad('a decimal number, e.g. 0.0240')
      if (currency !== 'USD' && currency !== 'TRY') return bad('USD or TRY', 'currency')
      if (unit.length > 60) return bad('at most sixty characters', 'unit')
      if (!isPositiveDecimal(v)) return { ok: false, refusal: 'committed_rate_not_positive' }
      return { ok: true, value: { kind, value: v, unit, currency } }
    }
    case 'choice': {
      const list = (TERM_CHOICES as Readonly<Record<string, readonly string[]>>)[field] ?? []
      if (v === '') return field === 'rollover' ? bad('choose one') : { ok: true, value: { kind, value: null } }
      if (!list.includes(v)) return bad('choose one of the listed answers')
      return { ok: true, value: { kind, value: v } }
    }
    case 'tri': {
      if (v === 'yes' || v === 'no') return { ok: true, value: { kind, value: v === 'yes' } }
      if (v === 'unknown' || v === '') return { ok: true, value: { kind, value: null } }
      return bad('yes, no, or not stated')
    }
    case 'flag': {
      if (v === 'yes' || v === 'on' || v === 'true') return { ok: true, value: { kind, value: true } }
      if (v === 'no' || v === 'false') return { ok: true, value: { kind, value: false } }
      return bad('choose yes or no')
    }
    case 'models': {
      if (v === 'no' || v === 'false') return { ok: true, value: { kind, value: false, models: [] } }
      if (v !== 'yes' && v !== 'on' && v !== 'true') return bad('choose yes or no')
      const models = (post.models ?? '').split(/[\s,]+/).map((m) => m.trim()).filter(Boolean)
      if (models.length === 0) return bad('name at least one model, or answer no', 'models')
      if (models.some((m) => m.length > 200)) return bad('a model name is at most two hundred characters', 'models')
      return { ok: true, value: { kind, value: true, models } }
    }
    case 'text': {
      const max = TEXT_MAX[field] ?? 2000
      if (v.length > max) return bad(max === 60 ? 'at most sixty characters' : 'at most two thousand characters')
      return { ok: true, value: { kind, value: v === '' ? null : v } }
    }
    default:
      return bad('not a term that is entered')
  }
}

/** The one column (or two, or three) a term's value sets — named here, never from input. */
function termSet(field: PendingTerm, t: TermValue, currency: string) {
  switch (field) {
    case 'committed_rate': {
      const r = t as Extract<TermValue, { kind: 'rate' }>
      return raw`committed_rate = ${r.value}::numeric, committed_rate_unit = ${r.unit}, committed_rate_currency = ${r.currency}`
    }
    case 'min_draw_per_period':
      return raw`min_draw_per_period = ${(t as Extract<TermValue, { kind: 'money' }>).value}::numeric`
    case 'termination_fee': {
      const fee = (t as Extract<TermValue, { kind: 'money' }>).value
      return raw`termination_fee = ${fee}::numeric, termination_fee_currency = ${fee === null ? null : currency}`
    }
    case 'overage_rate_basis':
      return raw`overage_rate_basis = ${(t as Extract<TermValue, { kind: 'choice' }>).value}`
    case 'rollover':
      return raw`rollover = ${(t as Extract<TermValue, { kind: 'choice' }>).value}::register.rollover_treatment`
    case 'economic_structure':
      return raw`economic_structure = ${(t as Extract<TermValue, { kind: 'choice' }>).value}::market.economic_structure`
    case 'true_up_right':
      return raw`true_up_right = ${(t as Extract<TermValue, { kind: 'tri' }>).value}::boolean`
    case 'scope_changeable':
      return raw`scope_changeable = ${(t as Extract<TermValue, { kind: 'tri' }>).value}::boolean`
    case 'portable':
      return raw`portable = ${(t as Extract<TermValue, { kind: 'tri' }>).value}::boolean`
    case 'exchangeable':
      return raw`exchangeable = ${(t as Extract<TermValue, { kind: 'flag' }>).value}::boolean`
    case 'final_exchange_used':
      return raw`final_exchange_used = ${(t as Extract<TermValue, { kind: 'flag' }>).value}::boolean`
    case 'dedicated_hardware':
      return raw`dedicated_hardware = ${(t as Extract<TermValue, { kind: 'flag' }>).value}::boolean`
    case 'promotional':
      return raw`promotional = ${(t as Extract<TermValue, { kind: 'flag' }>).value}::boolean`
    case 'model_locked': {
      const m = t as Extract<TermValue, { kind: 'models' }>
      return raw`model_locked = ${m.value}::boolean, locked_models = array(select jsonb_array_elements_text(${JSON.stringify(m.models)}::jsonb))`
    }
    case 'exchange_policy_cliff':
      return raw`exchange_policy_cliff = ${(t as Extract<TermValue, { kind: 'date' }>).value}::date`
    case 'early_cancel_terms':
      return raw`early_cancel_terms = ${(t as Extract<TermValue, { kind: 'text' }>).value}`
    case 'region':
      return raw`region = ${(t as Extract<TermValue, { kind: 'text' }>).value}`
    case 'data_class':
      return raw`data_class = ${(t as Extract<TermValue, { kind: 'text' }>).value}`
  }
}

/** Where the Order Form says it, as `clause_refs[field]` stores it: cited, marked "does not say",
 *  or nothing (uncited). The document is the commitment's own. A save that posts no clause at
 *  all leaves the one on file alone: the form asks for no citation since 9 Oct 2026 (plan 3a),
 *  and a citation a `pnpm te` load or an earlier screen recorded is not erased by a later save. */
function clauseSet(field: PendingTerm, clause: ClauseRefInput | undefined) {
  if (!termOf(field)?.clause || !clause) return raw``
  const mode = !clause ? 'none' : clause.unknown && !clause.quote ? 'unknown' : clause.quote || clause.page !== null ? 'cite' : 'none'
  return raw`, clause_refs = (clause_refs - ${field}::text) || case ${mode}::text
        when 'cite' then jsonb_build_object(${field}::text, jsonb_build_object('document_id', source_document_id, 'page', ${clause?.page ?? null}::int, 'quote', ${clause?.quote ?? null}::text))
        when 'unknown' then jsonb_build_object(${field}::text, jsonb_build_object('unknown', true))
        else '{}'::jsonb end`
}

/** Locks the commitment, checks it is still the version the screen read, and returns what the
 *  term save needs. Throws `Error('commitment_not_found' | 'commitment_changed')`. */
export async function lockForTermIn(tx: Tx, commitmentId: string, version: number): Promise<{ currency: string; dataQuality: string }> {
  const prior = await one<{ version: number; data_quality: string; currency: string }>(
    tx,
    raw`select version, data_quality::text as data_quality, currency from register.commitment where id = ${commitmentId}::uuid for update`,
  )
  if (!prior) throw new Error('commitment_not_found')
  if (Number.parseInt(String(prior.version), 10) !== version) throw new Error('commitment_changed')
  return { currency: prior.currency.trim(), dataQuality: prior.data_quality }
}

/** Saves one term: its column, its clause, and its removal from `terms_pending`. A verified
 *  commitment re-opens (16 §4.4). Call after `lockForTermIn` in the same transaction. */
export async function saveTermIn(
  tx: Tx,
  commitmentId: string,
  field: PendingTerm,
  value: TermValue,
  clause: ClauseRefInput | undefined,
  locked: { currency: string; dataQuality: string },
): Promise<{ version: number; pending: string[]; reopened: boolean }> {
  const row = await one<{ version: number; terms_pending: string[] }>(
    tx,
    raw`update register.commitment set ${termSet(field, value, locked.currency)} ${clauseSet(field, clause)},
          terms_pending = array_remove(terms_pending, ${field}::text),
          data_quality = 'unverified', verified_by = null, verified_at = null
        where id = ${commitmentId}::uuid
        returning version, terms_pending`,
  )
  if (!row) throw new Error('commitment_not_found')
  return { version: Number.parseInt(String(row.version), 10), pending: row.terms_pending ?? [], reopened: locked.dataQuality === 'verified' }
}
