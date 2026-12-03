import { launch, load } from './lib';
(async () => {
  const { browser, page } = await launch();
  await load(page); await page.waitForTimeout(2500);
  console.log(JSON.stringify(await page.evaluate(() => {
    const H = (window as any).__h; const o: any = {};
    const g = (el: Element, p?: string) => { const c = getComputedStyle(el, p); return { border: c.border, borderLeft: c.borderLeft, borderTop: c.borderTop, bg: c.backgroundColor, bgImg: c.backgroundImage.slice(0, 160), content: c.content, w: c.width, h: c.height, left: c.left, top: c.top }; };
    const gl = document.querySelector('.intro.gridlines') as Element; o.gridlinesIntro = { el: g(gl), before: g(gl, '::before'), after: g(gl, '::after') };
    const row = document.querySelector('.resources .row.gridlines') as Element; o.rowGridlines = { el: g(row), before: g(row, '::before'), after: g(row, '::after') };
    const res = document.querySelector('.resources h2.alt') as Element; o.resourcesH2 = { ff: getComputedStyle(res).fontFamily, letterFF: getComputedStyle(res.querySelector('.letter') || res).fontFamily, size: getComputedStyle(res).fontSize, cls: H.cls(res) };
    o.logoTicker = [...document.querySelectorAll('.hero .logo-ticker img')].map(i => ({ src: (i as HTMLImageElement).currentSrc.split('/').slice(-2).join('/'), w: (i as HTMLImageElement).naturalWidth, h: (i as HTMLImageElement).naturalHeight })).slice(0, 12);
    o.sideOrnament = [...document.querySelectorAll('.side-ornament')].map(e => ({ cls: H.cls(e), html: e.innerHTML.slice(0, 200), rect: H.rect(e) }));
    o.slideImgs = [...document.querySelectorAll('.home-slider img')].map(i => ({ src: (i as HTMLImageElement).currentSrc.split('/').slice(-1)[0].slice(0, 60), nat: (i as HTMLImageElement).naturalWidth + 'x' + (i as HTMLImageElement).naturalHeight }));
    o.mainWidths = { contentWrapperPmax: (() => { const e = document.querySelector('.content-wrapper.p-max'); return e ? getComputedStyle(e).maxWidth + ' / padding ' + getComputedStyle(e).padding : null; })(), sectionWrapperPad: getComputedStyle(document.querySelector('.section-wrapper.lt.gridlines') as Element).padding };
    o.heroTickerCss = (() => { const e = document.querySelector('.logo-ticker') as Element; const c = getComputedStyle(e); return { display: c.display, justify: c.justifyContent, gap: c.gap, animation: c.animationName }; })();
    o.introWave = (() => { const e = document.querySelector('.intro-wave') as Element; const c = getComputedStyle(e); return { bg: c.backgroundColor, br: c.borderRadius, h: c.height, overflow: c.overflow }; })();
    o.demoCSS = (() => { const e = document.querySelector('.demo-sticky') as Element; const c = getComputedStyle(e); return { pos: c.position, right: c.right, bottom: c.bottom, zIndex: c.zIndex }; })();
    return o;
  }), null, 0));
  await browser.close();
})();
