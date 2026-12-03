import { launch, gotoAndSettle, declineCookies, w, OUT, jsBodies } from './common';
import * as fs from 'fs';

const DOM_JS = `(() => {
  const sel = (e) => { const c=(e.getAttribute('class')||'').trim().split(/\\s+/).slice(0,3).join('.'); return e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(c?'.'+c:''); };
  const out = [];
  const root = document.querySelector('div.min-h-screen.theme-kp > div.relative.z-10');
  const blocks = [];
  const hdr = root.querySelector('header'); if (hdr) blocks.push({ el: hdr, role: 'header' });
  const main = root.querySelector('main > div'); Array.from(main.children).forEach((c,i)=>blocks.push({ el:c, role:'main-section-'+(i+1) }));
  const ft = root.querySelector('footer'); if (ft) blocks.push({ el: ft, role: 'footer' });
  for (const b of blocks) {
    const e = b.el; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
    const heads = Array.from(e.querySelectorAll('h1,h2,h3,h4,h5,h6')).slice(0,14).map(h => ({ level: +h.tagName[1], text: (h.innerText||h.textContent||'').trim().replace(/\\s+/g,' ').slice(0,160) }));
    const ctas = Array.from(e.querySelectorAll('a,button')).map(a => (a.innerText||'').trim().replace(/\\s+/g,' ')).filter(t => t && t.length < 60);
    const cnt = (q) => e.querySelectorAll(q).length;
    out.push({
      role: b.role, tag: e.tagName.toLowerCase(), id: e.id, class: (e.getAttribute('class')||'').slice(0,80),
      bbox: { x: Math.round(r.left), y: Math.round(r.top + scrollY), w: Math.round(r.width), h: Math.round(r.height) },
      position: cs.position, backgroundColor: cs.backgroundColor, backgroundImage: cs.backgroundImage.slice(0,200), color: cs.color,
      headings: heads,
      text300: (e.innerText||'').trim().replace(/\\s+/g,' ').slice(0,300),
      counts: { video: cnt('video'), canvas: cnt('canvas'), svg: cnt('svg'), img: cnt('img'), lottie: cnt('[class*=lottie],lottie-player,dotlottie-player,[data-lottie]'), rive: cnt('[class*=rive],rive-canvas'), spline: cnt('spline-viewer,[class*=spline]'), picture: cnt('picture'), iframe: cnt('iframe') },
      ctaTexts: Array.from(new Set(ctas)).slice(0,24),
      childCount: e.children.length,
      childOutline: Array.from(e.children).slice(0,12).map(k => { const kr=k.getBoundingClientRect(); return { sel: sel(k), y: Math.round(kr.top+scrollY), h: Math.round(kr.height), w: Math.round(kr.width), text: (k.innerText||'').trim().replace(/\\s+/g,' ').slice(0,60) }; })
    });
  }
  return out;
})()`;

const TYPE_JS = `(() => {
  const props = ['fontFamily','fontSize','fontWeight','letterSpacing','lineHeight','color','textTransform','fontFeatureSettings','textAlign'];
  const pick = (e) => { if (!e) return null; const cs = getComputedStyle(e); const o = { text: (e.innerText||e.textContent||'').trim().replace(/\\s+/g,' ').slice(0,80), tag: e.tagName.toLowerCase(), class: (e.getAttribute('class')||'').slice(0,80) }; props.forEach(p => o[p] = cs[p]); return o; };
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width>0 && r.height>0; };
  const all = (q, root=document) => Array.from(root.querySelectorAll(q)).filter(vis);
  const btns = all('a,button').map(e => ({ e, t:(e.innerText||'').trim().replace(/\\s+/g,' ') })).filter(x => x.t && x.t.length<40);
  const byText = (t) => btns.filter(x => x.t === t).map(x => x.e);
  const res = {};
  res.h1 = pick(document.querySelector('h1'));
  res.h2_first = pick(all('h2')[0]); res.h2_all = all('h2').slice(0,10).map(pick);
  res.h3_first = pick(all('h3')[0]); res.h3_all = all('h3').slice(0,10).map(pick);
  res.bodyParagraph = pick(all('main p').find(p => (p.innerText||'').trim().length > 60));
  res.bodyParagraphs = all('main p').filter(p => (p.innerText||'').trim().length > 40).slice(0,6).map(pick);
  res.navLinks = all('header a, header button').slice(0,14).map(pick);
  res.buttonsCandidates = btns.slice(0,30).map(x => Object.assign(pick(x.e), { bg: getComputedStyle(x.e).backgroundColor, bgImage: getComputedStyle(x.e).backgroundImage.slice(0,160) }));
  res.footerLinks = all('footer a').slice(0,12).map(pick);
  res.fontsLoaded = Array.from(document.fonts).map(f => ({ family: f.family, weight: f.weight, style: f.style, status: f.status, stretch: f.stretch }));
  res.rootFontSize = getComputedStyle(document.documentElement).fontSize;
  res.bodyFont = getComputedStyle(document.body).fontFamily;
  return res;
})()`;

(async () => {
  const { browser, page, net } = await launch();
  try {
    const r = await gotoAndSettle(page);
    const consent = await declineCookies(page);
    console.log('goto', r, 'consent', consent, 'title', await page.title());
    // scroll-through to hydrate lazy sections
    const H0 = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y <= H0; y += 400) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await page.waitForTimeout(250); }
    await page.waitForTimeout(1500);
    try { await page.waitForLoadState('networkidle', { timeout: 8000 }); } catch {}
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(1500);
    const H = await page.evaluate(() => document.documentElement.scrollHeight);
    console.log('height before/after', H0, H);

    // late consent check
    const consent2 = await declineCookies(page);
    console.log('consent2', consent2);

    await page.screenshot({ path: OUT + '/hero.png' });
    await page.screenshot({ path: OUT + '/full.png', fullPage: true });
    await page.evaluate(() => window.scrollTo(0, 900)); await page.waitForTimeout(1500);
    await page.screenshot({ path: OUT + '/second.png' });
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(1200);

    w('dom.json', { capturedAt: new Date().toISOString(), url: 'https://www.linearity.io', docHeight: H, viewport: '1440x900', consent: consent + ' / ' + consent2, sections: await page.evaluate(DOM_JS) });
    w('type.json', await page.evaluate(TYPE_JS));

    // network totals
    const bucket = (n: any) => { const u = n.url.split('?')[0].toLowerCase(); if (n.type==='image' || /\.(png|jpe?g|webp|avif|gif|svg|ico)$/.test(u)) return 'images'; if (n.type==='media' || /\.(mp4|webm|mov|m4v)$/.test(u)) return 'video'; if (n.type==='font' || /\.(woff2?|ttf|otf)$/.test(u)) return 'fonts'; if (n.type==='script') return 'scripts'; if (n.type==='stylesheet') return 'css'; if (n.type==='document') return 'document'; if (/json|lottie/.test(u)) return 'json-data'; return 'other'; };
    const totals: any = {}; const byDomain: any = {};
    for (const n of net) { const b = bucket(n); totals[b] = totals[b] || { count: 0, bytes: 0 }; totals[b].count++; totals[b].bytes += n.bytes; let d = ''; try { d = new URL(n.url).host; } catch {} byDomain[d] = (byDomain[d]||0) + n.bytes; }
    w('raw/network.json', { totals, byDomain, requests: net.map(n => ({ ...n, url: n.url.slice(0,200) })) });
    fs.writeFileSync(OUT + '/raw/_totals.json', JSON.stringify({ totals, byDomain }, null, 2));
    console.log('network totals', JSON.stringify(totals));
    // save js body list for sniffing (kept in scratch)
    fs.writeFileSync('/private/tmp/claude-501/-Users-cagancaliskan-Desktop-T-E/08f1ce45-a663-4aab-8f09-e02fc183f735/scratchpad/jsbodies.json', JSON.stringify(jsBodies));
    console.log('js bodies', Object.keys(jsBodies).length);
    fs.writeFileSync(OUT + '/raw/rendered-after-scrollthrough.html', await page.content());
  } finally { await browser.close(); }
})();
