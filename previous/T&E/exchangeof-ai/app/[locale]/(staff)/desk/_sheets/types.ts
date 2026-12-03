/* The desk's sheets — the one contract the pages that host them and the sheets share (Wave 5,
   W5-L2, 26 Sep 2026; w5-staff-lists.md §5.2, W5-17).

   Two pages host the transfer sheet: Today (`/desk`, the desk's list, which steps through its
   rows) and the pipeline (`/desk/pipeline`, which compliance opens to precheck and investigate,
   and which does not step). Each page gates its seat first (`areaGate`), then reads the URL, then
   hands the dispatcher these props; a sheet never opens a session of its own and never reads the
   URL itself (tests/perimeter/area-gates.test.ts holds the Market's sheets to the same rule). */
import type { Locale } from '@/i18n/routing'
import type { AppSession } from '@/lib/auth/session'

export const DESK_SHEET_KINDS = ['transfer'] as const
export type DeskSheetKind = (typeof DESK_SHEET_KINDS)[number]

/** A link to another row of the list, and its words. */
export type SheetLink = { href: string; label: string }

export type DeskSheetProps = {
  kind: DeskSheetKind
  /** `?id=` — a listing, slice or consent-request id; any string (the sheet answers a malformed
   *  one with its E0 sentence). */
  id: string
  /** `?step=` — `match` opens a listed offer at its buyers. */
  step: string | null
  /** `?done=1` — the reader's decision was just recorded: the action slot says so (<Decided>). */
  done: boolean
  session: AppSession
  locale: Locale
  /** The page without `sheet`/`id`/`step`/`done`. */
  closeHref: string
  /** This sheet's own address (with its step), for the decision's return and the step-up. */
  selfHref: string
  /** Previous / Next through the host's list — null over a host that does not step. */
  stepper: { prev: string | null; next: string | null } | null
  /** After a decision: the next row that needs the reader, or null at the end of the list.
   *  Absent over a host that has no list of the reader's own (the pipeline): the decision is
   *  then told in one status line and nothing more. */
  after?: SheetLink | null
}

/* WAVE 6 (W6-L1): the sheets over the merged desk pages take `DeskPageSheetProps`, declared beside
   their shared frame (components/desk/sheet-frame.tsx). */
export type { DeskPageSheetProps } from '@/components/desk/sheet-frame'
