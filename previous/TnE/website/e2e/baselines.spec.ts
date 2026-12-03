import { test, expect } from '@playwright/test'

/* §16 Phase 8's screenshot baselines.

   NINE, not eight. §16 specifies 320px/desktop x light/dark x reduced-motion on/off, which
   is 2x2x2 — and that matrix never tests the UNSTAMPED SYSTEM state, which is the state
   most visitors are actually in, because it is the one where no data-theme attribute
   exists and only prefers-color-scheme separates the two palettes. §4 warns specifically
   that this is how a page ends up rendering one theme's text on the other theme's ground.
   So the ninth baseline is the unstamped default. */
const MATRIX = [
  { name: 'desktop-light', width: 1280, scheme: 'light' as const, motion: 'no-preference' as const, stamp: true },
  { name: 'desktop-dark', width: 1280, scheme: 'dark' as const, motion: 'no-preference' as const, stamp: true },
  { name: 'desktop-light-reduced', width: 1280, scheme: 'light' as const, motion: 'reduce' as const, stamp: true },
  { name: 'desktop-dark-reduced', width: 1280, scheme: 'dark' as const, motion: 'reduce' as const, stamp: true },
  { name: 'narrow-light', width: 320, scheme: 'light' as const, motion: 'no-preference' as const, stamp: true },
  { name: 'narrow-dark', width: 320, scheme: 'dark' as const, motion: 'no-preference' as const, stamp: true },
  { name: 'narrow-light-reduced', width: 320, scheme: 'light' as const, motion: 'reduce' as const, stamp: true },
  { name: 'narrow-dark-reduced', width: 320, scheme: 'dark' as const, motion: 'reduce' as const, stamp: true },
  { name: 'system-unstamped-dark', width: 1280, scheme: 'dark' as const, motion: 'no-preference' as const, stamp: false },
]

test.describe('visual baselines', () => {
  for (const m of MATRIX) {
    test(m.name, async ({ page }) => {
      await page.setViewportSize({ width: m.width, height: 900 })
      await page.emulateMedia({ colorScheme: m.scheme, reducedMotion: m.motion })
      await page.goto('/')
      if (m.stamp) {
        await page.evaluate((t) => localStorage.setItem('eoa-theme', t), m.scheme)
        await page.reload()
      } else {
        await page.evaluate(() => localStorage.removeItem('eoa-theme'))
        await page.reload()
        // the whole point of this ninth case: no attribute, palette from the media query
        await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.*/)
      }
      // past the full 6.0s motion budget, so the baseline is the FINAL frame
      await page.waitForTimeout(m.motion === 'reduce' ? 500 : 7000)
      await expect(page).toHaveScreenshot(`${m.name}.png`, {
        fullPage: true,
        maxDiffPixelRatio: 0.01,
        animations: 'disabled',
      })
    })
  }
})
