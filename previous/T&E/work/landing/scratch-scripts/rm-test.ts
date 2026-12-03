  test('(i) the closing under reduced motion: the same composition, nothing sticky, the lockup painted at once — white — and still', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const closing = section(page, 'closing')
    // At once — before it is reached: the matrix mounts and paints the lockup, no loop.
    await expect(closing.locator('[data-landing-closing-canvas] canvas'), 'the matrix, at once').toHaveCount(1, { timeout: 2_000 })
    await expect(closing.locator('[data-landing-closing-canvas]'), 'no loop: still').toHaveAttribute('data-loop', 'still')
    const pinned = await closing.evaluate((root) =>
      [root, ...Array.from(root.querySelectorAll('*'))]
        .filter((el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position))
        .map((el) => `${el.tagName.toLowerCase()} ${getComputedStyle(el).position}`),
    )
    expect(pinned, 'nothing pinned').toEqual([])
    // The same band as with motion, at the stage's foot; the lockup under the words.
    await reachClosing(page)
    const band = await closing.evaluate((root) => {
      const stage = root.querySelector('[data-landing-closing-stage]')!.getBoundingClientRect()
      const b = root.querySelector('[data-landing-closing-figure]')!.getBoundingClientRect()
      return { foot: Math.abs(b.bottom - stage.bottom), height: b.height, vh: window.innerHeight, words: root.querySelector('[data-landing-closing-words]')!.getBoundingClientRect().bottom }
    })
    expect(band.foot, 'at the stage\'s foot').toBeLessThan(1)
    expect(Math.abs(band.height - Math.max(340, band.vh * 0.56)), 'max(340px, 56svh)').toBeLessThan(1)
    expect((await lockupOnScreen(page)).top - band.words, 'the lockup under the words, with air').toBeGreaterThanOrEqual(24)
    await expect.poll(async () => lockupStands(await matrixPixels(page)), { message: 'the lockup, standing', timeout: 2_000 }).toBe(true)
    // Still: nothing is redrawn differently, nothing runs.
    await page.waitForTimeout(300)
    const first = await matrixHash(page)
    await page.waitForTimeout(900)
    expect(await matrixHash(page), 'still: nothing animates').toBe(first)
    await expect(closing.locator('[data-landing-closing-canvas]')).toHaveAttribute('data-loop', 'still')
    // The words solid at once, nothing waiting to rise.
    const parts = await closing.locator('.landing-rise, h2 .landing-lit > span > span').evaluateAll((els) => els.map((e) => ({ o: getComputedStyle(e).opacity, a: getComputedStyle(e).animationName })))
    expect(parts.filter((x) => x.o !== '1'), 'every part at opacity 1').toEqual([])
    expect(parts.filter((x) => x.a !== 'none'), 'no animation under reduced motion').toEqual([])
  })
