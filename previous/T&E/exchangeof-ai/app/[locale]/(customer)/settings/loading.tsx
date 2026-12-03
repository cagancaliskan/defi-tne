/* L — /settings (W4-L1, 26 Sep 2026; w4-settings-front.md §4.1 "Loading"): a ghost of the page's own
   shape — the title, the section list beside the section, a group heading and four 60 px rows —
   inside the same ≤ 960 px column, so nothing jumps when the section arrives. Below 768 px the list
   ghost re-flows into the 2 × 3 grid the page draws.

   The four ghost rules (tests/perimeter/loading-states.test.ts): not async, no data import, no
   figure component, and the only motion is `.shimmer` (the prefers-reduced-motion block stops it).
   Decoration only: `aria-hidden` and `aria-busy`, no copy, so both locales render the same. */
const bar = 'shimmer rounded-sm'

export default function Loading() {
  return (
    <div className="wrap max-w-[60rem] py-8" data-state="loading" aria-busy="true" aria-hidden="true">
      <div className="mb-6 border-b pb-4">
        <div className={`${bar} h-5 w-[140px]`} />
      </div>
      <div className="md:grid md:grid-cols-[200px_minmax(0,1fr)] md:gap-8">
        <div className="mb-6 grid grid-cols-2 gap-1 md:mb-0 md:flex md:flex-col md:gap-0.5">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex h-11 items-center rounded-md px-3 md:h-8">
              <div className={`${bar} h-3 ${i === 0 ? 'w-[70%]' : 'w-[55%]'}`} />
            </div>
          ))}
        </div>
        <div className="min-w-0">
          <div className={`${bar} mb-4 h-4 w-[120px]`} />
          <div className="flex min-h-8 items-center justify-between border-b border-border pb-2">
            <div className={`${bar} h-3.5 w-[160px]`} />
            <div className={`${bar} h-7 w-[64px]`} />
          </div>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex min-h-[60px] flex-col justify-center gap-1.5 border-b border-border last:border-b-0 md:flex-row md:items-center md:gap-0">
              <div className={`${bar} h-3.5 w-[120px] md:mr-[80px]`} />
              <div className={`${bar} h-3 w-[45%]`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
