/* L — /market, the Market by role (W2, BUILD-SPEC §3.3). The ghost follows the page it stands
   in for, so nothing jumps when the page arrives: the compact header band (the title and, at
   the right, the one action a selling seat has), one line where the capacity region or the
   who-acts sentence goes, then "Your transfers" — its heading row and one bordered list.

   Like every loading.tsx here it renders without the Shell (the Shell is drawn by the page,
   app/[locale]/loading.tsx), in the `wrap` measure the other market ghosts use; at ≥ md it takes
   the viewport's height less that frame's own padding, as the page does.

   A static ghost frame (tests/perimeter/loading-states.test.ts): not async, no data import, no
   figure, and the only motion is `.shimmer` — the prefers-reduced-motion block collapses it.
   Flat like the page: no tray, no panel ring, no band. */
import { GhostTable } from '@/components/app/skeleton'

const bar = 'shimmer rounded-sm'

export default function Loading() {
  return (
    <div data-state="loading" aria-busy="true" aria-hidden="true" className="wrap flex flex-col gap-6 py-8 md:h-dvh md:min-h-0 md:overflow-hidden">
      {/* The compact header band: the title, the action's place, and the rule. */}
      <div className="flex shrink-0 items-center justify-between gap-6 border-b pb-3">
        <div className={`${bar} h-5 w-[120px]`} />
        <div className={`${bar} h-8 w-[128px] opacity-70`} />
      </div>

      {/* One line: the capacity picker or the who-acts sentence. */}
      <div className="flex shrink-0 flex-col gap-3">
        <div className={`${bar} h-8 w-full max-w-[384px]`} />
        <div className={`${bar} h-3 w-[60%] max-w-[520px] opacity-70`} />
      </div>

      {/* Your transfers: the heading row with its view strip, then the list. */}
      <div className="flex flex-col gap-3 md:min-h-0 md:flex-1">
        <div className="flex shrink-0 items-center gap-4">
          <div className={`${bar} h-4 w-[120px]`} />
          <div className={`${bar} h-8 w-[200px] opacity-70`} />
        </div>
        <div className="min-w-0 overflow-hidden md:min-h-0 md:flex-1">
          <GhostTable rows={8} cols={4} />
        </div>
      </div>
    </div>
  )
}
