/* lib/charts/entitlement.ts — who may see which chart series (charts spec §2.4; founder answer
   1, 25 Sep 2026: decisions/charts-audience.md §3).

   Four answers, all decided on the server per request:

     viewerOf(session)        the person as the charts see them: signed out, held, acting for
                              someone else, a tenant (verified customer or not, with or without a
                              history licence, with or without a market seat), a desk /
                              compliance / ops seat, an index seat, the regulator. One licence
                              read per request (React `cache`).
     audienceFor(viewer, id)  the audience a payload is built for, or why it is refused. The truth
                              table below is the whole rule, pinned row by row by
                              tests/unit/charts/entitlement.test.ts, and it can only ever hand out
                              an audience lib/charts/catalogue.ts lists for that series.
     chartLinkable(viewer)    whether a link to a price chart may be drawn for this viewer (the
                              Market's capacity region and activity sheet, the commitment page,
                              the ⌘K "Price charts" group — decisions A-CA3).
     accessLine(refusal, v)   the ONE sentence a refused reader sees under today's headline, and
                              its link when the reader can act on it.

   EVERY VERIFIED CUSTOMER SEES THE CHART (founder, 25 Sep 2026). A verified customer is a
   signed-in person, not held and not impersonated, whose ACTIVE organisation is a customer
   organisation at KYB T1 or higher and not suspended (`isVerifiedCustomer`,
   domain/identity/kyb.ts). Any seat qualifies — no officer, no grant. A personal account is a
   customer organisation whose identity check grants T1 (D6, D10, J29), so it qualifies the same
   way. A suspended organisation's seat never reaches here (`membershipsOf` drops it, SEC-001):
   the reader arrives as the public one.

   WHAT A LICENCE STILL SELLS (Q-F7): the history API and the dated-point API (machine access,
   app/api/v1/index/**, which stay licence-gated and read `index.v_licensed_history`), the
   stamped Save image / Copy image (`capabilitiesFor`, lib/charts/for.ts), and redistribution. A
   licensee's screen is a verified customer's screen plus the stamped image.

   WHO NEVER SEES HISTORY. te_staff (C10; answer 5): the desk knows the prints it brokered, so
   daily values and counts would let the most conflicted party difference other contributors'
   prints out (F-3a). Providers (not customers; Q3). The database says the same thing again:
   `index.history_visible()` (0706, widened by 0707) never opens to `app_staff`, and opens the
   verified path only to an `app_tenant` session that carries a person.

   AN IMPERSONATION IS `acting`. `ops_admin` may impersonate a customer seat (audited; the read
   verbs stay open, lib/auth/access.ts). The seat is the customer's, but the eyes are
   te_staff's, and C10 refuses te_staff history whatever seat they sit in — so an impersonated
   session is refused every index series, its organisation's licence is never read, and the page
   says why in one line (`charts.access.acting`). The database cannot see an impersonation; it
   sees the customer's session, so this refusal is the application's alone and is checked BEFORE
   anything is read.

   A HELD SESSION (SEC-011 two-step enrolment, SEC-015 a stale trading-prohibition declaration)
   holds nothing: every area refuses it. A verified customer held for two-step is told the chart
   follows once two-step is on, with the link to their own account's security page; every other
   held seat reads what a stranger reads.

   Server-only: it imports the session and the licence read. */
import 'server-only'

import { cache } from 'react'

import { isVerifiedCustomer } from '@/domain/identity/kyb'
import { can, mayEnterArea } from '@/lib/auth/access'
import { roleFits } from '@/lib/auth/roles'
import { type AppSession, activeTenant, type SessionHold, type TenantContext } from '@/lib/auth/session'
import { hasHistoryLicence } from '@/lib/queries/index/public'
import { routes } from '@/lib/routes'
import { settingsHref } from '@/lib/settings/sections'
import type { Audience, ChartRefusal, SeriesId } from './types'

export type Viewer =
  /** Signed out, waitlisted, no active seat, or a role that does not fit its organisation (0100). */
  | { kind: 'public' }
  /** SEC-011 / SEC-015. `verified`: the seat is a verified customer's once the hold lifts. */
  | { kind: 'held'; userId: string; hold: SessionHold; verified: boolean }
  /** An impersonated session. `userId` is the person at the keyboard: the impersonator. */
  | { kind: 'acting'; userId: string }
  | {
      kind: 'tenant'
      tenantId: string
      userId: string
      orgType: 'customer' | 'provider'
      /** The organisation's name — the snapshot stamp's "licensed to" (C14). */
      orgName: string
      /** A customer organisation at KYB T1 or higher (`isVerifiedCustomer`). */
      verified: boolean
      historyLicence: boolean
      /** The seat may enter the Market area (the activity pane's audience, §2.1). */
      marketSeat: boolean
      /** The seat may finish its organisation's verification (`settings.org.write`, the KYB
       *  page's own verb) — the only reader the access line hands the "Finish verification"
       *  link to. */
      canVerify: boolean
      /** The tenant session the list-rate and activity reads open (never a staff session). */
      ctx: TenantContext
    }
  /** te_staff: desk, compliance, ops. Refused every index series (C10). */
  | { kind: 'staff'; userId: string }
  /** benchmark_admin seats. */
  | { kind: 'index'; userId: string; role: string }
  | { kind: 'regulator'; userId: string; role: string }

/** What `audienceFor` answers: an audience, or the refusal. `not_found` is the reader's to give
 *  (no such series), never the entitlement's. */
export type Entitlement = Audience | { refused: Exclude<ChartRefusal, 'not_found'> }

const PUBLIC: Viewer = { kind: 'public' }

/** A seat that holds something: signed in, active, an active organisation, a role that fits it. */
function usableSeat(session: AppSession | null): session is AppSession & { organizationId: string; orgType: NonNullable<AppSession['orgType']>; role: NonNullable<AppSession['role']> } {
  return (
    !!session &&
    session.status === 'active' &&
    !!session.organizationId &&
    !!session.orgType &&
    !!session.role &&
    roleFits(session.orgType, session.role)
  )
}

/** The viewer for a session, given its organisation's history licence. Pure: `viewerOf` is this
 *  plus the one licence read, and the unit test pins it without a database.
 *
 *  Order: no usable seat → public; an impersonation → acting (before the hold, so an impersonator
 *  is never offered the impersonated person's two-step link); a hold → held; then by the
 *  organisation's type. */
export function viewerFrom(session: AppSession | null, historyLicence: boolean): Viewer {
  if (!usableSeat(session)) return PUBLIC
  if (session.impersonatedBy) return { kind: 'acting', userId: session.impersonatedBy }
  const { organizationId, orgType, role, userId } = session
  if (session.hold) return { kind: 'held', userId, hold: session.hold, verified: isVerifiedCustomer(session) }
  switch (orgType) {
    case 'te_staff':
      return { kind: 'staff', userId }
    case 'benchmark_admin':
      return { kind: 'index', userId, role }
    case 'regulator_readonly':
      return { kind: 'regulator', userId, role }
    case 'customer':
    case 'provider': {
      const ctx = activeTenant(session)
      if (!ctx) return PUBLIC
      return {
        kind: 'tenant',
        tenantId: organizationId,
        userId,
        orgType,
        orgName: session.organizationName ?? '',
        verified: isVerifiedCustomer(session),
        historyLicence,
        marketSeat: mayEnterArea(session, 'market'),
        canVerify: can(session, 'settings.org.write'),
        ctx,
      }
    }
    default:
      return PUBLIC
  }
}

/** Does this session's seat need the licence read at all? Only a tenant seat — not held, not
 *  impersonated — can use one. */
function tenantSeat(session: AppSession | null): session is AppSession & { organizationId: string } {
  return usableSeat(session) && !session.hold && !session.impersonatedBy && (session.orgType === 'customer' || session.orgType === 'provider')
}

/** The viewer for this request. React `cache`: every chart on the page asks once, and the licence
 *  is read once (`hasHistoryLicence`, the caller's own licence rows under RLS). */
export const viewerOf = cache(async (session: AppSession | null): Promise<Viewer> => {
  const licensed = tenantSeat(session) ? await hasHistoryLicence(session.organizationId, session.userId) : false
  return viewerFrom(session, licensed)
})

/** A tenant seat that sees the price chart: a licensee (customer or provider) or a verified
 *  customer. */
function seesHistory(v: Extract<Viewer, { kind: 'tenant' }>): boolean {
  return v.historyLicence || v.verified
}

/** Spec §2.4's truth table, widened by the founder's answer 1 (decisions/charts-audience.md §3).
 *  Every cell is deliberate:
 *
 *    viewer                              index.fixing           staff / sample  activity        list rate
 *    public                              customers_only         barrier         area            area
 *    held, two-step, verified customer   two_step_required      barrier         area            area
 *    held, any other                     customers_only         barrier         area            area
 *    acting (impersonated)               acting                 barrier         area            area
 *    tenant: provider, no licence        customers_only         barrier         area            area
 *    tenant: provider, licence           licensee               barrier         area            area
 *    tenant: customer < T1, no licence   verification_required  barrier         area            area
 *    tenant: customer < T1, licence      licensee               barrier         market | area   tenant
 *    tenant: customer ≥ T1, no licence   customer               barrier         market | area   tenant
 *    tenant: customer ≥ T1, licence      licensee               barrier         market | area   tenant
 *    staff                               customers_only         barrier         area            area
 *    index                               index                  index           barrier         barrier
 *    regulator                           regulator              regulator       area (v1)       area (v1)
 *
 *  The activity pane and the list rate ride on a history chart, so a reader without one has no
 *  chart to put them on (`area`); they are a customer organisation's (the list rate is the
 *  corridor's reference, the activity pane the Market's). Index staff hold no grant on 0042 or
 *  `register.*` (`barrier`). */
export function audienceFor(v: Viewer, id: SeriesId): Entitlement {
  switch (id) {
    case 'index.fixing':
      return fixingEntitlement(v)
    case 'index.point.staff':
    case 'index.sample.staff':
      if (v.kind === 'index') return 'index'
      if (v.kind === 'regulator') return 'regulator'
      return { refused: 'barrier' }
    case 'market.activity.count':
      if (v.kind === 'index') return { refused: 'barrier' }
      if (v.kind === 'tenant' && v.orgType === 'customer' && seesHistory(v) && v.marketSeat) return 'market'
      return { refused: 'area' }
    case 'ref.list_rate':
      if (v.kind === 'index') return { refused: 'barrier' }
      if (v.kind === 'tenant' && v.orgType === 'customer' && seesHistory(v)) return 'tenant'
      return { refused: 'area' }
  }
}

/** The price chart's row of the table. */
function fixingEntitlement(v: Viewer): Entitlement {
  switch (v.kind) {
    case 'tenant':
      if (v.historyLicence) return 'licensee'
      if (v.verified) return 'customer'
      return { refused: v.orgType === 'customer' ? 'verification_required' : 'customers_only' }
    case 'index':
      return 'index'
    case 'regulator':
      return 'regulator'
    case 'held':
      return { refused: v.hold === 'mfa_enrolment' && v.verified ? 'two_step_required' : 'customers_only' }
    case 'acting':
      return { refused: 'acting' }
    case 'public':
    case 'staff':
      return { refused: 'customers_only' }
  }
}

/** True when `audienceFor` refused. */
export function isRefused(e: Entitlement): e is { refused: Exclude<ChartRefusal, 'not_found'> } {
  return typeof e === 'object'
}

/** A link to a price chart may be drawn for this viewer: a tenant seat whose `index.fixing`
 *  audience is `licensee` or `customer`. Index staff and the regulator reach charts through
 *  their own pages, never through a customer surface's link. */
export function chartLinkable(v: Viewer): boolean {
  const e = audienceFor(v, 'index.fixing')
  return e === 'licensee' || e === 'customer'
}

/** The access line: a key under the `charts` namespace, and its link when there is one. */
export type AccessLine = { key: `access.${string}`; link: { key: `access.${string}`; href: string } | null }

/** The one sentence a refused reader sees under today's headline (decisions/charts-audience.md
 *  §7.1), plus a link only for someone who can act on it:
 *
 *    customers_only          access.customersOnly   no link: the signed-out header already
 *                                                   carries "Sign in" and "Request access"
 *    verification_required   access.verify          access.verifyLink → Settings › Company, the verify sheet, only
 *                                                   when the seat may finish verification
 *    two_step_required       access.twoStep         access.twoStepLink → the person's own
 *                                                   account security page (always theirs)
 *    acting                  access.acting          no link
 *    not_found, barrier,     null — the page's own not-found, or no chart region at all
 *    area
 *
 *  Nothing here says "licence" or "upgrade": no chart is refused for want of one. */
export function accessLine(refused: ChartRefusal, v: Viewer): AccessLine | null {
  switch (refused) {
    case 'customers_only':
      return { key: 'access.customersOnly', link: null }
    case 'verification_required':
      return { key: 'access.verify', link: v.kind === 'tenant' && v.canVerify ? { key: 'access.verifyLink', href: settingsHref('company', { sheet: 'verify' }) } : null }
    case 'two_step_required':
      return { key: 'access.twoStep', link: { key: 'access.twoStepLink', href: routes.account.security } }
    case 'acting':
      return { key: 'access.acting', link: null }
    case 'not_found':
    case 'barrier':
    case 'area':
      return null
  }
}
