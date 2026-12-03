#!/usr/bin/env node
/* Files a screenshot of every provider's pricing page named in a capture.

   BUILD.md §8: each row records "a screenshot filed to data/evidence/<capture-date>/".
   A row without evidence is not an observation — it is a number someone typed.

   This is also the recapture harness. §8 asks for a fresh capture monthly, same protocol,
   same day of month, as a new immutable file: "Three captures is a time series nobody else
   has published with a stated method." That is only cheap if the evidence step is one
   command, so it is one command.

   Usage: node scripts/capture-evidence.mjs data/h100-posted-2026-08.json */
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { chromium } from '@playwright/test'

const file = process.argv[2] ?? 'data/h100-posted-2026-08.json'
const capture = JSON.parse(readFileSync(file, 'utf8'))
const only = process.argv[3]

const browser = await chromium.launch()
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 1600 },
  // Pricing pages localise. A Turkish-language screenshot of an English rate is not
  // evidence of the rate a US buyer is quoted, and AWS in particular redirects on IP.
  locale: 'en-US',
  timezoneId: 'UTC',
  extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
})

let ok = 0
let failed = 0
for (const row of capture.rows) {
  if (only && !row.provider.toLowerCase().includes(only.toLowerCase())) continue
  const out = row.evidence
  mkdirSync(dirname(out), { recursive: true })
  const page = await ctx.newPage()
  try {
    await page.goto(row.url, { waitUntil: 'domcontentloaded', timeout: 45000 })
    await page.waitForTimeout(3500) // let JS pricing tables settle
    await page.screenshot({ path: out, fullPage: true })
    console.log(`  ✓ ${row.provider.padEnd(30)} ${out}`)
    ok++
  } catch (e) {
    console.log(`  ✗ ${row.provider.padEnd(30)} ${String(e).split('\n')[0].slice(0, 90)}`)
    failed++
  }
  await page.close()
}
await browser.close()
console.log(`\n  evidence: ${ok} filed, ${failed} failed\n`)
if (failed) process.exitCode = 1
