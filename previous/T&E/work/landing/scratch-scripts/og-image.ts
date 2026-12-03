import { chromium } from '@playwright/test'
import { readFileSync, mkdirSync } from 'node:fs'
// pnpm exec tsx og-image.ts <repoRoot> — writes public/og/landing.png (1200 × 630): the white Open lockup on the stage ground.
const root = process.argv[2]!
const lockup = readFileSync(`${root}/public/brand/lockup-open-white.svg`, 'utf8')
const css = readFileSync(`${root}/app/globals.css`, 'utf8')
const stage = /--landing-stage-0:\s*([^;]+);/.exec(css)?.[1]?.trim() ?? '#0a0a0a'
const run = async () => {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;width:1200px;height:630px;background:${stage};overflow:hidden}
    .wrap{position:absolute;inset:0;display:flex;align-items:center;justify-content:center}
    .wrap svg{width:720px;height:auto;display:block}
  </style></head><body><div class="wrap">${lockup}</div></body></html>`)
  await page.waitForTimeout(300)
  mkdirSync(`${root}/public/og`, { recursive: true })
  await page.screenshot({ path: `${root}/public/og/landing.png`, type: 'png' })
  console.log('written', `${root}/public/og/landing.png`, 'stage', stage)
  await browser.close()
}
run().catch((e) => { console.error(e); process.exit(1) })
