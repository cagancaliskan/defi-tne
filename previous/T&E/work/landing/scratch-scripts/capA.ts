import { launch, load, declineBanner, scrollTo, save, OUT, sleep } from './lib';

const hex = (rgb: string) => { const m = rgb.match(/rgba?\(([^)]+)\)/); if (!m) return rgb; const p = m[1].split(',').map(s => parseFloat(s)); const h = (n: number) => Math.round(n).toString(16).padStart(2, '0'); return '#' + h(p[0]) + h(p[1]) + h(p[2]) + (p.length > 3 && p[3] < 1 ? ' a=' + p[3] : ''); };

(async () => {
  const { browser, page, net } = await launch(true);
  const meta: any = { startedAt: new Date().toISOString() };
  meta.load = await load(page);
  meta.banner = await declineBanner(page);
  await page.waitForTimeout(1500);
  console.log(meta);
  await page.screenshot({ path: OUT + '/hero.png' });

  // ---------- dom.json ----------
  const dom = await page.evaluate(() => {
    const H = (window as any).__h;
    const wrapper = document.querySelector('.wrapper')!;
    const blocks: { el: Element; pin?: any }[] = [];
    for (const c of wrapper.children) {
      if (c.classList.contains('main-contents')) {
        const inner = c.firstElementChild!;
        for (const s of inner.children) {
          if (s.classList.contains('pin-spacer')) { const cs = getComputedStyle(s); for (const ss of s.children) blocks.push({ el: ss, pin: { cls: H.cls(s), rect: H.rect(s), position: cs.position } }); }
          else blocks.push({ el: s });
        }
      } else blocks.push({ el: c });
    }
    return blocks.map(({ el, pin }) => {
      const cs = getComputedStyle(el);
      const cnt = (sel: string) => el.querySelectorAll(sel).length;
      const ctaSel = 'a.cta-btn, button, a[class*="btn"], [class*="cta-"] a';
      return {
        tag: el.tagName.toLowerCase(), id: (el as any).id || null, class: H.cls(el).slice(0, 80), pinSpacer: pin || null,
        headings: [...el.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(h => ({ level: +h.tagName[1], text: (h.textContent || '').trim().replace(/\s+/g, ' ') })),
        text300: ((el as HTMLElement).innerText || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 300),
        bboxAtScroll0: H.rect(el), position: cs.position, backgroundColor: cs.backgroundColor, color: cs.color, backgroundImage: cs.backgroundImage.slice(0, 200),
        counts: { video: cnt('video'), canvas: cnt('canvas'), svg: cnt('svg'), img: cnt('img'), picture: cnt('picture'), lottie: cnt('[class*="lottie" i], lottie-player, dotlottie-player'), rive: cnt('canvas[class*="rive" i], canvas[id*="rive" i]'), spline: cnt('spline-viewer, [class*="spline" i]'), iframe: cnt('iframe') },
        ctas: [...new Set([...el.querySelectorAll(ctaSel)].map(b => ((b as HTMLElement).innerText || b.textContent || '').trim().replace(/\s+/g, ' ')).filter(Boolean))],
      };
    });
  });
  save('dom.json', { url: 'https://openhome.com', pageHeight: await page.evaluate(() => document.documentElement.scrollHeight), note: 'Top-level blocks in document order; blocks inside .pin-spacer wrappers are flattened and carry pinSpacer info. bboxAtScroll0 is document coords at scrollY=0 (pinned/fixed elements report their fixed position).', sections: dom });
  console.log('dom sections', dom.length);

  // ---------- nav.json (scroll 0 and others) ----------
  const navAt = async () => page.evaluate(() => {
    const H = (window as any).__h;
    const q = (sel: string) => [...document.querySelectorAll(sel)].map(el => {
      const cs = getComputedStyle(el); const r = (el as HTMLElement).getBoundingClientRect();
      return { sel, hint: H.hint(el), viewportRect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], position: cs.position, top: cs.top, zIndex: cs.zIndex, bg: cs.backgroundColor, bgImage: cs.backgroundImage.slice(0, 120), backdropFilter: (cs as any).backdropFilter || cs.getPropertyValue('-webkit-backdrop-filter'), filter: cs.filter, opacity: cs.opacity, transform: cs.transform, visibility: cs.visibility, color: cs.color, borderBottom: cs.borderBottom, boxShadow: cs.boxShadow };
    });
    return { scrollY: Math.round(scrollY), header: q('header.main'), logoMain: q('#logo-main'), mainNavUl: q('header.main ul.main-nav'), ctaNav: q('header.main ul.cta-nav'), stickyNav: q('.sticky-nav'), stickyNavInner: q('.sticky-nav > *'), stickyLogo: q('.logo-main.sticky'), demoSticky: q('.demo-sticky'), cover: q('.cover') };
  });
  const navSamples: any[] = [];
  for (const y of [0, 600, 1500, 3000, 4800, 6500, 8000]) { await scrollTo(page, y); await page.waitForTimeout(1100); navSamples.push(await navAt()); }
  const links = await page.evaluate(() => {
    const L = (sel: string) => [...document.querySelectorAll(sel)].map(a => ({ text: (a.textContent || '').trim().replace(/\s+/g, ' '), href: a.getAttribute('href') }));
    return { header: L('header.main a'), stickyNav: L('.sticky-nav a'), mobileMenu: L('.mobile-menu a'), logo: L('#logo-main a') };
  });
  save('nav.json', { links, samples: navSamples, note: 'samples[i].scrollY gives the scroll position; viewportRect is the rect in the viewport (not the document).' });
  await scrollTo(page, 600); await page.waitForTimeout(1000); await page.screenshot({ path: OUT + '/nav-600.png' });
  await scrollTo(page, 0); await page.waitForTimeout(1000);

  // ---------- second.png: scroll 900 ----------
  await scrollTo(page, 900); await page.waitForTimeout(1500); await page.screenshot({ path: OUT + '/second.png'});
  await scrollTo(page, 0); await page.waitForTimeout(1000);

  // ---------- type.json ----------
  const type = await page.evaluate(() => {
    const H = (window as any).__h;
    const sty = (el: Element | null) => { if (!el) return null; const cs = getComputedStyle(el); return { hint: H.hint(el), text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70), fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight, fontStyle: cs.fontStyle, letterSpacing: cs.letterSpacing, lineHeight: cs.lineHeight, color: cs.color, textTransform: cs.textTransform, textAlign: cs.textAlign, textDecoration: cs.textDecorationLine + ' ' + cs.textDecorationStyle, background: cs.backgroundColor, border: cs.border, borderRadius: cs.borderRadius, padding: cs.padding }; };
    const fonts = [...document.fonts].map(f => ({ family: f.family, weight: f.weight, style: f.style, status: f.status }));
    const faces: any[] = [], crossOrigin: string[] = [];
    for (const ss of [...document.styleSheets]) {
      try { for (const r of [...(ss as CSSStyleSheet).cssRules]) { if (r instanceof CSSFontFaceRule) { const src = r.style.getPropertyValue('src'); faces.push({ family: r.style.getPropertyValue('font-family'), weight: r.style.getPropertyValue('font-weight'), style: r.style.getPropertyValue('font-style'), display: r.style.getPropertyValue('font-display'), srcUrls: [...src.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(m => m[1]).slice(0, 4), srcDomains: [...new Set([...src.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(m => { try { return new URL(m[1], ss.href || location.href).host; } catch { return 'data/relative'; } }))] }); } } }
      catch (e) { crossOrigin.push((ss as CSSStyleSheet).href || 'inline'); }
    }
    const fo = (sel: string) => document.querySelector(sel);
    return {
      h1: sty(fo('h1')), h2: sty(fo('h2')), h2_api: sty(fo('.api h2')), h3: sty(fo('h3')),
      bodyParagraph: sty(fo('.hero p')), bodyParagraph_intro: sty(fo('.intro p')),
      navLinks: [...document.querySelectorAll('header.main ul.main-nav > li > a')].map(a => sty(a)),
      primaryButton: sty(fo('.hero a.cta-btn')), secondaryButton_header: sty(fo('header.main ul.cta-nav a.cta-btn')), secondaryButton_cardsRow: sty(fo('.intro .cta-group a.cta-btn')), demoStickyButton: sty(fo('.demo-sticky a.cta-btn')),
      footerLinks: [...document.querySelectorAll('footer a')].slice(0, 10).map(a => sty(a)),
      footerHeading: sty(fo('footer h2')),
      pixelFontSample_h3: sty(fo('.intro h3, .home-slider h3')), numberedList: sty(fo('.intro ul li a, .home-slider ul li a')),
      bodyElement: sty(document.body),
      loadedFonts: fonts, fontFaceRules: faces, crossOriginStylesheetsNotReadable: crossOrigin,
    };
  });
  const fontReqs = Object.values(net).filter((n: any) => n.type === 'Font').map((n: any) => ({ url: n.url, mime: n.mime, bytes: n.bytes }));
  save('type.json', { ...type, fontNetworkRequests: fontReqs });

  // ---------- colour.json ----------
  const colour = await page.evaluate(() => {
    const H = (window as any).__h;
    const count = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14);
    const txt = new Map<string, number>(), bgm = new Map<string, number>(), borders = new Map<string, number>();
    const cards: any[] = [], grads = new Set<string>(); const gradEls: any[] = [];
    for (const el of document.body.querySelectorAll('*')) {
      if (H.inSvg(el)) continue;
      const cs = getComputedStyle(el);
      const hasText = [...el.childNodes].some(n => n.nodeType === 3 && (n.textContent || '').trim());
      if (hasText) txt.set(cs.color, (txt.get(cs.color) || 0) + 1);
      if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)') bgm.set(cs.backgroundColor, (bgm.get(cs.backgroundColor) || 0) + 1);
      if (cs.borderTopWidth !== '0px' && cs.borderTopStyle !== 'none') borders.set(cs.borderTopWidth + ' ' + cs.borderTopStyle + ' ' + cs.borderTopColor, (borders.get(cs.borderTopWidth + ' ' + cs.borderTopStyle + ' ' + cs.borderTopColor) || 0) + 1);
      if (cs.backgroundImage.includes('gradient') && grads.size < 20) { if (!grads.has(cs.backgroundImage)) { grads.add(cs.backgroundImage); gradEls.push({ hint: H.hint(el), value: cs.backgroundImage.slice(0, 400) }); } }
      const r = el.getBoundingClientRect(); const br = parseFloat(cs.borderTopLeftRadius) || 0;
      if (br >= 8 && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && r.width > 60 && r.height > 40 && cards.length < 6) cards.push({ hint: H.hint(el), rect: H.rect(el), background: cs.backgroundColor, color: cs.color, border: cs.border, borderRadius: cs.borderRadius, boxShadow: cs.boxShadow });
    }
    const root = [...document.styleSheets].flatMap(ss => { try { return [...(ss as CSSStyleSheet).cssRules]; } catch { return []; } }).filter(r => r instanceof CSSStyleRule && /^:root|^html$|^body$/.test((r as CSSStyleRule).selectorText || '')) as CSSStyleRule[];
    const vars: Record<string, string> = {}; for (const r of root) for (const p of [...r.style]) if (p.startsWith('--')) vars[p] = r.style.getPropertyValue(p).trim();
    const pb = document.querySelector('.hero a.cta-btn'); const pcs = pb ? getComputedStyle(pb) : null;
    const sb = document.querySelector('header.main ul.cta-nav a.cta-btn'); const scs = sb ? getComputedStyle(sb) : null;
    const pick = (cs: CSSStyleDeclaration | null) => cs && ({ background: cs.backgroundColor, color: cs.color, border: cs.border, boxShadow: cs.boxShadow, borderRadius: cs.borderRadius, padding: cs.padding, fontFamily: cs.fontFamily, fontSize: cs.fontSize, letterSpacing: cs.letterSpacing, textTransform: cs.textTransform });
    return { textColours: count(txt), backgroundColours: count(bgm), borders: count(borders), primaryButton: pick(pcs), secondaryButton_header: pick(scs), cards, gradients: gradEls, cssVariablesRoot: vars, canvasHeroBackdrop: getComputedStyle(document.body).backgroundColor };
  });
  const toHex = (arr: [string, number][]) => arr.map(([c, n]) => ({ css: c, hex: hex(c), count: n }));
  const perSection = dom.map((s: any) => ({ class: s.class, backgroundColor: s.backgroundColor, backgroundHex: hex(s.backgroundColor), color: s.color, colorHex: hex(s.color), backgroundImage: s.backgroundImage }));
  save('colour.json', { sectionBackgrounds: perSection, textColours: toHex(colour.textColours), backgroundColours: toHex(colour.backgroundColours), borders: colour.borders, primaryButton: colour.primaryButton, secondaryButton_header: colour.secondaryButton_header, cards: colour.cards, gradients: colour.gradients, cssVariablesRoot: colour.cssVariablesRoot });

  // ---------- warm-up scroll (lazy loads + sampling running animations) ----------
  const animSamples: any[] = [];
  const animAt = async () => page.evaluate(() => {
    const H = (window as any).__h;
    const out: any[] = [];
    for (const a of document.getAnimations()) {
      const t: Element | null = (a.effect as any)?.target || null; const timing: any = a.effect?.getTiming?.() || {};
      const kind = (a as any).animationName !== undefined ? 'CSSAnimation' : (a as any).transitionProperty !== undefined ? 'CSSTransition' : 'WAAPI';
      out.push({ kind, name: (a as any).animationName || (a as any).transitionProperty || (a as any).id || '', target: t ? H.hint(t) : null, duration: timing.duration, easing: timing.easing, iterations: timing.iterations, direction: timing.direction, delay: timing.delay, state: a.playState });
    }
    return { total: out.length, byKind: out.reduce((m: any, o) => (m[o.kind] = (m[o.kind] || 0) + 1, m), {}), items: out.slice(0, 60) };
  });
  const lastY = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y <= lastY; y += 450) { await scrollTo(page, y); await page.waitForTimeout(350); if ([0, 1800, 4800, 5600, 7500, 8800].some(v => Math.abs(v - y) < 225)) animSamples.push({ scrollY: y, ...(await animAt()) }); }
  await scrollTo(page, 0); await page.waitForTimeout(2500);
  try { await page.waitForLoadState('networkidle', { timeout: 8000 }); } catch {}
  save('_animSamples.json', animSamples);

  // ---------- full.png ----------
  await page.waitForTimeout(1000);
  await page.screenshot({ path: OUT + '/full.png', fullPage: true });
  console.log('full.png done');

  // ---------- assets.json ----------
  const assets = await page.evaluate(() => {
    const H = (window as any).__h;
    const u = (s: string | null) => { if (!s) return null; try { const x = new URL(s, location.href); return { domain: x.host, path: x.pathname + (x.search ? '?' + x.search.slice(1, 80) : '') }; } catch { return { raw: s.slice(0, 120) }; } };
    const imgs = [...document.images].map(i => ({ src: u(i.getAttribute('src')), currentSrc: u(i.currentSrc), natural: i.naturalWidth + 'x' + i.naturalHeight, rendered: Math.round(i.getBoundingClientRect().width) + 'x' + Math.round(i.getBoundingClientRect().height), alt: i.alt, loading: i.loading, inPicture: !!i.closest('picture'), y: Math.round(i.getBoundingClientRect().y + scrollY), hint: H.hint(i) }));
    const sources = [...document.querySelectorAll('picture source')].map(s => ({ type: s.getAttribute('type'), media: s.getAttribute('media'), srcset: (s.getAttribute('srcset') || '').split(',').slice(0, 2).map(x => x.trim().split(' ')[0]).map(x => u(x)) })).slice(0, 15);
    const bgImgs: any[] = []; for (const el of document.body.querySelectorAll('*')) { if (H.inSvg(el)) continue; const bi = getComputedStyle(el).backgroundImage; if (bi.includes('url(') && bgImgs.length < 30) bgImgs.push({ hint: H.hint(el), url: u((bi.match(/url\(["']?([^"')]+)/) || [])[1]) }); }
    const videos = [...document.querySelectorAll('video')].map(v => ({ src: u(v.currentSrc || v.getAttribute('src')), poster: u(v.poster), autoplay: v.autoplay, loop: v.loop, muted: v.muted, playsInline: v.playsInline, w: v.videoWidth, h: v.videoHeight, duration: v.duration, hint: H.hint(v) }));
    const probe = (t: string) => { try { return !!document.createElement('canvas').getContext(t); } catch { return false; } };
    const log = (window as any).__capLog;
    const canvases = [...document.querySelectorAll('canvas')].map(c => { const r = c.getBoundingClientRect(); const ctxs = log.ctx.filter((x: any) => x.id === c.id && x.cls === String(c.className) && x.w === c.width).map((x: any) => x.type + (x.ok ? '' : '(null)')); return { id: c.id || null, class: String(c.className), attrSize: c.width + 'x' + c.height, cssRect: H.rect(c), contextsRequested: [...new Set(ctxs)], hint: H.hint(c) }; });
    const svgs = [...document.querySelectorAll('svg')]; const usesDash = (s: Element) => !![s, ...s.querySelectorAll('*')].find(e => { const cs = getComputedStyle(e); return cs.strokeDasharray !== 'none' && cs.strokeDasharray !== '' || e.hasAttribute('stroke-dasharray'); });
    const svgInfo = { count: svgs.length, withDasharray: svgs.filter(usesDash).length, sample: svgs.slice(0, 10).map(s => ({ hint: H.hint(s), viewBox: s.getAttribute('viewBox'), size: Math.round(s.getBoundingClientRect().width) + 'x' + Math.round(s.getBoundingClientRect().height), dash: usesDash(s), children: s.querySelectorAll('*').length })) };
    const globalsList = ['gsap', 'ScrollTrigger', 'Lenis', 'lenis', 'THREE', 'lottie', 'rive', 'Rive', 'Spline', 'Webflow', 'jQuery', '$', 'framerMotion', 'Motion', 'LocomotiveScroll', 'ScrollSmoother', '__NUXT__', '__nuxt', 'dataLayer', 'fbq', 'PIXI', 'barba', 'Swiper', 'Splitting', 'SplitText'];
    const globals = Object.fromEntries(globalsList.map(g => [g, (window as any)[g] !== undefined]));
    const extraGlobals = Object.keys(window).filter(k => /rive|gsap|scroll|lenis|three|webgl|animate/i.test(k)).slice(0, 20);
    return { imgs, pictureSources: sources, backgroundImages: bgImgs, videos, canvases, webglProbe: { webgl: probe('webgl'), webgl2: probe('webgl2'), '2d': probe('2d') }, svgInfo, globals, extraGlobals, htmlClass: document.documentElement.className, scripts: [...document.scripts].map(s => s.src).filter(Boolean).map(s => s.slice(0, 120)), modulepreloads: [...document.querySelectorAll('link[rel=modulepreload], link[rel=preload]')].map(l => ({ rel: l.getAttribute('rel'), as: l.getAttribute('as'), href: (l.getAttribute('href') || '').slice(0, 120) })).slice(0, 40), contextLog: log.ctx };
  });
  // network totals
  const cls = (n: any) => { const url = n.url.split('?')[0].toLowerCase(); if (/\.riv$/.test(url)) return 'rive'; if (/\.(woff2?|ttf|otf)$/.test(url) || n.type === 'Font') return 'fonts'; if (n.type === 'Image' || /\.(png|jpe?g|webp|avif|gif|svg)$/.test(url)) return 'images'; if (n.type === 'Media' || /\.(mp4|webm|mov)$/.test(url)) return 'video'; if (n.type === 'Script') return 'scripts'; if (n.type === 'Stylesheet') return 'css'; if (n.type === 'Document') return 'document'; return 'other(' + n.type + ')'; };
  const totals: Record<string, { count: number; bytes: number }> = {};
  const all = Object.values(net).filter((n: any) => n.url && !n.url.startsWith('data:'));
  for (const n of all as any[]) { const k = cls(n); totals[k] = totals[k] || { count: 0, bytes: 0 }; totals[k].count++; totals[k].bytes += n.bytes || 0; }
  const bundleHits = await page.evaluate(async () => {
    const urls = [...new Set(performance.getEntriesByType('resource').map((r: any) => r.name).filter((n: string) => /openhome\.com\/_nuxt\/.*\.js/.test(n)))] as string[];
    const kws: Record<string, RegExp> = { ScrollTrigger: /ScrollTrigger/g, gsap: /gsap|GreenSock/gi, 'pin-spacer': /pin-spacer/g, lenis: /lenis/gi, rive: /rive-app|riveWasm|\.riv\b|Rive/g, three: /WebGLRenderer|THREE\./g, lottie: /lottie/gi, spline: /spline/gi, framerMotion: /framer-motion|motion-dom/gi, splitText: /SplitText|splitting/gi, webgl: /getContext\(["']webgl/g, canvas2d: /getContext\(["']2d/g };
    const out: any[] = [];
    for (const u of urls.slice(0, 30)) { try { const t = await (await fetch(u)).text(); const hits: any = {}; for (const [k, re] of Object.entries(kws)) { const m = t.match(re); if (m) hits[k] = m.length; } out.push({ bundle: u.split('/').pop(), bytes: t.length, hits }); } catch { out.push({ bundle: u, error: true }); } }
    return out;
  });
  save('assets.json', { ...assets, network: { totalsByType: totals, requestCount: all.length, riveFiles: (all as any[]).filter(n => /\.riv/i.test(n.url)).map(n => ({ url: n.url, bytes: n.bytes })), largest: (all as any[]).sort((a, b) => (b.bytes || 0) - (a.bytes || 0)).slice(0, 15).map(n => ({ url: n.url.slice(0, 150), type: n.type, mime: n.mime, bytes: n.bytes })), imageFormats: Object.entries((all as any[]).filter(n => cls(n) === 'images').reduce((m: any, n) => (m[n.mime] = (m[n.mime] || 0) + 1, m), {})), domains: Object.entries((all as any[]).reduce((m: any, n) => { try { const h = new URL(n.url).host; m[h] = (m[h] || 0) + 1; } catch {} return m; }, {})) }, bundleKeywordScan: bundleHits });
  save('_net.json', all);

  // ---------- motion.json ----------
  const motion = await page.evaluate(() => {
    const H = (window as any).__h;
    let keyframes = 0; const names: string[] = [], cross: string[] = [], kfDetail: any[] = [];
    const walk = (rules: CSSRuleList) => { for (const r of [...rules]) { if (r instanceof CSSKeyframesRule) { keyframes++; names.push(r.name); if (kfDetail.length < 40) kfDetail.push({ name: r.name, frames: [...r.cssRules].map(f => (f as CSSKeyframeRule).keyText + '{' + (f as CSSKeyframeRule).style.cssText.slice(0, 100) + '}').slice(0, 4) }); } else if ((r as any).cssRules) walk((r as any).cssRules); } };
    for (const ss of [...document.styleSheets]) { try { walk((ss as CSSStyleSheet).cssRules); } catch { cross.push((ss as CSSStyleSheet).href || 'inline'); } }
    const running: any[] = [], trans: any[] = [];
    for (const el of document.body.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.animationName !== 'none' && running.length < 40) running.push({ hint: H.hint(el), animationName: cs.animationName, duration: cs.animationDuration, timing: cs.animationTimingFunction, iteration: cs.animationIterationCount, direction: cs.animationDirection, delay: cs.animationDelay, fill: cs.animationFillMode, playState: cs.animationPlayState });
      if (/transform|opacity|all/.test(cs.transitionProperty) && cs.transitionDuration !== '0s' && trans.length < 40 && !H.inSvg(el)) trans.push({ hint: H.hint(el), property: cs.transitionProperty, duration: cs.transitionDuration, timing: cs.transitionTimingFunction, delay: cs.transitionDelay });
    }
    const log = (window as any).__capLog;
    const will = [...document.body.querySelectorAll('*')].filter(e => getComputedStyle(e).willChange !== 'auto').slice(0, 25).map(e => ({ hint: H.hint(e), willChange: getComputedStyle(e).willChange }));
    const pins = [...document.querySelectorAll('.pin-spacer')].map(p => { const cs = getComputedStyle(p); return { class: H.cls(p), rect: H.rect(p), inlineStyle: (p as HTMLElement).getAttribute('style')?.slice(0, 200), child: p.firstElementChild ? H.hint(p.firstElementChild) : null }; });
    return { keyframesRules: { count: keyframes, names: [...new Set(names)].slice(0, 80), detail: kfDetail, crossOriginSheetsNotReadable: cross }, runningCssAnimationsAtScroll0: running, transitionsOnTransformOpacity: trans, intersectionObservers: log.io.length, intersectionObserverOptions: log.io.slice(0, 20), resizeObservers: log.ro, eventListenersWatched: log.listeners, rafCalls: log.raf, waapiAnimateCalls: log.waapi, pinSpacers: pins, willChange: will, inlineStyleElementsCount: document.querySelectorAll('[style]').length, animatedViaInlineStyleSample: [...document.querySelectorAll('[style*="transform"], [style*="opacity"]')].slice(0, 30).map(e => ({ hint: H.hint(e), style: (e.getAttribute('style') || '').slice(0, 160) })), htmlHasLenisClass: /lenis/.test(document.documentElement.className), htmlScrollBehavior: getComputedStyle(document.documentElement).scrollBehavior, bodyOverflow: getComputedStyle(document.body).overflow };
  });
  // rAF rate and scroll smoothing test
  const rafRate = await page.evaluate(async () => { const L = (window as any).__capLog; const a = L.raf; await new Promise(r => setTimeout(r, 1000)); return L.raf - a; });
  const wheelTest = await (async () => { await scrollTo(page, 0); await page.waitForTimeout(500); await page.mouse.move(700, 450); await page.mouse.wheel(0, 300); const samples: number[] = []; for (let i = 0; i < 12; i++) { samples.push(await page.evaluate(() => Math.round(scrollY * 10) / 10)); await page.waitForTimeout(50); } return samples; })();
  save('motion.json', { ...motion, rafCallsPerSecondIdle: rafRate, runningAnimationsSampledByScroll: animSamples, wheelSmoothingTest: { description: 'scrollY sampled every ~50ms after one page.mouse.wheel(0,300); a smooth-scroll library would show gradual easing across many samples, native wheel scroll in headless Chromium jumps/steps', samples: wheelTest } });
  await scrollTo(page, 0);
  save('_meta.json', meta);
  await browser.close();
  console.log('A done');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
