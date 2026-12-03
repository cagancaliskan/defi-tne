'use client'
/* <OrgSwitcher> — the active organisation (ADR-08: it lives in the session, never in the
   URL, so this control is the only way to change it).

   It used to be a static <div aria-label="Organisation"> with no button, no chevron and no
   hover: a label that claimed to be a control. Now a person who belongs to one organisation
   sees a readout — which is the truth, there is nothing to switch — and a person who
   belongs to several gets a real menu. Switching refreshes the server render, because the
   tenant id every query is scoped by is derived from the session, not from the client.

   AUDITED (SEC-070, W2 F2). The switch used to call Better Auth's client `setActive` straight
   from the browser, so the one control that changes which organisation every later request
   reads was the one that left no audit row. It now posts `setActiveOrganizationAction`
   (lib/actions/auth/members.ts): refused for an organisation this person holds no seat in,
   written as `auth.organization.set_active`, then set. No icon beside the name (DESIGN-DIRECTION
   §2.8); a chevron only when there is something to switch to. */
import { ChevronsUpDown } from 'lucide-react'
import { useTransition } from 'react'

import { IDLE } from '@/components/auth/action-state'
import { setActiveOrganizationAction } from '@/lib/actions/auth/members'
import { useRouter } from '@/i18n/navigation'
import { cn } from '@/lib/utils'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export type OrgOption = { id: string; name: string }

/* IT LIVES IN THE SIDEBAR HEADER NOW (founder B7, 19 Sep 2026: "org switcher at the top").
   It was a bordered pill in the top bar; the top bar carries a breadcrumb, a search and a
   theme toggle and nothing else. This is shadcn's own sidebar-menu-button shape, so it sits
   in the header the way `efferd-dashboard-2`'s wordmark does and collapses with the rail. */
const BOX =
  'flex h-8 w-full min-w-0 items-center gap-2 overflow-hidden rounded-md px-2 text-left text-body text-muted-foreground'

/* THE CURRENT ORGANISATION IS A SOLID FILL, not a dot beside its name (founder, 24 Sep 2026:
   "these gray dots … are looking bad and useless"; CLAUDE.md rule 6: selection is a fill).
   The item keeps the fill under the pointer and in focus — the catalog's focus paints every
   descendant `text-foreground`, which on this fill is dark on dark, so the same variant chain
   is passed back in the fill's ink and `cn` replaces it. A keyboard reader still sees where
   focus is: an inset ring in the ink, inside the fill, so the menu's edge cannot clip it. */
const CURRENT_ORG =
  'bg-accent-ui font-medium text-accent-ui-foreground focus:bg-accent-ui focus:text-accent-ui-foreground not-data-[variant=destructive]:focus:**:text-accent-ui-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ui-foreground'

export function OrgSwitcher({
  orgs,
  activeId,
  name,
  labels,
}: {
  orgs: OrgOption[]
  activeId: string | null
  name: string | null
  labels: { switcher: string; none: string }
}) {
  const router = useRouter()
  const [pending, start] = useTransition()

  const shown = name ?? labels.none
  const label = (
    <>
      <span className="visually-hidden">{labels.switcher}</span>
      <span className="truncate font-medium text-foreground">{shown}</span>
    </>
  )

  // One seat, or none: a readout. Styling it as a control would be the same lie in a new coat.
  // Its name is its text — the visually hidden "Organisation" and the organisation's own
  // name — and not an `aria-label`, which ARIA 1.2 does not allow on a generic `div`.
  if (orgs.length < 2) {
    return <div className={BOX}>{label}</div>
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={labels.switcher}
        disabled={pending}
        className={`${BOX} cursor-pointer transition-colors hover:bg-accent hover:text-foreground disabled:cursor-default`}
      >
        {label}
        <ChevronsUpDown aria-hidden className="ml-auto size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-[240px]">
        <DropdownMenuLabel className="label">{labels.switcher}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {orgs.map((o) => (
          <DropdownMenuItem
            key={o.id}
            aria-current={o.id === activeId ? 'true' : undefined}
            onSelect={() =>
              start(async () => {
                if (o.id === activeId) return
                const form = new FormData()
                form.set('organizationId', o.id)
                // Invariant 23: the key is the client's, one per intent.
                form.set('idempotencyKey', crypto.randomUUID())
                const done = await setActiveOrganizationAction(IDLE, form)
                // A refusal changes nothing: the menu closes on the organisation it was on.
                if (done.status === 'ok') router.refresh()
              })
            }
            className={cn('text-body', o.id === activeId && CURRENT_ORG)}
          >
            <span className="truncate">{o.name}</span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
