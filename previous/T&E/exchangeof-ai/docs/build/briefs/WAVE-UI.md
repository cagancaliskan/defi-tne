# Wave C — make every page look like the instrument it is

You are one of eight agents converting an area of a finished, working product to a design
system that landed in waves A and B. **Everything already works. You are changing how it
reads, not what it does.** If a change would alter a query, a permission, a state
transition, a figure's provenance or a piece of copy, you have gone outside the brief.

## Why

The founder's verdict on a system where every gate was green: it "looks like plain HTML",
and it should read like a professional venue — Bloomberg/ICE density, not a retail crypto
exchange. Three surveys found the palette, the three faces and the token discipline are
good. What was missing was the craft a deliberately flat instrument depends on: hierarchy,
containers that read as objects, and feedback under the pointer.

## Read these first, in this order

1. `CLAUDE.md` — the hard rules. Rule 6 changed in wave A; rules 1 and 10 changed on
   19 Sep 2026. Read all three again.
2. `docs/adr/0004-elevation-and-the-dark-ground.md`
3. `docs/adr/0005-provenance-density.md` — **added 19 Sep 2026.** `<Figure>` defaults to
   `density="quiet"` and draws its provenance in a popover; `<StateChip>` leads with the
   gloss. Both change what a converted page looks like, which is this wave's whole subject,
   and `density="full"` is capped at one figure per page by `pnpm lint:density`.
4. `app/globals.css` — the type tiers, `--edge*`, `--surf-*`, the density tokens, `.pnl`,
   `.dt`, and `.prov*` (the provenance popover)
5. **`app/[locale]/(customer)/register/consumption/page.tsx`** — the reference page. It is
   already converted. Copy its shape.
6. `components/app/{panel,page-header,stat-tile,toolbar,data-table}.tsx` — the primitives.

## What to change, per page

- **A bare `<div>` with a grey `<p>` label over a `<Figure>` → `<StatTile>` inside a
  `<StatStrip>`.** The string `"m-0 mb-1 text-[12px] text-[var(--color-mut)]"` was pasted 24
  times; every copy is one of these. `<StatTile>` is deliberately not a box — `<Figure>`
  already draws its own container (the corner brackets), so a bordered card around one nests
  a box inside a box.
- **`<div className="pnl …">` → `<Panel title=… >`**, so the section gets a header bar. A
  panel without `.pnl-h` is a box; with one it is an object with a name. Use `flush` for a
  table or a chart that should reach the edge.
- **A hand-rolled `<table>` → `<DataTable>`** (or your area's existing wrapper around it).
  Give every column a `width`, mark long text columns `clip`, and put a `<Toolbar>` above any
  table that has filters, a search or a range. Keep `className="dt"` on the rendered table.
- **A page title block → the area frame's `<PageHeader>`** (your area's frame is being
  changed by you; make it use `components/app/page-header.tsx`). Eleven frames hand-rolled
  this with three different vertical alignments, so the `h1` baseline moved between areas.
- **Anything clickable gets a hover state.** There is exactly one hoverable container in the
  whole product today. Use `pnl-int` for a panel that is a link, or
  `transition-colors hover:border-[var(--edge-strong)]`.
- **Replace `--color-line` with `--edge`** on borders you touch (`--color-line` measures
  1.16:1 against `--color-panel` — a border at the edge of visibility). Keep `--color-hair`
  only where a rule is meant to be almost invisible.
- **Width.** If your area's frame renders a table wider than ~8 columns, pass
  `width="wide"` to `<Shell>`; otherwise leave the default measure.
- **`loading.tsx`.** Update the sibling skeleton so it mirrors the new layout. It must stay
  a non-async default export, import no data source, render no `<Figure>`/`<FigureCell>`/
  `<Money>`/`<Rate>`/`<Stamp>`, and contain no `animate-`, `shimmer` or `pulse` — that is a
  perimeter test, not a preference.

## Hard constraints — a violation here fails CI

1. **`lint:tokens`**: no colour literal, no `shadow-*`, no `blur`, no `backdrop-*`, no
   `animate-*`, and `rounded-[2px]` / `rounded-sm` only. The one shadow is
   `shadow-[var(--elev-overlay)]` and only in the six overlay primitives — not yours.
   **Corrected 19 Sep 2026 — only the first clause is still CI.** `lint:tokens` was relaxed
   on 18 Sep (CLAUDE.md rule 6): it rejects a colour literal outside `app/tokens.css` and
   nothing else — `scripts/lint-tokens.ts` ships an empty `CLASS_RULES`, so shadow, blur,
   backdrop, animation and the 2px radius no longer fail the build. They are the design
   system now (`--radius-*`, `--elev-*`, `--grad-*`, `--glow-*`); reach for a token rather
   than a one-off value, but taste is what enforces that, not the gate. The overlay list is
   seven, not six: `.prov-panel` in `app/globals.css` joined it on 19 Sep (ADR-0004
   Decision 1, ADR-0005). The colour-literal rule is unchanged and unforgiving.
2. **Never add a wrapper inside `<Figure>` or `<FigureCell>`, and read the source kind from
   the frame.** The VALUE is still read structurally and is still one wrapper from broken —
   the selector just moved one level deeper. `e2e/fixtures/figures.ts:91` now selects
   `[data-figure] > :first-child > [data-tone], [data-figure-cell] > span:first-child`: the
   value must stay a direct child of the figure's FIRST child — the flex value row `<Figure>`
   gained on 19 Sep — and a cell's value must stay its first `<span>`. It used to be
   `[data-figure] > [data-tone]`, and re-pointing it is what the value row cost. Add a second
   wrapper around either and every number assertion on every page fails.

   The SOURCE KIND is no longer read from the markup at all. This brief used to read "`:24`
   reads the 1st `[data-tone]` as the value and the 2nd as the source kind"; since 19 Sep
   2026 it is `data-source-kind` on the `[data-figure]` frame,
   beside `data-density`. The ordinal read had to go twice over: a `density="quiet"` figure
   renders only one `[data-tone]`, because the provenance row the second one sat in is now a
   popover (ADR-0005) — and counting siblings was always the defect the attribute fixes,
   since inserting a wrapper could break the amber rule (ADR-07) by changing which element
   came second. Read the attribute; it survives the markup changing again.
3. **Never rename `font-[family-name:var(--font-data)]` or drop `tabular-nums`.**
   `e2e/fixtures/figures.ts` `bareDigits()` (`:203` today — the file grew on 19 Sep) allows
   a bare digit only inside an element whose class contains those literal strings. Renaming
   makes every number on every page a failure.
4. **`<Refusal>` must not be re-wrapped.** `e2e/journeys/smoke.spec.ts:55` needs the
   `role="alert"` to reach a `<code>` before any `</div>`.
5. **Keep `.pnl` and `table.dt` as class names**, and keep `.pnl p-4` on any card that
   `e2e/journeys/compliance.spec.ts:241-267` selects (check before you change padding).
6. **Keep every `data-testid`**, every `data-*` hook and every `aria-label` on the element
   that carries it now. ~60 e2e assertions depend on them.
7. **Numbers only through `<Figure>`/`<FigureCell>`/`<Money>`/`<Rate>`; enums only through
   `<StateChip>`; dates only through `<Stamp>`.** Never type a digit into JSX (`lint:copy`).
8. **Every href through `@/i18n/navigation` and `lib/routes.ts`.** `next/link` is banned.
9. **New copy needs both locales.** Add the key to `messages/en/<area>.json` AND
   `messages/tr/<area>.json`. No literal digits in either — use `{placeholder}`.
10. **A label a component fills itself must reach it with `t.raw()`**, not `t()` — see
    `tests/perimeter/raw-placeholder-labels.test.ts`.

## Contrast

The ground is dark now. Do not use `--color-faint` for text that must be read; it is the
weakest pair in the palette. `--color-mut` is the muted text colour. `pnpm test:a11y` runs
axe over 26 pages in both locales and zero serious/critical is the standard.

## When you are done

Run, from the repo root, and fix anything you broke:

```
pnpm lint:tokens && pnpm lint:copy && pnpm lint:fmt && pnpm typecheck && pnpm lint
```

Then `pnpm test -- tests/perimeter` for the perimeter suite.

## Never

- Never `git commit`, `git checkout`, `git stash` or `git restore`. The orchestrator commits.
- Never `pnpm add` or touch the lockfile.
- Never start a dev server, and never `rm -rf .next` — a previous agent killed the running
  preview that way.
- Never touch `app/tokens.css`, `lib/report/**`, `app/r/**` or `tests/golden/**`.
- Never edit a file outside the paths your own prompt names. Another agent owns it.

## Report back

A short report: every file you changed and what you did to it; anything you found that is a
real defect rather than a style problem; anything you deliberately left alone and why; and
the exact output of the gate commands above.
