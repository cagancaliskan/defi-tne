/* One halt's record (Wave 5, W5-L3, 26 Sep 2026; w5-staff-lists.md §5.5 `halt`, W5-6, W5-14;
   BUILD-SPEC-W3-7 V12) — over To do (`/compliance?sheet=halt&id=`) and over the halts page
   (`routes.compliance.haltSheet(id)`); Admin › Health's halt rows open the second.

     Halt · Every payout  [Halt in force]
     Every payout stays stopped until one person asks and a second approves.   the next step
     [Ask to restore…]                                          a holder of `halt.restore`
       — or, once someone asked —
     What · Asked by · Asked on · Why                           the two-person check (X2):
     [Return…]  [██ Approve and apply ██]                       a second person restores it
     ▸ Why halted                                               the trigger, who, since when

   EVERY HALT IS LISTED; NOT EVERY HALT IS EXPLAINED (ADR-0012; lib/queries/compliance/halts.ts).
   A seat that reads a halt's scope and times only (ops_admin, on a halt it could not have called)
   gets exactly those and "Not shown to your role" — no target, no trigger, no people, no restore
   chain, because the read never selected them. Its sheet has nothing to press. */
import { getTranslations } from 'next-intl/server'

import { KeyValueList, type KeyValueItem } from '@/components/app/key-value-list'
import { fourEyesLabels, sheetRefusalLabels } from '@/components/compliance/decision-labels'
import { ApproveAndApplyForm, AskRestoreForm, ReturnRequestForm } from '@/components/compliance/four-eyes-forms'
import { Stamp, StateChip } from '@/components/figure'
import { FourEyesReview, type FourEyesViewer } from '@/components/staff/four-eyes-review'
import { approveAndApplyHaltRestoreAction, requestHaltRestoreAction, returnHaltRestoreAction } from '@/lib/actions/compliance/halts'
import { can } from '@/lib/auth/access'
import { approversFor } from '@/lib/queries/compliance/approvers'
import { halts } from '@/lib/queries/compliance/halts'
import { ItemRecord, MissingSheet, SheetFrame, SheetTitle, type SheetFold } from './item'
import type { ComplianceSheetProps } from './types'

export async function HaltSheet({ p }: { p: ComplianceSheetProps }) {
  const [t, c, data] = await Promise.all([getTranslations('compliance'), getTranslations('common'), halts(p.session)])
  const h = data.open.find((x) => x.id === p.id) ?? data.restored.find((x) => x.id === p.id)
  if (!h) return <MissingSheet p={p} />
  const scope = c(`staff.halt.scope.${h.scope}` as never)
  const inForce = h.restoredAt === null
  const status = inForce ? (
    <StateChip code="halt_in_force" gloss={c('staff.chip.halt')} tone="refused" />
  ) : (
    <StateChip code="restored" gloss={t('halts.restored')} tone="done" />
  )
  const title = <SheetTitle name={`${t('todo.kind.halt')} · ${scope}`} />

  // Scope and times only: nothing more was read, so nothing more is drawn.
  if (!h.seen) {
    return (
      <SheetFrame p={p} title={title} status={status}>
        <ItemRecord
          data-template="record"
          kind="halt"
          data-sheet-next={null}
          evidence={<KeyValueList items={[{ label: t('halts.field.scope'), value: scope }, { label: t('halts.open'), value: <Stamp iso={h.haltedAt} mode="stamp" /> }]} />}
          data-sheet-nothing={t('halts.withheld')}
        />
      </SheetFrame>
    )
  }

  const whyHalted: KeyValueItem[] = [
    { label: t('halts.field.scope'), value: scope, description: h.scopeName ?? undefined },
    { label: t('halts.field.trigger'), value: h.trigger ? h.trigger : '—' },
    { label: t('halts.haltedBy'), value: h.haltedByName ?? '—', description: <Stamp iso={h.haltedAt} mode="stamp" /> },
    ...(h.restoredAt ? [{ label: t('halts.restoredAt'), value: <Stamp iso={h.restoredAt} mode="stamp" /> }] : []),
  ]
  const folds: SheetFold[] = [{ name: 'why-halted', summary: t('todo.fold.whyHalted'), content: <KeyValueList items={whyHalted} /> }]

  if (!inForce) {
    return (
      <SheetFrame p={p} title={title} status={status}>
        <ItemRecord data-template="record" kind="halt" data-sheet-next={null} data-sheet-nothing={t('halts.restoredNotice')} folds={folds} />
      </SheetFrame>
    )
  }

  const mayRestore = can(p.session, 'halt.restore')
  const requestId = h.restoreFourEyesActionId ?? null
  const requestedBy = h.restoreRequestedById ?? null

  // No one has asked yet: the first person's half.
  if (requestId === null) {
    const labels = mayRestore
      ? {
          ...(await sheetRefusalLabels(p.locale, p.selfHref)),
          ask: t('todo.outcome.askRestore'),
          title: t('halts.requestRestore'),
          consequence: t('todo.next.halt', { scope }),
          reason: c('staff.fourEyes.reason'),
          cancel: c('staff.fourEyes.cancel'),
          submitting: t('shared.submitting'),
          requested: t('halts.requestedNotice'),
        }
      : null
    return (
      <SheetFrame p={p} title={title} status={status}>
        <ItemRecord
          data-template="record"
          kind="halt"
          data-sheet-next={t('todo.next.halt', { scope })}
          action={labels ? <AskRestoreForm action={requestHaltRestoreAction} haltId={h.id} labels={labels} doneHref={p.selfHref} /> : undefined}
          folds={folds}
        />
      </SheetFrame>
    )
  }

  // Someone asked: the two-person check.
  const viewer: FourEyesViewer = requestedBy === p.session.userId ? 'requester' : mayRestore ? 'checker' : 'excluded'
  const approvers = viewer === 'checker' ? [] : await approversFor(p.session, 'halt.restore', 'halt_restore', requestedBy)
  const labels = viewer === 'checker' ? await fourEyesLabels(p.locale, p.selfHref) : null
  const summary: KeyValueItem[] = [
    { label: c('staff.fourEyes.what'), value: `${t('todo.kind.restore')} · ${scope}` },
    { label: c('staff.fourEyes.askedBy'), value: h.restoreRequestedByName ?? '—' },
    ...(h.restoreRequestedAt ? [{ label: c('staff.fourEyes.askedOn'), value: <Stamp iso={h.restoreRequestedAt} mode="stamp" /> }] : []),
    ...(h.restoreNote ? [{ label: c('staff.fourEyes.why'), value: h.restoreNote }] : []),
  ]
  return (
    <SheetFrame p={p} title={title} status={status}>
      <ItemRecord
        data-template="record"
        kind="halt"
        data-sheet-next={viewer === 'checker' ? t('todo.next.fourEyes') : null}
        action={
          <FourEyesReview
            locale={p.locale}
            summary={summary}
            viewer={viewer}
            approvers={approvers}
            returnForm={labels ? <ReturnRequestForm action={returnHaltRestoreAction} fourEyesActionId={requestId} labels={labels} doneHref={p.selfHref} /> : null}
            approveForm={labels ? <ApproveAndApplyForm action={approveAndApplyHaltRestoreAction} fourEyesActionId={requestId} labels={labels} doneHref={p.selfHref} /> : null}
          />
        }
        folds={folds}
      />
    </SheetFrame>
  )
}
