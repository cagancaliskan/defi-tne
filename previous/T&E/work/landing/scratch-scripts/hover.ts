import { launch, gotoAndSettle, declineCookies, w, OUT } from './common';
(async () => {
  const { browser, page } = await launch();
  try {
    await gotoAndSettle(page); await declineCookies(page); await page.waitForTimeout(2500);
    const go = (y: number) => page.evaluate(`window.lenis ? window.lenis.scrollTo(${y},{immediate:true,force:true}) : window.scrollTo(0,${y})`);
    const snap = (sel: string, idx: number) => `(() => { const el = document.querySelectorAll(${JSON.stringify(sel)})[${idx}]; if (!el) return null; const P = ['transform','boxShadow','backgroundColor','backgroundImage','color','borderColor','borderRadius','filter','opacity','outline','scale','translate']; const one = (e) => { const cs = getComputedStyle(e); const o = {}; P.forEach(p => o[p] = cs[p]); o.cls = (e.getAttribute('class')||'').replace(/data-v-\\w+/g,'').trim().slice(0,70); o.tag = e.tagName.toLowerCase(); return o; }; const out = { self: one(el), kids: Array.from(el.querySelectorAll('*')).slice(0, 40).map(one) }; return out; })()`;
    const targets: { name: string; sel: string; idx: number; scrollTo: number; cardMargin: number; fixed?: number }[] = [
      { name: 'cta-orange-contact-sales-hero', sel: 'main a.btn-group-primary', idx: 0, scrollTo: 0, cardMargin: 30 },
      { name: 'cta-glass-get-started-hero', sel: 'main a.btn-group-glass', idx: 0, scrollTo: 0, cardMargin: 30 },
      { name: 'card-pricing-pro', sel: '.pricing-card-kp', idx: 1, scrollTo: 0, cardMargin: 24 },
      { name: 'card-hiw-step-row', sel: '.home-how-it-works-kp .kp-how-it-works-right-bottom > div.cursor-pointer', idx: 1, scrollTo: 0, cardMargin: 30, fixed: 7200 },
      { name: 'card-hero-thumbnail', sel: '.kp-home-hero-thumbnail-drag-wrap', idx: 5, scrollTo: 0, cardMargin: 30, fixed: 1500 },
    ];
    const res: any = {};
    // hydrate
    for (let y = 0; y <= 24600; y += 500) { await go(y); await page.waitForTimeout(110); }
    for (const t of targets) {
      try {
        await go(0); await page.waitForTimeout(500);
        // locate the element document-y, scroll so it is centered
        const info: any = await page.evaluate(`(() => { const el = document.querySelectorAll(${JSON.stringify(t.sel)})[${t.idx}]; if (!el) return null; const r = el.getBoundingClientRect(); return { docY: r.top + scrollY, h: r.height, w: r.width }; })()`);
        if (!info) { res[t.name] = 'element not found'; continue; }
        if (t.fixed !== undefined) { for (let y = 0; y < t.fixed; y += 600) { await go(y); await page.waitForTimeout(80); } await go(t.fixed); }
        else if (t.name.startsWith('cta-')) { await go(0); }
        else { for (let y = 0; y < info.docY - 400; y += 600) { await go(y); await page.waitForTimeout(80); } await go(Math.max(0, info.docY - 450 + info.h / 2)); }
        await page.waitForTimeout(1200);
        const box: any = await page.evaluate(`(() => { const el = document.querySelectorAll(${JSON.stringify(t.sel)})[${t.idx}]; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
        const m = t.cardMargin;
        const clip = { x: Math.max(0, box.x - m), y: Math.max(0, box.y - m), width: Math.min(1440 - Math.max(0, box.x - m), box.w + 2 * m), height: Math.min(900 - Math.max(0, box.y - m), box.h + 2 * m) };
        await page.mouse.move(5, 450); await page.waitForTimeout(700);
        const before = await page.evaluate(snap(t.sel, t.idx));
        await page.screenshot({ path: `${OUT}/hover-${t.name}-before.png`, clip });
        await page.mouse.move(box.x + box.w / 2, box.y + box.h / 2, { steps: 6 }); await page.waitForTimeout(400);
        const after = await page.evaluate(snap(t.sel, t.idx));
        await page.screenshot({ path: `${OUT}/hover-${t.name}-after.png`, clip });
        // diff
        const diffs: any[] = [];
        const cmp = (a: any, b: any, label: string) => { const d: any = {}; for (const k of Object.keys(a)) if (a[k] !== b[k] && k !== 'cls' && k !== 'tag') d[k] = [a[k], b[k]]; if (Object.keys(d).length) diffs.push({ element: label, changes: d }); };
        if (before && after) { cmp(before.self, after.self, 'self (' + before.self.cls.slice(0, 40) + ')'); before.kids.forEach((k: any, i: number) => after.kids[i] && cmp(k, after.kids[i], 'child ' + i + ' ' + k.tag + '.' + k.cls.slice(0, 40))); }
        res[t.name] = { selector: t.sel, index: t.idx, viewportRectAtHover: box, scrollYAtCapture: await page.evaluate('Math.round(scrollY)'), beforeAfterShots: [`hover-${t.name}-before.png`, `hover-${t.name}-after.png`], selfBefore: before && before.self, selfAfter: after && after.self, changedElementsAfterHover400ms: diffs.slice(0, 14) };
        await page.mouse.move(5, 450); await page.waitForTimeout(300);
      } catch (e: any) { res[t.name] = 'error: ' + String(e.message).slice(0, 120); }
    }
    w('hover.json', res);
    console.log(Object.entries(res).map(([k, v]: any) => k + ': ' + (typeof v === 'string' ? v : (v.changedElementsAfterHover400ms.length + ' changed elements'))).join('\n'));
  } finally { await browser.close(); }
})();
