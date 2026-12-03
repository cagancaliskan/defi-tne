# Lane C · part 7 (the landing audit) · the who doors, the desk, the letter, the closing

Opus, 17 Oct 2026. Source: work/landing/audit/AUDIT.md, items #1, #3, #4, #5 (the closing part), #9, #13 (the who part) and #15 (the who part). Backups are in work/landing/part-7-audit/before/ (rsync `--ignore-existing`). All eight files were byte-identical to the pre-work state before I edited them. The backups are for rollback only and must never be restored.

I started no server, watcher or background process. vitest and eslint ran in the foreground and exited.

## Files changed

| file | what changed |
|---|---|
| components/landing/who-for.tsx | The local `Door`, `DOOR`, `Button`, `cn` and `native` are gone. The three doors are the shared `<Door>` over the locale Link. A new export, `WHO_DOORS`, lists each door's href and link name. The header comment is updated (table, doors, prose count). |
| components/landing/who-frames/teams.tsx | The board block is gone (`sampleQuotes`, the grid, the quote rows). The desk draws only "Your transfers" at full width. Header rewritten. |
| components/landing/who-frames/providers.tsx | The addressee is `l('tiles.yourProvider')` on `<p data-landing-letter-to>`. The `common` namespace is dropped. Header updated. |
| components/landing/who-frames/people.tsx | Comment only: the press now sits a tier below the doors, and the door opens on "Just me". |
| components/landing/closing.tsx | The door is the shared `<Door>`. New `FEES` const and fees line. `SECTION` goes from `py-24` to `py-18`. Header arithmetic restated, plus prose and catalog notes. |
| tests/unit/landing/who-for.test.ts | Doors re-pinned and two tests added: the doors go forward; the doors use only the shared `<Door>`. |
| tests/unit/landing/who-frames.test.ts | Pins changed for the quieter press, the one-block desk (cap 64 → 32), and the letter addressed by role. |
| tests/unit/landing/closing.test.ts | Re-pinned for `py-18`, four column children and the shared door. Added tests for the fees line, the 1000×540 arithmetic and the 13-word prose. |

## What each item became

**#1 · the shared door.**
- who-for.tsx draws each reader's door with one helper: `<Door className=…><Link href={WHO_DOORS[key].href} data-landing-link={WHO_DOORS[key].link}>{l('who.<key>.link')}</Link></Door>`.
- closing.tsx draws `<Door><Link href={routes.auth.signup} data-landing-cta="request-access-outline">…</Link></Door>`.
- Every data attribute is kept. All four doors now carry `landing-door h-11 w-fit rounded-lg px-4`, the stock `data-slot="button" data-variant="secondary" data-size="lg"`, and their old placement classes (`mt-2` ×2, `md:justify-self-end`).
- Neither file imports `Button` any more, and a unit test holds that.
- The drawn presses (`FakeButton`, already quieter in parts.tsx) are re-pinned at `bg-[color-mix(in_oklch,var(--foreground)_8%,transparent)] text-foreground`, never `bg-primary`.
- The phone's "Just me" keeps `bg-primary text-primary-foreground`. It is now the phone's only solid fill (pinned: one `bg-primary` in the phone's markup).

**#3 · the teams door goes forward.**
- It now uses the locale Link (no `native`), with href `withQuery(routes.auth.signup, { kind: 'company' })` → `/signup?kind=company` (`/en/…` and `/tr/…` in the page).
- `data-landing-link="signup"`. Label: `who.teams.link`, "Join as a company" / "Şirket olarak katılın".
- No `data-landing-cta`, so the page still has exactly two request-access-outline doors.
- No in-page door is left in the section (pinned: no `href="#`, no `data-landing-link="how"`).

**#4 · the people door opens on "Just me".**
- href `withQuery(routes.auth.signup, { kind: 'personal' })` → `/signup?kind=personal`.
- Lane D's sign-up already reads `?kind=` (signup/page.tsx `kindOf` → `SignupForm initialKind`).
- The provider door is unchanged: `/contact?about=provider`, `provider`.
- The section's `data-landing-link` order is now signup · signup · provider.

**#5 (the closing part) · the fees line.**
- One still `<p data-landing-closing-fees class="m-0 mt-6 text-footnote text-muted-foreground">`, the column's fourth child, under the row.
- It reads `closing.fees` ("Sellers pay a share only when a transfer completes."), then a plain `<InlineLink href="/method#fees" data-landing-link="fees">` labelled `closing.feesLink` ("Fees", weight and arrow, no line, no `min-h-11`).
- The arithmetic, restated in the closing.tsx header and held by a unit test:
  - The fees line is 24 (`mt-6`) + 18 (the footnote role's line-height) = **42 px** on one line.
  - It came out of `py-24`: `py-18` = 72 px a side, 48 px in all (≥ 42, kept on the 4 px scale).
  - **1000 × 540**: lockup 98 + 56 + h2 2 × (48 × 1.04) = 99.8 + 40 + row 44 + 24 + 18 = **column 379.8**. Section 72 + 379.8 + 72 = **523.8 px ≤ 540, 16.2 px to spare**. Part 5g's was 529.8, with 10.2 to spare.
  - **1440 × 900**: column 98 + 56 + 136.4 + 40 + 44 + 42 = 416.4. The section is 720 (80svh), so the column sits 151.8 px from its top and its foot.
  - **390 × 844**: column 52.4 + 56 + 112.3 + 40 + 100 + 24 + 2 × 18 = 420.7. The section is 675.2 (80svh).
  - Geist advances at 13 px: the fees line is 357.5 px in English and 369.2 px in Turkish. That is one line in the 896 px column from md, and two lines in the 342 px column at 390.
- Section prose (EN): "Not ready to apply?" (4) + the fees sentence (9) = **13 words**.

**#9 · "Not ready to apply?".**
- `landing.notReady` is re-pinned in closing.test.ts. The unit test asserts the EN text, and the waitlist-line test still reads the key in both locales.
- The section's link names are now `waitlist`, then `fees`.

**#13 (the who part) · the desk and the letter.**
- **The desk (teams.tsx)** is the bar ("Market" / "Sample") followed by ONE block, `data-landing-desk-block="transfers"`, at the panel's full width:
  - "Your transfers", then the instrument · "per PTU-month";
  - the ticket's one row: `100 PTU-month` left, `$118.00` pushed right with `ml-auto`;
  - the path, On offer → Buyer found → Waiting for provider, staggered as before.
- Gone from the desk: the board, `data-landing-desk-quote`, `divide-y`, the `1.2fr/1fr` grid and `tiles.quotes.title`. The board now appears once, in the bento.
- The panel is unchanged: `rounded-xl bg-muted p-5 md:p-6 lg:p-8 min-h-[24rem]`.
- Element count: **24** (was 61). The cap is re-pinned 64 → 32.
- Data numbers are now `['100', '118.00']`, the same in EN and TR.
- **The letter (providers.tsx)**: "Consent letter" / "Your provider" (`tiles.yourProvider`, TR "Sağlayıcınız"). "Azure AI Foundry" (`common.provider.azure_foundry`) no longer appears in either locale (pinned).

**#15 (the who part) · the reader lines.**
- These come from the JSON. They are re-pinned through the prose test: the section's prose is exactly the three lines.
- The count is **29 words** (11 + 10 + 8), pinned exactly, which is ≤ 30. The brief said 28; see Deviations.

## For lane E

### e2e/journeys/landing.spec.ts

**1. DOM contract comment, line 20.** Replace

```
     a[data-landing-link=…]                     signup · how · provider · waitlist
```

with

```
     a[data-landing-link=…]                     signup · signup · provider · waitlist · fees (part 7: the who doors all go
                                                forward — sign-up ?kind=personal, sign-up ?kind=company, the provider
                                                page; the closing's fees line links /method#fees)
```

In the closing's block (lines ~39–46), after "the outline door and the waitlist line;", add:

```
                                                then the fees line [data-landing-closing-fees] (part 7): one still
                                                footnote and a plain link to /method#fees;
```

**2. Test "(g) the provider door points at…" (line ~471).** Replace the method comment line

```ts
    // The method: the footer's link (the fees door went with "What we never do", 17 Oct 2026, part 4).
```

with

```ts
    // The method: the footer's link. The fees: the closing's footnote link (part 7, the audit's rank 5 — the fees door
    // that went with "What we never do" in part 4 returns as one still line under the closing's row).
```

Before the waitlist line at the test's end, add:

```ts
    const fees = page.locator('main a[data-landing-link="fees"]')
    await expect(fees, 'one door to the fees, in the closing').toHaveCount(1)
    await expect(section(page, 'closing').locator('a[data-landing-link="fees"]')).toHaveCount(1)
    await expect(fees).toHaveAttribute('href', `/${locale}${routes.method}#fees`)
    await expect(fees).toContainText(msg(locale, 'landing', 'closing.feesLink'))
    await expect(fees, 'a plain link: never a button, never a CTA').not.toHaveAttribute('data-slot')
    await expect(fees).not.toHaveAttribute('data-landing-cta')
```

**3. New tests, after "(g) the provider door opens the provider page".**

```ts
  test('(g) the fees link opens the method at its fees section', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    await page.locator('main a[data-landing-link="fees"]').click()
    await page.waitForURL((u) => u.pathname === `/${locale}${routes.method}` && u.hash === '#fees')
    await expect(page.locator('#fees')).toHaveCount(1)
  })

  test('(g) the two sign-up doors open the chooser on the reader\'s own answer (part 7, the audit\'s ranks 3 and 4)', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    for (const d of [
      { key: 'people', kind: 'personal' },
      { key: 'teams', kind: 'company' },
    ] as const) {
      await openLanding(page, locale)
      const door = section(page, 'who').locator(`[data-landing-reader="${d.key}"] a[data-landing-link="signup"]`)
      await door.scrollIntoViewIfNeeded()
      await door.click()
      await page.waitForURL((u) => u.pathname === `/${locale}${routes.auth.signup}` && u.searchParams.get('kind') === d.kind)
      await expect(page.locator(`#signup-kind-${d.kind}`), `${d.key}: the chooser opens on its answer`).toBeChecked()
    }
  })
```

`#signup-kind-<kind>` is the Radix radio in components/auth/signup-form.tsx `KindRow`, and `initialKind` is lane D's.

**4. Test "(i) "who"…" (line ~928).** Three changes:

(a) Replace the `DOORS` array with:

```ts
    // The doors: the landing's shared Door, one a reader, 44 px — all three FORWARD since part 7 (the audit's ranks 3
    // and 4): the sign-up opened on the reader's own answer, the provider page — never a request-access door.
    const DOORS = [
      { key: 'people', link: 'signup', href: `/${locale}${routes.auth.signup}?kind=personal` },
      { key: 'teams', link: 'signup', href: `/${locale}${routes.auth.signup}?kind=company` },
      { key: 'providers', link: 'provider', href: `/${locale}${routes.forProviders()}` },
    ] as const
```

Inside the `for (const d of DOORS)` loop, after the `data-variant` line, add:

```ts
      await expect(door, 'the shared Door: the landing fill').toHaveClass(/(?:^|\s)landing-door(?:\s|$)/)
```

After the loop, beside the `[data-landing-cta]` count, add:

```ts
    await expect(who.locator('a[href^="#"], a[data-landing-link="how"]'), 'no in-page door: no reader is sent back up the page').toHaveCount(0)
```

(b) Replace the `primary` line (line ~1008)

```ts
    const primary = await who.locator('[data-landing-reader="people"] [data-landing-fake-button]').evaluate((e) => getComputedStyle(e).backgroundColor)
```

with

```ts
    /* The primary fill as the browser computes it, read off a probe: since part 7 (the audit's rank 1) the phone's drawn
       press is a quiet ink wash a tier below the doors, so it no longer carries the primary fill to compare against. */
    const primary = await who.evaluate((root) => {
      const probe = document.createElement('span')
      probe.style.backgroundColor = 'var(--primary)'
      root.appendChild(probe)
      const c = getComputedStyle(probe).backgroundColor
      probe.remove()
      return c
    })
    const press = await who.locator('[data-landing-reader="people"] [data-landing-fake-button]').evaluate((e) => getComputedStyle(e).backgroundColor)
    expect(press, 'the drawn press is never the primary fill: it must not outshine the real door (part 7, rank 1)').not.toBe(primary)
```

(c) In the reduced-motion `ends` evaluate (line ~1043), replace

```ts
        primary: getComputedStyle(root.querySelector('[data-landing-reader="people"] [data-landing-fake-button]')!).backgroundColor,
```

with

```ts
        primary: (() => {
          const probe = document.createElement('span')
          probe.style.backgroundColor = 'var(--primary)'
          root.appendChild(probe)
          const c = getComputedStyle(probe).backgroundColor
          probe.remove()
          return c
        })(),
```

**Why (b) and (c) are needed:** without them, "choose" polls the chosen fill against the press's wash, and the reduced-motion `ends.fill === ends.primary` check fails.

**5. Test "(i) "closing"…" (line ~1059).** Four changes:

(a) After `await expect(closing.locator('a[data-landing-link="waitlist"]')).toHaveCount(1)`, add:

```ts
    await expect(closing.locator('[data-join-waitlist]')).toContainText(msg(locale, 'landing', 'notReady'))
    const feesLine = closing.locator('[data-landing-closing-fees]')
    await expect(feesLine, 'one fees line under the row (part 7, rank 5)').toHaveCount(1)
    await expect(feesLine).toContainText(msg(locale, 'landing', 'closing.fees'))
    await expect(feesLine.locator('a[data-landing-link="fees"]')).toHaveAttribute('href', `/${locale}${routes.method}#fees`)
    await expect(closing.locator('a[data-landing-link]'), 'two link names: the waitlist and the fees').toHaveCount(2)
    await expect(closing.locator('a[data-landing-cta="request-access-outline"]'), 'the shared Door').toHaveClass(/(?:^|\s)landing-door(?:\s|$)/)
```

(b) In the `laid` evaluate's returned object, after `line: box(…)`, add:

```ts
          fees: (() => {
            const p = root.querySelector('[data-landing-closing-fees]')!
            return { ...box(p), lines: Math.round(p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight)) }
          })(),
```

(c) After the row's `if (at.wide) … else …` block, add:

```ts
      // THE FEES LINE (part 7): 24 px under the row, centred, one line from md, two at most on a phone.
      expect(laid.fees.top, `${w}: the row, then the fees line`).toBeGreaterThanOrEqual(Math.max(laid.door.bottom, laid.line.bottom) - 0.5)
      expect(Math.abs((laid.fees.left + laid.fees.right) / 2 - laid.vw / 2), `${w}: the fees line centred`).toBeLessThanOrEqual(2)
      if (at.wide) expect(laid.fees.lines, `${w}: one line`).toBe(1)
      else expect(laid.fees.lines, `${w}: two lines at most on a phone`).toBeLessThanOrEqual(2)
```

(d) After the `for (const at of …)` loop closes, add:

```ts
    // THE ARITHMETIC in the founder's pane (part 7): the fees line's 42 px came out of py-24 (now py-18), so at 1000 × 540
    // the closing still fits the window — 72 + 379.8 + 72 = 523.8 px by the header's measure.
    await page.setViewportSize({ width: 1000, height: 540 })
    await page.waitForTimeout(300) // the reflow settles; nothing in the section waits on a clock
    await closing.scrollIntoViewIfNeeded()
    const pane = await closing.evaluate((root) => ({
      section: root.getBoundingClientRect().height,
      column: root.querySelector('[data-landing-closing-words]')!.getBoundingClientRect().height,
    }))
    expect(pane.section, '1000 × 540: the closing fits the window').toBeLessThanOrEqual(540)
    expect(pane.column, '1000 × 540: the column fits inside py-18').toBeLessThanOrEqual(540 - 2 * 72)
```

**Counts that do not change:**
- `BUTTONS.who` stays 3, and the who prose stays ≤ 30 (it is 29).
- `request-access-outline` stays 2.
- The reduced-motion `.landing-rise` count stays 8.
- `[data-landing-reader]` / anim / shape orders are unchanged.
- The (f) prose count for the closing is 13.

### docs/ui-rules.md §5: a new heading after the part 5 records

```
### Round 4 · landing part 7 records — lane C (17 Oct 2026; the who doors, the desk, the letter, the closing's fees line)

The landing audit (work/landing/audit/AUDIT.md, five reviewers and one synthesis) ranked fifteen findings; lane C took
ranks 1, 3, 4, 5 (the closing), 9, 13 (who) and 15 (who). Backups in work/landing/part-7-audit/before/ (rollback only).

- **Rank 1 · one door.** The three reader doors and the closing's Request access are the shared `<Door>`
  (components/landing/door.tsx: the stock secondary Button with `.landing-door`, a fill, 44 px, the control radius) over
  the locale Link; who-for.tsx and closing.tsx import no Button of their own. The pictures' drawn presses sit a tier
  below (an eight per cent ink wash, how-frames/parts.tsx); the phone's chosen "Just me" keeps the solid `bg-primary`.
- **Ranks 3 and 4 · every reader goes forward.** People → `/signup?kind=personal`, teams → `/signup?kind=company`
  ("Join as a company"; the `#how` door sent the finance lead some 4,700 px back up the page), providers → unchanged.
  `data-landing-link` is signup · signup · provider; none is a request-access door, so that count stays two.
- **Rank 5 · the fees line.** Under the closing's row, one still footnote: "Sellers pay a share only when a transfer
  completes." and a plain `<InlineLink>` "Fees" → `/method#fees` (`data-landing-link="fees"`), `text-footnote` muted,
  `mt-6`. Its 42 px came out of the section's padding (`py-24` → `py-18`): at 1000 × 540 the section is 72 + 379.8 + 72 =
  523.8 px, 16.2 px to spare. Catalog searched ("footnote fine print line with inline link under CTA"): #19261, #26016
  and #34934 draw underlines, #19343 and #18653 move; the house link is the answer.
- **Rank 9 · "Not ready to apply?"** names the heavy path with the product's own word; the waitlist link keeps "Join the
  waitlist". The closing's prose is thirteen words (4 + 9).
- **Rank 13 · the board once, the provider by role.** The teams desk draws only "Your transfers" at the full width — the
  ticket's one row and its path; the quote board lives in the hero's bento alone (24 elements, was 61; cap 32). The
  letter is addressed to "Your provider" (`landing.tiles.yourProvider`), never a named provider's signed approval.
- **Rank 15 · the reader lines** are outcomes now ("Using AI for your own work? You can sell what's left." · "Sell a
  commitment you won't need, or buy capacity now." · "No transfer goes ahead without your written yes."): 29 words.
```

## Commands (verbatim results)

```
$ NODE_OPTIONS=--max-old-space-size=1536 npx vitest run tests/unit/landing/who-for.test.ts tests/unit/landing/who-frames.test.ts tests/unit/landing/closing.test.ts
(!) Your Vite config uses features that are unsupported by `configLoader: 'native'` … (the pre-existing vitest.config.ts warning)
 RUN  v5.0.0 /Users/cagancaliskan/Desktop/T&E/exchangeof-ai
 Test Files  3 passed (3)
      Tests  102 passed (102)
   Start at  23:13:58
   Duration  969ms (import 38%, tests 35%, transform 26%, worker 1%)

$ npx eslint components/landing/who-for.tsx components/landing/who-frames/people.tsx components/landing/who-frames/teams.tsx components/landing/who-frames/providers.tsx components/landing/closing.tsx tests/unit/landing/who-for.test.ts tests/unit/landing/who-frames.test.ts tests/unit/landing/closing.test.ts
(no output) — eslint exit 0
```

**Before the re-pins** (the pre-work and my markup, old tests), the same vitest run gave `Tests 15 failed | 82 passed (97)`. The failures were:
- the FakeButton class pins (×2);
- the desk's two blocks, the board's text, and the Turkish quotes title;
- the letter's "Azure AI Foundry";
- the people and teams door hrefs;
- the closing's `py-24`, its three children, its one link name, and its 5-word prose.

All 15 were re-pinned, none loosened. 102 tests now pass, 5 of them new.

To measure the desk's element count I wrote a throwaway probe, tests/unit/landing/zz-lane-c-probe.test.ts. I ran it once and deleted it straight away.

## Deviations

1. **Who prose is 29 words, not the brief's 28.**
   - "Using AI for your own work? You can sell what's left." is 11 words by landing.spec (f)'s own counter, plus 10 and 8.
   - The audit's text also said 29. It is still ≤ 30, and the pin is set to 29 exactly.
2. **Closing prose is 13 words, not the brief's 12.** "Not ready to apply?" is 4 and the fees sentence is 9. It is ≤ 30 and pinned at 13.
3. **The letter's drawn press stays the portal's own word, "Consent"** (`provider.consents.sign`), not `how.frames.consent.button`.
   - The audit's rank 15 "Change" asked for the how key, but it is not in my item list.
   - The who shapes draw the product's own words, and the real portal button is `provider.consents.sign` (app/[locale]/(provider)/provider/_sheets/request.tsx:232). The unit test still pins this.
   - **Pending the founder's line:** the how frame now says "Sign" / "İmzala" while the portal says "Consent" / "Onayla". Either rename the portal key, or the act keeps two names: how "Sign", portal and letter "Consent".
4. **`py-18` takes 48 px out, not exactly 42.** This keeps the 4 px spacing scale with no arbitrary value. The 540 pane now has 16.2 px to spare instead of 10.2.
5. **The desk keeps `min-h-[24rem]`.** The panel's content is about 290 px tall: 354 px with `lg`'s padding and 338 px at md. Against the 384 px floor that leaves about 30 px of foot room (46 at md). It keeps the widest shape a desk rather than a strip. The test pin is unchanged.
6. **The letter still names the instrument, "Azure provisioned throughput"** (`market-common.instrument.azure_ptu`, the instrument's own name). Only the addressee moved to the role. If counsel reads the product name as a claim too, that is a separate copy call.
7. **New hooks:**
   - `WHO_DOORS`, exported from who-for.tsx, so the test reads the hrefs from one table;
   - `data-landing-letter-to` on the letter's addressee;
   - `data-landing-closing-fees` and `FEES` (exported) on the closing's fees line.
   None is in e2e's existing contract. Lane E's new assertions above use `data-landing-closing-fees`.
