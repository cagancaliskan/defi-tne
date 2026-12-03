/* Compliance's sheets — the one contract between the pages that host them and the sheets (Wave 5,
   W5-L3, 26 Sep 2026; w5-staff-lists.md §5.5, §5.6; BUILD-SPEC-W3-7 V11, V12).

   Two pages host them:
     · To do (`/compliance`) — every item kind, `?sheet=<kind>&id=<id>`, stepping through the list;
     · Halts (`/compliance/halts`) — the two halt kinds of V12: `halt-new` (the Halt… form, no id)
       and `halt` (one halt's record). W6 moves both onto Records › Halts by flipping the builders;
       Records (`/compliance/records`) hosts them from W6-L2, so both answer until the flip.
   Each page gates its seat first (`areaGate`), then reads the URL (`parseComplianceSheet`), then
   hands the dispatcher these props; a sheet never opens a session of its own and never reads the
   URL itself (tests/perimeter/area-gates.test.ts). */
import type { Locale } from '@/i18n/routing'
import type { AppSession } from '@/lib/auth/session'

/** The item kinds a sheet opens over To do (A5 §5.5). `authority` has no sheet in W5: its row
 *  opens the desk's consent people page, where the evidence is (V16, W6). */
export const ITEM_SHEET_KINDS = ['halt', 'waitlist', 'kyb', 'sanctions', 'provenance', 'holds', 'tm', 'appeals', 'ladder', 'lift', 'payouts', 'refund', 'terms'] as const
export type ItemSheetKind = (typeof ITEM_SHEET_KINDS)[number]

/** Every kind a compliance sheet can be: the items, and the Halt… form. */
export const COMPLIANCE_SHEET_KINDS = [...ITEM_SHEET_KINDS, 'halt-new'] as const
export type ComplianceSheetKind = (typeof COMPLIANCE_SHEET_KINDS)[number]

/** A link to another row of the list, and its words. */
export type SheetLink = { href: string; label: string }

export type ComplianceSheetProps = {
  kind: ComplianceSheetKind
  /** `?id=` — the record; '' for `halt-new`. Any string: a sheet answers an unknown one with one
   *  sentence, never a throw. */
  id: string
  /** `?done=` — the outcome the reader just recorded here (./done.ts); null when none. */
  done: string | null
  session: AppSession
  locale: Locale
  /** The page without `sheet`/`id`/`done`. */
  closeHref: string
  /** This sheet's own address, for the decision's return and the step-up. */
  selfHref: string
  /** Previous / Next through the host's list — null over a host that does not step. */
  stepper: { prev: string | null; next: string | null } | null
  /** After a decision: the next row that needs the reader, or null at the end of the list. */
  after: SheetLink | null
}
