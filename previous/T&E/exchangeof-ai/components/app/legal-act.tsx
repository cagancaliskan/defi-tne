/* <LegalAct> — the one shape of a legal act (X1), and the "Signing as …" line it carries
   (B1-C0, 26 Sep 2026; BUILD-SPEC-W3-7 V24; w4-settings-front.md §4.8, §7.1).

   Moved here, unchanged, from app/[locale]/(customer)/market/_sheets/buyer-steps.tsx (W2-L5), so
   that the Buy steps, Settings › Agreements and a commitment's verify mode draw ONE component
   (rule 5): a neutral hairline box, the title at 15/500, the full text at 14/22 with no inner
   scroll, the signing-as line, then the caller's form (the tick directly before the one button,
   which is never disabled). Legal texts are read where they are (R27) — this component takes the
   text as a prop and never names a key. */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import type { AppSession, TenantContext } from '@/lib/auth/session'
import { endWithOneStop, signingAsKey } from '@/lib/ui/audience'

/** The legal act's box (X1): a neutral hairline, the title at 15/500, the full text at 14/22 with
 *  no inner scroll, the signing-as line, then the form (tick, button). */
export function LegalAct({ act, title, titleId, body, signingAs, children }: { act: string; title: string; titleId?: string; body: string; signingAs: string; children: ReactNode }) {
  return (
    <section data-legal-act={act} aria-label={title} className="flex flex-col gap-3 rounded-lg border p-4">
      {/* The step's title when the act IS the step: announced when the step changes (T4). */}
      <h3 id={titleId} aria-live={titleId ? 'polite' : undefined} className="m-0 text-callout font-medium">
        {title}
      </h3>
      <p className="m-0 max-w-[68ch] text-body">{body}</p>
      <p className="m-0 text-footnote text-muted-foreground" data-signing-as="">
        {signingAs}
      </p>
      {children}
    </section>
  )
}

/** "Signing as …" for this seat: a team names the role, a one-person company drops it, a
 *  personal account signs for itself (J16; lib/ui/audience.ts `signingAsKey`). */
export async function signingAsLine(session: AppSession, tenant: TenantContext): Promise<string> {
  const c = await getTranslations('common')
  const a = await getTranslations('admin')
  const key = signingAsKey(tenant).replace('common.', '')
  const role = tenant.role && a.has(`roleName.${tenant.role}`) ? a(`roleName.${tenant.role}`) : (tenant.role ?? '')
  return endWithOneStop(c(key, { name: session.name, role, org: session.organizationName ?? '' }))
}
