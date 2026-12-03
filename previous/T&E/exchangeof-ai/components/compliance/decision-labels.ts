/* The words every compliance decision form takes, built once on the SERVER for the sheet it sits
   in (Wave 5, W5-L3, 26 Sep 2026; w5-staff-lists.md §5.5; BUILD-SPEC-W3-7 V17).

   The queue pages each spelled these out beside their own forms. The forms moved into the item
   sheets over To do (W5-10), so the labels moved with them — one builder per decision, keyed on
   the same `compliance.*` words the pages used, so nothing the reader reads changes wording.

   Every builder starts from `complianceRefusalLabels` (the refusal sentences and the held-session
   remedies) and adds the staff step-up: `step_up_required` reads "Confirm it's you first →" and
   comes back to THIS SHEET, not to the list under it (components/staff/step-up.ts). A refusal that
   means "the row moved on while this was open" offers To do again. */
import { getTranslations } from 'next-intl/server'

import type { RefusalLabels } from '@/components/compliance/compliance-form'
import { staffStepUp, withStaffStepUp } from '@/components/staff/step-up'
import { routes } from '@/lib/routes'
import { complianceRefusalLabels, complianceRefusalSentences } from './refusal-labels'
import type { FourEyesFormLabels } from './four-eyes-forms'

/** The refusal labels of a form in the sheet at `sheetUrl` (locale-less, with its query). */
export async function sheetRefusalLabels(locale: string, sheetUrl: string): Promise<RefusalLabels> {
  const [t, c] = await Promise.all([getTranslations('compliance'), getTranslations('common')])
  const base = await complianceRefusalLabels(locale, sheetUrl, { label: t('shared.openQueueAgain'), href: routes.compliance.root })
  return withStaffStepUp(base, staffStepUp(c('staff.fourEyes.stepUpFirst'), locale, sheetUrl))
}

export async function waitlistLabels() {
  const [t, c] = await Promise.all([getTranslations('compliance'), getTranslations('common')])
  return {
    approve: t('waitlist.approve'), decline: t('waitlist.decline'), verifyDomain: t('waitlist.verifyDomain'), submitting: t('shared.submitting'),
    displayName: t('waitlist.field.displayName'), jurisdiction: t('waitlist.field.jurisdiction'), taxResidency: t('waitlist.field.taxResidency'),
    addressLine1: t('waitlist.field.addressLine1'), addressCity: t('waitlist.field.addressCity'), addressPostalCode: t('waitlist.field.addressPostalCode'),
    addressCountry: t('waitlist.field.addressCountry'), reason: t('waitlist.field.reason'),
    refusalLabel: c('refusal.label'), refusalRuleLabel: c('refusal.rule'), audited: c('refusal.audited'), fallback: t('shared.genericError'),
    refused: await complianceRefusalSentences(),
    approved: t('waitlist.approvedNotice'), declined: t('waitlist.declinedNotice'),
    domainChecked: t('waitlist.domainChecked'),
    cancel: t('shared.cancel'), declineConfirmTitle: t('waitlist.confirm.declineTitle'), declineConfirmConsequence: t('waitlist.confirm.declineConsequence'),
    registryName: t('waitlist.registryName'), identityMatched: t('waitlist.identityMatched'), identityNotMatched: t('waitlist.identityNotMatched'),
    overrideNote: t('waitlist.field.overrideNote'),
    particulars: t('todo.fold.particulars'),
    reasonCode: t('waitlist.field.reasonCode'),
    reasonCodes: { incomplete: t('waitlist.reasonCode.incomplete'), not_eligible: t('waitlist.reasonCode.not_eligible'), cannot_confirm: t('waitlist.reasonCode.cannot_confirm') },
  }
}

export async function kybLabels(locale: string, sheetUrl: string) {
  const t = await getTranslations('compliance')
  return {
    ...(await sheetRefusalLabels(locale, sheetUrl)),
    approve: t('kyb.approve'), defer: t('kyb.defer'), reject: t('kyb.reject'), submitting: t('shared.submitting'),
    tierGranted: t('kyb.field.tierGranted'), bankOwnName: t('kyb.field.bankOwnName'), bankJurisdiction: t('kyb.field.bankJurisdiction'),
    bankFactsFromApplicant: t('kyb.bankFactsFromApplicant'),
    conditions: t('kyb.field.conditions'), reason: t('kyb.field.reason'),
    approved: t('kyb.approvedNotice'), deferred: t('kyb.deferredNotice'), rejected: t('kyb.rejectedNotice'),
    cancel: t('shared.cancel'), rejectConfirmTitle: t('kyb.confirm.rejectTitle'), rejectConfirmConsequence: t('kyb.confirm.rejectConsequence'),
  }
}

export async function sanctionsLabels(locale: string, sheetUrl: string) {
  const t = await getTranslations('compliance')
  return {
    ...(await sheetRefusalLabels(locale, sheetUrl)),
    dispose: t('sanctions.dispose'), submitting: t('shared.submitting'), note: t('sanctions.field.note'),
    disposed: t('sanctions.disposedNotice'), disposedHalted: t('sanctions.disposedHalted'), hitWarning: t('sanctions.hitWarning'),
    outcomeLabel: t('sanctions.outcomeLabel'), outcomeConfirmed: t('sanctions.outcomeConfirmed'), outcomeFalsePositive: t('sanctions.outcomeFalsePositive'),
  }
}

export async function provenanceLabels(locale: string, sheetUrl: string) {
  const t = await getTranslations('compliance')
  return {
    ...(await sheetRefusalLabels(locale, sheetUrl)),
    clear: t('provenance.clear'), reject: t('provenance.reject'), submitting: t('shared.submitting'), note: t('provenance.field.note'),
    cleared: t('provenance.clearedNotice'), rejected: t('provenance.rejectedNotice'),
    cancel: t('shared.cancel'), rejectConfirmTitle: t('provenance.confirm.rejectTitle'), rejectConfirmConsequence: t('provenance.confirm.rejectConsequence'),
  }
}

export async function holdsLabels(locale: string, sheetUrl: string) {
  const t = await getTranslations('compliance')
  return {
    ...(await sheetRefusalLabels(locale, sheetUrl)),
    release: t('holds.release'), reject: t('holds.reject'), submitting: t('shared.submitting'),
    released: t('holds.releasedNotice'), rejected: t('holds.rejectedNotice'),
    cancel: t('shared.cancel'), rejectConfirmTitle: t('holds.confirm.rejectTitle'), rejectConfirmConsequence: t('holds.confirm.rejectConsequence'),
    releaseNeedsAttestation: t('todo.next.holdsWaiting'),
  }
}

export async function tmLabels(locale: string, sheetUrl: string) {
  const t = await getTranslations('compliance')
  return {
    ...(await sheetRefusalLabels(locale, sheetUrl)),
    triage: t('todo.outcome.triage'), submitting: t('shared.submitting'), disposition: t('tm.field.disposition'), falsePositive: t('tm.field.falsePositive'),
    caseRef: t('tm.field.caseRef'), triaged: t('tm.triagedNotice'), rule: '', before: '', after: '', rationale: '', tune: '', tuned: '',
  }
}

export async function appealsLabels(locale: string, sheetUrl: string) {
  const t = await getTranslations('compliance')
  return {
    ...(await sheetRefusalLabels(locale, sheetUrl)),
    uphold: t('todo.outcome.uphold'), overturn: t('todo.outcome.overturn'), submitting: t('shared.submitting'), note: t('appeals.field.note'),
    feeCreditAmount: t('appeals.field.feeCreditAmount'), feeCreditCurrency: t('appeals.field.feeCreditCurrency'),
    upheld: t('appeals.upheldNotice'), overturned: t('appeals.overturnedNotice'),
    requestLift: t('appeals.requestLift'), liftRequestedNotice: t('appeals.liftRequestedNotice'),
    approveLift: t('appeals.approveLift'), liftApprovedNotice: t('appeals.liftApprovedNotice'), liftReady: t('appeals.liftReady'),
    cancel: t('shared.cancel'),
    upholdConfirmTitle: t('appeals.confirm.upholdTitle'), upholdConfirmConsequence: t('appeals.confirm.upholdConsequence'),
    overturnConfirmTitle: t('appeals.confirm.overturnTitle'), overturnConfirmConsequence: t('appeals.confirm.overturnConsequence'),
    overturnNeedsLift: t('appeals.overturnNeedsLift'),
  }
}

export async function ladderLabels(locale: string, sheetUrl: string) {
  const t = await getTranslations('compliance')
  return {
    ...(await sheetRefusalLabels(locale, sheetUrl)),
    step: t('todo.outcome.nextStep'), submitting: t('shared.submitting'), trigger: t('ladder.field.trigger'), publicFlag: t('ladder.field.publicFlag'),
    stepped: t('ladder.steppedNotice'), requestLift: t('ladder.requestLift'), requested: t('ladder.requestedNotice'),
    approveLift: t('ladder.approveLift'), approved: t('ladder.approvedNotice'), applyLift: t('ladder.applyLift'), lifted: t('ladder.liftedNotice'),
    cancel: t('shared.cancel'), stepConfirmTitle: t('ladder.confirm.stepTitle'), stepConfirmConsequence: t('ladder.confirm.stepConsequence'),
  }
}

/** Approve and apply · Return… (components/compliance/four-eyes-forms.tsx), in `common.staff.fourEyes.*`. */
export async function fourEyesLabels(locale: string, sheetUrl: string): Promise<FourEyesFormLabels> {
  const [t, c] = await Promise.all([getTranslations('compliance'), getTranslations('common')])
  return {
    ...(await sheetRefusalLabels(locale, sheetUrl)),
    approveApply: c('staff.fourEyes.approveApply'),
    applyTitle: c('staff.fourEyes.applyTitle'),
    applyConsequence: c('staff.fourEyes.applyConsequence'),
    return: c('staff.fourEyes.return'),
    returnTitle: c('staff.fourEyes.returnTitle'),
    returnConsequence: c('staff.fourEyes.returnConsequence'),
    returnSubmit: c('staff.fourEyes.returnSubmit'),
    reason: c('staff.fourEyes.reason'),
    cancel: c('staff.fourEyes.cancel'),
    submitting: t('shared.submitting'),
    applied: c('staff.fourEyes.applied'),
    returned: c('staff.fourEyes.returned'),
  }
}
