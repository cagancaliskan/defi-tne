# LANE-NEVER (L4-NEVER) — "What we never do", rebuilt as the page's second dark island

Repo: /Users/cagancaliskan/Desktop/T&E/exchangeof-ai. Page order (after L4-BAND): hero → how → who → never → questions → closing.

## Rollback copies: read this first

L4-BAND had already put pre-part-4 copies of `app/[locale]/page.tsx`, `app/globals.css`, `docs/ui-rules.md` and `e2e/journeys/landing.spec.ts` in `work/landing/part-4/before/`. Overwriting them would have destroyed the band lane's rollback, so:
- `work/landing/part-4/before/`: `rsync -R --ignore-existing`. It still holds the page as it was **before part 4** for every file, and now also has `components/landing/never-band.tsx` and `components/landing/lit-letters.tsx`, which part 4 had not touched before this lane.
- `work/landing/part-4/before-never/`: `rsync -R` of all six files as they were **right before this lane** (after L4-BAND): never-band.tsx, lit-letters.tsx, globals.css, page.tsx, landing.spec.ts, ui-rules.md. Use this folder to roll back this lane alone.
Nothing was restored. `tests/unit/landing/never-band.test.ts` is new, so it has no copy.

## Files changed or added

- **components/landing/never-band.tsx**, rewritten. `NeverBand({ locale })`, a server component.
  - The section: `<section id="never" data-landing-section="never" aria-labelledby="landing-never" data-theme="dark" className="mt-24 w-full md:mt-32" style={ISLAND}>`.
    - `ISLAND` is `{ backgroundColor: 'var(--landing-stage-0)', color: 'var(--landing-stage-1)' }`. It is the same object as how-scene.tsx's `GROUND`. The how island paints its ground with an inline style, not classes, and `GROUND` lives in a client module, so it is written again here with a comment naming the source. A unit test checks that both sources hold the same literal.
    - No ellipse, no clip-path.
  - `<noscript>` rule: `[data-landing-section=never] .landing-lit>span>span,[data-landing-section=never] .landing-rise{opacity:1!important;animation:none!important}`.
  - ONE `<LitOnView data-landing-never-lit="" className="mx-auto w-full max-w-7xl px-6 py-28 md:py-36">` holds:
    - the h2: `<LitLetters as="h2" id="landing-never" trigger="view" size={neverTitleSize(title)} className="m-0 mb-12 md:mb-16">`;
    - `<ul role="list" className="m-0 flex list-none flex-col gap-6 p-0 md:gap-8">` with four `<li data-landing-never-line=money|keys|consent|price>`. Each holds `<LitLetters as="p" trigger="view" size={NEVER_LINE_SIZE} lineHeight={1.15} offsetMs={0|350|700|1050} className="m-0 max-w-[26ch] font-medium">`;
    - the door: `<div data-landing-never-door="" className="landing-rise mt-12" style={{'--enter-delay':'1300ms'}}>` around `<Button asChild variant="outline" size="lg" className="h-11 w-fit rounded-lg px-4"><Link href={`${routes.method}#fees`} data-landing-link="fees">`.
  - Exports: `NEVER_LINE_SIZE`, `neverTitleSize`, `NEVER_LINES`, `NEVER_DOOR_DELAY_MS`.
- **components/landing/lit-letters.tsx**:
  - `as` now accepts `'p'`.
  - New `lineHeight?: number` (default 1.04).
  - New `offsetMs?: number`, written once on the root as `--lit-offset: <n>ms`, only when it is given.
  - Header comment extended ("A LITANY").
  - With neither new prop the markup is byte-identical. The hero and how tests are unchanged and green, and the new test pins the h1 and h2 output with no `--lit-offset` and `line-height:1.04`.
- **app/globals.css**:
  - The letter rule's delay is now `animation-delay: calc(var(--lit-offset, 0ms) + var(--lit-delay));`. It was `var(--lit-delay)`. Unset, the offset is 0 ms, so the hero and how are unchanged.
  - Two never rules in the FIRST `prefers-reduced-motion: no-preference` block, after the who rules (who-for.test's "nowhere else" check reads that block): `[data-landing-section="never"] [data-landing-never-lit]:not([data-lit]) .landing-rise { opacity: 0; }` and `…[data-lit] .landing-rise { animation: landing-enter 0.6s cubic-bezier(.2, .7, .2, 1) both; animation-delay: var(--enter-delay, 0ms); }`.
  - Comments updated.
- **app/[locale]/page.tsx**: `<NeverBand locale={lang} />`. The header comment's never line now reads "what we never do — the second dark island — the four promises lit line by line, one outline door (part 4, 17 Oct 2026) — components/landing/never-band.tsx".
- **tests/unit/landing/never-band.test.ts**, NEW, 22 tests, EN and TR. It covers:
  - the section's exact opening tag: `data-theme="dark"`, the stage ground, one stamp, no ellipse, clip-path, `bg-foreground` or `text-background`;
  - the same ISLAND/GROUND source literal, and the exact noscript rule;
  - one LitOnView holding the h2, the four lines and the door;
  - the h2: its id, exact tag and size, its sr-only name, `.landing-lit[data-lit-on=view]`, one span a letter and no offset. `neverTitleSize === howTitleSize` in both locales;
  - the four lines in order: offsets [0,350,700,1050], each line's exact `<p>` tag (size, line-height 1.15, `--lit-offset`, `font-medium`, no `font-light`), the sentence word for word as the accessible name, and one span a letter;
  - `NEVER_LINE_SIZE === WHO_NAME_SIZE`;
  - the door: one anchor, outline, lg, href `${routes.method}#fees` ending `/method#fees`, `data-landing-link="fees"`, no `data-landing-cta`, h-11 w-fit rounded-lg px-4, and the wrapper with `--enter-delay:1300ms` placed after the lines;
  - the budgets: prose is exactly the four sentences, 29 EN words (≤ 30); one `data-slot="button"`, no filled variant, no other control, chip, chart, svg or img; no stray digit; no edge class outside the stock Button;
  - TR text;
  - `<LitLetters>` without the new props gives the unchanged h1 and h2. With them: `--lit-offset:0ms`, `line-height:1.15`, `<p>`, the offset written once;
  - the CSS: the calc delay inside the motion block and the old delay gone; the never rise rules inside the motion block and nowhere else.
  No `tests/unit/landing/lit-letters.test.*` existed, so the LitLetters prop cases live in this file.
- **e2e/journeys/landing.spec.ts**:
  - NEW test, in the signed-out describe after the who test (NOT run): '(i) "never": the second dark island — four promises light line by line when reached, one outline door; solid at once under reduced motion'. It checks:
    - the never section follows the who section, `id="never"`, `data-theme="dark"`, the same computed ground as the how section, and no element in it with a clip-path;
    - the h2's accessible name;
    - four `[data-landing-never-line]` in order, each with one `p`, one `.landing-lit[data-lit-on=view]` and its sr-only sentence;
    - unlit below the fold: every letter at opacity 0 and the door at 0;
    - scrolled so the section's top is at 60 % of the viewport (above the 65 % line): `data-lit` within 1.5 s. Each line's earliest letter `animation-delay` is [0, 350, 700, 1050] ms (proof of line by line), every letter reaches opacity 1, and the door reaches opacity 1 within 3 s;
    - one control in the section; the door is outline, href `/<locale>/method#fees`, has its text, no `data-landing-cta`, and is ≥ 44 px tall; the page still has two request-access doors;
    - then `emulateMedia({ reducedMotion: 'reduce' })` and a reload: every letter of the h2 and the four lines, plus the door (count from the messages + 1), is at opacity 1 with `animationName` `none`.
  - The header's DOM contract gains `[data-landing-never-line=…]`. The `.landing-lit` line now names the h2s and the lines too. "What is held (i)" gains part 4.
- **docs/ui-rules.md §5**:
  - A new table row: landing "What we never do" → hand-written `<NeverBand>`.
  - The part 4 records heading becomes "(17 Oct 2026, lanes L4-BAND and L4-NEVER; the prices band retired, "What we never do" rebuilt)".
  - New "Lane L4-NEVER" bullets: what it is (the second dark island, ISLAND = GROUND), the ellipse retired, the h2 at `neverTitleSize`, the litany with its offsets, the named deviation `NEVER_LINE_SIZE` (equal to WHO_NAME_SIZE), the three `<LitLetters>` additions and the CSS calc, the outline door and its wrapper, the entrance, reduced motion and noscript, the budgets, the spec, and the catalog search.

## Checks of the spec's other rules (read, not run)

- **(f)** The never section has 1 button (the `BUTTONS` default) and no chip. Prose is **29** EN words, not 28 as the brief says. (f) counts each line's sr-only copy (1 × 1 px, so it passes `visible`), and the four sentences are 5 + 10 + 7 + 7 words. The old band had the same 29, and 29 ≤ 30 holds.
- **(h)** Unchanged and holding. The sentences are word for word. `credits` is still said only inside `[data-landing-section="never"]`, which the lenient read excludes. The letter spans are separate text nodes joined with spaces, so no banned word can form from them.
- **(g)** `main a[data-landing-link="fees"]` still has href `/<locale>/method#fees`.

## Catalog search (recorded in docs/ui-rules.md)

The search was `mcp__plugin_21st_21st__search`, "manifesto statements section large typography trust principles list", components, limit 12. It returned:
- #35508 Giant Wordmark Footer
- #36082 Testimonials Section with Logo Marquee
- #4582 Minimalist Hero (a yellow circle and a photo)
- #9637 Editorial Testimonial
- #6268 and #6286 uilayout testimonial
- #37262 Typography (a second type scale)
- #26568 Vertical Testimonials Marquee
- #26705 Worth Keeping CTA
- #26889 Minimal Logo Kicker Strip
- #18931 Testimonials Five
- #38220 Newsletter Signup Section

Each is a testimonial, marquee, footer or form, with bordered cards, icons, portraits, a hue or its own motion. Nothing fits, so the section is hand-written from house pieces.

## Deviations from the brief, and why

1. **Line height is a prop, not `leading-[1.15]`.** `<LitLetters>` writes `lineHeight: 1.04` inline, so a class cannot win. I added `lineHeight?: number` (default 1.04, output unchanged when absent) and pass 1.15.
2. **The door's rise and `mt-12` are on a wrapper div** (`data-landing-never-door`), not on the Button. The Button's classes are exactly how-scene's Door minus its `mt-3`. With `.landing-rise` on the Button itself, the animation's `both` fill would hold `translate: 0 0` and cancel the Button's `active:translate-y-px` press.
3. **The section has `mt-24 md:mt-32`.** This is page-ground air above the dark edge (the old band had `mt-32`), because the who section ends at `pb-8`. Without it the providers' letter would sit 32 px above the island. The brief's className was `ISLAND …`, and this is the only addition.
4. **The island is an inline style object, not a class string.** That is what how-scene actually uses (`GROUND`).
5. **`<ul role="list">`, not `<ol>`.** The promises are not ordered steps; the who section uses the same form.
6. **Backups were split** (see the top of this file).
7. **EN prose is 29 words, not 28** (see (f) above).
8. **No message key changed**, so `pnpm merge-messages` was not run.

## Commands and verbatim results

`NODE_OPTIONS=--max-old-space-size=2048 npx vitest run tests/unit/landing tests/unit/messages tests/perimeter/landing-truth.test.ts tests/perimeter/boxes-and-charts.test.ts tests/perimeter/egress.test.ts tests/perimeter/no-coloured-edges.test.ts tests/perimeter/no-underlines.test.ts tests/perimeter/house-style.test.ts tests/perimeter/quiet-pass.test.ts`

     Test Files  29 passed (29)
          Tests  549 passed | 1 skipped (550)
       Duration  4.14s

L4-BAND's run was 28 files and 527 + 1 skipped. The difference is the new file's 22 tests.

The new file alone: `Test Files 1 passed (1)`, `Tests 22 passed (22)`. Its first run failed two of my own expectations: React leaves `<style>` text unescaped, and LitOnView puts `class` before `data-*`. Only the test was corrected.

- `pnpm lint:copy` → `lint:copy: clean — 1497 files, 75 strings, 5 patterns, 31 allowlist rows, TR denylist pending`
- `pnpm lint:fmt` → `lint:fmt: clean — 1452 files`
- `npx eslint components/landing/never-band.tsx components/landing/lit-letters.tsx 'app/[locale]/page.tsx' tests/unit/landing/never-band.test.ts` → exit 0, no output
- `npx eslint --no-ignore e2e/journeys/landing.spec.ts` → exit 0, no output
- Syntax check (`typescript.transpileModule`, reportDiagnostics) on landing.spec.ts, never-band.test.ts, never-band.tsx, lit-letters.tsx and page.tsx → `diagnostics: 0` each.

NOT run, per the standing rules: typecheck, `pnpm build`, Playwright, the full vitest suite. For the orchestrator's typecheck, the only typed spots I see:
- lit-letters.tsx builds its style as `{ fontSize, lineHeight, ...(offsetMs === undefined ? {} : { '--lit-offset': … }) } as CSSProperties`, the house's `as CSSProperties` idiom;
- never-band.tsx's `l(`neverDo.${key}`)` takes `key` from the `as const` `NEVER_LINES`.

## Processes

I started no server, watcher or background process. `lsof -nP -iTCP -sTCP:LISTEN` at the end showed: ControlCenter :7000, rapportd :61974, figma agent :44950, docker (postgres) :5432, node :3000 (the orchestrator's dev server, untouched).
