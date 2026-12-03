import { launch, load, scrollTo, save, OUT } from './lib';
(async () => {
  const { browser, page } = await launch();
  await load(page); await page.waitForTimeout(2500);
  await scrollTo(page, 6800); await page.waitForTimeout(1500);
  const html = await page.evaluate(() => (document.querySelector('.resources h2.alt') as Element).outerHTML.replace(/\s+/g, ' ').slice(0, 1800));
  const samples: any[] = []; const t0 = Date.now();
  for (let i = 0; i < 10; i++) {
    const r = await page.evaluate(() => { const h = document.querySelector('.resources h2.alt') as Element; const ls = [...h.querySelectorAll('.letter')]; const hasL = ls.length > 0; const target = hasL ? ls : [h]; return { n: ls.length, fonts: target.map(e => ({ t: (e.textContent || '').slice(0, 12), ff: getComputedStyle(e).fontFamily.split(',')[0], cls: String((e as any).className) })) }; });
    samples.push({ ms: Date.now() - t0, ...r });
    if (i < 6) await page.screenshot({ path: OUT + '/frames/resources-time-' + String(Date.now() - t0).padStart(4, '0') + '.jpg', type: 'jpeg', quality: 75, clip: { x: 0, y: 330, width: 1440, height: 250 } });
    await page.waitForTimeout(350);
  }
  save('frames/resources-heading.json', { outerHTML: html, samples });
  console.log(html.slice(0, 900)); console.log(JSON.stringify(samples.map(s => s.fonts.map((f: any) => f.ff.replace(/"/g, '').slice(0, 6)).join(' '))));
  await browser.close();
})();
