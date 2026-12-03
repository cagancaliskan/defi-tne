/* ONE TERM'S SCREEN, WITHOUT THE SCREEN (W3-L3, 26 Sep 2026; w3-register.md §4.5, W3-D4; BUILD-SPEC
   -W3-7 V5). Pure: no React, no translator, no I/O — so the page, the client step and the unit
   test read the same rules.

     · what a step is (`FlowStep`: the basics, or one of the terms that can be "Not entered yet")
       and which step the edit page opens on (`openingStep`);
     · where "Save and next" and "Skip for now" go (`flowPlan`): Finish visits the terms still
       pending, Edit walks them all — domain/register/terms.ts `nextTerm`, the one order. While
       a SELL term is still pending, Finish on a sell term walks the sell terms only (`sellPhase`;
       the transfer walk Z5–Z7, 10 Oct 2026): after the last one the reader is back on the
       record, whose button is then Put it on offer — the detail terms wait for nobody;
     · which count line the step shows (`countLineOf`), over the sell terms in that phase;
     · what a term's inputs start with (`termPrefill`, `clausePrefill`). A PENDING term starts
       EMPTY whatever its column holds: the column's `false` or `unknown` is a default nobody
       chose (A3 W3-D1), and pre-selecting "No" would save that default as an answer;
     · the words of a committed rate's unit (`RATE_UNITS`) — stored as a code in
       `committed_rate_unit`, never shown as one.

   Every input posts what lib/actions/register/commitment-core.ts `termValueFrom` reads:
   `value`, and for a rate `unit` and `currency`, for a model lock `models`; the citation posts
   `clause.<field>.page|quote|unknown` (`clauseRefsFromForm`). */
import { routes } from '@/lib/routes'
import { SELL_TERMS, TERM_ORDER, firstPending, isPendingTerm, nextTerm, sellTermsPending, termOf, termState, type ClauseRefLike, type PendingTerm, type TermKind, type TermState } from '@/domain/register/terms'

/** The Order Form upload handler's path (B1-S N-3; BUILD-SPEC-W3-7 V4). `routes.register.
 *  orderFormUpload` replaces it when B1-I lands the key with the route file (hand-off H-13);
 *  until then it is built on the list's own route, as lib/queries/register/order-form.ts builds
 *  the GET's (`commitmentOrderFormPath`). */
export const ORDER_FORM_UPLOAD = `${routes.register.commitments}/order-form`

/** The basics screen of the flow (`?term=basics`): the seven-field form, prefilled. */
export const BASICS_STEP = 'basics' as const
export type FlowStep = PendingTerm | typeof BASICS_STEP

/** Finish visits what is still pending; Edit starts at the basics and walks every term. */
export type FlowMode = 'finish' | 'edit'

/** A committed rate's unit: the code `committed_rate_unit` stores, and its words
 *  (`register.form.unit.*`). The first is the one the seeded Azure reservations carry. */
export const RATE_UNITS = [
  { code: 'per_ptu_month', key: 'register.form.unit.ptuMonth' },
  { code: 'per_gsu_month', key: 'register.form.unit.gsuMonth' },
  { code: 'per_gpu_hour', key: 'register.form.unit.gpuHour' },
  { code: 'per_mtok', key: 'register.form.unit.millionTokens' },
] as const

/** The message key of a unit's words, or null for a code entered some other way (a loaded
 *  YAML's unit), which a page then shows as it is. */
export function unitKeyOf(code: string | null | undefined): string | null {
  return RATE_UNITS.find((u) => u.code === code)?.key ?? null
}

/** `min_draw_per_period` → `minDrawPerPeriod`: the form's own field names, which name the
 *  existing `register.form.field.*` and `register.form.hint.*` keys. */
export function camelOf(field: string): string {
  return field.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())
}

/** The `register.form.hint.*` key of a term (the old form's hints, one per field; an empty one
 *  is not drawn). `economic_structure` and `instrument` have their own. */
export function hintKeyOf(field: string): string {
  return `register.form.hint.${camelOf(field)}`
}

/** The kind of a pending term (its inputs). */
export function kindOf(field: PendingTerm): Exclude<TermKind, 'derived'> {
  return (termOf(field)?.kind ?? 'text') as Exclude<TermKind, 'derived'>
}

/** Whether a term carries "Where the Order Form says it" (every one but promotional). */
export function citable(field: PendingTerm): boolean {
  return termOf(field)?.clause ?? false
}

/** The `term` query as a step, or null for anything else. */
export function stepOf(v: unknown): FlowStep | null {
  if (v === BASICS_STEP) return BASICS_STEP
  return isPendingTerm(v) ? v : null
}

export function flowModeOf(pending: readonly string[]): FlowMode {
  return pending.some((k) => isPendingTerm(k)) ? 'finish' : 'edit'
}

/** The step the edit page opens on: the asked-for one; the basics when the Order Form upload
 *  just answered (its no-JavaScript 303 lands on `…/edit?document=` or `?refused=`); else the
 *  first pending term (Finish) or the basics (Edit). */
export function openingStep(asked: unknown, pending: readonly string[], fromUpload: boolean): FlowStep {
  const step = stepOf(asked)
  if (step) return step
  if (fromUpload) return BASICS_STEP
  return firstPending(pending) ?? BASICS_STEP
}

export type FlowPlan = {
  /** Where "Save and next" goes after this step saves; null = back to the record ("Save"). */
  afterSave: PendingTerm | null
  /** Where "Skip for now" goes; null = back to the record. The term stays pending. */
  afterSkip: PendingTerm | null
}

/** A term a transfer reads (`SELL_TERMS`). */
export function isSellTerm(k: string): boolean {
  return (SELL_TERMS as readonly string[]).includes(k)
}

/** The transfer walk Z5–Z7 (10 Oct 2026): Finish, on a sell term while a sell term is still
 *  pending, is the SELL phase — the flow is the two terms a sale reads and nothing else. After the
 *  last one, saved or skipped, the reader is back on the record (Put it on offer when the seat
 *  sells; Finish the terms again after a skip). The detail terms are optional (`DETAIL_TERMS`)
 *  and never follow a sell term: eighteen screens read like homework to a seller who was
 *  promised seven fields and a sale. An entered sell term reached by "Go to a term" with no sell
 *  term pending is an ordinary Finish step. */
export function sellPhase(step: FlowStep, pending: readonly string[], mode: FlowMode): boolean {
  return mode === 'finish' && step !== BASICS_STEP && isSellTerm(step) && sellTermsPending(pending).length > 0
}

export function flowPlan(step: FlowStep, pending: readonly string[], mode: FlowMode): FlowPlan {
  if (step === BASICS_STEP) {
    // The basics save changes nothing that is pending: Finish goes on to the first pending term,
    // Edit to the first term.
    const next = mode === 'finish' ? firstPending(pending) : (TERM_ORDER[0] ?? null)
    return { afterSave: next, afterSkip: next }
  }
  const after = pending.filter((k) => k !== step)
  if (sellPhase(step, pending, mode)) {
    // The sell phase: the next pending SELL term, else the record. `nextTerm` over the sell terms
    // alone — they lead `TERM_ORDER`, so the walk is committed rate, model lock, record.
    return { afterSave: nextTerm(step, after.filter(isSellTerm), 'finish'), afterSkip: nextTerm(step, pending.filter(isSellTerm), 'finish') }
  }
  return { afterSave: nextTerm(step, after, mode), afterSkip: nextTerm(step, pending, mode) }
}

/** Which of the count line's sentences a step reads:
 *  · `none` — nothing is pending ("Committed rate");
 *  · `last` — this step is the one term still pending ("… · the last term not entered");
 *  · `many` — `n` pending, this one among them or not ("… · {n} terms not entered yet");
 *  · `one`  — one pending, and it is another term ("… · One term is not entered yet.").
 *  In the sell phase (`sell`) only the SELL terms are counted — "… · the last term needed to
 *  sell" — so the seller is never told eighteen terms stand between her and a sale (walk Z5). */
export function countLineOf(step: FlowStep, pending: readonly string[], sell = false): { kind: 'none' | 'last' | 'many' | 'one'; n: number } {
  const counted = sell ? sellTermsPending(pending) : pending.filter((k) => isPendingTerm(k))
  const n = counted.length
  if (n === 0) return { kind: 'none', n }
  if (n === 1) return { kind: (counted as readonly string[]).includes(step) ? 'last' : 'one', n }
  return { kind: 'many', n }
}

/* ── what a term's screen starts with ─────────────────────────────────────────────────── */

/** The columns a term's screen reads (a structural slice of `CommitmentRow`). */
export type TermSource = {
  currency: string
  provider: string
  committedRate: string | null
  committedRateUnit: string | null
  committedRateCurrency: string | null
  minDrawPerPeriod: string | null
  overageRateBasis: string | null
  terminationFee: string | null
  rollover: string
  trueUpRight: boolean | null
  earlyCancelTerms: string | null
  modelLocked: boolean
  lockedModels: readonly string[]
  exchangeable: boolean
  finalExchangeUsed: boolean
  exchangePolicyCliff: string | null
  economicStructure: string | null
  dedicatedHardware: boolean
  region: string | null
  dataClass: string | null
  scopeChangeable: boolean | null
  portable: boolean | null
  promotional: boolean
}

/** What the inputs of one term post, as strings. */
export type TermPrefill = { value: string; unit: string; currency: string; models: string }

const EMPTY: TermPrefill = { value: '', unit: '', currency: '', models: '' }

/** The column value of a term as `termState` reads it (a `tri` is a boolean or null, a `choice`
 *  its code). */
export function columnOf(c: TermSource, field: PendingTerm): unknown {
  switch (field) {
    case 'committed_rate':
      return c.committedRate
    case 'min_draw_per_period':
      return c.minDrawPerPeriod
    case 'overage_rate_basis':
      return c.overageRateBasis
    case 'termination_fee':
      return c.terminationFee
    case 'rollover':
      return c.rollover
    case 'true_up_right':
      return c.trueUpRight
    case 'early_cancel_terms':
      return c.earlyCancelTerms
    case 'model_locked':
      return c.modelLocked
    case 'exchangeable':
      return c.exchangeable
    case 'final_exchange_used':
      return c.finalExchangeUsed
    case 'exchange_policy_cliff':
      return c.exchangePolicyCliff
    case 'economic_structure':
      return c.economicStructure
    case 'dedicated_hardware':
      return c.dedicatedHardware
    case 'region':
      return c.region
    case 'data_class':
      return c.dataClass
    case 'scope_changeable':
      return c.scopeChangeable
    case 'portable':
      return c.portable
    case 'promotional':
      return c.promotional
  }
}

const yesNo = (v: boolean | null): string => (v === true ? 'yes' : v === false ? 'no' : '')

/** The values a term's inputs start with. A pending term starts empty (see the header), except
 *  a rate's currency, which starts as the commitment's own, and an Azure reservation's exchange
 *  cut-off, which starts at the policy date the hint names (`azureCliff`, 05 §2.1). */
export function termPrefill(c: TermSource, field: PendingTerm, pending: readonly string[], azureCliff: string): TermPrefill {
  const currency = c.currency.trim() === 'TRY' ? 'TRY' : 'USD'
  if (pending.includes(field)) {
    if (field === 'committed_rate') return { ...EMPTY, currency }
    if (field === 'exchange_policy_cliff' && c.provider === 'azure_foundry') return { ...EMPTY, value: azureCliff }
    return EMPTY
  }
  switch (kindOf(field)) {
    case 'rate':
      return { value: c.committedRate ?? '', unit: c.committedRateUnit ?? '', currency: c.committedRateCurrency ?? currency, models: '' }
    case 'models':
      return { ...EMPTY, value: c.modelLocked ? 'yes' : 'no', models: c.lockedModels.join(', ') }
    case 'tri':
    case 'flag':
      return { ...EMPTY, value: yesNo(columnOf(c, field) as boolean | null) }
    default: {
      const v = columnOf(c, field)
      return { ...EMPTY, value: v === null || v === undefined ? '' : String(v) }
    }
  }
}

export type ClausePrefill = { page: string; quote: string; unknown: boolean }

/** Where the Order Form says it, as stored: page and sentence, or marked "doesn't say". */
export function clausePrefill(refs: Readonly<Record<string, ClauseRefLike>> | null | undefined, field: string): ClausePrefill {
  const r = refs?.[field]
  if (!r) return { page: '', quote: '', unknown: false }
  return { page: r.page ? String(r.page) : '', quote: r.quote ?? '', unknown: !!r.unknown && !r.quote }
}

/** A term's state in the "Go to a term" list (domain/register/terms.ts `termState`). */
export function stateOf(c: TermSource, refs: Readonly<Record<string, ClauseRefLike>> | null | undefined, pending: readonly string[], field: PendingTerm): TermState {
  return termState(pending, refs, field, columnOf(c, field))
}
