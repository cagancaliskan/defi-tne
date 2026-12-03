/* The labels every <AdminForm> takes, built once, on the SERVER (SECURITY-R1 SEC-011, SEC-019).

   Six admin pages each spelled the same eight strings out by hand, and the refusal sentence
   was the one thing none of them passed: <AdminForm>'s banner looked it up in the browser with
   `useTranslations('admin')`, which is why `admin.shared.refused` rode to every visitor in the
   client catalogue (i18n/client-messages.ts CLIENT_SUBTREES). The sentences travel with the
   page now, as `labels.refused`, and the sub-tree can leave the client pick.

   Two remedies are the refusal's own, not the page's:
     · `step_up_required` — "Confirm it's you" at /account/confirm?next=<this page>. The person
       confirms, is sent back here, and submits again (lib/auth/step-up.ts: one page, no
       per-form dialog). `next` is locale-prefixed, which is the only shape `safeNextPath`
       accepts;
     · a held session (`mfa_required`, `trading_prohibition_stale`) — Account › Security, where
       two-step sign-in is turned on and the prohibition is signed.
   Every other refusal keeps the page's remedy: the audit log, unless the page names another.

   `audit_unavailable` is an ERROR, not a refusal (lib/actions/admin/guard.ts `failed`): the
   act was not made because its record could not be written (SEC-033). It is owed a sentence
   that says so, rather than "Something went wrong". */
import { getTranslations } from 'next-intl/server'

import type { AdminFormLabels } from '@/components/admin/admin-form'
import type { RevealEmailLabels } from '@/components/admin/reveal-email'
import { routes, withQuery } from '@/lib/routes'

type Remedy = { label: string; href: string }

/** /account/confirm, sent back to `current` in this locale afterwards (`safeNextPath`). */
export function stepUpHref(locale: string, current: string): string {
  return withQuery(routes.account.confirm, { next: `/${locale}${current}` })
}

/** The remedies a refusal carries of its own, whatever page it is met on. */
export async function ownRemedies(locale: string, current: string): Promise<Readonly<Record<string, Remedy>>> {
  const t = await getTranslations('admin')
  const security = { label: t('shared.openSecurity'), href: routes.account.security }
  return {
    step_up_required: { label: t('shared.confirmIt'), href: stepUpHref(locale, current) },
    mfa_required: security,
    trading_prohibition_stale: security,
  }
}

/** Every string an admin form needs, for the page at `current`. `remedy` replaces the audit-log
 *  link a refusal offers by default; `null` offers none. */
export async function adminFormLabels(locale: string, current: string, opts: { remedy?: Remedy | null } = {}): Promise<AdminFormLabels> {
  const t = await getTranslations('admin')
  const c = await getTranslations('common')
  const remedy = opts.remedy === null ? undefined : (opts.remedy ?? { label: t('shared.remedyAudit'), href: routes.admin.audit })
  return {
    refusalLabel: c('refusal.label'),
    refusalRule: c('refusal.rule'),
    refusalAudited: c('refusal.audited'),
    fallback: t('shared.genericError'),
    refusedFallback: t('shared.refusedFallback'),
    done: t('shared.done'),
    invalidHint: t('shared.invalidHint'),
    remedy,
    refused: t.raw('shared.refused') as Readonly<Record<string, string>>,
    errors: { audit_unavailable: t('shared.auditUnavailable') },
    remedies: await ownRemedies(locale, current),
  }
}

/** The words of <RevealEmail> (a masked address shown whole for one person, with a reason; LP-3),
 *  the same on /admin/users and /admin/orgs/[id]. The reason's label and hint are the
 *  impersonation's: the same question, recorded the same way. */
export async function revealEmailLabels(): Promise<RevealEmailLabels> {
  const t = await getTranslations('admin')
  return {
    trigger: t('users.showEmail'),
    title: t('users.showEmailTitle'),
    consequence: t('users.showEmailConsequence'),
    reason: t('users.impersonateReason'),
    reasonHint: t('users.impersonateReasonHint'),
    submit: t('users.showEmailSubmit'),
    pending: t('shared.submitting'),
    cancel: t('shared.cancel'),
  }
}
