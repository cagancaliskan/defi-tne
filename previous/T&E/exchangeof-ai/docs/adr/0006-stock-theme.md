# ADR-0006 — the theme is shadcn's stock neutral, not ours

**19 September 2026 · founder decision · supersedes ADR-0004's palette half and CLAUDE.md
rule 6 as it stood.**

## Decision

`app/tokens.css` is deleted and `app/globals.css` carries shadcn's stock `neutral` base
colour, light and dark, exactly as `shadcn init` writes it for Tailwind v4 — the values read
from shadcn's own registry, not remembered. There is no brand hue, no blue surface and no
alias for an old token name: `--color-fg`, `--edge`, `--surf-hover` and the rest are gone
rather than renamed, so nothing can quietly keep painting the old palette through a new
name. The single exception is `--signal`, the amber that means `sourceKind === 'transacted'`
and nothing else (ADR-07); delta green and red are not in the theme at all and come from
`components/ui/badge-delta.tsx` as shipped. `scripts/debrand-ui.ts`, which rewrote every
installed component's radius, accent and surface classes into the house palette after every
`shadcn add`, is deleted, and `lint:tokens` is reduced to "no hex literal in `app/**`" — it
does not read `components/ui/**`, because a gate that failed the build over a catalog
component's `#fff` would force exactly the restyling this decision forbids.

## Why

The palette it replaces was careful: a measured structural blue, a cool-tinted dark ground,
green for settled, red for failed, a three-tier grey, a colour-mix edge system, all of it
contrast-tested. It was also *ours*, and that was the fault. The founder chose the product's
look from a shelf of 21st.dev components, and every one of them arrived and was immediately
repainted — by an `@theme inline` block that pointed shadcn's whole vocabulary at our
tokens, and by a script that rewrote the classes the author wrote. The result was a house
style nobody had chosen twice over, wearing other people's layouts. Taking the stock theme
is what makes "install it unmodified" mean anything.

## Cost, stated

Two informational colours are given up. Green no longer means verified and red no longer
means failed as *palette*: a state is a filled shadcn `Badge` variant now (`secondary` for
settled, `destructive` for refused), which carries the same information through a component
rather than through a hue we invented. And stock neutral has two pairs that miss AA —
`--muted-foreground` and `--destructive` on `--muted`, in light, at 4.34:1 and 4.37:1. They
are measured and pinned in `tests/unit/lib/contrast.test.ts` rather than rounded up, and the
rule they justify is that muted text does not go on a muted surface in light. `--signal`
clears 4.5:1 on every surface in every palette, because it is the one colour here we chose.

## Amendment, 22 Sep 2026 — direction may carry colour (ADR-0008)

The sentence above that says "delta green and red are not in the theme at all and come from
`components/ui/badge-delta.tsx` as shipped" is superseded. It was also not true when it was
written: that file painted `increase` in plain `--foreground` and `decrease` in
`--destructive`, so there was no green in the product and a falling number wore the colour of
a refused action. The founder's decision 4 of 22 Sep adds `--up` / `--down` / `--flat` to the
theme, in every palette and the print block, meaning direction and nothing else; badge-delta
is repointed to them and the edit is recorded on `docs/ui-rules.md` §5. `--signal` is still
the only colour that means provenance, and the "one exception" above is now two families of
truth claim. `lint:tokens` is no longer only "no hex literal in `app/**`": it reads
`components/{app,charts,figure}` too and bans Tailwind palette hue classes there. Everything
else in this decision stands. See ADR-0008.

**Cost, restated 23 Sep 2026 (ADR-0010, proposed):** beyond the truth colours the stock neutral
now carries two more hued meanings — which provider (the identity dot) and a state's group
(ADR-0010 §7: in progress, needs you, done, refused, painted as the chip's own fill and ink,
which replaces "`secondary` for settled, `destructive` for refused" above) — and the chrome
stays neutral.
