/* <PageSkeleton> — the L state, product.md §0:

     "L (loading) — static skeleton rows with `—` placeholders in tabular-nums; no shimmer
      (motion rule: hover and focus only)."

   It is the fallback a `loading.tsx` renders while a route segment's server render is in
   flight. Static by construction: no animation, no gradient, no shimmer, nothing that
   implies a value. The `—` is the same em dash `lib/fmt/fmt-v0` writes into an unfilled
   slot, in tabular figures, so a row that is still loading and a row
   that is genuinely empty look alike — which is honest; neither carries a number yet.

   Hidden from assistive technology (`aria-hidden`) and marked `aria-busy`: the dashes are
   decoration, and a screen reader announcing a column of em dashes while the page resolves
   tells the reader nothing. It carries no copy, so it needs no messages entry and renders
   identically in both locales.

   Server component; no hooks, no props that could carry a figure. */
export function PageSkeleton({ rows = 6, className }: { rows?: number; className?: string }) {
  return (
    <div data-state="loading" aria-busy="true" aria-hidden="true" className={`r border border-dashed border-border px-4 py-5 ${className ?? ''}`}>
      {/* the heading slot */}
      <div className="h-[18px] w-[38%] max-w-[320px] border-b border-border" />
      <div className="mt-5 flex flex-col gap-3">
        {Array.from({ length: Math.max(1, rows) }, (_, i) => (
          <div key={i} className="flex items-baseline justify-between gap-6 border-b border-border pb-2">
            <span className="h-[10px] flex-1 max-w-[46%] border-b border-border" />
            <span className="text-footnote tabular-nums text-muted-foreground">—</span>
          </div>
        ))}
      </div>
    </div>
  )
}
