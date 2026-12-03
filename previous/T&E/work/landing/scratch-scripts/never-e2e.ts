
  // ── "never" (part 4, 17 Oct 2026): the page's second dark island — four promises lit line by line ──────────────

  test('(i) "never": the second dark island — four promises light line by line when reached, one outline door; solid at once under reduced motion', async ({ page }, testInfo) => {
    const locale = localeOf(testInfo.project.name)
    await openLanding(page, locale)
    const never = section(page, 'never')
    const KEYS = ['money', 'keys', 'consent', 'price'] as const

    // Right after the who section, dark again: stamped `data-theme="dark"`, on the how island's ground, straight edges.
    const names = await page.locator('main[data-landing] section[data-landing-section]').evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-section')))
    expect(names.indexOf('never'), 'the never section follows the who section').toBe(names.indexOf('who') + 1)
    await expect(never).toHaveAttribute('id', 'never')
    await expect(never, 'the second dark island').toHaveAttribute('data-theme', 'dark')
    const grounds = await page.evaluate(() => ['how', 'never'].map((n) => getComputedStyle(document.querySelector(`section[data-landing-section="${n}"]`)!).backgroundColor))
    expect(grounds[1], 'the how island\'s ground').toBe(grounds[0])
    const clipped = await never.evaluate((root) => [root, ...Array.from(root.querySelectorAll('*'))].filter((el) => getComputedStyle(el).clipPath !== 'none').length)
    expect(clipped, 'no ellipse: straight edges like the hero and how islands').toBe(0)
    await expect(never.getByRole('heading', { level: 2 })).toHaveAccessibleName(msg(locale, 'landing', 'neverDo.title'))

    // The four lines, in order, each one run of lit letters named by its sentence.
    const lines = never.locator('[data-landing-never-line]')
    expect(await lines.evaluateAll((els) => els.map((e) => e.getAttribute('data-landing-never-line')))).toEqual([...KEYS])
    for (const key of KEYS) {
      const p = never.locator(`[data-landing-never-line="${key}"] p`)
      await expect(p, `${key}: one line`).toHaveCount(1)
      await expect(p.locator('.landing-lit'), `${key}: its letters`).toHaveCount(1)
      await expect(p.locator('.landing-lit')).toHaveAttribute('data-lit-on', 'view')
      expect(await p.locator('.sr-only').textContent(), `${key}: the sentence, word for word`).toBe(msg(locale, 'landing', `neverDo.${key}`))
    }

    // Below the fold the block waits unlit: every letter, the h2's and the lines', at nothing; the door at nothing.
    const block = never.locator('[data-landing-never-lit]')
    await expect(block).toHaveCount(1)
    await expect(block, 'unlit while below the fold').not.toHaveAttribute('data-lit')
    const opacities = () => never.locator('.landing-lit > span > span').evaluateAll((els) => els.map((e) => getComputedStyle(e).opacity))
    expect((await opacities()).every((o) => o === '0'), 'every letter waits at nothing').toBe(true)
    const doorOpacity = () => never.locator('[data-landing-never-door]').evaluate((e) => getComputedStyle(e).opacity)
    expect(await doorOpacity(), 'the door waits').toBe('0')

    // Reached: the section's top just above the lit line (65 % of the viewport). The block is lit, the four runs start
    // 0 / 350 / 700 / 1050 ms after the trigger (each line's earliest letter), and every letter is solid within 3 s.
    await never.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.6))
    await expect(block, 'reached').toHaveAttribute('data-lit', '', { timeout: 1_500 })
    const starts = await lines.evaluateAll((els) =>
      els.map((li) => Math.round(Math.min(...Array.from(li.querySelectorAll('.landing-lit > span > span')).map((e) => parseFloat(getComputedStyle(e).animationDelay))) * 1000)),
    )
    expect(starts, 'line by line, not all at once').toEqual([0, 350, 700, 1050])
    await expect.poll(async () => (await opacities()).every((o) => o === '1'), { message: 'every letter solid', timeout: 3_000 }).toBe(true)
    await expect.poll(doorOpacity, { message: 'the door has risen in', timeout: 3_000 }).toBe('1')

    // One door: the landing's outline Button to the method page's fees — 44 px, never a request-access door.
    await expect(never.locator('a, button, input, select, textarea, [data-slot="button"]'), 'nothing to press but the door').toHaveCount(1)
    const door = never.locator('a[data-landing-link="fees"]')
    await expect(door).toHaveCount(1)
    await expect(door).toHaveAttribute('data-slot', 'button')
    await expect(door).toHaveAttribute('data-variant', 'outline')
    await expect(door).toHaveAttribute('href', `/${locale}${routes.method}#fees`)
    await expect(door).toHaveText(msg(locale, 'landing', 'neverDo.fees'))
    await expect(door).not.toHaveAttribute('data-landing-cta')
    expect((await door.evaluate((e) => e.getBoundingClientRect().height)) >= 44 - 0.5, 'a 44 px door').toBe(true)
    await expect(page.locator('main a[data-landing-cta="request-access-outline"]')).toHaveCount(2)

    // Under reduced motion: every letter and the door there at once, unanimated, without scrolling.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openLanding(page, locale)
    const still = await section(page, 'never')
      .locator('.landing-lit > span > span, .landing-rise')
      .evaluateAll((els) => els.map((e) => ({ o: getComputedStyle(e).opacity, a: getComputedStyle(e).animationName })))
    const letters = ['title', ...KEYS].reduce((n, k) => n + Array.from(msg(locale, 'landing', `neverDo.${k}`).replace(/ /g, '')).length, 0)
    expect(still, 'every letter of the h2 and the four lines, and the door').toHaveLength(letters + 1)
    expect(still.filter((x) => x.o !== '1'), 'every letter and the door at opacity 1 at once').toEqual([])
    expect(still.filter((x) => x.a !== 'none'), 'no animation under reduced motion').toEqual([])
  })
