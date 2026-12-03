/* <IdentityMark>, identityVar — provider identity colour (plan v4.2 §9.1; ADR-0010, proposed).

   COLOUR FOLLOWS THE ENTITY. Each of the six instrument kinds owns one hue, `--identity-<kind>`
   in app/globals.css, carried INSIDE the content wherever that provider appears: the strip's dot,
   the activity chart's bars, a blotter row's dot, a sheet's header dot. The same hue on every
   surface is what lets a reader find "their Azure" across the screen without reading every label.

   NEVER AN EDGE (founder, 23 Sep 2026: "these colorful things around those things are AI-slope,
   dont use them anymore never"). Round 1 also drew a 2px identity band along each instrument
   card's top edge and offered a left-edge bar; both are gone, and so is the shape parameter
   that drew them — this component can only draw a dot beside a name. Colour lives in the data
   and the actions, never around a container (docs/ui-rules.md, ADR-0010).

   WHAT IT NEVER DOES. It never colours TEXT (a name stays in text ink), never stands alone
   (every mark sits beside the provider's code or name, so colour is never the only carrier —
   WCAG 1.4.1), and never means a state, a direction or provenance: those are `Badge`
   variants, `--up/--down/--flat` (ADR-0008) and `--signal` (ADR-07).

   THE FIXED ORDER. The six hues are validated as NEIGHBOURS in the enum order
   (`INSTRUMENT_KIND`: azure, openai, vertex, bedrock, anthropic, neocloud), not in every
   pairing — six categorical hues cannot all be far apart. So anything that shows several
   identities side by side shows them in this order: `byIdentityOrder`.

   Hand-written: the 21st.dev catalog was searched (23 Sep 2026 — "status dot", "color dot
   indicator", "selectable card with colored top border") and its dots are animated STATUS
   indicators (a pulse means "live", which an identity is not); nothing draws a static
   categorical mark, and this lane may not install into components/ui (v4.2 contract §A).

   aria-hidden unless `label`: beside a name the mark says nothing a screen reader has not
   just read. With `label` it is `role="img"` named by it, for the rare mark without a name
   beside it. `data-identity` carries the kind for e2e and the screenshot pass.

   Server component; no state. */
import { INSTRUMENT_KIND, type InstrumentKind } from '@/domain/enums'
import { cn } from '@/lib/utils'

/** The validated order — the enum's. */
export const IDENTITY_ORDER: readonly InstrumentKind[] = INSTRUMENT_KIND

export function isInstrumentKind(v: string): v is InstrumentKind {
  return (INSTRUMENT_KIND as readonly string[]).includes(v)
}

/** `var(--identity-<kind>)` — for an SVG fill or a scoped custom property. */
export function identityVar(instrument: InstrumentKind): string {
  return `var(--identity-${instrument})`
}

/** Sort comparator: the validated identity order; anything unknown goes last, stably. */
export function byIdentityOrder(a: string, b: string): number {
  const rank = (v: string) => {
    const at = (INSTRUMENT_KIND as readonly string[]).indexOf(v)
    return at === -1 ? INSTRUMENT_KIND.length : at
  }
  return rank(a) - rank(b)
}

export function IdentityMark({
  instrument,
  className,
  label,
}: {
  instrument: InstrumentKind
  className?: string
  /** A name for a mark with no name beside it; otherwise the mark is aria-hidden. */
  label?: string
}) {
  return (
    <span
      data-identity={instrument}
      aria-hidden={label ? undefined : true}
      role={label ? 'img' : undefined}
      aria-label={label}
      className={cn('inline-block size-2 shrink-0 rounded-full', className)}
      style={{ backgroundColor: identityVar(instrument) }}
    />
  )
}
