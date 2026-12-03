/* A panel's fact rows: a muted label and its value, stacked, one pair per row, the neutral
   hairline between. The house KeyValueList sets a 12rem key column, which a 300 px panel cannot
   hold; this is the same register (13 px, the label muted, a value that never truncates) in one
   column. No hover: a fact row is not clickable. */
import type { ReactNode } from 'react'

export function Facts({ rows }: { rows: { label: ReactNode | null; value: ReactNode; key: string }[] }) {
  return (
    <dl className="m-0 grid text-footnote">
      {rows.map((r, i) => (
        <div key={r.key} data-fact={r.key} className={`grid gap-0.5 py-2 ${i > 0 ? 'border-t border-border' : ''}`}>
          {r.label === null ? null : <dt className="text-muted-foreground">{r.label}</dt>}
          <dd className="m-0 min-w-0 break-words">{r.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function PanelHeading({ children }: { children: ReactNode }) {
  return <h2 className="m-0 mb-1 text-footnote font-medium">{children}</h2>
}
