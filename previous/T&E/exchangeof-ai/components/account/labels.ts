/* Every string Account › Security, /account/confirm and the sign-in code step hand to their
   client forms, read once on the server from `account.json` (and `common.refusal`).

   The client components translate nothing themselves: they receive these objects, so the
   message catalogue a browser is sent stays the page's business (SEC-019) and a form cannot
   read a key the page did not. Types here are imported by the client files with `import type`;
   the reader (`accountLabels`) is server-only. */
import { getTranslations } from 'next-intl/server'

import { ACCOUNT_REFUSAL_CODES } from './refusals'

export type RefusalLabels = { label: string; rule: string; audited: string }

/** What every account form needs besides its own words. */
export type CommonLabels = {
  working: string
  cancel: string
  fallback: string
  refusal: RefusalLabels
  /** `account.refusals.<code>` — the sentence for each refusal code. */
  refusals: Readonly<Record<string, string>>
  show: string
  hide: string
}

export type PasswordLabels = {
  open: string
  current: string
  next: string
  nextHint: string
  submit: string
  done: string
  missingCurrent: string
  tooShort: string
}

export type TwoStepLabels = {
  turnOn: string
  newCodes: string
  turnOff: string
  password: string
  missingPassword: string
  continue: string
  scan: string
  qrLabel: string
  keyLabel: string
  code: string
  codeHint: string
  confirmCode: string
  missingCode: string
  confirm: string
  codesHeading: string
  codesBody: string
  download: string
  copy: string
  copied: string
  saved: string
  savedMissing: string
  finish: string
  fileTitle: string
  fileBody: string
  offSubmit: string
  newCodesSubmit: string
}

export type SessionLabels = {
  signOut: string
  signedOut: string
  gone: string
  everywhereElse: string
  everywhereElseTitle: string
  everywhereElseBody: string
  everywhereElseDone: string
}

export type ActivityLabels = { notMe: string; notMeTitle: string; notMeBody: string }

export type ProhibitionLabels = { accept: string; acceptMissing: string; sign: string; signed: string }

export type LeaveLabels = { leave: string; leaveBody: string; left: string }

export type ConfirmLabels = { password: string; code: string; submit: string; done: string; missingPassword: string; missingCode: string }

export type SignInCodeLabels = {
  code: string
  codeHint: string
  recovery: string
  recoveryHint: string
  trust: string
  submit: string
  useRecovery: string
  useApp: string
  missingCode: string
  signInAgain: string
}

export async function commonLabels(): Promise<CommonLabels> {
  const t = await getTranslations('account')
  const c = await getTranslations('common')
  const refusals: Record<string, string> = {}
  for (const code of ACCOUNT_REFUSAL_CODES) refusals[code] = t(`refusals.${code}`)
  return {
    working: t('shared.working'),
    cancel: t('shared.cancel'),
    fallback: t('shared.fallback'),
    refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
    refusals,
    show: t('shared.show'),
    hide: t('shared.hide'),
  }
}
