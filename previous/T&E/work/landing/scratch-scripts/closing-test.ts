  // ── "closing" (part 5, 17 Oct 2026; parts 5b, 5d, 5e and 5f the same day; STILL since part 5g, the same day — the
  //    founder: "no animation"): the sign-off — the lockup on top, the message under it, then the door and the waitlist
  //    line; nothing moves and nothing waits to be reached

  test('(i) "closing": a still sign-off — the lockup on top, the h2 centred under it, the door and the waitlist line on one row (stacked at 390); no canvas, no chart, no form, no animation', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const closing = section(page, 'closing')

    // The last section, right after the readers, the third dark island on the hero's ground, named by the lede.
    const names = await page.locator('main[data-landing] section[data-landing-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-section')))
    expect(names[names.length - 1], 'the closing is the last section').toBe('closing')
    expect(names.indexOf('closing'), 'right after the readers').toBe(names.indexOf('who') + 1)
    await expect(closing).toHaveAttribute('id', 'closing')
    await expect(closing, 'a dark island in both themes').toHaveAttribute('data-theme', 'dark')
    const grounds = await page.evaluate(() => ['hero', 'closing'].map((n) => getComputedStyle(document.querySelector(`section[data-landing-section="${n}"]`)!).backgroundColor))
    expect(grounds[1], 'the hero\'s ground').toBe(grounds[0])
    await expect(closing.getByRole('heading', { level: 2 })).toHaveAccessibleName(msg(locale, 'landing', 'lede'))

    // One door here and two on the page; the waitlist link; no form; one picture — the lockup — and no canvas or chart:
    // the page's one chart is the hero's.
    await expect(closing.locator('a[data-landing-cta="request-access-outline"]')).toHaveCount(1)
    await expect(page.locator('main a[data-landing-cta="request-access-outline"]')).toHaveCount(2)
    await expect(closing.locator('a[data-landing-link="waitlist"]')).toHaveCount(1)
    await expect(closing.locator('form, input, [type="submit"]'), 'no form on the landing').toHaveCount(0)
    await expect(closing.locator('canvas'), 'no canvas').toHaveCount(0)
    await expect(closing.locator('[data-chart], [role="img"], [data-landing-figure], svg')).toHaveCount(0)
    await expect(page.locator('[data-chart]'), 'the landing\'s one chart is the hero\'s').toHaveCount(1)
    await expect(closing.locator('img'), 'one picture: the lockup').toHaveCount(1)

    // From md (this describe's 1440 × 810), then at 390 × 844 — the same tree, nothing to wait for.
    for (const at of [
      { width: 1440, height: 810, wide: true },
      { width: 390, height: 844, wide: false },
    ]) {
      if (!at.wide) {
        await page.setViewportSize({ width: at.width, height: at.height })
        await page.waitForTimeout(300) // the reflow settles; nothing in the section is waiting on a clock
      }
      await closing.scrollIntoViewIfNeeded()
      const lockup = closing.locator('img[data-landing-closing-lockup]')
      await expect(lockup, `${at.width}: the lockup is drawn`).toBeVisible()
      await expect.poll(() => lockup.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { message: `${at.width}: the lockup has loaded`, timeout: 5_000 }).toBe(true)

      const laid = await closing.evaluate((root) => {
        const vw = document.documentElement.clientWidth
        const all = [root, ...Array.from(root.querySelectorAll('*'))]
        const box = (el: Element) => {
          const r = el.getBoundingClientRect()
          return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width }
        }
        const img = root.querySelector<HTMLImageElement>('img[data-landing-closing-lockup]')!
        const h2 = root.querySelector('h2')!
        return {
          vw,
          pinned: all.filter((el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position)).map((el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el).position}`),
          running: (root as HTMLElement).getAnimations({ subtree: true }).length,
          named: all.filter((el) => getComputedStyle(el).animationName !== 'none').map((el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el).animationName}`),
          wider: all.filter((el) => el.getBoundingClientRect().right > vw + 0.5 || el.getBoundingClientRect().left < -0.5).map((el) => el.tagName.toLowerCase()),
          sideways: (document.scrollingElement?.scrollWidth ?? 0) - window.innerWidth,
          lockup: { ...box(img), natural: img.naturalWidth, role: img.getAttribute('role'), alt: img.getAttribute('alt'), sameOrigin: new URL(img.currentSrc || img.src).origin === location.origin },
          h2: box(h2),
          h2Lines: Math.round(h2.getBoundingClientRect().height / parseFloat(getComputedStyle(h2).lineHeight)),
          door: box(root.querySelector('a[data-landing-cta="request-access-outline"]')!),
          line: box(root.querySelector('[data-join-waitlist]')!),
        }
      })
      const w = `${at.width}`
      expect(laid.pinned, `${w}: nothing sticky or fixed`).toEqual([])
      expect(laid.running, `${w}: no animation running in the section`).toBe(0)
      expect(laid.named, `${w}: no element in the section has an animation`).toEqual([])
      expect(laid.wider, `${w}: nothing wider than the screen`).toEqual([])
      expect(laid.sideways, `${w}: the page never scrolls sideways`).toBeLessThanOrEqual(0)
      // THE LOCKUP ON TOP: loaded, same origin, alt="", no role; 640 px wide from md, the column's width on a phone;
      // centred; its bottom above the h2's top.
      expect(laid.lockup.natural, `${w}: the lockup has pixels`).toBeGreaterThan(0)
      expect(laid.lockup.sameOrigin, `${w}: same origin`).toBe(true)
      expect(laid.lockup.alt).toBe('')
      expect(laid.lockup.role, 'never a role: measure.ts would count it as a chart').toBeNull()
      expect(Math.abs(laid.lockup.width - Math.min(640, laid.vw - 48)), `${w}: 640 px, or the column's width`).toBeLessThanOrEqual(1)
      expect(Math.abs((laid.lockup.left + laid.lockup.right) / 2 - laid.vw / 2), `${w}: the lockup centred`).toBeLessThanOrEqual(2)
      expect(laid.lockup.bottom, `${w}: the lockup, then the h2`).toBeLessThanOrEqual(laid.h2.top + 0.5)
      // THE MESSAGE, centred on the screen's axis: two lines from md, three on an English phone (Turkish may take four).
      expect(Math.abs((laid.h2.left + laid.h2.right) / 2 - laid.vw / 2), `${w}: the h2 centred`).toBeLessThanOrEqual(2)
      if (at.wide) expect(laid.h2Lines, `${w}: two lines`).toBeLessThanOrEqual(2)
      else if (locale === 'en') expect(laid.h2Lines, `${w}: three lines on a phone`).toBeLessThanOrEqual(3)
      // THE ROW under the h2: the door and the waitlist line on one row from md, the line under the door at 390.
      expect(laid.h2.bottom, `${w}: the h2, then the row`).toBeLessThanOrEqual(Math.min(laid.door.top, laid.line.top) + 0.5)
      if (at.wide) {
        expect(Math.abs(laid.line.top - laid.door.top), `${w}: the door and the waitlist line on one row`).toBeLessThanOrEqual(2)
        expect(laid.line.left, `${w}: the line beside the door, after it`).toBeGreaterThanOrEqual(laid.door.right)
      } else {
        expect(laid.line.top, `${w}: stacked — the line under the door`).toBeGreaterThanOrEqual(laid.door.bottom - 0.5)
      }
      expect(Math.abs((laid.door.left + laid.door.right) / 2 - laid.vw / 2) <= 2 || at.wide, `${w}: on a phone the door is centred on its own line`).toBe(true)
    }
  })
