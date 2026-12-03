import { launch, load, declineBanner } from './lib';
(async () => {
  const { browser, page } = await launch();
  console.log(await load(page));
  console.log(await declineBanner(page));
  const info = await page.evaluate(() => {
    const H = (window as any).__h;
    const sty = (el: Element) => { const cs = getComputedStyle(el); return { hint: H.hint(el), text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60), ff: cs.fontFamily, fs: cs.fontSize, fw: cs.fontWeight, ls: cs.letterSpacing, lh: cs.lineHeight, c: cs.color, bg: cs.backgroundColor, bd: cs.border, br: cs.borderRadius, tt: cs.textTransform, rect: H.rect(el) }; };
    return {
      h1: [...document.querySelectorAll('h1')].map(sty), h2: [...document.querySelectorAll('h2')].map(sty).slice(0, 8), h3: [...document.querySelectorAll('h3')].map(sty).slice(0, 8),
      links: [...document.querySelectorAll('a')].map(a => ({ t: (a.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30), h: a.getAttribute('href'), hint: H.hint(a), y: H.rect(a)[1] })).slice(0, 70),
      fonts: [...document.fonts].map(f => f.family + ' ' + f.weight + ' ' + f.style + ' ' + f.status),
      ps: [...document.querySelectorAll('p')].map(sty).slice(0, 8),
    };
  });
  console.log(JSON.stringify(info, null, 0).replace(/\},\{/g, '},\n{'));
  await browser.close();
})();
