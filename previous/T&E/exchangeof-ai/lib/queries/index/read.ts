/* Reads for the index administration pages. Every function takes the transaction `asReader`
   or `asIndex` opened (lib/queries/index/sql.ts) — never a connection of its own — so a page
   cannot read as a role the session does not hold.

   Instants come back from SQL already as ISO 8601 Z (`z()`), dates as YYYY-MM-DD, numerics
   as decimal strings. Nothing here builds a Date. */
import { sql as dsql } from 'drizzle-orm'

import type { InstrumentKind, ReferenceBasis, SeriesState } from '@/domain/enums'
import type { CandidateDecision, ReferenceRow } from '@/lib/index/assessment'
import { raw, rows, type Tx } from './sql'

/** `to_char(<col> at time zone 'UTC', …Z)` for a static column expression. */
export function z(col: string) {
  if (!/^[a-z_][a-z0-9_.]*$/i.test(col)) throw new Error(`z(): not a column expression: ${col}`)
  return dsql.raw(`to_char(${col} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`)
}

async function one<T>(tx: Tx, q: ReturnType<typeof raw>): Promise<T | null> {
  return (await rows<T>(tx, q))[0] ?? null
}

// ── clock ──────────────────────────────────────────────────────────────────

export async function dbNow(tx: Tx): Promise<{ now: string; today: string }> {
  const r = await one<{ now: string; today: string }>(tx, raw`select to_char(ops.now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as now, to_char(ops.now() at time zone 'UTC', 'YYYY-MM-DD') as today`)
  return r!
}

// ── methodology ────────────────────────────────────────────────────────────

export type MethodologyRow = {
  id: string
  version: string
  params: Record<string, unknown>
  effectiveFrom: string
  consultationDays: number
  documentId: string | null
  signedSha256: string | null
  approvedDecisionId: string | null
  createdAt: string
}

export async function methodologies(tx: Tx): Promise<MethodologyRow[]> {
  return rows<MethodologyRow>(
    tx,
    raw`select id::text, version, params, ${z('effective_from')} as "effectiveFrom", consultation_days as "consultationDays",
               document_id::text as "documentId", signed_sha256 as "signedSha256", approved_decision_id::text as "approvedDecisionId",
               ${z('created_at')} as "createdAt"
          from index.methodology order by effective_from desc, created_at desc`,
  )
}

/** The version in force now (effective_from ≤ ops.now()). */
export async function currentMethodology(tx: Tx): Promise<MethodologyRow | null> {
  return one<MethodologyRow>(
    tx,
    raw`select id::text, version, params, ${z('effective_from')} as "effectiveFrom", consultation_days as "consultationDays",
               document_id::text as "documentId", signed_sha256 as "signedSha256", approved_decision_id::text as "approvedDecisionId",
               ${z('created_at')} as "createdAt"
          from index.methodology where effective_from <= ops.now() order by effective_from desc limit 1`,
  )
}

// ── series ─────────────────────────────────────────────────────────────────

export type SeriesRow = {
  id: string
  code: string
  displayName: string
  instrument: InstrumentKind
  region: string
  dataClass: string
  tenorBucket: string
  unit: string
  currency: string
  state: SeriesState
  suspendedAt: string | null
  suspendedReason: string | null
  delistedAt: string | null
  cessationFallback: string | null
  createdAt: string
}

const SERIES_COLS = dsql.raw(`s.id::text, s.code, s.display_name as "displayName", s.instrument, s.region, s.data_class as "dataClass",
  s.tenor_bucket as "tenorBucket", s.unit, s.currency, s.state, s.suspended_reason as "suspendedReason",
  s.cessation_fallback as "cessationFallback"`)

export async function listSeries(tx: Tx): Promise<SeriesRow[]> {
  return rows<SeriesRow>(
    tx,
    raw`select ${SERIES_COLS}, ${z('s.suspended_at')} as "suspendedAt", ${z('s.delisted_at')} as "delistedAt", ${z('s.created_at')} as "createdAt"
          from index.series s order by s.code`,
  )
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function seriesByIdOrCode(tx: Tx, key: string): Promise<SeriesRow | null> {
  const isId = UUID.test(key)
  return one<SeriesRow>(
    tx,
    raw`select ${SERIES_COLS}, ${z('s.suspended_at')} as "suspendedAt", ${z('s.delisted_at')} as "delistedAt", ${z('s.created_at')} as "createdAt"
          from index.series s where ${isId ? raw`s.id = ${key}::uuid` : raw`s.code = ${key}`}`,
  )
}

export type PointRow = {
  id: string
  seriesId: string
  asOf: string
  revisionNo: number
  value: string | null
  currency: string
  nTx: number
  nPairs: number
  maxPairShare: string | null
  maxContributorShare: string | null
  basisComposition: Record<string, string>
  flagged: boolean
  flagReason: string | null
  attribution: { pricing?: string; mix?: string; composition?: string; previous_as_of?: string | null }
  methodologyVersion: string
  publishedAt: string | null
  revisedAt: string | null
  revisionReason: string | null
  lockedAt: string | null
  createdAt: string
  counterparties: number
}

const POINT_SELECT = dsql.raw(`p.id::text, p.series_id::text as "seriesId", to_char(p.as_of, 'YYYY-MM-DD') as "asOf", p.revision_no as "revisionNo",
  p.value::text as value, p.currency, p.n_tx as "nTx", p.n_pairs as "nPairs", p.max_pair_share::text as "maxPairShare",
  p.max_contributor_share::text as "maxContributorShare", p.basis_composition as "basisComposition", p.flagged,
  p.flag_reason as "flagReason", p.attribution, p.methodology_version as "methodologyVersion", p.revision_reason as "revisionReason",
  to_char(p.published_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "publishedAt",
  to_char(p.revised_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "revisedAt",
  to_char(p.locked_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "lockedAt",
  to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "createdAt",
  (select count(distinct v.party)::int from index.series_point_input i
     join index.market_reference r on r.id = i.market_reference_id
     cross join lateral (values (r.seller_tenant_id), (r.buyer_tenant_id)) as v(party)
    where i.series_point_id = p.id and i.included and v.party is not null) as counterparties`)

export async function seriesPoints(tx: Tx, seriesId: string, limit = 60): Promise<PointRow[]> {
  return rows<PointRow>(
    tx,
    raw`select ${POINT_SELECT} from index.series_point p where p.series_id = ${seriesId}::uuid
         order by p.as_of desc, p.revision_no desc limit ${limit}`,
  )
}

export async function pointById(tx: Tx, pointId: string): Promise<PointRow | null> {
  return one<PointRow>(tx, raw`select ${POINT_SELECT} from index.series_point p where p.id = ${pointId}::uuid`)
}

/** The latest revision of the point for one series and date. */
export async function pointFor(tx: Tx, seriesId: string, asOf: string): Promise<PointRow | null> {
  return one<PointRow>(
    tx,
    raw`select ${POINT_SELECT} from index.series_point p where p.series_id = ${seriesId}::uuid and p.as_of = ${asOf}::date
         order by p.revision_no desc limit 1`,
  )
}

/** The last published point strictly before `asOf` — the attribution base. */
export async function previousPublished(tx: Tx, seriesId: string, asOf: string): Promise<PointRow | null> {
  return one<PointRow>(
    tx,
    raw`select ${POINT_SELECT} from index.series_point p
         where p.series_id = ${seriesId}::uuid and p.as_of < ${asOf}::date and p.published_at is not null
         order by p.as_of desc, p.revision_no desc limit 1`,
  )
}

/** Consecutive flagged published days counted back from the latest published day (Invariant
 *  20 / 08 §11 CB9: three suspend). */
export function consecutiveFlagged(points: readonly Pick<PointRow, 'asOf' | 'flagged' | 'publishedAt' | 'revisionNo'>[]): number {
  const latestPerDay = new Map<string, boolean>()
  for (const p of [...points].filter((x) => x.publishedAt).sort((a, b) => (a.asOf < b.asOf ? 1 : a.asOf > b.asOf ? -1 : 0) || b.revisionNo - a.revisionNo)) {
    if (!latestPerDay.has(p.asOf)) latestPerDay.set(p.asOf, p.flagged)
  }
  let n = 0
  for (const flagged of latestPerDay.values()) {
    if (!flagged) break
    n += 1
  }
  return n
}

// ── window candidates and stored inputs ────────────────────────────────────

const REF_ROW = dsql.raw(`r.id::text, r.basis, r.rate::text as rate,
  to_char(r.observed_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "observedAt",
  to_char(r.tenor_end at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "tenorEnd",
  r.seller_tenant_id::text as "sellerTenantId", r.buyer_tenant_id::text as "buyerTenantId", r.is_print as "isPrint",
  r.desk_principal as "deskPrincipal", r.held_for_review as "heldForReview", v.units::text as units`)

/** Prints on the series key observed in (asOf − windowDays, asOf], end of day UTC. The tenor
 *  bucket is applied by the caller (`inTenorBucket`), because it is computed in TypeScript. */
export async function windowRows(tx: Tx, s: Pick<SeriesRow, 'instrument' | 'region' | 'dataClass'>, asOf: string, windowDays: number): Promise<ReferenceRow[]> {
  return rows<ReferenceRow>(
    tx,
    raw`select ${REF_ROW}
          from index.market_reference r
          left join market.v_slice_for_index v on v.slice_id = r.slice_id
         where r.instrument = ${s.instrument}::market.instrument_kind and r.region = ${s.region} and r.data_class = ${s.dataClass}
           and r.basis in ('desk_brokered', 'venue_print')
           and r.observed_at < (${asOf}::date + 1)::timestamptz
           and r.observed_at >= (${asOf}::date + 1 - ${windowDays}::int)::timestamptz
         order by r.observed_at, r.id`,
  )
}

export async function storedInputs(tx: Tx, pointId: string): Promise<{ rows: ReferenceRow[]; decisions: CandidateDecision[] }> {
  const got = await rows<ReferenceRow & { included: boolean; exclusionReason: string | null; weight: string | null }>(
    tx,
    raw`select ${REF_ROW}, i.included, i.exclusion_reason as "exclusionReason", i.weight::text as weight
          from index.series_point_input i
          join index.market_reference r on r.id = i.market_reference_id
          left join market.v_slice_for_index v on v.slice_id = r.slice_id
         where i.series_point_id = ${pointId}::uuid
         order by r.observed_at, r.id`,
  )
  return {
    rows: got,
    decisions: got.map((g) => ({
      referenceId: g.id,
      included: g.included,
      exclusionReason: g.exclusionReason as CandidateDecision['exclusionReason'],
      // numeric(5,4) comes back as "0.2000" — keep the four places the value was computed with.
      weight: g.weight === null ? null : g.weight,
    })),
  }
}

export type InputTrailRow = {
  referenceId: string
  basis: ReferenceBasis
  rate: string
  observedAt: string
  included: boolean
  exclusionReason: string | null
  weight: string | null
  decidedBy: string | null
  at: string
}

export async function inputTrail(tx: Tx, pointId: string): Promise<InputTrailRow[]> {
  return rows<InputTrailRow>(
    tx,
    raw`select r.id::text as "referenceId", r.basis, r.rate::text as rate, ${z('r.observed_at')} as "observedAt", i.included,
               i.exclusion_reason as "exclusionReason", i.weight::text as weight, i.decided_by::text as "decidedBy", ${z('i.at')} as at
          from index.series_point_input i join index.market_reference r on r.id = i.market_reference_id
         where i.series_point_id = ${pointId}::uuid order by i.included desc, r.observed_at`,
  )
}

// ── reference set ──────────────────────────────────────────────────────────

export type ReferenceListRow = {
  id: string
  instrument: InstrumentKind
  region: string
  dataClass: string
  basis: ReferenceBasis
  rank: number
  unit: string
  rate: string
  currency: string
  nInputs: number
  methodologyVersion: string | null
  observedAt: string
  tenorStart: string | null
  tenorEnd: string | null
  isPrint: boolean
  heldForReview: boolean
  holdReason: string | null
}

export async function referenceList(tx: Tx, limit = 200): Promise<ReferenceListRow[]> {
  return rows<ReferenceListRow>(
    tx,
    raw`select r.id::text, r.instrument, r.region, r.data_class as "dataClass", r.basis, r.rank, r.unit, r.rate::text as rate, r.currency,
               r.n_inputs as "nInputs", r.methodology_version as "methodologyVersion", ${z('r.observed_at')} as "observedAt",
               ${z('r.tenor_start')} as "tenorStart", ${z('r.tenor_end')} as "tenorEnd", r.is_print as "isPrint",
               r.held_for_review as "heldForReview", r.hold_reason as "holdReason"
          from index.market_reference r order by r.held_for_review desc, r.observed_at desc limit ${limit}`,
  )
}

// ── intake ─────────────────────────────────────────────────────────────────

export type IntakeRow = {
  sliceId: string
  state: string
  instrument: InstrumentKind
  region: string
  dataClass: string
  units: string | null
  unit: string | null
  pricePerUnit: string | null
  priceCurrency: string | null
  effectiveAllInPerUnit: string | null
  isPrint: boolean | null
  settledAt: string | null
  printedAt: string | null
  evidencePackId: string | null
  complete: boolean | null
  packSha256: string | null
  sellerSchedule: boolean
  buyerSchedule: boolean
  consentInstrument: boolean
  executionConfirmation: boolean
  settlement: boolean
  settledPriceDocument: boolean
  uboOverlapResult: boolean | null
  brokerAttestedAt: string | null
  hoursToClose: string | null
  remainingTermBucket: string | null
  deskPrincipal: boolean
  referenceId: string | null
  decision: 'accepted' | 'rejected' | null
  decisionReason: string | null
  decisionSha: string | null
  decidedAt: string | null
}

export async function intakeQueue(tx: Tx): Promise<IntakeRow[]> {
  return rows<IntakeRow>(
    tx,
    raw`select v.slice_id::text as "sliceId", v.state::text as state, v.instrument, v.region, v.data_class as "dataClass",
               v.units::text as units, v.unit, v.price_per_unit::text as "pricePerUnit", v.price_currency as "priceCurrency",
               v.effective_all_in_per_unit::text as "effectiveAllInPerUnit", v.is_print as "isPrint",
               ${z('v.settled_at')} as "settledAt", ${z('v.printed_at')} as "printedAt",
               v.evidence_pack_id::text as "evidencePackId", v.evidence_complete as complete, v.pack_sha256 as "packSha256",
               (p.seller_schedule_document_id is not null) as "sellerSchedule",
               (p.buyer_schedule_document_id is not null) as "buyerSchedule",
               (p.consent_instrument_id is not null) as "consentInstrument",
               (p.execution_confirmation_id is not null) as "executionConfirmation",
               (p.settlement_id is not null) as settlement,
               (p.settled_price_document_id is not null) as "settledPriceDocument",
               p.ubo_overlap_result as "uboOverlapResult", ${z('p.broker_not_principal_attested_at')} as "brokerAttestedAt",
               p.hours_to_close::text as "hoursToClose", p.remaining_term_bucket as "remainingTermBucket",
               false as "deskPrincipal",
               (select mr.id::text from index.market_reference mr where mr.slice_id = v.slice_id order by mr.created_at limit 1) as "referenceId",
               d.outcome as decision, d.reason as "decisionReason", d.pack_sha256 as "decisionSha", ${z('d.decided_at')} as "decidedAt"
          from market.v_slice_for_index v
          left join market.evidence_pack p on p.id = v.evidence_pack_id
          left join lateral (
            select outcome, reason, pack_sha256, decided_at from index.intake_decision x
             where x.slice_id = v.slice_id order by x.decided_at desc limit 1
          ) d on true
         order by (v.state = 'settled') desc, v.settled_at desc nulls last`,
  )
}

export async function intakeRow(tx: Tx, sliceId: string): Promise<IntakeRow | null> {
  return (await intakeQueue(tx)).find((r) => r.sliceId === sliceId) ?? null
}

// ── governance ─────────────────────────────────────────────────────────────

export type EntityRow = {
  id: string
  legalName: string
  registrationNumber: string
  jurisdiction: string
  incorporatedAt: string
  independentChairUserId: string | null
  chairName: string | null
  documentId: string | null
  createdAt: string
}

export async function entityRecords(tx: Tx): Promise<EntityRow[]> {
  return rows<EntityRow>(
    tx,
    raw`select e.id::text, e.legal_name as "legalName", e.registration_number as "registrationNumber", e.jurisdiction,
               to_char(e.incorporated_at, 'YYYY-MM-DD') as "incorporatedAt", e.independent_chair_user_id::text as "independentChairUserId",
               p.name as "chairName", e.document_id::text as "documentId", ${z('e.created_at')} as "createdAt"
          from index.entity_record e left join index.v_person p on p.id = e.independent_chair_user_id
         order by e.created_at desc`,
  )
}

/** GOV1 as the guard reads it (0008 `index.assert_publishable`). */
export function gov1Satisfied(entities: readonly EntityRow[]): boolean {
  return entities.some((e) => e.registrationNumber && e.incorporatedAt && e.independentChairUserId)
}

/** The administrator's own people, for the conflict register's person picker: an id and a name.
 *  No email — no index page draws one, and 0708 took it out of `index.v_person` (founder answer
 *  5, LP-4). */
export type PersonRow = { id: string; name: string }

export async function people(tx: Tx): Promise<PersonRow[]> {
  return rows<PersonRow>(tx, raw`select id::text, name from index.v_person order by name`)
}

export type MemberRow = {
  id: string
  userId: string
  displayName: string
  independent: boolean
  noVenueVolumeInterest: boolean
  providerTenantId: string | null
  providerName: string | null
  appointedAt: string
  endedAt: string | null
}

export async function oversightMembers(tx: Tx): Promise<MemberRow[]> {
  return rows<MemberRow>(
    tx,
    raw`select m.id::text, m.user_id::text as "userId", m.display_name as "displayName", m.independent,
               m.no_venue_volume_interest as "noVenueVolumeInterest", m.provider_tenant_id::text as "providerTenantId",
               t.display_name as "providerName", ${z('m.appointed_at')} as "appointedAt", ${z('m.ended_at')} as "endedAt"
          from index.oversight_member m left join core.tenant t on t.id = m.provider_tenant_id
         order by m.ended_at nulls first, m.appointed_at`,
  )
}

/** ADR-16 / 0008's trigger, restated for the page so the REF can be shown BEFORE a member
 *  tries to decide. The database remains the authority. */
export function compositionOk(members: readonly MemberRow[]): { ok: boolean; total: number; independent: number; clean: number; providers: number } {
  const active = members.filter((m) => m.endedAt === null)
  const total = active.length
  const independent = active.filter((m) => m.independent).length
  const clean = active.filter((m) => m.noVenueVolumeInterest).length
  const providers = active.filter((m) => m.providerTenantId !== null).length
  return { ok: total > 0 && independent * 2 > total && clean >= 1 && providers * 2 < total, total, independent, clean, providers }
}

export type DecisionRow = {
  id: string
  kind: string
  subjectRef: string
  decidedAt: string
  outcome: 'accepted' | 'rejected'
  minutesDocumentId: string
  minutesSha256: string | null
  fourEyesId: string | null
  note: string | null
}

export async function oversightDecisions(tx: Tx, limit = 100): Promise<DecisionRow[]> {
  return rows<DecisionRow>(
    tx,
    raw`select d.id::text, d.kind::text as kind, d.subject_ref as "subjectRef", ${z('d.decided_at')} as "decidedAt", d.outcome,
               d.minutes_document_id::text as "minutesDocumentId", doc.sha256 as "minutesSha256", d.four_eyes_id::text as "fourEyesId", d.note
          from index.oversight_decision d left join core.document doc on doc.id = d.minutes_document_id
         order by d.decided_at desc limit ${limit}`,
  )
}

export type ProposalRow = {
  documentId: string
  storageKey: string
  sha256: string
  uploadedBy: string | null
  uploadedAt: string
  decision: 'accepted' | 'rejected' | null
}

export async function methodologyProposals(tx: Tx): Promise<ProposalRow[]> {
  return rows<ProposalRow>(
    tx,
    raw`select doc.id::text as "documentId", doc.storage_key as "storageKey", doc.sha256, doc.uploaded_by::text as "uploadedBy",
               ${z('doc.uploaded_at')} as "uploadedAt",
               (select d.outcome from index.oversight_decision d where d.subject_ref = 'methodology_proposal:' || doc.id::text
                 order by d.decided_at desc limit 1) as decision
          from core.document doc where doc.kind = 'index.methodology_proposal' order by doc.uploaded_at desc`,
  )
}

export type HoldRow = { id: string; instrument: InstrumentKind; region: string; basis: ReferenceBasis; rate: string; unit: string; currency: string; observedAt: string; holdReason: string | null; reviewed: boolean }

export async function heldReferences(tx: Tx): Promise<HoldRow[]> {
  return rows<HoldRow>(
    tx,
    raw`select r.id::text, r.instrument, r.region, r.basis, r.rate::text as rate, r.unit, r.currency, ${z('r.observed_at')} as "observedAt",
               r.hold_reason as "holdReason",
               exists (select 1 from index.oversight_decision d where d.subject_ref = 'market_reference:' || r.id::text) as reviewed
          from index.market_reference r where r.held_for_review order by r.observed_at desc`,
  )
}

export type FourEyesRow = { id: string; subjectRef: string; requestedBy: string; approvedBy: string | null; requestedAt: string; approvedAt: string | null; executedAt: string | null }

/** The index's restore requests, newest first — a RETURNED one (0912, W5-S) is closed and not
 *  listed, so a page's "pending" (`!approvedAt`) never shows a request nobody may approve. */
export async function pendingOverrides(tx: Tx): Promise<FourEyesRow[]> {
  return rows<FourEyesRow>(
    tx,
    raw`select id::text, subject_ref as "subjectRef", requested_by::text as "requestedBy", approved_by::text as "approvedBy",
               ${z('requested_at')} as "requestedAt", ${z('approved_at')} as "approvedAt", ${z('executed_at')} as "executedAt"
          from ops.four_eyes_action where kind = 'index_override' and returned_at is null order by requested_at desc limit 50`,
  )
}

export type ContributorRow = {
  id: string
  tenantId: string
  tenantName: string
  kybTier: string
  accountableSubmitterUserId: string | null
  signedAt: string | null
  quarterlyAttestedAt: string | null
  positionDisclosure: Record<string, unknown>
  active: boolean
  annualDue: boolean
  quarterlyDue: boolean
}

export async function contributors(tx: Tx): Promise<ContributorRow[]> {
  return rows<ContributorRow>(
    tx,
    raw`select c.id::text, c.tenant_id::text as "tenantId", t.display_name as "tenantName", t.kyb_tier::text as "kybTier",
               c.accountable_submitter_user_id::text as "accountableSubmitterUserId",
               ${z('c.signed_at')} as "signedAt", ${z('c.quarterly_attested_at')} as "quarterlyAttestedAt",
               c.position_disclosure as "positionDisclosure", c.active,
               (c.signed_at is null or c.signed_at < ops.now() - interval '365 days') as "annualDue",
               (c.quarterly_attested_at is null or c.quarterly_attested_at < ops.now() - interval '90 days') as "quarterlyDue"
          from index.contributor c join core.tenant t on t.id = c.tenant_id order by t.display_name`,
  )
}

/** Whose rows a reader of the conflict and prohibition registers sees (founder answer 5, LP-4).
 *  `readAll` is the seat's `index.coi.read_all` — index_admin and both oversight roles, who keep
 *  the whole register and review it. Without it the reader sees only `userId`'s own rows: an
 *  analyst's colleagues' conflicts and prohibition records are not selected at all. Required, so
 *  no caller reads the registers without deciding; 0708 holds the same line in the database for a
 *  session naming the analyst, so this filter is the first of two. */
export type CoiViewer = { userId: string; readAll: boolean }

export type CoiRow = { id: string; userId: string; name: string | null; nature: string; declaredAt: string; mitigation: string | null; reviewedBy: string | null; reviewedAt: string | null }

export async function coiRegister(tx: Tx, viewer: CoiViewer): Promise<CoiRow[]> {
  const own = viewer.readAll ? raw`` : raw` where c.user_id = ${viewer.userId}::uuid`
  return rows<CoiRow>(
    tx,
    raw`select c.id::text, c.user_id::text as "userId", p.name, c.nature, ${z('c.declared_at')} as "declaredAt", c.mitigation,
               c.reviewed_by::text as "reviewedBy", ${z('c.reviewed_at')} as "reviewedAt"
          from index.coi_register c left join index.v_person p on p.id = c.user_id${own} order by c.declared_at desc`,
  )
}

export type ProhibitionRow = { id: string; userId: string; name: string | null; signedAt: string; reaffirmedAt: string | null; ageDays: number }

export async function prohibitionRecords(tx: Tx, viewer: CoiViewer): Promise<ProhibitionRow[]> {
  const own = viewer.readAll ? raw`` : raw` where r.user_id = ${viewer.userId}::uuid`
  return rows<ProhibitionRow>(
    tx,
    raw`select r.id::text, r.user_id::text as "userId", p.name, ${z('r.signed_at')} as "signedAt", ${z('r.reaffirmed_at')} as "reaffirmedAt",
               floor(extract(epoch from (ops.now() - coalesce(r.reaffirmed_at, r.signed_at))) / 86400)::int as "ageDays"
          from core.trading_prohibition_record r left join index.v_person p on p.id = r.user_id${own}
         order by p.name, r.signed_at desc`,
  )
}

export type BarrierTestRow = { id: string; testedAt: string; testerUserId: string | null; testerName: string | null; findings: Record<string, unknown>; documentId: string | null }

export async function barrierTests(tx: Tx): Promise<BarrierTestRow[]> {
  return rows<BarrierTestRow>(
    tx,
    raw`select b.id::text, ${z('b.tested_at')} as "testedAt", b.tester_user_id::text as "testerUserId", p.name as "testerName",
               b.findings, b.document_id::text as "documentId"
          from index.barrier_test_log b left join index.v_person p on p.id = b.tester_user_id order by b.tested_at desc`,
  )
}

export type LicenceRow = {
  id: string
  tenantId: string | null
  /** What the row may print for its holder: a company's display name, or a personal account's
   *  `personalRef` — never its holder's name (SEC2-035). Null on a tier-schedule row. */
  tenantName: string | null
  /** Set only when the holder is a personal account: the page prints
   *  index.licences.personalAccount with it. */
  personalRef: string | null
  kind: string
  priceAmount: string
  currency: string
  period: string
  perContractAmount: string | null
  seats: number | null
  startsOn: string | null
  endsOn: string | null
  active: boolean
  createdAt: string
}

export async function licences(tx: Tx): Promise<LicenceRow[]> {
  return rows<LicenceRow>(
    tx,
    raw`select l.id::text, l.tenant_id::text as "tenantId", coalesce(h.personal_ref, t.display_name) as "tenantName",
               h.personal_ref as "personalRef", l.kind::text as kind,
               l.price_amount::text as "priceAmount", l.currency, l.period, l.per_contract_amount::text as "perContractAmount", l.seats,
               to_char(l.starts_on, 'YYYY-MM-DD') as "startsOn", to_char(l.ends_on, 'YYYY-MM-DD') as "endsOn", l.active,
               ${z('l.created_at')} as "createdAt"
          from index.licence l
          left join core.tenant t on t.id = l.tenant_id
          left join index.v_licence_holder h on h.id = l.tenant_id
         order by l.tenant_id nulls first, coalesce(h.personal_ref, t.display_name), l.kind`,
  )
}

/** A customer the licence form can offer. `name` is what the option may print: a company's
 *  display name, or a personal account's `personalRef` — never its holder's name (SEC2-035: the
 *  index side does not learn who the venue's individual customers are). `personalRef` is set only
 *  for a personal account; the page prints index.licences.personalAccount with it. */
export type TenantOption = { id: string; name: string; personalRef: string | null }

/** Every customer organisation, read through `index.v_licence_holder` (0709), which never hands
 *  the index a personal account holder's name. Companies first by name, then personal accounts by
 *  ref: the order says nothing about a name the list does not show. */
export async function customerTenants(tx: Tx): Promise<TenantOption[]> {
  return rows<TenantOption>(
    tx,
    raw`select h.id::text, coalesce(h.name, h.personal_ref) as name, h.personal_ref as "personalRef"
          from index.v_licence_holder h
         order by h.personal_ref is not null, coalesce(h.name, h.personal_ref), h.id`,
  )
}

export type DocumentRow = { id: string; kind: string; storageKey: string; sha256: string; uploadedBy: string | null; uploadedAt: string }

export async function documentsOfKind(tx: Tx, kind: string): Promise<DocumentRow[]> {
  return rows<DocumentRow>(
    tx,
    raw`select id::text, kind, storage_key as "storageKey", sha256, uploaded_by::text as "uploadedBy", ${z('uploaded_at')} as "uploadedAt"
          from core.document where kind = ${kind} order by uploaded_at desc`,
  )
}

export type AlertRow = { id: string; severity: number; title: string; body: string; subjectRef: string | null; pagedAt: string; acknowledgedAt: string | null }

export async function indexAlerts(tx: Tx, limit = 50): Promise<AlertRow[]> {
  return rows<AlertRow>(
    tx,
    raw`select id::text, severity, title, body, subject_ref as "subjectRef", ${z('paged_at')} as "pagedAt", ${z('acknowledged_at')} as "acknowledgedAt"
          from ops.internal_alert where subject_ref like 'index%' order by paged_at desc limit ${limit}`,
  )
}

/** How many index alerts nobody has acknowledged — counted in SQL over EVERY row. The
 *  overview's "open alerts" tile reads this, never a page of `indexAlerts`: that list is the
 *  most recent N by `paged_at`, so an unacknowledged alert older than the Nth would have
 *  made the tile say "none open" when one was. Same table and predicate as `indexAlerts`,
 *  under the same transaction. */
export async function openIndexAlertCount(tx: Tx): Promise<number> {
  const r = await one<{ n: number }>(
    tx,
    raw`select count(*)::int as n from ops.internal_alert where subject_ref like 'index%' and acknowledged_at is null`,
  )
  return r?.n ?? 0
}

export async function openPublicationHalt(tx: Tx): Promise<{ id: string; trigger: string; haltedAt: string } | null> {
  return one(
    tx,
    raw`select id::text, trigger, ${z('halted_at')} as "haltedAt" from ops.halt
         where restored_at is null and scope in ('index_publication', 'all') order by halted_at desc limit 1`,
  )
}
