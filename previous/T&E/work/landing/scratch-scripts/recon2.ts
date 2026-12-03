import { launch, gotoAndSettle, w, OUT } from './common';
import * as fs from 'fs';
(async () => {
  const { browser, page } = await launch();
  try {
    await gotoAndSettle(page);
    const html = await page.content();
    fs.mkdirSync(OUT + '/raw', { recursive: true });
    fs.writeFileSync(OUT + '/raw/rendered-scroll0.html', html);
    const info = await page.evaluate(() => {
      const desc = (e: Element, d = 0): any => {
        const r = e.getBoundingClientRect();
        return { tag: e.tagName.toLowerCase(), id: e.id, cls: (e.getAttribute('class')||'').slice(0,80), y: Math.round(r.top+scrollY), h: Math.round(r.height), w: Math.round(r.width), kids: d < 3 ? Array.from(e.children).map(c => desc(c, d+1)) : e.children.length };
      };
      return desc(document.body);
    });
    console.log(JSON.stringify(info, null, 1).slice(0, 9000));
  } finally { await browser.close(); }
})();
