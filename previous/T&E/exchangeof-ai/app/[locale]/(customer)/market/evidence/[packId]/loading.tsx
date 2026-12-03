/* L — /market/evidence/[packId] (W2-L5): the page resolves the pack and answers 308 to its
   transfer sheet, so its ghost is the header band alone — never a pack record that is about to
   be replaced by the Market. Static: no figure, no zero, no motion. */
import { GhostHeader } from '../../_components/skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8" aria-busy="true" aria-hidden="true">
      <GhostHeader lede={false} />
    </div>
  )
}
