/* /index/governance — Index › Governance (Wave 6, W6-L4, 26 Sep 2026; w6-staff-merges.md §6.17; BUILD-SPEC-W3-7
   §7.1 P38; V36 "Governance"). /index/oversight, /index/entity, /index/contributors, /index/coi,
   /index/licences and /index/cessation retire into its folds at W6-R (`?open=<fold>`, A6 §3.4).

   ONE QUESTION: IS THE ADMINISTRATOR'S GOVERNANCE IN ORDER? One page of six folds, each summary carrying
   its one-line status as the hint, so the page answers its question closed:

     Governance
     ▸ Oversight                         3 members · 1 waiting
     ▸ Entity record                     Complete
     ▸ Contributors                      12 contributors · 2 attestations due
     ▸ Conflicts and barrier             4 declared · barrier tested 2 Sep 2026
     ▸ Licences                          5 licensees
     ▸ Cessation policy                  Version 2 in force · 1 without a fallback

   There is no filled button. Each fold's own outline "…" action opens its existing form in a sheet
   (`?sheet=entity|attestation|conflict|barrier-test|licence|fallback|cessation`, ../_sheets/*): the
   same `lib/actions/index/governance.ts` actions, fields and refusals the six pages had.

   OVERSIGHT HOLDS THE COMMITTEE'S QUEUE. Today's "Rule change" and "Outlier hold" rows say "Oversight
   decides" and land here (`?open=oversight`, where /index/oversight retires to), so the waiting items and
   their minuted decision are inside this fold — the committee's form that was on /index/oversight,
   unchanged (outcome, minutes), for an oversight member of a constituted committee; anyone else is
   told who decides. A6 §6.17 drew the fold as roster and log only; without the queue the committee
   would have nowhere to decide (must never lose). The roster, the composition refusal and the last ten
   decisions (`data-section="decisions"`) sit with it.

   LP-4 holds: an analyst reads only their own conflict declarations and prohibition records, and the
   Conflicts fold says so once. A region with nothing in it is not drawn; a register that is empty says
   so, because on this page an empty register is itself a fact. */
import { getTranslations, setRequestLocale } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { InlineLink } from '@/components/app/inline-link'
import { KeyValueList } from '@/components/app/key-value-list'
import { Refusal } from '@/components/app/refusal'
import { countryName } from '@/components/auth/countries'
import { FigureCell } from '@/components/figure/figure-cell'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { seriesTone } from '@/components/figure/state-groups'
import { IndexActionForm } from '@/components/index/action-form'
import { ActionOwner } from '@/components/index/action-owner'
import { IndexFrame, indexContext } from '@/components/index/index-frame'
import { IndexTable } from '@/components/index/index-table'
import { proposedVersion } from '@/components/index/method-params'
import { indexRefusalRule } from '@/components/index/refusals'
import { Button } from '@/components/ui/button'
import { fact } from '@/content/facts'
import { Link } from '@/i18n/navigation'
import { decideOversightAction } from '@/lib/actions/index/oversight'
import { count, date, dateOnly, range } from '@/lib/fmt/fmt-v0'
import { moneyObservation } from '@/lib/index/observations'
import { holdReasonKeys } from '@/lib/queries/index/intake'
import {
  barrierTests,
  coiRegister,
  compositionOk,
  contributors,
  dbNow,
  documentsOfKind,
  entityRecords,
  gov1Satisfied,
  heldReferences,
  licences,
  listSeries,
  methodologyProposals,
  oversightDecisions,
  oversightMembers,
  pendingOverrides,
  prohibitionRecords,
  type CoiViewer,
} from '@/lib/queries/index/read'
import { asReader } from '@/lib/queries/index/sql'
import { readDocumentText } from '@/lib/queries/index/write'
import { GOVERNANCE_FOLDS, isGovernanceSheet, routes, type GovernanceSheet } from '@/lib/routes'
import { instrumentLabel, regionLabel } from '@/lib/ui/labels'
import { AttestationSheet } from '../_sheets/attestation'
import { BarrierTestSheet } from '../_sheets/barrier-test'
import { CessationSheet } from '../_sheets/cessation'
import { ConflictSheet } from '../_sheets/conflict'
import { EntitySheet } from '../_sheets/entity'
import { FallbackSheet } from '../_sheets/fallback'
import { LicenceSheet } from '../_sheets/licence'
import type { IndexContext } from '@/components/index/index-frame'

/* The reaffirmation clock, as 04 §8.4.1 (3) sets it and as the query computes `ageDays` against. */
const REAFFIRM_DAYS = 365
/* Ten minuted decisions: the committee's book is a record, the page is a console. */
const DECISIONS = 10

const TIERS = [
  { kind: 'terminal', key: 'licence.terminal_usd_per_seat_month' },
  { kind: 'feed', key: 'licence.feed_usd_per_year' },
  { kind: 'redistribution', key: 'licence.redistribution_usd_per_year' },
  { kind: 'settlement', key: 'licence.settlement_usd_per_year' },
  { kind: 'settlement_per_contract', key: 'licence.settlement_usd_per_contract' },
] as const

type Search = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined): string | undefined => (typeof v === 'string' ? v : undefined)

/** The form sheet a Governance fold's action opens; each sheet checks its own verb and draws nothing
 *  for a seat without it (the action refuses it anyway). */
const SHEETS: Record<GovernanceSheet, (p: { ctx: IndexContext; closeHref: string }) => Promise<ReactNode>> = {
  entity: EntitySheet,
  attestation: AttestationSheet,
  conflict: ConflictSheet,
  'barrier-test': BarrierTestSheet,
  licence: LicenceSheet,
  fallback: FallbackSheet,
  cessation: CessationSheet,
}

/** A fold's own "…" action: an outline link-button that opens its form sheet. */
function SheetAction({ kind, label }: { kind: GovernanceSheet; label: string }) {
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={routes.index.sheet.governanceSheet(kind)} scroll={false} className="plain" data-governance-action={kind}>
        {label}
      </Link>
    </Button>
  )
}

/** The actions of one fold, right-aligned above its content; nothing when the seat holds none. */
function Actions({ children }: { children: ReactNode }) {
  const list = (Array.isArray(children) ? children : [children]).filter(Boolean)
  return list.length ? <div className="mb-3 flex flex-wrap justify-end gap-2">{list}</div> : null
}

export default async function IndexGovernancePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const { locale } = await params
  setRequestLocale(locale)
  const sp = await searchParams
  const t = await getTranslations('index')
  const root = await getTranslations()
  /* A held row's reason in words: the intake's own codes (1004 §2, lib/queries/index/intake.ts)
     become their `reference.heldBecause.*` sentences; an administrator's free text stays as typed. */
  const holdSentence = (reason: string): string => {
    const keys = holdReasonKeys(reason)
    return keys.length ? keys.map((k) => t(k)).join(' ') : reason
  }
  const ctx = await indexContext()
  const session = ctx.allowed ? ctx.session : null
  const viewer: CoiViewer | null = session ? { userId: session.userId, readAll: ctx.can('index.coi.read_all') } : null

  const data = session && viewer
    ? await asReader(session, async (tx) => ({
        clock: await dbNow(tx),
        members: await oversightMembers(tx),
        decisions: (await oversightDecisions(tx, DECISIONS)).slice(0, DECISIONS),
        proposals: (await methodologyProposals(tx)).filter((p) => !p.decision),
        holds: (await heldReferences(tx)).filter((h) => !h.reviewed),
        overrides: (await pendingOverrides(tx)).filter((o) => !o.approvedAt),
        entities: await entityRecords(tx),
        contributors: await contributors(tx),
        coi: await coiRegister(tx, viewer),
        prohibitions: await prohibitionRecords(tx, viewer),
        tests: await barrierTests(tx),
        licences: await licences(tx),
        policies: await documentsOfKind(tx, 'index.cessation_policy'),
        series: await listSeries(tx),
      }))
    : null

  const open = one(sp.open)
  const sheet = one(sp.sheet)

  if (!data) {
    return (
      <IndexFrame locale={locale} current={routes.index.governance} ctx={ctx} title={t('governance.title')}>
        {null}
      </IndexFrame>
    )
  }

  const now = data.clock.now
  const tableLabels = ctx.tableLabels

  /* ── Oversight ───────────────────────────────────────────────────────────────────────── */
  const comp = compositionOk(data.members)
  const activeMembers = data.members.filter((m) => m.endedAt === null).length
  const waitingCount = data.proposals.length + data.holds.length + data.overrides.length
  const canDecide = ctx.can('index.oversight.decide') && comp.ok
  const decideOwner = ctx.can('index.oversight.decide') ? t('refusal.oversight_composition') : t('oversight.decideOwner')
  const minutesField = { kind: 'textarea' as const, name: 'minutes', label: t('oversight.minutes'), required: true, rows: 3, hint: t('oversight.minutesHint') }
  const outcomeField = { kind: 'select' as const, name: 'outcome', label: t('oversight.outcome'), required: true, options: [{ value: 'rejected', label: t('states.rejected') }, { value: 'accepted', label: t('states.accepted') }] }
  const proposalVersions = await Promise.all(data.proposals.map(async (p) => ({ p, version: proposedVersion(await readDocumentText(p.storageKey).catch(() => null)) })))

  /* ── Entity ──────────────────────────────────────────────────────────────────────────── */
  const entity = data.entities[0] ?? null
  const gov1 = gov1Satisfied(data.entities)
  const missing = [
    !entity?.registrationNumber ? t('entity.registrationNumber') : null,
    !entity?.incorporatedAt ? t('entity.incorporatedAt') : null,
    !entity?.independentChairUserId ? t('entity.chair') : null,
  ].filter((m): m is string => m !== null)

  /* ── Contributors, conflicts, licences, cessation ────────────────────────────────────── */
  const due = data.contributors.filter((c) => c.annualDue || c.quarterlyDue).length
  const lastTest = data.tests[0] ?? null
  const ownOnly = viewer && !viewer.readAll
  const allInDate = data.prohibitions.length >= 2 && data.prohibitions.every((r) => r.ageDays <= REAFFIRM_DAYS)
  const granted = data.licences.filter((l) => l.tenantId)
  const licensees = new Set(granted.map((l) => l.tenantId)).size
  const noFallback = data.series.filter((s) => !s.cessationFallback).length
  const latestPolicy = data.policies[0] ? await readDocumentText(data.policies[0].storageKey).catch(() => null) : null

  const hints: Record<(typeof GOVERNANCE_FOLDS)[number], string> = {
    oversight: t('governance.hint.oversight', { members: count(activeMembers), waiting: count(waitingCount) }),
    entity: gov1 ? t('governance.hint.entityComplete') : t('governance.hint.entityMissing', { what: missing.join(', ') }),
    contributors: t('governance.hint.contributors', { count: count(data.contributors.length), due: count(due) }),
    conflicts: t('governance.hint.conflicts', { count: count(data.coi.length), when: lastTest ? date(lastTest.testedAt) : '—' }),
    licences: t('governance.hint.licences', { count: count(licensees) }),
    cessation: data.policies.length ? t('governance.hint.cessation', { version: count(data.policies.length), missing: count(noFallback) }) : t('cessation.empty'),
  }
  const summary: Record<(typeof GOVERNANCE_FOLDS)[number], string> = {
    oversight: t('oversight.rosterHeading'),
    entity: t('nav.entity'),
    contributors: t('nav.contributors'),
    conflicts: t('nav.coi'),
    licences: t('nav.licences'),
    cessation: t('nav.cessation'),
  }
  const fold = (name: (typeof GOVERNANCE_FOLDS)[number], body: ReactNode) => (
    <Fold key={name} name={name} summary={summary[name]} hint={hints[name]} open={open === name}>
      <div className="flex flex-col gap-4 pb-2">{body}</div>
    </Fold>
  )

  return (
    <IndexFrame locale={locale} current={routes.index.governance} ctx={ctx} title={t('governance.title')} width="wide">
      <div className="flex flex-col divide-y border-y [&>details]:py-3" data-template="table" data-governance="">
        {fold(
          'oversight',
          <>
            {!comp.ok ? <Refusal code="oversight_composition" rule={indexRefusalRule('oversight_composition')} message={t('refusal.oversight_composition')} labels={ctx.refusalLabels} /> : null}
            <IndexTable
              where="index/governance:roster"
              columns={[
                { id: 'name', header: t('oversight.col.name'), width: '28%', clip: true },
                { id: 'independent', header: t('oversight.col.independent'), width: '24%' },
                { id: 'clean', header: t('oversight.col.clean'), width: '24%' },
                { id: 'appointed', header: t('oversight.col.appointed'), width: '24%' },
              ]}
              rows={data.members.map((m) => ({
                key: m.id,
                cells: {
                  name: { t: 'text', v: m.displayName },
                  independent: { t: 'chip', code: String(m.independent), gloss: t(m.independent ? 'oversight.independentYes' : 'oversight.independentNo') },
                  clean: { t: 'chip', code: String(m.noVenueVolumeInterest), gloss: t(m.noVenueVolumeInterest ? 'oversight.cleanYes' : 'oversight.cleanNo') },
                  appointed: m.endedAt ? { t: 'chip', code: 'ended', gloss: t('states.ended') } : { t: 'stamp', iso: m.appointedAt, mode: 'date' },
                },
                mobile: { title: m.displayName, meta: t(m.independent ? 'oversight.independentYes' : 'oversight.independentNo') },
              }))}
              caption={{ observedAt: now, note: t('oversight.compositionNote') }}
              labels={tableLabels}
              regionLabel={t('oversight.rosterHeading')}
            />

            {/* The queue: what waits on the committee. Today's oversight rows land here. */}
            {waitingCount === 0 ? (
              <p className="m-0 text-footnote text-muted-foreground">{t('oversight.queueEmpty')}</p>
            ) : (
              <div className="flex flex-col gap-3" data-oversight-queue="">
                {data.overrides.map((o) => (
                  <div key={o.id} data-subject={o.subjectRef} className="flex flex-wrap items-center gap-3 text-footnote">
                    <StateChip code="index_override" gloss={t('oversight.kind.override')} tone="progress" />
                    <span className="text-muted-foreground">{t('oversight.overrideAwaits')}</span>
                    <Stamp iso={o.requestedAt} mode="date" className="ml-auto text-caption text-muted-foreground" />
                  </div>
                ))}
                {proposalVersions.map(({ p, version }) => (
                  <article key={p.documentId} data-queue={`methodology_proposal:${p.documentId}`} className="flex flex-col gap-3 rounded-lg border p-3.5">
                    <div className="flex flex-wrap items-center gap-3 text-footnote">
                      <StateChip code="methodology_change" gloss={t('oversight.kind.methodology_change')} tone="action" />
                      <InlineLink href={routes.index.sheet.proposal(p.documentId)}>
                        <span translate="no">{version ?? t('oversight.proposalDocument')}</span>
                      </InlineLink>
                      <Stamp iso={p.uploadedAt} mode="date" className="ml-auto text-caption text-muted-foreground" />
                    </div>
                    {canDecide ? (
                      <IndexActionForm id={`decide-${p.documentId}`} action={decideOversightAction} hidden={{ kind: 'methodology_change', subjectRef: `methodology_proposal:${p.documentId}` }} fields={[outcomeField, minutesField]} labels={ctx.form(t('oversight.decide'))} />
                    ) : (
                      <ActionOwner sentence={decideOwner} />
                    )}
                  </article>
                ))}
                {data.holds.map((h) => (
                  <article key={h.id} data-queue={`market_reference:${h.id}`} className="flex flex-col gap-3 rounded-lg border p-3.5">
                    <div className="flex flex-wrap items-center gap-3 text-footnote">
                      <StateChip code="exclusion" gloss={t('oversight.kind.exclusion')} tone="action" />
                      <span>{`${instrumentLabel(root, h.instrument)} · ${regionLabel(root, h.region)} · ${t.has(`basis.${h.basis}` as never) ? t(`basis.${h.basis}` as never) : h.basis}`}</span>
                      <Stamp iso={h.observedAt} mode="date" className="ml-auto text-caption text-muted-foreground" />
                    </div>
                    {h.holdReason ? <p className="m-0 text-footnote text-muted-foreground">{holdSentence(h.holdReason)}</p> : null}
                    {canDecide ? (
                      <IndexActionForm id={`decide-${h.id}`} action={decideOversightAction} hidden={{ kind: 'exclusion', subjectRef: `market_reference:${h.id}` }} fields={[outcomeField, minutesField]} labels={ctx.form(t('oversight.decide'))} />
                    ) : (
                      <ActionOwner sentence={decideOwner} />
                    )}
                  </article>
                ))}
              </div>
            )}

            {data.decisions.length === 0 ? null : (
              <div data-section="decisions" className="flex flex-col gap-2">
                <p className="m-0 text-footnote font-medium">
                  {t('oversight.decisionsHeading')} <span className="font-normal text-muted-foreground">· {t('oversight.decisionsLede')}</span>
                </p>
                <ul className="m-0 flex list-none flex-col p-0">
                  {data.decisions.map((d) => (
                    <li key={d.id} data-subject={d.subjectRef} title={d.minutesSha256 ?? d.minutesDocumentId} className="flex flex-wrap items-center gap-3 border-b border-border py-2 text-footnote last:border-b-0">
                      <StateChip code={d.kind} gloss={t.has(`oversight.kind.${d.kind}` as never) ? t(`oversight.kind.${d.kind}` as never) : d.kind} />
                      <StateChip code={d.outcome} gloss={t(`states.${d.outcome}`)} tone={d.outcome === 'accepted' ? 'done' : 'refused'} />
                      <Stamp iso={d.decidedAt} mode="date" className="ml-auto text-caption text-muted-foreground" />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>,
        )}

        {fold(
          'entity',
          <>
            <Actions>{ctx.can('index.entity.write') ? <SheetAction kind="entity" label={t('governance.action.change')} /> : null}</Actions>
            {!gov1 ? <Refusal code="gov1_entity_missing" rule={indexRefusalRule('gov1_entity_missing')} message={t('entity.guardExplains')} labels={ctx.refusalLabels} /> : null}
            {entity ? (
              <KeyValueList
                items={[
                  { label: t('entity.legalName'), value: entity.legalName },
                  { label: t('entity.registrationNumber'), value: <span className="tabular-nums">{entity.registrationNumber}</span> },
                  { label: t('entity.jurisdiction'), value: <span title={entity.jurisdiction}>{countryName(entity.jurisdiction, locale === 'tr' ? 'tr' : 'en')}</span> },
                  { label: t('entity.incorporatedAt'), value: dateOnly(entity.incorporatedAt) },
                  { label: t('entity.chair'), value: entity.chairName ?? '—' },
                  { label: t('entity.recordedAt'), value: <Stamp iso={entity.createdAt} /> },
                ]}
              />
            ) : (
              <EmptyState sentence={t('entity.empty')} />
            )}
          </>,
        )}

        {fold(
          'contributors',
          <>
            <Actions>{ctx.can('index.contributor.write') && data.contributors.length > 0 ? <SheetAction kind="attestation" label={t('governance.action.attest')} /> : null}</Actions>
            {data.contributors.length === 0 ? (
              <EmptyState sentence={t('contributors.empty')} />
            ) : (
              <IndexTable
                where="index/governance:contributors"
                columns={[
                  { id: 'tenant', header: t('contributors.col.tenant'), width: '28%', clip: true },
                  { id: 'submitter', header: t('contributors.col.submitter'), width: '24%' },
                  { id: 'annual', header: t('contributors.col.annual'), width: '16%' },
                  { id: 'quarterly', header: t('contributors.col.quarterly'), width: '16%' },
                  { id: 'disclosure', header: t('contributors.col.disclosure'), unit: 'count', decimals: 0, width: '16%' },
                ]}
                rows={data.contributors.map((c) => {
                  const disclosed = Object.keys(c.positionDisclosure ?? {}).length
                  return {
                    key: c.id,
                    cells: {
                      tenant: { t: 'text', v: c.tenantName },
                      submitter: c.accountableSubmitterUserId
                        ? { t: 'chip', code: 'named', gloss: t('contributors.submitterNamed'), tone: 'done' }
                        : { t: 'chip', code: 'missing', gloss: t('contributors.noSubmitter'), tone: 'progress' },
                      annual: c.annualDue || !c.signedAt ? { t: 'chip', code: 'due', gloss: t('states.due'), tone: 'progress' } : { t: 'stamp', iso: c.signedAt, mode: 'date' },
                      quarterly: c.quarterlyDue || !c.quarterlyAttestedAt ? { t: 'chip', code: 'due', gloss: t('states.due'), tone: 'progress' } : { t: 'stamp', iso: c.quarterlyAttestedAt, mode: 'date' },
                      disclosure: { t: 'fig', o: { value: disclosed === 0 ? null : String(disclosed), unit: 'count', decimals: 0, observedAt: now, quality: 'measured', sourceKind: 'derived', method: '#ref-v0' } },
                    },
                    mobile: { title: c.tenantName, meta: c.annualDue || c.quarterlyDue ? t('states.due') : undefined },
                  }
                })}
                caption={{ observedAt: now, note: t('contributors.caption') }}
                labels={tableLabels}
                figureLabels={ctx.figureLabels}
                regionLabel={t('nav.contributors')}
              />
            )}
          </>,
        )}

        {fold(
          'conflicts',
          <>
            <Actions>
              {ctx.can('index.coi.write') ? <SheetAction kind="conflict" label={t('governance.action.declare')} /> : null}
              {ctx.can('index.coi.write') ? <SheetAction kind="barrier-test" label={t('governance.action.barrierTest')} /> : null}
            </Actions>
            {ownOnly ? <p className="m-0 text-footnote text-muted-foreground">{t('coi.ownOnly')}</p> : null}
            {data.coi.length === 0 ? (
              <EmptyState sentence={t('coi.empty')} />
            ) : (
              <IndexTable
                where="index/governance:coi"
                columns={[
                  { id: 'person', header: t('coi.col.person'), width: '22%', clip: true },
                  { id: 'nature', header: t('coi.col.nature'), width: '28%', clip: true },
                  { id: 'mitigation', header: t('coi.col.mitigation'), width: '22%', clip: true },
                  { id: 'declared', header: t('coi.col.declared'), width: '14%' },
                  { id: 'reviewed', header: t('coi.col.reviewed'), width: '14%' },
                ]}
                rows={data.coi.map((r) => ({
                  key: r.id,
                  cells: {
                    person: { t: 'text', v: r.name ?? t('coi.unnamed') },
                    nature: { t: 'text', v: r.nature },
                    mitigation: r.mitigation ? { t: 'text', v: r.mitigation } : { t: 'empty' },
                    declared: { t: 'stamp', iso: r.declaredAt, mode: 'date' },
                    reviewed: r.reviewedAt ? { t: 'stamp', iso: r.reviewedAt, mode: 'date' } : { t: 'chip', code: 'not_reviewed', gloss: t('coi.notReviewed'), tone: 'progress' },
                  },
                  mobile: { title: r.name ?? t('coi.unnamed'), meta: r.nature },
                }))}
                caption={{ observedAt: now, note: t('coi.registerCaption') }}
                labels={tableLabels}
                regionLabel={t('coi.registerHeading')}
              />
            )}
            <div className="flex flex-col gap-2">
              <p className="m-0 text-footnote font-medium">{t('coi.prohibitionHeading')}</p>
              {allInDate ? <p className="m-0 text-footnote text-muted-foreground">{t('coi.allReviewed', { n: count(data.prohibitions.length) })}</p> : null}
              {data.prohibitions.length === 0 ? (
                <p className="m-0 text-footnote text-muted-foreground">{t('coi.prohibitionEmpty')}</p>
              ) : (
                <ul className="m-0 flex list-none flex-col p-0">
                  {data.prohibitions.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-3 border-b border-border py-2 text-footnote last:border-b-0">
                      <span className="min-w-0">{r.name ?? t('coi.unnamed')}</span>
                      {allInDate ? null : (
                        <StateChip code={r.ageDays > REAFFIRM_DAYS ? 'lapsed' : 'in_date'} gloss={r.ageDays > REAFFIRM_DAYS ? t('states.lapsed') : t('states.in_date')} tone={r.ageDays > REAFFIRM_DAYS ? 'progress' : 'done'} />
                      )}
                      <Stamp iso={r.reaffirmedAt ?? r.signedAt} mode="date" className="ml-auto text-caption text-muted-foreground" />
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <p className="m-0 text-footnote font-medium">{t('coi.barrierHeading')}</p>
              {data.tests.length === 0 ? (
                <p className="m-0 text-footnote text-muted-foreground">{t('coi.barrierEmpty')}</p>
              ) : (
                <ul className="m-0 flex list-none flex-col p-0">
                  {data.tests.map((b) => {
                    const result = typeof b.findings.result === 'string' ? b.findings.result : 'recorded'
                    const known = result === 'crossing_found' || result === 'held'
                    return (
                      <li key={b.id} className="flex flex-wrap items-center gap-3 border-b border-border py-2 text-footnote last:border-b-0">
                        <StateChip code={result} gloss={known ? t(`states.${result === 'crossing_found' ? 'crossing_found' : 'held'}`) : t('coi.resultRecorded')} tone={result === 'crossing_found' ? 'refused' : known ? 'done' : 'neutral'} />
                        <span className="min-w-0 text-muted-foreground">{b.testerName ?? t('coi.unnamed')}</span>
                        <Stamp iso={b.testedAt} mode="date" className="ml-auto text-caption text-muted-foreground" />
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </>,
        )}

        {fold(
          'licences',
          <>
            <Actions>{ctx.can('index.licence.write') ? <SheetAction kind="licence" label={t('governance.action.grant')} /> : null}</Actions>
            {granted.length === 0 ? (
              <EmptyState sentence={t('licences.empty')} />
            ) : (
              <IndexTable
                where="index/governance:licences"
                columns={[
                  { id: 'tenant', header: t('contributors.col.tenant'), width: '26%', clip: true },
                  { id: 'tier', header: t('licences.col.tier'), width: '18%' },
                  { id: 'price', header: t('licences.col.price'), unit: 'USD', decimals: 2, width: '18%' },
                  { id: 'term', header: t('licences.col.term'), width: '24%', clip: true },
                  { id: 'status', header: t('licences.col.status'), width: '14%' },
                ]}
                rows={granted.map((l) => ({
                  key: l.id,
                  cells: {
                    tenant: { t: 'text', v: l.tenantName ?? '—' },
                    tier: { t: 'chip', code: l.kind, gloss: t(`licences.tier.${l.kind}` as never) },
                    /* The CONTRACTED price on this row, in its column's currency only: a lira amount
                       under a dollar heading is a wrong number (fmt-v0 rule 2). */
                    price: { t: 'fig', o: { ...moneyObservation(l.priceAmount, 'USD', now), value: l.currency === 'USD' ? l.priceAmount : null } },
                    term: { t: 'text', v: l.startsOn && l.endsOn ? range(dateOnly(l.startsOn), dateOnly(l.endsOn)) : l.endsOn ? dateOnly(l.endsOn) : l.startsOn ? dateOnly(l.startsOn) : '—' },
                    status: l.active && (!l.endsOn || l.endsOn >= data.clock.today) ? { t: 'chip', code: 'active', gloss: t('states.active'), tone: 'done' } : { t: 'chip', code: 'inactive', gloss: t('states.inactive') },
                  },
                  mobile: { title: l.tenantName ?? '—', meta: t(`licences.tier.${l.kind}` as never) },
                }))}
                caption={{ observedAt: now, note: t('licences.grantedCaption') }}
                labels={tableLabels}
                figureLabels={ctx.figureLabels}
                regionLabel={t('licences.grantedHeading')}
              />
            )}
            <KeyValueList
              items={TIERS.map((tier) => {
                const f = fact(tier.key)
                return {
                  label: <StateChip code={tier.kind} gloss={t(`licences.tier.${tier.kind}`)} />,
                  value: <FigureCell o={moneyObservation(f.value, 'USD', now, f.tag)} column={{ unit: 'USD', decimals: 3 }} where={`index/governance:tier:${tier.kind}`} labels={ctx.figureLabels} />,
                  description: f.unit,
                }
              })}
            />
          </>,
        )}

        {fold(
          'cessation',
          <>
            <Actions>
              {ctx.can('index.cessation.decide') && data.series.length > 0 ? <SheetAction kind="fallback" label={t('governance.action.fallback')} /> : null}
              {ctx.can('index.cessation.decide') ? <SheetAction kind="cessation" label={t('governance.action.publishPolicy')} /> : null}
            </Actions>
            <p className="m-0 text-footnote text-muted-foreground">{t('cessation.fallbackLede')}</p>
            {data.series.length === 0 ? (
              <EmptyState sentence={t('overview.seriesEmpty')} />
            ) : (
              <IndexTable
                where="index/governance:fallbacks"
                columns={[
                  { id: 'series', header: t('series.title'), width: '34%', clip: true },
                  { id: 'state', header: t('series.col.state'), width: '22%' },
                  { id: 'fallback', header: t('cessation.col.fallback'), width: '28%', clip: true },
                  { id: 'since', header: t('cessation.col.since'), width: '16%' },
                ]}
                rows={data.series.map((s) => ({
                  key: s.id,
                  href: routes.index.series(s.id),
                  cells: {
                    series: { t: 'link', href: routes.index.series(s.id), label: s.displayName, row: true },
                    state: { t: 'chip', code: s.state, gloss: t(`states.${s.state}`), tone: seriesTone(s.state) },
                    fallback: s.cessationFallback ? { t: 'text', v: s.cessationFallback } : { t: 'chip', code: 'no_fallback', gloss: t('cessation.noFallback'), tone: 'refused' },
                    since: s.delistedAt ? { t: 'stamp', iso: s.delistedAt, mode: 'date' } : s.suspendedAt ? { t: 'stamp', iso: s.suspendedAt, mode: 'date' } : { t: 'empty' },
                  },
                  mobile: { title: s.displayName, meta: s.cessationFallback ?? t('cessation.noFallback') },
                }))}
                caption={{ observedAt: now, note: t('cessation.fallbackCaption') }}
                labels={tableLabels}
                regionLabel={t('cessation.fallbackHeading')}
              />
            )}
            {data.policies.length === 0 ? null : (
              <div className="flex flex-col gap-2">
                <ul className="m-0 flex list-none flex-col p-0">
                  {data.policies.map((d, i) => (
                    <li key={d.id} title={d.sha256} className="flex flex-wrap items-center gap-3 border-b border-border py-2 text-footnote last:border-b-0">
                      <StateChip code={i === 0 ? 'current' : 'superseded'} gloss={t(`states.${i === 0 ? 'current' : 'superseded'}`)} tone={i === 0 ? 'done' : 'neutral'} />
                      <Stamp iso={d.uploadedAt} mode="date" className="ml-auto text-caption text-muted-foreground" />
                    </li>
                  ))}
                </ul>
                {latestPolicy ? (
                  <p className="m-0 max-w-[68ch] text-body whitespace-pre-wrap" aria-label={t('cessation.policy')}>
                    {latestPolicy}
                  </p>
                ) : null}
              </div>
            )}
          </>,
        )}
      </div>

      {isGovernanceSheet(sheet) ? await SHEETS[sheet]({ ctx, closeHref: routes.index.governance }) : null}
    </IndexFrame>
  )
}
