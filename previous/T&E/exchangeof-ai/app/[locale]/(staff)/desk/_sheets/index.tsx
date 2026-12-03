/* <DeskSheet> — the one dispatcher for the sheets over the desk's pages (Wave 5, W5-L2, 26 Sep
   2026; w5-staff-lists.md §5.2). One kind today, `transfer`; Wave 6 adds the deal, provider and
   rate sheets here, and `/desk/transfers` becomes the transfer sheet's third host.

   `parseDeskSheet` is where a host page reads the sheet out of its URL — AFTER its gate — so the
   two hosts agree on what `?sheet=…&id=…&step=…&done=1` means and on the address that closes it. */
import { withQuery } from '@/lib/routes'
import { DeskTransferSheet } from './transfer'
import { DESK_SHEET_KINDS, type DeskSheetKind, type DeskSheetProps } from './types'

export type { DeskSheetKind, DeskSheetProps, SheetLink } from './types'
export { DESK_SHEET_KINDS } from './types'

type Sp = Record<string, string | string[] | undefined>

const one = (v: string | string[] | undefined): string | null => (typeof v === 'string' && v !== '' ? v : null)

/** The sheet the URL names over `host`, or null: its kind, id and step, the host without them,
 *  and the sheet's own address. Every other query key of the host is kept on `closeHref`. */
export function parseDeskSheet(
  host: string,
  sp: Sp,
): { kind: DeskSheetKind; id: string; step: string | null; done: boolean; closeHref: string; selfHref: string } | null {
  const kind = one(sp.sheet)
  const id = one(sp.id)
  if (!kind || !(DESK_SHEET_KINDS as readonly string[]).includes(kind) || id === null) return null
  const step = one(sp.step) === 'match' ? 'match' : null
  const kept: Record<string, string> = {}
  for (const [k, v] of Object.entries(sp)) {
    if (['sheet', 'id', 'step', 'done'].includes(k)) continue
    const s = one(v)
    if (s !== null) kept[k] = s
  }
  const closeHref = withQuery(host, kept)
  return {
    kind: kind as DeskSheetKind,
    id,
    step,
    done: one(sp.done) === '1',
    closeHref,
    selfHref: withQuery(closeHref, { sheet: kind, id, step }),
  }
}

export async function DeskSheet(p: DeskSheetProps) {
  switch (p.kind) {
    case 'transfer':
      return <DeskTransferSheet {...p} />
  }
}
