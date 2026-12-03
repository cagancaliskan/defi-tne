/* <TechnicalSkeleton> — the workspace's geometry while the engine chunk arrives (spec §1.2): header
   row 48, top bar 40, the drawing rail 44, the plot, the icon column 44, the range bar 36. The same boxes the workspace
   draws, so nothing moves when it lands. Motion is `.shimmer`, which the reduced-motion block in
   app/globals.css stops (tests/perimeter/loading-states.test.ts). No copy, no figure, no digit:
   bars are decoration, hidden from assistive technology. */
const bar = 'shimmer rounded-sm'

export function TechnicalSkeleton() {
  return (
    <div data-chart-skeleton aria-hidden="true" aria-busy="true" className="flex h-full min-h-[360px] flex-col bg-background">
      <div className="flex h-12 items-center gap-3 border-b px-3">
        <div className={`${bar} h-4 w-56`} />
        <div className={`${bar} h-4 w-24`} />
        <div className={`${bar} ml-auto h-4 w-24`} />
      </div>
      <div className="flex h-10 items-center gap-2 border-b px-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className={`${bar} h-6 w-16`} />
        ))}
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="w-11 border-r max-md:hidden" />
        <div className={`${bar} m-3 flex-1`} />
        <div className="w-11 border-l max-md:hidden" />
      </div>
      <div className="flex h-9 items-center gap-2 border-t px-2">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className={`${bar} h-5 w-9`} />
        ))}
      </div>
    </div>
  )
}
