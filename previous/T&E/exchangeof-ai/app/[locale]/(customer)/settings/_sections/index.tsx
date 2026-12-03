/* <SettingsSectionBody> — the one dispatcher for the six sections of /settings (W4-L1, 26 Sep 2026;
   BUILD-SPEC-W3-7 §3.0; the Market's `_sheets/index.tsx` is the precedent).

   The page (W4-L1) resolves the section, runs the gate and the section refusal, draws the section
   list and the section's h2, and hands the section its props; the dispatcher picks the body. A
   SECTION OPENS ITS OWN SHEETS from the URL (`isSheetOf`), so the page knows six components and
   nothing about any sheet: Company opens `verify`; People, Connections, Payments and Agreements
   open theirs.

   TWO PROP SHAPES MEET HERE, ONCE. Company and Security (W4-L1) take `SettingsSectionProps`
   (./types.ts: the tenant's row, `loadSettings()`'s context, the read predicate, the parsed
   query); People, Connections, Payments and Agreements (W4-L2) take the section kit's
   (components/settings/section-kit.tsx: the tenant context, `can`, the URL's first values). The
   adapter below is the only place that knows both; B1-R folds them into one. */
import { activeTenant } from '@/lib/auth/session'
import { mayReadSection, type SettingsSection } from '@/lib/settings/sections'
import type { SettingsSectionProps as KitProps } from '@/components/settings/section-kit'

import { AgreementsSection } from './agreements'
import { CompanySection } from './company'
import { ConnectionsSection } from './connections'
import { PaymentsSection } from './payments'
import { PeopleSection } from './people'
import { SecuritySection } from './security'
import type { SettingsSectionProps } from './types'

export type { SettingsQuery, SettingsSectionProps } from './types'

/** The sections with a body on disk — all six since W4-L2's sections landed. A key taken out of
 *  here makes the page list it no more and open Company for it (a half-merged batch never draws an
 *  empty section). */
export const BUILT_SECTIONS: ReadonlySet<SettingsSection> = new Set<SettingsSection>(['company', 'people', 'connections', 'payments', 'agreements', 'security'])

/** The section kit's props, from the page's: the organisation as a tenant context, the grant-aware
 *  `can` (writes and the kit's own reads), and every query parameter's first value. */
function kitProps(p: SettingsSectionProps): KitProps | null {
  const tenant = activeTenant(p.session)
  if (!tenant) return null
  return { locale: p.locale, session: p.session, tenant, can: p.ctx.can, audience: p.audience, query: p.q.raw }
}

export async function SettingsSectionBody(p: SettingsSectionProps) {
  // The page has already refused a section the seat does not read; this is the backstop.
  if (!mayReadSection(p.reads, p.q.section)) return null
  switch (p.q.section) {
    case 'company':
      return <CompanySection {...p} />
    case 'security':
      return <SecuritySection {...p} />
  }
  const kit = kitProps(p)
  if (!kit) return null
  switch (p.q.section) {
    case 'people':
      return <PeopleSection {...kit} />
    case 'connections':
      return <ConnectionsSection {...kit} />
    case 'payments':
      return <PaymentsSection {...kit} />
    case 'agreements':
      return <AgreementsSection {...kit} />
  }
}
