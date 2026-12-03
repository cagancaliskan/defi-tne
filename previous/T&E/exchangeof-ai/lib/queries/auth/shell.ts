/* The signed-in shell.

   P0's `shellData()` lists every area and leaves org and user null, because in P0 there was
   no session. This wraps it with the session's answers:

     · AREAS the roles allow. The area switcher is not a menu with disabled entries — an
       area a session cannot enter is an area it does not see, because a visible Index tab
       on a desk seat is an invitation to try, and the attempt is a `barrier_crossing_
       attempt` row (GOV3).
     · the ACTIVE ORGANISATION (ADR-08 — in the session, never in the URL).
     · the person and the role they hold in it.

   Everything else — the sidebar registry, the palette, the strings — stays P0's. */
import type { Locale } from '@/i18n/routing'
import { fill } from '@/components/figure/labels'
import { shellData, type ShellData } from '@/components/app/shell-data'
import { AREAS, areaOf, routes, type AreaKey } from '@/lib/routes'
import type { Viewer } from '@/lib/entity'
import { ruleAdmits } from '@/lib/auth/page-read'
// NOT `can` from lib/auth/access: that module used to import `areasFor` from THIS one (now
// lib/auth/areas.ts), and access.ts reaches the session and database modules the shell keeps off. `shellCan` below restates `can` from the same three parts of
// lib/auth/roles.ts, and a test holds the two equal.
import { isReadVerb, permits, roleFits, type Permission } from '@/lib/auth/roles'
import type { AppSession } from '@/lib/auth/session'
import { accountKindOf, experienceOf, type Experience } from '@/lib/ui/audience'
import { log } from '@/lib/log'

/* `AREAS_BY_ROLE` and `areasFor` live in lib/auth/areas.ts since the W2 closing gate (the import
   chain of every server action no longer reaches this module); re-exported here unchanged. */
export { AREAS_BY_ROLE, areasFor } from '@/lib/auth/areas'
import { areasFor } from '@/lib/auth/areas'

/** The reader, shaped for `hrefFor()` / `<EntityRef>` (J5: named apart from the charts'
 *  `viewerOf`, lib/charts/entitlement.ts). The areas this session may enter (`shellAreas`:
 *  holds and misfits enter none) and `mayOpen` — the page's read rule over the session's verbs
 *  — so a link is drawn only to a page that opens: a desk seat's organisation name is plain text
 *  where it used to link a KYB file, ops_admin's still opens `/admin/orgs/:id`.
 *
 *  Restates `mayOpen` (lib/auth/access.ts) from `shellAreas` and `shellCan` for the reason
 *  `shellCan` restates `can`: access.ts imports this module. tests/perimeter/staff-reach.test.ts
 *  holds the two equal over every role and every staff page. Null (nobody signed in) is a
 *  reader with no area. */
export function entityViewerOf(session: AppSession | null): Viewer {
  if (!session) return { areas: [], mayOpen: () => false }
  const areas = shellAreas(session)
  return {
    areas,
    mayOpen: (href) => {
      const area = areaOf(href)
      return (area === null || areas.includes(area)) && ruleAdmits(href, (p) => shellCan(session, p))
    },
  }
}

/** `can()` (lib/auth/access.ts), restated for the shell because access.ts imports this module:
 *  the role fits the active organisation's type (`roleFits`, 0100), carries the verb, and —
 *  for every verb but a read — the session is the person's own, not an impersonation.
 *
 *  The shell used to ask `hasPermission` over the role alone (Wave 0 round 4, verdict3-1 #9).
 *  An administrator acting as a signing officer was offered "New listing" in the palette, a
 *  page whose one purpose is a write the session is refused; a misfit seat was offered its
 *  role's areas while `mayEnterArea` refused every one of them. The rail, the tabs and the
 *  palette now promise only what the product will do. tests/actions/auth/shell-can.test.ts
 *  holds `shellCan` equal to `can` for every role, organisation type, verb and impersonation
 *  flag. */
export function shellCan(session: AppSession, permission: Permission): boolean {
  // A held session (SEC-011 / SEC-015) is offered nothing — `can` answers false the same way.
  if (session.hold) return false
  // The role fits and carries the verb — or a customer owner's grant does (`permits`, W2 F1).
  if (!permits(session, permission)) return false
  return (session.impersonatedBy ?? null) === null || isReadVerb(permission)
}

/** The areas this session may open: its role's, and none for a role that does not belong to
 *  the active organisation's type — `mayEnterArea`'s answer, so no tab is drawn that refuses. */
export function shellAreas(session: AppSession): readonly AreaKey[] {
  if (session.hold) return []
  return roleFits(session.orgType, session.role) ? areasFor(session.role) : []
}

/** `shellData()` with the session's answers filled in.
 *
 *  The AREA filter used to live here and be the only filter there was: `shellData` built
 *  the sidebar and the ⌘K palette from the whole registry, and this trimmed the tab strip
 *  afterwards. That left two holes the audit of 18 Sep found — a nav item's `permissions`
 *  were never honoured anywhere, and the palette still listed every route in the product
 *  to every seat. Both filters now belong to `shellData`, which applies them to the tabs,
 *  the rail and the palette from one predicate; this passes it the seat. */
export async function authedShellData(session: AppSession | null, locale: Locale, current: string): Promise<ShellData> {
  /* NO SESSION MEANS NO AREAS. A signed-out visitor used to get the full tab strip —
     Register, Market, Desk, Compliance, Index, Provider, Admin, Regulator — on the four
     surfaces that render a shell without one, including /series/[id], the page this codebase
     calls "the only page in the product a stranger can open". Eight destinations, every one
     of which bounces them to a sign-in form. An area switcher is a signed-in control. */
  if (!session) return shellData(locale, current, { areas: new Set(), can: () => false })

  const permitted = new Set(shellAreas(session))
  /* THE EXPERIENCE (Round 3 Stage 2): a customer account's size, derived from the session — its
     kind, its active members and its live departments (`membershipsOf`, Stage 3). It cuts the menu
     (`customerMenuOf`) and reaches the UI as `ShellData.experience`. Null for any other seat. */
  const experience: Experience | null =
    session.orgType === 'customer' ? experienceOf({ accountKind: accountKindOf(session), activeMembers: session.activeMembers, departments: session.departments ?? 0 }) : null
  const base = await shellData(locale, current, { areas: permitted, can: (p) => shellCan(session, p), role: session.role, experience })
  const order = new Map(AREAS.map((a, i) => [a.key as string, i]))
  // The words come with the shell's own labels (shell-data.ts), so this module binds no translator.
  const words = base.labels

  /* WHO, IN WORDS (W2 F2; DECISIONS-SPEC D12, R30). A personal account reads "Personal account"
     where a team reads the role; a one-person company reads no role line at all — an officer
     word on the only person's own account says nothing, and the founder banned it there. */
  const personal = experience === 'personal'
  const roleLine = personal
    ? (words?.personalAccount ?? null)
    : experience === 'solo' || !session.role
      ? null
      : (words?.roleNames?.[session.role] ?? session.role)

  /* ⌘K "Price charts" (A-CA3, J18): one row per published series for a seat that may open a
     chart. A dynamic import: lib/queries/charts/palette.ts is server-only and reaches
     lib/auth/access, which imports this module back. */
  const charts =
    words && session.orgType === 'customer' && !session.hold && !session.impersonatedBy && permitted.size > 0
      ? await import('@/lib/queries/charts/palette')
          .then((m) => m.chartPaletteItems(session, { group: words.commandCharts, item: (series) => fill(words.chartItem, { series }) }))
          // The palette's charts group is a convenience: it never costs a page its shell.
          .catch((error: unknown) => {
            log.error('shell.chart_palette_unavailable', { error })
            return []
          })
      : []

  /* WAVE 4 (A4 hand-off H-9, B1-S N-6): Settings › People replaces the old roles matrix. A
     personal account has no people to list, so ⌘K drops that section for a personal account
     only; a one-person company keeps it (its one line, and Invite). The roles matrix's own row
     went with its page and its key (`/settings/roles` answers 308 to People's roles sheet, which
     the section's rule governs; W5-S deleted the clause that filtered it). */
  const peopleSection = routes.settings.section('people')
  const palette = base.palette.filter((i) => !(personal && i.href === peopleSection))

  return {
    ...base,
    areas: [...base.areas].sort((a, b) => (order.get(a.key) ?? 99) - (order.get(b.key) ?? 99)),
    palette: charts.length > 0 ? [...palette, ...charts] : palette,
    org: personal && words?.personalAccount ? { name: words.personalAccount } : session.organizationName ? { name: session.organizationName } : null,
    /* Every seat this person holds, so the switcher is a real control rather than a label
       claiming to be one. A person with one seat still gets a readout — there is nothing
       to switch, and saying so is the honest rendering. A personal account is named as one
       (solo.md §4.1 item 5), never by the person's own name twice. */
    orgs: session.memberships.map((m) => ({
      id: m.organizationId,
      name: m.orgType === 'customer' && m.accountKind === 'personal' && words?.personalAccount ? words.personalAccount : m.organizationName,
    })),
    activeOrgId: session.organizationId,
    user: { name: session.name, role: session.role ?? 'none', roleLine },
    /* Everything done under an impersonation is audited as the impersonated user, so the
       person acting has to be able to see that they are — and to stop. */
    impersonating: session.impersonatedBy ? session.name : null,
    /* A signed-in page has no site footer (go-live phase 1, lane A): the footer is the stranger's way to the legal
       texts, Contact and the other language; a seat has its rail and its account menu. */
    footer: null,
  }
}
