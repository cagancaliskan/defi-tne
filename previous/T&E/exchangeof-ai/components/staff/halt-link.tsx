/* <HaltLink> — "Halt…" in the header (Wave 5, W5-L1, 26 Sep 2026; w5-staff-lists.md §3.5, X5;
   BUILD-SPEC-W3-7 V12).

     [Halt…]   outline sm, a LINK to `routes.compliance.haltNew()` — Records › Halts with the form
               open (`/compliance/records?view=halts&sheet=halt-new`, since W6-R)

   Drawn only for a seat that holds a halt verb other than `halt.restore` — the scopes of
   `HALT_PERMISSION` (lib/actions/compliance/halt-scopes.ts, read-only: the very map the action
   asserts against) — AND may open the page the sheet sits over. Today that is compliance and head
   of compliance, ops_admin (credentials) and the three officers; never the desk, never an index
   or provider seat. `can()` is grant-aware and refuses a write verb under impersonation, so an
   impersonating operator is offered no halt either.

   NEVER A BUTTON THAT HALTS. The act is in the sheet (W5-L3's `compliance/_sheets/halt-new.tsx`),
   which offers only the scopes this seat holds, behind its confirm. The link names no scope: the
   sheet asks. Hand-written from the stock `Button` as a link; the catalog's kill switches were
   searched and rejected (A5 §12: slide-to-detonate, an industrial switch, a type-a-phrase form). */
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { HALT_PERMISSION } from '@/lib/actions/compliance/halt-scopes'
import { can, mayOpen } from '@/lib/auth/access'
import type { AppSession } from '@/lib/auth/session'
import { routes } from '@/lib/routes'

/** True when the seat may start a halt from the header: one halt scope, and the form's own address
 *  — Records, its Halts view and the `halt-new` sheet, each rule asked by `mayOpen` with the href. */
export function mayHalt(session: AppSession): boolean {
  return Object.values(HALT_PERMISSION).some((p) => can(session, p)) && mayOpen(session, routes.compliance.haltNew())
}

export async function HaltLink({ session }: { session: AppSession }): Promise<ReactNode> {
  if (!mayHalt(session)) return null
  const t = await getTranslations('common')
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={routes.compliance.haltNew()} data-halt-link>
        {t('staff.halt.trigger')}
      </Link>
    </Button>
  )
}
