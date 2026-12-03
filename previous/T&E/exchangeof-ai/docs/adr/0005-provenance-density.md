# ADR-0005 — provenance is required data, not required ink

**Date:** 19 Sep 2026 · **Status:** accepted · **Decider:** the founder
**Supersedes nothing.** Rewrites CLAUDE.md rules 1 and 10; drops nothing from either.

## Context

Every number in the product reaches the DOM through `<Figure>`, and until today every
`<Figure>` drew its provenance underneath it: n, pairs, the timestamp, completeness, the
quality glyph and its word, the methodology version, DRAFT, FOUNDER INPUT, the provenance
tag and the method link. Up to eleven facts, all at one weight, none ranked; the minimum
was four, so there was no such thing as a plain number anywhere in the product. The 18 Sep
audit measured it on `/register` — the screen the code itself calls the product's most
important: ten numbers, forty-two grey facts between them, and a reader who had to parse a
glyph legend (● ◐ ○ ⊘) to learn whether any of them was measured (finding 107).

That audit's fix ranked the facts — two inline, the rest behind a `<details>` per figure.
Right diagnosis, half the cure: a disclosure summary under every number is still a row, so
~190 inline figures still carried furniture and a number still could not be read alone.

The founder's condition on any second attempt was one sentence: **nothing may be dropped.**
Provenance is the claim this product makes. A venue that thins its provenance to look
calmer is describing itself as something else.

## Decision 1 — `density="quiet"` is the default, and the row becomes a popover

`<Figure density="quiet">` renders the value, its unit, an optional delta, one provenance
trigger and — when the observation carries it — the `[FOUNDER INPUT]` badge. Everything
else renders inside `<Provenance>` (`components/figure/provenance.tsx`), a popover that
opens on hover, on focus and on tap.

The badge is the one fact held out, and the line is worth stating because it is the line:
provenance answers "how do you know this?", which this ADR decides a reader may be asked to
ask. `[FOUNDER INPUT]` answers "is this number settled at all?", which they must be told.
The plan asked for a badge precisely because a tooltip is not a rendering (ADR-0003's
footer, `components/figure/figure-cell.tsx`).
`provenanceParts()` orders it: source kind, the glyph and the quality word, the stamp, then
`chipMore()` — the 18 Sep ranking, now deciding order inside the panel instead of who stays
outside it. `chipAlways()` is deleted: quiet shows none of it and full shows all of it, so
an always-inline set has no meaning.

`<Figure density="full">` renders the row inline — on a screen with the quality as its WORD
and no glyph (24 Sep 2026); the report passes `glyph`, and even there the glyph is
`hidden print:inline`, drawn on paper only. It is allowed **once
per detail page**, on the one figure the page is about, and is used unconditionally by the
report and the PDF — its only caller today is `components/report/document.tsx`, which used
to pass `expanded`. That prop is gone. Paper cannot be hovered, and a collapsed fact on
paper is a fact removed; provenance is what makes that document legally operative.

**Why, and what was rejected.** Three options were on the table.

*Keep it inline.* This is the status quo the audit blocked. It is honest and it is
unreadable: the facts are not competing with each other, they are competing with the number
they annotate, on every page, forever.

*Keep the `<details>`.* Cheaper, already shipped, and still a row. A summary line under
every figure occupies the same band of the page as the thing it replaced, so the reader who
could not find a plain number still cannot — and it puts an interactive control in the
document flow, which cost the register tables a line per number.

*Move it to a popover.* Chosen. It is the only one of the three that returns the page to
numbers while keeping every fact one deliberate gesture away — and, for anyone using a
screen reader, not even that (below).

## Decision 2 — `<StateChip>` leads with the gloss

The visible text is the translated gloss; the enum code travels in `title` and in a new
`data-code` attribute, and the element carries `data-state-chip`. `density="full"` prints
the old `code · gloss` for the report and the PDF.

**Why.** A reader scanning a queue of thirty rows was reading thirty snake_case identifiers
and finding the words afterwards, in a lighter colour at the same size — the product's own
vocabulary competing with its explanation of that vocabulary. `title` and not `aria-label`:
an `aria-label` would replace the gloss as the accessible name, so a screen-reader user
would hear the identifier and lose the words, which is the exact inversion this undoes.

## Why CSS, and not a client island

`<Figure>` is a server component, and `tests/golden` renders it through
`renderToStaticMarkup` outside every provider. A client island would make the golden bytes
depend on a hydration id, and that byte gate is the thing that proves EN and TR render the
same number. A CSS popover also opens with JavaScript off, this package's standard for a
disclosure. `:hover` and `:focus-within` in `app/globals.css` do the work: a tap focuses the
`<button>`, which is focus-within; Tab reveals the panel and Tab away closes it.

## The accessibility bargain

This is the part of the change that pays for it, and it is not a side effect.

- The panel is **clipped** when closed (`clip-path: inset(50%)`), never `display:none` and
  never `visibility:hidden`. Both of those take it out of the accessibility tree. It stays
  in, it carries `role="note"`, and the trigger carries `aria-describedby`, so a screen
  reader is read the provenance whether or not it is drawn. The sighted reader asks; the
  screen-reader user is simply told.
- The trigger is a real `<button type="button">` with an accessible name from the
  translated `common.figure.provenance` / `report.figure.provenance` ~~— never the glyph,
  which is `aria-hidden`~~ (struck 24 Sep 2026: there is no glyph; the name is the number,
  then this label — see the amendment below). "Provenance" / "Kaynak bilgisi". It replaced
  `moreProvenance` ("{n} more"): a control announced as "three more" tells a screen-reader
  user nothing about what it opens.
- ~~The trigger is 24×24 minimum (WCAG 2.2 SC 2.5.8), so it is a tap target and not a
  decoration.~~ (Struck 24 Sep 2026: the tap target is the whole number — see the
  amendment below.)
- Under `@media print` the panel becomes static inline text ~~and the trigger disappears~~
  (24 Sep 2026: the trigger holds the number now, so print only drops its fill and
  padding), so anything printed carries the row even if its author forgot `density="full"`.

## The limitations

**~~Escape does not close the panel.~~ CLOSED, 19 Sep 2026 (same day).** It was recorded
here as a deliberate trade: no state to clear, and a key handler meant a client component,
which meant the golden byte gate depending on hydration. The founder did not accept it, and
was right not to — WCAG 2.2 SC 1.4.13 requires content shown on hover or focus to be
DISMISSIBLE without moving the pointer and without moving focus, and "move the pointer"
was the whole of the answer above.

The reasoning was wrong in one place: a key handler does not have to live in the figure.
`components/figure/provenance-dismiss.tsx` is one listener for the whole document, mounted
once in the root layout, holding no state and rendering nothing. `<Figure>` is untouched,
so the golden bytes are untouched — verified, not assumed.

Focus is dismissed by blurring the trigger. Hover cannot be, because the pointer is still
over the glyph and `:hover` is still true; so Escape sets `data-prov-dismissed` on `<html>`
and app/globals.css re-clips the panel while it is set, clearing on the next pointer move
or keystroke. The panel stays in the accessibility tree dismissed, for the same reason it
stays in it closed. `e2e/journeys/a11y.spec.ts` asserts the pointer never moved, which is
the only part of the criterion a keyboard-only test cannot reach.

**A quiet figure costs two tab stops, not one.** The clipping that keeps the panel in the
accessibility tree also keeps its contents in the tab order, so Tab reaches the trigger and
then the `method ↗` link inside the panel. The 18 Sep `<details>` cost one stop, because a
closed `<details>` does not render its contents at all. On a hub with twenty-four figures
that is forty-eight stops before the first thing that does something — the sprawl the 18
Sep audit measured as visible links (finding 33) is off the page but not out of the tab
order. It is the honest price of "clipped, not hidden", and it is the reason finding 33 is
amended rather than closed: hoisting one anchor per panel would still be worth doing.

## What did NOT change

`assertObservation` still throws at render on a missing or malformed quality, source kind,
ISO-Z `observedAt` or `#` method anchor, on a transacted figure without `n`, and on a
published price without `n`. `methodHref` is still required and still has no default.
`AppObservation` did not gain or lose one field. `chipParts()` is untouched and is still
`<FigureCell>`'s `title`. fmt-v0 is untouched. `[FOUNDER INPUT]` still renders visibly, on
both figure surfaces, at both densities.

Amber is still `sourceKind='transacted'` and nothing else (rule 7 / ADR-07); `figureTone()`
is the same two lines it was. Enum codes are still never translated, and the code is still
what every CSV row, JSON payload, API response and audit row carries — rule 10 changed
which of the two the reader meets first, never whether the code is the record's own word.

## Consequence

The frame carries `data-source-kind` and `data-density` on `[data-figure]`. Reading the
source kind as the second `[data-tone]` inside the frame is obsolete and now impossible in
quiet, where only the value carries that attribute — the ordinal coupling could be broken by
inserting a wrapper, which meant the amber rule was one refactor away from silently failing.
`docs/build/briefs/WAVE-UI.md` constraint 2 is rewritten accordingly.

Two pages are named exceptions and must render their headline figure `density="full"`:
`/index/publications/[seriesId]/[date]` and the public `/[locale]/series/[seriesId]`. A
published benchmark point's provenance is the product of those pages, not a follow-up
question about it (`docs/design/panel/product.md` §1.6).

## Amendment — 19 Sep 2026 (same day): the closed state moved into the markup

**What went wrong.** On the dev server the provenance row was back inline under every
figure on `/register`, `/register/price` and `/market`. The markup was right. The page was
holding a stylesheet older than `.prov-panel`, so the panel had no rules at all, and a
`<span>` with no rules is `position: static; width: auto` — it simply printed its eleven
facts under the number.

**Why that is a design fault and not an accident.** This decision put the whole closed
state in a class. That makes rule 1 revocable by a stylesheet: stale in dev, blocked or
failed in production, or overridden by anything later in the cascade, and the row returns
everywhere at once. The safe direction of failure for a density rule is a fact the reader
has to ask for. This had the opposite one.

**The change.** The closed geometry is an inline `style` on the panel
(`components/figure/provenance.tsx`), which no author stylesheet can lose, and
`app/globals.css` OPENS the panel with `!important` — that is the only thing `!important`
is doing there. With no CSS in the page at all the panel is clipped, quiet, and still in
the accessibility tree, still read by `aria-describedby`. With CSS it opens on hover, focus
and tap, and Escape still dismisses it, exactly as above.

**Why the old gate missed it.** `expectProvenanceInPopover` ran on every route in the smoke
sweep, and it could not have caught this: it returns an empty finding list for a page with
no quiet figure, so "nothing wrong" and "nothing looked at" were the same green — and it
only ever ran with the stylesheet in the page, which is not where the bug was.
`e2e/journeys/provenance.spec.ts` is the replacement: every one of the eight area roots by
name, hard assertions rather than soft, a declared list of the two roots whose numbers are
`<FigureCell>` and not `<Figure>` (with a floor that they still render numbers at all), and
— the part that matters — it disables every author stylesheet and measures the panel again.
Verified falsifiable: removing the inline style fails it.

**Cost.** The golden files moved by exactly one attribute on twenty-one lines, and by
nothing else; `git diff` was read, not assumed.

## Amendment — 24 Sep 2026: no glyph; the number is the trigger

**The founder:** "these gray dots on the right side of market options's 'posted' 'yours'
and etc. parts are looking bad and useless, The UI should NOT be complicated (it is
complicated now) we should not show every single info on a single screen which is making
users to get exhausted by just looking."

**What the dot was.** Two different things drawn alike. On a quiet `<Figure>` it was the
picture on the rule-1 button. On every `<FigureCell>` it was a bare `<span>` that could not
be focused, whose `aria-label` ARIA 1.2 does not allow on a span, and on the instrument cards
it sat under the card link's stretched `::after`, so even its `title` could not be reached.

**Decision.** The value itself is the trigger: a `<button>` wrapping the number, named by its
content (the number, then the translated "Provenance" in a visually hidden span — WCAG 2.5.3),
described by the panel (`aria-describedby`, unchanged). No glyph is drawn beside any number
on screen. The cues are `cursor: help`, a neutral `--accent` fill on hover and focus, and the
house focus outline. Hover opens after 300ms so a pointer crossing numbers does not flash
panels; focus and tap open at once; an 8px bridge lets the pointer reach the panel (1.4.13
"hoverable"); Escape still dismisses. `<FigureCell>` draws the value alone; its `title` is
unchanged; `density="full"` keeps the glyph for the printed report — on paper only
(`hidden print:inline`), because the report is also a web page, `/r/<id>`.

**Weighed.** Show the dot on hover or focus only (touch has no hover; a blank or a layout
jump beside every number); keep provenance in `title` only (fails keyboard, touch and
1.4.13 for `<Figure>`); drop the popover and keep provenance on detail pages only (breaks
this ADR's "nothing may be dropped"); a smaller icon (still a mark beside every number).

**Accessibility, restated.** One Tab stop per figure, as before. The tap target is the
whole number (2.5.8 by a 2px padding cancelled by a −2px margin, so no line moves). The
reset and the hidden name are inline styles: with no stylesheet the number reads as a
number — the failure direction of the 19 Sep amendment. Safari does not focus a button on
click, so `provenance-dismiss.tsx` now focuses the trigger on click: "a tap focuses the
button" is true there too.

**Unchanged.** `assertObservation`; the popover's contents and order; `[FOUNDER INPUT]`
inline at every density; amber for transacted only; `density="full"`; the report's cells.

**Known gaps.** A table cell's per-row facts reach keyboard, touch and screen readers only
through the row's detail surface; no column declares header provenance yet (a sortable
column with provenance now throws); the printed report still has no quality legend.
