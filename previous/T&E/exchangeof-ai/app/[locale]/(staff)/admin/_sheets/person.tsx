/* Admin › Organisations › People › one person (`?view=people&sheet=person&id=`; Wave 6, W6-L3,
   26 Sep 2026; w6-staff-merges.md §6.9; founder Q-F2, Q-F3).

     ┌ Dana Whitfield ─────────────────────────── [Active]   × ┐
     │ Organisation   Northwind Systems Inc
     │ Role           Owner
     │ Why are you opening this person's details?   [data-sheet-next]
     │ d•••@northwind.example   [ Open details ]  → a reason → the whole address
     │ ▸ More   Block sign-in… · Reset two-step sign-in… · View as this person…
     └──────────────────────────────────────────────────────────────────┘

   THE REASON COMES FIRST. What the list already showed — the name, the organisation, the role and
   the standing, from the search row the page read — is repeated; anything more asks why:
   "Open details" takes a reason (three to two hundred characters) into the existing audited
   reveal (`revealEmailAction`: its row is written first and is required, twenty an hour per
   operator, SEC2-015) and answers with the whole address. The person's sessions and memberships
   need a read by id that does not exist yet (hand-off to the SR2 owner); they are not drawn.

   The page hands the sheet the person's row from the search it is showing (the sealed `?s=`) or
   from the stale-prohibition list — never a second read. A sheet opened with no such row (a
   pasted link) still asks the reason and reveals the address; it offers no act, because it
   cannot know which acts would not refuse.

   THE ACTS, WHERE THEY CAN SUCCEED (LP-3 as built, SEC-011, SEC-014). Block or allow sign-in,
   reset two-step sign-in and "View as this person…" sit in the sheet's More fold, each in its own
   form behind its confirm, and each drawn only where it would not refuse: never Block on the
   administrator's own row (`cannot_suspend_self`), never a reset on their own or with nothing to
   reset (`mfa_reset_self`), never "View as" unless every seat the person holds is a customer's
   (`impersonationTargetRefusal`, the action's own predicate). */
import { getTranslations } from 'next-intl/server'

import { AdminForm, SubmitButton } from '@/components/admin/admin-form'
import { adminFormLabels, ownRemedies } from '@/components/admin/form-labels'
import { roleName } from '@/components/admin/glosses'
import { ImpersonateButton } from '@/components/admin/impersonate-button'
import { RevealEmail } from '@/components/admin/reveal-email'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { EmptyState } from '@/components/app/empty-state'
import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { RouteSheet } from '@/components/app/route-sheet'
import { StateChip } from '@/components/figure/state-chip'
import { userStatusTone } from '@/components/figure/state-groups'
import type { Locale } from '@/i18n/routing'
import { impersonationTargetRefusal } from '@/lib/actions/auth/guard'
import { resetTwoStepAction, setUserStatusAction } from '@/lib/actions/admin/users'
import type { AppSession } from '@/lib/auth/session'
import { isUuid } from '@/lib/ids'
import type { AdminUserRow } from '@/lib/queries/admin/users'

export type AdminPersonSheetProps = {
  session: AppSession
  locale: Locale
  id: string
  /** The person's row from the search or the stale list the page is showing, or null. */
  row: AdminUserRow | null
  closeHref: string
  selfHref: string
}

export async function AdminPersonSheet(p: AdminPersonSheetProps) {
  const [t, c, a, x] = await Promise.all([getTranslations('admin'), getTranslations('common'), getTranslations('auth'), getTranslations('transfers')])
  const row = p.row
  const formLabels = await adminFormLabels(p.locale, p.selfHref)
  const revealLabels = {
    trigger: t('people.open'),
    title: t('people.openReason'),
    consequence: t('users.showEmailConsequence'),
    reason: t('users.impersonateReason'),
    reasonHint: t('users.impersonateReasonHint'),
    submit: t('people.open'),
    pending: t('shared.submitting'),
    cancel: t('shared.cancel'),
  }
  const self = p.session.userId
  const refusalLabels = { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }

  const acts = row
    ? {
        status: row.status === 'suspended' || row.userId !== self,
        reset: row.twoStepEnabled && row.userId !== self,
        viewAs: impersonationTargetRefusal(row.seatOrgTypes) === null,
      }
    : null
  const anyAct = acts !== null && (acts.status || acts.reset || acts.viewAs)

  return (
    <RouteSheet
      kind="person"
      id={p.id}
      closeHref={p.closeHref}
      title={row ? row.name : t('users.title')}
      status={row ? <StateChip code={row.status} gloss={t(`users.statusShort.${row.status}`)} tone={userStatusTone(row.status)} /> : undefined}
      description={t('people.openReason')}
      descriptionHidden
      closeLabel={c('sheet.close')}
    >
      {/* An id that is no person's is "not found" — never a reveal form for a malformed id. */}
      {!isUuid(p.id) ? (
        <EmptyState sentence={t('shared.notFound')} />
      ) : (
      <div className="flex flex-col gap-5" data-admin-person-sheet={p.id} data-template="record">
        {row ? (
          <KeyValueList
            bordered={false}
            className="-mx-3.5"
            items={[
              { label: t('users.org'), value: row.organizationName ?? '—' },
              { label: t('users.role'), value: row.role ? <span title={row.role} data-code={row.role}>{roleName(t, row.role)}</span> : '—' },
            ]}
          />
        ) : null}

        <div className="flex flex-col gap-2">
          <p className="m-0 max-w-[60ch] text-body" data-sheet-next="">
            {t('people.openReason')}
          </p>
          <RevealEmail userId={p.id} masked={row?.emailMasked} labels={revealLabels} formLabels={formLabels} />
        </div>

        {anyAct && row && acts ? (
          <div className="flex flex-col divide-y border-t [&>details]:py-3">
            <Fold name="more" summary={x('sheet.fold.more')}>
              <div className="grid grid-cols-1 justify-items-start gap-3">
                {acts.status ? (
                  <AdminForm action={setUserStatusAction} hidden={{ userId: row.userId, status: row.status === 'suspended' ? 'active' : 'suspended' }} labels={formLabels}>
                    {row.status === 'suspended' ? (
                      <SubmitButton label={t('users.reactivate')} pendingLabel={t('shared.submitting')} size="sm" />
                    ) : (
                      <ConfirmSubmit
                        testId={`block-${row.userId}`}
                        labels={{ title: t('users.suspendConfirmTitle'), consequence: t('users.suspendConfirmConsequence'), trigger: t('people.row.block'), cancel: t('shared.cancel') }}
                      >
                        <SubmitButton label={t('users.suspend')} pendingLabel={t('shared.submitting')} size="sm" />
                      </ConfirmSubmit>
                    )}
                  </AdminForm>
                ) : null}
                {acts.reset ? (
                  <AdminForm action={resetTwoStepAction} hidden={{ userId: row.userId }} labels={formLabels}>
                    <ConfirmSubmit
                      testId={`reset-two-step-${row.userId}`}
                      labels={{ title: t('users.resetTwoStepTitle'), consequence: t('users.resetTwoStepConsequence'), trigger: t('people.row.resetTwoStep'), cancel: t('shared.cancel') }}
                    >
                      <SubmitButton label={t('users.resetTwoStepSubmit')} pendingLabel={t('shared.submitting')} size="sm" />
                    </ConfirmSubmit>
                  </AdminForm>
                ) : null}
                {acts.viewAs ? (
                  <ImpersonateButton
                    userId={row.userId}
                    locale={p.locale === 'tr' ? 'tr' : 'en'}
                    label={t('people.row.viewAs')}
                    pendingLabel={t('shared.submitting')}
                    messages={{ ...formLabels.refused, impersonation_refused: a('guard.impersonationTargetRefused'), barrier_crossing: a('guard.impersonationBarrier'), fallback: t('shared.genericError') }}
                    refusalLabels={refusalLabels}
                    confirm={{
                      title: t('users.impersonateTitle'),
                      consequence: t('users.impersonateConsequence'),
                      reason: t('users.impersonateReason'),
                      reasonHint: t('users.impersonateReasonHint'),
                      cancel: t('shared.cancel'),
                    }}
                    remedies={await ownRemedies(p.locale, p.selfHref)}
                  />
                ) : null}
              </div>
            </Fold>
          </div>
        ) : null}
      </div>
      )}
    </RouteSheet>
  )
}
