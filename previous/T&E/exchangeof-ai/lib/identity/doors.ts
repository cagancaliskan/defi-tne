/* The two identity doors — `/go/verify`, `/go/liveness` and their `/back/…` landings (Round 4 · Part 3 · Stage A, lane
   L4; ADR-0017 §3 decisions 2 and 6; lib/vendor-nav/registry.ts holds the contract and registers these).

   GO VERIFY (`/go/verify?id=<checkId>`, the sheet's "Continue verification"): the check must be this organisation's,
   still in review, and the seat one that may write the organisation's record (`settings.org.write`, the sheet's own
   rule). The vendor's case is opened if the submit could not open it (lib/identity/applicant.ts), and the answer is the
   vendor's hosted page for a top-level navigation — Sumsub's WebSDK link, or the mock hosted page in dev.

   GO LIVENESS (`/go/liveness?id=<checkId>`): only after the J32 consent tick (`runLivenessAction` stamps it and sets
   `liveness_status = 'consented'`). The link can be MAILED to a phone: the door asks for a session (it signs the person
   in first and comes back), checks the check is theirs, starts the vendor's video session bound to the check, stamps it
   (`video_liveness_ref`, `liveness_status = 'started'`) and sends the person to the vendor's page. Nothing is started
   without the tick, for an open check, or for another organisation's check.

   BACK (both): the vendor's `outcome` and `ref` on the return URL are hints and are never trusted — the session's own
   open checks are re-fetched from the vendor (lib/identity/record.ts) and the person lands on the verify sheet, which
   now reads where they stand ("Checking…"). A return with no session (a phone that is not signed in) refreshes
   nothing: the webhook and `kyb_poll` will. */
import { adapters, type AppAdapters } from '@/adapters'
import { can } from '@/lib/auth/access'
import type { AppSession } from '@/lib/auth/session'
import { log } from '@/lib/log'
import { asStaff, raw, rows } from '@/lib/queries/auth/sql'
import type { BackResolver, GoResolver } from '@/lib/vendor-nav/registry'

import { openApplicant } from './applicant'
import { recordLivenessVerdict, recordVendorVerdict } from './record'
import { identitySource, vendorRef } from './vendor-ref'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** How long a hosted link lives (seconds): long enough to finish on a phone, short enough not to sit in a mailbox. */
export const HOSTED_LINK_TTL_SEC = 1800

type Deps = { adapters?: () => Promise<Pick<AppAdapters, 'kyb' | 'liveness' | 'sanctions'>>; env?: Readonly<Record<string, string | undefined>> }

type OpenCheck = { id: string; status: string; vendor_status: string | null; liveness_status: string | null }

/** This organisation's check, as the seat may see it (app_staff columns only). */
async function ownCheck(session: AppSession, checkId: string): Promise<OpenCheck | null> {
  const tenantId = session.organizationId
  if (!tenantId) return null
  const found = await asStaff(session.userId, (tx) =>
    rows<OpenCheck>(
      tx,
      raw`select id::text as id, status::text as status, vendor_status, liveness_status
            from compliance.kyb_check where id = ${checkId}::uuid and tenant_id = ${tenantId}::uuid`,
    ),
  )
  return found[0] ?? null
}

function mayVerify(session: AppSession): boolean {
  return Boolean(session.organizationId) && session.orgType === 'customer' && can(session, 'settings.org.write')
}

export function goVerify(deps: Deps = {}): GoResolver {
  return async ({ session, locale, id, backUrl }) => {
    if (!id || !UUID.test(id)) return { refused: 'not_found' }
    if (!mayVerify(session)) return { refused: 'permission_denied' }
    const check = await ownCheck(session, id)
    if (!check || check.status !== 'pending') return { refused: 'not_found' }
    if (check.vendor_status === 'completed') return { refused: 'verification_submitted' }
    const opened = await openApplicant(session, session.organizationId as string, id, deps)
    if ('refused' in opened) return { refused: opened.refused === 'details_missing' ? 'profile_incomplete' : 'not_found' }
    const link = await (await (deps.adapters ?? adapters)()).kyb.hostedLink(opened.caseId, { locale, ttlSec: HOSTED_LINK_TTL_SEC, returnUrl: backUrl })
    return { url: link.url }
  }
}

export function goLiveness(deps: Deps = {}): GoResolver {
  return async ({ session, locale, id, backUrl }) => {
    if (!id || !UUID.test(id)) return { refused: 'not_found' }
    if (!mayVerify(session)) return { refused: 'permission_denied' }
    const check = await ownCheck(session, id)
    if (!check || check.status !== 'pending') return { refused: 'not_found' }
    // J32: no video check of a face without the explicit consent tick, first.
    if (check.liveness_status === null) return { refused: 'liveness_consent_missing' }
    if (check.liveness_status === 'passed') return { refused: 'liveness_done' }
    if (check.liveness_status === 'failed') return { refused: 'liveness_failed' }
    const env = deps.env ?? process.env
    const live = (await (deps.adapters ?? adapters)()).liveness
    const { sessionId, hostedUrl } = await live.start({ userId: session.userId, name: session.name, referenceCaseId: id }, { hosted: true, locale, returnUrl: backUrl })
    const ref = vendorRef(identitySource('LIVENESS', env), sessionId)
    await asStaff(session.userId, (tx) =>
      tx.execute(raw`update compliance.kyb_check
                        set video_liveness_ref = ${ref}, liveness_status = case when liveness_status = 'consented' then 'started' else liveness_status end
                      where id = ${id}::uuid and tenant_id = ${session.organizationId}::uuid and status = 'pending'
                        and liveness_status in ('consented', 'started', 'pending')`),
    )
    return { url: hostedUrl }
  }
}

/** The session's open checks, re-fetched (BACK's only job). */
async function refreshOwn(session: AppSession | null, kind: 'case' | 'liveness', finished: boolean, deps: Deps): Promise<null> {
  if (!session?.organizationId || session.orgType !== 'customer') return null
  const open = await asStaff(session.userId, (tx) =>
    rows<{ id: string }>(
      tx,
      kind === 'case'
        ? raw`select id::text as id from compliance.kyb_check
               where tenant_id = ${session.organizationId}::uuid and status = 'pending' and vendor_status in ('init', 'pending', 'on_hold')`
        : raw`select id::text as id from compliance.kyb_check
               where tenant_id = ${session.organizationId}::uuid and status = 'pending' and liveness_status in ('started', 'pending')`,
    ),
  )
  for (const c of open) {
    try {
      if (kind === 'case') await recordVendorVerdict(c.id, deps)
      else await recordLivenessVerdict(c.id, { ...deps, finished })
    } catch (e) {
      // The webhook and kyb_poll will try again; the person still lands on their sheet.
      log.warn('identity.back.refresh_failed', { kind, error: e instanceof Error ? e.name : 'unknown' })
    }
  }
  return null
}

export function backVerify(deps: Deps = {}): BackResolver {
  return async ({ session, outcome }) => refreshOwn(session, 'case', outcome === 'complete', deps)
}

export function backLiveness(deps: Deps = {}): BackResolver {
  return async ({ session, outcome }) => refreshOwn(session, 'liveness', outcome === 'complete', deps)
}
