/* /settings — the one Settings page (W4-L1, 26 Sep 2026; w4-settings-front.md §1, §2.3, §3, §4;
   DESIGN-DIRECTION T5; BUILD-SPEC-W3-7 V20, V21).

   It was a redirect to /settings/org. It is the page now: six sections — Company · People ·
   Connections · Payments · Agreements · Security — each a query state (`?section=`), never a page of
   its own, and every form that used to be a settings, onboarding or setup page is a sheet over its
   section (`?sheet=`) or, for the record itself, a form in place (`?edit=details`).

   THE ORDER OF EVERYTHING, before any section reads a row:
     1. the session (signed out: the sign-in sentence);
     2. the customer gate, inside <SettingsFrame> — org type, hold, seatless — with its one
        `settings.access_denied` row (tests/perimeter/area-gates.test.ts);
     3. `resolveSection` (lib/settings/sections.ts, pure): absent, unknown or a section this account
        does not have opens Company, no refusal; a known section the seat's verbs do not read is
        the section refusal IN the content column, with its own audit row
        (components/settings/section-refusal.tsx) — the section list beside it still lists only
        what the seat reads;
     4. the section's own reads, and the sheet's, in their components (./_sections, ./_sheets).
   The section list, the resolution and the URL are computed from the session alone; nothing is
   read for a seat the gate is about to refuse, because the body is an element the frame renders
   only after its gate.

   READS AND WRITES ARE TWO QUESTIONS. `can()` is false for every write under impersonation, and
   three sections are read through verbs that are writes (Payments' `payment_method.write`,
   Agreements' `acknowledgement.sign` …). So which section an ops_admin acting as an owner may READ
   is `can()` plus what only the impersonation withholds; whether a form is drawn stays `can()`,
   and a writing sheet draws the impersonation refusal where its form would be.

   Each section opens its own sheets from the URL (`?sheet=`, `isSheetOf`); with `?from=home` (a
   Home setup row) a sheet's last form returns to Home with `?done=<setupKey>`, and Home draws
   "{step}: done." only when that row is really gone (§5.2). */
import { getTranslations, setRequestLocale } from 'next-intl/server'

import { EmptyState } from '@/components/app/empty-state'
import { SettingsFrame, loadSettings, type SettingsContext } from '@/components/auth/settings-frame'
import { refusedOnlyByImpersonation } from '@/components/auth/impersonation-refusal'
import { sectionRefusal } from '@/components/settings/section-refusal'
import type { SettingsNav } from '@/components/settings/settings-layout'
import type { Locale } from '@/i18n/routing'
import { personalTextsSignable } from '@/lib/auth/personal-texts'
import type { Permission } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'
import { routes } from '@/lib/routes'
import {
  FIRST_SECTION,
  isSheetOf,
  resolveSection,
  sectionLabelKey,
  sectionsFor,
  settingsHref,
  type Audience,
  type SettingsSection,
} from '@/lib/settings/sections'
import { accountKindOf, experienceOf } from '@/lib/ui/audience'
import { BUILT_SECTIONS, SettingsSectionBody, type SettingsQuery } from './_sections'

type Resolved = { kind: 'show' | 'refuse'; section: SettingsSection }

export default async function SettingsPage({ params, searchParams }: PageProps<'/[locale]/settings'>) {
  const { locale } = await params
  setRequestLocale(locale)
  const [t, a, sp, ctx] = await Promise.all([getTranslations(), getTranslations('auth'), searchParams, loadSettings()])
  const { session } = ctx
  const frame = { locale: locale as Locale, current: routes.settings.root, session, title: t('settings.nav.title') }

  if (!session) {
    return (
      <SettingsFrame {...frame}>
        <EmptyState sentence={a('guard.signInRequired')} action={{ label: a('login.submit'), href: routes.auth.login }} />
      </SettingsFrame>
    )
  }

  const reads = (p: Permission): boolean => ctx.can(p) || refusedOnlyByImpersonation(session, ctx.can, p)
  /* The account's experience (lib/ui/audience.ts `experienceOf`, Round 3 Stage 3): its kind, its
     active members and its live departments, all read with the seat (`membershipsOf`). It decides
     which sections exist and what People shows (`peopleViewOf`). */
  const audience: Audience = {
    personal: session.accountKind === 'personal',
    textsPending: !personalTextsSignable(session),
    experience: experienceOf({ accountKind: accountKindOf(session), activeMembers: session.activeMembers, departments: session.departments ?? 0 }),
  }
  /** One query parameter as the URL carried it, or null (absent, empty or repeated). */
  const param = (k: string): string | null => {
    const v = sp[k]
    return typeof v === 'string' && v !== '' ? v : null
  }

  /* A section whose body is not on disk yet (W4-L2's four, until its wire step) opens Company, as
     an unknown one does; a refusal is a refusal whether the body exists or not. */
  const asked = resolveSection(param('section') ?? undefined, reads, audience)
  const resolved: Resolved = asked.kind === 'show' && !BUILT_SECTIONS.has(asked.section) ? { kind: 'show', section: FIRST_SECTION } : asked
  const section = resolved.section

  const nav: SettingsNav = {
    label: t('settings.sectionsLabel'),
    items: sectionsFor(reads, audience)
      .filter((x) => BUILT_SECTIONS.has(x))
      .map((x) => ({ key: x, label: t(sectionLabelKey(x, audience.personal)), href: settingsHref(x), current: resolved.kind === 'show' && x === section })),
  }

  const sheet = param('sheet')
  const flowStep = param('step')
  const q: SettingsQuery = {
    section,
    sheet: resolved.kind === 'show' && isSheetOf(section, sheet) ? sheet : null,
    id: param('id'),
    edit: param('edit') === 'details' ? 'details' : null,
    from: param('from') === 'home' ? 'home' : null,
    step: flowStep,
    verify: param('verify') === '1',
    raw: firstValues(sp),
  }

  return (
    <SettingsFrame {...frame} nav={nav} heading={t(sectionLabelKey(section, audience.personal))}>
      <SettingsBody locale={locale as Locale} session={session} ctx={ctx} reads={reads} audience={audience} resolved={resolved} q={q} />
    </SettingsFrame>
  )
}

/** Every query parameter's first value (the section kit reads its sheets' own steps from it). */
function firstValues(sp: Record<string, string | string[] | undefined>): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {}
  for (const [k, v] of Object.entries(sp)) {
    const first = Array.isArray(v) ? v[0] : v
    if (typeof first === 'string' && first !== '') out[k] = first
  }
  return out
}

/** Everything under the gate: the section refusal, or the section (which opens its own sheet). */
async function SettingsBody({
  locale,
  session,
  ctx,
  reads,
  audience,
  resolved,
  q,
}: {
  locale: Locale
  session: AppSession
  ctx: SettingsContext
  reads: (p: Permission) => boolean
  audience: Audience
  resolved: Resolved
  q: SettingsQuery
}) {
  if (resolved.kind === 'refuse') {
    return <div data-template="settings" data-settings-section-refused={resolved.section}>{await sectionRefusal(session, locale, resolved.section)}</div>
  }
  const tenant = ctx.tenant
  if (!tenant) return null

  return (
    <div data-template="settings" data-settings-current={q.section}>
      <SettingsSectionBody locale={locale} session={session} tenant={tenant} ctx={ctx} reads={reads} audience={audience} q={q} />
    </div>
  )
}
