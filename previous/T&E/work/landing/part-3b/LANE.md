# Lane L3B-WHO — landing part 3b, "Who it is for" redesigned (17 Oct 2026)

Founder (17 Oct 2026, verbatim): "good but different kind of users cannot be easily visibly seperated, they must be, maybe with another animation or sth else. also "call to action" buttons are hard to notice. this part needs to be improvised visually, and it must be easier to understand and not repeating itself on each part".

Rollback: work/landing/part-3b/before/ holds who-for.tsx, who-frames/*.tsx, how-frames/parts.tsx, app/globals.css, e2e/journeys/landing.spec.ts, the two who unit tests and docs/ui-rules.md, copied before any edit. Nothing was restored.

## Files changed

- `components/landing/who-for.tsx`: redesigned with three compositions.
  - people: words left, the phone right (`1fr` / `1.15fr`, items-center).
  - teams: the words are a band above (name and line left, door at the band's right end), with the desk full width below.
  - providers: mirrored. The letter is left (its root is `md:order-first`) and the words are right; the words stay first in reading order.
  - Below md every row is words, then shape. Rows are `gap-20 md:gap-28` apart.
  - Each row carries `data-landing-who-anim`: choose, path or sign.
  - The doors are the stock `<Button asChild variant="outline" size="lg" className="h-11 w-fit rounded-lg px-4">`, exactly how-scene's Door with no arrow. They sit at `mt-2` under the words, or at the end of the teams band.
    - people: locale Link to signup.
    - teams: plain `<a href="#how">`.
    - providers: locale Link to forProviders.
    - hrefs and `data-landing-link` are unchanged, and none carries `data-landing-cta`.
  - The noscript rule now also paints the chosen fill and shows the path lines and the act.
  - New export: `WHO_ANIM`. `WhoScreen`, `PANEL`, `BAR` and the InlineLink import are gone.
- `components/landing/who-frames/people.tsx`: THE PHONE, 20 elements.
  - The shell is a fill: `bg-foreground p-2.5 rounded-[2.25rem] w-[300px] md:w-[320px]`, centred.
  - The screen is `@container bg-background rounded-[1.75rem] min-h-[560px] md:min-h-[600px]`.
  - Contents: the bar (Request access / Sample), the question at `PHONE_FOCAL_SIZE`, and two chooser rows with "Just me" on `bg-primary`.
  - The Email field is a label, an empty `bg-muted` box and the hint.
  - The full-width press is docked at the foot as a `.landing-rise` with `--enter-delay:900ms`.
- `components/landing/who-frames/teams.tsx`: THE DESK, 61 elements.
  - `rounded-xl bg-muted p-5 md:p-6 lg:p-8 min-h-[24rem]`, with the bar "Market" / Sample.
  - BOARD, left: "Asks and agreed prices", then "Azure provisioned throughput · per PTU-month" once, then the four `sampleQuotes()` rows. Each row is Units, the state as a muted word, and Amount pushed right, with divide-y between rows.
  - "Your transfers", right: the instrument, the ticket row (100 PTU-month, $118.00), then `<Progress stagger>`.
  - The "Status" focal is gone, so the state is said once in this block.
- `components/landing/who-frames/providers.tsx`: THE LETTER, 29 elements.
  - The desk is `rounded-xl bg-muted p-6 md:p-10`. The sheet is `bg-card rounded-lg max-w-[520px] p-7 md:p-9`, with no shadow or ring.
  - Contents: the bar (Consent requests / Sample) and "Consent letter" at text-title medium, with Azure AI Foundry under it at headline muted.
  - Then a "Seller → Buyer" line, Facts for Instrument and Units, and the perTransaction sentence (body muted, aria-hidden).
  - The act is Consent → Provider approved.
- `components/landing/how-frames/parts.tsx`: two optional props, both off by default. The how markup is unchanged and how-frames.test is green.
  - `<FakeButton block>` gives `w-full` instead of `w-fit`.
  - `<Progress stagger>` sets `--i` on each li.
- `app/globals.css`:
  - New `@keyframes landing-press` (scale 1 → 0.96 → 1), next to landing-enter.
  - Seven `data-landing-who-anim` rules inside the first no-preference block, after the `.landing-rise` rules:
    - choose: a transition of 320ms after a 600ms delay, with the unlit state transparent and in foreground ink.
    - path: opacity 0 until lit, then `landing-enter` 0.45s at `calc(500ms + var(--i,0) * 260ms)`.
    - sign: `landing-press` 0.35s at 700ms. The act's non-first children are at opacity 0 until lit, then `landing-enter` 0.45s at 950ms.
- `e2e/journeys/landing.spec.ts`:
  - The header and DOM contract are updated.
  - (f) now uses `const BUTTONS: Record<string, number> = { who: 3 }` (default 1), with the founder comment, as `toBeLessThanOrEqual(BUTTONS[r.name] ?? 1)`.
  - The '(i) "who"' test is rewritten: shapes phone/desk/letter, three outline doors (44 px, hrefs, no cta, the page still at 2 request-access-outline), places (phone right, desk below at full width, letter left; all below at 390), unlit states, end states within 2.5 s, and under reduce 8 `.landing-rise` parts plus the chosen fill and path/act at once.
  - NOT RUN.
- `tests/unit/landing/who-frames.test.ts`: rewritten, 46 tests.
- `tests/unit/landing/who-for.test.ts`: rewritten, 27 tests.
- `docs/ui-rules.md`: the §5 table row is updated ("redesigned 17 Oct 2026, part 3b records") and so is the Stage 10 mention. New "### Round 4 · landing part 3b records (17 Oct 2026, lane L3B-WHO; …)" sits right after the part 3 records, before "## 6 · Type".

No message key was added in either locale, so `pnpm merge-messages` was not needed.

## Commands run (results verbatim)

- `NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing`
  `Test Files  7 passed (7)` / `Tests  286 passed (286)`
- `npx vitest run tests/perimeter/landing-truth.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts tests/unit/messages` (run with NODE_OPTIONS=--max-old-space-size=2048)
  `Test Files  18 passed (18)` / `Tests  225 passed | 1 skipped (226)`
- `pnpm lint:copy`
  `lint:copy: clean — 1501 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending`
- `pnpm lint:fmt`
  `lint:fmt: clean — 1456 files`
- `npx eslint` on the seven changed source and test files: no output (clean).
- `npx eslint --no-ignore e2e/journeys/landing.spec.ts`: no output (clean).
- Catalog: ToolSearch `select:mcp__plugin_21st_21st__search`, then ONE `mcp__plugin_21st_21st__search` for "phone device mockup frame showing an app screen, and a paper document letter sheet" (components, limit 12).
  - Results: #23322, #6474, #29339, #23323, #20020, #36599, #1542, #24478, #31173, #36593, #1111, #1540. No letter sheet came back.
  - These are SVG or image screenshot frames, status bars, carousels, line drawings or motion of their own. Nothing fits; the record is in §5 part 3b.

Not run, per the rules: typecheck, `pnpm build`, Playwright (the rewritten e2e test is unexecuted), the full vitest suite, and the dev server. I did not open the page on the running :3000 server, so the redesign is not yet seen in a browser. No process was started and nothing of mine is listening.

## Deviations from the brief, and why

1. **Letter fields**: Seller and Buyer are not two label/value Facts rows.
   - The sample names no company, so the rows would read "Seller Seller" / "Buyer Buyer".
   - Instead, the two field words (`provider.consents.documents.field.{seller,buyer}`) form one "Seller → Buyer" line under the title. Facts holds Instrument and Units, so all four field keys are still used. This follows rule 2.
2. **Board title** is `landing.tiles.quotes.title` ("Asks and agreed prices"), the hero quote board's key, not a market-common "Offers"/"Open" key. Two of the four quotes are agreed prices, so "Offers" would be untrue. The instrument and "per PTU-month" are said once under the title, as quotes.tsx does, not on every row.
3. **Email field** has an empty `bg-muted` box between the label and the hint. This is how the product's Field draws it (label, input, hint), and it makes the phone read as a form. There is no address in it.
4. **Chooser hints** are at `text-footnote`, the product's KindRow size, which suits the 280 px screen. Names are `text-body` medium. The press wrapper (`data-landing-phone-press`) carries `.landing-rise` and the 900 ms delay, so FakeButton gets only the `block` prop.
5. **Board rows are flat.** Units, the state word and Amount (`ml-auto`) sit with no wrapper span, and `[&>ol]:mt-6` replaces a wrapper div around the path. The first draft was 66 elements; this brings the desk to 61, under its 64 cap.
6. **The desk's last board row is the team's own transfer** (100 PTU-month · Waiting for provider · $118.00). So "Waiting for provider" appears on the board and at the path's end. The big "Status" focal the founder saw twice is gone.
7. **"Sample" sits inside the letter's sheet bar**, as the brief says; the desk around the sheet holds only the sheet.
8. **Named deviations recorded in §5**: `PHONE_FOCAL_SIZE = clamp(1.5rem, 1rem + 2.2cqi, 1.75rem)`, the landing's third inline clamp and the phone's one inline size; and the device radii `rounded-[2.25rem]` / `rounded-[1.75rem]`, outside the five radius tiers.

## For the founder's line / not done

- The page has not been seen in a browser by this lane, and the e2e test has not been run. The orchestrator runs typecheck and the captures.
- Dark mode is untested in a browser:
  - The phone becomes a light shell with a dark screen, as accepted in the brief.
  - The letter's card-on-muted becomes a darker sheet on a lighter desk.
- The outline door is the stock Button, so its label is the catalog's `text-sm`, as in how-scene and the closing. If the founder wants the doors louder still, the next step is a size or label change he must approve, because the page keeps ONE filled button.
