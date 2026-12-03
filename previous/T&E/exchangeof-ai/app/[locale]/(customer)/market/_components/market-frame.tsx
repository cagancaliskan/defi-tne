/* <MarketFrame> — the shell and the three gates every seller-side page shares.

   1. Signed out → E0 with sign-in (never a 403).
   2. A seat whose role does not carry the market area (staff, index, provider — T&E is
      never a party, Invariant 10 — and the customer roles holding `['register']` only:
      finance, engineer, viewer) → REF `permission_denied`, through the shared area gate
      (components/auth/customer-gate.tsx `areaRefusal`): the `audit_event` row is written
      before any market query runs.
   3. `requireTier` (the listing pages): below KYB T2 → E0 naming the onboarding step
      (WAVE2-COMMON: KYB-tier gating renders E0 with the onboarding step, not a 403; 20 §7).

   The page gets back the session and the tenant context, so it never re-derives them.

   The heading band is <PageHeader> (wave C): this frame used to hand-roll it with
   `items-start`, which is one of the three alignments that moved the h1 baseline between
   areas. Every page keeps the document measure: the `width="wide"` option was for the boards
   (/market/listings, /market/browse, the settlement money trail) that the workspace absorbed
   and deleted at M4 (23 Sep 2026), and it was dropped with debt 40 (Round 4 · Part 2) when no
   caller was left; the `crumbs` prop went with those pages, and the shell's breadcrumb says
   where a page sits.

   THE MARKET BY ROLE (W2, BUILD-SPEC §3.3). `/market` is one page whose views and sheets are
   query parameters. The frame no longer re-lights the menu from a canonical `?tab=…&i=…` URL:
   the customer menu has one Market entry, and the shell lights it from the pathname
   (`{...shell}`, unchanged). Two layout options stay:

     · `fit` + `compact` — the Market owns the screen at ≥ md: the Shell gives <main> the
       viewport's height and its well (`flex-1 min-h-0`) takes whatever the header and an
       impersonation strip leave, so the document never scrolls (components/app/shell.tsx,
       FIT_WELL); and the header band takes its compact margin.
     · `dock` — below md the page's one action (Sell capacity) docks above the bottom bar,
       and the page pads its foot to match (PageHeader `DOCK_PAD`).

   The inbox bell (components/app/inbox-bell.tsx) sits in the Shell's header aside for a
   customer organisation — on every market page, since this frame is theirs. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { EmptyState } from '@/components/app/empty-state'
import { InboxBell } from '@/components/app/inbox-bell'
import { DOCK_PAD, PageHeader } from '@/components/app/page-header'
import { Shell } from '@/components/app/shell'
import { areaRefusal } from '@/components/auth/customer-gate'
import type { Locale } from '@/i18n/routing'
import { activeTenant, getSession, type AppSession, type TenantContext } from '@/lib/auth/session'
import { loadClockOverride } from '@/lib/db/client'
import { authedShellData } from '@/lib/queries/auth/shell'
import { routes } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'

export type MarketGate =
  | { ok: true; session: AppSession; tenant: TenantContext }
  | { ok: false; view: ReactNode }

const TIERS = ['T0', 'T1', 'T2', 'T3'] as const

/** Resolve the session and render the gate. `requireTier` is the minimum KYB tier. */
export async function marketGate(opts: { current: string; requireTier?: 'T1' | 'T2' }): Promise<MarketGate> {
  const t = await getTranslations('market-seller')
  const a = await getTranslations('auth')
  await loadClockOverride().catch(() => null)
  const session = await getSession()
  if (!session) {
    return { ok: false, view: <EmptyState sentence={t('gate.signIn')} action={{ label: t('gate.signInAction'), href: routes.auth.login }} /> }
  }
  const refusal = await areaRefusal(session, opts.current)
  if (refusal) return { ok: false, view: refusal }
  const tenant = activeTenant(session)
  if (!tenant || tenant.orgType !== 'customer') {
    // Unreachable through the matrix (every role carrying the market area is a customer
    // role, and a seat with no role was refused above); answered as the no-seat E0 rather
    // than served, should a membership row ever contradict the role catalogue.
    return { ok: false, view: <EmptyState sentence={a('guard.onboardingRequired')} action={{ label: a('guard.goToStep'), href: routes.register.root }} /> }
  }
  if (opts.requireTier && TIERS.indexOf(tenant.kybTier) < TIERS.indexOf(opts.requireTier)) {
    return {
      ok: false,
      view: (
        <EmptyState
          sentence={t('gate.tier', { tier: opts.requireTier, current: tenant.kybTier })}
          action={{ label: t('gate.tierAction'), href: settingsHref('company', { sheet: 'verify' }) }}
        />
      ),
    }
  }
  return { ok: true, session, tenant }
}

export async function MarketFrame({
  locale,
  current,
  title,
  lede,
  aside,
  meta,
  fit = false,
  compact = false,
  dock = false,
  children,
}: {
  locale: string
  current: string
  title: string
  lede?: string
  /** Primary actions, right-aligned against the title. */
  aside?: ReactNode
  /** A state chip, a stamp, a count: one line of standing context under the title. */
  meta?: ReactNode
  /** The page fills the screen at ≥ md (Shell `fit`); the header band goes compact. */
  fit?: boolean
  compact?: boolean
  /** Below md the header's action docks above the bottom bar (PageHeader `dock`). */
  dock?: boolean
  children: ReactNode
}) {
  const session = await getSession()
  const shell = await authedShellData(session, locale as Locale, current)
  const tenant = session ? activeTenant(session) : null
  const bell = session && tenant ? <InboxBell session={session} tenant={tenant} locale={locale} /> : null
  const pad = dock && aside ? DOCK_PAD : ''
  return (
    <Shell {...shell} fit={fit} aside={bell}>
      <PageHeader title={title} lede={lede} actions={aside} meta={meta} compact={compact} dock={dock} />
      {fit ? <div className={`flex flex-col md:min-h-0 md:flex-1 ${pad}`.trim()}>{children}</div> : pad ? <div className={pad}>{children}</div> : children}
    </Shell>
  )
}
