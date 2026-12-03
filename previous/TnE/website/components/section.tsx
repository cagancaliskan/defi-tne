import type { ReactNode } from 'react'

/* TWO LAYOUTS, CHOSEN PER ROUTE.

   'doc' is the original: a clause number in the margin, prose beside it. That is the Platts
   register — the reference set (Platts, the Baltic Exchange, LBMA, LME) publish dense
   documents whose authority comes from marginalia and rule work — and it is still exactly
   right for /legal and /notes, where the reader is a lawyer or a subscriber reading prose.

   'module' is the Binance register, and it is what the data routes use now. The clause
   number stops being marginalia and becomes a header line: same numbering, because these
   sections genuinely are an ordered argument, but running horizontally above content that
   starts immediately rather than beside a 62ch column.

   The split is deliberate and was Cagan's call. A liability disclaimer rendered as a trading
   widget reads as unserious to the exact person who has to sign it, so /legal keeps the
   document. Everything that carries data gets the module. */
export function Section({
  n,
  label,
  children,
  rule = true,
  wide = false,
  mode = 'doc',
  id,
}: {
  /** Clause number. Document furniture, not decoration — these sections are ordered. */
  n?: string
  label?: string
  children: ReactNode
  rule?: boolean
  /** doc mode only: drop the rail and run to full measure. */
  wide?: boolean
  mode?: 'doc' | 'module'
  /** Anchor target, so the hero's call to action can land on the section it names. */
  id?: string
}) {
  if (mode === 'module') {
    return (
      <section className="doc-section" id={id}>
        {rule && <hr className="doc-rule" />}
        <div className="mod">
          {(n || label) && (
            <div className="mod-h">
              {n && <span className="mod-n">{n}</span>}
              {label && <h2 className="mod-l">{label}</h2>}
            </div>
          )}
          <div className="mod-b">{children}</div>
        </div>
      </section>
    )
  }

  return (
    <section className="doc-section" id={id}>
      {rule && <hr className="doc-rule" />}
      <div className={wide ? 'py-[clamp(56px,9vw,128px)]' : 'doc-grid'}>
        {!wide && (
          <div className="doc-rail">
            {n && <span className="doc-clause">{n}</span>}
            {label && <h2 className="doc-label">{label}</h2>}
          </div>
        )}
        {wide && (n || label) && (
          <div className="mb-[clamp(28px,4vw,56px)] flex items-baseline gap-5">
            {n && <span className="doc-clause">{n}</span>}
            {label && <h2 className="doc-label-wide">{label}</h2>}
          </div>
        )}
        <div className="doc-body">{children}</div>
      </div>
    </section>
  )
}

/* The running head of a published price sheet: what is being measured, where it is
   administered from, and when. Every institutional document has one and almost no startup
   page does, which is exactly why it reads as older than it is. */
export function Masthead({ items }: { items: string[] }) {
  return (
    <div className="doc-masthead" data-masthead>
      <div className="doc-masthead-in">
        {items.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </div>
    </div>
  )
}
