/* L — /desk/rates (List rates · Model prices · FX rates; Wave 6, W6-L1, w6-staff-merges.md §6): the page band, its view strip and a
   T2 table's ghost rows, at the wide measure the frame uses. Static ghost frame only — no figure,
   no zero, no copy, no shimmer. */
import { HeaderGhost, StripGhost, TableGhost } from '@/components/desk/desk-skeleton'

export default function Loading() {
  return (
    <div className="wrap-wide py-6" aria-busy="true" aria-hidden="true">
      <HeaderGhost />
      <StripGhost count={3} />
      <TableGhost cols={5} rows={10} />
    </div>
  )
}
