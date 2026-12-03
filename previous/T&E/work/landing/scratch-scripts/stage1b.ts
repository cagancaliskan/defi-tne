import { launch, gotoAndSettle, declineCookies, w, OUT } from './common';
import * as fs from 'fs';
const rd = (n: string) => fs.readFileSync(__dirname + '/pc/' + n, 'utf8');

(async () => {
  const { browser, context, page } = await launch();
  try {
    const r = await gotoAndSettle(page);
    console.log('goto', r);
    await declineCookies(page);
    await page.waitForTimeout(3000);
    const motion0 = await page.evaluate(rd('motion.js'));
    // smooth-scroll test on the real page (before scroll-through)
    await page.mouse.move(720, 450);
    await page.evaluate(() => { (window as any).__s = []; const t0 = performance.now(); const tick = () => { (window as any).__s.push([Math.round(performance.now() - t0), Math.round(scrollY)]); if (performance.now() - t0 < 1600) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(1900);
    const samples = await page.evaluate(() => (window as any).__s as number[][]);
    const compact: number[][] = []; let last = -1; for (const s of samples) { if (s[1] !== last) { compact.push(s); last = s[1]; } }
    // baseline in blank page
    const p2 = await context.newPage();
    await p2.setContent('<html><body style="margin:0"><div style="height:5000px">x</div></body></html>');
    await p2.mouse.move(720, 450);
    await p2.evaluate(() => { (window as any).__s = []; const t0 = performance.now(); const tick = () => { (window as any).__s.push([Math.round(performance.now() - t0), Math.round(scrollY)]); if (performance.now() - t0 < 1600) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    await p2.mouse.wheel(0, 400); await p2.waitForTimeout(1900);
    const s2 = await p2.evaluate(() => (window as any).__s as number[][]);
    const c2: number[][] = []; last = -1; for (const s of s2) { if (s[1] !== last) { c2.push(s); last = s[1]; } }
    await p2.close();
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(800);

    // scroll-through to hydrate
    const H0 = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y <= 30000; y += 400) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(220); }
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(1200);

    const motion1 = await page.evaluate(rd('motion.js'));
    const assets = await page.evaluate(rd('assets.js'));
    const colour = await page.evaluate(rd('colour.js'));
    const totals = JSON.parse(fs.readFileSync(OUT + '/raw/_totals.json', 'utf8'));
    (assets as any).networkTransferBytesByType = totals.totals; (assets as any).networkBytesByDomain = totals.byDomain;
    w('assets.json', assets);
    w('colour.json', colour);
    w('motion.json', { atScroll0_after3s: motion0, afterFullScrollThrough: motion1, smoothScrollTest: { note: 'mouse.wheel deltaY=400; [ms, scrollY] samples where scrollY changed', onLinearity: compact.slice(0, 40), onBlankPageBaseline: c2.slice(0, 40) } });

    // nav
    const nav0 = await page.evaluate(rd('nav.js'));
    await page.evaluate(() => window.scrollTo(0, 600)); await page.waitForTimeout(900);
    const nav600 = await page.evaluate(rd('nav.js'));
    await page.evaluate(() => window.scrollTo(0, 450)); await page.waitForTimeout(900);
    const nav450up = await page.evaluate(rd('nav.js'));
    await page.screenshot({ path: OUT + '/nav-at-450-after-scroll-up.png', clip: { x: 0, y: 0, width: 1440, height: 160 } });
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(900);
    // dropdown
    const dd: any = {};
    for (const label of ['Use cases', 'Products', 'Company']) {
      const loc = page.locator('header').getByText(label, { exact: true }).first();
      try {
        await loc.hover({ timeout: 3000 }); await page.waitForTimeout(600);
        dd[label] = await page.evaluate(() => Array.from(document.querySelectorAll('header a')).filter(a => { const r = a.getBoundingClientRect(); return r.width > 0 && r.top > 60; }).map(a => ({ text: ((a as HTMLElement).innerText || '').trim().replace(/\s+/g, ' ').slice(0, 80), href: a.getAttribute('href') })).slice(0, 24));
        if (label === 'Use cases') await page.screenshot({ path: OUT + '/nav-dropdown-use-cases.png', clip: { x: 0, y: 0, width: 1440, height: 520 } });
        await page.mouse.move(720, 700); await page.waitForTimeout(400);
      } catch (e: any) { dd[label] = 'hover failed: ' + String(e.message).slice(0, 80); }
    }
    w('nav.json', { atScroll0: nav0, atScroll600: nav600, atScroll450_afterScrollingUp: nav450up, dropdowns: dd, note: 'wrapper div is position:sticky top-0 with transition-transform; header is position:fixed; class _isHidden => translateY(-100%)' });
    console.log('docH', H0, 'ok');
  } finally { await browser.close(); }
})();
