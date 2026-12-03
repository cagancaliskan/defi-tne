/* <IndexSheet> — the one dispatcher for the sheets over Index › Today (Wave 5, W5-L4, 26 Sep 2026;
   w5-staff-lists.md §5.7).

     pack — one proof pack before it is printed (`?sheet=pack&id=<slice>`).

   The page (./../page.tsx) gates first — `indexContext()` and the (index) layout's barrier — and
   hands the dispatcher the gated context; a sheet never opens a session of its own and never
   reads the URL. An unknown kind draws nothing: the list stays as it was. */
import type { Locale } from '@/i18n/routing'
import type { IndexContext } from '@/components/index/index-frame'
import type { StaffRow } from '@/lib/queries/staff/work-queue'
import { PackSheet } from './pack'

export const INDEX_SHEET_KINDS = ['pack'] as const
export type IndexSheetKind = (typeof INDEX_SHEET_KINDS)[number]

export function isIndexSheetKind(v: unknown): v is IndexSheetKind {
  return typeof v === 'string' && (INDEX_SHEET_KINDS as readonly string[]).includes(v)
}

export type IndexSheetProps = {
  kind: IndexSheetKind
  /** `?id=` — any string the URL carried; the sheet answers a foreign or malformed one with its
   *  one not-found sentence. */
  id: string
  locale: Locale
  ctx: IndexContext
  /** The list the sheet opened over, in its order: Previous / Next step through it. */
  rows: readonly StaffRow[]
  closeHref: string
}

export async function IndexSheet(p: IndexSheetProps) {
  switch (p.kind) {
    case 'pack':
      return <PackSheet {...p} />
  }
}
