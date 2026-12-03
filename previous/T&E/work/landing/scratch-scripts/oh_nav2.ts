import { launch, load, scrollTo, save, OUT } from './lib';
(async () => {
  const { browser, page } = await launch();
  await load(page); await page.waitForTimeout(2500);
  const rd = () => page.evaluate(() => { const H = (window as any).__h; const q = (s: string) => { const e = document.querySelector(s); if (!e) return null; const cs = getComputedStyle(e); return { rect: H.vrect(e), position: cs.position, bg: cs.backgroundColor, opacity: cs.opacity, tf: cs.transform, display: cs.display, cls: H.cls(e) }; }; return { scrollY: Math.round(scrollY), sticky: q('.sticky-nav'), stickyInner: q('.sticky-nav > *'), stickyLogo: q('.logo-main.sticky'), stickyUl: q('.sticky-nav ul.main-nav'), header: q('header.main'), demo: q('.demo-sticky') }; });
  const rows: any[] = [];
  await scrollTo(page, 3000); await page.waitForTimeout(900); rows.push({ note: 'down to 3000', ...(await rd()) });
  // wheel up in small steps
  await page.mouse.move(700, 450);
  for (const dy of [-100, -300, -600]) { await page.mouse.wheel(0, dy); await page.waitForTimeout(900); rows.push({ note: 'wheel ' + dy, ...(await rd()) }); }
  await page.screenshot({ path: OUT + '/nav-after-scroll-up.png' });
  // scroll down continuously by wheel then check
  await scrollTo(page, 0); await page.waitForTimeout(500);
  for (const dy of [800, 800, 800]) { await page.mouse.wheel(0, dy); await page.waitForTimeout(700); }
  rows.push({ note: 'wheel down 2400', ...(await rd()) });
  save('nav-sticky-probe.json', rows);
  console.log(JSON.stringify(rows.map(r => ({ n: r.note, y: r.scrollY, sticky: r.sticky && r.sticky.rect, inner: r.stickyInner && r.stickyInner.rect, hdr: r.header && r.header.rect })), null, 0));
  await browser.close();
})();
