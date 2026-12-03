# ADR-0007 — Where our type rules stop

**Status:** accepted, 20 Sep 2026. Extends ADR-0006 (the stock theme).
**Supersedes in part:** nothing. It closes a hole ADR-0006 left open.

## Context

ADR-0006 deleted `app/tokens.css` and `scripts/debrand-ui.ts` and put the founder's rule
in `CLAUDE.md` rule 6: *colour comes from the shadcn theme variables, and components
installed from 21st.dev keep their own classes and are never restyled.*

It missed a second way we restyle them. `app/globals.css` has an `@layer base` block that
styles **bare elements**, and a bare element inside an installed component is still a bare
element. Six rules reach in:

| rule | what it does to a catalog component |
|---|---|
| `a { text-decoration: underline }` | every link the author left unclassed arrives underlined |
| `h1 … h4 { font-size; weight; margin }` | a bare heading is resized; `h4` is also recoloured to `--muted-foreground` |
| `p { max-width: var(--text-measure) }` | a paragraph inside a card is clamped to 68ch |
| `body { font-size: 14px }` | anything that inherits its size gets 14 where the author assumed 16 |
| `body { font-variant-numeric: tabular-nums }` | every figure is tabular whether the author wanted it or not |
| `:focus-visible { border-radius: var(--radius-md) }` | a square control rounds while focused |

`scripts/debrand-ui.ts` rewrote a component's classes after install; this rewrites them at
render. The mechanism is different and the result is the same, which is the point.

One correction to the record, because it was stated too strongly when this was found: the
14px does **not** shrink Tailwind's `text-*` utilities. `rem` resolves against `<html>`,
which sets no font size, so `1rem` is 16px here as everywhere. Only *inherited* sizes move.

## Decision

A `.catalog` class in `@layer components` reverts those six rules for its subtree, using
`revert` so the browser's own value stands — which is what the component was authored
against.

**It goes on the wrapper, never on the component.** `components/app/*` and
`components/charts/*` apply it. Nothing in `components/ui/**` is edited to carry it,
because adding an attribute to a catalog file is exactly the edit rule 16 forbids.

Which wrappers: `Cell` (a grid cell holds a stat, a chart or a table, not prose) and every
chart wrapper. **Not `Panel`** — a panel is where the product's own prose lives, and the
68ch measure and the 15px section heading are wanted there.

## Consequences

- A component installed from the catalog now looks like its own preview, which is the whole
  reason for rule 16.
- Two classes of bug become possible and neither is caught by a gate: a catalog component
  whose links are now *not* underlined may fail WCAG 1.4.1 if colour is their only cue, and
  a bare `<h4>` inside a card is no longer muted. Both are visual, so `test:a11y` is the
  net that catches the first and a screenshot is the only net for the second.
- `.label`, `.mut`, `.kpi`, `.plain` and the figure classes still win inside `.catalog` —
  they are class selectors in a later layer. Every number still arrives through `<Figure>`,
  which sets its own `tabular-nums`, so turning the global off costs nothing.

## Alternatives rejected

**Scope the base rules with `:not()` instead.** Same effect, but the exclusion list lives
in `globals.css` and has to name every catalog root — a list that goes stale on the next
install. Putting the opt-in on the wrapper keeps the decision next to the thing that made
it.

**Delete the base rules.** They are load-bearing for 133 pages of our own markup; the 68ch
measure and the underlined link are deliberate accessibility choices, not decoration.

**Leave it.** This is what ADR-0006 did, and the result was that the four reference
components were installed and then only ever rendered on `/dev/reference`, where nobody
noticed that the app around them was quietly editing them.

## Amendment — 24 Sep 2026: the link rule is gone

`a { text-decoration: underline }` is deleted from `@layer base` (founder: no underline
anywhere), and with it `.catalog a:not(.plain) { text-decoration: revert }` — whose `revert`
restored the BROWSER's underline, not the author's (Tailwind preflight: none). `.catalog`
now reverts five rules. The 1.4.1 concern recorded above (links not underlined may rely on
colour alone) is answered by `<InlineLink>`: weight 500 and an arrow, visible at rest. The
sentence calling "the underlined link" a deliberate accessibility choice is superseded.
