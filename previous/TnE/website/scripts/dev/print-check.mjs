import { chromium } from '@playwright/test'
const b = await chromium.launch()
const p = await b.newPage()
for (const [route, name] of [['/', 'home'], ['/method', 'method']]) {
  await p.goto('http://127.0.0.1:4321' + route, { waitUntil: 'networkidle' })
  await p.emulateMedia({ media: 'print' })
  for (const [fmt, label] of [['A4','a4'], ['Letter','letter']]) {
    await p.pdf({ path: `/tmp/eoashots/${name}-${label}.pdf`, format: fmt, printBackground: true })
  }
  // assert the print rules actually took effect
  const r = await p.evaluate(() => {
    const hidden = (sel) => {
      const el = document.querySelector(sel)
      return !el || getComputedStyle(el).display === 'none'
    }
    const table = document.querySelector('[data-observations]')
    return {
      navHidden: hidden('nav'),
      askHidden: hidden('[data-ask]'),
      mastheadHidden: hidden('.doc-masthead'),
      plotHidden: hidden('[data-plot]'),
      tableVisible: table ? getComputedStyle(table).position === 'static' : null,
      bodyBg: getComputedStyle(document.body).backgroundColor,
      linkExpansion: !!document.querySelector('main a[href^="http"]'),
    }
  })
  console.log(' ', route, JSON.stringify(r))
}
await b.close()
