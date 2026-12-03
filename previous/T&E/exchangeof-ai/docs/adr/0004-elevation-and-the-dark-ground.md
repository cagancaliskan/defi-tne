# ADR-0004 — one elevation for overlays, and a dark ground

**Date:** 18 Sep 2026 · **Status:** accepted · **Decider:** the founder
**Supersedes nothing.** Narrows CLAUDE.md rule 6; does not remove it.

## Context

The application was built to doc 18 and BUILD.md §19: 2px radius, no shadow, no blur, no
gradient, no animation, motion on hover and focus only. `scripts/lint-tokens.ts` enforced
that, and it held — zero `animate-`, zero shadows, zero gradients in 404 files.

The founder's verdict on the result was that it "looks like plain HTML" and should read like
a professional venue. Three surveys found that the restrictions were never the problem. What
was missing was the craft a deliberately flat instrument depends on and which the build never
spent: hierarchy, pinned chrome, a measured column, containers that read as objects, feedback
under the pointer. Those cost nothing the rule forbids.

Two things did need a decision.

## Decision 1 — one elevation token, overlays only

`--elev-overlay` is declared in `app/tokens.css` (light, dark and print) and may be used as
`shadow-[var(--elev-overlay)]` in exactly six files:

    components/ui/{dropdown-menu,popover,dialog,sheet,tooltip,command}.tsx

`scripts/lint-tokens.ts` allows that one class in that one set and rejects every other
shadow everywhere, as before. The rule is narrowed, never switched off — and it cannot be
switched off, because `tests/perimeter/inv-09-gates.test.ts` requires the gate to stay in
`pnpm check` and in CI.

**19 Sep 2026 — a seventh surface, and the gate that stopped watching the list.** Two
things happened to the paragraph above, and this ADR is now the only place either is
written down. First, `lint:tokens` was relaxed on 18 Sep (CLAUDE.md rule 6, and the header
of `scripts/lint-tokens.ts`): it enforces the colour-literal rule and nothing else —
`CLASS_RULES` ships empty — so no gate holds the six-file list any more. The gate is still
in `pnpm check`, as the perimeter test requires; what it checks is narrower than this
sentence claims. Second, the provenance popover (ADR-0005) took `--elev-overlay` on 19 Sep
as raw CSS: `app/globals.css` `.prov-panel`. That is a seventh floating layer, and the old
rule would not have caught it either way, matching the Tailwind class inside `.tsx`.

It is on charter rather than a breach, which is why it is recorded and not reverted:
`.prov-panel` floats above the page exactly as the six do, it takes the token instead of a
one-off value, and `app/tokens.css` still sets `--elev-overlay: none` under `@media print`,
so nothing prints a shadow. The permitted set is seven, and the discipline holding it is
this document, not CI.

**Why.** A layer that floats *above* the page is a different thing from a module *in* it. A
dropdown with no separation from the content it covers is a usability defect, not restraint:
the reader cannot tell which plane they are reading. Everything that sits in the page is
still separated by an edge and a value step, which is the part of the rule that carries the
product's character.

The tooltip is in the permitted set but does not use it: it renders on `bg-foreground`, an
inverted surface that is already maximally separated. A shadow there would be decoration,
which is the thing the rule exists to prevent.

## Decision 2 — the ground is dark

`app/[locale]/layout.tsx` stamps `data-theme="dark"` when no `te-theme` cookie is present.
The cookie is now tri-state — `light` | `dark` | `system` — and `<ThemeSwitch>` offers all
three, so following the operating system is still reachable, by name, rather than being the
silent default it used to be.

**Why.** A venue is read in a dark room beside other terminals. The dark palette is also the
better-measured one: `--color-faint` clears 4.34:1 on the dark ground against 3.09:1 on the
light one, so this raises the floor on the product's worst contrast pair rather than
lowering it.

**Unchanged:** `app/r/[id]/layout.tsx` stamps `light` and `app/tokens.css` forces the light
palette under `@media print`. The party who reads a report link or a PDF is a finance
signatory who prints it.

## What did NOT change

`app/tokens.css`'s five colours and cool neutrals are untouched — the file's own header
still holds. No sixth colour was added. Amber is still `sourceKind='transacted'` and nothing
else (rule 7 / ADR-07); the founder was offered directional green/red on the Binance model
and declined it, because on this product colour is a truth claim about provenance and a
venue that colours by direction is describing itself as a retail exchange.

Gradients, blur, backdrop filters, keyframes and animation libraries remain banned.

**19 Sep 2026 — amber, again.** `<Figure>`'s provenance moved into a popover that day
(ADR-0005) and the source kind became `data-source-kind` on the frame instead of the
second `[data-tone]` inside it. Neither touched the amber sentence above. `figureTone()`
still returns `signal` exactly for `sourceKind='transacted'`, the rail beside the value
is still painted from it in both densities, and no sixth colour was added. That change
moved ink; this one is a truth claim, and truth claims do not move.

## Consequence

New structural values are derived from the existing tokens with `color-mix()` rather than
declared — `--edge-soft` / `--edge` / `--edge-strong`, `--surf-sunk` / `--surf-hover` /
`--surf-sel`. They invert with the theme for free and add no colour. `--color-line` measured
1.16:1 against `--color-panel`, which is why a panel read as a `<fieldset>`; `--edge` is
1.58:1 in light and 1.91:1 in dark.

---

## Superseded in part — 19 September 2026 (ADR-0006)

`app/tokens.css` is deleted and the palette is shadcn's stock `neutral`, light and dark, in
`app/globals.css` (founder decision, `docs/adr/0006-stock-theme.md`). Everything above that
names a token in that file — `--elev-overlay`, the cool neutrals, the five colours, the
print overrides — describes a file that no longer exists.

What survives is the *rule*, and it is worth keeping because the new theme obeys it without
being asked: elevation is for layers that genuinely float. shadcn's own components lift the
dropdown, the popover, the dialog, the sheet and the tooltip, and nothing else, which is
what this decision argued for. `shadow-lg` on the provenance panel is the same claim in the
new vocabulary.

What does not survive: the dark ground is no longer cool-tinted (`oklch(0.145 0 0)` is a
true neutral), print no longer sets `--elev-*: none` by token — `@media print` in
`app/globals.css` forces the light values and the components' own `print:` rules do the
rest — and `app/r/[id]/layout.tsx` still stamps `light`, which is the one line of this ADR
that is unchanged.
