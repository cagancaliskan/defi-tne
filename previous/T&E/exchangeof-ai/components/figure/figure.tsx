/* <Figure> — the one way a measured value reaches the DOM.
   Inherited from İşler/TnE/website/components/figure.tsx; the observation type is
   `AppObservation` (lib/fmt/figure.ts), the string comes from fmt-v0 `display()`.

   Props
     o          AppObservation — value, unit, decimals, observedAt (Z), quality, sourceKind,
                method anchor, optional n/pairs/completeness/methodologyVersion/provenanceTag/
                reviewed/suppressed/usdRef
     size       'display' (a headline figure, Newsreader at scale) | 'inline' (default)
     where      "route:slot" — a render-time throw names the page, not just the type
     labels     the translatable chip words as `{placeholder}` strings (components/figure/
                labels.ts); the caller passes them from messages `common.figure` via
                `t.raw(...)`; English defaults otherwise so the golden test renders outside
                a provider
     methodHref the locale-prefixed /method path; the anchor `o.method` is appended
     className  extra classes on the frame

   Rendering, since 19 Sep 2026 (CLAUDE.md rule 1, "Density")

     density="quiet"  (the default, and what ~190 inline figures now draw)
       $2.19/M dTok
       … the number is the control: hover (after 300ms), focus or tap opens the popover:
         POSTED · ● measured · 12 Sep 2026 09:00 UTC · n = 11 · 87% complete ·
         spread-v0.1 · method ↗
       No glyph, dot or icon beside the number (24 Sep 2026, ADR-0005 amendment): the
       <button> wraps the value, and its accessible name is the value then "Provenance".

     density="full"   (once per detail page, and always on the report and the PDF)
       $2.19/M dTok
       POSTED · n = 11 · 12 Sep 2026 09:00 UTC · 87% complete · measured · spread-v0.1 · method ↗
       On a screen the quality is its WORD, with no glyph (24 Sep 2026, same founder note as
       quiet). Only the printed report passes `glyph` and prints "● measured" — paper
       cannot be hovered, and the report's goldens stay byte for byte what they were.

   WHAT DID NOT CHANGE. `assertObservation` still throws on a missing quality, source kind,
   ISO-Z `observedAt` or method anchor, on a transacted figure without `n`, and on a
   published price without `n`. `methodHref` is still required. `sourceKind` still drives
   the colour and only `transacted` is amber (ADR-07). Provenance is required data; it is
   no longer required ink, and every fact that used to sit under the number is still on the
   page — in the popover, in the accessibility tree at all times, and inline on paper.

   A null value renders the em dash inside a ghost-dashed frame; a suppressed figure renders
   its reason where the value would be. Server component; no hooks, no client island — see
   components/figure/provenance.tsx for why the popover is CSS. */
import type { ReactNode } from 'react'

import { display, money, pct, stamp } from '@/lib/fmt/fmt-v0'
import { assertObservation, figureTone, PROVENANCE_TONE, QUALITY_GLYPH, type AppObservation } from '@/lib/fmt/figure'
import { DEFAULT_FIGURE_LABELS, DEFAULT_SOURCE_KIND_WORDS, fill, type FigureKindWords, type FigureLabels } from './labels'
import { Provenance } from './provenance'

export { DEFAULT_FIGURE_LABELS, type FigureKindWords, type FigureLabels, type FigureLabelsWithKinds } from './labels'

/* THE PROVENANCE ROW, AND WHERE IT LIVES NOW.

   Every number in the product carried up to eleven facts underneath it, all at one weight,
   none ranked and none collapsible: n, pairs, the timestamp, completeness, the quality glyph
   and its word, the methodology version, DRAFT, FOUNDER INPUT, the provenance tag, and the
   method link. The minimum was four, so there was no such thing as a plain number anywhere.
   On /register — the screen this code calls the product's most important — ten numbers
   carried forty-two grey facts between them, and the reader had to parse a glyph legend
   (● ◐ ○ ⊘) to learn whether any of them was measured.

   18 Sep RANKED them: two facts inline, the rest behind a <details> per figure. It helped
   and it was still inline furniture — a disclosure summary under every number is a row.

   19 Sep MOVED them. `density="quiet"` draws the value, its unit and an optional delta, and
   nothing else; `chipParts` goes into <Provenance>, a popover on hover, focus or tap.
   `density="full"` draws the row inline, for the one figure a detail page is about and for
   anything printed.

   NONE OF IT IS REMOVED, and that distinction is the whole rule. Provenance is the product's
   claim; dropping a field would be the one unacceptable simplification. `assertObservation`
   is untouched, the popover panel never leaves the accessibility tree, and `chipParts` is
   still the union in the original order — <FigureCell> puts it in `title`, the report prints
   it, and e2e reads the source kind from `data-source-kind` on the frame. */
/* `chipAlways` was the two facts that stayed inline between 18 and 19 Sep. There is no
   always-inline set any more: quiet shows none of it and full shows all of it, so the
   ranking function has no caller. `chipMore` survives because the same ranking still
   decides the ORDER inside the popover — quality and stamp first, the rest after. */
export function chipMore(o: AppObservation, labels: FigureLabels): string[] {
  const more: string[] = []
  if (o.n !== undefined) more.push(o.nLabel ? o.nLabel.replace('{n}', String(o.n)) : fill(labels.n, { n: String(o.n) }))
  if (o.pairs !== undefined) more.push(fill(labels.pairs, { pairs: String(o.pairs) }))
  if (o.completeness !== undefined) more.push(fill(labels.complete, { value: pct(String(o.completeness * 100), 0) }))
  if (o.methodologyVersion) more.push(o.methodologyVersion)
  if (o.reviewed === false) more.push(labels.draft)
  return more
}

/** What the popover says, in reading order: what it is, how good it is, when it was seen,
 *  then everything that answers a follow-up. The source kind leads, because it is the fact
 *  the colour is making a claim about. */
export function provenanceParts(o: AppObservation, labels: FigureLabels): string[] {
  return [o.sourceKind.toUpperCase(), `${QUALITY_GLYPH[o.quality]} ${o.quality}`, stamp(o.observedAt), ...chipMore(o, labels)]
}

/** The whole row, in the original order — <FigureCell>'s title and the full row.
 *  `glyph` (default on, so the title is byte for byte what it was) puts the quality glyph
 *  beside its word; the full row passes it only on the printed report, because on a screen
 *  no dot is drawn near a number (CLAUDE.md rule 1, 24 Sep 2026). */
export function chipParts(o: AppObservation, labels: FigureLabels, glyph = true): string[] {
  const chip: string[] = []
  if (o.n !== undefined) chip.push(o.nLabel ? o.nLabel.replace('{n}', String(o.n)) : fill(labels.n, { n: String(o.n) }))
  if (o.pairs !== undefined) chip.push(fill(labels.pairs, { pairs: String(o.pairs) }))
  chip.push(stamp(o.observedAt))
  if (o.completeness !== undefined) chip.push(fill(labels.complete, { value: pct(String(o.completeness * 100), 0) }))
  chip.push(glyph ? `${QUALITY_GLYPH[o.quality]} ${o.quality}` : o.quality)
  if (o.methodologyVersion) chip.push(o.methodologyVersion)
  if (o.reviewed === false) chip.push(labels.draft)
  return chip
}

/* [FOUNDER INPUT] — the badge the plan ("Before P0 starts" #3) and ADR-0003's footer
   require in-app for the three inputs the founder has not closed (the fee rates 10/8/8+2
   and the first-three waiver; the TR denylist is a copy-gate status, not a figure).

   ON A SCREEN IT IS TWO WORDS NOW (24 Sep 2026, founder decision F4; ADR-0003 amendment):
   `density="quiet"` renders <NotFinal> — "Not final" (`common.figure.founderInput`), 12px
   muted, weight 500, no box, no brackets, no uppercase. The badge below is kept for
   `density="full"`: the printed report and the PDF, which pass their own label.
   `content/facts.factFigure()` sets `o.founderInput`; both figure surfaces render this.

   Colour: NOT --signal (ADR-07 reserves amber for transacted) and NOT --critical (an open
   input is not a breach). Foreground text on --sunk inside a solid rule reads as a stamp
   and is louder than the muted EST tag beside it, which is the point: the number is not
   settled. The label is a translatable string (messages `common.figure.founderInput`);
   the brackets are the plan's own spelling and belong to the badge, not to the copy. */
export function FounderInputBadge({ label }: { label: string }) {
  return (
    <span
      data-founder-input="true"
      className="border border-foreground bg-muted px-1 font-mono text-caption uppercase leading-[1.6] tracking-[0.1em] text-foreground"
    >
      [{label}]
    </span>
  )
}

/** The quiet form of the founder-input mark: the words, and nothing drawn round them. */
export function NotFinal({ label }: { label: string }) {
  return (
    <span data-founder-input="true" className="text-caption font-medium text-muted-foreground">
      {label}
    </span>
  )
}

/** The provenance tag (EST, HARD, …) beside the method link. A word-code on a screen — muted
 *  or primary ink, no box, no uppercase transform, no tracking; the box, the case and the
 *  tracking are PAPER's (`print:`), where the tag has always been a boxed stamp. */
function provenanceTagClass(tag: NonNullable<AppObservation['provenanceTag']>): string {
  return `px-1 print:border print:uppercase print:tracking-[0.1em] ${
    PROVENANCE_TONE[tag] === 'accent' ? 'text-primary print:border-primary' : 'text-muted-foreground print:border-border'
  }`
}

export function Figure({
  o,
  size = 'inline',
  where,
  className,
  labels: partial,
  methodHref,
  density = 'quiet',
  glyph = false,
  delta,
}: {
  o: AppObservation
  size?: 'display' | 'inline'
  where: string
  className?: string
  labels?: Partial<FigureLabels> & { sourceKinds?: FigureKindWords }
  /* REQUIRED, and it used to carry a default of '/method'.

     That default is locale-less, and 70 of the 128 <Figure> sites took it — so a Turkish
     reader clicking "method ↗" under a number was thrown out of Turkish and into the English
     methodology page. The caller always knows the locale; this component does not, and cannot
     ask (it is rendered outside a next-intl provider by tests/golden). Making it required is
     what turns "70 pages are silently wrong" into a compile error. Pass `/${locale}/method`
     — most frames already carry it as `page.methodHref` / `ctx.methodHref` / `mh`. */
  methodHref: string
  /* WHERE THE PROVENANCE IS DRAWN (CLAUDE.md rule 1, 19 Sep 2026).

     `quiet` — the default, and what every inline figure uses: the value, its unit and the
     optional delta, with the facts in a popover on hover, focus or tap.

     `full` — the whole row inline, no popover. Allowed ONCE PER DETAIL PAGE, on the one
     figure that page is about, and used unconditionally by the report (`/r/[id]`) and the
     PDF. Provenance is what makes that document legally operative, and paper cannot be
     hovered: a popover that printed closed would take n, completeness and the methodology
     version off the page, which is the opposite of the point. */
  density?: 'quiet' | 'full'
  /** `full` only: print the quality glyph beside its word in the row ("● measured").
   *  The printed report passes it (components/report/document.tsx), and nothing else
   *  should: on a screen the word says it and the dot is the thing the founder removed
   *  (24 Sep 2026). A mechanism rather than `hidden print:inline`, so a stylesheet that
   *  fails to arrive cannot put the dot back on a screen (the ADR-0005 failure direction). */
  glyph?: boolean
  /** A movement shown beside the value. Must itself be a figure-family node — a
   *  <FigureCell>, <Money> or <Rate> — because rule 1 has no exception for a delta. */
  delta?: ReactNode
}) {
  assertObservation(o, where)
  const { sourceKinds, ...strings } = partial ?? {}
  const labels = { ...DEFAULT_FIGURE_LABELS, ...strings }
  const tone = figureTone(o)
  const shown = display(o)
  const isDisplay = size === 'display'
  const full = density === 'full'
  const parts = provenanceParts(o, labels)
  const kindWord = sourceKinds?.[o.sourceKind] ?? DEFAULT_SOURCE_KIND_WORDS[o.sourceKind]
  /* No underline (founder, 24 Sep 2026: underlines are banned "in any place of design"):
     weight 500 and the arrow mark it as a link, both visible at rest. */
  const methodLink = (
    <a href={`${methodHref}${o.method}`} className="font-medium text-foreground transition-colors hover:text-muted-foreground">
      {labels.method}&nbsp;↗
    </a>
  )
  /* The value. At quiet it is the provenance trigger's face, so it is a <span> — a <button>
     holds phrasing content only; at full it is the row's first block, as before. Both carry
     `data-figure-value`, which is what e2e reads the number string from. */
  const valueBody = (
    <>
      {o.suppressed ? (
        <span className="text-footnote font-normal text-muted-foreground">
          {labels.suppressed} · {shown}
        </span>
      ) : (
        shown
      )}
      {o.usdRef && !o.suppressed && (
        /* Mono only on paper (AM-W1-1): on a screen a figure is Geist Sans in tabular figures. */
        <span className={`ml-2 align-baseline ${full ? 'font-mono ' : ''}text-caption font-normal text-muted-foreground`}>
          {fill(labels.usdRef, { value: money(o.usdRef, 'USD', o.decimals) })}
        </span>
      )}
    </>
  )

  return (
    <div
      data-figure={where}
      /* The source kind as an ATTRIBUTE, not as the second [data-tone] sibling.
         e2e/fixtures/figures.ts used to read it by ordinal position inside the frame, which
         meant the amber rule (ADR-07) could be broken by inserting a wrapper. It is read
         from here now: the same check, and it survives the markup changing again. */
      data-source-kind={o.sourceKind}
      data-density={density}
      /* PLAIN INHERITED TEXT (founder decision, 19 Sep 2026, ADR-0006).

         This used to be `.brackets` — a 2px coloured bar down the left of every number —
         plus its own padding and its own type scale. Both are gone. A figure is a bare
         frame now: no colour, no bar, no box, no padding, so it takes the typography of
         whatever it is dropped into — a stat card from the catalog, a table cell, a
         sentence. That is the only way "install the component unmodified and put our
         numbers in it" can be true.

         The one thing that still paints is amber, and only on a transacted figure
         (rule 7 / ADR-07) — `data-tone="signal"` in app/globals.css. */
      className={`${isDisplay ? 'block' : 'inline-block'} ${className ?? ''}`.trim()}
    >
      <div className="prov-anchor flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {/* `display` is the KPI: 28px semibold tabular (the founder's scale, and a point off
            efferd-dashboard-2's own `text-2xl font-semibold tabular-nums`). `inline` inherits
            everything — size, weight, face — from its container and asks only for tabular
            figures, because a price column that is not tabular is the fastest way to look
            amateur to a market participant.

            QUIET: THE NUMBER IS THE TRIGGER (24 Sep 2026). One Tab stop, named by its own
            content — the value, then "Provenance" — and no glyph beside it. Everything the
            row used to say is inside the panel, and inside the accessibility tree either way. */}
        {full ? (
          <div data-tone={tone} data-figure-value className={isDisplay ? 'kpi' : 'tabular-nums'}>
            {valueBody}
          </div>
        ) : (
          <Provenance
            id={`prov:${where}`}
            label={labels.provenance}
            face={
              <span data-tone={tone} data-figure-value className={isDisplay ? 'kpi' : 'tabular-nums'}>
                {valueBody}
              </span>
            }
            parts={parts}
          >
            {' · '}
            {methodLink}
            {o.provenanceTag ? (
              <>
                {' · '}
                <span className={provenanceTagClass(o.provenanceTag)}>{o.provenanceTag}</span>
              </>
            ) : null}
          </Provenance>
        )}

        {delta ? <div className={`${full ? 'font-mono ' : ''}text-footnote text-muted-foreground`}>{delta}</div> : null}

        {/* [FOUNDER INPUT] STAYS INLINE AT EVERY DENSITY, and it is the one exception.

            It is not provenance. Provenance answers "how do you know this?", and the new
            rule is that a reader may ask rather than be told. This answers "is this number
            settled at all?" — and for the three inputs the founder has not closed, it is
            not. The plan ("Before P0 starts" #3) and ADR-0003's footer require it rendered
            in-app, and components/figure/figure-cell.tsx says the rest out loud: a tooltip
            is not a rendering. A reader must never take one of these three for a settled
            rate because they did not happen to hover. On a screen it reads "Not final"
            (F4, 24 Sep 2026); the bracketed badge is the printed form. */}
        {o.founderInput ? full ? <FounderInputBadge label={labels.founderInput} /> : <NotFinal label={labels.founderInput} /> : null}
      </div>

      {/* FULL: the row, inline, in the original order. What the report prints — with the
          quality glyph there (`glyph`), and as the word alone on a screen. */}
      {full && (
        <div className="mt-2 text-caption leading-[1.6] text-muted-foreground print:font-mono">
          {/* THE SOURCE KIND IS A WORD ON A SCREEN (Round 4 · Part 1, lane B). Geist Sans, the
              translated word ("Posted", "İlan edilen"); the uppercase, the tracking and the mono
              of the row are PAPER's (`print:`), where the report has always printed
              `POSTED · n = 11 · …`. The code stays reachable as the title (rule 10) — and the
              colour claim still rides on `data-tone` here and `data-source-kind` on the frame. */}
          <span data-tone={tone === 'none' ? 'accent' : tone} title={o.sourceKind.toUpperCase()} className="print:uppercase print:tracking-[0.13em]">
            {kindWord}
          </span>
          {chipParts(o, labels, false).map((c) => (
            <span key={c}>
              {' · '}
              {/* The report's glyph prints on PAPER only (24 Sep 2026): the report is also a web
                  page (/r/<id>), and on a screen no dot is drawn beside a number. */}
              {glyph && c === o.quality ? <span className="hidden print:inline">{`${QUALITY_GLYPH[o.quality]} `}</span> : null}
              {c}
            </span>
          ))}
          {/* The badge is already inline above, at every density. */}
          {o.provenanceTag && (
            <span>
              {' · '}
              <span className={provenanceTagClass(o.provenanceTag)}>{o.provenanceTag}</span>
            </span>
          )}
          {' · '}
          {methodLink}
        </div>
      )}
    </div>
  )
}
