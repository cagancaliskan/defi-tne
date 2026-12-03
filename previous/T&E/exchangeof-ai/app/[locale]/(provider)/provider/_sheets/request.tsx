/* <RequestSheet> — one transfer this provider is asked to approve, or to deliver, opened over
   Provider › Requests (`/provider?sheet=request&id=<consent request | slice>`) (Wave 5, W5-L4,
   26 Sep 2026; w5-staff-lists.md §5.10, DESIGN-DIRECTION T3).

   It merges the two pages it replaces — `/provider/consents/[id]` and
   `/provider/executions/[sliceId]`, which now answer 308 here (A5 §7.2) — so it takes either
   id: `resolveRequest` finds the request a slice belongs to.

   THE RECORD, TOP TO BOTTOM:
     · the title is the transfer's own words — "{instrument} · {region} · {units}" alone; its one
       chip, the request's state, is the status line under it (`status`, Round 4 · polish §1.9);
       Previous / Next step through the list (V10);
     · the progress line (T3 item 2: transfer and request sheets only);
     · ONE number, the units, quiet; one muted line, when it was sent and the date to transfer by;
     · one sentence naming what happens next — "Read the letter and the terms, then answer in
       writing." for the named authority, "Record the delivery before {date}." for the engineer
       after consent, who can act for everyone else — and directly under it the action:
         before consent   the consent letter, the transfer terms and the listing's constraints
                          (<ConsentDocuments>, G4 — legal texts, exempt from the word budget),
                          then [Refuse in writing…] █ Consent █, two buttons the same size. A
                          letter or schedule that is missing or changed draws no Consent and says
                          why; Refuse stays (refusing needs no document);
         after consent    the three operations under Record delivery, and "Report a failed
                          delivery…" under More; the letter is a closed fold. The reference
                          starts as the buyer's own account with this provider when the buyer
                          holds exactly one (`deliveryRefOf`, 0804 — debt #88, Round 4 · Part
                          2), else empty; either way the engineer may change it;
     · a closed History fold: the consent and execution records as the transfer package draws them
       everywhere else (<ConsentStatus>, <ExecutionChecklist>).

   THE ACTS ARE IN THE FOOTER (Round 4 · Part 1, S31/S31a, 11 Oct 2026): "Refuse in writing…" and
   Consent before an answer, "Record delivery" after consent. The fields stay in the body; each
   form draws its button into the sheet's footer strip (`footerSlot`; components/provider/
   provider-form.tsx `FooterAct`), so the act is docked above the home indicator on a phone and
   under the hairline on a desktop, whatever the three legal texts above it make of the scroll.

   UNDER A STANDING CARVE-OUT NOTHING IS ASKED (Round 4 · Part 2, 0609). When the provider's own
   signed carve-out covered the transfer, the consent is already recorded (`consentView(...).basis`
   is 'standing_carve_out'): the sheet says "Recorded under your standing carve-out. No answer is
   needed." where Consent and Refuse would be, and draws neither. The delivery still follows.

   Only the named authority answers (19 §5; `recordProviderResponse` asserts it), only a seat
   holding the execution verbs records the delivery: a control the seat cannot use is not drawn
   (the action still asserts). A seller or buyer is never named beyond what the letter itself
   says. A `step_up_required` answer reads "Confirm it's you first →" and comes back to THIS
   sheet (V17). Every read is the provider's own RLS-scoped session, handed in by the gated page. */
import { getTranslations } from 'next-intl/server'
import { cache, Suspense, type ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { Figure } from '@/components/figure/figure'
import { StateChip } from '@/components/figure/state-chip'
import { consentRequestTone } from '@/components/figure/state-groups'
import { ConsentDocuments } from '@/components/provider/consent-documents'
import { ConsentAnswerGroup, RefuseConsentForm, SignConsentForm } from '@/components/provider/consent-forms'
import { ConfirmExecutionForm, ReportFailedExecutionForm } from '@/components/provider/execution-forms'
import type { ProviderFormLabels } from '@/components/provider/provider-form'
import { providerRefusedSentences } from '@/components/provider/refused'
import { SheetStepper } from '@/components/staff/sheet-stepper'
import { STAFF_STEP_UP_KEY, staffStepUp, withStaffStepUp } from '@/components/staff/step-up'
import { ConsentStatus } from '@/components/transfers/consent-status'
import { ExecutionChecklist } from '@/components/transfers/execution-checklist'
import { ProgressLine, progressOf, type ProgressStation } from '@/components/transfers/progress-line'
import { can } from '@/lib/auth/access'
import type { AppSession } from '@/lib/auth/session'
import { count, date, dateOnly } from '@/lib/fmt/fmt-v0'
import { consentDetail } from '@/lib/queries/provider/consents'
import { executionDetail } from '@/lib/queries/provider/executions'
import { deliveryRefOf, resolveRequest } from '@/lib/queries/provider/requests'
import { stepOf, type StaffRow } from '@/lib/queries/staff/work-queue'
import { consentView, executionView, readerOf } from '@/lib/queries/transfers/slice'
import { routes } from '@/lib/routes'
import { requestChipOf } from '@/lib/ui/request-chip'
import { instrumentLabel } from '@/lib/ui/labels'
import type { ProviderSheetProps } from '.'

type Tr = (key: string, vars?: Record<string, string>) => string

/** One read per request: the title and the body share it. A malformed or foreign id reads to
 *  null (RLS answers no row for another provider's request). */
const readRequest = cache(async (session: AppSession, id: string) => {
  const crId = await resolveRequest(session, id)
  if (!crId) return null
  const cr = await consentDetail(session, crId)
  if (!cr) return null
  const ex = await executionDetail(session, cr.sliceId)
  return { cr, ex }
})

/** The progress stations' words (`transfers.sheet.progress.*`), as the Market's transfer sheet
 *  reads them. */
const PROGRESS_WORD: Record<string, string> = {
  listed: 'onOffer',
  matched: 'buyerFound',
  consent_requested: 'waiting',
  consented: 'approved',
  executed: 'delivered',
  settled: 'paid',
  printed: 'complete',
}

/** This sheet's row in the list, found by the address it opens (the list keys a request by its
 *  own id, whichever id the URL carried). */
function rowOf(rows: readonly StaffRow[], crId: string | null): StaffRow | null {
  if (!crId) return null
  const href = routes.provider.sheet('request', crId)
  return rows.find((r) => r.href === href) ?? null
}

export async function RequestSheet({ id, locale, session, rows, closeHref }: ProviderSheetProps) {
  const [t, c, root] = await Promise.all([getTranslations('provider'), getTranslations('common'), getTranslations()])
  const data = await readRequest(session, id)
  const self = rowOf(rows, data?.cr.consentRequestId ?? null)
  const step = self ? stepOf(rows, self.key) : { prev: null, next: null }
  return (
    <RouteSheet
      kind="request"
      id={id}
      closeHref={closeHref}
      title={<RequestTitle id={id} session={session} self={self} />}
      status={<RequestStatus id={id} session={session} />}
      description={t('requests.sheet.description')}
      descriptionHidden
      closeLabel={c('sheet.close')}
      footerSlot
      stepper={
        <SheetStepper
          prevHref={step.prev?.href ?? null}
          nextHref={step.next?.href ?? null}
          labels={{ group: root('common.staff.stepper.label'), previous: root('common.staff.stepper.previous'), next: root('common.staff.stepper.next') }}
        />
      }
    >
      <Suspense key={`request:${id}`} fallback={<GhostRecord rows={6} cols={1} />}>
        <RequestBody id={id} locale={locale} session={session} rows={rows} closeHref={closeHref} kind="request" />
      </Suspense>
    </RouteSheet>
  )
}

async function RequestTitle({ id, session, self }: { id: string; session: AppSession; self: StaffRow | null }) {
  const [t, root] = await Promise.all([getTranslations('provider'), getTranslations()])
  const data = await readRequest(session, id)
  if (!data) return <>{t('consents.detailTitle')}</>
  const { cr } = data
  // The list's own words when the request is on it; else the instrument and the units.
  const name = self ? (root as unknown as Tr)(self.title.key, self.title.vars) : `${instrumentLabel(root, cr.instrument)} · ${count(cr.units)} ${cr.unit}`
  return <span data-instrument={cr.instrument}>{name}</span>
}

/** The line under the title: the request's one state chip (a request being answered is the
 *  "action" group). Nothing for a request that is not there. */
async function RequestStatus({ id, session }: { id: string; session: AppSession }) {
  const [t, root] = await Promise.all([getTranslations('provider'), getTranslations()])
  const data = await readRequest(session, id)
  if (!data) return null
  const { cr } = data
  const chip = requestChipOf(cr.state, cr.slice.state)
  const answering = cr.state === 'sent' && cr.sessionIsAuthority && (can(session, 'provider.consent.sign') || can(session, 'provider.consent.refuse'))
  return (
    <StateChip
      code={chip.code}
      gloss={chip.table === 'slice' ? (root as unknown as Tr)(`states.slice.${chip.code}`) : t(`states.consentRequestState.${chip.code}` as never)}
      tone={answering ? 'action' : chip.table === 'slice' ? chip.tone : consentRequestTone(chip.code)}
    />
  )
}

async function RequestBody({ id, locale, session, rows }: ProviderSheetProps) {
  const [t, c, x, root] = await Promise.all([getTranslations('provider'), getTranslations('common'), getTranslations('transfers'), getTranslations()])
  const tr = root as unknown as Tr
  const methodHref = `/${locale}${routes.method}`
  const data = await readRequest(session, id)
  if (!data) return <EmptyState sentence={t('consents.notFound')} />
  const { cr, ex } = data
  const self = rowOf(rows, cr.consentRequestId)
  const sheetUrl = routes.provider.sheet('request', cr.consentRequestId)

  const reader = readerOf(session)
  const [consent, execution] = reader ? await Promise.all([consentView(reader, cr.sliceId), executionView(reader, cr.sliceId)]) : [null, null]

  const maySign = can(session, 'provider.consent.sign')
  const mayRefuse = can(session, 'provider.consent.refuse')
  const mayConfirm = can(session, 'provider.execution.confirm')
  const mayFail = can(session, 'provider.execution.report_failure')

  /** The consent stands on the provider's own standing carve-out (0609): nothing is asked, so the
   *  answer buttons are never drawn and the sheet says why (`consentView` reads the basis off the
   *  recorded instrument, not off the letter's text). */
  const recordedByCarveOut = consent?.basis === 'standing_carve_out'
  const awaitingAnswer = cr.state === 'sent'
  const answering = awaitingAnswer && !recordedByCarveOut && cr.sessionIsAuthority && (maySign || mayRefuse)
  const deliveryOpen = cr.state === 'consented' && ex !== null && ex.confirmation === null && ex.state === 'consented'
  const delivering = deliveryOpen && (mayConfirm || mayFail)
  /** Who can act, in the list's own words, for a seat that cannot ("Jane Park can answer this."). */
  const waiting = self && !self.mine ? tr(self.sentence.key, self.sentence.vars) : root('common.work.nobody')

  const base: ProviderFormLabels & { submitting: string } = {
    refusalLabel: c('refusal.label'),
    refusalRule: c('refusal.rule'),
    refusalAudited: c('refusal.audited'),
    fallback: t('shared.genericError'),
    refusedFallback: t('shared.refusedFallback'),
    refused: await providerRefusedSentences(),
    done: t('shared.done'),
    invalidHint: t('shared.invalidHint'),
    submitting: t('shared.submitting'),
    remedy: { label: t('shared.remedyInbox'), href: routes.provider.root },
  }
  const formLabels = withStaffStepUp(base, staffStepUp(root(STAFF_STEP_UP_KEY), locale, sheetUrl))

  let next: string
  let doing: boolean
  let action: ReactNode = null
  let more: ReactNode = null
  if (answering) {
    doing = true
    next = cr.documents.answerable
      ? t('requests.sheet.next')
      : t(cr.documents.letter.status === 'changed' || cr.documents.schedule.status === 'changed' ? 'consents.documents.cannotAnswerChanged' : 'consents.documents.cannotAnswerMissing')
    action = (
      <ConsentAnswerGroup>
        {mayRefuse ? (
          <RefuseConsentForm
            sliceId={cr.sliceId}
            labels={{ ...formLabels, trigger: t('requests.sheet.refuse'), refuse: t('consents.refuse'), reason: t('consents.refusalReason'), cancel: t('shared.cancel'), consequence: t('requests.sheet.refuseConsequence') }}
          />
        ) : null}
        {maySign && cr.documents.answerable ? <SignConsentForm sliceId={cr.sliceId} labels={{ ...formLabels, sign: t('consents.sign') }} /> : null}
      </ConsentAnswerGroup>
    )
  } else if (delivering) {
    doing = true
    const window = ex?.windowDeadline ?? cr.slice.executionWindowDeadline
    next = window ? t('requests.sheet.nextDelivery', { date: dateOnly(window) }) : t('requests.row.delivery')
    // Read only for a seat that draws the form: the default is the form's, nobody else's.
    const refDefault = mayConfirm ? await deliveryRefOf(session, cr.sliceId) : null
    action = mayConfirm ? (
      <ConfirmExecutionForm
        sliceId={cr.sliceId}
        buyerProviderTenantRefDefault={refDefault}
        labels={{
          ...formLabels,
          confirm: t('requests.sheet.recordDelivery'),
          opProvisioned: t('executions.opProvisioned'),
          opBillingReattributed: t('executions.opBillingReattributed'),
          opObligationNetted: t('executions.opObligationNetted'),
          deliveryRef: t('executions.deliveryRef'),
          deliveryRefHelp: t('executions.deliveryRefHelp'),
          allThree: t('executions.allThree'),
          statementAmount: t('executions.statementAmount'),
          statementUnits: t('executions.statementUnits'),
          statementHelp: t('executions.statementHelp'),
        }}
      />
    ) : null
    more = mayFail ? (
      <ReportFailedExecutionForm
        sliceId={cr.sliceId}
        labels={{
          ...formLabels,
          failedPath: t('executions.failedPath'),
          reasonPlaceholder: t('executions.rejectReason'),
          confirmTitle: t('executions.failedConfirmTitle'),
          confirmConsequence: t('executions.failedConfirmConsequence'),
          confirmTrigger: t('requests.sheet.reportFailure'),
          cancel: t('shared.cancel'),
        }}
      />
    ) : null
  } else {
    doing = false
    next = (awaitingAnswer && !recordedByCarveOut) || deliveryOpen ? waiting : x('sheet.nothing')
  }

  const stations = progressOf({ listing: null, slice: cr.slice.state })
  const units = (
    <Figure
      o={{ value: cr.units, unit: 'count', decimals: 0, observedAt: cr.sentAt, quality: 'measured', sourceKind: 'derived', method: '#consent' }}
      where="provider:sheet:request:units"
      labels={{ n: c.raw('figure.n') as string, method: c('figure.method'), provenance: c('figure.provenance') }}
      methodHref={methodHref}
    />
  )
  const documents = <ConsentDocuments documents={cr.documents} />

  return (
    <div className="flex flex-col gap-5" data-template="record" data-request-sheet={cr.consentRequestId} data-channel={cr.channel} data-slice-id={cr.sliceId}>
      <ProgressLine
        stations={stations}
        labels={{
          label: x('sheet.progress.label'),
          word: (s: ProgressStation) => (s.lane === 'progress' ? x(`sheet.progress.${PROGRESS_WORD[s.key] ?? 'onOffer'}` as never) : x.has(`state.${s.key}` as never) ? x(`state.${s.key}` as never) : s.key),
          stepOf: (n, total, station) => x('sheet.progress.stepOf', { n: count(n), total: count(total), station }),
          next: (station) => x('sheet.progress.next', { station }),
        }}
      />

      <div data-sheet-number="">
        <div className="text-display font-semibold" data-unit={cr.unit}>
          {units} <span className="text-callout font-normal text-muted-foreground">{cr.unit}</span>
        </div>
        <p className="m-0 mt-0.5 text-footnote text-muted-foreground">
          {t('requests.sheet.sent', { sent: date(cr.sentAt), transferBy: cr.transferBy ? dateOnly(cr.transferBy) : '—' })}
        </p>
      </div>

      <div className="flex flex-col gap-3" data-sheet-actions="">
        {doing ? (
          <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
            {next}
          </p>
        ) : (
          <p className="m-0 max-w-[60ch] text-body" data-sheet-nothing="">
            {next}
          </p>
        )}
        {/* Before an answer the reader reads what is asked of them, above the answer (G4). */}
        {awaitingAnswer ? (
          <>
            {documents}
            <p className="m-0 text-footnote text-muted-foreground">{t('inbox.brokerNotPrincipal')}</p>
          </>
        ) : null}
        {/* Where the Consent / Refuse act would be: a consent recorded under the standing carve-out
            asks nothing of the reader, so the act is one sentence and no button. */}
        {recordedByCarveOut ? (
          <p className="m-0 max-w-[60ch] text-footnote text-muted-foreground" data-carve-out-recorded="">
            {t('requests.sheet.recordedByCarveOut')}
          </p>
        ) : null}
        {action}
      </div>

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        {!awaitingAnswer ? (
          <Fold name="letter" summary={t('consents.documents.letter')} hint={cr.respondedAt ? date(cr.respondedAt) : undefined}>
            <div className="flex flex-col gap-3">
              {documents}
              <p className="m-0 text-footnote text-muted-foreground">{t('inbox.brokerNotPrincipal')}</p>
            </div>
          </Fold>
        ) : null}
        {more ? (
          <Fold name="more" summary={x('sheet.fold.more')}>
            {more}
          </Fold>
        ) : null}
        <Fold name="history" summary={x('sheet.fold.history')}>
          <div className="grid gap-4 lg:grid-cols-2">
            <ConsentStatus view={consent} methodHref={methodHref} />
            <ExecutionChecklist view={execution} />
          </div>
        </Fold>
      </div>
    </div>
  )
}
