import { launch, load, declineBanner, scrollTo, save, OUT } from './lib';
(async () => {
  const { browser, page } = await launch();
  await load(page); await declineBanner(page); await page.waitForTimeout(2500);
  const targets: { name: string; sel: string; scrollY: number }[] = [
    { name: 'cta-primary', sel: '.hero a.cta-btn', scrollY: 0 },
    { name: 'cta-secondary-intro', sel: '.intro .cta-group a.cta-btn', scrollY: 900 },
    { name: 'card-slider', sel: '.home-slider .card', scrollY: 1900 },
    { name: 'card-blog', sel: '.resources .blog-thumb', scrollY: 7300 },
    { name: 'nav-link', sel: 'header.main ul.main-nav > li > a.toplink', scrollY: 0 },
    { name: 'demo-pill', sel: '.demo-sticky a.cta-btn', scrollY: 900 },
    { name: 'capability-row', sel: '.api .capabilities li', scrollY: 6000 },
  ];
  const stateJs = `(sel) => {
    const H = window.__h; const root = document.querySelector(sel); if (!root) return null;
    const els = [root, ...[...root.querySelectorAll('*')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; }).slice(0, 8)];
    return els.map(el => { const cs = getComputedStyle(el); return { hint: H.hint(el), tag: el.tagName.toLowerCase(), transform: cs.transform, boxShadow: cs.boxShadow, background: cs.backgroundColor, backgroundImage: cs.backgroundImage.slice(0, 80), color: cs.color, borderColor: cs.borderTopColor, border: cs.border, borderRadius: cs.borderRadius, opacity: cs.opacity, filter: cs.filter, textDecoration: cs.textDecorationLine, transition: cs.transitionProperty + ' ' + cs.transitionDuration + ' ' + cs.transitionTimingFunction, cursor: cs.cursor, rect: (() => { const b = el.getBoundingClientRect(); return [Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; })() }; });
  }`;
  const out: any[] = [];
  for (const t of targets) {
    await page.mouse.move(5, 5); await scrollTo(page, t.scrollY); await page.waitForTimeout(1200);
    const loc = page.locator(t.sel).first();
    if (!(await loc.count())) { out.push({ ...t, error: 'not found' }); continue; }
    // bring to a sensible viewport position
    await loc.scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(700);
    const bb = await loc.boundingBox(); if (!bb || bb.y < 0 || bb.y + bb.height > 900) { out.push({ ...t, error: 'bbox not in viewport: ' + JSON.stringify(bb) }); console.log(t.name, 'skipped', JSON.stringify(bb)); continue; }
    const pad = 40; const clip = { x: Math.max(0, bb.x - pad), y: Math.max(0, bb.y - pad), width: Math.min(1440 - Math.max(0, bb.x - pad), bb.width + pad * 2), height: Math.min(900 - Math.max(0, bb.y - pad), bb.height + pad * 2) };
    const before: any = await page.evaluate(`(${stateJs})(${JSON.stringify(t.sel)})`);
    await page.screenshot({ path: OUT + '/hover-' + t.name + '-before.png', clip });
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 6 }); await page.waitForTimeout(400);
    const after: any = await page.evaluate(`(${stateJs})(${JSON.stringify(t.sel)})`);
    await page.screenshot({ path: OUT + '/hover-' + t.name + '-after.png', clip });
    const changes: any[] = []; before.forEach((b: any, i: number) => { const a = after[i]; if (!a) return; const d: any = {}; for (const k of Object.keys(b)) if (JSON.stringify(b[k]) !== JSON.stringify(a[k]) && k !== 'hint') d[k] = { before: b[k], after: a[k] }; if (Object.keys(d).length) changes.push({ hint: b.hint, ...d }); });
    out.push({ name: t.name, selector: t.sel, scrollYUsed: await page.evaluate(() => Math.round(scrollY)), bbox: bb, hoverPoint: [Math.round(bb.x + bb.width / 2), Math.round(bb.y + bb.height / 2)], files: ['hover-' + t.name + '-before.png', 'hover-' + t.name + '-after.png'], before, after, changes });
    console.log(t.name, 'changes:', changes.length, JSON.stringify(changes).slice(0, 300));
    await page.mouse.move(5, 5); await page.waitForTimeout(300);
  }
  save('hover.json', { note: 'before = computed state with pointer parked at (5,5); after = 400ms after moving the pointer to the element centre. before/after arrays hold the element then up to 8 visible descendants.', hovers: out });
  await browser.close(); console.log('E done');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
