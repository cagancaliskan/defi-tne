# Lane B (opus) — part 7 audit · the how section

Items: #2 the shorter track with step four as the long end · #10 the step links and the focus jump · #1 the shared door · #15 and #5 (how part), the lines and the letter's press re-pinned.
Backups: `work/landing/part-7-audit/before/`. My nine files were already there and byte-identical to the pre-lane state (checked with `cmp`). Nothing was restored.

## Files changed

| file | changed lines (diff vs before/) |
|---|---|
| components/landing/how-scene.tsx | 111 |
| components/landing/use-section-progress.ts | 110 |
| components/landing/how-steps.ts | 9 |
| components/landing/how-frames/offer.tsx | 4 (comment only) |
| components/landing/how-frames/buy.tsx | 3 (comment only) |
| components/landing/how-frames/consent.tsx | 10 (comment only) |
| components/landing/how-frames/paid.tsx | 3 (comment only) |
| tests/unit/landing/how-scene.test.ts | 174 |
| tests/unit/landing/how-frames.test.ts | 45 |

I did not touch parts.tsx, door.tsx, the JSON files, globals.css, the spec or the docs.

## What each item became

### #2 · the track is 300svh, and step four gets the long end
- The section is `landing-how relative h-[300svh] w-full`. The stage is still `sticky top-0 h-svh`, so the travel is 200svh.
- `HOW_STARTS = [0, 0.2, 0.4, 0.6]` lives in `components/landing/how-steps.ts`, a plain module.
  - `stepAt(e, starts)` returns the last step whose start `e` has reached. It returns 0 for negative or NaN input and holds the last step past 1.
  - `evenStarts(n)` gives the old equal shares (`evenStarts(4)` = 0, .25, .5, .75).
- `--p` stays linear and reversible. The hook's unused `ease` option is gone, so `--p` is always the share of the travel (see Deviations).
- Arithmetic:
  - **1440 × 900:** the track's top is 1710 (the hero's 190svh). The track is 2700 px (was 3600) and the travel 1800 (was 2700).
    - Steps by scrollY: one 1710–2070, two 2070–2430, three 2430–2790, four 2790–3510. That is 360 / 360 / 360 / 720 px; each step had 675 px before.
    - **Step four's door opens at 1710 + 0.6 × 1800 = 2790. It used to open at 1710 + 0.75 × 2700 = 3735, so it now opens 945 px (1.05 screens) earlier.**
    - The how section is 3.0 screens (was 4.0), so the page is 900 px shorter.
  - **1440 × 810 (the e2e viewport):** top 1539, travel 1620. The door opens at 1539 + 972 = 2511 (was 1539 + 0.75 × 2430 = 3361.5).
  - **1000 × 540:** this gets the static tree (TALL is 560 px), and its layout is unchanged. The audit's caveat stands: rank 2 does not reach the static trees.
- The step thresholds now agree everywhere. In `use-section-progress.ts` they are HOW_STARTS / `stepAt`. In the how-scene header comment they are "from 0, .2, .4, .6 to the end". The unit tests pin both. The globals.css comment still says "400svh" and "quarters"; the edit is below for lane E / lane A.

### #10 · the step links and the jump (pinned tree only)
- **Links.** Each row's h3 now holds a plain anchor: `<a href="#how-step-<key>" data-landing-step-link="<key>">title</a>`.
  - The anchor has no class, so it inherits the title's ink and weight. There is no underline, no arrow and no hover fill, and the house focus ring applies.
  - The counter stays on the h3's `::before`, so the h3's classes are unchanged and nothing visual changes.
  - These are links, not buttons: no `data-slot`. The (f) button count and the hero's five-control cap are unaffected.
- **Marks.** Each step has one `<span id="how-step-<key>" data-landing-how-mark="<key>" aria-hidden="true" inert class="absolute inset-x-0 h-0">`.
  - They sit directly on the section, before the stage. Each is at `top: calc((100% - 100svh) * m)`, with `m = stepMiddles(HOW_STARTS)` = .1, .3, .5, .8 of the travel.
  - At 900 tall that is 180, 540, 900 and 1440 px below the track's top, so scrollY 1890 / 2250 / 2610 / 3150.
  - Without JavaScript, the noscript rule adds `.landing-how [data-landing-how-mark]{top:0!important}`, so a link lands on the section's top.
  - A deep link such as `/en#how-step-consent` lands on its mark.
- **The jump.** `useSectionProgress` now returns `toStep(i)`.
  - It measures the track afresh and calls `window.scrollTo({ top, behavior: 'instant' })` to the step's middle.
  - It does nothing when the stage is already pinned on that step (0 ≤ raw progress ≤ 1 and the step is i), and nothing while the hook is inactive (the static tree). This logic is the pure `jumpFor`.
  - Step four's jump is `top + travel × 0.8`, exactly as the brief asks.
- **Where the jump is called.**
  - (a) Each pinned row's `onFocus` (focusin). Focus on the title link or on step four's door jumps to that row's step, whether by Tab or Shift+Tab.
  - (b) A plain click or Enter on a title link calls `preventDefault` and then the same jump. A modified click (new tab and so on) stays with the browser.
  - (c) A pointer `mousedown` on a title link calls `preventDefault`, so a mouse press takes no focus.
- **Static tree** (phones, reduced motion, windows under 560 px tall): plain h3s, no marks, no jump.

### #1 · the shared door
- Step four's door is `<Door className="mt-3"><Link href={ctaHref} data-landing-cta="request-access-outline">…</Link></Door>`, imported from `@/components/landing/door`.
- The classes are `landing-door h-11 w-fit rounded-lg px-4 mt-3` on the stock `secondary` Button. The size is the same as before.
- On the lit row, the `.landing-how .landing-door` rule paints it on the stage ground.
- The local `Door` and the `Button` import are removed from how-scene.tsx.

### #15 and #5 (how part) · re-pinned
- The step lines are pinned verbatim in EN and TR in how-frames.test.ts:
  - "Pick the commitment and set your price."
  - "The buyer pays on one screen."
  - "We send the AI provider a letter to sign."
  - "A licensed payment firm pays the seller."
- In how-scene.test.ts the section's EN prose is held to ≤ 30 words. It counts 7 + 6 + 9 + 7 = **29**.
- The letter's press: `how.frames.consent.button` is "Sign" (TR "İmzala"). It is pinned as a key and in the rendered screen: `Sign→Provider approved` and `İmzala→Sağlayıcı onayladı`. consent.tsx already read that key, so only its comment changed.
- The drawn press is pinned at `bg-[color-mix(in_oklch,var(--foreground)_8%,transparent)]` and `text-foreground`, never `bg-primary` or `text-primary`. That pin follows the pre-work in parts.tsx.
- The frame files' header comments now quote the new lines.

### Weight
- With the four marks and four links, the section's own markup is **89 elements**. That is measured once in the unit render, less the 12 elements of the placeholders.
- With four screens at their forty-element cap, it is ≤ 249, under e2e (i)'s 400. This is pinned in how-scene.test.ts.

## For lane E

### e2e/journeys/landing.spec.ts

**1. Header comment, lines 27–28.** Replace
```
                                                — a 400svh track, one sticky [data-landing-how-stage], the step 0 … 3 in
                                                `data-landing-how-step` on the section, the active row raised and open,
```
with
```
                                                — a 300svh track (part 7; 400svh before), one sticky [data-landing-how-stage],
                                                the step 0 … 3 in `data-landing-how-step` on the section from its starts on
                                                `--p` (0, .2, .4, .6: step four the long end), the active row raised and open,
                                                each row's title an in-page link (`a[data-landing-step-link]`) that jumps to its
                                                step, and a zero-height mark a step (`[data-landing-how-mark]`, `#how-step-<key>`),
```
Lines 97–98: replace `scrolled to each quarter of its track the step is 0 … 3` with `scrolled to each step's share of its track (0–.2, .2–.4, .4–.6, .6–1) the step is 0 … 3`.

**2. Test `(i) "how" is pinned, never fixed …` (line 804).** In the title, replace `in a 400svh track` with `in a 300svh track`. Replace line 821 with:
```ts
    expect(Math.abs(pin.track - 3), 'the track is three screens tall (part 7; four before)').toBeLessThan(0.02)
```

**3. Test `(i) "how": each quarter of the track shows its step …` (line 833).** Rename it to `'(i) "how": each step\'s share of the track (0–.2, .2–.4, .4–.6, .6–1) shows its step — the matching screen in the frame, the matching row raised — and it runs back'`. Replace the two loops at lines 868–876 with:
```ts
    /** The middle of each step's share of the travel (part 7: 0–.2, .2–.4, .4–.6, then step four the long end .6–1). */
    const MIDDLES = [0.1, 0.3, 0.5, 0.8]
    for (const n of [0, 1, 2, 3]) {
      await scrollTo(MIDDLES[n]!)
      await expectStep(n)
    }
    // Reversible: back up the track, the earlier steps return.
    for (const n of [2, 1, 0]) {
      await scrollTo(MIDDLES[n]!)
      await expectStep(n)
    }
    // The thresholds: a hundredth of the travel short of and past each start (.2, .4, .6) — 16 px at 810 tall.
    for (const [share, n] of [[0.19, 0], [0.21, 1], [0.39, 1], [0.41, 2], [0.59, 2], [0.61, 3]] as const) {
      await scrollTo(share)
      await expect(how, `at ${share} of the travel`).toHaveAttribute('data-landing-how-step', String(n))
    }
```

**4. New test.** Insert it right after that test, inside `test.describe('/ — the landing page, signed out')` (1440 × 810):
```ts
  test('(i) "how": each step\'s title is an in-page link that jumps to its step at once; focus jumps there too, so the raised row, the frame and the focus agree (part 7)', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const how = section(page, 'how')
    await expect(how).toHaveAttribute('data-landing-how', 'pinned')
    const MIDDLES = [0.1, 0.3, 0.5, 0.8]

    // Four links, one in each row's h3, named by the title; links, never Buttons.
    const links = how.locator('[data-landing-step] h3 > a[data-landing-step-link]')
    await expect(links).toHaveCount(4)
    expect(await links.evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-step-link')))).toEqual([...STEPS])
    for (const step of STEPS) {
      const a = how.locator(`a[data-landing-step-link="${step}"]`)
      await expect(a).toHaveAttribute('href', `#how-step-${step}`)
      await expect(a).toHaveText(msg(locale, 'landing', `how.${step}.title`))
      await expect(a, 'a link, never a Button').not.toHaveAttribute('data-slot', /.*/)
    }
    // A zero-height, inert mark a step, on the track itself, at the middle of the step's share of the travel.
    const marks = await how.evaluate((root) => {
      const stage = root.querySelector<HTMLElement>('[data-landing-how-stage]')!
      const travel = (root as HTMLElement).offsetHeight - stage.offsetHeight
      const top = root.getBoundingClientRect().top
      return Array.from(root.querySelectorAll<HTMLElement>('[data-landing-how-mark]')).map((m) => ({
        id: m.id,
        at: (m.getBoundingClientRect().top - top) / travel,
        height: m.getBoundingClientRect().height,
        hidden: m.getAttribute('aria-hidden'),
        inert: m.inert,
        onTrack: m.parentElement === root,
      }))
    })
    expect(marks.map((m) => ({ id: m.id, height: m.height, hidden: m.hidden, inert: m.inert, onTrack: m.onTrack }))).toEqual(
      STEPS.map((s) => ({ id: `how-step-${s}`, height: 0, hidden: 'true', inert: true, onTrack: true })),
    )
    marks.forEach((m, i) => expect(Math.abs(m.at - MIDDLES[i]!), `${m.id}: the middle of its share`).toBeLessThan(0.002))

    /** Where the window is in the track, whether the stage is pinned, what has the focus, the hash. */
    const place = () =>
      how.evaluate((root) => {
        const stage = root.querySelector<HTMLElement>('[data-landing-how-stage]')!
        const travel = (root as HTMLElement).offsetHeight - stage.offsetHeight
        const top = root.getBoundingClientRect().top + window.scrollY
        const f = document.activeElement
        return {
          share: (window.scrollY - top) / travel,
          stageTop: Math.round(stage.getBoundingClientRect().top),
          focused: f?.getAttribute('data-landing-step-link') ?? f?.getAttribute('data-landing-cta') ?? null,
          hash: location.hash,
        }
      })
    const raisedRows = () =>
      how.evaluate((root) => {
        const clear = (c: string) => c === 'transparent' || /(?:\/\s*0(?:\.0+)?\s*\)|,\s*0\s*\))$/.test(c)
        return Array.from(root.querySelectorAll<HTMLElement>('[data-landing-step]')).map((el) => !clear(getComputedStyle(el).backgroundColor))
      })
    const only = (n: number) => [0, 1, 2, 3].map((i) => i === n)

    // Pointer: a click jumps at once to the middle of the step's share; the hash is not followed; no focus is left behind.
    await how.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY))
    for (const [n, step] of [[2, 'consent'], [3, 'delivered'], [1, 'buy'], [0, 'offer']] as const) {
      await how.locator(`a[data-landing-step-link="${step}"]`).click()
      await expect(how).toHaveAttribute('data-landing-how-step', String(n))
      const p = await place()
      expect(Math.abs(p.share - MIDDLES[n]!), `${step}: the middle of its share`).toBeLessThanOrEqual(0.01)
      expect(p.stageTop, `${step}: the stage pinned`).toBe(0)
      expect(p.focused, `${step}: a pointer press leaves no focus on the title`).toBeNull()
      expect(p.hash, `${step}: the jump is in place; the hash is not followed`).toBe('')
      await expect.poll(raisedRows, { message: `${step}: only its row raised`, timeout: 5_000 }).toEqual(only(n))
    }

    // Keyboard: focus on a row's link jumps to its step; Tab tours the four steps, then the door, with no split.
    await page.evaluate(() => window.scrollTo(0, 0))
    await how.locator('a[data-landing-step-link="offer"]').focus()
    await expect(how).toHaveAttribute('data-landing-how-step', '0')
    expect((await place()).stageTop, 'focus into the section: the stage pinned on step one').toBe(0)
    for (const [n, step] of [[1, 'buy'], [2, 'consent'], [3, 'delivered']] as const) {
      await page.keyboard.press('Tab')
      await expect(page.locator(':focus')).toHaveAttribute('data-landing-step-link', step)
      await expect(how).toHaveAttribute('data-landing-how-step', String(n))
      await expect.poll(raisedRows, { message: `Tab to ${step}`, timeout: 5_000 }).toEqual(only(n))
    }
    await page.keyboard.press('Tab')
    await expect(page.locator(':focus')).toHaveAttribute('data-landing-cta', 'request-access-outline')
    await expect(how, 'the door is step four\'s: no jump').toHaveAttribute('data-landing-how-step', '3')

    // From below (the stage scrolled away), focus on the door pins the stage on step four: the track's top + travel × 0.8.
    await how.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().bottom + window.scrollY + 10))
    await how.locator('a[data-landing-cta="request-access-outline"]').focus()
    await expect(how).toHaveAttribute('data-landing-how-step', '3')
    const back = await place()
    expect(Math.abs(back.share - 0.8), 'step four\'s jump').toBeLessThanOrEqual(0.01)
    expect(back.stageTop).toBe(0)
    await expect.poll(raisedRows, { message: 'the door\'s row raised', timeout: 5_000 }).toEqual(only(3))
    // On its lit row the shared door is the stage ground (`.landing-how .landing-door`), a step apart from the row.
    const fills = await how.evaluate((root) => ({
      door: getComputedStyle(root.querySelector('a[data-landing-cta="request-access-outline"]')!).backgroundColor,
      ground: getComputedStyle(root).backgroundColor,
      row: getComputedStyle(root.querySelector('[data-landing-step="delivered"]')!).backgroundColor,
    }))
    await expect(how.locator('a[data-landing-cta="request-access-outline"]')).toHaveClass(/\blanding-door\b/)
    expect(fills.door, 'the door on the stage ground').toBe(fills.ground)
    expect(fills.door, 'a step apart from its lit row').not.toBe(fills.row)
  })
```

**5. `expectStaticHow` (line 246).** Append these two lines at the end of the function. They cover the reduced-motion and 390 tests:
```ts
  await expect(how.locator('[data-landing-step-link]'), 'no step link in the static tree: no raised row, no track to jump in').toHaveCount(0)
  await expect(how.locator('[data-landing-how-mark]'), 'no mark in the static tree').toHaveCount(0)
```
In `(i) "how" at 390 …` (line 1281), append the no-jump check:
```ts
    const door = section(page, 'how').locator('a[data-landing-cta="request-access-outline"]')
    await door.scrollIntoViewIfNeeded()
    const before = await page.evaluate(() => window.scrollY)
    await door.focus()
    expect(await page.evaluate(() => window.scrollY), 'the static tree never jumps').toBe(before)
```

**6. Unchanged and still true.**
- (d) exactly two `a[data-landing-cta="request-access-outline"]`, both `data-variant="secondary"`.
- (f) how: one button. The four links are `a`, not `[data-slot=button]`. They are not prose, since NOT_PROSE holds `a` and `h3`.
- (i) "light": fewer than 400 elements. The section's own markup is 89; with four screens at forty each it is ≤ 249.
- P01's first-screen controls: the links sit below the first screen.

### app/globals.css (lane A's file: comment only, no rule changes)
Lines 914–917 replace
```
/* "How a transfer works" (components/landing/how-scene.tsx; part 2, 17 Oct 2026). The four steps pinned in a 400svh
   track, the frame changing state as you scroll — linearity's pinned steps (work/landing/references/DIGEST.md §3 M4)
   without its step marker. components/landing/use-section-progress.ts writes `data-landing-how-step` (0 … 3, the
   quarters of `--p`) on the section; an element that belongs to step n carries `data-how-at="n"` (its row, its
```
with
```
/* "How a transfer works" (components/landing/how-scene.tsx; part 2, 17 Oct 2026). The four steps pinned in a 300svh
   track (part 7; 400svh before), the frame changing state as you scroll — linearity's pinned steps
   (work/landing/references/DIGEST.md §3 M4) without its step marker. components/landing/use-section-progress.ts writes
   `data-landing-how-step` (0 … 3, from the step starts 0, .2, .4, .6 on `--p`: step four the long end) on the section;
   an element that belongs to step n carries `data-how-at="n"` (its row, its
```
Keep the opening `"How a transfer works" (components/landing/how-scene.tsx` byte for byte. how-scene.test.ts slices the CSS block from that phrase to `PRINT. The buyer`.

**Residual (optional; the founder's or orchestrator's call; not needed for the items).**
- Today `.landing-how .landing-how-row:focus-within` raises any focused row. Suppose a keyboard user Tabs to a step link, then scrolls with the arrow keys. That row stays raised while another step is active.
- The pointer case is already handled: a mouse press takes no focus.
- The fix: scope the rule to the door it exists for, `.landing-how .landing-how-row:has([data-landing-cta]:focus)`.
- If that is applied, how-scene.test.ts's pin `/\.landing-how \.landing-how-row:focus-within \{\s*--how-on: 1;\s*--how-row: 1fr;/` must follow. That is my test, so the selector text inside the regex changes.

### docs/ui-rules.md §5 records
Append after "Round 4 · landing part 5 records" (or under the part 7 heading lane E opens):

```
### Round 4 · landing part 7 records — the how section (17 Oct 2026, lane B; the audit's ranks 1, 2, 5, 10, 15)

- **A shorter track, step four the long end (rank 2).** The track is `h-[300svh]`, a 200svh travel (400svh before).
  The steps start at 0, .2, .4 and .6 of `--p` (HOW_STARTS, how-steps.ts); `--p` stays linear and reversible.
  At 1440 × 900 the door opens at scrollY 2790, where it was 3735: about a screen earlier.
  Steps one to three get 360 px each, step four 720. The static trees (phones, reduced motion, the 540 pane) are unchanged.
- **The step titles are links (rank 10).** Each h3 holds a plain anchor to `#how-step-<key>`: no class, no underline,
  no arrow, no hover fill, so the rows look as before. Its target is a zero-height, inert mark on the track at the
  middle of the step's share (.1, .3, .5, .8 of the travel). A click jumps there at once and does not follow the hash;
  a pointer press takes no focus. Pinned tree only: the static tree has no raised row and no track.
- **Focus jumps to its step (rank 10).** When a row takes the focus — its link, or step four's door — the window jumps
  to that step (step four: the track's top + travel × 0.8), unless the stage is already pinned on it. The raised row,
  the frame and the focus agree; Tab tours the four steps, then the door. `useSectionProgress` returns `toStep`.
- **The shared door (rank 1).** Step four's door is <Door> (components/landing/door.tsx) over the locale Link,
  `data-landing-cta="request-access-outline"` kept; on its lit row it is the stage ground, a step apart from the row.
- **The words (ranks 5 and 15).** "The buyer pays on one screen.", "We send the AI provider a letter to sign.",
  "A licensed payment firm pays the seller."; the letter's press says "Sign" (TR "İmzala"). The section's prose is 29
  words. The drawn presses are one tier below the doors (parts.tsx).
- **Catalog searched first** (17 Oct 2026, `mcp__plugin_21st_21st__search`, components, "clickable scroll steps list
  that jumps to step in pinned sticky section"): #26064, #3733, #23554, #18676, #18041, #29767, #28550, #12461 — each
  read and rejected in the part 2 records (`motion` or GSAP, a sliding pill or a progress line as the marker, a form
  stepper). A link inside a heading is not a component. Hand-written; no code pulled; no 21st AI generation.
```
And in the §5 component table row at line 271 (landing "How a transfer works"), before the closing `)`, add: `; part 7 (17 Oct 2026): a 300svh track, step four the long end, the step titles in-page links that jump to their step — part 7 records`.

### For the orchestrator (captures and probe)
- Any capture or probe that scrolls the how track to quarters (`(n + 0.5) / 4`) or to fixed fractions (part-2b's `how-dark-005 … 085`) is now off by a step.
  - The step middles are .1 / .3 / .5 / .8 of the travel, and the thresholds are .2 / .4 / .6.
  - For example, .40 is now the very start of step three, and .75 is mid step four.
- `tests/unit/landing/who-for.test.ts` imports `howTitleSize` from how-scene.tsx. It is unchanged. That test's comment still says "how-scene.tsx's `Door` exactly"; how-scene now uses the shared door.

## Commands (verbatim results)

```
$ rsync -R --ignore-existing <my nine files> …/part-7-audit/before/  &&  cmp each against before/
same components/landing/how-scene.tsx
same components/landing/use-section-progress.ts
same components/landing/how-steps.ts
same components/landing/how-frames/offer.tsx
same components/landing/how-frames/buy.tsx
same components/landing/how-frames/consent.tsx
same components/landing/how-frames/paid.tsx
same tests/unit/landing/how-scene.test.ts
same tests/unit/landing/how-frames.test.ts

$ NODE_OPTIONS=--max-old-space-size=1536 npx vitest run tests/unit/landing/how-scene.test.ts tests/unit/landing/how-frames.test.ts   # before any edit
     × offer: its "button" is a drawn span — filled, aria-hidden, no data-slot (1)
     × buy: its "button" is a drawn span — filled, aria-hidden, no data-slot (1)
     × consent: its "button" is a drawn span — filled, aria-hidden, no data-slot (1)
     × consent (the provider portal): … Approve → Provider approved
 Test Files  1 failed | 1 passed (2)
      Tests  4 failed | 67 passed (71)

$ NODE_OPTIONS=--max-old-space-size=1536 npx vitest run tests/unit/landing/how-scene.test.ts tests/unit/landing/how-frames.test.ts   # final
 Test Files  2 passed (2)
      Tests  80 passed (80)
   Duration  412ms (import 43%, transform 41%, tests 15%, worker 1%)

$ npx eslint <my nine files>   # first pass
components/landing/use-section-progress.ts
  154:5  error  Compilation Skipped: Existing memoization could not be preserved   react-hooks/preserve-manual-memoization  (×2: section.current, stage.current)
✖ 2 problems (2 errors, 0 warnings)
# fix: `toStep` is a plain function (it is called only from event handlers; nothing depends on its identity), no useCallback

$ npx eslint <my nine files>   # final
eslint exit 0

# one-off measure (a temporary stdout line in the weight test, reverted at once; grep confirms 0 left)
OWN_ELEMENTS 89
```
vitest also prints the existing config notice "ESM syntax in a file loaded as CommonJS (vitest.config.ts:2:1)". It was there before and it is not a failure.
I did not run typecheck, build, Playwright or the wider suites, per the standing rules.

## Deviations
1. **Where the marks sit.** They are at the middle of each step's share of the travel (.1, .3, .5, .8), not "0 / 0.2 / 0.4 / 0.6 of the track height."
   - On the track height those points land on the wrong steps. With a 300svh track and a 200svh travel, 0.4 × 300svh = 120svh, which is 0.6 of the travel, so consent's link would show step four. 0.6 × 300 = 180svh is 0.9 of the travel.
   - On the travel, the starts sit exactly on a threshold, where a scrollY rounded down a pixel shows the step before.
   - The middles agree with the brief's focus jump (step four at travel × 0.8): the mark and the jump land on the same pixel.
2. **The jump covers every pinned row, not only step four's door.** The new links make rows one to three focusable. Without the jump, Tab to row two's link would raise row two while the frame shows step one, which is the split rank 10 names. It is guarded: no jump when the stage is already pinned on that step.
3. **A link click does not follow its hash when JavaScript is on.** It calls `preventDefault` and then the same instant jump.
   - Chromium's fragment navigation to a non-focusable target clears the focus. It also moves the sequential-focus starting point to the mark, which sits before the stage, so the next Tab would land on row one's link and jump back to step one.
   - The `href` and the marks stay for no-JS, deep links and open-in-new-tab.
4. **A pointer press takes no focus** (`mousedown` → `preventDefault`). Otherwise `:focus-within` keeps a clicked row raised after the reader scrolls on. Keyboard focus is untouched.
5. **The step links exist only in the pinned tree.** The static tree has no raised row that looks like a tab, and no track to jump in.
6. **The hook's API changed.** `stepAt(e, steps)` became `stepAt(e, starts)`. The options went from `{ steps, attr, ease }` to `{ starts, attr }`, and the hook returns `toStep`. `ease` had no caller, and the jump needs a linear `--p` to land exactly; the brief also says to keep `--p` linear. how-scene.tsx is the hook's only caller.
7. **No hover fill on the step links.** `<InlineLink>`'s `hover:bg-muted` was left off: the brief asks for rows identical to today's, and a muted box inside the raised row would be a second fill on it. The links keep the house focus ring.
8. **One small catalog search.** The global rule asks for a search before hand-writing UI. It returned only components already rejected in the part 2 records, so the work is hand-written with no code pulled.
