/* Account › Security, drawn (SECURITY-R1 SEC-036, SEC-011, SEC-014, SEC-015, SEC-034, SEC-066).

   One card per thing a person owns about their sign-in, each saying one fact and offering one
   action — never every fact at once (the founder, 24 Sep 2026):

     Password               when it was last changed · Change password
     Two-step sign-in       On / Off, and "Required for your role." · Turn on / New recovery
                            codes / Turn off (only when no seat requires it)
     Passkeys               each passkey, added and last used · Remove; Add a passkey when
                            two-step sign-in is on (Round 4 · Part 2, debt #3; founder Q4 —
                            components/auth/passkeys.tsx)
     Where you're signed in one line per browser in words, "This browser", "Exchange of AI
                            support" for an impersonation, last active · Sign out; and Sign out
                            everywhere else when there is somewhere else
     Recent activity        the last ten things that happened to this sign-in, in words · This
                            wasn't me
     Trading prohibition    staff and index seats only (GOV4): the statement, when it was signed
                            · Sign, when it is due
     Your organisations     each seat · Leave

   A HELD session sees the card that lifts its hold FIRST, under one sentence saying why
   (`mfa_enrolment` → two-step; `trading_prohibition` → the prohibition). An IMPERSONATED session
   reads everything and is offered nothing: every action here refuses it, and the person's own
   password and sessions are theirs to change. A region with nothing in it is not drawn.

   The data is read by the page (lib/queries/account/security.ts, lib/auth/mfa.ts) and handed
   in, so this renders from props and the tests render it without a database. */
import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'

import { Panel } from '@/components/app/panel'
import { Stamp } from '@/components/figure/stamp'
import { PasskeysCard } from '@/components/auth/passkeys'
import type { TwoStepState } from '@/lib/auth/mfa'
import type { PasskeyRow } from '@/lib/auth/passkey-policy'
import type { SessionHold } from '@/lib/auth/session'
import type { AccountSession, ProhibitionSeat, SecurityEvent } from '@/lib/queries/account/security'
import { LeaveForm, NotMeForm, RevokeOthersForm, RevokeSessionButton, SignProhibitionForm } from './forms'
import { commonLabels, type ActivityLabels, type LeaveLabels, type PasswordLabels, type ProhibitionLabels, type SessionLabels, type TwoStepLabels } from './labels'
import { PasswordForm } from './password-form'
import { NewRecoveryCodes, TurnOffTwoStep, TwoStepSetup } from './two-step'

/** The version label recorded with a signature (founder question 8: the wording is counsel's).
 *  A new text gets a new label, so a later change is traceable on the audit row. */
export const PROHIBITION_STATEMENT_VERSION = 'gov4-draft'

export type SecurityViewProps = {
  locale: 'en' | 'tr'
  email: string
  impersonating: boolean
  hold: SessionHold | null
  passwordChangedAt: string | null
  twoStep: TwoStepState
  sessions: AccountSession[] | null
  events: SecurityEvent[] | null
  prohibition: ProhibitionSeat[]
  organisations: { id: string; name: string }[]
  /** The person's passkeys (lib/auth/passkey-policy.ts `passkeysOf`; null: unreadable). Absent:
   *  the card is not drawn (a caller that does not read them). */
  passkeys?: PasskeyRow[] | null
}

export async function SecurityView(p: SecurityViewProps) {
  const t = await getTranslations('account')
  const common = await commonLabels()
  const acting = !p.impersonating

  const passwordLabels: PasswordLabels = {
    open: t('password.open'),
    current: t('password.current'),
    next: t('password.next'),
    nextHint: t('password.nextHint'),
    submit: t('password.submit'),
    done: t('password.done'),
    missingCurrent: t('password.missingCurrent'),
    tooShort: t('password.tooShort'),
  }
  const twoStepLabels: TwoStepLabels = {
    turnOn: t('twoStep.turnOn'),
    newCodes: t('twoStep.newCodes'),
    turnOff: t('twoStep.turnOff'),
    password: t('twoStep.password'),
    missingPassword: t('twoStep.missingPassword'),
    continue: t('twoStep.continue'),
    scan: t('twoStep.scan'),
    qrLabel: t('twoStep.qrLabel'),
    keyLabel: t('twoStep.keyLabel'),
    code: t('twoStep.code'),
    codeHint: t('twoStep.codeHint'),
    confirmCode: t('twoStep.confirmCode'),
    missingCode: t('twoStep.missingCode'),
    confirm: t('twoStep.confirm'),
    codesHeading: t('twoStep.codesHeading'),
    codesBody: t('twoStep.codesBody'),
    download: t('twoStep.download'),
    copy: t('twoStep.copy'),
    copied: t('twoStep.copied'),
    saved: t('twoStep.saved'),
    savedMissing: t('twoStep.savedMissing'),
    finish: t('twoStep.finish'),
    fileTitle: t('twoStep.fileTitle'),
    fileBody: t('twoStep.fileBody'),
    offSubmit: t('twoStep.offSubmit'),
    newCodesSubmit: t('twoStep.newCodesSubmit'),
  }
  const sessionLabels: SessionLabels = {
    signOut: t('sessions.signOut'),
    signedOut: t('sessions.signedOut'),
    gone: t('sessions.gone'),
    everywhereElse: t('sessions.everywhereElse'),
    everywhereElseTitle: t('sessions.everywhereElseTitle'),
    everywhereElseBody: t('sessions.everywhereElseBody'),
    everywhereElseDone: t('sessions.everywhereElseDone'),
  }
  const activityLabels: ActivityLabels = { notMe: t('activity.notMe'), notMeTitle: t('activity.notMeTitle'), notMeBody: t('activity.notMeBody') }
  const prohibitionLabels: ProhibitionLabels = {
    accept: t('prohibition.accept'),
    acceptMissing: t('prohibition.acceptMissing'),
    sign: t('prohibition.sign'),
    signed: t('prohibition.signed'),
  }
  const leaveLabels: LeaveLabels = { leave: t('organisations.leave'), leaveBody: t('organisations.leaveBody'), left: t('organisations.left') }

  // ── the cards ───────────────────────────────────────────────────────────

  const password = (
    <Panel key="password" title={t('password.heading')} id="password">
      {p.passwordChangedAt ? (
        <p className="mt-0 text-muted-foreground" data-password-changed>
          {t('password.lastChanged')} <Stamp iso={p.passwordChangedAt} mode="date" />
        </p>
      ) : null}
      {acting ? <PasswordForm locale={p.locale} labels={passwordLabels} common={common} /> : null}
    </Panel>
  )

  const twoStep = (
    <Panel key="two-step" title={t('twoStep.heading')} id="two-step">
      <p className="mt-0" data-two-step-state={p.twoStep.enabled ? 'on' : 'off'}>
        {p.twoStep.enabled ? t('twoStep.on') : t('twoStep.off')}
      </p>
      {p.twoStep.required ? <p className="mt-0 text-muted-foreground" data-two-step-required>{t('twoStep.required')}</p> : null}
      {acting ? (
        <div className="flex flex-wrap items-start gap-2">
          {/* One component in both states: turning it on re-renders this page before the
              recovery codes are shown, and the wizard holding them must not unmount
              (components/account/two-step.tsx `TwoStepSetup`). */}
          <TwoStepSetup locale={p.locale} email={p.email} labels={twoStepLabels} common={common} enabled={p.twoStep.enabled}>
            {p.twoStep.enabled ? (
              <>
                <NewRecoveryCodes locale={p.locale} email={p.email} labels={twoStepLabels} common={common} />
                {p.twoStep.canTurnOff ? <TurnOffTwoStep locale={p.locale} labels={twoStepLabels} common={common} /> : null}
              </>
            ) : null}
          </TwoStepSetup>
        </div>
      ) : null}
    </Panel>
  )

  const passkeys =
    p.passkeys === undefined ? null : <PasskeysCard key="passkeys" locale={p.locale} passkeys={p.passkeys} twoStepOn={p.twoStep.enabled} acting={acting} />

  const sessions =
    p.sessions === null ? (
      <Panel key="sessions" title={t('sessions.heading')} id="sessions">
        <p className="mt-0 text-muted-foreground">{t('sessions.unreadable')}</p>
        {acting ? <RevokeOthersForm locale={p.locale} labels={sessionLabels} common={common} /> : null}
      </Panel>
    ) : p.sessions.length === 0 ? null : (
      <Panel key="sessions" title={t('sessions.heading')} id="sessions">
        <ul className="m-0 list-none divide-y divide-border p-0" data-sessions>
          {p.sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5" data-session={s.current ? 'current' : s.support ? 'support' : 'other'}>
              <div className="min-w-0">
                <p className="m-0 font-medium">
                  {s.support ? t('sessions.support') : (s.device ?? t('sessions.unknownDevice'))}
                  {s.current ? <span className="ml-2 text-footnote font-normal text-muted-foreground">{t('sessions.thisBrowser')}</span> : null}
                </p>
                <p className="m-0 text-footnote text-muted-foreground">
                  {t('sessions.lastActive')} <Stamp iso={s.lastActiveAt} />
                </p>
              </div>
              {acting && !s.current ? <RevokeSessionButton locale={p.locale} sessionId={s.id} labels={sessionLabels} common={common} /> : null}
            </li>
          ))}
        </ul>
        {acting && p.sessions.length >= 2 ? (
          <div className="mt-3">
            <RevokeOthersForm locale={p.locale} labels={sessionLabels} common={common} />
          </div>
        ) : null}
      </Panel>
    )

  const activity =
    p.events === null ? (
      <Panel key="activity" title={t('activity.heading')} id="activity">
        <p className="mt-0 text-muted-foreground">{t('activity.unreadable')}</p>
      </Panel>
    ) : p.events.length === 0 ? null : (
      <Panel key="activity" title={t('activity.heading')} id="activity">
        <ul className="m-0 list-none divide-y divide-border p-0" data-activity>
          {p.events.map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2" data-event={e.kind}>
              <span>{t(`activity.kinds.${e.kind}`)}</span>
              <Stamp iso={e.at} className="text-footnote text-muted-foreground" />
            </li>
          ))}
        </ul>
        {acting ? (
          <div className="mt-3">
            <NotMeForm locale={p.locale} labels={activityLabels} common={common} />
          </div>
        ) : null}
      </Panel>
    )

  const due = p.prohibition.some((s) => !s.fresh)
  const prohibition =
    p.prohibition.length === 0 ? null : (
      <Panel key="prohibition" title={t('prohibition.heading')} id="trading-prohibition">
        {/* The statement is a legal text (`account.prohibition.statement`, tests/unit/messages/legal-keys.ts):
            marked as the act it is, so it is read whole where it is and counted as no prose. */}
        <div data-legal-act="trading_prohibition" className="mb-3">
          <p className="m-0">{t('prohibition.statement')}</p>
        </div>
        <ul className="m-0 mb-3 list-none p-0" data-prohibition>
          {p.prohibition.map((s) => (
            <li key={s.organizationId} className="text-footnote text-muted-foreground" data-fresh={s.fresh ? 'yes' : 'no'}>
              {s.organizationName} · {s.signedAt ? (
                <>
                  {t('prohibition.signedAt')} <Stamp iso={s.signedAt} mode="date" />
                </>
              ) : (
                t('prohibition.notSigned')
              )}
            </li>
          ))}
        </ul>
        {acting && due ? <SignProhibitionForm locale={p.locale} statementVersion={PROHIBITION_STATEMENT_VERSION} labels={prohibitionLabels} common={common} /> : null}
      </Panel>
    )

  const organisations =
    !acting || p.organisations.length === 0 ? null : (
      <Panel key="organisations" title={t('organisations.heading')} id="organisations">
        <ul className="m-0 list-none divide-y divide-border p-0" data-organisations>
          {p.organisations.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <span className="font-medium">{o.name}</span>
              <LeaveForm locale={p.locale} organizationId={o.id} title={t('organisations.leaveTitle', { org: o.name })} labels={leaveLabels} common={common} />
            </li>
          ))}
        </ul>
      </Panel>
    )

  // ── the order: what lifts a hold comes first ────────────────────────────

  const first: ReactNode = p.hold === 'mfa_enrolment' ? twoStep : p.hold === 'trading_prohibition' ? prohibition : null
  const rest = [password, twoStep, passkeys, sessions, activity, prohibition, organisations].filter((c) => c !== null && c !== first)
  /* ONE KEYED LIST, WHETHER OR NOT A HOLD PUTS A CARD FIRST. Turning two-step sign-in on lifts
     the `mfa_enrolment` hold in the very render that still shows the recovery codes; as a
     separate `{first}` slot, the two-step card would leave that slot for the list and React
     would mount it afresh — codes and all. In one list its key moves it. */
  const cards = first ? [first, ...rest] : rest

  return (
    <div className="flex max-w-[760px] flex-col gap-6" data-account-security data-template="settings">
      {p.impersonating ? <p className="m-0 text-muted-foreground">{t('security.impersonating')}</p> : null}
      {p.hold ? (
        <p role="status" className="m-0 font-medium" data-hold={p.hold}>
          {p.hold === 'mfa_enrolment' ? t('security.holdMfa') : t('security.holdProhibition')}
        </p>
      ) : null}
      {cards}
    </div>
  )
}
