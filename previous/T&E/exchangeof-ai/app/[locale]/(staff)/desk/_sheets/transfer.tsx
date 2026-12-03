/* <DeskTransferSheet> — one transfer, from offer to proof, opened over Desk › Today or over the
   pipeline (`?sheet=transfer&id=…[&step=match]`) (Wave 5, W5-L2, 26 Sep 2026; w5-staff-lists.md
   §5.2, W5-17; DESIGN-DIRECTION T3).

   ONE NOUN, FOUR OLD PAGES. `/desk/matching/:listing`, `/desk/consents/:id`, `/desk/consents/new`
   and `/desk/executions/:slice` were four pages about one thing; they answer 308 into this sheet
   now (lib/routes.ts `RETIRED`), and `resolveDeskTransfer` takes any of their ids — a listing, a
   slice or a consent request — so every old link lands on the right record. Anything else, a
   malformed id included, reads one sentence (E0) at 200.

   THE T3 ANATOMY, top to bottom — detail is one step away, never on the first screen:
     1. the title: the capacity's name and region; its ONE state chip is the status line under it
        (`status`, Round 4 · polish §1.9); Previous · Next · ×;
     2. the progress line — the customer's seven words (components/transfers/progress-line.tsx);
     3. ONE number: the agreed price per unit (amber once settled — transacted, ADR-07), or the
        units of an offer with no buyer yet; under it who sells to whom;
     4. ONE next-step sentence naming what happens next and who does it;
     5. the one action for this seat, directly under it — or, when the seat does not take this
        step, "Nothing for you to do." and never a disabled button. After a decision the slot
        says so (<Decided>) and offers the next row; it never moves on by itself;
     6. closed folds with a hint in words: Details · Proof and documents · Money · History · More.

     step           next sentence (desk.today.sheet.next.*)     the one action
     check          check                                       Check capacity (attest)
     ask            ask {provider}                               the provider's answer (precheck)
     match          match {low} {high}                           a Match per ready buyer
     confirm_wait   confirmWait {date}                           none
     letter         letter {person} {provider}                   Send letter, the person preselected
     no_person      the Today sentence                           Add a person → the provider's page
     answer         answer {provider}                            Provider approved · Provider refused…
     deliver        deliver {provider}                           Record delivery
     payout         payout {seller}                              Pay out, asking first
     payout_held    the §4.3.1 sentence, replacing the button    none
     proof          proof                                        Complete proof
     otherwise      none                                         none

   RE-FREEZE (Round 4 · Part 2, debt register #59). When the signed copy of an RFQ or desk trade's
   settled price no longer reads back (`signed_copy_unreadable`, SEC2-029), the desk lead — and only
   the desk lead — finds "Re-freeze the settled price…" in the More fold: it asks first, with the
   written reason inside the question, and needs a fresh "Confirm it's you" (lib/actions/transfers/
   core/refreeze.ts). Offered only while the copy is unreadable (`refreezeOffered`).

   LEAST PRIVILEGE. A held payout says which kind of stop it is in the desk's words and, for a
   hold, when it ends — never a halt's scope, reason or caller, which the desk's reads do not
   select (lib/queries/desk/transfer.ts). Every read below is asked only of a seat that holds its
   verb, so a compliance seat opening the sheet over the pipeline never meets `ReadRefused`.

   Server components throughout; <RouteSheet>, the stepper and the step forms are the only client
   islands. The record is read once per request (`cache`): the title and the body share it. */
import { getTranslations } from 'next-intl/server'
import { cache, Suspense, type ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { GhostRecord } from '@/components/app/skeleton'
import { ConsentAnswerForm, SendLetterForm, type ConsentChannel } from '@/components/desk/consent-forms'
import { CoreActForm, FailedDeliveryForm, RecordDeliveryForm, type CoreActLabels } from '@/components/desk/execution-forms'
import { MatchBuyerForm } from '@/components/desk/matching-forms'
import { CheckCapacityForm, ProviderAnswerForm, RejectListingForm } from '@/components/desk/pipeline-forms'
import { deskFigureLabels, deskFormLabels } from '@/components/desk/table-labels'
import { Figure } from '@/components/figure/figure'
import { Money } from '@/components/figure/money'
import { Stamp } from '@/components/figure/stamp'
import { StateChip } from '@/components/figure/state-chip'
import { listingTone, sliceTone } from '@/components/figure/state-groups'
import { fillParts } from '@/components/register/sentence'
import { Decided } from '@/components/staff/decided'
import { SheetStepper } from '@/components/staff/sheet-stepper'
import { ConsentStatus } from '@/components/transfers/consent-status'
import { EvidencePackView } from '@/components/transfers/evidence-pack-view'
import { ExecutionChecklist } from '@/components/transfers/execution-checklist'
import { reasonValues } from '@/components/transfers/labels'
import { ProgressLine, progressOf, type ProgressStation } from '@/components/transfers/progress-line'
import { SettlementSummary } from '@/components/transfers/settlement-summary'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { dec } from '@/domain/decimal'
import { Link } from '@/i18n/navigation'
import { refreezeOffered, REFREEZE_REASON_MAX } from '@/lib/actions/transfers/core/refreeze'
import { completeEvidencePackAction } from '@/lib/actions/transfers/evidence'
import { refreezeSettledPriceAction } from '@/lib/actions/transfers/refreeze'
import { settleAction } from '@/lib/actions/transfers/settlement'
import { can } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'
import { clock } from '@/lib/clock'
import type { AppObservation } from '@/lib/fmt/figure'
import { count, money, type Currency } from '@/lib/fmt/fmt-v0'
import { candidateBuyers, listingForMatching, type CandidateBuyer } from '@/lib/queries/desk/matching'
import { authorities } from '@/lib/queries/desk/reference'
import { deskTransferRecord, payoutBlockers, resolveDeskTransfer, type DeskTransferRecord, type PayoutBlock } from '@/lib/queries/desk/transfer'
import { obs, priceDecimals, priceUnit, quantityDecimals, quantityUnit } from '@/lib/queries/market-seller/observations'
import { heldSentence } from '@/lib/queries/staff/desk'
import { chainOf, type Chain } from '@/lib/queries/thread'
import { consentView, evidenceView, executionView, readerOf, settlementView } from '@/lib/queries/transfers/slice'
import { routes } from '@/lib/routes'
import { instrumentLabel, providerLabel, regionLabel } from '@/lib/ui/labels'
import { listingStep, sliceStep, type DeskStep } from '@/lib/ui/desk-steps'
import type { DeskSheetProps } from './types'

type Tr = Awaited<ReturnType<typeof getTranslations>>

/** The ready buyers drawn before the fold; the rest open under "Show {n} more" (T3: ≤ 8
 *  controls before the first fold — Previous, Next, × and four Match). */
const READY_SHOWN = 4

/** Every step the sheet takes, and the verb its form's action asks for (the action's own guard,
 *  not only the step's: recording the answer is `desk.consent_request.create`). */
const FORM_VERB: Partial<Record<DeskStep, Permission>> = {
  check: 'desk.listing.attest',
  ask: 'desk.listing.precheck',
  match: 'desk.match.create',
  letter: 'desk.consent_request.create',
  no_person: 'desk.authority.write',
  answer: 'desk.consent_request.create',
  deliver: 'slice.transition.executed',
  payout: 'settlement.payout',
  proof: 'evidence_pack.write',
}

/** The record, read once per request: which transfer the id names, then the transfer. */
const loadOnce = cache(async (session: AppSession, id: string): Promise<DeskTransferRecord | null> => {
  const ref = await resolveDeskTransfer(session, id)
  return ref ? deskTransferRecord(session, ref) : null
})

export async function DeskTransferSheet(p: DeskSheetProps) {
  const [t, c] = await Promise.all([getTranslations('desk'), getTranslations('common')])
  return (
    <RouteSheet
      kind="transfer"
      id={p.id}
      closeHref={p.closeHref}
      title={<TransferTitle session={p.session} id={p.id} />}
      status={<TransferStatus session={p.session} id={p.id} />}
      description={t('today.sheet.description')}
      descriptionHidden
      closeLabel={c('sheet.close')}
      stepper={
        p.stepper && (p.stepper.prev || p.stepper.next) ? (
          <SheetStepper
            prevHref={p.stepper.prev}
            nextHref={p.stepper.next}
            labels={{ group: c('staff.stepper.label'), previous: c('staff.stepper.previous'), next: c('staff.stepper.next') }}
          />
        ) : undefined
      }
    >
      <Suspense key={`desk-transfer:${p.id}:${p.step ?? ''}:${p.done ? 'done' : ''}`} fallback={<GhostRecord rows={8} cols={1} />}>
        <TransferBody {...p} />
      </Suspense>
    </RouteSheet>
  )
}

/* ── the title: the capacity's name; the status line: its one chip ───────────────────── */

async function TransferTitle({ session, id }: { session: AppSession; id: string }) {
  const [x, rt] = await Promise.all([getTranslations('transfers'), getTranslations()])
  const rec = await loadOnce(session, id)
  if (!rec) return <>{x('sheet.title')}</>
  const { listing: l } = rec
  return <>{[instrumentLabel(rt, l.instrument), regionLabel(rt, l.region)].join(' · ')}</>
}

/** The record's one chip under the name (`status`, Round 4 · polish §1.9). */
async function TransferStatus({ session, id }: { session: AppSession; id: string }) {
  const st = await getTranslations('states')
  const rec = await loadOnce(session, id)
  if (!rec) return null
  const { listing: l, slice: s } = rec
  const gloss = (lane: 'slice' | 'listing', code: string) => (st.has(`${lane}.${code}` as never) ? st(`${lane}.${code}` as never) : code)
  return s ? <StateChip code={s.state} gloss={gloss('slice', s.state)} tone={sliceTone(s.state)} /> : <StateChip code={l.state} gloss={gloss('listing', l.state)} tone={listingTone(l.state)} />
}

/* ── the body ─────────────────────────────────────────────────────────────────────────── */

async function TransferBody(p: DeskSheetProps) {
  const { session, locale } = p
  const methodHref = `/${locale}${routes.method}`
  const [t, x, c, st, rt, fl, base] = await Promise.all([
    getTranslations('desk'),
    getTranslations('transfers'),
    getTranslations('common'),
    getTranslations('states'),
    getTranslations(),
    deskFigureLabels(),
    deskFormLabels(),
  ])

  const rec = await loadOnce(session, p.id)
  // E0: an unknown, a malformed and an unreadable id read the same one sentence — still the record
  // sheet, so it carries the record's marker (e2e/budgets.ts S26b; as the provider sheet's own).
  if (!rec) {
    return (
      <div data-template="record">
        <EmptyState sentence={t('matching.notFound')} />
      </div>
    )
  }

  const may = (v: Permission) => can(session, v)
  const readsTransfer = may('desk.read') || may('desk.transfer.read')
  const readsPeople = may('desk.read') || may('desk.authority.confirm')
  const now = clock().iso()
  const { listing: l, slice: s, letter } = rec
  const reader = readsTransfer ? readerOf(session) : null
  const provider = providerLabel(rt, l.provider)

  /* Each read is asked of a seat that holds its verb (above), and only for the state that needs
     it: the buyers at the match step, the people before a letter, the blockers of an executed
     slice. */
  const atMatch = !s && listingStep({ state: l.state, priceMode: l.priceMode, unitsLeft: dec(l.unitsAvailable).gt(0) }) === 'match'
  const [consent, execution, settlement, evidence, chain, people, buyers, matchListing] = await Promise.all([
    s && reader ? consentView(reader, s.id) : null,
    s && reader ? executionView(reader, s.id) : null,
    s && reader ? settlementView(reader, s.id) : null,
    s && reader ? evidenceView(reader, { sliceId: s.id }) : null,
    readsTransfer && reader ? chainOf(s ? { kind: 'slice', id: s.id } : { kind: 'listing', id: l.id }, reader) : null,
    s?.state === 'matched' && readsPeople ? authorities(session) : null,
    atMatch && may('desk.read') && may('desk.match.create') ? candidateBuyers(session, l.id) : null,
    atMatch && may('desk.read') ? listingForMatching(session, l.id) : null,
  ])
  const onFile = (people ?? []).filter((a) => a.provider === l.provider && a.active && a.verifiedAt !== null)
  const block: PayoutBlock | undefined =
    s?.state === 'executed'
      ? may('desk.read')
        ? (await payoutBlockers(session, [s.id]))[s.id]
        : settlement
          ? { codes: settlement.blockers, until: settlement.holdUntil && settlement.holdUntil > now ? settlement.holdUntil : null }
          : undefined
      : undefined
  const held = heldSentence(block)
  // #59 (Round 4 · Part 2): the desk lead's way out of an unreadable signed copy — offered only to
  // the desk lead, only on an RFQ or desk trade whose settled-price copy no longer reads back.
  const offerRefreeze =
    s !== null && (s.state === 'executed' || s.state === 'settled') && session.role === 'desk_lead' && may('evidence_pack.write')
      ? await refreezeOffered(session, s.id)
      : false

  const step: DeskStep | null = s
    ? sliceStep({
        state: s.state,
        priceMode: s.priceMode,
        buyerConfirming: s.buyerConfirmsBy !== null,
        consentRequest: letter?.state ?? null,
        personOnFile: onFile.length > 0,
        blocked: held !== null,
        // Round 3 · Stage 5: the run pays; the sheet offers Pay only once it could not.
        payoutFailed: s.payoutFailed || (block?.codes ?? []).includes('payout_past_deadline'),
        packComplete: s.packComplete,
        assemblyRefused: s.assemblyRefused,
      })
    : listingStep({ state: l.state, priceMode: l.priceMode, unitsLeft: dec(l.unitsAvailable).gt(0) })
  const formVerb = step ? FORM_VERB[step] : undefined
  const acts = formVerb !== undefined && may(formVerb)

  /* ── 3 · the one number ─────────────────────────────────────────────────────────── */
  const pd = priceDecimals(l.unit)
  const qd = quantityDecimals(l.unit)
  const currency = (s?.priceCurrency ?? l.settlementCurrency) as Currency
  let head: AppObservation
  if (s && s.pricePerUnit) {
    // Only a SETTLED price is a transaction (ADR-07: amber means we saw it); n = 1, one trade.
    head = obs(s.pricePerUnit, {
      unit: priceUnit(l.unit, currency),
      decimals: pd,
      observedAt: s.settledAt ?? s.matchedAt,
      sourceKind: s.settledAt ? 'transacted' : 'quote',
      method: '#corridor',
      n: s.settledAt ? 1 : undefined,
    })
  } else {
    head = obs(s ? s.units : l.units, { unit: quantityUnit(l.unit), decimals: qd, observedAt: s?.matchedAt ?? l.intakeAt, sourceKind: 'derived', quality: 'measured', method: '#market' })
  }
  const parties = `${l.sellerName} → ${s ? s.buyerName : t('today.sheet.noBuyer')}`

  /* ── 4 and 5 · the next step and the one action ─────────────────────────────────── */
  const done = (sheet: string) => `${sheet}${sheet.includes('?') ? '&' : '?'}done=1`
  const doneHref = done(p.selfHref)
  const staffStepUp = c('staff.fourEyes.stepUpFirst')
  const formLabels = { ...base, stepUp: staffStepUp }
  const tpl = (key: string) => t.raw(key) as string
  const moneyNode = (v: string | null) => (v === null ? '—' : <Money v={v} currency={currency} decimals={pd} />)

  let next: ReactNode = null
  let action: ReactNode = null
  switch (step) {
    case 'check':
      next = t('today.sheet.next.check')
      if (acts) action = <CheckCapacityForm listingId={l.id} label={t('today.action.check')} labels={formLabels} doneHref={doneHref} />
      break
    case 'ask':
      next = t('today.sheet.next.ask', { provider })
      if (acts) action = <ProviderAnswerForm listingId={l.id} label={t('pipeline.precheck')} labels={formLabels} doneHref={doneHref} />
      break
    case 'match':
      next = l.corridorFloor && l.corridorCeiling ? fillParts(tpl('today.sheet.next.match'), { low: moneyNode(l.corridorFloor), high: moneyNode(l.corridorCeiling) }) : t('today.row.match')
      if (acts && buyers) action = <ReadyBuyers buyers={buyers} listingId={l.id} labels={formLabels} doneHref={doneHref} t={t} rt={rt} c={c} />
      break
    case 'confirm_wait':
      next = fillParts(tpl('today.sheet.next.confirmWait'), { date: <Stamp iso={s?.buyerConfirmsBy ?? now} /> })
      break
    case 'letter': {
      const first = onFile[0]
      next = first ? t('today.sheet.next.letter', { person: first.personName, provider }) : t('today.row.letter', { provider })
      if (acts && s) {
        action = (
          <div className="flex flex-col gap-2">
            {first?.email ? (
              <p className="m-0 text-footnote text-muted-foreground [overflow-wrap:anywhere]" data-letter-to="">
                {t('authorities.letterTo', { email: first.email })}
              </p>
            ) : null}
            {/* 0609 (Round 4 · Part 2): a standing carve-out on file covers this slice, so the letter
                records the consent at once and the provider is told, not asked. */}
            {consent?.carveOutCovers ? (
              <p className="m-0 text-footnote text-muted-foreground" data-carve-out-letter-note="">
                {t('consents.carveOutLetterNote')}
              </p>
            ) : null}
            <SendLetterForm
              sliceId={s.id}
              people={onFile.map((a) => ({ id: a.id, personName: a.personName }))}
              labels={{ ...formLabels, person: t('consents.authority'), channel: t('consents.channel'), send: t('today.action.letter') }}
              channels={t.raw('states.consentChannel') as Readonly<Record<ConsentChannel, string>>}
              doneHref={doneHref}
            />
          </div>
        )
      }
      break
    }
    case 'no_person':
      next = t('today.row.noPerson', { provider })
      if (acts) {
        action = (
          <Button asChild className="self-start">
            <Link href={routes.desk.provider(l.provider)} className="plain">
              {t('today.action.addPerson')}
            </Link>
          </Button>
        )
      }
      break
    case 'answer':
      next = t('today.sheet.next.answer', { provider })
      if (acts && letter) {
        action = (
          <div className="flex flex-col gap-2">
            {/* SEC2-003 (H-7): the recorder sees where the letter went. */}
            {letter.email ? (
              <p className="m-0 text-footnote text-muted-foreground [overflow-wrap:anywhere]" data-letter-to="">
                {t('authorities.letterTo', { email: letter.email })}
              </p>
            ) : null}
            <ConsentAnswerForm
              consentRequestId={letter.id}
              labels={{
                ...formLabels,
                approved: t('today.sheet.answer.approved'),
                refuse: t('today.sheet.answer.refused'),
                refusedConsequence: x('deskConsent.recordNote'),
                record: t('consents.recordResponse'),
                responseDocument: t('consents.responseDocument'),
                providerDocument: t('consents.providerDocument'),
                providerDocumentHint: t('consents.providerDocumentHint'),
              }}
              doneHref={doneHref}
            />
          </div>
        )
      }
      break
    case 'deliver':
      next = t('today.sheet.next.deliver', { provider })
      if (acts && s) {
        action = (
          <RecordDeliveryForm
            sliceId={s.id}
            labels={{
              ...formLabels,
              record: t('today.action.deliver'),
              opProvisioned: t('executions.opProvisioned'),
              opBillingReattributed: t('executions.opBillingReattributed'),
              opObligationNetted: t('executions.opObligationNetted'),
              buyerProviderRef: t('executions.buyerProviderRef'),
              statementAmount: t('executions.statementAmount'),
              statementUnits: t('executions.statementUnits'),
            }}
            doneHref={doneHref}
          />
        )
      }
      break
    case 'payout':
      next = t('today.sheet.next.payout', { seller: l.sellerName })
      if (acts && s && settlement?.transferAmount) {
        // Never netted: the payout is |transfer amount| (lib/actions/transfers/core/settlement.ts).
        const amount = money(dec(settlement.transferAmount).abs().toString(), settlement.currency as Currency, 2)
        action = (
          <CoreActForm
            action={settleAction}
            sliceId={s.id}
            labels={coreLabels(x, c, t('today.action.payout'), staffStepUp, {
              title: t('today.sheet.payout.confirmTitle', { amount, seller: l.sellerName }),
              consequence: t('today.sheet.payout.confirm'),
              cancel: base.cancel,
            })}
            reasons={reasonsOf(x)}
            doneHref={doneHref}
          />
        )
      }
      break
    case 'payout_held':
      // The blocker's sentence REPLACES the button (§4.3.1): which stop it is, never why.
      next = held ? (
        <span data-code={block?.codes.filter((code) => code !== 'payout_past_deadline')[0]}>
          {(rt as unknown as (key: string, values: Record<string, string>) => string)(held.key, held.vars)}
        </span>
      ) : null
      break
    case 'proof':
      next = t('today.sheet.next.proof')
      if (acts && s) action = <CoreActForm action={completeEvidencePackAction} sliceId={s.id} labels={coreLabels(x, c, t('today.action.proof'), staffStepUp)} reasons={reasonsOf(x)} doneHref={doneHref} />
      break
    default:
      // Nothing here is the desk's: the one sentence is the "nothing" line below (walk loop 3: two said it).
      next = null
  }

  /* ── 6 · the folds ────────────────────────────────────────────────────────────────── */
  const details: KeyValueItem[] = [
    { label: x('settlement.side.seller'), value: l.sellerName },
    ...(s ? [{ label: x('settlement.side.buyer'), value: s.buyerName }] : []),
    { label: x('sheet.provider'), value: provider },
    {
      label: x('sheet.units'),
      value: <Figure o={obs(s ? s.units : l.unitsAvailable, { unit: quantityUnit(l.unit), decimals: qd, observedAt: s?.matchedAt ?? now, sourceKind: 'derived', quality: 'measured', method: '#market' })} where="desk:sheet:transfer:units" labels={fl} methodHref={methodHref} />,
    },
    { label: x('sheet.currency'), value: l.settlementCurrency },
    ...(s ? [{ label: rt('market-seller.detail.matchedAt'), value: <Stamp iso={s.matchedAt} /> }] : []),
    ...(s?.exitReason ? [{ label: x('sheet.exitReason'), value: <span data-code={s.exitReason}>{x.has(`reason.${s.exitReason}`) ? x(`reason.${s.exitReason}`, reasonValues(s.exitReason)) : s.exitReason}</span> }] : []),
  ]
  const buyerDeclined = matchListing?.lastDecline ?? null
  const exits: ReactNode[] = []
  if (!s && ['intake', 'attested', 'kyb_cleared', 'consent_precheck'].includes(l.state) && may('desk.listing.reject')) {
    exits.push(
      <RejectListingForm
        key="reject"
        listingId={l.id}
        labels={{ ...formLabels, reject: t('pipeline.reject'), rejectReason: t('pipeline.rejectReason'), confirmTitle: t('confirm.rejectTitle'), confirmConsequence: t('confirm.rejectConsequence') }}
        doneHref={doneHref}
      />,
    )
  }
  if (s && offerRefreeze) {
    exits.push(
      <div key="refreeze" className="flex flex-col gap-2" data-refreeze="">
        <p className="m-0 text-footnote text-muted-foreground">{t('today.sheet.refreeze.hint')}</p>
        <CoreActForm
          action={refreezeSettledPriceAction}
          sliceId={s.id}
          labels={coreLabels(x, c, t('today.sheet.refreeze.action'), staffStepUp, {
            title: t('today.sheet.refreeze.confirmTitle'),
            consequence: t('today.sheet.refreeze.confirm'),
            cancel: base.cancel,
          })}
          reasons={{ ...reasonsOf(x), step_up_required: t('refusals.step_up_required') }}
          fields={
            <Textarea name="reason" required maxLength={REFREEZE_REASON_MAX} rows={3} aria-label={t('today.sheet.refreeze.reason')} placeholder={t('today.sheet.refreeze.reason')} />
          }
          doneHref={doneHref}
        />
      </div>,
    )
  }
  if (s?.state === 'consented' && may('slice.exit.failed_execution')) {
    exits.push(
      <FailedDeliveryForm
        key="failed"
        sliceId={s.id}
        labels={{ ...formLabels, failedPath: t('executions.failedPath'), rejectReason: t('pipeline.rejectReason'), confirmTitle: t('confirm.failedExecutionTitle'), confirmConsequence: t('confirm.failedExecutionConsequence') }}
        doneHref={doneHref}
      />,
    )
  }

  const stations = progressOf({
    listing: l.state,
    slice: s?.state ?? null,
    reached: chain ? chain.events.filter((e) => e.lane === 'slice' || e.lane === 'listing').map((e) => e.to) : [],
  })
  const lastEvent = chain ? [...chain.events].sort((a, b) => (a.at < b.at ? 1 : -1))[0] : undefined
  const gloss = (lane: 'slice' | 'listing', code: string) => (st.has(`${lane}.${code}` as never) ? st(`${lane}.${code}` as never) : code)

  return (
    <div className="flex flex-col gap-5" data-desk-transfer-sheet data-template="record" data-step={step ?? 'none'} data-state={s?.state ?? l.state}>
      <ProgressLine
        stations={stations}
        labels={{
          label: x('sheet.progress.label'),
          word: (station: ProgressStation) => (station.lane === 'progress' ? x(`sheet.progress.${PROGRESS_WORD[station.key] ?? 'onOffer'}`) : gloss(station.lane, station.key)),
          stepOf: (n, total, station) => x('sheet.progress.stepOf', { n: count(n), total: count(total), station }),
          next: (station) => x('sheet.progress.next', { station }),
        }}
      />

      <div data-sheet-number="">
        <div className="text-display font-semibold">
          <Figure o={head} where="desk:sheet:transfer:headline" labels={fl} methodHref={methodHref} />
        </div>
        <p className="m-0 mt-0.5 text-footnote text-muted-foreground">{parties}</p>
      </div>

      <div className="flex flex-col gap-3" data-sheet-actions>
        {p.done ? (
          p.after === undefined ? (
            <p role="status" className="m-0 text-body text-foreground" data-decided="">
              {t('shared.done')}
            </p>
          ) : (
            <Decided status={t('shared.done')} next={p.after} last={c('staff.stepper.last')} />
          )
        ) : (
          <>
            {buyerDeclined ? (
              <p className="m-0 text-footnote text-muted-foreground" data-buyer-declined={buyerDeclined.reason ?? 'none'}>
                {t('consents.buyerDeclined', { reason: t(`consents.declineReason.${buyerDeclined.reason ?? 'none'}`) })}
              </p>
            ) : null}
            {next !== null ? (
              <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
                {next}
              </p>
            ) : null}
            {action ?? (
              <p className="m-0 text-footnote text-muted-foreground" data-sheet-nothing="">
                {x('sheet.nothing')}
              </p>
            )}
          </>
        )}
      </div>

      <div className="flex flex-col divide-y border-t [&>details]:py-3">
        {atMatch && buyers ? <NotReady buyers={buyers} t={t} x={x} /> : null}

        <Fold name="details" summary={x('sheet.fold.details')} hint={provider}>
          <div className="flex flex-col gap-3">
            <KeyValueList bordered={false} items={details} className="-mx-3.5" />
            <Fold name="codes" summary={c('details')} className="text-caption text-muted-foreground">
              <code translate="no" className="break-all">
                {[l.instrument, l.id, s?.id, letter?.id].filter(Boolean).join(' · ')}
              </code>
            </Fold>
          </div>
        </Fold>

        {s ? (
          <Fold name="proof" summary={x('sheet.fold.proof')} hint={evidence?.complete ? x('sheet.hint.proofComplete') : x('sheet.hint.proofPending')}>
            <div className="flex flex-col gap-4">
              <ConsentStatus view={consent} methodHref={methodHref} carveOutSentence={t('consents.recordedByCarveOut')} />
              <ExecutionChecklist view={execution} />
              <EvidencePackView view={evidence} methodHref={methodHref} variant="summary" />
            </div>
          </Fold>
        ) : null}

        {s && settlement ? (
          <Fold name="money" summary={x('sheet.fold.money')}>
            <SettlementSummary view={settlement} methodHref={methodHref} />
          </Fold>
        ) : null}

        {chain && chain.events.length > 0 ? (
          <Fold name="history" summary={x('sheet.fold.history')} hint={lastEvent ? <Stamp iso={lastEvent.at} mode="date" /> : null}>
            <History chain={chain} c={c} gloss={gloss} />
          </Fold>
        ) : null}

        {exits.length > 0 ? (
          <Fold name="more" summary={x('sheet.fold.more')}>
            <div className="flex flex-col gap-4">{exits}</div>
          </Fold>
        ) : null}
      </div>
    </div>
  )
}

/** The progress stations' words (`transfers.sheet.progress.*`), by the code each stands for. */
const PROGRESS_WORD: Record<string, string> = {
  listed: 'onOffer',
  matched: 'buyerFound',
  consent_requested: 'waiting',
  consented: 'approved',
  executed: 'delivered',
  settled: 'paid',
  printed: 'complete',
}

function reasonsOf(x: Tr): Record<string, string> {
  const out: Record<string, string> = {}
  for (const k of Object.keys(x.raw('reason') as Record<string, unknown>)) out[k] = x(`reason.${k}` as never, reasonValues(k) as never)
  return out
}

function coreLabels(x: Tr, c: Tr, submit: string, stepUp: string, confirm?: CoreActLabels['confirm']): CoreActLabels {
  return {
    submit,
    submitting: x('action.submitting'),
    done: x('action.done'),
    error: x('action.error'),
    refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
    stepUp,
    confirm,
  }
}

/* ── the match step: the ready buyers, and why the others are not ─────────────────────
   A buyer is READY when `buyerEligibility` (the Transfers core's own check, which `createMatch`
   runs again) names nothing missing. Its row is its name, how far it is verified (the tier's
   word, the code in `title`), and one Match; the first carries the sheet's one filled button. */
function ReadyBuyers({
  buyers,
  listingId,
  labels,
  doneHref,
  t,
  rt,
  c,
}: {
  buyers: CandidateBuyer[]
  listingId: string
  labels: Awaited<ReturnType<typeof deskFormLabels>> & { stepUp: string }
  doneHref: string
  t: Tr
  rt: Tr
  c: Tr
}) {
  const ready = buyers.filter((b) => b.missing.length === 0)
  if (ready.length === 0) return <p className="m-0 text-footnote text-muted-foreground">{t('matching.noCandidates')}</p>
  const tier = (code: string) => (rt.has(`admin.states.kybTier.${code}` as never) ? rt(`admin.states.kybTier.${code}` as never) : code)
  const row = (b: CandidateBuyer, i: number) => (
    <TableRow key={b.tenantId} data-buyer={b.tenantId}>
      <TableCell className="font-medium">{b.tenantName}</TableCell>
      <TableCell>
        <span title={b.kybTier} data-code={b.kybTier}>
          {tier(b.kybTier)}
        </span>
      </TableCell>
      <TableCell className="text-right">
        <MatchBuyerForm
          listingId={listingId}
          buyerTenantId={b.tenantId}
          first={i === 0}
          labels={{
            ...labels,
            match: t('today.sheet.match.submit'),
            confirmTitle: t('today.sheet.match.confirmTitle', { buyer: b.tenantName }),
            confirmConsequence: b.confirmsFirst ? t('matching.buyerConfirms') : t('today.sheet.match.confirm'),
            units: t('today.sheet.match.units'),
            agreedPrice: t('matching.agreedPrice'),
          }}
          doneHref={doneHref}
        />
      </TableCell>
    </TableRow>
  )
  const head = (
    <TableHeader>
      <TableRow>
        <TableHead>{t('today.sheet.match.buyer')}</TableHead>
        <TableHead>{t('today.sheet.match.tier')}</TableHead>
        <TableHead className="sr-only">{t('today.sheet.match.submit')}</TableHead>
      </TableRow>
    </TableHeader>
  )
  const rest = ready.slice(READY_SHOWN)
  return (
    <div className="flex flex-col gap-2" data-ready-buyers={ready.length}>
      <Table>
        {head}
        <TableBody>{ready.slice(0, READY_SHOWN).map(row)}</TableBody>
      </Table>
      {rest.length > 0 ? (
        <Fold name="more-buyers" summary={c('staff.rowsMore', { n: count(rest.length) })}>
          <Table>
            <TableBody>{rest.map((b, i) => row(b, READY_SHOWN + i))}</TableBody>
          </Table>
        </Fold>
      ) : null}
    </div>
  )
}

/** "Why 16 buyers are not ready" — each by name, with what it still lacks in words. */
function NotReady({ buyers, t, x }: { buyers: CandidateBuyer[]; t: Tr; x: Tr }) {
  const notReady = buyers.filter((b) => b.missing.length > 0)
  if (notReady.length === 0) return null
  return (
    <Fold
      name="not-ready"
      summary={notReady.length === 1 ? t('today.sheet.match.notReadyOne') : t('today.sheet.match.notReady', { n: count(notReady.length) })}
    >
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-footnote">
        {notReady.map((b) => (
          <li key={b.tenantId} data-buyer={b.tenantId}>
            <span className="font-medium text-foreground">{b.tenantName}</span>
            <span className="text-muted-foreground">
              {' · '}
              {b.missing.map((code) => (x.has(`reason.${code}`) ? x(`reason.${code}`, reasonValues(code)) : code)).join(' ')}
            </span>
          </li>
        ))}
      </ul>
    </Fold>
  )
}

/* ── the history ─────────────────────────────────────────────────────────────────────────
   Grey rows, newest first: a state is its word, never a chip; the ladder row is the better
   telling of a transition, so its audit copy goes; another lane reads as its lane's word, the
   code in `title` and `data-code`. */
function History({ chain, c, gloss }: { chain: Chain; c: Tr; gloss: (lane: 'slice' | 'listing', code: string) => string }) {
  const events = chain.events
    .filter((e) => !(e.lane === 'audit' && /^(listing|slice)\.transition\./.test(e.to)))
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
  return (
    <ol className="m-0 list-none p-0" data-history="">
      {events.map((e, i) => (
        <li key={`${e.lane}-${e.subjectId}-${e.at}-${e.to}-${i}`} className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 border-b py-2 text-footnote text-muted-foreground last:border-b-0">
          <span className="text-foreground" data-code={e.to} title={e.to}>
            {e.lane === 'listing' || e.lane === 'slice' ? gloss(e.lane, e.to) : c(`thread.lane.${e.lane}`)}
          </span>
          <span className="ml-auto whitespace-nowrap">
            <Stamp iso={e.at} />
          </span>
        </li>
      ))}
    </ol>
  )
}
