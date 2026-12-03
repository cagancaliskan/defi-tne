/* L — /register (Home), W2 F2. The ghost of the page it stands in front of: the title band and
   its rule, then one list — a heading row and four rows (the work list, components/app/
   work-list.tsx). Static: no figure, no zero, no motion (tests/perimeter/loading-states.test.ts). */
import { GhostHeader, GhostRule, GhostTable } from '@/components/register/ghost'

export default function Loading() {
  return (
    <div data-state="loading" aria-busy="true" aria-hidden="true" className="wrap py-8">
      <GhostHeader />
      <GhostRule />
      <GhostTable rows={4} />
    </div>
  )
}
