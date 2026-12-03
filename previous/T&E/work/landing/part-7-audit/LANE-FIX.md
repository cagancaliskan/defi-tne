# Lane FIX · part 7 · the checker's two blockers (18 Oct 2026)

Repo: `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai`. Rollback copies are in `/Users/cagancaliskan/Desktop/T&E/work/landing/part-7-audit/before/`. They were taken with `rsync -R --ignore-existing` before the first edit, so the earliest copy of each file is kept. They are for rollback only and were never restored.

What I did not do: no typecheck, no build, no Playwright, no dev server, no git. I printed no `.env` value and touched no database. I started no server, watcher or background process.

## Blocker 1 · rank 13: the how frame's consent letter named the provider. Fixed.

| file | change |
|---|---|
| `components/landing/how-frames/consent.tsx` | `under={common(`provider.${c.provider}`)}` → `under={l('tiles.yourProvider')}`. The `common` getTranslations entry is dropped; seven namespaces are left. The header comment's FOCAL bullet now says the provider is named by its role ("Your provider", TR "Sağlayıcınız"), cites rank 13 and says it printed `common.provider.<code>` until then. The closing sentence no longer says "the provider" comes from the sample. |
| `tests/unit/landing/how-frames.test.ts` | Line 327 is re-pinned to `'Consent letterSeller→BuyerYour provider'`, and the test title now says "the provider by its role". The Turkish test asserts that the consent focal block ends with `Sağlayıcınız`. **New test:** "part 7 (the audit's rank 13)…". In EN and TR the focal block ends with `landing.tiles.yourProvider`, the sample's `common.provider.<code>` name is non-empty, and no screen (offer, buy, consent, paid) contains that name. The header contract line no longer lists "Azure AI Foundry" among the drawn facts. No assertion was loosened. |
| `e2e/journeys/landing.spec.ts` | **"(i) how is pinned" test, two new expects:** `[data-landing-how-screen="consent"] [data-landing-frame-focal]` contains `tiles.yourProvider`, and the frame does not contain `Azure AI Foundry`. Comment-only edits: the bento test's rank-13 comment, the `[data-landing-provider-role]` hook line, and the header's part 7 paragraph ("the consent tile, step three's letter and the who letter name the provider by its role"). |
| `docs/ui-rules.md` §5 part 7 | **Rank 13 bullet:** it now names the how frame (`how-frames/consent.tsx`, under "Consent letter") with the tile and the who letter, gives the TR word, and says no part of the page prints "Azure AI Foundry" (the how frame did until this lane). **Left open:** the instrument line "Azure provisioned throughput" also appears in the how frames' rows and the who letter, and the stale globals.css sentence is removed because it is fixed. **Tests:** names the how-frames pin. The older part 2b, 3 and 3b records that mention `common.provider.azure_foundry` are dated history and were left as written. |

Rank 13 is therefore done rather than partial: no landing component prints a provider's name. A grep of `components/landing` for "Azure AI Foundry" now finds only two history comments ("until then it printed …").

## Blocker 2 · stale comments. Fixed (comments and test titles only, no rule or logic changed).

| file | change |
|---|---|
| `app/globals.css` (the how block, ~l.992) | Lane B's edit is applied: "a 300svh track (part 7; 400svh before)" and "`data-landing-how-step` (0 … 3, from the step starts 0, .2, .4, .6 on `--p`: step four the long end)". The opening phrase `"How a transfer works" (components/landing/how-scene.tsx` is kept byte for byte, so how-scene.test.ts still slices the block. Also changed: "A row whose door has the focus opens too" → "A row that holds the focus (its title link, or step four's door) opens too", which is what `:focus-within` does since rank 10. The comment adds no `transition:`, `animation:`, `border:` etc., so the block's regex pins hold. |
| `app/globals.css` (`.landing-band-fade`, ~l.901) | "40 %" → "22 % of the band (42 % on a phone or a short band), plotTop in lib/landing/chart-geometry.ts". The old follow-on claim, "so today no candle reaches into the fade", is false at 22 % because the fade is the top 30 %. It now reads: on a wide, tall band the tops of the latest, highest candles at the right reach the fade's lower edge (22 % to 30 %); on a phone or a short band no candle reaches it. |
| `components/landing/hero-scene.tsx` (l.27-31) | "40 % … so no candle reaches above Request access" is replaced with the 22 % / 42 % wording (plotTop, THE BACKDROP). On a wide, tall stage the right-hand candles rise into the room beside the lower text. On a phone or a stage under 700 px tall the plot stays lower: under Request access at 390 × 844 and under the never line at 1000 × 540, which are the two cases chart-geometry.test.ts pins. I wrote no wider claim, given the checker's 768 × 540 estimate. |
| `components/landing/use-section-progress.ts` (l.21-25) | THE CURVE now uses the hero's square ease, `easeOutQuad`, 1 − (1 − p)². It would reach the starts .2, .4 and .6 at 11 %, 23 % and 37 % of the travel (1 − √0.8 = 0.1056, 1 − √0.6 = 0.2254, 1 − √0.4 = 0.3675). Step three would then end at 37 % and step four would take 63 % of the travel instead of 40 %. |
| `tests/unit/landing/chart-geometry.test.ts` (same staleness, not in the brief) | The header and the `priceY` describe title said "86 %..40 %". They now say "PLOT_BOTTOM..PLOT_TOP (86 %..22 %)", with "40 % in part 1g" kept in the header. The assertions already used the constants. |
| `tests/unit/landing/how-scene.test.ts` (same staleness, not in the brief) | Test title "(an ease-out would give step four three quarters of the track)" → "(the hero's square ease-out would give step four 63 % of the travel, not 40 %)". Assertions unchanged. |

The who-for.test.ts stale `Door` mention (lane B's note, l.308 of LANE-B.md) is already gone. `grep "Door. exactly"` finds nothing, so there was nothing to change.

## Commands (verbatim)

```
$ NODE_OPTIONS=--max-old-space-size=1536 npx vitest run tests/unit/landing/how-frames.test.ts   # after the edit
 Test Files  1 passed (1)
      Tests  61 passed (61)

$ NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/unit/auth tests/perimeter/landing-truth.test.ts
exit=0
(!) Your Vite config uses features that are unsupported by `configLoader: 'native'` …  (the existing vitest.config.ts notice)
 RUN  v5.0.0 /Users/cagancaliskan/Desktop/T&E/exchangeof-ai
 Test Files  40 passed (40)
      Tests  757 passed (757)
   Start at  23:59:37
   Duration  2.81s (import 46%, tests 27%, transform 26%, worker 1%)
   (11 JSON "warn" log lines from tests/unit/auth's mocked failures elided)

$ pnpm lint:copy
  lint:copy: clean — 1496 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending
lint:copy exit=0
$ pnpm lint:fmt
  lint:fmt: clean — 1451 files
lint:fmt exit=0

$ npx eslint components/landing/how-frames/consent.tsx components/landing/hero-scene.tsx components/landing/use-section-progress.ts tests/unit/landing/how-frames.test.ts tests/unit/landing/how-scene.test.ts tests/unit/landing/chart-geometry.test.ts
eslint touched exit=0
$ npx eslint --no-ignore e2e/journeys/landing.spec.ts
eslint --no-ignore landing.spec exit=0

$ node <ts.transpileModule on e2e/journeys/landing.spec.ts>   # syntax only, not a typecheck
e2e/journeys/landing.spec.ts diagnostics: 0 emitted bytes: 127793
tests: 43 duplicate titles: 0

$ grep (stale phrases: "40 % of the band", "pinned in a 400svh", "the quarters of", "hero's cubic", "26 % of the track") over the touched files
stale grep exit=1 (1 = none)
```

Note on the counts: the checker's "46 files, 822 passed, 1 skipped" was a wider set that included extra perimeter files. The command the brief names runs 40 files and 757 tests, all passing.

## Rules held

- **Buttons and doors:** one filled button (the hero's), two `request-access-outline` doors and one chart, all unchanged. The new under-line is the existing `Focal` `under` span (`text-headline text-muted-foreground`): no new class, fill, edge or underline.
- **Digits and prose:** no digit in JSX prose. "Your provider" is 2 words, the same key the tile and the who letter use. The how section's running prose is unchanged (the frame is aria-hidden and is not prose).
- **Copy and JSON:** no `motion` import and no icon library. No message JSON was edited (`tiles.yourProvider` already exists in EN and TR).
- **21st.dev:** this lane draws no new UI (one prop swap and comments), so no catalog search was run.

## Left (unchanged by this lane)

- The founder's line is still pending on ranks 2, 7 and 15 (item 15: the act has two names, the how frame's "Sign" and the who letter's "Consent").
- Rank 14's first half (the skeleton check on `next start`, and its own route group) belongs to the orchestrator.
- Lane B's `:focus-within` residual and lane A's scroll-tree ticket clip at 700 px tall and above are still open.
- Every new e2e expect, these two included, is unrun.

## Machine state

I started nothing. Ports listening at the end: ControlCenter :7000, rapportd, the Figma agent :44950 and the Docker Postgres :5432. None are mine. The :3000 dev server named in the brief was not listening when I checked, and I left that alone.
