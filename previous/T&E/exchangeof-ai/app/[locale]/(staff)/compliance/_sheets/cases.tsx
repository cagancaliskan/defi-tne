/* The case sheets over To do: one item, and what decides it (Wave 5, W5-L3, 26 Sep 2026;
   w5-staff-lists.md §5.5, W5-10, W5-12).

     waitlist · kyb · sanctions · provenance · holds · tm · appeals · ladder

   Each reads its record out of the queue's own registered read — the reads the queue pages always
   used (lib/queries/staff-reads.ts), no new one — and plugs the queue's EXISTING decision form into
   the action slot (components/compliance/*-decision.tsx), with the sheet's address as its
   `doneHref`. The facts that used to sit in a panel beside the form are folds now, closed, each
   with a word saying what is inside: the next step and its action come first (T3).

   The decisions are fixed in code, never configured (S5): the waitlist approves or declines, a
   business check approves, defers or rejects, a name match is confirmed or cleared, a declaration
   cleared or rejected, a low-price hold released (only with the seller's signed statement — W5-12)
   or rejected, an alert triaged, an appeal upheld or overturned, a penalty ladder stepped. Each form
   is drawn only for a seat holding its verb; a seat without it reads the record and one sentence
   saying there is nothing to press. */
import { getTranslations } from 'next-intl/server'

import { orgTypeName } from '@/components/admin/glosses'
import { Fold } from '@/components/app/fold'
import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { DecideAppealForm, RequestAppealLiftForm } from '@/components/compliance/appeals-decision'
import { appealsLabels, holdsLabels, kybLabels, ladderLabels, provenanceLabels, sanctionsLabels, tmLabels, waitlistLabels } from '@/components/compliance/decision-labels'
import { DecideHoldForm } from '@/components/compliance/holds-decision'
import { ApproveKybForm, DeferKybForm, RejectKybForm, type AuthorityCheck } from '@/components/compliance/kyb-decision'
import { isLadderStep, nextLadderStep } from '@/components/compliance/ladder'
import { RequestLiftForm, StepLadderForm } from '@/components/compliance/ladder-decision'
import { DecideProvenanceForm } from '@/components/compliance/provenance-decision'
import { DisposeScreenForm } from '@/components/compliance/sanctions-decision'
import { ComplianceTable, type ComplianceColumn, type ComplianceRow } from '@/components/compliance/table'
import { complianceFigureLabels, complianceTableLabels } from '@/components/compliance/table-labels'
import { TriageForm } from '@/components/compliance/tm-decision'
import { ApproveWaitlistForm, DeclineWaitlistForm, VerifyDomainForm, type RegistryFacts } from '@/components/compliance/waitlist-decision'
import { foldEntityName } from '@/components/auth/name-fold'
import { Figure, kybTone, Rate, screenTone, Stamp, StateChip } from '@/components/figure'
import { can } from '@/lib/auth/access'
import { clock } from '@/lib/clock'
import { count, date } from '@/lib/fmt/fmt-v0'
import { isUuid } from '@/lib/ids'
import { appeals as appealsRead, overturnReady, pendingAppealLifts } from '@/lib/queries/compliance/appeals'
import { amberHolds } from '@/lib/queries/compliance/holds'
import { kybOrgDetail } from '@/lib/queries/compliance/kyb'
import { ladderEvents, redCounters } from '@/lib/queries/compliance/ladder'
import { provenanceView } from '@/lib/queries/compliance/provenance'
import { sanctionsView } from '@/lib/queries/compliance/sanctions'
import { tmAlerts } from '@/lib/queries/compliance/tm'
import { pendingWaitlist } from '@/lib/queries/compliance/waitlist'
import { routes } from '@/lib/routes'
import { ItemRecord, MissingSheet, SheetFrame, SheetTitle, type SheetFold } from './item'
import type { ComplianceSheetProps } from './types'

/** "Business check · Buyer 1 Ltd". */
function named(kindWord: string, subject: string | null | undefined): string {
  const s = (subject ?? '').trim()
  return s ? `${kindWord} · ${s}` : kindWord
}

const yesNo = (t: (k: string) => string, v: boolean | null | undefined) => (v === null || v === undefined ? '—' : v ? t('kyb.yes') : t('kyb.no'))

// ── sign-up ─────────────────────────────────────────────────────────────────────────────

export async function WaitlistSheet({ p }: { p: ComplianceSheetProps }) {
  const t = await getTranslations('compliance')
  const r = (await pendingWaitlist(p.session)).find((w) => w.id === p.id)
  if (!r) return <MissingSheet p={p} />
  const may = (v: Parameters<typeof can>[1]) => can(p.session, v)
  const subject = (r.accountKind === 'personal' ? r.applicantName : r.company) ?? r.registryLegalName ?? r.email
  const registry: RegistryFacts | undefined =
    r.admissionBasis === 'representative_check'
      ? {
          name: r.registryLegalName,
          identityMatched: r.identityMatched,
          differs: r.registryLegalName !== null && foldEntityName(r.company ?? '') !== foldEntityName(r.registryLegalName),
        }
      : undefined
  const checked = r.admissionBasis !== 'domain_proof' || r.domainProvenAt !== null
  const labels = await waitlistLabels()
  const locale = p.locale as 'en' | 'tr'

  const declaration =
    r.accountKind === 'personal' ? (r.declaredBusinessUse ? t('waitlist.declaredBusinessUse') : null) : r.declaredActsForCompany ? t('waitlist.declaredActs') : null
  /* THE SUBJECT FIRST (S27d, Round 4 · Part 2 · FIX): who applies, for which organisation, and
     where the domain proof stands — unboxed facts above the next step. The rest of the
     application is the Application fold. */
  const subjectFacts: KeyValueItem[] = [
    ...(r.applicantName ? [{ label: t('waitlist.applicant'), value: r.applicantName }] : []),
    ...(r.company ? [{ label: t('waitlist.field.displayName'), value: r.company }] : []),
    ...(r.corporateDomain ? [{ label: t('waitlist.domainProof'), value: r.corporateDomain, description: r.domainProvenAt ? t('waitlist.proven') : t('waitlist.unproven'), attrs: { 'data-domain-proof': r.domainProvenAt ? 'proven' : 'unproven' } as Record<`data-${string}`, string> }] : []),
  ]
  const application: KeyValueItem[] = [
    {
      label: t('waitlist.email'),
      value: r.email,
      description:
        r.applicantEmailVerified === true ? t('waitlist.emailConfirmed') : r.applicantEmailVerified === false ? t('waitlist.emailUnconfirmed') : t('waitlist.noAccount'),
    },
    ...(r.registrationNumber ? [{ label: t('waitlist.registryName'), value: r.registryLegalName ?? '—', description: <span translate="no">{r.registrationNumber}</span> }] : []),
    { label: t('waitlist.field.jurisdiction'), value: r.jurisdiction ?? '—' },
    {
      label: t('todo.kind.waitlist'),
      // How it is admitted, and what the applicant declared (D7, D9, J31, J38).
      value: (
        <span data-admission-basis={r.admissionBasis}>
          {t(`waitlist.basis.${r.admissionBasis}`)}
          {r.admissionBasis === 'representative_check' ? ` · ${r.representativeVerified ? t('waitlist.representativeDone') : t('waitlist.representativePending')}` : ''}
          {declaration ? ` · ${declaration}` : ''}
        </span>
      ),
      description: <Stamp iso={r.requestedAt} mode="date" />,
    },
  ]

  const folds: SheetFold[] = [
    { name: 'application', summary: t('todo.fold.application'), content: <KeyValueList items={application} /> },
    {
      name: 'screening',
      summary: t('todo.fold.screening'),
      hint: r.sanctionsScreenedAt ? date(r.sanctionsScreenedAt) : undefined,
      content: (
        <p className="m-0 text-footnote">
          {r.sanctionsResult ? (
            <StateChip code={r.sanctionsResult} gloss={t(`states.screenResult.${r.sanctionsResult}`)} tone={screenTone(r.sanctionsResult)} />
          ) : (
            <StateChip code="not_screened" gloss={t('waitlist.notScreened')} tone="progress" />
          )}
        </p>
      ),
    },
  ]

  const decide = may('compliance.waitlist.approve')
  /* ONE FILLED ACT, IN THE FOOTER (S27d): Approve, docked (`footerSlot`); its particulars are
     overrides in a closed fold; "Check domain proof" is outline; Decline and its reason are one
     fold away, as the business check's Defer or reject are (S27b). */
  return (
    <SheetFrame p={p} title={<SheetTitle name={named(t('todo.kind.waitlist'), subject)} />} footerSlot={decide}>
      <ItemRecord
        data-template="record"
        kind="waitlist"
        subject={subjectFacts.length > 0 ? <KeyValueList items={subjectFacts} dense /> : undefined}
        data-sheet-next={checked ? t('todo.next.waitlistChecked') : t('todo.next.waitlist')}
        action={
          decide ? (
            <div className="flex flex-col gap-4" data-waitlist-decide="">
              {!checked ? <VerifyDomainForm entryId={r.id} locale={locale} labels={labels} /> : null}
              <ApproveWaitlistForm entryId={r.id} locale={locale} defaultJurisdiction={r.jurisdiction} registry={registry} labels={labels} doneHref={p.selfHref} />
              <Fold name="decline" summary={t('todo.fold.decline')}>
                <div className="mt-2">
                  <DeclineWaitlistForm entryId={r.id} locale={locale} labels={labels} doneHref={p.selfHref} />
                </div>
              </Fold>
            </div>
          ) : undefined
        }
        data-sheet-nothing={t('guard.permissionDenied')}
        folds={folds}
      />
    </SheetFrame>
  )
}

// ── business check ──────────────────────────────────────────────────────────────────────

export async function KybSheet({ p }: { p: ComplianceSheetProps }) {
  const detail = isUuid(p.id) ? await kybOrgDetail(p.session, p.id) : null
  if (!detail) return <MissingSheet p={p} />
  const [t, o, a] = await Promise.all([getTranslations('compliance'), getTranslations('onboarding'), getTranslations('admin')])
  const tierName = (tier: string) => o(`kyb.tiers.${tier.toLowerCase()}.name`)
  const methodHref = `/${p.locale}${routes.method}`
  const [tableLabels, figureLabels] = await Promise.all([complianceTableLabels(), complianceFigureLabels()])
  const now = clock().iso()
  const pending = detail.checks.find((k) => k.status === 'pending') ?? null
  const latest = detail.checks[0] ?? null
  const decide = can(p.session, 'compliance.kyb.decide')

  const stated = detail.checks.find((k) => k.id === pending?.id && k.bankAccountInOwnName !== null) ?? detail.checks.find((k) => k.bankAccountInOwnName !== null) ?? null
  const bankFacts = { ownName: yesNo(t, stated?.bankAccountInOwnName), jurisdiction: stated?.bankJurisdiction ?? '—' }

  const facts: KeyValueItem[] = [
    { label: t('kyb.field.jurisdiction'), value: detail.tenant.jurisdiction },
    { label: t('kyb.field.taxResidency'), value: detail.tenant.taxResidency },
    { label: t('kyb.field.orgType'), value: <span title={detail.tenant.orgType} data-code={detail.tenant.orgType}>{orgTypeName(a, detail.tenant.orgType)}</span> },
    { label: t('kyb.field.currentTier'), value: <StateChip code={detail.tenant.kybTier} gloss={tierName(detail.tenant.kybTier)} /> },
    { label: t('kyb.field.corporateDomain'), value: detail.tenant.corporateDomain ?? '—' },
    ...(latest
      ? [
          { label: t('kyb.kpi.uboCount'), value: <Rate v={String(latest.uboCount)} unit="count" decimals={0} /> },
          { label: t('kyb.kpi.uboFlagged'), value: <Rate v={String(latest.uboFlagged)} unit="count" decimals={0} /> },
          {
            label: t('kyb.kpi.incorporationAge'),
            value: latest.incorporationAgeDays === null ? '—' : <Rate v={String(latest.incorporationAgeDays)} unit="days" decimals={0} />,
            description: latest.incorporationDate ? <Stamp iso={latest.incorporationDate} mode="dateOnly" /> : undefined,
          },
        ]
      : []),
    ...(detail.collateralNote
      ? [{ label: t('kyb.field.collateral'), value: <Figure o={detail.collateralNote} where="compliance/kyb:collateral" methodHref={methodHref} labels={figureLabels} />, description: t('kyb.collateralGloss') }]
      : []),
  ]

  const person = detail.person
  const personFacts: KeyValueItem[] = person
    ? [
        { label: t('kyb.person.legalName'), value: person.legalName },
        { label: t('kyb.person.dob'), value: person.dateOfBirth ? <Stamp iso={person.dateOfBirth} mode="dateOnly" /> : '—' },
        { label: t('kyb.person.nationality'), value: person.nationality ?? '—' },
        { label: t('kyb.person.residence'), value: person.residence },
        { label: t('kyb.person.taxId'), value: person.taxId ? <span title={person.taxIdScheme ?? undefined}>{person.taxId}</span> : '—' },
        { label: t('kyb.person.ownAccount'), value: person.ownAccountDeclaredAt ? <Stamp iso={person.ownAccountDeclaredAt} mode="date" /> : '—' },
      ]
    : []

  const historyColumns: ComplianceColumn[] = [
    { id: 'tierRequested', header: t('kyb.field.tierRequested'), width: '14ch' },
    { id: 'tierGranted', header: t('kyb.field.tierGranted'), width: '14ch' },
    { id: 'status', header: t('kyb.field.status'), width: '14ch' },
    { id: 'createdAt', header: t('kyb.field.createdAt'), width: '12ch' },
  ]
  const historyRows: ComplianceRow[] = detail.checks.map((k) => ({
    key: k.id,
    cells: {
      tierRequested: <StateChip code={k.tierRequested} gloss={tierName(k.tierRequested)} />,
      tierGranted: k.tierGranted ? <StateChip code={k.tierGranted} gloss={tierName(k.tierGranted)} /> : '—',
      status: <StateChip code={k.status} gloss={t(`states.kybStatus.${k.status}`)} tone={kybTone(k.status)} />,
      createdAt: <Stamp iso={k.createdAt} mode="date" />,
    },
  }))
  const ownerColumns: ComplianceColumn[] = [
    { id: 'owner', header: t('kyb.field.owner'), width: '14ch' },
    { id: 'sharePct', header: t('kyb.field.sharePct'), align: 'right', width: '10ch' },
    { id: 'pep', header: t('kyb.field.pep'), width: '12ch' },
    { id: 'sanctions', header: t('kyb.field.sanctions'), width: '24ch' },
  ]
  const ownerRows: ComplianceRow[] = detail.ubos.map((u, i) => ({
    key: u.id,
    cells: {
      owner: <span data-name-hash={u.nameHash} title={u.nameHash}>{t('kyb.ownerOrdinal', { n: count(i + 1) })}</span>,
      sharePct: <Rate v={u.sharePct} unit="%" decimals={2} />,
      pep: u.pep ? <StateChip code="pep" gloss={t('kyb.pep')} /> : '—',
      sanctions: u.sanctionsResult ? <StateChip code={u.sanctionsResult} gloss={t(`states.screenResult.${u.sanctionsResult}`)} tone={screenTone(u.sanctionsResult)} /> : '—',
    },
  }))

  const authority: AuthorityCheck | null =
    detail.grantHolders.length > 0 && !detail.grantHolders.every((h) => h.registryMatched)
      ? {
          heading: t('kyb.grantHolders'),
          holders: detail.grantHolders.map((h) => ({ name: h.name, basis: t(`kyb.grantBasis.${h.basis}`) })),
          confirm: t('kyb.authorityConfirmed'),
          digest: detail.authority.digest,
        }
      : null

  const folds: SheetFold[] = [
    { name: 'application', summary: t('todo.fold.application'), content: <KeyValueList items={facts} /> },
    ...(person
      ? [
          {
            name: 'person',
            summary: t('kyb.person.title'),
            content: (
              <div className="flex flex-col gap-2" data-person-case="">
                {person.duplicate ? <p className="m-0 text-footnote text-destructive" data-duplicate-identity="">{t('kyb.person.duplicate')}</p> : null}
                <KeyValueList items={personFacts} />
              </div>
            ),
          },
        ]
      : []),
    ...(detail.ubos.length > 0
      ? [{ name: 'owners', summary: t('kyb.ubos'), content: <ComplianceTable columns={ownerColumns} rows={ownerRows} caption={{ observedAt: now }} labels={tableLabels} where="compliance/kyb:ubos" /> }]
      : []),
    ...(detail.checks.length > 0
      ? [{ name: 'history', summary: t('kyb.history'), content: <ComplianceTable columns={historyColumns} rows={historyRows} caption={{ observedAt: now }} labels={tableLabels} where="compliance/kyb:history" /> }]
      : []),
  ]

  const labels = decide && pending ? await kybLabels(p.locale, p.selfHref) : null
  return (
    <SheetFrame
      p={p}
      title={<SheetTitle name={named(t('todo.kind.kyb'), detail.tenant.name)} />}
      status={pending ? <StateChip code={pending.tierRequested} gloss={tierName(pending.tierRequested)} /> : undefined}
    >
      <ItemRecord
        data-template="record"
        kind="kyb"
        data-sheet-next={pending ? t('todo.next.kyb') : null}
        action={
          labels && pending ? (
            <div className="flex flex-col gap-4" data-kyb-decide="">
              <ApproveKybForm kybCheckId={pending.id} tenantId={detail.tenant.id} bankFacts={bankFacts} labels={labels} authority={authority} doneHref={p.selfHref} />
              {/* The other two decisions are one step away (S27b, Round 4 · Part 1): the sheet's one
                  filled act is Approve, and it is the only form open on the first screen. */}
              <Fold name="other-decisions" summary={t('todo.fold.deferOrReject')}>
                <div className="flex flex-col gap-4">
                  <DeferKybForm kybCheckId={pending.id} tenantId={detail.tenant.id} labels={labels} doneHref={p.selfHref} />
                  <RejectKybForm kybCheckId={pending.id} tenantId={detail.tenant.id} labels={labels} doneHref={p.selfHref} />
                </div>
              </Fold>
            </div>
          ) : undefined
        }
        data-sheet-nothing={pending ? t('guard.permissionDenied') : t('shared.refused.not_found')}
        folds={folds}
      />
    </SheetFrame>
  )
}

// ── name match ──────────────────────────────────────────────────────────────────────────

export async function SanctionsSheet({ p }: { p: ComplianceSheetProps }) {
  const [t, view] = await Promise.all([getTranslations('compliance'), sanctionsView(p.session)])
  const s = view.open.find((x) => x.id === p.id)
  if (!s) return <MissingSheet p={p} />
  const review = can(p.session, 'compliance.sanctions.review')
  const labels = review ? await sanctionsLabels(p.locale, p.selfHref) : null
  const compared: KeyValueItem[] = [
    { label: t('kyb.field.sanctions'), value: <StateChip code={s.result} gloss={t(`states.screenResult.${s.result}`)} tone={screenTone(s.result)} /> },
    { label: t('todo.fold.screening'), value: <span translate="no">{s.lists.join(' · ') || '—'}</span> },
    { label: t('todo.kind.sanctions'), value: <Stamp iso={s.screenedAt} mode="date" /> },
  ]
  return (
    <SheetFrame p={p} title={<SheetTitle name={named(t('todo.kind.sanctions'), s.tenantName)} />}>
      <ItemRecord
        data-template="record"
        kind="sanctions"
        number={s.score ? <Rate v={s.score} unit="count" decimals={2} /> : undefined}
        sub={s.score ? t('sanctions.score') : undefined}
        data-sheet-next={t('todo.next.sanctions')}
        action={labels ? <DisposeScreenForm screenId={s.id} result={s.result} labels={labels} doneHref={p.selfHref} /> : undefined}
        data-sheet-nothing={t('guard.permissionDenied')}
        folds={[{ name: 'names', summary: t('todo.fold.screening'), content: <KeyValueList items={compared} /> }]}
      />
    </SheetFrame>
  )
}

// ── source declaration ──────────────────────────────────────────────────────────────────

export async function ProvenanceSheet({ p }: { p: ComplianceSheetProps }) {
  const [t, view] = await Promise.all([getTranslations('compliance'), provenanceView(p.session)])
  const d = view.manualReview.find((x) => x.id === p.id && x.decision === null)
  if (!d) return <MissingSheet p={p} />
  const decide = can(p.session, 'compliance.provenance.decide')
  const labels = decide ? await provenanceLabels(p.locale, p.selfHref) : null
  const declaration: KeyValueItem[] = [
    { label: t('provenance.flag.promotional'), value: yesNo(t, d.promotionalAny) },
    { label: t('provenance.flag.granted'), value: yesNo(t, d.grantedAny) },
    { label: t('provenance.flag.thirdParty'), value: yesNo(t, d.thirdPartyAcquired) },
    { label: t('provenance.signedAt'), value: <Stamp iso={d.signedAt} mode="date" /> },
  ]
  return (
    <SheetFrame p={p} title={<SheetTitle name={named(t('todo.kind.provenance'), d.tenantName)} />}>
      <ItemRecord
        data-template="record"
        kind="provenance"
        data-sheet-next={t('todo.next.provenance')}
        evidence={<KeyValueList items={declaration} />}
        action={labels ? <DecideProvenanceForm declarationId={d.id} labels={labels} doneHref={p.selfHref} /> : undefined}
        data-sheet-nothing={t('guard.permissionDenied')}
      />
    </SheetFrame>
  )
}

// ── low-price hold ──────────────────────────────────────────────────────────────────────

export async function HoldsSheet({ p }: { p: ComplianceSheetProps }) {
  const [t, data] = await Promise.all([getTranslations('compliance'), amberHolds(p.session)])
  const h = data.open.find((x) => x.reviewId === p.id)
  if (!h) return <MissingSheet p={p} />
  const release = can(p.session, 'compliance.hold.release')
  const labels = release ? await holdsLabels(p.locale, p.selfHref) : null
  const priceCheck: KeyValueItem[] = [
    { label: t('holds.field.ratio'), value: h.ratio ? <Rate v={h.ratio} unit="×" decimals={2} /> : '—' },
    { label: t('holds.field.hoursLeft'), value: <Rate v={String(h.hoursLeft)} unit="count" decimals={1} /> },
    { label: t('holds.field.collateral'), value: h.collateralNote ?? '—' },
    { label: t('holds.field.capUsage'), value: h.amberCapUsagePct ? <Rate v={h.amberCapUsagePct} unit="%" decimals={2} /> : '—' },
    { label: t('holds.field.openedAt'), value: <Stamp iso={h.openedAt} mode="date" /> },
  ]
  return (
    <SheetFrame p={p} title={<SheetTitle name={named(t('todo.kind.holds'), h.tenantName)} />}>
      <ItemRecord
        data-template="record"
        kind="holds"
        number={h.ratio ? <Rate v={h.ratio} unit="×" decimals={2} /> : undefined}
        sub={<span translate="no">{h.instrument}</span>}
        data-sheet-next={h.distressAttested ? t('todo.next.holds') : t('todo.next.holdsWaiting')}
        evidence={
          <p className="m-0 text-footnote" data-distress-attested={String(h.distressAttested)}>
            <span className="text-muted-foreground">{t('holds.field.distressAttested')}</span>{' '}
            {h.distressAttested ? (
              <StateChip code="attested" gloss={t('holds.attested')} tone="done" />
            ) : (
              <StateChip code="not_attested" gloss={t('holds.notAttested')} tone="progress" />
            )}
          </p>
        }
        action={labels ? <DecideHoldForm reviewId={h.reviewId} listingId={h.listingId} attested={h.distressAttested} labels={labels} doneHref={p.selfHref} /> : undefined}
        data-sheet-nothing={t('guard.permissionDenied')}
        folds={[{ name: 'price-check', summary: t('todo.fold.priceCheck'), content: <KeyValueList items={priceCheck} /> }]}
      />
    </SheetFrame>
  )
}

// ── unusual activity ────────────────────────────────────────────────────────────────────

export async function TmSheet({ p }: { p: ComplianceSheetProps }) {
  const [t, data] = await Promise.all([getTranslations('compliance'), tmAlerts(p.session)])
  const a = data.open.find((x) => x.id === p.id)
  if (!a) return <MissingSheet p={p} />
  const triage = can(p.session, 'compliance.tm.tune')
  const labels = triage ? await tmLabels(p.locale, p.selfHref) : null
  const activity: KeyValueItem[] = [
    { label: t('tm.field.rule'), value: <span title={a.rule} data-code={a.rule}>{t(`states.tmRule.${a.rule}`)}</span> },
    { label: t('tm.openedAt'), value: <Stamp iso={a.openedAt} mode="date" /> },
    { label: t('tm.triageDue'), value: <Stamp iso={a.triageDueAt} mode="date" /> },
  ]
  return (
    <SheetFrame p={p} title={<SheetTitle name={named(t('todo.kind.tm'), a.tenantName)} />}>
      <ItemRecord
        data-template="record"
        kind="tm"
        data-sheet-next={t('todo.next.tm')}
        evidence={<KeyValueList items={activity} />}
        action={labels ? <TriageForm alertId={a.id} labels={labels} doneHref={p.selfHref} /> : undefined}
        data-sheet-nothing={t('guard.permissionDenied')}
      />
    </SheetFrame>
  )
}

// ── appeal ──────────────────────────────────────────────────────────────────────────────

export async function AppealsSheet({ p }: { p: ComplianceSheetProps }) {
  const [t, data, lifts] = await Promise.all([getTranslations('compliance'), appealsRead(p.session), pendingAppealLifts(p.session)])
  const a = data.open.find((x) => x.id === p.id)
  if (!a) return <MissingSheet p={p} />
  const decide = can(p.session, 'compliance.appeal.decide')
  const labels = decide ? await appealsLabels(p.locale, p.selfHref) : null
  const lift = lifts.find((l) => l.sanctionEventId === a.sanctionEventId) ?? null
  const ready = overturnReady(a, lifts)
  const measure: KeyValueItem[] = [
    { label: t('todo.kind.ladder'), value: <span title={a.sanctionStep} data-code={a.sanctionStep}>{t(`states.sanctionStep.${a.sanctionStep}`)}</span> },
    { label: t('appeals.filedAt'), value: <Stamp iso={a.filedAt} mode="date" /> },
    { label: t('appeals.dueAt'), value: <Stamp iso={a.dueAt} mode="date" /> },
  ]
  return (
    <SheetFrame p={p} title={<SheetTitle name={named(t('todo.kind.appeals'), a.tenantName)} />}>
      <ItemRecord
        data-template="record"
        kind="appeals"
        data-sheet-next={t('todo.next.appeals')}
        evidence={<KeyValueList items={measure} />}
        action={
          labels ? (
            <div className="flex flex-col gap-4">
              <DecideAppealForm appealId={a.id} liftApproved={ready} labels={labels} doneHref={p.selfHref} />
              {!ready && !lift && a.sanctionLiftedAt === null ? <RequestAppealLiftForm sanctionEventId={a.sanctionEventId} labels={labels} doneHref={p.selfHref} /> : null}
            </div>
          ) : undefined
        }
        data-sheet-nothing={t('guard.permissionDenied')}
      />
    </SheetFrame>
  )
}

// ── penalty ladder ──────────────────────────────────────────────────────────────────────

export async function LadderSheet({ p }: { p: ComplianceSheetProps }) {
  const [t, counters, events] = await Promise.all([getTranslations('compliance'), redCounters(p.session), ladderEvents(p.session)])
  const c = counters.find((x) => x.tenantId === p.id)
  if (!c) return <MissingSheet p={p} />
  const step = nextLadderStep(c.currentStep)
  const stepLadder = can(p.session, 'compliance.ladder.step')
  const labels = stepLadder || can(p.session, 'compliance.ladder.lift') ? await ladderLabels(p.locale, p.selfHref) : null
  const tableLabels = await complianceTableLabels()
  const history = events.filter((e) => e.tenantId === c.tenantId)
  const canStep = stepLadder && isLadderStep(step) && c.currentStep !== 'delisted'
  // The step in force, not lifted and with no lift asked for yet: its lift starts here.
  const liftable = history.find((e) => e.step === c.currentStep && e.liftedAt === null && e.liftFourEyesActionId === null) ?? null
  const mayLift = can(p.session, 'compliance.ladder.lift')
  const columns: ComplianceColumn[] = [
    { id: 'step', header: t('todo.kind.ladder'), width: '24ch' },
    { id: 'at', header: t('tm.openedAt'), width: '12ch' },
  ]
  const rows: ComplianceRow[] = history.map((e) => ({
    key: e.id,
    cells: {
      step: <span title={e.step} data-code={e.step}>{t(`states.sanctionStep.${e.step}`)}</span>,
      at: <Stamp iso={e.at} mode="date" />,
    },
  }))
  return (
    <SheetFrame p={p} title={<SheetTitle name={named(t('todo.kind.ladder'), c.tenantName)} />}>
      <ItemRecord
        data-template="record"
        kind="ladder"
        number={<Rate v={String(c.redCount30d)} unit="count" decimals={0} />}
        sub={t('ladder.redCounter')}
        data-sheet-next={canStep ? t('todo.next.ladder') : null}
        action={
          labels && (canStep || liftable) ? (
            <div className="flex flex-col gap-4">
              {canStep ? <StepLadderForm tenantId={c.tenantId} step={step} stepWord={t(`states.sanctionStep.${step}`)} labels={labels} doneHref={p.selfHref} /> : null}
              {liftable && mayLift ? <RequestLiftForm sanctionEventId={liftable.id} labels={labels} doneHref={p.selfHref} /> : null}
            </div>
          ) : undefined
        }
        data-sheet-nothing={t('guard.permissionDenied')}
        folds={
          rows.length > 0
            ? [{ name: 'history', summary: t('ladder.history'), content: <ComplianceTable columns={columns} rows={rows} caption={{ observedAt: clock().iso() }} labels={tableLabels} where="compliance/ladder:history" /> }]
            : []
        }
      />
    </SheetFrame>
  )
}
