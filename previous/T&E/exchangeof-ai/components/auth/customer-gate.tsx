/* The gate on the two customer-entity surfaces: onboarding and settings.

   Both describe ONE organisation — the entity behind a customer: its legal identity, its
   ultimate beneficial owners, its payout destination, its seats, its acknowledgements. A
   seat in the operating organisation, in the index administrator or in a provider
   organisation has no entity of that kind on this venue, and the pages say nothing true
   when opened from one. Until now they rendered anyway: a provider's consent authority
   opening /onboarding/kyb was served the whole tier ladder and the submit form, with the
   provider's own organisation named on it (verified 16 Sep against the dev preview: 200,
   no refusal, no audit row).

   The refusal is the product working, not an error (product.md §0), so it follows the shape
   the Index route group's layout set for GOV3: the REF state with a reason CODE, the rule it
   enforces, the seat that was held — and an `audit_event` written BEFORE the page renders.
   The row is the point. An attempt refused silently is, a year later, indistinguishable from
   one that never happened, and `refused: [every non-customer role]` is a claim the venue has
   to be able to evidence (integrity §2.3; 04 §8).

   GOV3's `barrier_crossing` is deliberately NOT the code here: that refusal is about reading
   the index administrator from an operating seat. This one is the static permission matrix
   saying a customer surface belongs to customer organisations — `permission_denied`. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { roleGloss, roleName } from '@/components/admin/glosses'
import { RoleLabel } from '@/components/admin/role-label'
import { Refusal } from '@/components/app/refusal'
import { Shell } from '@/components/app/shell'
import { HOLD_REMEDY } from '@/components/auth/refusal-copy'
import { refusalRule, type AuthRefusalCode } from '@/components/auth/refusals'
import type { AuditAction } from '@/domain/audit'
import type { Locale } from '@/i18n/routing'
import { areaDeniedAction, areaOfRoute, can, holdRefusal, mayEnterArea } from '@/lib/auth/access'
import { handlerAuditMeta } from '@/lib/auth/handler-audit'
import { landingForRole } from '@/lib/auth/landing'
import { readRuleOf, ruleAdmits } from '@/lib/auth/page-read'
import { crossesBarrier, recordBarrierAttempt, type AppSession } from '@/lib/auth/session'
import { writeAuditOnce } from '@/lib/queries/auth/audit'
import { authedShellData } from '@/lib/queries/auth/shell'
import { routes, type AreaKey } from '@/lib/routes'

/** The audit action, one per surface, so the register reads as the attempt it was. `Extract`
 *  rather than a bare union: a name that is not in domain/audit's catalogue resolves to
 *  `never` here and the callers stop compiling, which is the tie the coverage test cannot
 *  make for an action passed as a value. */
export type CustomerGateAction = Extract<AuditAction, 'onboarding.access_denied' | 'settings.access_denied'>

/** An area's own words for its refusal. The CODE, the RULE and the audit row are the
 *  gate's and never vary; only the sentence (and the heading) may speak the area's
 *  language — "this seat does not carry a desk role" reads better on /desk than the
 *  generic sentence does. */
export type GateCopy = { title?: string; message?: string }

/** Null when this seat may open the surface; otherwise the refusal to render in its place.
 *  The caller has already handled "no session" and "no seat" — those are their own states
 *  (the waitlist, the sign-in prompt), not refusals. */
export async function customerOnlyGate(
  session: AppSession,
  locale: Locale,
  current: string,
  action: CustomerGateAction,
  copy?: GateCopy,
): Promise<ReactNode | null> {
  if (session.orgType !== 'customer') {
    return inShell(session, locale, current, await refusalOf(session, current, { action, key: 'customerOnly', copy, heading: true }))
  }
  // A customer seat whose session is HELD (see "THE HOLD" below): the surface is theirs, the
  // hold is the only reason it is closed, and the refusal says how to lift it.
  const held = holdRefusal(session)
  if (held) return inShell(session, locale, current, await holdRefusalOf(session, current, action, held, true))
  /* A customer page with a READ RULE (W2 C0, the LP-5 hand-off): `/settings/payout` and
     `/settings/billing` open only for the seats that deal with money (PAGE_READ in
     lib/auth/page-read.ts). Any other customer surface has no rule and opens, as before. The
     refusal is the page's own sentence (`auth.guard.page`), its rule in the audit row. */
  const rule = pageRuleRefusing(session, current)
  return rule === null ? null : inShell(session, locale, current, await refusalOf(session, current, { action, key: 'page', copy, heading: true, pageRule: rule }))
}

/* ── THE HOLD (SECURITY-R1 SEC-011, SEC-015; lib/auth/access.ts "A HELD SESSION") ──────────

   A session is HELD when its person holds a seat that needs two-step sign-in without it
   (`mfa_required`), or a staff or index seat whose trading prohibition is older than a year
   (`trading_prohibition_stale`). Under a hold `mayEnterArea` refuses every area, so the gate
   used to answer the held owner of a customer organisation at /register exactly as it answers a
   stranger: `permission_denied`, "Your role does not include this area", and a "Go to your area"
   button that led to the next refusal. Both halves were false — the area is theirs, and there was
   no way on from there.

   So a refusal names the hold ONLY when the hold is the whole reason: the seat would enter this
   area (or this customer surface) without it. A seat that is refused anyway — a provider at
   /onboarding, a desk seat at /market — is refused as before, `permission_denied`, whatever its
   hold, because that is true of it held or not (and the smoke sweep's refused half reads that
   code). The remedy is the account page, which never asks a verb and so still opens under a hold
   (`routes.account.security`: turn two-step sign-in on, or sign the prohibition). The audit row
   is the area's own, with the hold as its reason. */
function holdIsTheReason(session: AppSession, area: AreaKey): 'mfa_required' | 'trading_prohibition_stale' | null {
  const held = holdRefusal(session)
  if (held === null) return null
  return mayEnterArea({ ...session, hold: null }, area) ? held : null
}

async function holdRefusalOf(
  session: AppSession,
  current: string,
  action: AuditAction,
  code: 'mfa_required' | 'trading_prohibition_stale',
  heading: boolean,
): Promise<ReactNode> {
  const auditId = await writeAuditOnce(`${session.sessionId}|${action}|${current}`, {
    tenantId: session.organizationId,
    actorUserId: session.userId,
    actorRole: session.role,
    action,
    resource: current,
    ip: session.ip,
    meta: { role: session.role ?? 'none', org_type: session.orgType ?? 'none', reason: code },
  })
  const [t, c] = await Promise.all([getTranslations('auth'), getTranslations('common')])
  const copy = HOLD_REMEDY[code]
  return (
    <>
      {heading ? <h1 className="mb-4">{t(copy.title)}</h1> : null}
      <Refusal
        code={code}
        rule={refusalRule(code)}
        message={t(`refusals.${code}`)}
        auditId={auditId ?? undefined}
        action={{ label: t(copy.label), href: routes.account.security }}
        labels={{ label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }}
      />
    </>
  )
}

/* ── the area gate ────────────────────────────────────────────────────────────────────

   One line at the top of an area's frame — and of any page that reads before its frame
   renders — and that area's REF state is complete:

     const refused = await areaGate(session, locale, current)
     if (refused) return refused

   It answers the question the frames were each answering half of. `MarketFrame` refused a
   seat whose ORG TYPE was wrong (a provider, a staff seat) and audited it, but not a
   customer seat whose ROLE does not carry the area — `finance` and `engineer` hold
   `['register']` only, so `/market` served them the whole page. `RegisterFrame` refused the
   wrong org type with a visible REF but wrote no `audit_event`, so the refusal could not be
   evidenced afterwards. The desk, compliance, admin, regulator and index frames each kept a
   hand-written role list that had drifted from the matrix. All of them are one predicate —
   `mayEnterArea` — and one row.

   A frame renders inside the shell the seat actually has, so the gate brings the shell
   (`areaGate`); a frame that already draws its own shell around a gate's answer takes the
   body only (`areaRefusal`). Call either BEFORE any query: the point is that the rows are
   never read. `tests/perimeter/area-gates.test.ts` holds every frame and area layout to it.

   The index area keeps GOV3's more specific refusal: a staff seat at /index/* is refused as
   a `barrier_crossing` with a `barrier_crossing_attempt` row, never as a generic
   `permission_denied` — and the (index) layout and the page's frame share that one row.

   Returns null when the seat may enter, or when there is no session — signing in is the
   caller's own state, not a refusal. A session with no role is refused: it holds no area. */
export async function areaGate(session: AppSession | null, locale: Locale, current: string, copy?: GateCopy): Promise<ReactNode | null> {
  if (!session) return null
  const body = await areaRefusal(session, current, { ...copy, heading: true })
  return body ? inShell(session, locale, current, body) : null
}

/** The body of the area refusal (heading optional), for a frame that owns its shell. */
export async function areaRefusal(
  session: AppSession | null,
  current: string,
  copy?: GateCopy & { heading?: boolean },
): Promise<ReactNode | null> {
  if (!session) return null
  const area = areaOfRoute(current)
  if (!area) return null
  if (area === 'index' && crossesBarrier(session)) return barrierRefusal(session, copy?.heading ?? false)
  if (mayEnterArea(session, area)) {
    const rule = pageRuleRefusing(session, current)
    if (rule === null) return null
    return refusalOf(session, current, { action: areaDeniedAction(area), key: 'page', copy, heading: copy?.heading ?? false, pageRule: rule })
  }
  const held = holdIsTheReason(session, area)
  if (held) return holdRefusalOf(session, current, areaDeniedAction(area), held, copy?.heading ?? false)
  return refusalOf(session, current, { action: areaDeniedAction(area), key: 'area', copy, heading: copy?.heading ?? false })
}

/* ── the page read rule (25 Sep 2026, founder answer 5; ADR-0012) ─────────────────────

   Past the area, a staff page asks its read rule (`PAGE_READ`, lib/auth/page-read.ts): the seat
   must hold one of the page's read verbs. ops_admin enters the desk for instrument rules and
   register-ops; `/desk/deals` refuses it here, with the area's own audit action (the attempt is
   an attempt on the desk) and the rule in the row's detail, before the page reads anything —
   this runs where the area gate runs, first line of the page.

   The frame's area sentence ("Your role does not include the desk") would be false for a seat
   that is in the desk, so a page refusal says its own (`auth.guard.page`) and ignores
   `copy.message`. The session is not held here — `mayEnterArea` has already answered for it —
   so `can`'s answer is the verbs'. Returns the refusing rule's verbs, or null when it opens. */
function pageRuleRefusing(session: AppSession, current: string): string | null {
  if (ruleAdmits(current, (p) => can(session, p))) return null
  return readRuleOf(current)?.anyOf.join(',') ?? 'none'
}

/** The area refusal for a ROUTE HANDLER: the same audit row, once per session and path, as
 *  `areaRefusal` writes — and no markup, because a Route Handler cannot translate (next-intl
 *  reads the request locale through `next/root-params`, which Next 16 does not support in
 *  Route Handlers; the Market export 500'd on exactly that, 22 Sep 2026). True when refused;
 *  the handler answers the bare code. */
export async function areaRefusedInHandler(session: AppSession, current: string): Promise<boolean> {
  const area = areaOfRoute(current)
  if (!area) return false
  // Past the area, the page's read rule (see `pageRuleRefusing`): the same row, its rule named.
  const pageRule = mayEnterArea(session, area) ? pageRuleRefusing(session, current) : null
  if (mayEnterArea(session, area) && pageRule === null) return false
  const action = areaDeniedAction(area)
  await writeAuditOnce(`${session.sessionId}|${action}|${current}`, {
    tenantId: session.organizationId,
    actorUserId: session.userId,
    actorRole: session.role,
    action,
    resource: current,
    ip: session.ip,
    // `handlerAuditMeta` (SECURITY-R2 SEC2-018): a refusal met under an impersonation names the
    // administrator, as every guard's `stamped()` does for a Server Action.
    meta: handlerAuditMeta(session, { role: session.role ?? 'none', org_type: session.orgType ?? 'none', ...(pageRule === null ? {} : { page_rule: pageRule }) }),
  })
  return true
}

/** Refuse unconditionally, as the area of `current`: for an area whose own predicate is
 *  STRICTER than the matrix (the provider portal also asks that the membership be a
 *  provider organisation — components/provider/access.ts). Same code, rule and row. */
export async function refuseArea(session: AppSession, locale: Locale, current: string, area: AreaKey, copy?: GateCopy): Promise<ReactNode> {
  return inShell(session, locale, current, await refusalOf(session, current, { action: areaDeniedAction(area), key: 'area', copy, heading: true }))
}

/** The hold refusal, as the area of `current`, for an area whose own predicate already found the
 *  hold to be the whole reason (the provider portal: `providerAreaStatus` answers `held` only for
 *  a provider seat in a provider organisation — SECURITY-R2 SEC2-013, hand-off H-1). The same
 *  code, remedy (`routes.account.security`) and row as the customer areas' hold branch. */
export async function refuseAreaHeld(session: AppSession, locale: Locale, current: string, area: AreaKey): Promise<ReactNode> {
  const code = holdRefusal(session) ?? 'mfa_required'
  return inShell(session, locale, current, await holdRefusalOf(session, current, areaDeniedAction(area), code, true))
}

/** GOV3, for the (index) route group's layout: a staff seat is refused at the barrier. */
export async function barrierGate(session: AppSession, locale: Locale): Promise<ReactNode | null> {
  if (!crossesBarrier(session)) return null
  return inShell(session, locale, routes.index.root, await barrierRefusal(session, true))
}

// ── rendering ───────────────────────────────────────────────────────────────────────────

async function inShell(session: AppSession, locale: Locale, current: string, body: ReactNode): Promise<ReactNode> {
  const shell = await authedShellData(session, locale, current)
  return <Shell {...shell}>{body}</Shell>
}

/** The REF state every area refusal renders: the reason CODE, the rule it enforces, the
 *  audit id, and the seat that was held. The row is written first. */
async function refusalOf(
  session: AppSession,
  current: string,
  opts: { action: AuditAction; key: 'customerOnly' | 'area' | 'page'; copy?: GateCopy; heading: boolean; pageRule?: string },
): Promise<ReactNode> {
  const auditId = await writeAuditOnce(`${session.sessionId}|${opts.action}|${current}`, {
    tenantId: session.organizationId,
    actorUserId: session.userId,
    actorRole: session.role,
    action: opts.action,
    resource: current,
    ip: session.ip,
    meta: { role: session.role ?? 'none', org_type: session.orgType ?? 'none', ...(opts.pageRule === undefined ? {} : { page_rule: opts.pageRule }) },
  })
  const t = await getTranslations('auth')
  // A page refusal's sentence is the page's: the frame's area sentence would be false for a seat
  // that is in the area.
  const message = opts.key === 'page' ? undefined : opts.copy?.message
  return refusalMarkup(session, {
    code: 'permission_denied',
    title: opts.heading ? ((opts.key === 'page' ? undefined : opts.copy?.title) ?? t(`guard.${opts.key}Title`)) : null,
    message: message ?? t(`guard.${opts.key}`),
    auditId,
  })
}

async function barrierRefusal(session: AppSession, heading: boolean): Promise<ReactNode> {
  const auditId = await recordBarrierAttempt(session, routes.index.root)
  const t = await getTranslations('auth')
  return refusalMarkup(session, { code: 'barrier_crossing', title: heading ? t('barrier.title') : null, message: t('barrier.body'), auditId })
}

async function refusalMarkup(
  session: AppSession,
  r: { code: AuthRefusalCode; title: string | null; message: string; auditId: string | null },
): Promise<ReactNode> {
  const [t, c, adm] = await Promise.all([getTranslations('auth'), getTranslations('common'), getTranslations('admin')])
  return (
    <>
      {r.title ? <h1 className="mb-4">{r.title}</h1> : null}
      <Refusal
        code={r.code}
        rule={refusalRule(r.code)}
        message={r.message}
        auditId={r.auditId ?? undefined}
        /* THE WAY OUT. This refusal is what a seat meets after typing a URL or following a
           stale link, and until now it ended there: a code, a rule, an audit id, and a page
           with nothing on it to click. `landingForRole` already knows the first area the
           matrix gives this role — the same resolver sign-in uses — so the refusal can name
           it. A refused page that is also a dead end is two problems, not one. */
        action={{ label: t('guard.goToYourArea'), href: landingForRole(session.role) }}
        labels={{ label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }}
      />
      <p className="mt-4 mb-0">
        <span className="mr-2 text-footnote text-muted-foreground">
          {t('barrier.roleHeld')}
        </span>
        {/* The seat ITSELF (ADR-0010 §7): this chip read "Role" whatever the role was, so the
            one fact the line exists to state was only in `title`. A role is an identifier —
            the slug the matrix and the audit row carry, untranslated (CLAUDE.md rule 10) — so
            it is printed as itself with its one-line gloss beside it, grey; not a pill, which
            never wraps, and the widest role gloss is wider than a phone (ui-rules §2). A
            session with no seat in this organisation says so with the dash. */}
        {session.role ? <RoleLabel code={session.role} name={roleName(adm, session.role)} description={roleGloss(adm, session.role)} /> : '—'}
      </p>
    </>
  )
}
