/* The small forms of Account › Security: sign one session out, sign every other session out,
   "This wasn't me", sign the trading prohibition, leave an organisation.

   Each is one control that posts one Server Action (lib/actions/auth/{members,password,
   trading-prohibition}.ts — all self-service, `permission: null`, refused under impersonation
   and allowed under a hold). What cannot be taken back asks first (<ConfirmSubmit>) and says
   what it takes with it. A success re-reads the page, or follows the action's `to` when the
   session it ran in is gone (This wasn't me, Leave). */
'use client'

import { useEffect } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { SubmitButton } from '@/components/app/submit-button'
import { IDLE, type ActionState } from '@/components/auth/action-state'
import { useRouter } from '@/i18n/navigation'
import { leaveOrganizationAction, revokeOtherSessionsAction, revokeSessionAction } from '@/lib/actions/auth/members'
import { reportNotMeAction } from '@/lib/actions/auth/password'
import { signTradingProhibitionAction } from '@/lib/actions/auth/trading-prohibition'
import { AccountBanner, NavigateOnOk, fieldMessage } from './account-banner'
import type { ActivityLabels, CommonLabels, LeaveLabels, ProhibitionLabels, SessionLabels } from './labels'
import { useKeyedAction } from './use-keyed-action'

type Locale = 'en' | 'tr'

/** Re-read the page once an action answers ok. */
function useRefreshOnOk(state: ActionState): void {
  const router = useRouter()
  const ok = state.status === 'ok'
  useEffect(() => {
    if (ok) router.refresh()
  }, [ok, state, router])
}

function Hidden({ keyValue, locale, fields }: { keyValue: string; locale: Locale; fields?: Readonly<Record<string, string>> }) {
  return (
    <>
      <input type="hidden" name="idempotencyKey" value={keyValue} />
      <input type="hidden" name="locale" value={locale} />
      {fields ? Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />) : null}
    </>
  )
}

/** One session's "Sign out". The browser holds the session's id, never its token. */
export function RevokeSessionButton({ locale, sessionId, labels, common }: { locale: Locale; sessionId: string; labels: SessionLabels; common: CommonLabels }) {
  const { state, formAction, key } = useKeyedAction(revokeSessionAction, IDLE)
  useRefreshOnOk(state)
  return (
    <form action={formAction} noValidate className="flex flex-col items-end">
      <Hidden keyValue={key} locale={locale} fields={{ sessionId }} />
      <AccountBanner state={state} common={common} done={{ session_revoked: labels.signedOut }} errors={{ not_found: labels.gone }} />
      {state.status === 'ok' ? null : <SubmitButton label={labels.signOut} pendingLabel={common.working} variant="outline" size="sm" />}
    </form>
  )
}

/** "Sign out everywhere else". */
export function RevokeOthersForm({ locale, labels, common }: { locale: Locale; labels: SessionLabels; common: CommonLabels }) {
  const { state, formAction, key } = useKeyedAction(revokeOtherSessionsAction, IDLE)
  useRefreshOnOk(state)
  return (
    <form action={formAction} noValidate className="flex flex-col items-start">
      <Hidden keyValue={key} locale={locale} />
      <AccountBanner state={state} common={common} done={{ sessions_revoked: labels.everywhereElseDone }} />
      <ConfirmSubmit
        testId="sessions-revoke-others"
        labels={{ title: labels.everywhereElseTitle, consequence: labels.everywhereElseBody, trigger: labels.everywhereElse, cancel: common.cancel }}
      >
        <SubmitButton label={labels.everywhereElse} pendingLabel={common.working} size="sm" />
      </ConfirmSubmit>
    </form>
  )
}

/** "This wasn't me": every session ends (this one too), a reset link goes to the account's own
 *  address, and T&E is told. The action answers `to: /login`. */
export function NotMeForm({ locale, labels, common }: { locale: Locale; labels: ActivityLabels; common: CommonLabels }) {
  const { state, formAction, key } = useKeyedAction(reportNotMeAction, IDLE)
  const to = state.status === 'ok' ? state.to : undefined
  return (
    <form action={formAction} noValidate className="flex flex-col items-start">
      {to ? <NavigateOnOk to={to} /> : null}
      <Hidden keyValue={key} locale={locale} />
      <AccountBanner state={state} common={common} />
      <ConfirmSubmit testId="activity-not-me" labels={{ title: labels.notMeTitle, consequence: labels.notMeBody, trigger: labels.notMe, cancel: common.cancel }}>
        <SubmitButton label={labels.notMe} pendingLabel={common.working} size="sm" />
      </ConfirmSubmit>
    </form>
  )
}

/** GOV4: tick and sign. One record per staff or index seat the person holds. */
export function SignProhibitionForm({ locale, statementVersion, labels, common }: { locale: Locale; statementVersion: string; labels: ProhibitionLabels; common: CommonLabels }) {
  const { state, formAction, key } = useKeyedAction(signTradingProhibitionAction, IDLE)
  useRefreshOnOk(state)
  const missing = fieldMessage(state, 'accept', labels.acceptMissing)
  return (
    <form action={formAction} noValidate className="flex flex-col items-start gap-2">
      <Hidden keyValue={key} locale={locale} fields={{ statementVersion }} />
      <AccountBanner state={state} common={common} done={{ trading_prohibition_signed: labels.signed }} />
      <label className="flex min-h-[24px] items-center gap-2 text-body">
        <input type="checkbox" name="accept" value="on" className="size-4 shrink-0 accent-primary" aria-invalid={missing ? true : undefined} />
        {labels.accept}
      </label>
      {missing ? (
        <p role="alert" className="m-0 text-footnote text-destructive">
          {missing}
        </p>
      ) : null}
      <SubmitButton label={labels.sign} pendingLabel={common.working} size="sm" />
    </form>
  )
}

/** Leave one organisation. The last owner is refused (`last_owner`); a success answers `to: /`. */
export function LeaveForm({
  locale,
  organizationId,
  title,
  labels,
  common,
}: {
  locale: Locale
  organizationId: string
  /** "Leave Northwind?" — built by the page with the organisation's name. */
  title: string
  labels: LeaveLabels
  common: CommonLabels
}) {
  const { state, formAction, key } = useKeyedAction(leaveOrganizationAction, IDLE)
  const to = state.status === 'ok' ? state.to : undefined
  return (
    <form action={formAction} noValidate className="flex flex-col items-end">
      {to ? <NavigateOnOk to={to} /> : null}
      <Hidden keyValue={key} locale={locale} fields={{ organizationId }} />
      <AccountBanner state={state} common={common} done={{ left: labels.left }} />
      <ConfirmSubmit labels={{ title, consequence: labels.leaveBody, trigger: labels.leave, cancel: common.cancel }}>
        <SubmitButton label={labels.leave} pendingLabel={common.working} size="sm" />
      </ConfirmSubmit>
    </form>
  )
}
