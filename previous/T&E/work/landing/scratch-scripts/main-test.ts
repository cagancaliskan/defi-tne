  // ── "closing" (part 5, 17 Oct 2026; parts 5b, 5d, 5e and 5f the same day): the sign-off — the words at the content
  //    edge, the door and the waitlist line on one row, and under them a dot-matrix chart that writes our lockup and
  //    goes back, by itself, on a loop

  test('(i) "closing": the words at the content edge, the door and the line on one row; one aria-hidden canvas, no chart; reached, the matrix runs chart → write → hold → dissolve → chart by itself — no red, the lockup white — and pauses off screen', async ({ page }, testInfo) => {
    test.setTimeout(60_000)
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const closing = section(page, 'closing')

    // The last section, the third dark island on the hero's ground, named by the lede.
    const names = await page.locator('main[data-landing] section[data-landing-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-section')))
    expect(names[names.length - 1], 'the closing is the last section').toBe('closing')
    expect(names.indexOf('closing'), 'right after the readers').toBe(names.indexOf('who') + 1)
    await expect(closing).toHaveAttribute('id', 'closing')
    await expect(closing, 'a dark island in both themes').toHaveAttribute('data-theme', 'dark')
    const grounds = await page.evaluate(() => ['hero', 'closing'].map((n) => getComputedStyle(document.querySelector(`section[data-landing-section="${n}"]`)!).backgroundColor))
    expect(grounds[1], 'the hero\'s ground').toBe(grounds[0])
    await expect(closing.getByRole('heading', { level: 2 })).toHaveAccessibleName(msg(locale, 'landing', 'lede'))

    // In the flow: no track, no `position: sticky` (nor fixed) anywhere in the section; the stage at least one screen.
    const flow = await closing.evaluate((root) => ({
      pinned: [root, ...Array.from(root.querySelectorAll('*'))]
        .filter((el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position))
        .map((el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el).position}`),
      stage: root.querySelector('[data-landing-closing-stage]')!.getBoundingClientRect().height,
      vh: window.innerHeight,
      clock: root.hasAttribute('data-landing-closing-phase') || (root as HTMLElement).style.getPropertyValue('--p') !== '',
    }))
    expect(flow.pinned, 'no position: sticky in the section').toEqual([])
    expect(flow.stage, 'the stage is at least one screen').toBeGreaterThanOrEqual(flow.vh - 1)
    expect(flow.clock, 'nothing reads the scroll').toBe(false)

    // Not reached yet: the matrix's wrapper is there and empty — the canvas mounts on the reach.
    await expect(closing.locator('[data-landing-closing-canvas]')).toHaveCount(1)
    await expect(closing.locator('canvas'), 'nothing mounted below the fold').toHaveCount(0)

    // The door and the line; NO form (the founder, 17 Oct 2026: "remove that"); the page's two outline doors stay two.
    await expect(closing.locator('a[data-landing-cta="request-access-outline"]')).toHaveCount(1)
    await expect(page.locator('main a[data-landing-cta="request-access-outline"]')).toHaveCount(2)
    await expect(closing.locator('a[data-landing-link="waitlist"]')).toHaveCount(1)
    await expect(closing.locator('form, input, [type="submit"]'), 'no form on the landing').toHaveCount(0)

    // REACHED, once: the stage's top at the screen's top. From here nothing scrolls and nothing moves the pointer.
    await recordLoop(page)
    const at = await reachClosing(page)

    // The words' reach: the letters light, the door and the waitlist line rise in.
    await expect(closing.locator('[data-landing-closing-words]')).toHaveAttribute('data-lit', '', { timeout: 2_000 })
    await expect(closing.locator('h2 .landing-lit')).toHaveAttribute('data-lit', '', { timeout: 2_000 })
    await expect
      .poll(() => closing.locator('.landing-rise').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity)), { message: 'the door and the waitlist line rise in', timeout: 2_500 })
      .toEqual(['1', '1'])

    // The band's reach: ONE canvas, a decoration — inside an aria-hidden box, no role, no chart; the page still holds one
    // chart, the hero's.
    const canvas = closing.locator('[data-landing-closing-canvas] canvas')
    await expect(canvas, 'the matrix mounts on the reach').toHaveCount(1, { timeout: 2_000 })
    await expect(closing.locator('canvas')).toHaveCount(1)
    expect(
      await canvas.evaluate((c) => {
        const hidden = c.closest('[aria-hidden="true"]')
        return !!hidden && !!hidden.closest('[data-landing-closing-canvas]') && !c.hasAttribute('role')
      }),
      'the canvas sits in an aria-hidden box inside the wrapper, with no role',
    ).toBe(true)
    await expect(closing.locator('[data-chart], [role="img"], [data-landing-figure], svg, img')).toHaveCount(0)
    await expect(page.locator('[data-chart]'), 'the landing\'s one chart is the hero\'s').toHaveCount(1)

    // CHART first: bars, the up bars the hero's green, no white cell and no red one.
    await expect
      .poll(async () => {
        const r = await matrixPixels(page)
        return r.loop === 'chart' && chartRuns(r)
      }, { message: 'the chart runs first', timeout: 2_000 })
      .toBe(true)

    // BY ITSELF — no further scroll, no pointer — within 8 s of the reach: chart → write → hold.
    await expect.poll(async () => (await loopSeen(page)).slice(0, 3), { message: 'chart → write → hold, by itself', timeout: 8_000 }).toEqual(['chart', 'write', 'hold'])
    expect(await page.evaluate(() => window.scrollY), 'nothing scrolled').toBe(at)
    // HOLD: the lockup stands, white — near-white in the canvas's middle rows in the mark and across the wordmark, none
    // above or below the lockup's place (every cell home), no green and no red.
    await expect
      .poll(async () => {
        const r = await matrixPixels(page)
        return r.loop === 'hold' && lockupStands(r)
      }, { message: 'the lockup, written in white', timeout: 2_000 })
      .toBe(true)

    // Then back: dissolve → chart, the same chart again (no white, no red, the green bars).
    await expect.poll(async () => (await loopSeen(page)).slice(0, 5), { message: 'hold → dissolve → chart', timeout: 6_000 }).toEqual(['chart', 'write', 'hold', 'dissolve', 'chart'])
    await expect
      .poll(async () => {
        const r = await matrixPixels(page)
        return r.loop === 'chart' && chartRuns(r)
      }, { message: 'the chart again', timeout: 2_000 })
      .toBe(true)

    // THE WORDS AT ONE EDGE, the figure full-bleed along the foot (the hero's grammar): the h2 and the door at the
    // content edge; the door and the waitlist line on one row; the band the stage's backdrop at its foot, from the left
    // edge to the right, max(340px, 56svh), under the words; the lockup's place under the words with air.
    const laid = await closing.evaluate((root) => {
      const stage = root.querySelector('[data-landing-closing-stage]')!.getBoundingClientRect()
      const bandEl = root.querySelector<HTMLElement>('[data-landing-closing-figure]')!
      const band = bandEl.getBoundingClientRect()
      const words = root.querySelector<HTMLElement>('[data-landing-closing-words]')!
      const box = (el: Element) => {
        const r = el.getBoundingClientRect()
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, height: r.height }
      }
      const c = root.querySelector('[data-landing-closing-canvas] canvas')!.getBoundingClientRect()
      const h2 = words.querySelector('h2')!
      const vw = document.documentElement.clientWidth
      return {
        vw,
        vh: window.innerHeight,
        stageBottom: stage.bottom,
        band: { left: band.left, right: band.right, bottom: band.bottom, height: band.height, position: getComputedStyle(bandEl).position, z: getComputedStyle(bandEl).zIndex },
        canvas: { left: c.left, right: c.right, bottom: c.bottom, height: c.height },
        wordsZ: getComputedStyle(words).zIndex,
        words: box(words),
        h2: box(h2),
        h2Lines: Math.round(h2.getBoundingClientRect().height / parseFloat(getComputedStyle(h2).lineHeight)),
        door: box(words.querySelector('a[data-landing-cta="request-access-outline"]')!),
        line: box(words.querySelector('[data-join-waitlist]')!),
        content: (vw - Math.min(vw, 1280)) / 2 + 24,
      }
    })
    expect(Math.abs(laid.h2.left - laid.content), 'the h2 at the content edge').toBeLessThanOrEqual(1)
    expect(Math.abs(laid.door.left - laid.content), 'the door at the content edge').toBeLessThanOrEqual(1)
    expect(laid.h2Lines, 'two lines at most here').toBeLessThanOrEqual(2)
    expect(laid.h2.bottom, 'the h2, then the row').toBeLessThanOrEqual(laid.door.top + 0.5)
    expect(Math.abs(laid.line.top - laid.door.top), 'the door and the waitlist line on one row').toBeLessThanOrEqual(2)
    expect(laid.line.left, 'the line beside the door, after it').toBeGreaterThanOrEqual(laid.door.right)
    expect(laid.line.right, 'inside the screen').toBeLessThanOrEqual(laid.vw)
    expect(laid.band.position, 'the band is the stage\'s backdrop, out of the flow').toBe('absolute')
    expect(Math.round(laid.band.left), 'from the left edge').toBe(0)
    expect(Math.round(laid.band.right), 'to the right edge').toBe(laid.vw)
    expect(Math.round(laid.band.bottom), 'at the stage\'s foot').toBe(Math.round(laid.stageBottom))
    expect(Math.abs(laid.band.height - Math.max(340, laid.vh * 0.56)), 'max(340px, 56svh)').toBeLessThan(1)
    expect(Number(laid.band.z), 'under the words').toBeLessThan(Number(laid.wordsZ))
    const off = (['left', 'right', 'bottom', 'height'] as const).filter((k) => Math.abs(laid.canvas[k] - laid.band[k]) > 0.5)
    expect(off, 'the canvas is the band').toEqual([])
    const lockup = await lockupOnScreen(page)
    expect(lockup.top - laid.words.bottom, 'the lockup under the words, with air').toBeGreaterThanOrEqual(24)
    expect(lockup.bottom, 'inside the band').toBeLessThanOrEqual(laid.band.bottom + 0.5)

    // OFF SCREEN the loop pauses: nothing is redrawn; BACK ON SCREEN it resumes where it was (the tape runs again).
    const before = (await loopSeen(page)).length
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.waitForTimeout(300)
    const away = await matrixHash(page)
    await page.waitForTimeout(900)
    expect(await matrixHash(page), 'off screen: not redrawn').toBe(away)
    expect((await loopSeen(page)).length, 'off screen: the clock stands').toBe(before)
    await reachClosing(page)
    await expect.poll(() => matrixHash(page), { message: 'back on screen, the tape runs', timeout: 2_000 }).not.toBe(away)
    await expect(closing.locator('canvas'), 'still one canvas').toHaveCount(1)

    // Light: no filter, few elements.
    const weight = await closing.evaluate((root) => {
      const all = Array.from(root.querySelectorAll('*'))
      return {
        elements: all.length,
        filtered: all.filter((el) => (getComputedStyle(el).filter ?? 'none') !== 'none' || el.hasAttribute('filter')).map((el) => el.tagName.toLowerCase()),
      }
    })
    expect(weight.elements, 'the matrix is one canvas, not thousands of nodes').toBeLessThan(200)
    expect(weight.filtered).toEqual([])
  })
