/* <Cite> — a corpus / vendor citation as a numbered chip that links to the source, with
   the reference list rendered once by <CiteList>. A statute, a standard, a document
   section or a SKU is an address, not an observation, so digits inside <Cite> are exempt
   from the bare-digit rule (scripts/copy-gate/lint-copy.ts). Sourced from 21st.dev:
   kvnkld/inline-citations (id 23585) — the numbered-chip + footer pattern inherited; its
   CSS was not shipped and the tooltip-on-hover dropped (the label is visible in the list). */
export type CiteRef = { n: number; label: string; href?: string; host?: string }

export function Cite({ n, refs }: { n: number; refs: CiteRef[] }) {
  const r = refs.find((x) => x.n === n)
  const chip = <sup className="r ml-0.5 border border-border px-1 text-caption tabular-nums text-foreground">{n}</sup>
  return r?.href ? (
    <a href={r.href} className="plain" title={r.label}>
      {chip}
    </a>
  ) : (
    <span title={r?.label}>{chip}</span>
  )
}

export function CiteList({ refs }: { refs: CiteRef[] }) {
  return (
    <ol className="m-0 list-none border-t border-border p-0 pt-2 text-caption text-muted-foreground">
      {refs.map((r) => (
        <li key={r.n} className="flex gap-2 py-0.5">
          <span className="tabular-nums text-foreground">{r.n}</span>
          {r.href ? (
            <a href={r.href} className="plain font-medium text-foreground transition-colors hover:text-muted-foreground">
              {r.label}
            </a>
          ) : (
            <span className="text-foreground">{r.label}</span>
          )}
          {r.host && <span>· {r.host}</span>}
        </li>
      ))}
    </ol>
  )
}
