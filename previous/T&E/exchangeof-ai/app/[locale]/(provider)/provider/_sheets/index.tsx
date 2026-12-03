/* <ProviderSheet> — the one dispatcher for the sheets over Provider › Requests (Wave 5, W5-L4,
   26 Sep 2026; w5-staff-lists.md §5.10).

     request — one transfer this provider is asked to approve, or to deliver
               (`?sheet=request&id=<consent request | slice>`).

   The page (./../page.tsx) asks `requireProviderAccess` first — sign-in, a provider seat, the
   hold — and hands the dispatcher the session that passed it; a sheet never opens a session of
   its own and never reads the URL. An unknown kind draws nothing. */
import type { Locale } from '@/i18n/routing'
import type { AppSession } from '@/lib/auth/session'
import type { StaffRow } from '@/lib/queries/staff/work-queue'
import { RequestSheet } from './request'

export const PROVIDER_SHEET_KINDS = ['request'] as const
export type ProviderSheetKind = (typeof PROVIDER_SHEET_KINDS)[number]

export function isProviderSheetKind(v: unknown): v is ProviderSheetKind {
  return typeof v === 'string' && (PROVIDER_SHEET_KINDS as readonly string[]).includes(v)
}

export type ProviderSheetProps = {
  kind: ProviderSheetKind
  /** `?id=` — a consent-request id or a slice id, or any string the URL carried (the sheet
   *  answers a foreign or malformed one with its one not-found sentence). */
  id: string
  locale: Locale
  session: AppSession
  /** The list the sheet opened over, in its order: Previous / Next step through it. */
  rows: readonly StaffRow[]
  closeHref: string
}

export async function ProviderSheet(p: ProviderSheetProps) {
  switch (p.kind) {
    case 'request':
      return <RequestSheet {...p} />
  }
}
