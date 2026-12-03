/* <RoleLabel> — a role or an organisation type, said the way a person reads it (23 Sep 2026).

   The chip carries the short NAME ("Seller", "Satıcı"), grey — a role is an
   attribute, never a state group (ADR-0010 §7) — and the slug stays in the chip's `title` and
   `data-code` (CLAUDE.md rule 10). The one-line description of what the seat may do sits
   BESIDE the chip as plain muted text, because it is a sentence and a pill never wraps: in a
   phone column a sentence-long pill made the page scroll sideways, which is why these chips
   had fallen back to printing `signing_officer · signs on the company's behalf…`, the code
   first. `description` is optional: a table cell shows the name alone. */
import { StateChip } from '@/components/figure/state-chip'

export function RoleLabel({ code, name, description }: { code: string; name: string; description?: string }) {
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <StateChip code={code} gloss={name} />
      {description ? <span className="text-footnote text-muted-foreground">{description}</span> : null}
    </span>
  )
}
