/* THE TERMS OF A COMMITMENT, AS ONE LIST (B1-C0, 26 Sep 2026; BUILD-SPEC-W3-7 V5, A3 §5.3).

   A commitment has seven BASICS, entered at the first save with the Order Form (name, provider,
   kind, amount and currency, starts, ends), and the TERMS a second person checks against that
   Order Form before the record is verified. Every place that shows, stores or checks a term
   reads it from here, so there is one list and not three:

     · `VERIFIABLE_TERMS` — every row verify mode draws, in three groups: The money, The exits,
       and "Where and how it can be used". It is every clause field the terms record carries
       (`CLAUSE_FIELDS`, lib/actions/register/commitment-core.ts) plus `instrument` (derived
       from the provider, read-only), `region`, `data_class` and `promotional`. The compliance
       terms check (SR2 TCD-2) imports the same list: a term shown for verification that nobody
       can check is the hole this file closes.
     · `PENDING_TERMS` — what can be "Not entered yet" (plan F5): the verifiable terms minus the
       three basics a first save already holds (amount, starts, ends) and the one no person
       enters (instrument). Eighteen keys. The database CHECK on
       `register.commitment.terms_pending` is this list (B1-S N-1; a test holds them equal).
     · `TERM_ORDER` — the order the one-term-per-screen flow walks.
     · `SELL_TERMS` — the two terms a transfer reads (committed rate, model lock): since 9 Oct
       2026 the only "Not entered yet" that stops a sale. The rest wait for nobody but the
       optional verification (`DETAIL_TERMS`, the form's "More details" fold).

   "Not entered yet" is STORED (`terms_pending`), never inferred from a defaulted column: a
   `false` nobody chose cannot say whether a person chose it (A3 W3-D1). "The Order Form doesn't
   say" is a different, entered answer — the clause marked unknown (or the value `unknown` on a
   field whose own values carry it) — and `termState` keeps the two apart.

   Pure: no I/O, no React, no message text. A row carries its message KEY (the full path, as
   lib/nav/tabs.ts does), never a translated label, and copy counts pending terms with `{n}`. */
import { ECONOMIC_STRUCTURE, ROLLOVER_TREATMENT } from '../enums'

/* ── the basics ─────────────────────────────────────────────────────────────────────────── */

/** The seven basics of the first save (A3 W3-D3, "the 7-field save"), in form order. Amount,
 *  starts and ends are also verifiable terms; the others are the record's identity. */
export const BASICS = ['label', 'provider', 'kind', 'amount', 'currency', 'starts_on', 'ends_on'] as const
export type BasicKey = (typeof BASICS)[number]

/* ── the verifiable terms ───────────────────────────────────────────────────────────────── */

/** The three groups verify mode draws, in order (BUILD-SPEC-W3-7 §8.1). */
export const TERM_GROUPS = ['money', 'exits', 'where'] as const
export type TermGroup = (typeof TERM_GROUPS)[number]

/** The message key of each group's heading. */
export const TERM_GROUP_LABEL: Readonly<Record<TermGroup, string>> = {
  money: 'register.verify.money',
  exits: 'register.verify.exits',
  where: 'register.commitment.where',
}

/** How a term is entered — which inputs the term flow draws, and which `TermInput` it saves. */
export type TermKind =
  /** A decimal amount in the commitment's own currency. */
  | 'money'
  /** A calendar date, `YYYY-MM-DD`. */
  | 'date'
  /** A per-unit price: decimal, unit and currency together, or none of them. */
  | 'rate'
  /** One value of a closed list (`TERM_CHOICES`). */
  | 'choice'
  /** Yes, no, or the Order Form does not say. */
  | 'tri'
  /** Yes or no. */
  | 'flag'
  /** Yes or no, and the models it is locked to when yes. */
  | 'models'
  /** Free text. */
  | 'text'
  /** Nobody enters it: it follows the provider (`instrument`). */
  | 'derived'

export type VerifiableTerm = {
  /** The column name, snake_case — the key `clause_refs`, `terms_pending` and the audit meta use. */
  readonly key: string
  readonly group: TermGroup
  readonly kind: TermKind
  /** The full message path of the term's label (namespace included). */
  readonly label: string
  /** True when the term carries a citation into the Order Form — page and sentence, or marked
   *  "the Order Form doesn't say". */
  readonly clause: boolean
}

/** Every term verify mode draws, one `data-verify-row` each, group by group, in reading order.
 *  Labels reuse the form's own (`register.form.field.*`); `instrument` and `economic_structure`
 *  read as plain words ("Capacity type", "How it is paid"). */
export const VERIFIABLE_TERMS = [
  // The money
  { key: 'amount', group: 'money', kind: 'money', label: 'register.form.field.amount', clause: true },
  { key: 'starts_on', group: 'money', kind: 'date', label: 'register.form.field.startsOn', clause: true },
  { key: 'ends_on', group: 'money', kind: 'date', label: 'register.form.field.endsOn', clause: true },
  { key: 'committed_rate', group: 'money', kind: 'rate', label: 'register.form.field.committedRate', clause: true },
  { key: 'min_draw_per_period', group: 'money', kind: 'money', label: 'register.form.field.minDrawPerPeriod', clause: true },
  { key: 'overage_rate_basis', group: 'money', kind: 'choice', label: 'register.form.field.overageRateBasis', clause: true },
  { key: 'termination_fee', group: 'money', kind: 'money', label: 'register.form.field.terminationFee', clause: true },
  // The exits
  { key: 'rollover', group: 'exits', kind: 'choice', label: 'register.form.field.rollover', clause: true },
  { key: 'true_up_right', group: 'exits', kind: 'tri', label: 'register.form.field.trueUpRight', clause: true },
  { key: 'early_cancel_terms', group: 'exits', kind: 'text', label: 'register.form.field.earlyCancelTerms', clause: true },
  { key: 'model_locked', group: 'exits', kind: 'models', label: 'register.form.field.modelLocked', clause: true },
  { key: 'exchangeable', group: 'exits', kind: 'flag', label: 'register.form.field.exchangeable', clause: true },
  { key: 'final_exchange_used', group: 'exits', kind: 'flag', label: 'register.form.field.finalExchangeUsed', clause: true },
  { key: 'exchange_policy_cliff', group: 'exits', kind: 'date', label: 'register.form.field.exchangePolicyCliff', clause: true },
  { key: 'economic_structure', group: 'exits', kind: 'choice', label: 'register.terms.structure', clause: true },
  { key: 'dedicated_hardware', group: 'exits', kind: 'flag', label: 'register.form.field.dedicatedHardware', clause: true },
  // Where and how it can be used
  { key: 'instrument', group: 'where', kind: 'derived', label: 'register.terms.instrument', clause: false },
  { key: 'region', group: 'where', kind: 'text', label: 'register.form.field.region', clause: true },
  { key: 'data_class', group: 'where', kind: 'text', label: 'register.form.field.dataClass', clause: true },
  { key: 'scope_changeable', group: 'where', kind: 'tri', label: 'register.form.field.scopeChangeable', clause: true },
  { key: 'portable', group: 'where', kind: 'tri', label: 'register.form.field.portable', clause: true },
  { key: 'promotional', group: 'where', kind: 'flag', label: 'register.form.field.promotional', clause: false },
] as const satisfies readonly VerifiableTerm[]

export type TermKey = (typeof VERIFIABLE_TERMS)[number]['key']

/** Keys of the terms in `VERIFIABLE_TERMS`, in the same order. */
export const VERIFIABLE_KEYS: readonly TermKey[] = VERIFIABLE_TERMS.map((t) => t.key)

/** One term's row, or undefined for a key that is not a term. */
export function termOf(key: string): VerifiableTerm | undefined {
  return VERIFIABLE_TERMS.find((t) => t.key === key)
}

/** The rows of one group, in order. */
export function termsIn(group: TermGroup): readonly VerifiableTerm[] {
  return VERIFIABLE_TERMS.filter((t) => t.group === group)
}

/** Terms that carry a citation into the Order Form. */
export const CITABLE_TERMS: readonly TermKey[] = VERIFIABLE_TERMS.filter((t) => t.clause).map((t) => t.key)

/* ── what can be pending ────────────────────────────────────────────────────────────────── */

/** Verifiable terms the first save always holds (they are basics) or nobody enters. */
const NEVER_PENDING: ReadonlySet<string> = new Set(['amount', 'starts_on', 'ends_on', 'instrument'])

/** Every term that can be "Not entered yet", in verify order — `VERIFIABLE_TERMS` minus
 *  amount, starts, ends and instrument (V5). The DB CHECK list (B1-S N-1) is exactly this. */
export const PENDING_TERMS = VERIFIABLE_KEYS.filter((k) => !NEVER_PENDING.has(k)) as readonly PendingTerm[]
export type PendingTerm = Exclude<TermKey, 'amount' | 'starts_on' | 'ends_on' | 'instrument'>

export function isPendingTerm(v: unknown): v is PendingTerm {
  return typeof v === 'string' && (PENDING_TERMS as readonly string[]).includes(v)
}

/* ── what a transfer reads (Round 3 · Stage 4, founder 9 Oct 2026) ──────────────────────────
   "Every paperwork step goes." Selling no longer waits for every term, nor for the second
   person: a transfer reads exactly two terms of the record, and these are the only terms that
   block a sale (`lib/actions/market-seller/rules.ts` `commitmentRefusal`, `terms_not_entered`):
     · `committed_rate` — the corridor's committed side, the seller's fee base and the all-in
       price the buyer is shown (20 §5, §6);
     · `model_locked`   — what the buyer actually gets to run.
   Region and data class come from the instrument rule the listing is filed under, and how the
   capacity is paid for from the commitment's kind (`sellStructureOf`). Every other term stays
   in the record and in verification (`PENDING_TERMS`, 0206 still refuses `verified` while any
   is pending); it is an optional "More details" fold on the commitment form, never a gate. */

/** The only terms a transfer reads — the only "Not entered yet" that stops a sale. */
export const SELL_TERMS = ['committed_rate', 'model_locked'] as const satisfies readonly PendingTerm[]
export type SellTerm = (typeof SELL_TERMS)[number]

/** The sell terms still "Not entered yet", in `SELL_TERMS` order. */
export function sellTermsPending(pending: readonly string[] | null | undefined): SellTerm[] {
  return SELL_TERMS.filter((k) => (pending ?? []).includes(k))
}

/** The terms of the "More details" fold: every pending-able term but the sell terms, in flow
 *  order. Optional — nothing waits on them but verification. */
export const DETAIL_TERMS: readonly PendingTerm[] = PENDING_TERMS.filter((k) => !(SELL_TERMS as readonly string[]).includes(k))

/** The flow's order: one term per screen, "Save and next" (A3 W3-D4). The two terms a transfer
 *  reads come FIRST (`SELL_TERMS`, the transfer walk Z5–Z7, 10 Oct 2026: after the committed rate
 *  the seller met "Minimum draw per period", and the model lock was the 8th of 18), then every
 *  other term in verify order (`DETAIL_TERMS`). Verify mode keeps `VERIFIABLE_TERMS`' order. */
export const TERM_ORDER: readonly PendingTerm[] = [...SELL_TERMS, ...DETAIL_TERMS]

/** What a first save leaves pending: every pending-able term (A3 §5.4 `saveBasicsIn`). */
export function pendingAfterBasics(): PendingTerm[] {
  return [...PENDING_TERMS]
}

/* ── one term's state ───────────────────────────────────────────────────────────────────── */

/** A clause reference as `clause_refs` stores it (lib/actions/register/commitment-core.ts). */
export type ClauseRefLike = { page?: number | null; quote?: string | null; unknown?: boolean | null } | null | undefined

/**
 *  · `pending`  — "Not entered yet": still in `terms_pending`;
 *  · `silent`   — entered as "The Order Form doesn't say": the clause marked unknown with no
 *                 quote, or a `tri`/`choice` value that is itself the unknown answer;
 *  · `uncited`  — entered, but no page or sentence names where ("No citation");
 *  · `entered`  — entered, and cited (or a term that carries no citation). */
export type TermState = 'entered' | 'pending' | 'silent' | 'uncited'

/** A term value that is itself "the Order Form doesn't say": a `tri` left unknown (null), or
 *  the `unknown` value of a list that carries one (rollover, overage rate basis). */
function isSilentValue(term: VerifiableTerm, value: unknown): boolean {
  if (term.kind === 'tri') return value === null
  if (term.kind === 'choice') return value === 'unknown'
  return false
}

/** The state one term shows. `value` is the column's value when the caller has it; without it a
 *  `tri` or `choice` term is judged by its clause alone. A key that is not a term is `entered`. */
export function termState(
  pending: readonly string[],
  clauseRefs: Readonly<Record<string, ClauseRefLike>> | null | undefined,
  field: string,
  value?: unknown,
): TermState {
  if (pending.includes(field)) return 'pending'
  const term = termOf(field)
  if (!term) return 'entered'
  const ref = clauseRefs?.[field]
  const quoted = !!ref && typeof ref.quote === 'string' && ref.quote.trim() !== ''
  if (!quoted && ref?.unknown) return 'silent'
  if (value !== undefined && isSilentValue(term, value)) return 'silent'
  if (!term.clause || quoted) return 'entered'
  return 'uncited'
}

/** The first term still pending, in flow order, or null when every term is entered. */
export function firstPending(pending: readonly string[]): PendingTerm | null {
  return TERM_ORDER.find((k) => pending.includes(k)) ?? null
}

/** Where "Save and next" (or "Skip for now") goes from `field`:
 *  · `finish` — the next term AFTER this one that is still pending, else null (back to the
 *    record). Never wraps: a skipped term is left for the record's "Finish the terms".
 *  · `edit`   — the next term after this one, whatever its state, else null. From `basics`,
 *    the first term.
 *  `pending` is the list as it stands AFTER the save. */
export function nextTerm(field: PendingTerm | 'basics', pending: readonly string[], mode: 'finish' | 'edit'): PendingTerm | null {
  const at = field === 'basics' ? -1 : TERM_ORDER.indexOf(field)
  const after = TERM_ORDER.slice(at + 1)
  if (mode === 'edit') return after[0] ?? null
  return after.find((k) => pending.includes(k)) ?? null
}

/* ── the values each kind saves (B1-S's `saveCommitmentTermAction` imports these) ────────── */

/** The closed lists a `choice` term offers, in display order. */
export const TERM_CHOICES = {
  rollover: ROLLOVER_TREATMENT,
  overage_rate_basis: ['list', 'contracted', 'unknown'],
  economic_structure: ECONOMIC_STRUCTURE,
} as const satisfies Readonly<Record<string, readonly string[]>>
export type ChoiceTerm = keyof typeof TERM_CHOICES

/** A clause as the flow submits it with a term: where the Order Form says it, or that it does not. */
export type TermClauseInput = { page: number | null; quote: string | null; unknown: boolean }

/** One term's value, by kind. Decimals are strings (rule 3: money is never a JS number). */
export type TermValueByKind = {
  money: { value: string | null }
  date: { value: string | null }
  rate: { value: string | null; unit: string | null; currency: 'USD' | 'TRY' | null }
  choice: { value: string | null }
  tri: { value: boolean | null }
  flag: { value: boolean }
  models: { value: boolean; models: readonly string[] }
  text: { value: string | null }
}

/** Kinds a person enters (every kind but `derived`). */
export type EnteredKind = keyof TermValueByKind

/** The kind of each pending term, as a type: `TermKindOf<'rollover'>` is `'choice'`. */
export type TermKindOf<K extends TermKey> = Extract<(typeof VERIFIABLE_TERMS)[number], { key: K }>['kind']

/** What saving one term takes: its key, its value by its kind, and its clause when it has one. */
export type TermInput = {
  [K in PendingTerm]: { field: K; clause?: TermClauseInput } & TermValueByKind[Extract<TermKindOf<K>, EnteredKind>]
}[PendingTerm]
