import { launch, load, scrollTo } from './lib';
(async () => {
  const { browser, page } = await launch();
  await load(page); await page.waitForTimeout(2500);
  const js = (sel: string) => `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const g = (p) => { const c = getComputedStyle(el, p); return { content: c.content, bg: c.backgroundColor, w: c.width, h: c.height, tf: c.transform, op: c.opacity, bd: c.borderTop, bgImg: c.backgroundImage.slice(0,60) }; }; return { before: g('::before'), after: g('::after') }; })()`;
  for (const [name, sel, y] of [['nav-link', 'header.main ul.main-nav > li > a.toplink', 0], ['cta', '.hero a.cta-btn', 0], ['card-slider', '.home-slider .card', 1900], ['blog', '.resources .blog-thumb', 7300]] as any) {
    await page.mouse.move(5, 5); await scrollTo(page, y); await page.waitForTimeout(1000);
    const loc = page.locator(sel).first(); await loc.scrollIntoViewIfNeeded().catch(() => {}); const bb = await loc.boundingBox(); if (!bb) { console.log(name, 'no bbox'); continue; }
    const a = await page.evaluate(js(sel)); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 5 }); await page.waitForTimeout(450); const b = await page.evaluate(js(sel));
    console.log(name, 'pseudo before-hover', JSON.stringify(a), '\n   after-hover', JSON.stringify(b));
  }
  await browser.close();
})();
