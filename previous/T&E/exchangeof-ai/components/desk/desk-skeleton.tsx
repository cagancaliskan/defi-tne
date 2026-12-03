/* The desk's L state, shaped like the desk's pages (product.md §0 "L").

   Twenty loading.tsx files each hand-drew their own ghost frame, all of them at the document
   measure while every desk page now renders at the wide one — so the page jumped width the
   moment it resolved. These are the three shapes the area actually has: the header band, a
   table inside its panel with a toolbar rail, and a panel of stat tiles.

   Static by construction: no figure, no zero, no animation. The dashes are decoration, so a
   loading.tsx marks the whole frame `aria-hidden` and `aria-busy`. */

/** The <PageHeader> band: the title, then the rule that closes it. No intro line (a desk page has
 *  none since the Wave 1 quiet pass, 24 Sep 2026) and no breadcrumb band above or under the title:
 *  the shell draws the breadcrumb now (M4, 23 Sep 2026) and `<PageHeader>` takes no `crumbs`, so a
 *  ghost of one would be a line the page never draws (debt register #22, Round 4 · Part 2). A
 *  skeleton follows its page. */
export function HeaderGhost() {
  return (
    <div className="mb-6 border-b border-border pb-4">
      <div className="h-[22px] w-[30%] max-w-[280px] border-b border-border" />
    </div>
  )
}

/** A <DeskTable>: the panel, its toolbar rail, the head rule and `rows` row slots. */
export function TableGhost({ cols = 5, rows = 6 }: { cols?: number; rows?: number }) {
  return (
    <div className="r border border-border">
      <div className="flex h-[calc(36px+10px)] items-center border-b border-border px-3.5">
        <div className="h-[9px] w-[18%] max-w-[160px] border-b border-border" />
      </div>
      <div className="flex gap-4 border-b border-border px-3.5 py-2.5">
        {Array.from({ length: cols }, (_, i) => (
          <div key={i} className="h-[9px] flex-1 border-b border-border" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="flex h-10 items-center gap-4 px-3.5">
          {Array.from({ length: cols }, (_, i) => (
            <div key={i} className="h-[9px] flex-1 border-b border-border" />
          ))}
        </div>
      ))}
    </div>
  )
}

/** A <Panel>: the header bar and a body of `tiles` stat-tile slots (0 = a plain body). */
export function PanelGhost({ tiles = 0, cols = 'md:grid-cols-3', className = '' }: { tiles?: number; cols?: string; className?: string }) {
  return (
    <div className={`r border border-border ${className}`.trim()}>
      <div className="flex h-[30px] items-center border-b border-border bg-muted px-3.5">
        <div className="h-[9px] w-[22%] max-w-[180px] border-b border-border" />
      </div>
      {tiles > 0 ? (
        <div className={`grid grid-cols-2 gap-5 p-3 ${cols}`}>
          {Array.from({ length: tiles }, (_, i) => (
            <div key={i} className="border-l border-border pl-3">
              <div className="h-[10px] w-[70%] border-b border-border" />
              <div className="mt-3 h-[26px] w-[80%] border border-dashed border-border" />
            </div>
          ))}
        </div>
      ) : (
        <div className="p-3">
          <div className="h-[10px] w-[60%] border-b border-border" />
          <div className="mt-3 h-[30px] border border-dashed border-border" />
        </div>
      )}
    </div>
  )
}

/** A merged desk page's view strip (Wave 6): `count` pill slots, no fill, no motion. */
export function StripGhost({ count = 3 }: { count?: number }) {
  return (
    <div className="mb-4 flex gap-2">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="h-8 w-24 rounded-md border border-border" />
      ))}
    </div>
  )
}
