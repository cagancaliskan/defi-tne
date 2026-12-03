import { launch, gotoAndSettle, declineCookies, w, OUT } from './common';
import * as fs from 'fs';
const rd = (n: string) => fs.readFileSync(__dirname + '/pc/' + n, 'utf8');
// usage: seq.ts name start end step [warm=1] [cropDash=0]
const [name, startS, endS, stepS, warmS, cropS] = process.argv.slice(2);
const start = +startS, end = +endS, step = +stepS, warm = warmS !== '0', cropDash = cropS === '1';
const SETTLE = 600;
(async () => {
  const { browser, page } = await launch();
  fs.mkdirSync(OUT + '/frames', { recursive: true });
  try {
    const r = await gotoAndSettle(page);
    await declineCookies(page);
    await page.waitForTimeout(2500);
    await page.evaluate(rd('seqlib.js'));
    const cap = (fn: string, ...args: any[]) => page.evaluate(`window.__cap.${fn}(${args.map(a => JSON.stringify(a)).join(',')})`) as Promise<any>;
    // warm: progressive scroll to start
    if (warm && start > 0) {
      for (let y = 0; y < start; y += 300) { await cap('scrollTo', y); await page.waitForTimeout(140); }
    }
    await cap('scrollTo', start); await page.waitForTimeout(1000);
    let tracked: string[] = await cap('sample', 40, false, 3, null);
    const stickyIds: string[] = await cap('stickies');
    const frames: any[] = []; let prev: any = {}; let prevScroll = start; let idx = 0;
    const meta0 = await page.evaluate('window.__cap.meta');
    let y = start; let lastTarget = start;
    while (y <= end && idx < 60) {
      // move to y progressively if step > 130
      if (idx > 0 && step > 130) { const from = lastTarget; const n = Math.ceil(step / 116); for (let k = 1; k < n; k++) { await cap('scrollTo', Math.round(from + (y - from) * k / n)); await page.waitForTimeout(120); } }
      await cap('scrollTo', y); await page.waitForTimeout(SETTLE);
      lastTarget = y;
      const scrollY = await page.evaluate('Math.round(window.scrollY)') as number;
      const docH = await page.evaluate('document.documentElement.scrollHeight') as number;
      // extend tracked with viewport candidates
      const extra: string[] = await cap('sample', 25, true, 3, null);
      for (const id of extra) if (!tracked.includes(id) && tracked.length < 130) tracked.push(id);
      const states = await cap('states', tracked);
      const sticky = await cap('stickyStates', stickyIds);
      const dash = await cap('dash');
      const sections = await cap('sections');
      const mid = scrollY + 450; const active = (sections.find((s: any) => mid >= s.top && mid < s.top + s.h) || {}).i || null;
      const file = `frames/${name}-${String(idx).padStart(4, '0')}.jpg`;
      await page.screenshot({ path: `${OUT}/${file}`, type: 'jpeg', quality: 80 });
      // dash crops
      const crops: string[] = [];
      if (cropDash) {
        for (const d of dash.filter((d: any) => d.tag === 'rect' && d.inView && d.w > 20 && d.w < 80)) {
          const cx = Math.max(0, d.docX - 40), cy = Math.max(0, d.vTop - 40);
          const cf = `frames/border-${name}-${String(idx).padStart(4, '0')}-${d.id}.jpg`;
          try { await page.screenshot({ path: `${OUT}/${cf}`, type: 'jpeg', quality: 85, clip: { x: cx, y: cy, width: 140, height: 130 } }); crops.push(cf); } catch {}
        }
      }
      // diff
      const changed: any[] = []; const dScroll = scrollY - prevScroll;
      const meta = await page.evaluate('window.__cap.meta') as any;
      for (const [id, s] of Object.entries<any>(states)) {
        const p = prev[id];
        if (!p) { if (idx > 0) changed.push({ id, sel: meta[id].sel, text: meta[id].text, entered: true, now: { dy: s.dy, w: s.w, h: s.h, op: s.op, tr: s.tr, fl: s.fl } }); continue; }
        const dDy = s.dy - p.dy, dDx = s.dx - p.dx, dW = s.w - p.w, dH = s.h - p.h, dOp = +(s.op - p.op).toFixed(2);
        const trChanged = JSON.stringify(s.tr) !== JSON.stringify(p.tr); const flChanged = s.fl !== p.fl;
        if (Math.abs(dDy) >= 1 || Math.abs(dDx) >= 1 || Math.abs(dW) >= 1 || Math.abs(dH) >= 1 || Math.abs(dOp) >= 0.01 || trChanged || flChanged) {
          const e: any = { id, sel: meta[id].sel, text: meta[id].text, pos: s.pos, inView: s.inView };
          if (dDx) e.dDocX = dDx; if (dDy) e.dDocY = dDy; if (dW) e.dW = dW; if (dH) e.dH = dH;
          if (dOp) e.opacity = [p.op, s.op]; if (trChanged) e.transform = [p.tr, s.tr]; if (flChanged) e.filter = [p.fl, s.fl];
          if (dDy && Math.abs(dDy - dScroll) < 2 && idx > 0) e.movesWithScroll = true;
          changed.push(e);
        }
      }
      // drop pure "moves with scroll and nothing else" noise? keep but flag; sort by magnitude
      const score = (c: any) => (c.entered ? 5 : 0) + Math.abs(c.dW || 0) + Math.abs(c.dH || 0) + (c.opacity ? 100 * Math.abs(c.opacity[1] - c.opacity[0]) : 0) + (c.transform ? 20 : 0) + (c.filter ? 10 : 0) + (c.movesWithScroll ? 0 : Math.abs(c.dDocY || 0) / 10);
      changed.sort((a, b) => score(b) - score(a));
      frames.push({ i: idx, file, targetScrollY: y, scrollY, docH, activeSectionAtMid: active, changedTotal: changed.length, changed: changed.slice(0, 40), stickyOrFixed: sticky.map((s: any) => ({ sel: s.sel, pos: s.pos, viewportTop: s.vTop, h: s.h })), dashStrokes: dash, borderCrops: crops });
      prev = states; prevScroll = scrollY; idx++; y += step;
      if (idx % 10 === 0) console.log(name, 'frame', idx, 'scrollY', scrollY, 'docH', docH);
    }
    const metaFinal = await page.evaluate('window.__cap.meta') as any;
    w(`frames/${name}.json`, { sequence: name, viewport: '1440x900', start, end, step, settleMsPerFrame: SETTLE, scrollMethod: 'window.lenis.scrollTo(y,{immediate:true,force:true}) (Lenis present) with sub-steps when step>130', trackedElementIds: Object.fromEntries(tracked.map(id => [id, metaFinal[id]])), note: 'dDocY/dDocX/dW/dH are document-space deltas vs previous frame; movesWithScroll=true means the element stays fixed in the viewport (pinned/fixed/sticky). transform fields are decomposed: tx,ty,tz in px, sx,sy scale, rot degrees.', frames });
    console.log(name, 'done frames', frames.length);
  } finally { await browser.close(); }
})();
