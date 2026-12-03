/* <Checklist> — the 20 §9 evidence-pack items as pass / missing rows.

   Hand-written: the 21st.dev catalogue's checklists (sprint task lists, animated task steps,
   a Framer Motion check button) are interactive to-do widgets with animation; this is a
   read-only verification record, which is a two-column list and nothing more. The pass /
   missing words come from messages; colour is never the only carrier — the word is always
   there, so a missing evidence item is visible in greyscale. Sentence case and the body face
   since the Wave 1 quiet pass (24 Sep 2026): the verdict was an uppercase tracked mono
   micro-label with a ✓ / ✕ glyph beside the word, and a status glyph is on the never list
   (DESIGN-DIRECTION §2.8). The row carries no hover fill: it is a fact, not a control.

   No rule down a row's left edge (founder, 24 Sep 2026: "You are banned to use them in any
   place of design from now on"); the hairline under each row divides it from the next. The
   edge was red on a missing item until 23 Sep 2026 (no coloured edge on any container); the
   red lives only in the verdict's glyph and word, which already said the same thing. */
export type ChecklistItem = { key: string; label: string; pass: boolean; detail?: string }

export function Checklist({ items, labels }: { items: ChecklistItem[]; labels: { pass: string; fail: string } }) {
  return (
    <ul className="m-0 list-none p-0" data-checklist>
      {items.map((i) => (
        <li
          key={i.key}
          data-check={i.key}
          data-pass={i.pass}
          className="flex items-baseline justify-between gap-4 border-b border-border py-1.5 pl-2 text-footnote"
        >
          <span>
            {i.label}
            {i.detail ? <span className="ml-2 text-caption text-muted-foreground">{i.detail}</span> : null}
          </span>
          <span className={`shrink-0 text-caption font-medium ${i.pass ? 'text-foreground' : 'text-destructive'}`}>{i.pass ? labels.pass : labels.fail}</span>
        </li>
      ))}
    </ul>
  )
}
