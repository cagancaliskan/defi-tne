import { launch, load, declineBanner, scrollTo, save, OUT, SP, pw } from './lib';
import fs from 'fs'; import crypto from 'crypto';
const trackJs = fs.readFileSync(SP + '/track.js', 'utf8'), measureJs = fs.readFileSync(SP + '/measure.js', 'utf8'), settleJs = fs.readFileSync(SP + '/settle.js', 'utf8');
const pad = (n: number) => String(Math.round(n)).padStart(4, '0');
const sha = (b: Buffer) => crypto.createHash('sha1').update(b).digest('hex').slice(0, 10);
function diff(prev: any, cur: any) {
  const ch: any[] = []; const pm: any = {}; if (prev) for (const t of prev.tracked) pm[t.label] = t;
  for (const t of cur.tracked) { const p = pm[t.label]; const f: string[] = [];
    if (!p) f.push('first'); else { if (t.r.join() !== p.r.join()) f.push('rect'); if (t.o !== p.o) f.push('opacity'); if (t.tf !== p.tf) f.push('transform'); if (t.cp !== p.cp) f.push('clipPath'); if (t.fl !== p.fl) f.push('filter'); if (t.br !== p.br) f.push('borderRadius'); if (t.pos !== p.pos) f.push('position'); if (t.bg !== p.bg) f.push('bg'); }
    if (f.length) ch.push({ label: t.label, key: t.key, changed: f, rect: t.r, opacity: t.o, transform: t.tf, clipPath: t.cp === 'none' ? undefined : t.cp, filter: t.fl === 'none' ? undefined : t.fl, position: t.pos }); }
  return ch;
}
(async () => {
  const { browser, page } = await launch();
  await load(page); await declineBanner(page); await page.waitForTimeout(2500);
  // ---------- Part 1: static analysis ----------
  const stat = await page.evaluate(async () => {
    const H = (window as any).__h;
    const h2 = [...document.querySelectorAll('h2')].find(h => /complete sdk/i.test(h.textContent || ''))!;
    const sec = h2.closest('.api') || h2.closest('.section-wrapper') || h2.parentElement!;
    let html = sec.outerHTML.replace(/\s+d="[^"]{80,}"/g, (m) => ' d="…[' + m.length + ' chars path data]"').replace(/\n\s+/g, '\n');
    const full = html.length; if (html.length > 40000) { html = html.slice(0, 40000); html = html.slice(0, html.lastIndexOf('>') + 1) + '\n<!-- TRIMMED at 40 KB; full length ' + full + ' chars -->'; }
    const props = ['display', 'position', 'top', 'left', 'zIndex', 'backgroundColor', 'backgroundImage', 'color', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform', 'textAlign', 'margin', 'padding', 'border', 'borderRadius', 'boxShadow', 'opacity', 'transform', 'transformOrigin', 'overflow', 'willChange', 'transition', 'animationName', 'mixBlendMode', 'filter', 'width', 'height', 'maxWidth'];
    const styles: any[] = [];
    const walk = (el: Element, depth: number) => { if (styles.length >= 70 || H.inSvg(el) || el.tagName.toLowerCase() === 'svg' && depth > 6) return; const cs = getComputedStyle(el); const r = H.rect(el); if (r[2] * r[3] > 0 || el.tagName === 'CANVAS') { const o: any = { hint: H.hint(el), tag: el.tagName.toLowerCase(), rectDoc: r, text: ((el as any).childNodes.length && [...el.childNodes].some(n => n.nodeType === 3 && (n.textContent || '').trim())) ? (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50) : undefined }; for (const p of props) { const v = (cs as any)[p]; if (v && !['none', 'normal', 'auto', '0px', 'static', 'visible', 'rgba(0, 0, 0, 0)', 'initial', '0s', 'all 0s ease 0s', 'matrix(1, 0, 0, 1, 0, 0)'].includes(v) && !(p === 'opacity' && v === '1')) o[p] = String(v).slice(0, 120); } styles.push(o); } for (const c of el.children) walk(c, depth + 1); };
    walk(sec, 0);
    const svgs = [...sec.querySelectorAll('svg')].map((s, i) => ({ i, hint: H.hint(s), viewBox: s.getAttribute('viewBox'), size: Math.round(s.getBoundingClientRect().width) + 'x' + Math.round(s.getBoundingClientRect().height), dash: [s, ...s.querySelectorAll('*')].some(e => e.hasAttribute('stroke-dasharray') || (getComputedStyle(e).strokeDasharray !== 'none' && getComputedStyle(e).strokeDasharray !== '')), html: s.outerHTML.length <= 40000 ? s.outerHTML : null, parentIsImgPlaceholder: !!s.closest('li') }));
    const imgs = [...sec.querySelectorAll('img')].map(i => ({ hint: H.hint(i), src: i.getAttribute('src'), currentSrc: i.currentSrc, natural: i.naturalWidth + 'x' + i.naturalHeight, rendered: Math.round(i.getBoundingClientRect().width) + 'x' + Math.round(i.getBoundingClientRect().height), alt: i.alt, loading: i.loading, inPicture: !!i.closest('picture'), sources: [...(i.closest('picture')?.querySelectorAll('source') || [])].map(s => ({ type: s.getAttribute('type'), srcset: (s.getAttribute('srcset') || '').slice(0, 160) })) }));
    const canv = [...sec.querySelectorAll('canvas')].map(c => ({ id: c.id, class: String(c.className), attrSize: c.width + 'x' + c.height, cssRectDoc: H.rect(c), cssTransform: getComputedStyle(c).transform, parentHint: H.hint(c.parentElement!), parentStyle: { position: getComputedStyle(c.parentElement!).position, overflow: getComputedStyle(c.parentElement!).overflow, height: getComputedStyle(c.parentElement!).height }, ctxRequested: (window as any).__capLog.ctx.filter((x: any) => x.id === c.id).map((x: any) => x.type) }));
    const vids = [...sec.querySelectorAll('video')].length;
    const trans: any[] = []; for (const el of sec.querySelectorAll('*')) { if (H.inSvg(el)) continue; const cs = getComputedStyle(el); if (cs.transitionDuration !== '0s' && trans.length < 40) trans.push({ hint: H.hint(el), property: cs.transitionProperty, duration: cs.transitionDuration, timing: cs.transitionTimingFunction, delay: cs.transitionDelay }); }
    const inline = [...sec.querySelectorAll('[style]')].slice(0, 40).map(e => ({ hint: H.hint(e), style: (e.getAttribute('style') || '').slice(0, 200) }));
    // Rive file strings
    let riveStrings: any = null; try { const buf = new Uint8Array(await (await fetch('/riv/500-api-scroll.riv')).arrayBuffer()); const runs: string[] = []; let cur = ''; for (const b of buf) { if (b >= 32 && b < 127) cur += String.fromCharCode(b); else { if (cur.length >= 4) runs.push(cur); cur = ''; } } if (cur.length >= 4) runs.push(cur); const uniq = [...new Set(runs)]; riveStrings = { bytes: buf.length, header: String.fromCharCode(...buf.slice(0, 4)), uniqueAsciiRuns: uniq.slice(0, 150) }; } catch (e) { riveStrings = { error: String(e) }; }
    const hdr = sec.querySelector('header');
    return { html, fullLength: full, headingText: (h2.textContent || '').trim(), secHint: H.hint(sec), secRectDoc: H.rect(sec), secClass: H.cls(sec), styles, svgs, imgs, canv, videos: vids, trans, inline, riveStrings, headerText: hdr ? (hdr as HTMLElement).innerText.replace(/\s+/g, ' ').slice(0, 400) : null, capabilitiesText: ((sec.querySelector('.capabilities') as HTMLElement | null)?.innerText || '').replace(/\s+/g, ' ').slice(0, 600) };
  });
  fs.writeFileSync(OUT + '/sdk-section.html', '<!-- DOM subtree of ' + stat.secHint + ' (SDK section). Path data longer than 80 chars is replaced by a placeholder. -->\n' + stat.html);
  stat.svgs.forEach((s: any) => { if (s.html) fs.writeFileSync(OUT + '/sdk-svg-' + String(s.i).padStart(2, '0') + '.svg', s.html); delete s.html; });
  const { html: _h, ...statRest } = stat as any;
  save('sdk-section.json', statRest);
  console.log('sec', stat.secHint, stat.secRectDoc, 'styles', stat.styles.length, 'svgs', stat.svgs.length, 'imgs', stat.imgs.length, 'canvas', stat.canv.length);
  const top = stat.secRectDoc[1], h = stat.secRectDoc[3];
  // ---------- Part 2: frame sequence ----------
  const cfg = { root: '.api', max: 40, keys: ['.api', '.api > .content-wrapper', '.api header', '.api h2', '.api header p', '.api header .cta-group', '.api .anim-wrap', '#rive-eco', '.api .capabilities', '.api .capabilities h2', '.api .capabilities p', '.api .capabilities .cta-group', '.api .capabilities ul', '.api .capabilities li|all', '.demo-sticky', '.sticky-nav', '#logo-main'] };
  await page.evaluate('window.__trkCfg = ' + JSON.stringify(cfg));
  await scrollTo(page, top - 700); await page.waitForTimeout(800);
  const n = await page.evaluate(trackJs); console.log('tracked', n);
  const start = Math.max(0, Math.round((top - 600) / 80) * 80), end = Math.min(9769 - 900, top + h + 600);
  let prev: any = null; const frames: any[] = [];
  for (let y = start; y <= end; y += 80) {
    await scrollTo(page, y); const st: any = await page.evaluate(settleJs); await page.waitForTimeout(250);
    const name = 'sdk-' + pad(y) + '.jpg';
    await page.screenshot({ path: OUT + '/frames/' + name, type: 'jpeg', quality: 80 });
    const m: any = await page.evaluate(measureJs); const ch = diff(prev, m);
    frames.push({ file: name, scrollY: m.scrollY, settle: st, trackedChanged: ch, unchangedCount: m.tracked.length - ch.length, globalChanged: m.globalChanged, globalChangedCount: m.globalChangedCount });
    prev = m; process.stdout.write(y + ' ');
  }
  save('frames/sdk.json', { description: 'SDK section frames every 80px of scroll from (sectionTop-600) to (sectionBottom+600). sectionTop/height in document px at scroll 0.', sectionTop: top, sectionHeight: h, start, end, frames });
  // ---------- Part 3: time vs scroll tests on the eco canvas ----------
  const shot = async () => sha(await page.screenshot({ type: 'png' }));
  const cvY = stat.canv[0].cssRectDoc[1], cvH = stat.canv[0].cssRectDoc[3];
  const yMid = Math.round(cvY + cvH / 2 - 450);
  const tests: any = { canvasDoc: stat.canv[0].cssRectDoc, yMid };
  await scrollTo(page, yMid); await page.evaluate(settleJs); await page.waitForTimeout(1200);
  tests.timeDriven = { description: 'viewport PNG hashes at fixed scroll (yMid), 600ms apart; identical hashes => no ambient time-driven motion in view', hashes: [] as any[] };
  const tt0 = Date.now();
  for (let i = 0; i < 8; i++) { const buf = await page.screenshot({ type: 'png' }); tests.timeDriven.hashes.push({ ms: Date.now() - tt0, sha: sha(buf) }); if (i % 2 === 0) await page.screenshot({ path: OUT + '/frames/sdk-time-' + pad(Date.now() - tt0) + '.jpg', type: 'jpeg', quality: 80 }); await page.waitForTimeout(600); }
  const hAt = async (y: number) => { await scrollTo(page, y); await page.evaluate(settleJs); await page.waitForTimeout(900); return shot(); };
  tests.scrollDeterminism = { description: 'hash at yMid reached from above, then from below, then again from above; equal hashes => canvas state is a pure function of scroll position', fromAbove1: await hAt(yMid - 500).then(() => hAt(yMid)), fromBelow: await hAt(yMid + 600).then(() => hAt(yMid)), fromAbove2: await hAt(yMid - 300).then(() => hAt(yMid)) };
  tests.scrollSweep = [] as any[]; for (const dy of [-400, -200, -100, 0, 100, 200, 400]) tests.scrollSweep.push({ y: yMid + dy, sha: await hAt(yMid + dy) });
  // reaction latency after a jump
  await hAt(yMid - 600); await scrollTo(page, yMid); const lat: any[] = []; const l0 = Date.now(); for (const w of [0, 100, 200, 400, 700, 1200]) { await page.waitForTimeout(w ? w - (Date.now() - l0 > w ? 0 : 0) : 0); lat.push({ msAfterJump: Date.now() - l0, sha: await shot() }); } tests.latencyAfterJump = lat;
  // pointer reaction
  await scrollTo(page, yMid); await page.waitForTimeout(1000); const base = await shot(); const ptr: any[] = [{ at: 'baseline', sha: base }];
  for (const [x, y] of [[300, 300], [720, 450], [1100, 600], [200, 700]]) { await page.mouse.move(x, y, { steps: 8 }); await page.waitForTimeout(500); ptr.push({ at: x + ',' + y, sha: await shot() }); }
  tests.pointerReaction = ptr;
  save('sdk-tests.json', tests);
  console.log('\n', JSON.stringify(tests.timeDriven.hashes.map((h: any) => h.sha)), JSON.stringify(tests.scrollDeterminism), JSON.stringify(tests.scrollSweep.map((s: any) => s.sha)), JSON.stringify(tests.latencyAfterJump.map((s: any) => s.sha)), JSON.stringify(ptr.map(p => p.sha)));
  await browser.close(); console.log('C done');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
