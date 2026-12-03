/* The Settings section refusal (B1-C0, 26 Sep 2026; BUILD-SPEC-W3-7 V21; w4-settings-front.md §3.3).

   A seat that follows a link into a section of /settings its verbs do not read (`SECTION_READ`,
   lib/settings/sections.ts) is refused IN the content column — the section list beside it still
   lists only what the seat reads. It is the house REF, as `/settings/payout` answers today:

     · a `role="alert"` <Refusal> with the code `permission_denied`, one sentence
       (`settings.guard.section`), and the rule in its Details fold (ADR-0012, staff and money
       least privilege);
     · ONE audit row, `settings.access_denied { section }`, written BEFORE anything renders and at
       most once per request (`writeAuditOnce`, keyed session · action · the section's URL).

   The page calls it after the customer gate and `resolveSection`, before any section query runs
   (tests/perimeter/settings-shape.test.ts holds `_sections/**` to it). It lives in its own file
   because components/auth/customer-gate.tsx is open in security round 2 (V3, V21): it composes the
   house <Refusal> and imports `writeAuditOnce`, and changes nothing of the gate's. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Refusal } from '@/components/app/refusal'
import type { Locale } from '@/i18n/routing'
import type { AppSession } from '@/lib/auth/session'
import { writeAuditOnce } from '@/lib/queries/auth/audit'
import { settingsHref, type SettingsSection } from '@/lib/settings/sections'

/** The rule the refusal cites, and the audit row names. `<citation> — <sentence>`, the shape every
 *  rule map uses (components/app/refusal.tsx reads the em dash). */
export const SECTION_RULE = 'ADR-0012; integrity §2.3 — each part of Settings opens for the seats whose verbs read it; money and agreements are read only by the seats that deal with them'

/** The audit action this refusal writes (a CustomerGateAction; domain/audit/actions.ts). */
export const SECTION_REFUSAL_ACTION = 'settings.access_denied' as const

/** The refusal of one section, with its audit row written first. */
export async function sectionRefusal(session: AppSession, locale: Locale, section: SettingsSection): Promise<ReactNode> {
  const resource = settingsHref(section)
  const auditId = await writeAuditOnce(`${session.sessionId}|${SECTION_REFUSAL_ACTION}|${resource}`, {
    tenantId: session.organizationId,
    actorUserId: session.userId,
    actorRole: session.role,
    action: SECTION_REFUSAL_ACTION,
    resource,
    ip: session.ip,
    meta: { section, role: session.role ?? 'none', org_type: session.orgType ?? 'none' },
  })
  const [t, c] = await Promise.all([getTranslations({ locale, namespace: 'settings' }), getTranslations({ locale, namespace: 'common' })])
  return (
    <div data-section-refusal={section}>
      <Refusal
        code="permission_denied"
        rule={SECTION_RULE}
        message={t('guard.section')}
        auditId={auditId ?? undefined}
        labels={{ label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') }}
      />
    </div>
  )
}
