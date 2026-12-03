'use client'
/* The waitlist decision widgets on `/compliance/waitlist` — thin wrappers around P2's own
   `approveWaitlistEntryAction` / `declineWaitlistEntryAction` / `verifyDomainAction`
   (lib/actions/auth/waitlist.ts, permission `compliance.waitlist.approve`), reused rather
   than re-implemented. `<AuthForm>` (P2, components/auth/auth-form.tsx) is a generic client
   shell — reused the same way `<DeskForm>` reuses `writeAudit`. */

/* ONE ACT, DOCKED (Round 4 · Part 2 · FIX, S27d, 12 Oct 2026). The sheet drew every particular
   (name, jurisdiction, tax residency, a four-field address) and two filled buttons — "Check domain
   proof" and Approve — on its first screen: fifteen controls before the first fold. Every one of
   those particulars is an OVERRIDE (lib/actions/auth/waitlist.ts `ApproveInput`: a blank field is
   "no override", the application's own value stands), so they are not the decision: they sit in a
   closed "Account details" fold (`data-fold="particulars"`), which opens by itself when the
   registry name differs (the note is then required) or the answer names a field. Approve is the
   sheet's one filled act, drawn in the sheet's footer strip (<SheetFooter>, naming its form with
   `form=`); "Check domain proof" is an outline button; Decline lives in its own fold on the sheet. */
import { useState } from 'react'

import { StateChip } from '@/components/figure/state-chip'
import { AuthForm } from '@/components/auth/auth-form'
import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { Fold } from '@/components/app/fold'
import { SheetFooter } from '@/components/app/route-sheet'
import { Refusal } from '@/components/app/refusal'
/* The shared control, not a ninth hand-rolled one: this file carried its own 232-character
   accent-outline button string, so the same "commit this form" meant one thing here and
   another on every other compliance screen. */
import { SubmitButton } from '@/components/app/submit-button'
import { refusalRule, type AuthRefusalCode } from '@/components/auth/refusals'
import type { ActionState } from '@/components/auth/action-state'
import { approveWaitlistEntryAction, declineWaitlistEntryAction, verifyDomainAction } from '@/lib/actions/auth/waitlist'
import { doneUrl, SheetDoneNav } from './sheet-done'

type Labels = {
  approve: string; decline: string; verifyDomain: string; submitting: string
  displayName: string; jurisdiction: string; taxResidency: string; addressLine1: string; addressCity: string
  addressPostalCode: string; addressCountry: string; reason: string; refusalLabel: string; refusalRuleLabel: string
  audited: string; fallback: string; approved: string; declined: string
  /* Declining closes the application for good — the entry cannot be decided twice
     (`already_decided`) and the applicant is told. One click, previously, with no warning. */
  cancel: string; declineConfirmTitle: string; declineConfirmConsequence: string
  /* Every form here says pending and failure; this one said nothing on success — the
     button went back to idle and the officer had to guess whether the check had run. */
  domainChecked: string
  /** `compliance.shared.refused.*` by code (`fallback` included), rendered on the server
   *  (components/compliance/refusal-labels.ts `complianceRefusalSentences`) — never looked up
   *  in the browser (SECURITY-R1 SEC-019). Approve now also refuses `email_unverified`,
   *  `domain_unproven` and `domain_already_tenant` (SEC-040), each with its sentence here. */
  refused: Readonly<Record<string, string>>
  /* SECURITY-R2 SEC2-001 (hand-off H-5): on the registry path the approver sees the company's
     name as the registry holds it and whether the applicant's ID matched the officer it names,
     and a name that differs from the registry's is approved only with a note saying why. */
  registryName: string; identityMatched: string; identityNotMatched: string; overrideNote: string
  /** The fold that holds the particulars an approver may override (S27d). */
  particulars: string
  /* SECURITY-R2 SEC2-046 (hand-off H-12, built at the W5 closing gate): the one reason the
     applicant is told, picked from three; the typed reason stays a staff note. No option is
     preselected, so a decline always says which reason it gives. */
  reasonCode: string; reasonCodes: Readonly<Record<'incomplete' | 'not_eligible' | 'cannot_confirm', string>>
}

/** The registry path's facts for one application (SEC2-001): the registry's name for the company,
 *  whether the ID matched, and whether the applicant's typed name differs from the registry's
 *  (the page folds both with the action's own `foldEntityName`). */
export type RegistryFacts = { name: string | null; identityMatched: boolean; differs: boolean }

/* The same refusal as every other compliance form (components/compliance/compliance-form.tsx):
   one sentence from `compliance.shared.refused.<code>` (the server's, `labels.refused`), the
   remedy-free house <Refusal>, and the code, the auth rule and the audit id in its Details
   fold. It used to lead with an uppercase tracked "REF · code" line. */
function Banner({ state, labels }: { state: ActionState; labels: Labels }) {
  if (state.status === 'refused') return <WaitlistRefusal code={state.code} auditId={state.ref} labels={labels} />
  if (state.status === 'error') return <p role="alert" className="m-0 text-destructive">{labels.fallback}</p>
  // A rejected input is an answer, not silence — same reasoning as components/compliance/
  // compliance-form.tsx's own `invalid` branch.
  if (state.status === 'invalid') return <p role="alert" className="m-0 text-destructive">{labels.fallback}</p>
  return null
}

function WaitlistRefusal({ code, auditId, labels }: { code: AuthRefusalCode; auditId?: string; labels: Labels }) {
  return (
    <Refusal
      code={code}
      rule={refusalRule(code)}
      message={labels.refused[code]}
      fallback={labels.refused.fallback}
      auditId={auditId}
      labels={{ label: labels.refusalLabel, rule: labels.refusalRuleLabel, audited: labels.audited }}
    />
  )
}

const field = 'r w-full border border-border bg-background px-2 py-1.5 text-caption'

export function ApproveWaitlistForm({
  entryId, locale, defaultJurisdiction, registry, labels, doneHref,
}: { entryId: string; locale: 'en' | 'tr'; defaultJurisdiction: string | null; registry?: RegistryFacts; labels: Labels; doneHref?: string }) {
  const [done, setDone] = useState(false)
  if (done) return <p className="m-0 text-foreground">{labels.approved}</p>
  const j = defaultJurisdiction ?? 'US'
  return (
    <AuthForm action={approveWaitlistEntryAction} locale={locale} hidden={{ entryId }} onDone={() => { const to = doneUrl(doneHref, 'approved'); if (to) return <SheetDoneNav href={to} />; setDone(true); return null }}>
      {(state, formId) => (
        <div className="grid max-w-[28rem] gap-3" data-waitlist-approve="">
          <Banner state={state} labels={labels} />
          {registry ? (
            <div className="grid gap-1 text-caption" data-registry-facts="">
              <p className="m-0">
                <span className="text-muted-foreground">{labels.registryName}</span> {registry.name ?? '—'}
              </p>
              <p className="m-0" data-identity-matched={String(registry.identityMatched)}>
                {registry.identityMatched ? (
                  <StateChip code="identity_matched" gloss={labels.identityMatched} tone="done" />
                ) : (
                  <StateChip code="identity_not_matched" gloss={labels.identityNotMatched} tone="progress" />
                )}
              </p>
            </div>
          ) : null}
          {/* Overrides only: closed unless the registry name differs (the note is then required) or
              the answer named a field. */}
          <Fold name="particulars" summary={labels.particulars} open={registry?.differs || state.status === 'invalid' ? true : undefined}>
            <div className="mt-2 grid gap-2">
              <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">
                {labels.displayName}
                <input name="displayName" defaultValue={registry?.name ?? undefined} className={field} />
              </label>
              {registry?.differs ? (
                <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground" data-override-note="">
                  {labels.overrideNote}
                  <textarea name="overrideNote" required minLength={3} maxLength={500} rows={2} className={field} />
                </label>
              ) : null}
              <div className="grid grid-cols-2 gap-2">
                <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.jurisdiction}<input name="jurisdiction" defaultValue={j} maxLength={2} className={field} /></label>
                <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.taxResidency}<input name="taxResidency" defaultValue={j} maxLength={2} className={field} /></label>
              </div>
              <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.addressLine1}<input name="addressLine1" className={field} /></label>
              <div className="grid grid-cols-3 gap-2">
                <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.addressCity}<input name="addressCity" className={field} /></label>
                <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.addressPostalCode}<input name="addressPostalCode" className={field} /></label>
                <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.addressCountry}<input name="addressCountry" defaultValue={j} maxLength={2} className={field} /></label>
              </div>
            </div>
          </Fold>
          {/* The sheet's one filled act, in its footer strip; in place outside a sheet that has one. */}
          <SheetFooter>
            <SubmitButton label={labels.approve} pendingLabel={labels.submitting} form={formId} />
          </SheetFooter>
        </div>
      )}
    </AuthForm>
  )
}

export function DeclineWaitlistForm({ entryId, locale, labels, doneHref }: { entryId: string; locale: 'en' | 'tr'; labels: Labels; doneHref?: string }) {
  const [done, setDone] = useState(false)
  if (done) return <p className="m-0 text-muted-foreground">{labels.declined}</p>
  return (
    <AuthForm action={declineWaitlistEntryAction} locale={locale} hidden={{ entryId }} onDone={() => { const to = doneUrl(doneHref, 'declined'); if (to) return <SheetDoneNav href={to} />; setDone(true); return null }}>
      {(state) => (
        <div className="grid max-w-md gap-2">
          <Banner state={state} labels={labels} />
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">
            {labels.reasonCode}
            <select name="reasonCode" required defaultValue="" className={field}>
              <option value="" disabled />
              {(['incomplete', 'not_eligible', 'cannot_confirm'] as const).map((code) => (
                <option key={code} value={code}>
                  {labels.reasonCodes[code]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid grid-cols-1 gap-1 text-caption text-muted-foreground">{labels.reason}<textarea name="reason" required rows={2} className={field} /></label>
          <ConfirmSubmit labels={{ title: labels.declineConfirmTitle, consequence: labels.declineConfirmConsequence, trigger: labels.decline, cancel: labels.cancel }}>
            <SubmitButton label={labels.decline} pendingLabel={labels.submitting} />
          </ConfirmSubmit>
        </div>
      )}
    </AuthForm>
  )
}

export function VerifyDomainForm({ entryId, locale, labels }: { entryId: string; locale: 'en' | 'tr'; labels: Labels }) {
  return (
    <AuthForm action={verifyDomainAction} locale={locale} hidden={{ entryId }} onDone={() => <p className="m-0 text-foreground">{labels.domainChecked}</p>}>
      {(state) => (
        <div className="grid grid-cols-1 gap-2">
          <Banner state={state} labels={labels} />
          {/* Outline: the sheet's one filled act is Approve (S27d). */}
          <SubmitButton label={labels.verifyDomain} pendingLabel={labels.submitting} variant="outline" />
        </div>
      )}
    </AuthForm>
  )
}
