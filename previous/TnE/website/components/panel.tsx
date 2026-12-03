import type { ReactNode } from 'react'

/* THE MODULE PANEL — the unit this rebuild is assembled from, and the replacement for the
   document grid on the data-bearing routes.

   The old layout put a clause number in the margin and prose at 62ch beside it. That is the
   Platts register and it is correct for a price-reporting agency's published document; it is
   also, three rejections in, unmistakably a document. Binance's screens are not documents.
   They are modules: a titled bar, a rule, and dense content that starts immediately.

   The header carries a title on the left and its provenance on the right, which is the
   detail that makes a panel read as an instrument rather than a card — every module says
   what it is showing AND when that was true, in the same line, without being asked. */
export function Panel({
  title,
  meta,
  children,
  flush = false,
  tone,
}: {
  title: string
  /** Right-hand slot. Almost always a timestamp or a sample count. */
  meta?: ReactNode
  children: ReactNode
  /** Drop the body padding — for a table that should meet the panel's own edges. */
  flush?: boolean
  /** 'signal' lifts the amber glow, and is used exactly once: the empty slot. */
  tone?: 'signal'
}) {
  return (
    <div className={tone === 'signal' ? 'pnl pnl-signal' : 'pnl'}>
      <div className="pnl-h">
        <span className="pnl-t">{title}</span>
        {meta && <span className="pnl-m">{meta}</span>}
      </div>
      <div className={flush ? 'pnl-b pnl-b-flush' : 'pnl-b'}>{children}</div>
    </div>
  )
}

/** Two or more panels sharing a row, collapsing to a stack on narrow screens. */
export function PanelRow({ children }: { children: ReactNode }) {
  return <div className="pnl-row">{children}</div>
}
