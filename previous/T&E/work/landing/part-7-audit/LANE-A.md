# Lane A — part 7 (the audit of 17 Oct 2026): items 6, 7, 8, 11, 12, 13 (hero), 14

Rollback copies: `/Users/cagancaliskan/Desktop/T&E/work/landing/part-7-audit/before/` (rsync `--ignore-existing`, taken before the first edit).

## Files changed

- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/landing/chart-geometry.ts` — `plotTop(width, height)`, `SHORT_BAND = 434`, the stale BACKDROP comment rewritten
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/components/landing/use-scroll-progress.ts` — `easeOutQuad` (exponent 2; renamed from the stale `easeOutQuart`), comments fixed (quartic/cubic, 0.35 → 0.4, the short window's travel)
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/components/landing/hero-scene.tsx` — the static bento (`STATIC_GRID`, `STATIC_PLACE`, the value at the display role), the short window's spacer, the no-JS rule, the hydration flag, comments
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/components/landing/index-chart.tsx` — comment only (the plot top)
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/components/landing/hero-tiles/consent.tsx` — the provider by its role (`tiles.yourProvider`); `common` no longer read
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/components/landing/hero-tiles/quotes.tsx` — comment only (the new title)
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/components/landing/landing-header.tsx` — `col-start-3` on the doors, `h-11 px-3` on the ghost Sign in, comments
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/components/landing/landing-frame.tsx` — passes `signInLabel` / `pricesLabel` to the footer
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/components/app/site-footer.tsx` — two OPTIONAL props (additive; omitted → nothing drawn, every other page byte-identical)
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/app/[locale]/page.tsx` — `description={l('hero.lede')}`, `data-landing-index-value` on the caption's value span
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/app/globals.css` — ADDED ONLY, between the hero block and the how block: the short-window media block and the failsafe (keyframes + one rule). Door rules untouched.
- `/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/tests/unit/landing/hero-scene.test.ts`, `.../hero-tiles.test.ts`, `.../chart-geometry.test.ts` — re-pinned and extended

No `landing-header` / `landing-frame` unit test exists (grep of tests/unit). `tests/perimeter/landing-truth.test.ts` not touched: the footer's labels are existing message keys outside components/landing, and no digit sits in JSX text.

## What each item became

**#6 — the hero's own line.** page.tsx passes `l('hero.lede')`; the closing keeps `landing.lede` as its h2. The perimeter quiet-pass row (`app/[locale]/page.tsx landing.lede`) is not stale: its regex still matches `'hero.lede'`. Line counts (estimated at about half an em a character, 17 px, `max-w-2xl` 672 px): EN 60 characters → one line at 1440 and 1000, two at 390; TR 86 → two at 1440 and 1000, three at 390. At 1440 × 900 Turkish, Request access moves down 12 px; the chart tests still hold there.

**#7 — the candle and the never line.** `plotTop(width, height)` is 0.22 only when the band is ≥ 768 px wide AND ≥ 434 px tall. From md the band is max(380, 0.62 × vh), so it is under 434 exactly when the stage is under 700 px (0.62 × 700 = 434). At 1000 × 540 the band is the 380 px floor at y = 160. On the real sample the x 626–642 candle moves from y 373–398 to **409–425**. The never line is y 370–388 (block = 77.2 h1 + 24 + 44 + 18 + 72 = 235.2, centred on 270). Every candle under the line's span (x 309–691) now starts at y ≥ 408, so the line is clear by 20 px (8 px in Turkish, whose two-line lede moves the line down 12). Under Request access (x 428–572) the highest candle starts at 449, below the button's foot at 346. The highest candle overall is at 320, x 972, far right. 1440 × 810 and 1440 × 900 keep 0.22 (bands 502 and 558), so the e2e "blend" checks are unchanged.

**#7 — the bento at 1000 × 540, end of the track. The tiles do clip, and the brief's fix would make it worse.**
- Rows today: 540 − 32 − 48 = 460, so 1fr = 153.3 and the rows are 153 / 77 / 77 / 153.
- Content summed from the type roles at these cell widths: ticket ≈ 312 and quotes ≈ 317 in a 353 px cell; consent ≈ 360 and audiences ≈ 270 in a 230 px cell.
- So every page tile clips its own foot, "Sample" included: 153 against 312/317, and 246 against 360/270.
- With the last row `auto`, that row takes 317 px. The index keeps 2fr + 32 = (460 − 317)/2 × 2 + 32 = **175 px**. Its padding, caption and gap need 48 + 110 + 16 = 174, which leaves the chart about 1 px to land in.
- Consent drops to 123 px.

So I did not set the last row `auto`. Instead I added a short-window block in globals.css, from md and under 700 px tall, scroll tree only:
- The bento is laid by its content in two bands, rows `auto` and no row spans: [index, consent] and [audiences, ticket, quotes].
- The stage grows to hold the bento. It stays `sticky top-0`, its top 100svh is the first screen, and the room's layer is absolute over it.
- The section becomes `height: auto` plus a 90svh spacer (`data-landing-track-spacer`, `hidden` elsewhere). The hook's travel (track − stage) is still 90svh.
- The chart's slot is absolute at the foot of the index's free area, so its measured size never feeds the band it is measured in. Without this, any band height from 360 to 430 px would be a stable fixed point that depends on resize history.
- At 1000 × 540 the bands come to about 360 and 317 px: 16 + 360 + 16 + 317 + 16 = **725 px**. The index's free area is 360 − 174 = 186, so the 1000 × 380 band lands as **489 × 186**.
- At the end of the travel, band one is whole, and band two shows its top 148 px (392 → 540) and scrolls in next. Nothing clips.
- Windows 700 px tall or more are untouched.

**#8 — the ease.** e = 1 − (1 − p)². At 1440 × 900 the travel is 810 px:
- A 100 px notch leaves the words at 42 % (cubic: 18 %).
- The words go at **183 px** (p = 1 − √0.6 = 0.2254), against 127 for the cubic.
- The last tile is whole at **695 px** (p = 1 − √0.02 = 0.8586), so 115 px of the track are still (cubic: 220).

At 540 tall the travel is 486 px: the words go at 110 px (cubic: 76) and the last tile is whole at 417 px. The test pins all of these on the real curve.

**#11 — the static bento.**
- `STATIC_GRID = 'grid w-full auto-rows-min grid-cols-8 gap-4 p-4'`: no `h-svh`, no `grid-rows-[…]`.
- `STATIC_PLACE` has the same columns and **no row spans**, so the bento is two bands with aligned edges.
- The static index cell carries `[&_[data-landing-index-value]]:text-display`. Compiled with the repo's Tailwind 4.3.3 this gives `.…:text-display [data-landing-index-value] { font-size: var(--text-display) … }`, specificity 0-2-0 over the span's `text-title`.
- The no-JS rule now lays the scroll tree's bento out the same way: `height:auto; min-height:0; grid-template-rows:none; grid-auto-rows:min-content`, tiles `grid-row:auto`, the value at the display role, the spacer `display:none`, the room's layer in the flow.
- Estimate at 1440 × 900: bands max(index 162, consent 268) = 268 and max(ticket 312, quotes 297, audiences 218) = 312. The bento is 628 px instead of 900, the index cell is 1052 × 268 instead of 1050 × 580, and the ticket no longer cuts its "Sample" (it does in audit/en-1440-reduced-full.png).
- The scroll tree's grid string is pinned unchanged. There is still one `[data-chart]`.

**#12 — the footer and the phone header.**
- SiteFooter takes two new optional props. `signInLabel` links to routes.auth.login and `pricesLabel` to routes.prices. Each leads the row in its own `inline-flex` span with a trailing `·`, and carries `data-footer-lead="login|prices"`.
- Only LandingFrame passes them, with `nav('items.login')` and `landing('header.nav.prices')`. The landing's row reads: Sign in · Price index · Method · Contact · Privacy · …
- Header: `col-start-3` on `[data-signed-out-doors]`, and `h-11 px-3` on the ghost Button (tailwind-merge replaces the stock `h-8 px-2.5`).
- At 390: 390 − 32 (px-4) − 16 (two gap-2) = 342. The lockup's min-content is 209, so column 3 gets 133 and Sign in (≈ 70 px) ends at the right gutter, x = 374. That puts it about 79 px clear of the lockup.

**#13 — hero part.**
- The consent tile now draws `tiles.yourProvider` ("Your provider" / "Sağlayıcınız") in place of `common.provider.<code>` ("Azure AI Foundry"), with a new hook `data-landing-provider-role`.
- A new test checks that none of the product's provider names appear in the tile, in EN and TR.
- The quotes title already comes from the key ("Offers and agreed prices"); only the comment changed.
- hero-tiles draws no letter, so nothing else changed.

**#14 — the flag and the failsafe.**
- `useEffect(() => { document.documentElement.dataset.hydrated = '' }, [])` in HeroScene, placed before the reduced/scroll branch so both trees run it.
- globals.css adds `@keyframes landing-failsafe { to { opacity: 1; translate: 0 0 } }` and, inside `no-preference`, `html:not([data-hydrated]) :is(<the five hold rules>) { animation: landing-failsafe 0s linear 6s both }`.
- The targets are exactly the stylesheet's existing "held at nothing until data-lit" selectors:
  - `[data-landing-how-lit]:not([data-lit]) .landing-how-enter`
  - `[data-landing-section="who"] :is([data-landing-reader], [data-landing-who-title]):not([data-lit]) .landing-rise`
  - `.landing-lit[data-lit-on="view"]:not([data-lit]) > span > span`
  - the desk's path steps
  - the letter's arrow and state
- The test asserts that each target is an existing `opacity: 0` hold rule.

## For lane E

### e2e/journeys/landing.spec.ts

1. **`expectBackdrop` (line 221) — only if a short md window is ever measured.** Today's calls are at 1440 × 810 and 390 × 844, so nothing breaks as is. Replace line 225 and the md branch:

```ts
  expect(Math.round(at.band.bottom), 'touching the foot of the stage\'s first screen').toBe(Math.round(Math.min(at.stage.bottom, at.stage.top + at.vh)))
```
```ts
  if (at.vw >= 768) {
    // Since part 1g the text bends into the visual: under the centred text columns the candles stay below Request
    // access; the latest, highest candles at the right rise into the room, but never into the h1. A short stage (under
    // 700 px) keeps the plot at 42 % (the audit of 17 Oct 2026, rank 7), so the blend is the tall stage's.
    expect(at.candleTopCentre ?? at.candleTop!, 'under the text columns no candle reaches above Request access').toBeGreaterThan(at.ctaBottom)
    expect(at.candleTop!, 'the rising right side stays below the h1').toBeGreaterThan(at.h1Bottom)
    if (at.vh >= 700) expect(at.candleTop!, 'and does rise into the room: the blend').toBeLessThan(at.ctaBottom)
  } else {
```

2. **Test "four sections in order, and the hero is an h1"** (line 291). Append:

```ts
    // The first screen's line is the hero's own (the audit of 17 Oct 2026, rank 6); `landing.lede` is the closing's h2, once.
    await expect(section(page, 'hero').locator('[data-landing-hero-text] > p').first()).toHaveText(msg(locale, 'landing', 'hero.lede'))
    await expect(page.getByText(msg(locale, 'landing', 'lede'), { exact: true }), 'the closing\'s message is not repeated on the first screen').toHaveCount(1)
```

3. **Test "(g) the provider door…"** (line 480). The comment "the page's one door to /series" is stale. Make it `// Prices: the header's link (the footer's row carries the second since rank 12).` Keep the header-scoped count at 1. Add a new test after it:

```ts
  test('(g) the footer\'s row starts with Sign in and Price index — the header\'s words, for when the header has scrolled away', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const links = page.getByRole('contentinfo').locator('p').nth(1).getByRole('link')
    await expect(links.nth(0)).toHaveText(msg(locale, 'nav', 'items.login'))
    await expect(links.nth(0)).toHaveAttribute('href', `/${locale}${routes.auth.login}`)
    await expect(links.nth(0)).toHaveAttribute('data-footer-lead', 'login')
    await expect(links.nth(1)).toHaveText(msg(locale, 'landing', 'header.nav.prices'))
    await expect(links.nth(1)).toHaveAttribute('href', `/${locale}${routes.prices}`)
    await expect(links.nth(1)).toHaveAttribute('data-footer-lead', 'prices')
    await expect(links.nth(2), 'then the row as every page has it').toHaveAttribute('href', `/${locale}${routes.method}`)
    for (const a of await links.all()) expect(await a.evaluate((e) => getComputedStyle(e).textDecorationLine)).toBe('none')
    // Only the landing passes them: the sign-in page's footer is the one it was.
    await page.goto(`/${locale}${routes.auth.login}`)
    await expect(page.getByRole('contentinfo').locator('[data-footer-lead]')).toHaveCount(0)
  })
```

4. **Test "(i) the first scroll…"** (line 717). After the tiles' order assertion, add:

```ts
    // The consent tile names the provider by its role (rank 13), never a provider's name.
    await expect(hero.locator('[data-landing-tile="consent"] [data-landing-provider-role]')).toHaveText(msg(locale, 'landing', 'tiles.yourProvider'))
    await expect(hero.locator('[data-landing-tile="consent"]')).not.toContainText('Azure AI Foundry')
```

and, as a new test in the same describe:

```ts
  test('(i) hydration: the landing sets data-hydrated on <html>, so the failsafe never fires on a live page', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    await expect(page.locator('html')).toHaveAttribute('data-hydrated', '')
  })
```

5. **Test "(i) the static hero"** (reduced, line 1168). After the `firstTop >= layerBottom` assertion (line 1196), add:

```ts
    // Laid by its content (the audit of 17 Oct 2026, rank 11): not a screen tall, two bands whose edges line up, no tile
    // cutting its own content, and the index tile shows its number at the display role.
    const bento = await hero.locator('[data-landing-tiles]').evaluate((grid) => {
      const cells = Array.from(grid.querySelectorAll<HTMLElement>(':scope > [data-landing-tile]')).map((el) => ({ slug: el.dataset.landingTile!, r: el.getBoundingClientRect(), clipped: el.scrollHeight > el.clientHeight + 1 }))
      const at = Object.fromEntries(cells.map((c) => [c.slug, { top: Math.round(c.r.top), bottom: Math.round(c.r.bottom) }]))
      const value = grid.querySelector<HTMLElement>('[data-landing-tile="index"] [data-landing-index-value]')!
      return { height: grid.getBoundingClientRect().height, vh: window.innerHeight, at, clipped: cells.filter((c) => c.clipped).map((c) => c.slug), valueSize: getComputedStyle(value).fontSize }
    })
    expect(bento.height, 'not a screen tall: laid by its content').toBeLessThan(bento.vh)
    expect([bento.at.consent.top, bento.at.consent.bottom], 'band one: the index and consent').toEqual([bento.at.index.top, bento.at.index.bottom])
    expect([bento.at.audiences.top, bento.at.quotes.top], 'band two: audiences, ticket and quotes').toEqual([bento.at.ticket.top, bento.at.ticket.top])
    expect(bento.clipped, 'no tile cuts its own content, "Sample" included').toEqual([])
    expect(bento.valueSize, 'the index value at the display role').toBe('24px')
```

6. **`/ at 390` describe** (line 1269). Add:

```ts
  test('(e) the phone header: Sign in at the right gutter, 44 px tall, apart from the lockup', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const box = await page.locator('header[data-landing-header]').evaluate((h) => {
      const lockup = h.querySelector('[data-wordmark]')!.getBoundingClientRect()
      const signIn = h.querySelector('[data-signed-out-doors] a')!.getBoundingClientRect()
      return { right: signIn.right, height: signIn.height, gap: signIn.left - lockup.right, edge: document.documentElement.clientWidth - parseFloat(getComputedStyle(h).paddingRight) }
    })
    expect(Math.abs(box.right - box.edge), 'at the right gutter (rank 12)').toBeLessThanOrEqual(1)
    expect(box.height, 'the landing\'s 44 px target').toBeGreaterThanOrEqual(44)
    expect(box.gap, 'not read as part of the lockup').toBeGreaterThan(40)
  })
```

7. **A new describe for the founder's pane** (before "a stranger with no theme cookie", line 1333):

```ts
test.describe('/ at 1000 × 540 (the founder\'s pane)', () => {
  test.use({ viewport: { width: 1000, height: 540 } })

  test('(i) no candle under the never line: a short band keeps the plot at 42 %', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const hero = section(page, 'hero')
    await expect(hero.locator('[data-chart][data-landing-figure]')).toHaveAttribute('data-reveal', 'done', { timeout: 10_000 })
    const inked = await hero.evaluate((root) => {
      const never = root.querySelector<HTMLElement>('[data-landing-hero-text]')!.lastElementChild!
      const range = document.createRange()
      range.selectNodeContents(never)
      const line = range.getBoundingClientRect()
      const canvas = root.querySelector('canvas')!
      const box = canvas.getBoundingClientRect()
      const sx = canvas.width / box.width
      const sy = canvas.height / box.height
      const d = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
      let n = 0
      for (let y = Math.max(0, Math.floor((line.top - box.top) * sy)); y < Math.min(canvas.height, Math.ceil((line.bottom - box.top) * sy)); y++)
        for (let x = Math.max(0, Math.floor((line.left - box.left) * sx)); x < Math.min(canvas.width, Math.ceil((line.right - box.left) * sx)); x++) if (d[(y * canvas.width + x) * 4 + 3]! > 0) n++
      return n
    })
    expect(inked, 'no painted pixel of the chart under the never line (rank 7)').toBe(0)
  })

  test('(i) the short window: the bento runs past the screen, laid by its content; nothing clips; the travel is still 90svh', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const hero = section(page, 'hero')
    await expect(hero).toHaveAttribute('data-landing-hero', 'scroll')
    const laid = await hero.evaluate((el) => {
      const stage = el.querySelector<HTMLElement>('[data-landing-stage]')!
      const spacer = el.querySelector<HTMLElement>('[data-landing-track-spacer]')!
      return { travel: (el as HTMLElement).offsetHeight - stage.offsetHeight, spacer: spacer.offsetHeight, stage: stage.offsetHeight, vh: window.innerHeight, position: getComputedStyle(stage).position }
    })
    expect(laid.position).toBe('sticky')
    expect(Math.abs(laid.travel - laid.vh * 0.9), 'the travel is still 90svh').toBeLessThan(1)
    expect(Math.abs(laid.spacer - laid.vh * 0.9)).toBeLessThan(1)
    expect(laid.stage, 'the stage holds the whole bento: taller than the screen').toBeGreaterThan(laid.vh)

    await hero.evaluate((el) => {
      const stage = el.querySelector<HTMLElement>('[data-landing-stage]')!
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY + (el as HTMLElement).offsetHeight - stage.offsetHeight)
    })
    await expect(hero).toHaveAttribute('data-landing-morph', 'end')
    const end = await hero.evaluate((el) => {
      const s = el.querySelector('[data-landing-chart-slot]')!.getBoundingClientRect()
      const c = el.querySelector('[data-chart]')!.getBoundingClientRect()
      const cells = Array.from(el.querySelectorAll<HTMLElement>('[data-landing-tiles] > [data-landing-tile]')).map((t) => ({ slug: t.dataset.landingTile!, r: t.getBoundingClientRect(), clipped: t.scrollHeight > t.clientHeight + 1 }))
      const at = Object.fromEntries(cells.map((t) => [t.slug, { top: Math.round(t.r.top), bottom: Math.round(t.r.bottom) }]))
      return { off: Math.max(Math.abs(c.left - s.left), Math.abs(c.top - s.top), Math.abs(c.right - s.right), Math.abs(c.bottom - s.bottom)), slotH: s.height, at, clipped: cells.filter((t) => t.clipped).map((t) => t.slug), vh: window.innerHeight }
    })
    expect(end.off, 'the chart lands in the slot').toBeLessThanOrEqual(4)
    expect(end.slotH, 'with room to read it (about 186 px)').toBeGreaterThan(120)
    expect(end.at.index.bottom, 'band one whole on screen at the end of the travel').toBeLessThanOrEqual(end.vh)
    expect([end.at.consent.top, end.at.consent.bottom]).toEqual([end.at.index.top, end.at.index.bottom])
    expect([end.at.audiences.top, end.at.quotes.top]).toEqual([end.at.ticket.top, end.at.ticket.top])
    expect(end.clipped, 'no tile cuts its own content, "Sample" included').toEqual([])
  })
})
```

8. **Optional, on a production build only (the orchestrator's skeleton check).** In dev, CSS also rides `/_next/static/chunks/`, so block `.js` only:

```ts
  test('(i) without hydration the held parts show by 6 s (the failsafe, rank 14)', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await page.route(/\/_next\/static\/chunks\/.*\.js(?:\?|$)/, (r) => r.abort())
    await page.goto(`/${locale}`)
    await expect(page.locator('html')).not.toHaveAttribute('data-hydrated')
    const held = page.locator('section[data-landing-section="who"] .landing-rise').first()
    await expect.poll(() => held.evaluate((e) => getComputedStyle(e).opacity), { timeout: 10_000 }).toBe('1')
  })
```

Counts unchanged:
- ONE `data-variant="default"`: the footer leads are InlineLinks, not buttons.
- TWO `a[data-landing-cta="request-access-outline"]`.
- ONE `[data-chart]`.
- The header's `[data-signed-out-doors]` still holds one link.
- `header a[data-landing-nav-link="prices"]` is still 1.

e2e/budgets.ts P01 (`home`, census `page`): the footer gains two links. If the census counts footer links, re-measure.

### docs/ui-rules.md §5 records

- **Part 7 · the hero's own line (17 Oct 2026, the audit, rank 6).** The first screen's second line was the closing's h2, "Transfer the AI commitment you won't use.", so two of its three lines said the same thing and a buyer found nothing for them. The hero now reads `landing.hero.lede`, which speaks to a seller and a buyer. `landing.lede` stays the closing's h2, once on the page.
- **Part 7 · the plot's top keys on height too (rank 7).** In the founder's 1000 × 540 pane a green candle ran through the never line (y 373–398 against 370–388). `plotTop(width, height)` keeps 22 % only for a band at least 768 px wide and 434 px tall, which from md means a stage of 700 px or more (0.62 × 700). Below that it is 42 %: the candle sits at 409–425 and every candle under the line's span starts at 408 or lower. Tall windows keep the founder's "bend into the visual".
- **Part 7 · the short window's bento (rank 7).** Under 700 px tall, from md, the 1 : ½ : ½ : 1 bento cut every page tile's foot, "Sample" included. The proposed last row `auto` would have left the index 175 px, less than its caption needs, so the chart would land in nothing. There the bento is laid by its content in two bands and runs past the screen. The stage grows to it and the track adds a 90svh spacer, so the travel is unchanged. At 1000 × 540 the chart lands as 489 × 186 in a 725 px bento.
- **Part 7 · the first scroll's ease is a square (rank 8).** The cubic hid Request access after 127 px (76 px at 540 tall), often before its own entrance had finished. e = 1 − (1 − p)² leaves the words at 42 % after one notch. They go at 183 px, the last tile is whole at 695 px, and only 115 px of the track are still.
- **Part 7 · the static bento (rank 11).** Under reduced motion and without JavaScript, the index cell was a 1050 × 580 dark box with four small lines in its corner, which read as a failed load. The static bento is now laid by its content (`auto-rows-min`, no screen height, no row spans) in two bands, and the caption's value is set at the display role. The scroll tree is unchanged, and the page still has one chart.
- **Part 7 · Sign in and Price index past the first screen (rank 12).** The overlay header scrolls away. The landing's footer row now starts with "Sign in" and "Price index", the header's own words, through two optional SiteFooter labels that no other page passes. On a phone, Sign in sits in the header's third column at 44 px, at the right gutter rather than beside the lockup.
- **Part 7 · the provider by its role (rank 13).** A named provider's dated, signed approval on the front door reads as a claim to that provider's counsel. The bento's consent tile now names "Your provider" (`landing.tiles.yourProvider`). The quotes board is "Offers and agreed prices".
- **Part 7 · the hydration failsafe (rank 14).** Five parts of the page wait at nothing until <LitOnView> lights them, and with JavaScript slow or failed the readers' doors stayed invisible. The hero's first effect sets `data-hydrated` on <html>. While it is missing, each held part runs a zero-length animation at 6 s that lands on its visible state. The h1's letters light on load in CSS and are not in the rule.

## Commands (verbatim results)

```
$ NODE_OPTIONS=--max-old-space-size=1536 npx vitest run tests/unit/landing/hero-scene.test.ts tests/unit/landing/hero-tiles.test.ts tests/unit/landing/chart-geometry.test.ts
 RUN  v5.0.0 /Users/cagancaliskan/Desktop/T&E/exchangeof-ai
 Test Files  3 passed (3)
      Tests  167 passed (167)
   Start at  23:27:23
   Duration  418ms (transform 46%, import 34%, tests 19%, worker 1%)

$ NODE_OPTIONS=--max-old-space-size=1536 npx eslint components/landing/hero-scene.tsx components/landing/use-scroll-progress.ts components/landing/index-chart.tsx lib/landing/chart-geometry.ts components/landing/hero-tiles/*.tsx components/landing/landing-header.tsx components/landing/landing-frame.tsx components/app/site-footer.tsx "app/[locale]/page.tsx" tests/unit/landing/hero-scene.test.ts tests/unit/landing/hero-tiles.test.ts tests/unit/landing/chart-geometry.test.ts
eslint exit 0   (no output)
```

The geometry was checked against the real sample with `node --experimental-strip-types` on a scratch script (scratchpad/lane-a/geo2.mts):
- 1000 × 540: the x 626–642 candle top is 409 (was 373); the minimum top under x 309–691 is 408; under Request access it is 449; the highest is 320 at x 972.

The Tailwind class output was checked with the repo's `@tailwindcss/postcss` 4.3.3 on a scratch input. No dev server, build, typecheck, Playwright, full suite or perimeter suite was run. Nothing was started, so nothing needed stopping.

## Deviations

1. **#7 bento: the last row `auto` was not applied.** The arithmetic above shows it leaves the index 175 px and the chart about 1 px. I used the short-window block instead (two content bands, the stage grows, a 90svh spacer). This changes the end-of-track composition in the founder's 1000 × 540 pane, from the five-cell stagger to two bands that run past the fold. **Pending the founder's line.** The tall-window bento is untouched.
2. **#11: "the index cell content-height".** The cell is as tall as its band, which consent sets (268 against the index's 162 at 1440). A literally content-high cell (`self-start`) would leave a 106 px hole beside consent. I also dropped the row spans in the static tree: with content rows, the 3/2/2 spans leave edges 16 px apart, which read as a mistake.
3. **#13: the consent tile keeps the instrument line "Azure provisioned throughput".** The brief replaces the provider's name only. The tile still ties that instrument to "Provider approved · Signed 4 Sep 2026", so if counsel wants no provider inferable, drop that line too (one `<span>` in consent.tsx).
4. **#14: the failsafe targets five selectors, not three, and not the bare `.landing-lit > span > span`.** `html:not([data-hydrated]) .landing-lit > span > span` (0-2-3) outranks the h1's load rule `.landing-lit:not([data-lit-on="view"]) > span > span` (0-2-2). It would have replaced the h1's letter-lighting before hydration and replayed it as a flash. The rule targets the view-lit hold rule exactly, plus the two who-picture hold rules (the desk's path, the letter's arrow and state), which also wait at nothing for `data-lit`. The failsafe was placed before the how block so the how test's CSS slice and the who test's first-`no-preference` slice are unaffected (both read statically, not run).
5. **#8: `easeOutQuart` renamed to `easeOutQuad`.** Its only importer is hero-scene.test.ts.
6. **chart-geometry STAGES: the new line's counts are estimates** (EN 1/1/2, TR 2/2/3 at 1440/1000/390) until the captures measure them. Every stage check still passes with them.
7. **Observed, not fixed (outside the items):**
   - The scroll tree's bento also clips at 700 px tall and above. At 1440 × 900 row four is 273 px against the ticket's ≈ 312 (stacked, because its content box is 470 px, under the 512 px `@lg` where the figures go beside the words). The ticket's "Sample" is cut, as audit/en-1440-reduced-full.png shows. At 1280 × 720 the row is 213.
   - A follow-up could switch the ticket's wide composition at `@md` (448), which would make it ≈ 198 px at 1440.
   - Also: without JavaScript the scroll tree's bento is served `inert` and `aria-hidden` (the initial `covered`). That is pre-existing.
8. **21st.dev.** These are fixes to existing hand-written landing parts (layout, a label, a guard), not new UI, so no catalog search was run.
