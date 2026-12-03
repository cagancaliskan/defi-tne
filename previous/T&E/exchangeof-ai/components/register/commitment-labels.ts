/* Server-side builders for the commitment form and the term flow (W3-L3, 26 Sep 2026;
   w3-register.md §4.4–§4.5): the option lists and the first values of the seven basics, and the
   option list of one term. Codes are the values — what the form posts, the action validates and
   the record stores; the label is the word (rule 10: codes are never translated, and never the
   first thing a reader meets).

   AN OPTION SHOWS ITS WORD ONLY (Wave 1 quiet pass, 24 Sep 2026): a provider's name
   (`common.provider.*`), a kind's gloss (`register.enum.kind.*`), a region's and a data class's
   name (`common.region.*`, `common.dataClass.*`), a unit's words (`register.form.unit.*`) — the
   code only where no word exists yet, so a value loaded some other way still shows.

   `FORM_FIELDS` stays: components/register/revision-diff.tsx names a revision's changed fields
   with it. */
import { PROVIDER_COMMITMENT_KINDS } from '@/domain/register/provider-ref'
import { COMMITMENT_KIND, PROVIDER_KIND } from '@/domain/enums'
import { DETAIL_TERMS, SELL_TERMS, TERM_CHOICES, termOf, type PendingTerm } from '@/domain/register/terms'
import { routes } from '@/lib/routes'
import type { CommitmentRow, StepChangeRow } from '@/lib/queries/register/commitments'
import { dataClassLabel, providerLabel, regionLabel } from '@/lib/ui/labels'
import type { BasicsLabels } from './commitment-basics'
import type { BannerLabels } from './form'
import type { OrderFormDropLabels } from './order-form-drop'
import type { CiteLabels } from './term-cite'
import type { TermStepLabels } from './term-step'
import { RATE_UNITS, stateOf } from './term-fields'

type T = (key: string, values?: Record<string, string>) => string
/** The `register` translator with its raw read — a template a component fills itself reaches it
 *  unformatted (tests/perimeter/raw-placeholder-labels.test.ts). */
type Tr = T & { raw: (key: string) => unknown }
/** The ROOT translator (`getTranslations()` with no namespace): the names are full paths. */
type Root = { (key: string): string; has: (key: string) => boolean; raw: (key: string) => unknown }

export type Option = { value: string; label: string }

/** Every field of the terms record, camelCase — the revision diff's labels. */
export const FORM_FIELDS = [
  'label', 'provider', 'providerAccountId', 'kind', 'parentCommitmentId', 'amount', 'currency', 'startsOn', 'endsOn', 'rollover',
  'minDrawPerPeriod', 'overageRateBasis', 'trueUpRight', 'terminationFee', 'earlyCancelTerms', 'modelLocked', 'lockedModels',
  'exchangeable', 'finalExchangeUsed', 'exchangePolicyCliff', 'scopeChangeable', 'portable', 'dedicatedHardware', 'promotional',
  'committedRate', 'committedRateUnit', 'committedRateCurrency', 'economicStructure', 'instrument', 'region', 'dataClass',
  'orderForm', 'stepChanges',
] as const

/** A gloss is written lower case to sit inside a sentence; alone in a select it takes a
 *  capital, the way every other option does (sentence case, DESIGN-DIRECTION §2.1). No gloss
 *  in either locale starts with i or ı today; one that does needs the Turkish capital (İ),
 *  which a locale-free `toUpperCase` would get wrong — write that gloss capitalised instead. */
export function sentence(s: string): string {
  return s.length ? s[0]!.toUpperCase() + s.slice(1) : s
}

/* ── the seven basics ──────────────────────────────────────────────────────────────────── */

export function providerOptions(root: unknown): Option[] {
  return PROVIDER_KIND.map((p) => ({ value: p, label: providerLabel(root, p) }))
}

/** `t` is the `register` translator. */
export function kindOptions(t: T): Option[] {
  return COMMITMENT_KIND.map((k) => ({ value: k, label: sentence(t(`enum.kind.${k}`)) }))
}

/** The Source account and Part of selects of the basics' Other details (Edit only): the live
 *  sources, and the umbrellas this one may sit under — plus whatever the commitment already names,
 *  so a save that did not open the fold keeps it. No blank option: the stock Select holds no empty
 *  value, and nothing chosen posts '' (none), which is what a blank meant. */
export function detailOptions(
  root: unknown,
  sources: { id: string; provider: string; displayName: string; revokedAt: string | null }[],
  commitments: CommitmentRow[],
  self: CommitmentRow,
): { accounts: Option[]; parents: Option[] } {
  return {
    accounts: sources
      .filter((s) => !s.revokedAt || s.id === self.providerAccountId)
      .map((s) => ({ value: s.id, label: `${providerLabel(root, s.provider)} · ${s.displayName}` })),
    parents: commitments
      .filter((c) => c.id !== self.id && (!c.parentCommitmentId || c.id === self.parentCommitmentId))
      .map((c) => ({ value: c.id, label: c.label })),
  }
}

export type ClauseDefault = { page: string; quote: string; unknown: boolean }

export type BasicsDefaults = {
  /** Set when the basics of an existing commitment are edited. */
  id?: string
  /** The version the screen read (the save is refused `commitment_changed` otherwise). */
  version?: number
  label: string
  provider: string
  kind: string
  amount: string
  currency: 'USD' | 'TRY'
  startsOn: string
  endsOn: string
  /** Where the Order Form states the amount, the start and the end (16 §4.4). */
  clauses: Record<'amount' | 'starts_on' | 'ends_on', ClauseDefault>
  providerAccountId: string
  parentCommitmentId: string
  /** One announced change per line, `YYYY-MM-DD factor note`. */
  stepChanges: string
  /** 0213: the provider's own id for the commitment and its kind ('' when none). */
  providerCommitmentRef: string
  providerCommitmentKind: string
}

const NO_CLAUSE: ClauseDefault = { page: '', quote: '', unknown: false }

function clauseOf(row: CommitmentRow, field: string): ClauseDefault {
  const r = row.clauseRefs[field] as { page?: number | null; quote?: string | null; unknown?: boolean } | undefined
  if (!r) return NO_CLAUSE
  return { page: r.page ? String(r.page) : '', quote: r.quote ?? '', unknown: !!r.unknown && !r.quote }
}

/** A new commitment starts blank on the first provider's name list and the first kind — the
 *  reader chooses both; nothing is pre-chosen for them but the currency. */
export function basicsDefaults(row: CommitmentRow | null, steps: StepChangeRow[] = []): BasicsDefaults {
  if (!row) {
    return {
      label: '', provider: '', kind: '', amount: '', currency: 'USD', startsOn: '', endsOn: '',
      clauses: { amount: NO_CLAUSE, starts_on: NO_CLAUSE, ends_on: NO_CLAUSE },
      providerAccountId: '', parentCommitmentId: '', stepChanges: '', providerCommitmentRef: '', providerCommitmentKind: '',
    }
  }
  return {
    id: row.id,
    version: row.version,
    label: row.label,
    provider: row.provider,
    kind: row.kind,
    amount: row.amount ?? '',
    currency: row.currency.trim() === 'TRY' ? 'TRY' : 'USD',
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    clauses: { amount: clauseOf(row, 'amount'), starts_on: clauseOf(row, 'starts_on'), ends_on: clauseOf(row, 'ends_on') },
    providerAccountId: row.providerAccountId ?? '',
    parentCommitmentId: row.parentCommitmentId ?? '',
    stepChanges: steps.map((s) => `${s.effectiveOn} ${s.factor ?? ''} ${s.note ?? ''}`.trim()).join('\n'),
    providerCommitmentRef: row.providerCommitmentRef ?? '',
    providerCommitmentKind: row.providerCommitmentKind ?? '',
  }
}

/* ── one term ──────────────────────────────────────────────────────────────────────────── */

/** The glosses of a choice term (`register.enum.*`), keyed by the list's name in messages. */
const CHOICE_GLOSS: Readonly<Record<keyof typeof TERM_CHOICES, string>> = {
  rollover: 'enum.rollover',
  overage_rate_basis: 'enum.overage',
  economic_structure: 'enum.structure',
}

/** A stored value the list does not name keeps its place, shown as itself. */
function keeping(options: Option[], current: string): Option[] {
  return current && !options.some((o) => o.value === current) ? [...options, { value: current, label: current }] : options
}

function keysOf(root: Root, key: string): string[] {
  const node = root.raw(key)
  return node && typeof node === 'object' ? Object.keys(node as Record<string, unknown>) : []
}

/** The options of a term chosen from a list — the three enum terms, and a region and a data
 *  class by their names (A3 §4.5) — or null for a term entered some other way. `t` is the
 *  `register` translator, `root` the root one. */
export function termOptions(field: PendingTerm, t: T, root: unknown, current: string): Option[] | null {
  const r = root as Root
  if (field === 'rollover' || field === 'overage_rate_basis' || field === 'economic_structure') {
    const gloss = CHOICE_GLOSS[field]
    return keeping(TERM_CHOICES[field].map((code) => ({ value: code, label: sentence(t(`${gloss}.${code}`)) })), current)
  }
  if (field === 'region') return keeping(keysOf(r, 'common.region').map((code) => ({ value: code, label: regionLabel(root, code) })), current)
  if (field === 'data_class') return keeping(keysOf(r, 'common.dataClass').map((code) => ({ value: code, label: dataClassLabel(root, code) })), current)
  return null
}

/** A committed rate's unit, by its words; a unit entered some other way keeps its place. */
export function unitOptions(root: unknown, current: string): Option[] {
  const r = root as Root
  return keeping(RATE_UNITS.map((u) => ({ value: u.code, label: r(u.key) })), current)
}

/** The two currencies a commitment is entered in (ISO codes: identical in both locales). */
export const CURRENCY_OPTIONS: readonly Option[] = [
  { value: 'USD', label: 'USD' },
  { value: 'TRY', label: 'TRY' },
]

/* ── the labels the three client parts take (built once per request, on the server) ─────── */

export function citeLabels(t: Tr): CiteLabels {
  return {
    trigger: t('form.cite.trigger'),
    page: t('form.cite.page'),
    pageShort: t.raw('form.cite.pageShort') as string,
    sentence: t('form.cite.sentence'),
    silent: t('form.cite.silent'),
    silentShort: t('form.cite.silentShort'),
    done: t('form.cite.done'),
    required: t('form.cite.required'),
  }
}

/** `size` is the upload cap in words ("25 MB"), formatted by the page through lib/fmt. `root`
 *  reads `common.*`. */
export function dropLabels(t: Tr, root: unknown, size: string): OrderFormDropLabels {
  const r = root as Root
  return {
    prompt: t('form.drop.prompt'),
    choose: t('form.drop.choose'),
    limits: t('form.drop.limits', { size }),
    storing: t('form.drop.storing'),
    stored: t.raw('form.drop.stored') as string,
    storedName: t('form.field.orderForm'),
    replace: t('form.drop.replace'),
    upload: t('csv.upload'),
    details: r('common.details'),
    fingerprint: r('common.fingerprint'),
    refusals: {
      order_form_not_pdf: t('refusals.order_form_not_pdf'),
      order_form_too_large: t('refusals.order_form_too_large', { size }),
      permission_denied: t('refusals.permission_denied'),
      impersonation_refused: t('refusals.impersonation_refused'),
      not_signed_in: t('results.not_signed_in'),
    },
    fallback: t('results.fallback'),
  }
}

/** The basics' labels. `submit` is the page's: "Save commitment" on New, "Save and next" or
 *  "Save" as the flow's first step. `withDetails` adds Edit's closed fold. */
export function basicsLabels(t: Tr, banner: BannerLabels, submit: string, withDetails: boolean): BasicsLabels {
  return {
    field: {
      label: t('form.field.label'),
      provider: t('form.field.provider'),
      kind: t('form.field.kind'),
      amount: t('form.field.amount'),
      currency: t('form.field.currency'),
      startsOn: t('form.field.startsOn'),
      endsOn: t('form.field.endsOn'),
    },
    providerPick: t('connect.pick'),
    kindPick: '—',
    datePick: t('form.date.pick'),
    submit,
    working: t('common.working'),
    cancel: t('form.cancel'),
    details: withDetails
      ? {
          summary: t('commitment.fold.details'),
          providerAccountId: t('form.field.providerAccountId'),
          parentCommitmentId: t('form.field.parentCommitmentId'),
          stepChanges: t('form.field.stepChanges'),
          stepChangesHint: t('form.hint.stepChanges'),
          // 0213 (the SEAMS lane, item 15): the provider's own id and its kind.
          providerCommitmentRef: t('form.field.providerCommitmentRef'),
          providerCommitmentRefHint: t('form.hint.providerCommitmentRef'),
          providerCommitmentRefInvalid: t('form.invalid.providerCommitmentRef'),
          providerCommitmentKindInvalid: t('form.invalid.providerCommitmentKind'),
          providerCommitmentKind: t('form.field.providerCommitmentKind'),
          providerCommitmentKinds: PROVIDER_COMMITMENT_KINDS.map((k) => ({ value: k, label: t(`enum.providerCommitmentKind.${k}`) })),
        }
      : undefined,
    termInvalid: t('refusals.term_invalid'),
    banner,
  }
}

/** One term's screen. `root` reads the unit label (`market-seller.listings.col.unit` until the
 *  register has its own, hand-off) — the rest is the `register` namespace. */
export function termStepLabels(t: Tr, root: unknown, banner: BannerLabels, reopen: boolean): TermStepLabels {
  const r = root as Root
  return {
    yes: t('form.tri.yes'),
    no: t('form.tri.no'),
    currency: t('form.field.committedRateCurrency'),
    unit: r('market-seller.listings.col.unit'),
    models: t('form.field.lockedModels'),
    notEntered: t('terms.notEntered'),
    where: { ...citeLabels(t), heading: t('form.whereSays') },
    saveNext: t('form.saveNext'),
    saveLast: t('form.saveLast'),
    skip: t('form.skip'),
    working: t('common.working'),
    reopen: reopen ? t('form.reopenNotice') : undefined,
    banner,
  }
}

/* ── the "More details" fold (Round 3 · Stage 4, plan 3a) ──────────────────────────────── */

/** One term in the fold: its label, its state in words (null when entered), whether a transfer
 *  reads it, and — on an existing commitment — the screen that enters it. */
export type MoreDetailRow = { key: PendingTerm; label: string; state: string | null; sell: boolean; href?: string }

export type MoreDetails = {
  summary: string
  /** Muted words beside the summary: how many are not entered yet (or nothing). */
  hint?: string
  /** New only: they are entered after the save, one per screen. */
  note?: string
  neededToSell: string
  rows: MoreDetailRow[]
}

/** The fold's contents. `t` is the `register` translator, `root` the root one; `n` formats a count
 *  (lib/fmt `count`, passed by the page). Without `record` (New) every term is "Not entered yet"
 *  and none is a link; with it (Edit) each term carries its state and opens its own screen. The
 *  two a transfer reads come first. */
export function moreDetails(t: T, root: unknown, n: (v: number) => string, record?: { row: CommitmentRow; pending: readonly string[] }): MoreDetails {
  const r = root as Root
  const notEntered = t('terms.notEntered')
  const silent = t('form.cite.silentShort')
  const keys: PendingTerm[] = [...SELL_TERMS, ...DETAIL_TERMS]
  const rows = keys.map((key): MoreDetailRow => {
    const label = r(termOf(key)?.label ?? key)
    const sell = (SELL_TERMS as readonly string[]).includes(key)
    if (!record) return { key, label, state: notEntered, sell }
    const st = stateOf(record.row, record.row.clauseRefs, record.pending, key)
    return { key, label, state: st === 'pending' ? notEntered : st === 'silent' ? silent : null, sell, href: routes.register.commitmentTerm(record.row.id, key) }
  })
  const left = rows.filter((x) => x.state === notEntered).length
  return {
    summary: t('form.more.summary'),
    hint: left > 0 ? t('form.more.hint', { n: n(left) }) : undefined,
    note: record ? undefined : t('form.more.note'),
    neededToSell: t('form.more.neededToSell'),
    rows,
  }
}
