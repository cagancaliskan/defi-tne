/* L — /register/commitments/[id]/edit (W3-L3, 26 Sep 2026; w3-register.md §4.5). The shape of one
   term's screen: the title, the count line with "Go to a term" at its end, the term and its
   input, "Where the Order Form says it" (page, sentence, the tick), and the footer. Static: no
   data, no figure, no motion. */
import { GhostHeader } from '@/components/register/ghost'

const line = (w: string) => <span className={`block h-[10px] ${w} border-b border-border`} />

export default function Loading() {
  return (
    <div data-state="loading" aria-busy="true" aria-hidden="true" className="wrap py-8">
      <GhostHeader />
      <div className="flex flex-wrap items-center justify-between gap-3">
        {line('w-[40%] max-w-[320px]')}
        <span className="block h-8 w-56 rounded-lg border border-dashed border-border" />
      </div>
      <div className="mt-6 flex max-w-[35rem] flex-col gap-6">
        <div className="flex flex-col gap-2">
          {line('w-[30%] max-w-[160px]')}
          <span className="block h-8 max-w-xs rounded-lg border border-dashed border-border" />
        </div>
        <div className="flex flex-col gap-3">
          {line('w-[40%] max-w-[220px]')}
          <div className="grid gap-3 sm:grid-cols-[6rem_1fr]">
            <span className="block h-8 rounded-lg border border-dashed border-border" />
            <span className="block h-8 rounded-lg border border-dashed border-border" />
          </div>
          {line('w-[45%] max-w-[260px]')}
        </div>
        <div className="border-t border-border py-3">
          <span className="block h-9 w-40 rounded-lg border border-dashed border-border" />
        </div>
      </div>
    </div>
  )
}
