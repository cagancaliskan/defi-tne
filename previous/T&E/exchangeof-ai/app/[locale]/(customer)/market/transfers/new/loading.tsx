/* L — /market/transfers/new, Sell in three screens (W2-L4): the one-line tracker under the
   title, then one screen's fields. Static ghost frame only — no figure, no zero, no shimmer;
   the body's actual shape depends on `?step=`, so this renders the label+input outline every
   screen shares and the one button. */
import { GhostHeader, GhostPanel } from '../../_components/skeleton'

const SCREEN_COUNT = 3

export default function Loading() {
  return (
    <div className="wrap py-8" aria-busy="true" aria-hidden="true">
      <GhostHeader />
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-3">
          {Array.from({ length: SCREEN_COUNT }, (_, i) => (
            <div key={i} className="h-[10px] w-[96px] border-b border-border" />
          ))}
        </div>
        <GhostPanel bar={false}>
          <div className="flex flex-col gap-4">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i} className="flex flex-col gap-2">
                <div className="h-[9px] w-[26%] max-w-[180px] border-b border-border" />
                <div className="r h-[34px] w-full max-w-[420px] border border-dashed border-border" />
              </div>
            ))}
            <div className="r h-[36px] w-[160px] border border-dashed border-border" />
          </div>
        </GhostPanel>
      </div>
    </div>
  )
}
