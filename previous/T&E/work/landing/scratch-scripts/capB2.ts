import { launch, load, declineBanner, scrollTo, save, OUT, SP } from './lib';
import fs from 'fs';
const trackJs = fs.readFileSync(SP + '/track.js', 'utf8'), measureJs = fs.readFileSync(SP + '/measure.js', 'utf8'), settleJs = fs.readFileSync(SP + '/settle.js', 'utf8');
const pad = (n: number) => String(Math.round(n)).padStart(4, '0');
(async () => {
  const { browser, page } = await launch();
  await load(page); await declineBanner(page); await page.waitForTimeout(2500);
  await scrollTo(page, 0); await page.waitForTimeout(800);
  await page.evaluate(trackJs);
  // 1) curve: every 10px 0..520, measure only
  const curve: any[] = [];
  const pick = ['.hero', '.hero .content-wrapper', '.hero .anim-wrap', '#rive-hero', '.hero .logo-ticker', '.intro', '.demo-sticky', '#logo-main', '.cover', '.intro .intro-wave'];
  for (let y = 0; y <= 520; y += 10) {
    await scrollTo(page, y); await page.waitForTimeout(140);
    const m: any = await page.evaluate(measureJs);
    const row: any = { y };
    for (const t of m.tracked) if (pick.includes(t.label)) row[t.label] = { rect: t.r, o: t.o, tf: t.tf, cp: t.cp, pos: t.pos };
    curve.push(row);
  }
  save('frames/first-scroll-curve.json', { description: 'Key hero/intro element computed state every 10px of scroll from 0 to 520 (rect in viewport coords).', rows: curve });
  // 2) fine frames every 25px 0..450
  const fine: any[] = [];
  for (let y = 0; y <= 450; y += 25) {
    await scrollTo(page, y); await page.evaluate(settleJs);
    const name = 'first-scroll-fine-' + pad(y) + '.jpg';
    await page.screenshot({ path: OUT + '/frames/' + name, type: 'jpeg', quality: 80 });
    fine.push({ file: name, scrollY: y });
  }
  save('frames/first-scroll-fine.json', { description: 'Extra frames every 25px across the 0-450px hero pin range (fine detail of the hero-to-pill morph). State per scrollY is in first-scroll-curve.json.', frames: fine });
  // 3) time-driven test at scroll 0 (hero Rive) : 12 frames ~700ms apart
  await scrollTo(page, 0); await page.waitForTimeout(600);
  const tlog: any[] = []; const t0 = Date.now();
  for (let i = 0; i < 12; i++) { const t = Date.now() - t0; const name = 'hero-time-' + pad(t) + '.jpg'; await page.screenshot({ path: OUT + '/frames/' + name, type: 'jpeg', quality: 80 }); tlog.push({ file: name, ms: t }); await page.waitForTimeout(650); }
  // 4) time-driven test inside the pill (scroll 450)
  await scrollTo(page, 450); await page.waitForTimeout(800);
  const t1 = Date.now();
  for (let i = 0; i < 8; i++) { const t = Date.now() - t1; const name = 'pill-time-' + pad(t) + '.jpg'; await page.screenshot({ path: OUT + '/frames/' + name, type: 'jpeg', quality: 80 }); tlog.push({ file: name, ms: t }); await page.waitForTimeout(650); }
  save('frames/hero-time.json', { description: 'Frames at a fixed scroll position (hero-time-*: scrollY 0; pill-time-*: scrollY 450) sampled ~700ms apart to show time-driven (Rive) animation independent of scroll. ms = wall-clock since the first frame of that series.', frames: tlog });
  await browser.close(); console.log('B2 done');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
