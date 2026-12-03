/* L — /compliance, Compliance › To do (Wave 5, W5-L3). The ghost of the page it stands in front of:
   the title band, then one list — a heading row and five rows (components/app/work-list.tsx), at the
   list's own measure. The eleven queue tiles it used to mirror are gone. Static: no figure, no zero,
   no motion (tests/perimeter/loading-states.test.ts). Server component. */
export default function Loading() {
  return (
    <div className="wrap-wide py-6" data-state="loading" aria-busy="true" aria-hidden="true">
      <div className="mb-6 h-[22px] w-[46%] max-w-[280px] border-b border-border" />
      <div className="divide-y divide-border overflow-hidden rounded-lg border border-border lg:max-w-[60rem]">
        <div className="flex h-10 items-center px-3">
          <div className="h-[10px] w-[40%] max-w-[260px] border-b border-border" />
        </div>
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex min-h-[60px] items-center gap-3 px-3 py-2">
            <div className="size-4 shrink-0 rounded-sm border border-border" />
            <div className="flex flex-1 flex-col gap-2">
              <div className="h-[10px] w-[45%] border-b border-border" />
              <div className="h-[8px] w-[65%] border-b border-border" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
