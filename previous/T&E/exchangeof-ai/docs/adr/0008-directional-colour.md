# ADR-0008 — Direction may carry colour

**Status:** accepted, 22 Sep 2026 · **Decider:** the founder (decision 4 of 22 Sep).
**Supersedes in part:** ADR-0006's sentence "delta green and red are not in the theme at all
and come from `components/ui/badge-delta.tsx` as shipped" (0006:13-15); the matching
sentence in `CLAUDE.md` rule 6; the header comment in `app/globals.css` that repeated it; and
the 18 Sep reading recorded in the old `badge-delta.tsx` header ("colour means DIRECTION
here … emerald and rose"), which named colours the stock theme never had.
**Extends:** ADR-0006 (the stock theme) and ADR-07 (amber = transacted). ADR-0009, the
workspace absorption, is the next number.

## Context

The founder's brief for the customer workspaces is "like TradingView and Binance", and his
fourth decision of 22 Sep reads: keep the stock neutral dark theme and add directional
colour — up green, down red. He asked for sideways yellow and then said "choose for me".

Measured against the code before this decision (plan §0.2 fact 9):

- **There was no green anywhere.** `--chart-1…5` are greys by design (ADR-0006), and
  `badge-delta.tsx` painted `increase` in plain `--foreground` — so an up badge and a flat
  badge differed by an arrow glyph and nothing else. Its header still claimed an 18 Sep
  repoint to "emerald and rose" that no longer existed.
- **Down borrowed `--destructive`.** A falling number wore the colour of a refused action.
- **`data-direction` and `data-delta` existed nowhere**, so no gate could say where
  directional colour is allowed to appear.
- **`<StackedBars>` handed `--destructive` to whatever series was fifth**, a state colour
  given out by position.

Yellow for "sideways" is not available: amber on a figure already means
`sourceKind === 'transacted'` (ADR-07, `--signal`), and a flat delta in amber would be a
provenance claim nobody made.

## Decision

**1 · Three tokens, in every palette.** `app/globals.css` carries `--up`, `--down` and
`--flat` in all three palette copies (`:root`, `[data-theme="dark"]`, the
`prefers-color-scheme` copy) and the print block, and `@theme inline` exposes them as
`text-up` / `text-down` / `text-flat`. No `-foreground` pairs: a direction is an ink, never a
filled surface.

| token | light | dark (and the `@media` copy) | print |
|---|---|---|---|
| `--up` | `oklch(0.50 0.15 150)` | `oklch(0.792 0.209 152)` | `oklch(0.45 0.14 150)` |
| `--down` | `oklch(0.53 0.20 27)` | `oklch(0.73 0.18 25)` | `oklch(0.45 0.19 27)` |
| `--flat` | `oklch(0.556 0 0)` | `oklch(0.708 0 0)` | `oklch(0.44 0 0)` |

`--flat` is `--muted-foreground` written out, byte for byte, on purpose: no movement is the
quietest ink the theme has. That also makes it un-probeable by colour on a rendered page, so
the e2e gate identifies it by attribute.

**2 · The rule** (`CLAUDE.md` rule 7, verbatim). `--up`/`--down`/`--flat` mean DIRECTION
and nothing else — the sign of a delta. Never a state (`Badge` variants), never an action
(`Button`), never provenance (amber). Flat is muted grey, not yellow, because yellow on a
figure is a provenance claim. Colour is never the only carrier: every directional element
carries `data-direction="up|down|flat"` and an arrow or a signed number. Semantics = sign of
the movement. Test: if removing the colour would remove information a `Badge` or a word
already carries, the colour was a state.

**3 · The sign is the sign of the PRINTED number.** `lib/fmt/direction.ts`
`directionOf(diff, decimals)` rounds exactly as fmt-v0's `num()` does
(`toDecimalPlaces(decimals)` under `domain/decimal`'s ROUND_HALF_EVEN) and then takes the
sign, so a movement that prints as `$0` is `neutral` and never wears an arrow.
`DIRECTION_ATTR` maps `increase|decrease|neutral` to `up|down|flat` for `data-direction`.
`<StatTile>` stamps it on its badge; `/register`'s headline delta uses `directionOf` at the
tile's 0 decimals.

**4 · `badge-delta` is edited, and the edit is recorded** (`docs/ui-rules.md` §5). Its
compound variants paint `text-up` / `text-down` / `text-flat`. `solid` and `solidOutline`
put a 10% `color-mix` tint of the same ink behind it — **not the 18% the plan first said**:
composited over white, 18% leaves `--up` at 4.26:1 and `--down` at 4.32:1, below AA; 10%
leaves them at 4.80 and 4.96, and the tightest dark pair (`--down` over a card) at 5.85.
`neutral` paints no surface at all: `--flat` on the author's `bg-muted` is the stock 4.34
miss, and even a 6% tint of itself takes it to 4.40. The root span carries a hard-coded
`data-delta`, after the prop spread so no caller can drop it — the anchor the e2e gate scopes
directional colour to.

`--down` is not `--destructive`, and `<StackedBars>`' fifth series is `--chart-3`, not
`--destructive`: a state colour is never handed out categorically.

## Cost, stated

- **Two more non-shadcn colours.** ADR-0006's claim was one exception; there are now two
  families, and both are truth claims (transacted; which way a number moved), not style.
- **A catalog component is edited.** `badge-delta` no longer ships as its author wrote it.
  The alternative — the author's raw `emerald-`/`red-` scales — is a palette hue the new
  `lint:tokens` rule bans in house code and would not follow a retune.
- **Red and green together fail for a red-green colour-blind reader** (roughly one man in
  twelve). That is why colour is never the only carrier: the arrow says what the ink says,
  and `data-direction` says it to a machine.
- **One more pinned miss.** `--flat` on light `--muted` is 4.34:1 — it is the stock
  `--muted-foreground` pair under a new name. Pinned, not rounded up; the rule it justifies is
  that a flat delta is never drawn on a muted surface.
- **The badge tint is quiet.** 10% is what AA allows over white with margin. A louder chip
  would need a darker ink, which is a retune of the token and goes through this ADR.

## Gates

- `tests/unit/lib/contrast.test.ts` — every direction ink on every surface in every palette
  ≥ 4.5 except the pinned `flat`/`muted` 4.34 in light (`DIRECTION_EXCEPTIONS`); `--flat`
  equals `--muted-foreground` in every copy; the system-dark copy equals the stamped dark
  copy; `--down` is not the `--destructive` triple and `|ΔL| ≥ 0.02` in light and dark;
  `hue(--up) ∈ [130,170]`, `hue(--signal) ∈ [70,80]`; and every tint badge-delta paints,
  **read out of the file**, composited over `--background` and `--card` in every palette,
  leaves its ink ≥ 4.5 — with neutral asserted to paint no surface.
- `tests/unit/lib/direction.test.ts` — the named cases, fmt-v0's half-even ties, and a sweep
  asserting `directionOf` agrees with the sign `num()` prints.
- `scripts/lint-tokens.ts` — roots widened to `components/{app,charts,figure}` (never
  `components/ui`); no Tailwind palette hue class (`text-green-600`, `bg-red-500/20`, …) in
  house code; the hex regex now catches a quoted colour (`fill="#fff"`) while still reading
  `'#add'`-shaped strings as anchors.
- `scripts/lint-fmt.ts` — `setInterval(` fenced in `app/` and `components/{app,charts}`:
  nothing is live, and a ticking value is a fabricated observation (rule 4).
- e2e (lane owners): `expectDirectionalOnlyOnDelta()` in `e2e/fixtures/figures.ts` probes
  `--up`/`--down` by rgb and requires any element painted with them to sit inside
  `[data-delta]` or `[data-figure-cell]`; `--flat` is checked by attribute.
