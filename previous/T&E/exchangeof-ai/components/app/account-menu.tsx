'use client'
/* <AccountMenu> — one home for who you are and how the product is shown to you.

   The header used to carry five separate controls on every page: the organisation, ⌘K, the
   language pair, the three-state theme switch, and — in the rail below it — the signed-in
   block with sign out. The language and theme groups alone spelled "EN TR" and "LIGHT DARK
   SYSTEM" in full, so two settings a person changes about twice a year took three of the
   bar's slots on all one hundred and thirty-one pages, permanently, next to the controls
   they came to use. Below `md` they had already moved into the drawer, because the bar
   overflowed a phone; above it they had not moved anywhere.

   They are here now, with the identity readout and the session's two verbs, and the trigger
   still shows the name — so "who am I signed in as" is answered without opening anything,
   which is the one thing in the block that has to be legible at a glance.

   IT IS A POPOVER AND NOT A DROPDOWN MENU, deliberately. `role="menu"` requires its children
   to be menu items; this panel holds a radio-style theme group, a pair of locale links and a
   sign-out form, none of which is one. Radix's <DropdownMenu> would have given all of it the
   menu role and the roving focus that goes with it — wrong semantics announced to a screen
   reader, and an `aria-required-children` violation in the a11y gate. <Popover> is the
   primitive for a panel of controls, and it was installed and used by nothing.

   The impersonation warning is NOT in here: a warning behind a click is a warning nobody
   reads. It is <ImpersonationNotice>, a strip under the header at every width.

   W2 F2 (25 Sep 2026): no person icon beside the name (an icon beside a name tells nothing
   the name does not, DESIGN-DIRECTION §2.8); the role line is a word, "Personal account" for a
   personal account and absent for a one-person company (D12); Setup left — Home lists what
   is left to set up; the Market's resizable-panels switch left with its cookie; Security
   joined, for every seat (SEC-036: a person's own password and two-step sign-in). */
import { ChevronsUpDown } from 'lucide-react'

import { ThemeSwitch } from '@/components/theme-switch'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { Locale } from '@/i18n/routing'
import type { ThemeChoice } from '@/lib/theme'
import { Link } from '@/i18n/navigation'
import { routes } from '@/lib/routes'
import { LocaleToggle } from './locale-toggle'
import { SessionActions, type SessionActionLabels } from './session-actions'

export type AccountMenuLabels = SessionActionLabels & {
  /** The menu's name when somebody is signed in. */
  account: string
  /** Its name when nobody is — it then holds the two display settings and nothing else. */
  display: string
  signedInAs: string
  /** The settings entry. See the block that renders it for why it is here. */
  settings: string
  /** Account › Security — the person's own password and two-step sign-in (SEC-036). */
  security: string
  localeToggle: string
  theme: string
  themeLight: string
  themeDark: string
  themeSystem: string
  /** A role's short name by its code (`admin.roleName.*`); the code shows when it has none. */
  roleNames?: Record<string, string>
}

export function AccountMenu({
  locale,
  theme,
  user,
  impersonating,
  labels,
}: {
  locale: Locale
  theme: ThemeChoice
  /** Null on the surfaces a stranger can open: the landing, /method, /series/[id].
   *  `roleLine` is the line under the name (lib/queries/auth/shell.ts): the role's word, "Personal
   *  account", or null for a one-person company; absent, the role's short name. */
  user: { name: string; role: string; roleLine?: string | null } | null
  impersonating: string | null
  labels: AccountMenuLabels
}) {
  const name = user ? labels.account : labels.display

  return (
    <Popover>
      <PopoverTrigger
        /* THE SIDEBAR FOOTER ROW (founder B7, 19 Sep 2026: "user at the bottom"). It was a
           bordered pill at the right of the top bar; the top bar now carries a breadcrumb, a
           search and a theme toggle and nothing else. Same shape as a rail item, so it reads
           as part of the rail and collapses with it. */
        className="flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-md px-2 text-left text-body text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
      >
        {/* The menu's name is spoken BEFORE the person's, as hidden text rather than as an
            `aria-label`: a label that replaces the visible words is a Label-in-Name failure
            (WCAG 2.5.3) — somebody saying "Ada Lovelace" to a voice control would find
            nothing, because the button would be called "Account". Prepending keeps both. */}
        {user ? <span className="visually-hidden">{name}</span> : null}
        <span className="truncate font-medium text-foreground">{user ? user.name : name}</span>
        <ChevronsUpDown aria-hidden className="ml-auto size-4 shrink-0 text-muted-foreground" />
      </PopoverTrigger>

      <PopoverContent align="start" side="top" className="w-[260px] gap-0">
        {user ? (
          /* Who, and as what — in words (Wave 1 quiet pass, 24 Sep 2026). The role is its short
             name ("Signing officer"); its code rides in `title` and `data-role` for a test or
             a reader who asks. No mono: a name and a role are read, not copied. */
          <div className="border-b border-border px-1 pb-2.5 text-footnote text-muted-foreground">
            <div className="label">{labels.signedInAs}</div>
            <div className="mt-1 truncate text-body text-foreground">{user.name}</div>
            {roleLineOf(user, labels) !== null ? (
              <div title={user.role} data-role={user.role}>
                {roleLineOf(user, labels)}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* SETTINGS LIVES HERE NOW (ui-rules §4, 19 Sep 2026).

            Organisation, Members, Roles, Security, Billing, Payout, the audit trail and
            onboarding were seven items borrowed onto the Register rail — an area they are
            not part of, and which the same rule just capped at six. They are account-level,
            so they hang off the account menu, which every seat has on every page.

            One link, to the settings root. The accordion settings page that ui-rules §5
            asks for is not built yet; until it is, this reaches the pages that exist. */}
        {user ? (
          <div className="border-b border-border px-1 pb-2.5">
            <Link href={routes.settings.root} className="plain block py-1 text-body text-foreground">
              {labels.settings}
            </Link>
            {/* SECURITY, FOR EVERY SEAT (SEC-036). A person's own password and two-step sign-in
                are theirs whatever their role — customer, staff, index, provider, regulator —
                and the settings pages are not every seat's. Setup left this menu in W2: Home
                lists what is left to set up, each step a row with its own button. */}
            <Link href={routes.account.security} className="plain block py-1 text-body text-foreground" data-account-security>
              {labels.security}
            </Link>
          </div>
        ) : null}

        <div className="px-1 pt-2.5">
          <div className="label mb-1.5">{labels.localeToggle}</div>
          <LocaleToggle current={locale} label={labels.localeToggle} />
        </div>

        <div className="px-1 pt-3">
          <div className="label mb-1.5">{labels.theme}</div>
          <ThemeSwitch
            initial={theme}
            labels={{ group: labels.theme, light: labels.themeLight, dark: labels.themeDark, system: labels.themeSystem }}
          />
        </div>

        {user ? (
          <div className="mt-3 border-t border-border px-1 pt-2.5">
            <SessionActions
              locale={locale as 'en' | 'tr'}
              impersonating={impersonating}
              labels={{ signOut: labels.signOut, stopImpersonating: labels.stopImpersonating, impersonating: labels.impersonating, stopFailed: labels.stopFailed, details: labels.details }}
            />
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  )
}

/** The line under the name: the shell's `roleLine` when it sent one (null = none drawn), else
 *  the role's short name, else its code. */
function roleLineOf(user: { role: string; roleLine?: string | null }, labels: Pick<AccountMenuLabels, 'roleNames'>): string | null {
  if (user.roleLine !== undefined) return user.roleLine
  return labels.roleNames?.[user.role] ?? user.role
}
