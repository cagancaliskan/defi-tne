import { chromium } from '@playwright/test'
const routes = process.argv[2] ? process.argv[2].split(',') : ['/']
const b = await chromium.launch()
for (const r of routes) {
  for (const [name, scheme, w] of [['light','light',1280],['dark','dark',1280]]) {
    const p = await b.newPage({ viewport:{width:w,height:1000}, colorScheme:scheme, deviceScaleFactor:2 })
    await p.goto('http://127.0.0.1:4321' + r, { waitUntil:'networkidle' })
    await p.evaluate(t => localStorage.setItem('eoa-theme', t), scheme)
    await p.reload({ waitUntil:'networkidle' })
    await p.waitForTimeout(7000) // past the full 6.0s motion budget — capture the FINAL frame
    const slug = (r === '/' ? 'home' : r.replace(/\//g,'')) + '-' + name
    await p.screenshot({ path:`/tmp/eoashots/${slug}.png`, fullPage:true })
    await p.close()
  }
}
await b.close()
console.log('shots:', routes.join(' '))
