/* <ProviderFrame> — the shell + guard every /provider page shares: sign-in required, then a
   provider seat (a provider role IN a provider organisation — components/provider/access.ts).
   A session outside that set gets a named REF, not a blank (product.md §0; mirrors
   components/desk/desk-frame.tsx's own shape). Unlike desk, a provider tenant with no
   consent-authority row yet (no active register entry for any instrument) is not a
   permission failure — every page below reads that as its own E0, never a REF, because the
   account genuinely has nothing to show.

   ORDER MATTERS. Every page calls `requireProviderAccess()` BEFORE its query and passes the
   result back in as `access`, so a refused seat never reaches `asProvider` (which throws
   `NotAProviderSession` — an unhandled 500, not a REF; e2e/journeys/smoke.spec.ts asks every
   route for "not a 5xx" + role=alert + an audit row from a refused seat). Passing `access`
   in also keeps the denial audited exactly once per request.

   THE HOLD (SECURITY-R2 SEC2-013). A provider seat under a hold (two-step sign-in not yet on)
   is refused like a held customer seat: the hold's own sentence, its remedy
   (`routes.account.security`) and one `provider.access_denied` row naming the hold — never the
   pages, and never the generic "not a provider seat" sentence, which would be false. */
import { getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { PageHeader } from '@/components/app/page-header'
import { Shell } from '@/components/app/shell'
import { refuseArea, refuseAreaHeld } from '@/components/auth/customer-gate'
import { StaffHeader } from '@/components/staff/staff-header'
import { providerAreaStatus } from '@/lib/auth/access'
import { authedShellData } from '@/lib/queries/auth/shell'
import { getSession, type AppSession } from '@/lib/auth/session'
import type { Locale } from '@/i18n/routing'
import { routes } from '@/lib/routes'

export type ProviderAccess =
  | { status: 'signed_out' }
  /** `view` is the shared gate's REF state, its `audit_event` row already written. A held
   *  seat is `denied` here too: its `view` is the hold refusal. */
  | { status: 'denied'; session: AppSession; view: ReactNode }
  | { status: 'ok'; session: AppSession }

/** The one provider guard (P5-G#5): sign-in, then a provider seat. A denial goes through
 *  the shared gate (components/auth/customer-gate.tsx `refuseArea`), here, once — the
 *  audit row is written and the REF rendered before the page's query runs, and
 *  `<ProviderFrame>` renders that outcome without re-implementing the check. The provider
 *  predicate is stricter than the area matrix (the membership must also be a provider
 *  organisation — ./access.ts), so the gate is asked to refuse, not to decide. */
export async function requireProviderAccess(current: string): Promise<ProviderAccess> {
  const session = await getSession()
  const status = providerAreaStatus(session)
  if (!session || status === 'signed_out') return { status: 'signed_out' }
  if (status === 'held') {
    const view = await refuseAreaHeld(session, (await getLocale()) as Locale, current, 'provider')
    return { status: 'denied', session, view }
  }
  if (status === 'denied') {
    const t = await getTranslations('provider')
    const view = await refuseArea(session, (await getLocale()) as Locale, current, 'provider', { message: t('guard.permissionDenied') })
    return { status: 'denied', session, view }
  }
  return { status: 'ok', session }
}

export async function ProviderFrame({
  locale,
  current,
  access: given,
  title,
  lede,
  aside,
  children,
}: {
  locale: string
  current: string
  /** The outcome the page already asked for, so the guard runs (and audits) once. */
  access?: ProviderAccess
  title?: string
  lede?: string
  aside?: ReactNode
  children: ReactNode
}) {
  const access = given ?? (await requireProviderAccess(current))
  const shell = await authedShellData(access.status === 'signed_out' ? null : access.session, locale as Locale, current)
  const t = await getTranslations('provider')

  if (access.status === 'signed_out') {
    return (
      <Shell {...shell}>
        <EmptyState sentence={t('guard.signInRequired')} action={{ label: t('guard.signIn'), href: routes.auth.login }} />
      </Shell>
    )
  }

  if (access.status === 'denied') return access.view
  /* THE STAFF HEADER (Wave 5, W5-L1, 26 Sep 2026; w5-staff-lists.md §3.1): past the gate, the
     Shell's header carries Halt… (for a seat that may halt) and the staff bell, through its `aside`
     (components/staff/staff-header.tsx). Never on a refusal or a signed-out page. This frame's own
     `aside` prop is still the page's actions beside the title. */
  return (
    <Shell {...shell} aside={<StaffHeader session={access.session} locale={locale as Locale} />}>
      {title ? <PageHeader title={title} lede={lede} actions={aside} /> : aside ? <div className="mb-6 flex justify-end">{aside}</div> : null}
      {children}
    </Shell>
  )
}
