/* INDEX › TODAY — the rows of `/index` (Wave 5, W5-L4, 26 Sep 2026; w5-staff-lists.md §4.5, §5.7).

   Read under `asReader` — the index role, never a staff role (the barrier, rule 13): the
   (index) layout already refuses a staff seat before any of this runs, and every read below is
   the index area's own (lib/queries/index/read.ts), the same ones the pages behind each row
   make.

     fetchIndexFacts(session)            one reader transaction: the publication halt, the
                                         entity record, the pending proof packs, today's
                                         computed-but-unpublished points, the outlier holds, the
                                         undecided rule changes, the series restores waiting for
                                         a second person, the series with no fallback, the open
                                         recompute alerts. The words a row carries as values
                                         (an instrument's name, the items a pack is missing, a
                                         colleague's name) are resolved here, so the composer
                                         stays pure;
     composeIndexToday(facts, may, now)  PURE. A row is MINE when this seat holds the verb that
                                         acts on it and, for a two-person step, when someone
                                         else asked: the oversight rows are an oversight
                                         member's, the pack and publish rows the administrator's,
                                         and the analyst holds none — "Nothing needs you." with
                                         every row waiting on someone else;
     indexToday(session)                 the two together: what `staffWorkFor` calls.

   A row never decides anything. Its one button is a LINK to where the decision is taken — the
   pack sheet over this list (`?sheet=pack&id=<slice>`), the series page, Oversight, Cessation,
   the entity record (A5 W5-3). The publication halt is a fact in force: first, with its chip,
   never counted (nobody on the index side restores it here).

   Two titles are a series' own name and nothing else (`publish`, `fallback`):
   `index.today.row.seriesTitle` ("{name}", added at the W5 closing gate). */
import { getLocale, getTranslations } from 'next-intl/server'

import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import { listOf } from '@/lib/fmt/list'
import type { Locale } from '@/i18n/routing'
import {
  dbNow,
  entityRecords,
  gov1Satisfied,
  heldReferences,
  intakeQueue,
  listSeries,
  methodologyProposals,
  openIndexAlertCount,
  openPublicationHalt,
  pendingOverrides,
  people,
  pointFor,
  type IntakeRow,
} from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'
import { readDocumentText } from '@/lib/queries/index/write'
import { routes, withQuery } from '@/lib/routes'
import { instrumentLabel, regionLabel } from '@/lib/ui/labels'
import { isLate, mayFor, type May, type StaffRow } from './work-queue'

/* ── the proof pack's checklist (shared by the row and the pack sheet) ─────────────────── */

/** One item of a proof pack (20 §9), keyed as `/index/intake` keys it; `label` is
 *  `index.intake.item.<label>`. */
export type PackItem = { key: string; label: string; pass: boolean; ubo: 'found' | 'none' | null }

/** The ten items a pack must carry before it is printed, in the order the intake page lists
 *  them. Pure. */
export function packItems(r: IntakeRow): PackItem[] {
  return [
    { key: 'seller_schedule', label: 'sellerSchedule', pass: r.sellerSchedule, ubo: null },
    { key: 'buyer_schedule', label: 'buyerSchedule', pass: r.buyerSchedule, ubo: null },
    { key: 'consent_instrument', label: 'consentInstrument', pass: r.consentInstrument, ubo: null },
    { key: 'execution_confirmation', label: 'executionConfirmation', pass: r.executionConfirmation, ubo: null },
    { key: 'settlement', label: 'settlement', pass: r.settlement, ubo: null },
    { key: 'settled_price', label: 'settledPrice', pass: r.settledPriceDocument, ubo: null },
    { key: 'ubo_overlap', label: 'uboOverlap', pass: r.uboOverlapResult === false, ubo: r.uboOverlapResult === null ? null : r.uboOverlapResult ? 'found' : 'none' },
    { key: 'broker_not_principal', label: 'brokerAttestation', pass: !!r.brokerAttestedAt, ubo: null },
    { key: 'desk_principal', label: 'deskPrincipal', pass: !r.deskPrincipal, ubo: null },
    { key: 'pack_hash', label: 'packHash', pass: !!r.packSha256, ubo: null },
  ]
}

/** Still waiting for the administrator's decision: no market reference printed from it, and not
 *  already returned on this very pack (the intake page's own split). */
export function packPending(r: IntakeRow): boolean {
  return !r.referenceId && !(r.decision === 'rejected' && r.decisionSha === r.packSha256)
}

/* ── facts ─────────────────────────────────────────────────────────────────────────────── */

/** What Today is built from. Every string is already the reader's word. */
export type IndexFacts = {
  /** The reader, so a two-person step asked by this seat waits on someone else. */
  userId: string
  /** The database clock's moment when this was read (ISO-Z): the order's tiebreak. */
  asOf: string
  pubHalt: { id: string; since: string } | null
  entityComplete: boolean
  packs: { sliceId: string; series: string; complete: boolean; missing: string; settledAt: string | null }[]
  /** Today's point computed and not published, per active series. */
  unpublished: { seriesId: string; name: string; computedAt: string }[]
  holds: { id: string; instrument: string; region: string; observedAt: string }[]
  proposals: { documentId: string; version: string; uploadedBy: string | null; uploadedAt: string }[]
  overrides: { id: string; seriesId: string; series: string; requestedById: string; requestedBy: string; requestedAt: string }[]
  /** Active series with no cessation fallback named. */
  noFallback: { seriesId: string; name: string; createdAt: string }[]
  openAlerts: number
}

export const NO_INDEX_FACTS: IndexFacts = {
  userId: '',
  asOf: '',
  pubHalt: null,
  entityComplete: true,
  packs: [],
  unpublished: [],
  holds: [],
  proposals: [],
  overrides: [],
  noFallback: [],
  openAlerts: 0,
}

/** The proposed version, out of the document the proposal IS — a missing or foreign body
 *  means "no version to show" (the oversight page's own reading), never a thrown list. */
function versionOf(body: string | null): string | null {
  try {
    const parsed: unknown = body === null ? null : JSON.parse(body)
    return parsed && typeof parsed === 'object' && typeof (parsed as { version?: unknown }).version === 'string' ? (parsed as { version: string }).version : null
  } catch {
    return null
  }
}

export async function fetchIndexFacts(session: AppSession): Promise<IndexFacts> {
  const [t, lang] = await Promise.all([getTranslations(), getLocale() as Promise<Locale>])

  const data = await asReader(session, async (tx) => {
    const { now, today } = await dbNow(tx)
    const [halt, entities, queue, series, holds, proposals, overrides, persons, openAlerts] = await Promise.all([
      openPublicationHalt(tx),
      entityRecords(tx),
      intakeQueue(tx),
      listSeries(tx),
      heldReferences(tx),
      methodologyProposals(tx),
      pendingOverrides(tx),
      people(tx),
      openIndexAlertCount(tx),
    ])
    const active = series.filter((s) => !s.suspendedAt && !s.delistedAt)
    // One latest-revision read per active series, for today only — the series page's own
    // question ("is today's value published?"), never the history.
    const todays = await Promise.all(active.map(async (s) => ({ s, p: await pointFor(tx, s.id, today) })))
    return { now, halt, entities, queue, series, active, todays, holds, proposals, overrides, persons, openAlerts }
  })

  const undecided = data.proposals.filter((p) => !p.decision)
  const bodies = await Promise.all(undecided.map(async (p) => ({ p, version: versionOf(await readDocumentText(p.storageKey)) })))
  const nameOf = new Map(data.persons.map((p) => [p.id, p.name]))
  const seriesName = new Map(data.series.map((s) => [s.id, s.displayName]))
  const itemWord = (label: string) => t(`index.intake.item.${label}`)

  return {
    userId: session.userId,
    asOf: data.now,
    pubHalt: data.halt ? { id: data.halt.id, since: data.halt.haltedAt } : null,
    entityComplete: gov1Satisfied(data.entities),
    packs: data.queue.filter(packPending).map((r) => ({
      sliceId: r.sliceId,
      series: `${instrumentLabel(t, r.instrument)} · ${regionLabel(t, r.region)}`,
      complete: r.complete === true,
      missing: listOf(packItems(r).filter((i) => !i.pass).map((i) => itemWord(i.label)), lang),
      settledAt: r.settledAt,
    })),
    unpublished: data.todays.filter(({ p }) => p !== null && p.publishedAt === null).map(({ s, p }) => ({ seriesId: s.id, name: s.displayName, computedAt: p!.createdAt })),
    holds: data.holds.filter((h) => !h.reviewed).map((h) => ({ id: h.id, instrument: instrumentLabel(t, h.instrument), region: regionLabel(t, h.region), observedAt: h.observedAt })),
    proposals: bodies.map(({ p, version }) => ({ documentId: p.documentId, version: version ?? '—', uploadedBy: p.uploadedBy, uploadedAt: p.uploadedAt })),
    overrides: data.overrides
      .filter((o) => !o.approvedAt && !o.executedAt && o.subjectRef.startsWith('series:'))
      .map((o) => {
        const seriesId = o.subjectRef.slice('series:'.length)
        return { id: o.id, seriesId, series: seriesName.get(seriesId) ?? '—', requestedById: o.requestedBy, requestedBy: nameOf.get(o.requestedBy) ?? '—', requestedAt: o.requestedAt }
      }),
    noFallback: data.active.filter((s) => !s.cessationFallback).map((s) => ({ seriesId: s.id, name: s.displayName, createdAt: s.createdAt })),
    openAlerts: data.openAlerts,
  }
}

/* ── the rows ──────────────────────────────────────────────────────────────────────────── */

const T = 'index.today.row'
const A = 'index.today.action'
/** A series' own name as a title (see the header). */
const SERIES_TITLE = `${T}.seriesTitle`

type Base = Pick<StaffRow, 'kind' | 'key' | 'title' | 'sentence' | 'href' | 'action' | 'created'> & { mine: boolean }

function row(b: Base, now: string, extra: Partial<Pick<StaffRow, 'halt' | 'since' | 'due'>> = {}): StaffRow {
  const halt = extra.halt ?? false
  const due = extra.due ?? null
  return {
    area: 'index',
    kind: b.kind,
    key: b.key,
    mine: b.mine,
    counted: b.mine && !halt,
    halt,
    due,
    since: extra.since ?? null,
    until: null,
    waitingDays: null,
    late: isLate(due, now),
    created: b.created,
    title: b.title,
    sentence: b.sentence,
    href: b.href,
    action: b.action,
  }
}

export function composeIndexToday(facts: IndexFacts, may: May, now: string): StaffRow[] {
  const out: StaffRow[] = []
  const at = facts.asOf || now

  if (facts.pubHalt) {
    out.push(
      row(
        {
          kind: 'pub_halt',
          key: `pub_halt:${facts.pubHalt.id}`,
          mine: false,
          created: facts.pubHalt.since,
          title: { key: `${T}.pubHaltTitle`, vars: {} },
          sentence: { key: `${T}.pubHalt`, vars: {} },
          href: routes.index.seriesList,
          action: null,
        },
        now,
        { halt: true, since: facts.pubHalt.since },
      ),
    )
  }

  if (!facts.entityComplete) {
    out.push(
      row(
        {
          kind: 'entity',
          key: 'entity:record',
          mine: may('index.entity.write'),
          created: at,
          title: { key: `${T}.entityTitle`, vars: {} },
          sentence: { key: `${T}.entity`, vars: {} },
          href: withQuery(routes.index.governance, { open: 'entity' }),
          action: { labelKey: `${A}.complete`, href: withQuery(routes.index.governance, { open: 'entity' }) },
        },
        now,
      ),
    )
  }

  for (const p of facts.packs) {
    const sheet = routes.index.sheet('pack', p.sliceId)
    out.push(
      row(
        p.complete
          ? {
              kind: 'pack',
              key: `pack:${p.sliceId}`,
              mine: may('index.intake.accept'),
              created: p.settledAt ?? at,
              title: { key: `${T}.packTitle`, vars: { series: p.series } },
              sentence: { key: `${T}.pack`, vars: {} },
              href: sheet,
              action: { labelKey: `${A}.acceptPrint`, href: sheet },
            }
          : {
              // An incomplete pack waits on the desk, whoever reads it: nothing here prints it.
              kind: 'pack_missing',
              key: `pack_missing:${p.sliceId}`,
              mine: false,
              created: p.settledAt ?? at,
              title: { key: `${T}.packTitle`, vars: { series: p.series } },
              sentence: { key: `${T}.packMissing`, vars: { items: p.missing } },
              href: sheet,
              action: null,
            },
        now,
      ),
    )
  }

  for (const u of facts.unpublished) {
    out.push(
      row(
        {
          kind: 'publish',
          key: `publish:${u.seriesId}`,
          mine: may('index.point.publish'),
          created: u.computedAt,
          title: { key: SERIES_TITLE, vars: { name: u.name } },
          sentence: { key: `${T}.publish`, vars: {} },
          href: routes.index.series(u.seriesId),
          action: { labelKey: `${A}.publish`, href: routes.index.series(u.seriesId) },
        },
        now,
      ),
    )
  }

  for (const h of facts.holds) {
    out.push(
      row(
        {
          kind: 'hold',
          key: `hold:${h.id}`,
          mine: may('index.oversight.decide'),
          created: h.observedAt,
          title: { key: `${T}.holdTitle`, vars: { instrument: h.instrument, region: h.region } },
          sentence: { key: `${T}.hold`, vars: {} },
          href: withQuery(routes.index.governance, { open: 'oversight' }),
          action: { labelKey: `${A}.decide`, href: withQuery(routes.index.governance, { open: 'oversight' }) },
        },
        now,
      ),
    )
  }

  for (const p of facts.proposals) {
    out.push(
      row(
        {
          kind: 'proposal',
          key: `proposal:${p.documentId}`,
          // A second person approves: the proposer's own change waits on someone else.
          mine: may('index.methodology.approve') && p.uploadedBy !== facts.userId,
          created: p.uploadedAt,
          title: { key: `${T}.proposalTitle`, vars: { version: p.version } },
          sentence: { key: `${T}.proposal`, vars: {} },
          href: withQuery(routes.index.governance, { open: 'oversight' }),
          action: { labelKey: `${A}.review`, href: withQuery(routes.index.governance, { open: 'oversight' }) },
        },
        now,
      ),
    )
  }

  for (const o of facts.overrides) {
    out.push(
      row(
        {
          kind: 'override',
          key: `override:${o.id}`,
          mine: may('index.override') && o.requestedById !== facts.userId,
          created: o.requestedAt,
          title: { key: `${T}.overrideTitle`, vars: { series: o.series } },
          sentence: { key: `${T}.override`, vars: { name: o.requestedBy } },
          href: routes.index.series(o.seriesId),
          action: { labelKey: `${A}.review`, href: routes.index.series(o.seriesId) },
        },
        now,
      ),
    )
  }

  for (const s of facts.noFallback) {
    out.push(
      row(
        {
          kind: 'fallback',
          key: `fallback:${s.seriesId}`,
          mine: may('index.cessation.decide'),
          created: s.createdAt,
          title: { key: SERIES_TITLE, vars: { name: s.name } },
          sentence: { key: `${T}.fallback`, vars: {} },
          href: withQuery(routes.index.governance, { open: 'cessation' }),
          action: { labelKey: `${A}.nameFallback`, href: withQuery(routes.index.governance, { open: 'cessation' }) },
        },
        now,
      ),
    )
  }

  if (facts.openAlerts > 0) {
    out.push(
      row(
        {
          kind: 'alert',
          key: 'alert:recompute',
          mine: may('index.point.publish'),
          created: at,
          title: { key: `${T}.alertTitle`, vars: {} },
          sentence: { key: `${T}.alert`, vars: {} },
          href: routes.index.rules,
          action: { labelKey: `${A}.open`, href: routes.index.rules },
        },
        now,
      ),
    )
  }

  return out
}

/** Index Today's rows for this seat, in no particular order (`staffWorkFor` orders them). */
export async function indexToday(session: AppSession): Promise<StaffRow[]> {
  return composeIndexToday(await fetchIndexFacts(session), mayFor(session), clock().iso())
}
