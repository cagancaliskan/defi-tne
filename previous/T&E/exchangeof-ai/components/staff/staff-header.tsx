/* <StaffHeader> — the right side of every staff header (Wave 5, W5-L1, 26 Sep 2026;
   w5-staff-lists.md §3.1, T0).

     [◧] ← Back                                          [Halt…]  [🔔 3]  [⌕ Search ⌘K]
                                                          ╰──── this ────╯  the shell's own

   `[Halt…]` (outline sm, only for a seat that may start a halt — ./halt-link.tsx) · the bell
   (./staff-bell.tsx). Search ⌘K stays the shell's own, after the `aside`. The five staff frames
   pass this through `Shell`'s `aside` once the seat is past the area gate
   (components/{desk/desk-frame,compliance/frame,admin/admin-frame,index/index-frame,
   provider/provider-frame}.tsx) — never on a refusal or a signed-out page, where there is
   nothing to halt and no list to count. A lane uses a frame's `current` prop only.

   Below 768px the header keeps ◧ · back · Halt… · bell · the search icon: the Shell's header is
   one flex row and both pieces are fixed-width controls, so nothing here changes by width. */
import type { ReactNode } from 'react'

import type { Locale } from '@/i18n/routing'
import type { AppSession } from '@/lib/auth/session'
import { HaltLink } from './halt-link'
import { StaffBell } from './staff-bell'

export async function StaffHeader({ session, locale }: { session: AppSession; locale: Locale }): Promise<ReactNode> {
  return (
    <>
      <HaltLink session={session} />
      <StaffBell session={session} locale={locale} />
    </>
  )
}
