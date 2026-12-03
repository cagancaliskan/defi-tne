import { launch, gotoAndSettle, declineCookies, w, OUT } from './common';
(async () => {
  const { browser, page, net } = await launch();
  try {
    const r = await gotoAndSettle(page);
    console.log('status', r);
    console.log('title', await page.title(), page.url());
    await page.screenshot({ path: OUT + '/_recon.png' });
    const banner = await page.evaluate(() => {
      const t = Array.from(document.querySelectorAll('button,a')).map(e => (e as HTMLElement).innerText?.trim()).filter(x => x && /cookie|accept|reject|decline|necessary|consent|allow/i.test(x));
      return t.slice(0, 20);
    });
    console.log('consent-ish buttons', banner);
    const info = await page.evaluate(() => ({
      h: document.documentElement.scrollHeight,
      bodyLen: document.body.innerText.length,
      globals: ['gsap','ScrollTrigger','Lenis','THREE','lottie','rive','Spline','Webflow','jQuery','$','framerMotion','__NEXT_DATA__','__NUXT__','__framer_importFromPackage','Shopify','ScrollSmoother','locomotive','LocomotiveScroll'].filter(k => (window as any)[k] !== undefined),
      h1: document.querySelector('h1')?.textContent?.trim().slice(0,200),
      scripts: Array.from(document.scripts).map(s => s.src).filter(Boolean).slice(0, 40),
    }));
    console.log(JSON.stringify(info, null, 1));
  } finally { await browser.close(); }
})();
