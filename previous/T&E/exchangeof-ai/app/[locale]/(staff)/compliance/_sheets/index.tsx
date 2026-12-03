/* <ComplianceSheet> — the one dispatcher for the sheets over To do and Records (Wave 5, W5-L3;
   Wave 6, W6-L2 and W6-R, 26 Sep 2026; w5-staff-lists.md §5.5, §5.6, §6.1; BUILD-SPEC-W3-7 V11, V12).

   `parseComplianceSheet` is where a host page reads the sheet out of its URL — AFTER its gate — so
   the hosts agree on what `?sheet=…&id=…&done=…` means and on the address that closes it:
     · To do hosts every item kind (`halt` included: an officer opens a halt from its counts page);
     · Records hosts `halt-new` and `halt` (V12): Records › Halts is their home since W6-R flipped
       `haltNew` / `haltSheet` and retired the halts page, whose `RETIRED` row carries an old
       `?sheet=` along. Anything else is no sheet. Records' own tuning form (`rule-change`) is not
       a compliance item and is mounted by the Records page itself.

   WHO MAY READ WHICH SHEET (A5 §6.1). `/compliance` admits the officers, who read counts, never a
   case: every kind but `halt` refuses a seat without `compliance.case.read`, with the house REF and
   one audit row, before any read (<RefusedSheet>). A halt is every halt reader's: its sheet selects
   only what the seat may read (lib/queries/compliance/halts.ts). */
import { can } from '@/lib/auth/access'
import { routes, withQuery } from '@/lib/routes'
import { AppealsSheet, HoldsSheet, KybSheet, LadderSheet, ProvenanceSheet, SanctionsSheet, TmSheet, WaitlistSheet } from './cases'
import { isDone } from './done'
import { LiftSheet, PayoutsSheet, RefundNowSheet } from './four-eyes'
import { HaltSheet } from './halt'
import { HaltNewSheet } from './halt-new'
import { DoneSheet, RefusedSheet } from './item'
import { TermsSheet } from './terms'
import { ITEM_SHEET_KINDS, type ComplianceSheetKind, type ComplianceSheetProps } from './types'

export type { ComplianceSheetKind, ComplianceSheetProps, SheetLink } from './types'
export { COMPLIANCE_SHEET_KINDS, ITEM_SHEET_KINDS } from './types'

type Sp = Record<string, string | string[] | undefined>

const one = (v: string | string[] | undefined): string | null => (typeof v === 'string' && v !== '' ? v : null)

/** The kinds each host opens. */
const HOSTED: Readonly<Record<string, readonly ComplianceSheetKind[]>> = {
  [routes.compliance.root]: ITEM_SHEET_KINDS,
  [routes.compliance.records]: ['halt-new', 'halt'],
}

/** The sheet the URL names over `host`, or null: its kind, id and outcome, the host without them,
 *  and the sheet's own address. Every other query key of the host is kept on `closeHref`. */
export function parseComplianceSheet(
  host: string,
  sp: Sp,
): { kind: ComplianceSheetKind; id: string; done: string | null; closeHref: string; selfHref: string } | null {
  const kind = one(sp.sheet)
  const allowed = HOSTED[host] ?? []
  if (!kind || !(allowed as readonly string[]).includes(kind)) return null
  const id = one(sp.id) ?? ''
  if (kind !== 'halt-new' && id === '') return null
  const done = one(sp.done)
  const kept: Record<string, string> = {}
  for (const [k, v] of Object.entries(sp)) {
    if (['sheet', 'id', 'done'].includes(k)) continue
    const s = one(v)
    if (s !== null) kept[k] = s
  }
  const closeHref = withQuery(host, kept)
  return {
    kind: kind as ComplianceSheetKind,
    id,
    done: isDone(done) ? done : null,
    closeHref,
    selfHref: withQuery(closeHref, { sheet: kind, id: id || null }),
  }
}

export async function ComplianceSheet(p: ComplianceSheetProps) {
  // Counts mode: a seat that reads no case opens halts, and nothing else.
  if (p.kind !== 'halt' && p.kind !== 'halt-new' && !can(p.session, 'compliance.case.read')) return <RefusedSheet p={p} />
  if (p.done !== null && p.kind !== 'halt-new') return <DoneSheet p={p} outcome={p.done} />
  switch (p.kind) {
    case 'halt-new':
      return <HaltNewSheet p={p} />
    case 'halt':
      return <HaltSheet p={p} />
    case 'waitlist':
      return <WaitlistSheet p={p} />
    case 'kyb':
      return <KybSheet p={p} />
    case 'sanctions':
      return <SanctionsSheet p={p} />
    case 'provenance':
      return <ProvenanceSheet p={p} />
    case 'holds':
      return <HoldsSheet p={p} />
    case 'tm':
      return <TmSheet p={p} />
    case 'appeals':
      return <AppealsSheet p={p} />
    case 'ladder':
      return <LadderSheet p={p} />
    case 'lift':
      return <LiftSheet p={p} />
    case 'payouts':
      return <PayoutsSheet p={p} />
    case 'refund':
      return <RefundNowSheet p={p} />
    case 'terms':
      return <TermsSheet p={p} />
  }
}
