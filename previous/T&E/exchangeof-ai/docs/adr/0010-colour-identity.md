# ADR-0010 — Colour follows the entity: provider identity, surfaces and one accent

**Status:** **accepted, 24 Sep 2026** — the founder, shown the state-chip screenshots (the
market's open and history views, the register alerts, the impersonation strip, both themes):
"looks great". Proposed 23 Sep 2026, revised the same day by the ruling on coloured edges
(below) and extended by §7, the state groups (option a). `CLAUDE.md` rule 6's "two exceptions"
became three on acceptance, adding `--state-*` (§7) · **Decider:** the founder.
**Supersedes, when accepted:** ADR-0006's "no brand hue, no blue surface" reading as far as it
forbids *any* hue beyond the truth colours: the stock neutral stays the chrome, but colour
may now carry one more meaning — *which provider* — plus one accent for *what is active*, and
(§7) a state chip's *group*.
The matching sentence in `CLAUDE.md` rule 6 ("There is no brand hue…") is amended in the
same pass as the pick.
**Extends, and does not touch:** ADR-07 (`--signal` amber = `sourceKind === 'transacted'`) and
ADR-0008 (`--up` / `--down` / `--flat` = direction).

## Context

After the M2 review the founder said the workspace is the pattern, and that it is "too
monochrome, which makes it hard to see different parts of the screen — we must use color
theory more". Also: "use 21st.dev assets and color theory. No AI slop." Earlier decisions
still bind: the dark mode is liked; a blue-ish palette was rejected (18 Sep); green, red and
grey are direction only (ADR-0008); amber is transacted only (ADR-07).

What the screen lacked, measured before this change:

- **Nothing said *who*.** Six instruments, six providers, one grey. A reader looking for
  "the Azure row" read every label.
- **Nothing said *where*.** Board, ticket, blotter and chart were four stock `Card`s on the
  page ground: `ring-foreground/10` is about 1.1:1 on white, so in light the four regions
  ran together.
- **The active thing borrowed the ink.** The selected card's rail, the current tab and the
  current chip were `--primary` / `--foreground` — the same near-black as the text.

## Decision

**0 · Never a coloured edge (the founder, 23 Sep 2026 — binding, and outranks everything
below).** Shown set A with each instrument card carrying its provider's hue as a 2px rule
along its top edge, the founder wrote: *"these colorful thingds around those things are
AI-slope, dont use them anymore never"*. So colour lives INSIDE the content — a dot beside a
name, a chart's marks, a delta's ink, a filled chip or button — and never AROUND a
container: no hued border, rule, ring, outline, edge shadow, glow or gradient edge on a card,
panel, strip, chip, tab or header. Every token that draws an edge (`--border`, `--input`,
`--ring`, `--sidebar-border`, `--sidebar-ring`, the four surfaces, `--panel-ring`,
`--accent-ui`, `--accent-ui-soft`) is chroma 0 in every block. Enforced by
`tests/perimeter/no-coloured-edges.test.ts`: no chromatic token (identity, `--signal`,
`--up`, `--down`, the state red `--destructive`, and `--sidebar-primary`, whose dark step is
hued) — nor a literal colour (`oklch()`, hex, `rgb()`, a named CSS colour, a Tailwind palette
hue) — in an edge utility or edge style anywhere in `app/**`, `components/**` except the
catalog's `components/ui/**`, and `lib/**` (every `.ts`, `.tsx` and `.css` file there) — except
a control's own edge, listed in `CONTROL_EDGES` by a fragment that matches that one line and
nothing else — the edge tokens neutral, and a negative control proving the scan fires on each
shape it knows.
Since §7 the scan's chromatic list also holds the four state groups (`--state-progress`,
`-action`, `-done`, `-refused` and their `-foreground`), and no file but
`components/figure/state-chip.tsx` may name a `--state-` variable at all.
Its first runs found older cases — the impersonation strip's amber bottom rule (its amber fill
was debt #38, closed 23 Sep 2026: an inverted neutral strip), and eleven red frames: the refusal box, the error page, form alerts, inline
notes, the tripwire quote's left rule and two index rows whose red left rule repeated the red
state chip beside it. All are the neutral hairline now; the red stays in the content.

**1 · Colour carries meaning, and only five kinds** (four until §7 added the state groups).

| meaning | token | where |
|---|---|---|
| transacted | `--signal` (unchanged, ADR-07) | figures |
| direction | `--up` / `--down` / `--flat` (unchanged, ADR-0008) | deltas |
| which provider | `--identity-<instrument kind>` × 6 | a DOT before the code on the instrument card, in the strip, in the blotter rows and the sheet header; the chart's marks |
| what is active | `--accent-ui`, `-foreground` — **neutral** | a solid fill: current tab, current / pressed chip, the selected card's code, the bottom bar's current icon; the selected row takes the table's `bg-muted` |
| which state group | `--state-progress` / `--state-action` / `--state-done` / `--state-refused` (+ `-foreground`) | the FILL and INK of a `<StateChip>` (and the Your-move chip) — nothing else |

Plus four neutral **surfaces** that carry no meaning beyond structure: `--surface-plane` (the
workspace ground), `--surface-panel` (a region's body), `--surface-band` (its title bar),
`--surface-raised` (a hovered card), and `--panel-ring`, the neutral hairline that closes a
panel.

**2 · Colour follows the entity** (the dataviz rule). A provider's hue is the same everywhere
it appears. It never colours text, never stands alone — every dot sits beside the provider's
name or code, so colour is never the only carrier (WCAG 1.4.1) — and never means a state, a
direction or provenance. `IdentityMark` has one shape, the dot; the `rule` and `bar` shapes
are deleted.

**3 · The fixed order is the safety mechanism.** Six categorical hues cannot all be far apart;
they are validated as NEIGHBOURS in the enum order
(`domain/enums.ts` `INSTRUMENT_KIND`: azure, openai, vertex, bedrock, anthropic, neocloud).
Anything that shows several identities shows them in that order
(`components/app/identity.tsx` `byIdentityOrder`); the market page sorts its instrument cards
by it, because in the alphabetical order the neighbours fall below the gate.

**4 · The accent means active and nothing else, and it is neutral.** It is the stock
`--primary` pair written out. A state chip is a fill with its own tokens (§7); it never uses
`--accent-ui`. A hued accent would paint the rails, underlines and chip borders
it is used on — edges — so it is ruled out by 0 (superseded 24 Sep 2026: there are no rails,
underlines or chip borders; the accent is a fill). If a primary action is ever to carry hue, it
is a FILL with its own token, never one of the edge tokens, and never blue-dominant, violet, a
gradient, amber (transacted) or green/red (direction).

**5 · The truth colours are untouched**, and `--primary` is never re-pointed (`Badge`'s default
variant paints with it; a coloured state badge would claim "selected").

**6 · One set of hooks.** `components/app/identity.tsx` (`IdentityMark`, `identityVar`,
`byIdentityOrder`), the surfaces and ring on `Board`, `Ticket`, `Blotter`, `InstrumentStrip`,
the instrument cards and the activity card, the accent in `PageTabs`, `ChipLink` / `Chip` and
`DataTable`'s selected row. The values live in the stock scopes of `app/globals.css`. The
`data-palette="b"` and `"c"` sets proposed with this ADR are **deleted** (23 Sep 2026): both
put a hued accent on those edges and kept the identity rule on the cards, so both fell to 0.

**7 · State groups (the founder, 23 Sep 2026, option a).** *"Colour the state chips by group:
in progress · needs you · done · refused."* A group is what THIS reader should do about a state
now. One hue per group, chosen where the wheel is free: the open states at 330° (mulberry) — a
pale pill for *in progress*, the same colour solid for *needs you*, the only solid coloured chip
on a page — done at 210° (a quiet teal), refused at 33° (the state red's family, darker than
`--destructive` so it reaches AA — the old critical chip measured 3.67–3.99:1; refused is now
7.70:1 in light and 5.86:1 in dark). Everything else — ended without an outcome, every
attribute, every event on a timeline (defined below), every chip whose gloss is not the state
word — is the stock grey `secondary` badge. The colour is the Badge's own fill and ink (`STATE_PAINT` in
`components/figure/state-chip.tsx`, an inline style on the `secondary` variant), never an edge,
and never on paper (the print block sets every state token to ink on white; the same block now
restates `--secondary` / `--secondary-foreground`, without which a grey chip printed 1.04:1
under a dark stamp). *Needs you* is never read from a code: the tone helpers
(`components/figure/state-groups.ts`) return a state's own group and never `action`, and only a
call site holding an existing predicate (`yourMove`, awaiting + `maySign`, a page's `may*()`
flag) may pass it. The tokens are not in `@theme inline`, so no `bg-state-*` or
`border-state-*` utility exists to misuse. Separation, computed like the identities: every hued
state colour ≥ 15 / ≥ 8 (CVD) from `--signal`, `--up`, `--down` and all six identities in light
and dark; every pair of groups, and each group against the grey chip, ≥ 15 / 8 on fill or ink;
needs-you ≥ 15 / 8 from `--accent-ui`. Tightest: 15.5 / 9.95 (light — needs-you against the
accent, and in-progress ink against the grey chip's ink: the needs-you fill IS the in-progress
ink, and the accent IS the grey chip's ink). Identity hues sit near the open hue (vertex 322°)
and done (openai 197°); they stay apart by lightness (≥ 16.3 / 8.5), not by hue — a dot is an
identity, a worded pill is a state. Every number is measured and the tightest six pinned in
`tests/unit/lib/contrast.test.ts`; nothing is pinned as a miss. The code → group table is
pinned exhaustively against `domain/enums.ts` in
`tests/unit/components/figure/state-groups.test.ts`.

*Timelines are grey; lists of records keep their groups* (23 Sep 2026, settling the chip
build's review finding F16 — "past events in a history list are neutral" had been read two
ways). Two things look alike and are not:

- An **event timeline** is the transitions of ONE record: its audit trail, its state history,
  its revision list, the steps one transfer went through. Each row is a moment in that record's
  life, not a thing with an outcome of its own, so **every chip on it is grey** — the step that
  was a refusal included. The record's own chip, at the head of its page or sheet, carries the
  group.
- A **list of records** is many records, each with its own id and its own page, sheet or row
  elsewhere: ingest runs, KYB checks, job runs, transfers, change requests — including when
  they are shown in a *History* view. **Each row shows that record's own outcome group**,
  exactly the chip it carries where it is the subject: done, refused, or grey when it ended
  without an outcome; an open one is in progress (or needs you, under the page's predicate).

The test is the row's identity, not its age: if the row is addressable on its own — it has an
id a reader, an export or a URL can name — it is a record and keeps its group; if it exists only
as a step of another record, it is an event and is grey. "It happened in the past" decides
nothing: `/market` history, the ingest runs on `/register/sources`, the job runs on
`/admin/jobs` and the KYB checks on a compliance file are lists of records.

## The set in force (was "A · Entity first")

The chrome stays the stock neutral, re-stepped into plane / panel / band / raised and ringed.
The accent adds no hue. The only new chroma is the six identities, all in the cool half of the
wheel (197°–355°), because the warm half already means down (27°), transacted (75°) and up
(150°): teal, cerulean, cobalt, iris, plum, rose; chroma 0.105–0.155. Every figure is
recomputed by `tests/unit/lib/contrast.test.ts` from `app/globals.css` (WCAG contrast; OKLab
ΔE×100 on the 8-bit colour, normal vision and the worse of protan/deutan, Machado 2009 at full
severity — the maths of the dataviz skill's `validate_palette.js`). Floors: text 4.5:1, a mark
3:1, identity-to-truth and adjacent identities ΔE ≥ 15 normal and ≥ 8 CVD.

| measured | light | dark |
|---|---|---|
| worst adjacent identities, normal / CVD | 17.6 / 9.9 | 17.9 / 9.7 |
| nearest identity to a truth colour, normal / CVD | 17.1 (teal–up) / 13.9 | 20.3 / 8.6 (teal) |
| pairs under the floor | — | iris and rose on `--surface-raised`: 2.78:1 (marks) |

Its limit: stock `--muted-foreground` (0.556, which `--flat` copies) reaches 4.5:1 only on a
surface of L ≥ 0.983, so the light surfaces sit between 0.983 and 1.0 and the neutral ring
does the separating (1.48:1). A stronger light plane needs `--muted-foreground` and `--flat`
darkened together — an ADR-0008 decision, not a palette one.

## Rules

- An identity dot is drawn on a panel, a band or a raised row — never on the plane — and
  always beside the provider's name or code.
- Charts stack series in the enum order.
- Text stays in text ink (`--foreground`, `--muted-foreground`); the accent wash
  (`--accent-ui-soft`) carries foreground text only.
- A state group is painted by `<StateChip>` alone (the Your-move chip borrows its
  `STATE_PAINT.action`): never on a border, row, rail or card, never `--state-*` named outside
  the chip, never *needs you* without a predicate the page already holds, and always with the
  gloss as the visible words — colour is never the only carrier (WCAG 1.4.1).
- Every pair the set fails is pinned in `contrast.test.ts` (`SET_EXCEPTIONS`,
  `SEPARATION_EXCEPTIONS`) at the value it measures; nothing is skipped silently.

## What is still open

The founder's first ask stands: the screen is "too monochrome, which makes it hard to see
different parts of the screen". The answer may not be edges, so it has to come from inside
the content — the identity dots, the chart's marks (wave 2, the money chart on 21st #29474),
state chips (§7), the direction deltas, the primary action — and from neutral surface steps and
spacing between regions. It is shown to the founder with screenshots before it is rolled
out; this ADR becomes *accepted* on that answer, and `CLAUDE.md` rule 6 and ADR-0006 are
amended then.

## Consequences

- The workspace reads as four objects on a plane; the selected instrument's dot ties its
  card, its strip, its chart and its sheets together.
- `DataTable`'s selected-row rail changed class (`var(--primary)` → `var(--accent-ui)`), so
  the one pinned hash that renders a selection in
  `tests/unit/components/app/workspace-kit.test.ts` was re-pinned; the test proves that
  swapping the one value back reproduces the old hash byte for byte. The other three hashes
  are unchanged.
- The base print block now lists the `system` scope too: before, a reader with no theme stamp
  under an operating system set to dark printed dark inks (0-3-0 outranked 0-2-0).
- `DataTable`'s selected-row rail and the instrument card's foot rail are edges in
  `--accent-ui`; they are legal because the token is neutral, and the perimeter test keeps it
  so (superseded 24 Sep 2026: there are no rails, underlines or chip borders; the accent is a
  fill).
- §7 renamed `<StateChip>`'s tones (`ok | critical | accent | mut` → `progress | action | done
  | refused | neutral`, default `neutral`) so the compiler listed every call site; each was set
  from the per-site table, never carried over by find-and-replace. The `destructive` Badge
  variant no longer marks a state, and `density="full"` (the report and the PDF) is
  byte-for-byte unchanged, so the report goldens do not move.
- The B and C blocks are recoverable from this ADR's history only; their three B/C-only
  contrast tests were deleted with them rather than left passing over nothing, and a test now
  fails if a `[data-palette=` selector reappears in `app/globals.css`.

## Amendment — 24 Sep 2026: the accent is a fill

The founder banned underlines "in any place of design". The accent no longer paints any
edge: the card's foot rail, the tab underline, the row rail and the chip border are gone;
the current thing is `bg-accent-ui text-accent-ui-foreground`. `--accent-ui-soft` has no
caller and is kept only until the next round removes it with its contrast pins.
