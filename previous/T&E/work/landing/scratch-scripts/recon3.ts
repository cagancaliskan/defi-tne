import { launch, gotoAndSettle } from './common';
(async () => {
  const { browser, page } = await launch();
  try {
    await gotoAndSettle(page);
    const info = await page.evaluate(() => {
      const root = document.querySelector('div.min-h-screen.theme-kp > div.relative.z-10')!;
      const desc = (e: Element, d: number): any => {
        const r = e.getBoundingClientRect(); const cs = getComputedStyle(e);
        return { tag: e.tagName.toLowerCase(), id: e.id, cls: (e.getAttribute('class')||'').slice(0,90), y: Math.round(r.top+scrollY), h: Math.round(r.height), pos: cs.position, bg: cs.backgroundColor, txt: (e as HTMLElement).innerText?.slice(0,50).replace(/\n/g,' | '), kids: d > 0 ? Array.from(e.children).map(c => desc(c, d-1)) : e.children.length };
      };
      return desc(root, 2);
    });
    console.log(JSON.stringify(info, null, 0).replace(/\},\{/g, '},\n{'));
  } finally { await browser.close(); }
})();
