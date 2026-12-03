/* The Register frame: the shell, the page heading, and the three states every Register page
   shares before it reads a row (product.md §0):

     · no session            → E0 with the sign-in action
     · a seat that is not a customer organisation (staff, index, provider) → REF with the
       rule, never a 403 page: the Register is a tenant's own record (Invariant 14). The
       refusal is the shared gate's (components/auth/customer-gate.tsx): `areaGate` on the
       Register routes, `customerOnlyGate` on /settings/{billing,payout}, both writing the
       `audit_event` row before anything renders
     · no active organisation → E0 with the onboarding step

   `loadRegister()` resolves the session, the tenant context the queries need, and the label
   bundles every figure and table in this area takes (`common.figure`, `common.table`,
   `common.refusal`), once per request. */
import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { PageHeader } from '@/components/app/page-header'
import { InboxBell } from '@/components/app/inbox-bell'
import { Section as AppSection } from '@/components/app/panel'
import { Shell, type ShellWidth } from '@/components/app/shell'
import { areaGate, customerOnlyGate } from '@/components/auth/customer-gate'
import type { FigureLabelsWithKinds } from '@/components/figure/labels'
import type { TableLabels } from '@/components/app/data-table'
import type { BannerLabels } from '@/components/register/form'
import type { Locale } from '@/i18n/routing'
import { activeTenant, getSession, type AppSession, type TenantContext } from '@/lib/auth/session'
import { areaOfRoute, can } from '@/lib/auth/access'
import type { Permission } from '@/lib/auth/roles'
import { authedShellData } from '@/lib/queries/auth/shell'
import { routes } from '@/lib/routes'

export type RefusalLabels = { label: string; rule: string; audited: string }

export type RegisterPage = {
  locale: Locale
  session: AppSession | null
  tenant: TenantContext | null
  figureLabels: FigureLabelsWithKinds
  tableLabels: TableLabels
  refusalLabels: RefusalLabels
  methodHref: string
  /** Every result and refusal sentence this area's actions can return (register.results,
   *  register.refusals), for the client banners. */
  banner: BannerLabels
  /** True when the active seat holds the verb (the button renders; the action re-checks). */
  can: (p: Permission) => boolean
}

export async function loadRegister(locale: Locale): Promise<RegisterPage> {
  const session = await getSession()
  const c = await getTranslations('common')
  const r = await getTranslations('register')
  const tenant = session && session.orgType === 'customer' ? activeTenant(session) : null
  const refusalLabels = { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }
  /* `common.figure` as written, plus the source-kind words under the key the labels type
     names them by (`sourceKinds`; the messages call the group `sourceKind`). */
  const figure = c.raw('figure') as Record<string, unknown>
  return {
    locale,
    session,
    tenant,
    figureLabels: { ...figure, sourceKinds: figure.sourceKind } as unknown as FigureLabelsWithKinds,
    tableLabels: c.raw('table') as TableLabels,
    refusalLabels,
    banner: {
      messages: { ...(r.raw('results') as Record<string, string>), ...(r.raw('refusals') as Record<string, string>) },
      fallback: r('results.fallback'),
      refusal: refusalLabels,
      invalid: { lede: r('form.invalid.lede'), jump: r('form.invalid.jump') },
    },
    methodHref: `/${locale}${routes.method}`,
    can: (p) => (session ? can(session, p) : false),
  }
}

export async function RegisterFrame({
  page,
  current,
  title,
  lede,
  actions,
  tabs,
  meta,
  width,
  children,
}: {
  page: RegisterPage
  current: string
  title: string
  /** A string is the header's one-line intro. A rendered sentence (W2 Home: a <Figure> and the
   *  "early estimate" button inside it) is drawn as its own block under the title, because a
   *  <Figure> is a block frame and the header's intro is a <p>. */
  lede?: ReactNode
  actions?: ReactNode
  /** A page's views as tabs, drawn IN THE HEADER ROW before the actions (Round 4 · P11a / P15), not as
   *  a strip of their own between the header and the table: the table starts 48 px higher. */
  tabs?: ReactNode
  /** One line of standing context under the title: a state chip, a stamp, a count. */
  meta?: ReactNode
  /** `wide` for a table past ~8 columns; the default is the document measure. */
  width?: ShellWidth
  children: ReactNode
}) {
  const t = await getTranslations('register')

  // The gate first, before the shell and before anything else is read. A session with no
  // seat at all is not refused: it is the onboarding E0 below.
  if (page.session && page.session.organizationId) {
    const refused = areaOfRoute(current)
      ? await areaGate(page.session, page.locale, current, { message: t('guard.notCustomer') })
      : await customerOnlyGate(page.session, page.locale, current, 'settings.access_denied')
    if (refused) return refused
  }

  // No local patch for an empty rail any more: PARENT_AREA in components/app/shell-data.ts
  // resolves /settings to the Register's sidebar for every caller at once.
  const shell = await authedShellData(page.session, page.locale, current)

  let body: ReactNode = children
  if (!page.session) {
    body = <EmptyState sentence={t('guard.signIn')} action={{ label: t('guard.signInAction'), href: routes.auth.login }} />
  } else if (!page.tenant) {
    body = <EmptyState sentence={t('guard.noOrganisation')} action={{ label: t('guard.noOrganisationAction'), href: routes.auth.waitlist }} />
  }

  /* The inbox bell (plan v4.1 §1.4): rendered by the customer frames, never by Shell, and
     only for a customer seat — InboxBell returns null for anyone else. */
  return (
    <Shell {...shell} width={width} aside={<InboxBell session={page.session} tenant={page.tenant} locale={page.locale} />}>
      <PageHeader
        title={title}
        lede={typeof lede === 'string' ? lede : undefined}
        meta={
          page.tenant && ((lede !== undefined && lede !== null && typeof lede !== 'string') || meta) ? (
            <>
              {lede !== undefined && lede !== null && typeof lede !== 'string' ? (
                <div data-page-lede className="m-0 text-muted-foreground">
                  {lede}
                </div>
              ) : null}
              {meta}
            </>
          ) : undefined
        }
        actions={
          page.tenant && (actions || tabs) ? (
            <>
              {tabs}
              {actions}
            </>
          ) : undefined
        }
      />
      {body}
    </Shell>
  )
}

/* The Register's Section IS components/app/panel.tsx's Section — one implementation, one
   rule under the heading, one bottom margin, so a region of a Register page and a region of
   any other area cannot drift apart. This file used to define a second one.

   `note` is the prop name that second implementation took. It survives here only as an
   alias for `lede`, because app/[locale]/(customer)/settings/{billing,payout}/page.tsx —
   another package's pages — import this Section and still pass `note`. Every Register page
   passes `lede`. */
export function Section({ note, lede, ...rest }: Parameters<typeof AppSection>[0] & { note?: ReactNode }) {
  return <AppSection {...rest} lede={lede ?? note} />
}
