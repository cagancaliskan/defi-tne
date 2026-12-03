# Light vs dark — the landing, 18 Oct 2026

The founder: "test the light one for me and be sure the design is same with dark one".

**Method.** `work/landing/audit-type/type-audit.ts` run in both themes (the `te-theme` cookie + `colorScheme`) at 1728 × 975, 1440 × 900, 1000 × 540 and 390 × 844: a screenshot per section state (the hero at its start and its end, the how track at its four steps, who, closing, footer, header) and a dump of every visible text element's computed size, leading, weight and box, plus every shape's box (tiles, screens, frames, the chart, the lockup, the doors). The two dumps are diffed element by element (the n-th occurrence of a word to the n-th), tolerance 1 px.

**Result.** 1282 text elements and 94 shape boxes compared across 4 sizes × 10 states: **0 geometry mismatches.** Light and dark are the same design; only the palette changes.

**What changes in light, by design (ADR-0010 / the 14 Oct decisions):** the header, the "Who it is for" section and the footer go white with dark ink; the sign-up phone becomes a black shell with a white screen, the chosen answer a black fill, the desk and the letter light sheets; the doors the light secondary fill. The hero stage, the bento, the "How a transfer works" track and the closing are pinned dark in both themes (one dark island each, `data-theme="dark"` on the section).

**How a visitor gets light:** a stranger with no cookie follows the operating system (`app/[locale]/layout.tsx`: no session cookie → `system`); a signed-in person's saved choice (light · dark · system) applies to the landing too. There is no toggle on the landing (part 1: the header is the mark, three anchors and Sign in).

Files: `dark/` and `light/` (PNGs + JSON per size), `light/1440x900-who-{teams,providers}-row.png`, `light/1440x900-header-row.png`.
