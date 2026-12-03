import { launch, load, declineBanner, scrollTo, save, OUT, SP } from './lib';
import fs from 'fs';
const trackJs = fs.readFileSync(SP + '/track.js', 'utf8'), measureJs = fs.readFileSync(SP + '/measure.js', 'utf8'), settleJs = fs.readFileSync(SP + '/settle.js', 'utf8');
const pad = (n: number) => String(Math.round(n)).padStart(4, '0');

function diff(prev: any, cur: any) {
  const ch: any[] = [];
  const pm: any = {}; if (prev) for (const t of prev.tracked) pm[t.label] = t;
  for (const t of cur.tracked) {
    const p = pm[t.label]; const fields: string[] = [];
    if (!p) fields.push('first'); else {
      if (t.r.join() !== p.r.join()) fields.push('rect'); if (t.o !== p.o) fields.push('opacity'); if (t.tf !== p.tf) fields.push('transform'); if (t.cp !== p.cp) fields.push('clipPath'); if (t.fl !== p.fl) fields.push('filter'); if (t.br !== p.br) fields.push('borderRadius'); if (t.pos !== p.pos) fields.push('position'); if (t.bg !== p.bg) fields.push('bg');
    }
    if (fields.length) ch.push({ label: t.label, key: t.key, changed: fields, rect: t.r, opacity: t.o, transform: t.tf, clipPath: t.cp === 'none' ? undefined : t.cp, filter: t.fl === 'none' ? undefined : t.fl, borderRadius: t.br === '0px' ? undefined : t.br, position: t.pos, bg: t.bg });
  }
  return ch;
}

(async () => {
  // ---------- PART 1: load sequence ----------
  {
    const { browser, page } = await launch();
    const t0 = Date.now(); const log: any[] = [];
    const nav = page.goto('https://openhome.com', { waitUntil: 'commit', timeout: 45000 }).catch(() => {});
    await nav;
    for (let i = 0; i < 16; i++) {
      const t = Date.now() - t0; const name = 'load-' + pad(t) + '.jpg';
      try { await page.screenshot({ path: OUT + '/frames/' + name, type: 'jpeg', quality: 80 }); } catch (e) { log.push({ t, error: String(e).slice(0, 80) }); continue; }
      let st: any = null; try { st = await page.evaluate(() => { const H = (window as any).__h; const q = (s: string) => { const e = document.querySelector(s); return e ? H.state(e) : null; }; return { cover: q('.cover'), hero: q('.hero'), h1: q('.hero h1'), heroCanvas: q('#rive-hero'), ticker: q('.hero .logo-ticker'), cta: q('.hero a.cta-btn'), logo: q('#logo-main'), ready: document.readyState }; }); } catch {}
      log.push({ file: name, msSinceGotoStart: t, state: st });
      await page.waitForTimeout(i < 8 ? 120 : 350);
    }
    save('frames/load.json', { note: 'Frames start right after navigation commit; msSinceGotoStart is wall clock incl. screenshot time. state is viewport-coordinates computed state of key hero elements.', frames: log });
    await browser.close();
  }
  // ---------- PART 2: first scroll ----------
  {
    const { browser, page } = await launch();
    await load(page); await declineBanner(page); await page.waitForTimeout(2500);
    await scrollTo(page, 0); await page.waitForTimeout(800);
    const n = await page.evaluate(trackJs); console.log('tracked', n);
    let prev: any = null; const frames: any[] = [];
    for (let y = 0; y <= 2000; y += 100) {
      await scrollTo(page, y);
      const st: any = await page.evaluate(settleJs);
      const name = 'first-scroll-' + pad(y) + '.jpg';
      await page.screenshot({ path: OUT + '/frames/' + name, type: 'jpeg', quality: 80 });
      const m: any = await page.evaluate(measureJs);
      frames.push({ file: name, scrollY: m.scrollY, docHeight: m.docH, settle: st, trackedChanged: diff(prev, m), unchangedCount: m.tracked.length - diff(prev, m).length, globalChanged: m.globalChanged, globalChangedCount: m.globalChangedCount });
      prev = m;
      process.stdout.write(y + ' ');
    }
    // hysteresis test: state at 500 going down vs back up
    await scrollTo(page, 500); await page.evaluate(settleJs); const down500: any = await page.evaluate(measureJs);
    await scrollTo(page, 1500); await page.evaluate(settleJs);
    await scrollTo(page, 500); await page.evaluate(settleJs); const up500: any = await page.evaluate(measureJs);
    const hys = down500.tracked.filter((t: any, i: number) => t.r.join() !== up500.tracked[i].r.join() || t.o !== up500.tracked[i].o || t.tf !== up500.tracked[i].tf).map((t: any) => t.label);
    // lag test: jump to 700 and sample hero rect every 60ms
    await scrollTo(page, 0); await page.evaluate(settleJs);
    const lag = await page.evaluate(async () => { const H = (window as any).__h; const T = (window as any).__trk; const hero = document.querySelector('.hero')!; const intro = document.querySelector('.intro')!; window.scrollTo({ top: 700, behavior: 'instant' as any }); const out: any[] = []; const t0 = performance.now(); for (let i = 0; i < 24; i++) { out.push({ t: Math.round(performance.now() - t0), hero: H.state(hero).r, heroTf: H.state(hero).tf, introTf: H.state(intro).tf, introR: H.state(intro).r }); await new Promise(r => setTimeout(r, 60)); } return out; });
    save('frames/first-scroll.json', { description: 'Per frame: scrollY, settle (ms until tracked states stopped changing; lateChange=true means states still changed after 450ms i.e. tweened/scrubbed with lag), trackedChanged (tracked elements whose rect/opacity/transform/clip/etc changed vs previous frame, viewport coords), globalChanged (up to 25 other in-viewport elements that changed).', trackedLabels: n, frames, scrubTest: { scrollY: 500, elementsDifferentGoingDownVsUp: hys, note: 'empty list => state is a pure function of scroll position (scrubbed)' }, lagTest700: lag });
    await browser.close();
  }
  console.log('\nB done');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
