import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { ROUTES } from './routes'

/* Act 0 covers the page for about a second on a first visit. Anything that asserts on
   what is underneath has to wait for it, or the assertion races the curtain. */
async function settled(page: import('@playwright/test').Page) {
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-booting'), null, {
    timeout: 8000,
  })
}

/* ---- zero third-party requests, asserted rather than believed ------------
   §16: "zero third-party requests, asserted in CI so it cannot regress quietly." This is
   the claim /security makes to a security reviewer, so it is the one claim that must not
   be able to rot. */
for (const r of ROUTES) {
  test(`${r.name}: every request is same-origin`, async ({ page, baseURL }) => {
    const foreign: string[] = []
    page.on('request', (req) => {
      const u = new URL(req.url())
      if (u.origin !== new URL(baseURL!).origin && u.protocol !== 'data:') foreign.push(req.url())
    })
    await page.goto(r.path, { waitUntil: 'networkidle' })
    await settled(page)
    expect(foreign, `third-party requests from ${r.path}`).toEqual([])
  })
}

/* ---- no inline script, so the strict CSP in §12 actually holds ---------- */
for (const r of ROUTES) {
  test(`${r.name}: no executable inline script`, async ({ page }) => {
    await page.goto(r.path)
    await settled(page)
    const inline = await page.evaluate(
      () =>
        [...document.scripts].filter(
          (s) => !s.src && s.type !== 'application/ld+json',
        ).length,
    )
    expect(inline, 'script-src is self with no unsafe-inline; an inline script would be blocked').toBe(0)
  })
}

/* ---- correct with JavaScript disabled ----------------------------------
   The audit's defect E: the prototype's central sentence was invisible without JS, along
   with the whole dispersion chart. The animate-away pattern is what makes this structural
   rather than remembered, and this is the test that keeps it that way. */
test.describe('with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false })

  test('the verdict — the page argument — is present and visible', async ({ page }) => {
    await page.goto('/')
    await settled(page)
    const verdict = page.locator('[data-verdict]')
    await expect(verdict).toBeVisible()
    await expect(verdict).toContainText('Almost nobody can fill this in')
  })

  test('the market table renders its rows, not an empty box', async ({ page }) => {
    // Was written against the ASCII dispersion plot; the market table replaced it and the
    // gate is the same one — the panel must be readable with no JavaScript at all. The bars
    // are SVG geometry and the ramp is a CSS class, so nothing here needs script.
    await page.goto('/')
    await settled(page)
    const mkt = page.locator('table.mkt').first()
    await expect(mkt).toBeVisible()
    await expect(mkt).toContainText('Hyperstack')
    await expect(mkt).toContainText('$3.20')
    await expect(mkt).toContainText('$12.29')
    // and the providers who publish nothing are named, not silently dropped
    await expect(mkt).toContainText('Google Cloud')
    await expect(mkt).toContainText('no posted rate')
    // every rated row draws a bar whose length is computed from its own rate
    expect(await page.locator('table.mkt .mkt-bar-fill').count()).toBe(11)
  })

  test('the stat strip reports all three sample counts', async ({ page }) => {
    await page.goto('/')
    await settled(page)
    const strip = page.locator('.strip')
    await expect(strip).toBeVisible()
    await expect(strip).toContainText('n = 11')
    await expect(strip).toContainText('14')
    await expect(strip).toContainText('3.84')
  })

  test('the four blank lines are all readable', async ({ page }) => {
    await page.goto('/')
    await settled(page)
    const rows = page.locator('[data-blank-form] [data-row]')
    await expect(rows).toHaveCount(4)
    await expect(rows.first()).toContainText('Committed AI spend')
    await expect(rows.last()).toContainText('Projected stranded value')
  })

  test('the ask form is a real POST, not a mailto: handoff', async ({ page }) => {
    await page.goto('/')
    await settled(page)
    const form = page.locator('form[data-ask]')
    await expect(form).toHaveAttribute('method', 'post')
    await expect(form).toHaveAttribute('action', '/api/ask')
  })

  test('every route still renders its content', async ({ page }) => {
    for (const r of ROUTES) {
      await page.goto(r.path)
    await settled(page)
      await expect(page.locator('main')).not.toBeEmpty()
      await expect(page.getByRole('contentinfo')).toContainText('Istanbul')
    }
  })
})

/* ---- axe-core, zero violations ----------------------------------------- */
for (const r of ROUTES) {
  test(`${r.name}: axe-core reports no violations`, async ({ page }) => {
    await page.goto(r.path, { waitUntil: 'networkidle' })
    await settled(page)
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(
      results.violations.map((v) => `${v.id}: ${v.nodes.length} node(s) — ${v.help}`),
    ).toEqual([])
  })
}

/* ---- the three theme states -------------------------------------------- */
test('theme: unstamped default follows the system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
    await settled(page)
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/)
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  // #090d10. The dark ground was deepened from §4's #0f1519 when the presentation layer
  // was rebuilt: a mid-slate reads as "default dark mode", and this page needs a surface.
  // The light ground below is unchanged, and §4's five HUES are untouched either way.
  expect(bg).toBe('rgb(9, 13, 16)') // --color-bg dark
})

test('theme: an explicit choice persists and overrides the system', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
    await settled(page)
  await page.locator('[data-theme-set="light"]').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(bg).toBe('rgb(253, 253, 252)') // --color-bg light, chosen over a dark system
})

/* ---- reduced motion shows the final frame ------------------------------- */
test('reduced motion: the final frame is shown immediately', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
    await settled(page)
  await expect(page.locator('[data-verdict]')).toBeVisible()
  const opacity = await page
    .locator('[data-verdict]')
    .evaluate((el) => getComputedStyle(el).opacity)
  expect(Number(opacity)).toBe(1)
})

/* ---- the motion budget -------------------------------------------------- */
test('motion: the hero sequence completes inside the budget and does not loop', async ({ page }) => {
  await page.goto('/')
    await settled(page)
  // 600ms delay + 4 rows x 950ms = 4.3s. Budget for the page is 6.0s total.
  await expect(page.locator('[data-verdict]')).toHaveClass(/is-on/, { timeout: 6000 })
  await page.waitForTimeout(1500)
  const trying = await page.locator('[data-row].is-trying').count()
  expect(trying, 'the cursor must stop, not loop — a loop is ambience').toBe(0)
})

/* ---- CLS -------------------------------------------------------------- */
test('layout shift is zero on the home page', async ({ page }) => {
  await page.goto('/', { waitUntil: 'networkidle' })
    await settled(page)
  await page.waitForTimeout(7000) // past the whole motion budget
  const cls = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let v = 0
        new PerformanceObserver((l) => {
          for (const e of l.getEntries() as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) {
            if (!e.hadRecentInput) v += e.value
          }
        }).observe({ type: 'layout-shift', buffered: true })
        setTimeout(() => resolve(v), 300)
      }),
  )
  expect(cls, 'the plot draw reveals rather than re-lays-out').toBe(0)
})

/* ---- the empty amber slot stays empty ----------------------------------- */
test('the measured slot renders an em-dash, never a number', async ({ page }) => {
  await page.goto('/')
    await settled(page)
  const chip = page.locator('div', { hasText: 'measured across 0 companies' }).last()
  await expect(chip).toContainText('measured across 0 companies')
  await expect(chip).toContainText('not yet published')
  await expect(page.getByText('$—', { exact: true }).first()).toBeVisible()
})

/* ---- keyboard ----------------------------------------------------------- */
test('every interactive element is reachable and visibly focused', async ({ page }) => {
  await page.goto('/')
    await settled(page)
  const seen: string[] = []
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab')
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return null
      const s = getComputedStyle(el)
      return {
        tag: el.tagName.toLowerCase(),
        label: (el.textContent ?? '').trim().slice(0, 30),
        outline: s.outlineStyle,
        width: s.outlineWidth,
      }
    })
    if (!info) continue
    seen.push(`${info.tag}:${info.label}`)
    expect(info.outline, `focus ring missing on ${info.tag} "${info.label}"`).not.toBe('none')
  }
  expect(seen.length, 'nothing was focusable').toBeGreaterThan(5)
})

/* ---- the perimeter line is on every route ------------------------------- */
for (const r of ROUTES) {
  test(`${r.name}: carries the standing perimeter line`, async ({ page }) => {
    await page.goto(r.path)
    await settled(page)
    const siteFooter = page.getByRole('contentinfo')
    await expect(siteFooter).toContainText(
      'does not operate a trading venue, does not publish an index',
    )
    await expect(siteFooter).toContainText(
      'We do not buy, sell, broker or hold provider credits or API keys',
    )
  })
}
