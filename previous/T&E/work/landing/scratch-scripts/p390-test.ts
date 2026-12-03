  test('(i) "closing" at 390: the same composition — the words at the content edge, then the band at the foot, inside the screen; the matrix writes the lockup by itself', async ({ page }, testInfo) => {
    test.setTimeout(45_000)
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const closing = section(page, 'closing')
    await recordLoop(page)
    await reachClosing(page)
    await expect(closing.locator('[data-landing-closing-canvas] canvas'), 'reached, the matrix mounts').toHaveCount(1, { timeout: 2_000 })
    await expect.poll(async () => (await loopSeen(page)).slice(0, 3), { message: 'chart → write → hold, by itself', timeout: 8_000 }).toEqual(['chart', 'write', 'hold'])
    await expect
      .poll(async () => {
        const r = await matrixPixels(page)
        return r.loop === 'hold' && lockupStands(r)
      }, { message: 'the lockup, written', timeout: 2_000 })
      .toBe(true)
    const laid = await closing.evaluate((root) => {
      const stage = root.querySelector('[data-landing-closing-stage]')!.getBoundingClientRect()
      const words = root.querySelector('[data-landing-closing-words]')!
      const m = root.querySelector('[data-landing-closing-figure]')!.getBoundingClientRect()
      const c = root.querySelector('[data-landing-closing-canvas] canvas')!.getBoundingClientRect()
      const h2 = words.querySelector('h2')!
      const parts = [h2, words.querySelector('a[data-landing-cta="request-access-outline"]')!, words.querySelector('[data-join-waitlist]')!].map((el) => el.getBoundingClientRect())
      return {
        h2Left: h2.getBoundingClientRect().left,
        h2Lines: Math.round(h2.getBoundingClientRect().height / parseFloat(getComputedStyle(h2).lineHeight)),
        doorLeft: parts[1]!.left,
        partsInside: parts.every((r) => r.left >= -0.5 && r.right <= window.innerWidth + 0.5),
        wordsBottom: words.getBoundingClientRect().bottom,
        bandTop: m.top,
        foot: Math.abs(m.bottom - stage.bottom),
        inside: c.left >= -0.5 && c.right <= window.innerWidth + 0.5,
        height: c.height,
        vh: window.innerHeight,
        pinned: [root, ...Array.from(root.querySelectorAll('*'))].filter((el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position)).length,
      }
    })
    expect(Math.abs(laid.h2Left - 24), 'the h2 at the content edge').toBeLessThanOrEqual(1)
    expect(Math.abs(laid.doorLeft - 24), 'the door at the content edge').toBeLessThanOrEqual(1)
    if (locale === 'en') expect(laid.h2Lines, 'three lines on a phone').toBeLessThanOrEqual(3)
    expect(laid.partsInside, 'the h2, the door and the line inside the screen').toBe(true)
    expect(laid.bandTop, 'the words, then the band (into its faded top at most)').toBeGreaterThanOrEqual(laid.wordsBottom - 64 - 0.5)
    expect(laid.foot, 'the band at the stage\'s foot').toBeLessThan(1)
    expect(laid.inside, 'the band inside the screen').toBe(true)
    expect(Math.abs(laid.height - Math.max(300, laid.vh * 0.52)), 'max(300px, 52svh)').toBeLessThan(1)
    expect(laid.pinned, 'nothing pinned').toBe(0)
    expect((await lockupOnScreen(page)).top - laid.wordsBottom, 'the words, then the lockup, with air').toBeGreaterThanOrEqual(24)
    expect(await page.evaluate(() => (document.scrollingElement?.scrollWidth ?? 0) - window.innerWidth), 'nothing scrolls sideways').toBeLessThanOrEqual(0)
  })
