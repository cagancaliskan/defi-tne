/* The seam between the Settings page and its sections (W4-L1, 26 Sep 2026; BUILD-SPEC-W3-7 §3.0).

   The page (W4-L1) parses the URL, runs the gate and the section read, and hands a section these
   props; the dispatcher (./index.tsx) picks the section, and a section opens its own sheets.
   Company and Security (W4-L1) take these props; People, Connections, Payments and Agreements
   (W4-L2) take the section kit's (components/settings/section-kit.tsx), which the dispatcher
   builds from these. A section never re-reads the session and never re-parses the URL.

   BY THE TIME A SECTION RENDERS: the customer gate has passed (a customer seat with an
   organisation, not held), the section exists for this account (`sectionExists`) and the seat's
   verbs read it (`mayReadSection`). A section still asks `mayReadSection(p.reads, …)` before its
   first query (tests/perimeter/settings-shape.test.ts): a component that trusts its caller is one
   refactor away from reading for the wrong seat. */
import type { SettingsContext } from '@/components/auth/settings-frame'
import type { Locale } from '@/i18n/routing'
import type { Permission } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'
import type { TenantRow } from '@/lib/queries/auth/tenant'
import type { Audience, SettingsSection } from '@/lib/settings/sections'

/** The URL of /settings, parsed once (w4-settings-front.md §2.3). Every value is as the URL
 *  carried it; `section` is the RESOLVED section (never absent, never unknown). */
export type SettingsQuery = {
  section: SettingsSection
  /** `?sheet=`, only when it is one of this section's sheets (`isSheetOf`). */
  sheet: string | null
  /** `?id=` — a member, a source, an agreement kind. Any string; a sheet answers a bad one. */
  id: string | null
  /** `?edit=details`: the inline record form (Company / Your details). Ignored with a sheet. */
  edit: 'details' | null
  /** `?from=home`: a save returns to Home with `?done=<setupKey>` (§5.2). */
  from: 'home' | null
  /** `?step=` — a flow sheet's step (verify: `owners`, `video`; personal: `statement`, `id`). */
  step: string | null
  /** `?verify=1` — Security › Company activity runs the chain check. */
  verify: boolean
  /** Every query parameter's first value, as the URL carried it — the section kit's `query`
   *  (components/settings/section-kit.tsx), whose sheets read their own steps (`provider`, `run`). */
  raw: Readonly<Record<string, string | undefined>>
}

export type SettingsSectionProps = {
  locale: Locale
  /** A customer seat with an organisation (the frame's gate let it through). */
  session: AppSession
  /** The organisation's row (`activeTenantRow`). */
  tenant: TenantRow
  /** `loadSettings()`: `can` (grant-aware, and false for every write under impersonation), the
   *  refusal and table labels. Draw a WRITE control only when `ctx.can(verb)`. */
  ctx: SettingsContext
  /** For READ decisions only: `ctx.can`, plus what only the impersonation withholds — an ops_admin
   *  acting as an owner reads the owner's Agreements, and signs nothing. */
  reads: (p: Permission) => boolean
  audience: Audience
  q: SettingsQuery
}
