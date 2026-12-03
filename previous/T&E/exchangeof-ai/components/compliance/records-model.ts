/* Compliance › Records and Compliance › Members — the pure half (Wave 6, W6-L2, 26 Sep 2026;
   w6-staff-merges.md §6.6, §6.7; BUILD-SPEC-W3-7 V11, V12, V15).

   Everything here is data in, data out: no database, no translation, no React. The pages and the
   Records CSV handler read through the compliance reads and hand the rows here, so the page and
   its download can never disagree about a row, and the tests can hold every rule without a
   server.

     · RECORDS' URL. `?view=` is one of the six views of `TABS['compliance.records']`; an unknown
       value is no value (the first view the seat may read, never a 404). `?sheet=` is one of the
       three sheets Records hosts: `rule-change` (the tuning form), and the two halt sheets V12
       moves here from /compliance/halts. The GATE is asked about the page WITH the view and the
       sheet the URL names (`recordsGateHref`), because a view and a sheet carry their own read
       rule (`QUERY_READ`, lib/auth/page-read.ts) and the gate only applies it to the href it is
       given (the W6-C0 hand-off). The frame keeps the bare path, so the rail stays lit.
     · WORDS FOR CODES. A decided row's outcome is its table's own code (`approved`, `cleared`,
       `false_positive` …); `outcomeWord` names its word, per kind, or null where the table holds
       the analyst's own text (an unusual-activity disposition). A limit's scope is a code too
       (`limitRows`), and its subject a reference the page names by organisation.
     · THE CSV is the machine form of one view: snake_case keys, codes as codes, the stored values
       at full precision, identical in both locales (CLAUDE.md rule 10). A halt the seat may not
       see in full (`HaltRow.seen === false`) exports its scope and times, and nulls for the rest —
       exactly what the page draws. */
import { Decimal } from '@/domain/decimal'
import { csvEscape } from '@/lib/fmt/fmt-v0'
import { TABS } from '@/lib/nav/tabs'
import type { AppealRow } from '@/lib/queries/compliance/appeals'
import type { CardCapRow, ConcentrationRow } from '@/lib/queries/compliance/concentration'
import type { HaltRow } from '@/lib/queries/compliance/halts'
import type { LadderEventRow } from '@/lib/queries/compliance/ladder'
import type { DecisionKind, DecisionRow } from '@/lib/queries/compliance/records'
import type { DeltaRunSummary } from '@/lib/queries/compliance/sanctions'
import type { TmTuningRow } from '@/lib/queries/compliance/tm'
import { routes, withQuery } from '@/lib/routes'

type Sp = Record<string, string | string[] | undefined>

const one = (v: string | string[] | undefined): string | null => (typeof v === 'string' && v !== '' ? v : null)

// ── Records' URL ──────────────────────────────────────────────────────────────────────────

export const RECORDS_VIEWS = ['screening', 'decisions', 'penalties', 'halts', 'limits', 'rules'] as const
export type RecordsView = (typeof RECORDS_VIEWS)[number]

/** The sheets Records hosts: the tuning form, and the two halt sheets (V12). */
export const RECORDS_SHEETS = ['rule-change', 'halt-new', 'halt'] as const
export type RecordsSheet = (typeof RECORDS_SHEETS)[number]

/** True for one of Records' six views (`TABS['compliance.records']`). */
export const isRecordsView = (v: string | null | undefined): v is RecordsView => typeof v === 'string' && (TABS['compliance.records'].values as readonly string[]).includes(v)
const isSheet = (v: string | null): v is RecordsSheet => v !== null && (RECORDS_SHEETS as readonly string[]).includes(v)

/** What the URL asks of Records: a known view and a known sheet, each or null. */
export function recordsAsk(sp: Sp): { view: RecordsView | null; sheet: RecordsSheet | null } {
  const view = one(sp.view)
  const sheet = one(sp.sheet)
  return { view: isRecordsView(view) ? view : null, sheet: isSheet(sheet) ? sheet : null }
}

/** The href the gate is asked about: the page, and the view and the sheet the URL names. */
export function recordsGateHref(ask: { view: RecordsView | null; sheet: RecordsSheet | null }): string {
  return withQuery(routes.compliance.records, { view: ask.view, sheet: ask.sheet })
}

/** One view's own address. The view the page opens on without a `?view=` is the bare path. */
export function recordsViewHref(view: RecordsView, opensOn: RecordsView | null): string {
  return view === opensOn ? routes.compliance.records : withQuery(routes.compliance.records, { view })
}

/** Records' tuning form over the Rule changes view. Records' own sheet: no builder in lib/routes.ts
 *  names it, because no other page links to it. */
export function ruleChangeHref(): string {
  return withQuery(routes.compliance.records, { view: 'rules', sheet: 'rule-change' })
}

/** An examiner view draws 32px rows past twenty-five (A6 §6.7). */
export function examinerDensity(rows: number): 'compact' | undefined {
  return rows > 25 ? 'compact' : undefined
}

// ── Decisions: the outcome's word ─────────────────────────────────────────────────────────

/** The words an outcome is said in (`compliance.records.outcome.*`). */
export const OUTCOME_WORDS = ['approved', 'declined', 'cleared', 'refused', 'confirmed', 'notMatch', 'released', 'rejected', 'upheld', 'overturned', 'verified', 'returned'] as const
export type OutcomeWord = (typeof OUTCOME_WORDS)[number]

/** Each case table's outcome codes, and the word each is said in. An unusual-activity alert's
 *  disposition is the analyst's own sentence, and an old name match's may be too: no word. */
const OUTCOME_OF: Readonly<Record<DecisionKind, Readonly<Record<string, OutcomeWord>>>> = {
  waitlist: { approved: 'approved', rejected: 'declined' },
  kyb: { cleared: 'cleared', failed: 'refused' },
  sanctions: { confirmed: 'confirmed', false_positive: 'notMatch' },
  holds: { approved: 'released', rejected: 'rejected' },
  provenance: { cleared: 'cleared', rejected: 'rejected' },
  tm: {},
  appeals: { upheld: 'upheld', overturned: 'overturned' },
  terms: { verified: 'verified', returned: 'returned' },
}

/** The word a decided row's outcome is said in, or null when the row holds free text. */
export function outcomeWord(kind: DecisionKind, outcome: string): OutcomeWord | null {
  return Object.hasOwn(OUTCOME_OF[kind], outcome) ? OUTCOME_OF[kind][outcome] : null
}

// ── Penalties and appeals ─────────────────────────────────────────────────────────────────

export type AppealState = 'open' | 'upheld' | 'overturned'

/** The latest appeal filed against each sanction event, as its state. */
export function appealStates(rows: readonly Pick<AppealRow, 'sanctionEventId' | 'decision' | 'filedAt'>[]): Map<string, AppealState> {
  const latest = new Map<string, Pick<AppealRow, 'decision' | 'filedAt'>>()
  for (const a of rows) {
    const had = latest.get(a.sanctionEventId)
    if (!had || had.filedAt < a.filedAt) latest.set(a.sanctionEventId, a)
  }
  return new Map([...latest].map(([id, a]): [string, AppealState] => [id, a.decision ?? 'open']))
}

// ── Limits ────────────────────────────────────────────────────────────────────────────────

/** One measured limit: a concentration share against its cap, or a buyer's card use this month
 *  against the monthly card cap. */
export type LimitRow = {
  key: string
  /** The snapshot's scope code (`buyer_instrument_quarter`, `pair`), or `card`. */
  limit: string
  /** The stored subject reference (`<tenant>:<instrument>`, `<tenant>:<tenant>`, `tenant:<id>`). */
  subjectRef: string
  /** The organisations the subject names, in its order; the page names them. */
  tenants: string[]
  /** The capacity type a buyer's share is measured in, or null. */
  instrument: string | null
  /** `share` and `cap` as stored: fractions for a share (0.4600 of 0.4000), USD for the card cap. */
  unit: 'fraction' | 'USD'
  share: string
  cap: string
  breached: boolean
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** The concentration snapshot's rows (as the read orders them: breached first), then every buyer's
 *  card use this month — zeros included (an examiner view hides nothing because it is zero). */
export function limitRows(snapshot: readonly ConcentrationRow[], cards: readonly CardCapRow[]): LimitRow[] {
  const shares: LimitRow[] = snapshot.map((r) => {
    const parts = r.subjectRef.split(':')
    const tenants = parts.filter((p) => UUID.test(p))
    const instrument = r.scope === 'buyer_instrument_quarter' && parts.length === 2 && !UUID.test(parts[1]) ? parts[1] : null
    return { key: r.id, limit: r.scope, subjectRef: r.subjectRef, tenants, instrument, unit: 'fraction', share: r.share, cap: r.cap, breached: r.breached }
  })
  const card: LimitRow[] = cards.map((c) => ({
    key: `card:${c.tenantId}`,
    limit: 'card',
    subjectRef: `tenant:${c.tenantId}`,
    tenants: [c.tenantId],
    instrument: null,
    unit: 'USD',
    share: c.monthToDateUsd,
    cap: c.capUsd,
    breached: new Decimal(c.monthToDateUsd).gte(new Decimal(c.capUsd)),
  }))
  return [...shares, ...card]
}

/** A fraction as the percent a page prints (0.46 → "46"): Decimal, never a float. */
export function percentOf(fraction: string): string {
  return new Decimal(fraction).times(100).toString()
}

// ── Rule changes ──────────────────────────────────────────────────────────────────────────

/** A tuning value as stored: the officer's prose (`{ "note": … }`, what the form stores for text
 *  that is not JSON) is said as written; a threshold object is printed verbatim, as its JSON. */
export function tuningValue(json: string): { text: string; verbatim: boolean } {
  try {
    const v: unknown = JSON.parse(json)
    if (typeof v === 'string') return { text: v, verbatim: false }
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      const keys = Object.keys(v)
      const note = (v as { note?: unknown }).note
      if (keys.length === 1 && typeof note === 'string') return { text: note, verbatim: false }
    }
    return { text: JSON.stringify(v), verbatim: true }
  } catch {
    return { text: json, verbatim: true }
  }
}

// ── The CSV: one view, the machine form ───────────────────────────────────────────────────

export type CsvTable = { header: readonly string[]; rows: readonly (readonly (string | null)[])[] }

/** RFC 4180 lines, every cell through fmt-v0's `csvEscape` (which also defuses a formula lead). */
export function csvText(t: CsvTable): string {
  return [t.header.map((h) => csvEscape(h)).join(','), ...t.rows.map((r) => r.map((c) => csvEscape(c)).join(','))].join('\n') + '\n'
}

const yn = (b: boolean): string => (b ? 'true' : 'false')

export function screeningCsv(runs: readonly DeltaRunSummary[]): CsvTable {
  return {
    header: ['run_at', 'screened', 'hits', 'near_misses'],
    rows: runs.map((r) => [r.runAt, String(r.screened), String(r.hits), String(r.nearMisses)]),
  }
}

export function decisionsCsv(rows: readonly DecisionRow[]): CsvTable {
  return {
    header: ['decided_at', 'kind', 'record_id', 'tenant_id', 'member', 'outcome', 'decided_by'],
    rows: rows.map((d) => [d.at, d.kind, d.id, d.tenantId, d.subject, d.outcome, d.byName]),
  }
}

export function penaltiesCsv(events: readonly LadderEventRow[], appeals: ReadonlyMap<string, AppealState>): CsvTable {
  return {
    header: ['at', 'sanction_event_id', 'tenant_id', 'member', 'step', 'public', 'lifted_at', 'appeal'],
    rows: events.map((e) => [e.at, e.id, e.tenantId, e.tenantName, e.step, yn(e.public), e.liftedAt, appeals.get(e.id) ?? null]),
  }
}

export function haltsCsv(rows: readonly HaltRow[]): CsvTable {
  return {
    header: ['halt_id', 'scope', 'in_force', 'halted_at', 'restored_at', 'scope_ref', 'halted_by', 'trigger'],
    rows: rows.map((h) => [
      h.id,
      h.scope,
      yn(h.restoredAt === null),
      h.haltedAt,
      h.restoredAt,
      h.seen ? (h.scopeRef ?? null) : null,
      h.seen ? (h.haltedByName ?? null) : null,
      h.seen ? (h.trigger ?? null) : null,
    ]),
  }
}

export function limitsCsv(rows: readonly LimitRow[], asOf: string | null): CsvTable {
  return {
    header: ['as_of', 'limit', 'subject_ref', 'share', 'cap', 'unit', 'breached'],
    rows: rows.map((r) => [r.limit === 'card' ? null : asOf, r.limit, r.subjectRef, r.share, r.cap, r.unit === 'USD' ? 'USD' : 'fraction', yn(r.breached)]),
  }
}

export function rulesCsv(rows: readonly TmTuningRow[]): CsvTable {
  return {
    header: ['changed_at', 'rule', 'before', 'after', 'rationale', 'changed_by'],
    rows: rows.map((r) => [r.at, r.rule, r.before, r.after, r.rationale, r.changedByName]),
  }
}

// ── Members ───────────────────────────────────────────────────────────────────────────────

/** The member file's parts, in order; Summary is the default and is written as no part. */
export const MEMBER_PARTS = ['summary', 'checks', 'payouts', 'history'] as const
export type MemberPart = (typeof MEMBER_PARTS)[number]

/** The member sheet the URL names (`?sheet=member&id=&part=`), or null. An unknown part is the
 *  summary; an id is any string — the read answers an unknown one with null (the sheet's
 *  sentence), never a throw. */
export function memberAsk(sp: Sp): { id: string; part: MemberPart } | null {
  if (one(sp.sheet) !== 'member') return null
  const id = one(sp.id)
  if (id === null) return null
  const part = one(sp.part)
  return { id, part: part !== null && (MEMBER_PARTS as readonly string[]).includes(part) ? (part as MemberPart) : 'summary' }
}

/** `?page=` as a page number: 1 unless the URL names a whole number above it. */
export function pageOf(sp: Sp): number {
  const v = one(sp.page)
  return v !== null && /^[1-9]\d{0,5}$/.test(v) ? Number(v) : 1 // lint-fmt-allow: a page number, not money
}

/** A member row's own address: its sheet over the list, on the list's page. */
export function memberHref(id: string, page: number, part: MemberPart = 'summary'): string {
  return withQuery(routes.compliance.member(id), { part: part === 'summary' ? null : part, page: page > 1 ? page : null })
}

/** The list's address on its page, for the pager and the sheet's close. */
export function membersHref(page: number): string {
  return withQuery(routes.compliance.members, { page: page > 1 ? page : null })
}

/** "Verified to" in words for T0–T2; T3 keeps its code (no word is written for it). */
export function tierWordKey(tier: string): string | null {
  return tier === 'T0' || tier === 'T1' || tier === 'T2' ? `members.tier.${tier}` : null
}
