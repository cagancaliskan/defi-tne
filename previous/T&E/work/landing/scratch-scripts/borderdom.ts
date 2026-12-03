import { launch, gotoAndSettle, declineCookies, w, OUT } from './common';
import * as fs from 'fs';
const rd = (n: string) => fs.readFileSync(__dirname + '/pc/' + n, 'utf8');
(async () => {
  const { browser, page } = await launch();
  try {
    await gotoAndSettle(page); await declineCookies(page); await page.waitForTimeout(2500);
    const go = (y: number) => page.evaluate(`window.lenis ? window.lenis.scrollTo(${y},{immediate:true,force:true}) : window.scrollTo(0,${y})`);
    // hydrate everything progressively, stop in the HIW zone then in the roles zone
    const res: any = { capturedFrom: 'https://www.linearity.io', viewport: '1440x900' };
    for (let y = 0; y <= 6200; y += 300) { await go(y); await page.waitForTimeout(140); }
    await page.waitForTimeout(800);
    res.hiwZone_at6200 = await page.evaluate(rd('borderdom.js'));
    for (let y = 6200; y <= 19500; y += 400) { await go(y); await page.waitForTimeout(120); }
    await page.waitForTimeout(800);
    res.rolesZone_at19500 = await page.evaluate(rd('borderdom.js'));
    // the css rule text
    res.cssRulesFound = await page.evaluate(`(() => { const out=[]; for (const sh of Array.from(document.styleSheets)) { try { for (const r of Array.from(sh.cssRules)) { const t = r.cssText; if (/progress-rect|progress-svg|drawProgress|desktop-stroke/.test(t)) out.push(t.slice(0,400)); } } catch(e){} } return Array.from(new Set(out)); })()`);
    // the section element attributes that may carry progress var
    res.hiwSectionStyle = await page.evaluate(`(() => { const s = document.querySelector('section.home-how-it-works-kp'); return s ? { class: s.className.slice(0,160), style: s.getAttribute('style') } : null; })()`);
    w('border-dom.json', res);
    console.log(JSON.stringify(res.hiwZone_at6200.tiles.map((t: any) => ({ label: t.labelText.slice(0, 20), tile: t.tileRect, tileCls: t.tileClass, bg: t.tileComputed.backgroundColor, radius: t.tileComputed.borderRadius, carrier: t.carrier }))), '\n', JSON.stringify(res.rolesZone_at19500.tiles.map((t: any) => ({ label: t.labelText.slice(0, 20), tile: t.tileRect, bg: t.tileComputed.backgroundColor, radius: t.tileComputed.borderRadius, carrier: t.carrier }))), '\n', res.cssRulesFound.length);
  } finally { await browser.close(); }
})();
