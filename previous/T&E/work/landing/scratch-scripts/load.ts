import { launch, w, OUT } from './common';
(async () => {
  const { browser, page } = await launch();
  try {
    const t0 = Date.now();
    await page.goto('https://www.linearity.io', { waitUntil: 'commit', timeout: 45000 });
    const frames: any[] = [];
    const probe = `(() => { const wrap = document.querySelector('.kp-home-hero-main-input-wrap'); const h1 = document.querySelector('h1'); const pills = Array.from(document.querySelectorAll('h1 .kp-pill:not(.kp-pill--ghost)')).map(p => ({ t: (p.innerText||'').trim(), cls: (p.getAttribute('class')||'').replace(/data-v-\\w+/g,'').replace(/kp-pill /,'').slice(0,60), op: +parseFloat(getComputedStyle(p).opacity).toFixed(2) })); const box = wrap ? (wrap.innerText||'').replace(/\\s+/g,' ').slice(0, 150) : null; const glow = document.querySelector('div.glow-wrapper'); const hdr = document.querySelector('header'); return { h1: h1 ? (h1.innerText||'').replace(/\\s+/g,' ').slice(0,90) : null, pills, wrapText: box, wrapOp: wrap ? +parseFloat(getComputedStyle(wrap).opacity).toFixed(2) : null, h1Op: h1 ? +parseFloat(getComputedStyle(h1).opacity).toFixed(2) : null, glowOp: glow ? +parseFloat(getComputedStyle(glow).opacity).toFixed(2) : null, hdrOp: hdr ? +parseFloat(getComputedStyle(hdr).opacity).toFixed(2) : null, readyState: document.readyState, htmlClass: document.documentElement.className }; })()`;
    let i = 0;
    while (Date.now() - t0 < 6500 && i < 40) {
      const t = Date.now() - t0;
      const file = `frames/load-${String(i).padStart(4, '0')}.jpg`;
      let st: any = null;
      try { st = await page.evaluate(probe); } catch { st = { err: 'navigating' }; }
      try { await page.screenshot({ path: `${OUT}/${file}`, type: 'jpeg', quality: 80 }); } catch {}
      frames.push({ i, tMs: t, file, state: st });
      i++; await page.waitForTimeout(120);
    }
    // text cycling timeline for 26 s (no screenshots)
    const cyc: any[] = []; const c0 = Date.now();
    while (Date.now() - c0 < 26000) { const s: any = await page.evaluate(probe); cyc.push({ t: Date.now() - c0, h1: s.h1, wrap: (s.wrapText || '').slice(0, 110), pills: s.pills.map((p: any) => p.t + (p.op < 1 ? '(' + p.op + ')' : '')) }); await page.waitForTimeout(250); }
    // collapse to change points
    const changes: any[] = []; let last = '';
    for (const c of cyc) { const sig = c.h1 + '|' + c.wrap; if (sig !== last) { changes.push(c); last = sig; } }
    const cookie = await page.evaluate(`(() => ({ cybot: !!document.getElementById('CybotCookiebotDialog'), cybotVisible: (() => { const e = document.getElementById('CybotCookiebotDialog'); return e ? getComputedStyle(e).display : null; })() }))()`);
    const net = await page.evaluate(`performance.getEntriesByType('navigation').map(n => ({ domContentLoaded: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), responseEnd: Math.round(n.responseEnd) }))`);
    w('frames/load.json', { note: 'frames captured from navigation commit; tMs measured host-side; screenshot+probe cost ~150-250 ms each so spacing is approximate', frames, textCycleChangePoints_26s: changes, cookiebot: cookie, navTiming: net });
    console.log('load frames', frames.length, 'changes', changes.length, JSON.stringify(cookie));
  } finally { await browser.close(); }
})();
