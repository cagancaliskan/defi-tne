import { launch, load, save } from './lib';
(async () => {
  const { browser, page } = await launch();
  await load(page);
  const res = await page.evaluate(async () => {
    const urls = [...new Set(performance.getEntriesByType('resource').map((r: any) => r.name).filter((n: string) => /openhome\.com\/_nuxt\/.*\.js/.test(n)))] as string[];
    const qs: [string, string, number, number][] = [
      ['sdk-scroll-input', 'g.name==="scroll")', 150, 1500],
      ['letter-reveal', 'textShadow', 500, 900],
      ['demo-sticky', 'anim-resize', 300, 900],
      ['logo-ticker', 'logo-ticker', 300, 900],
      ['scrolling-wrap', 'scrolling-wrap', 300, 900],
      ['cover', '".cover"', 300, 900],
      ['hero-load-timeline', 'elastic.out(1.2,2)', 700, 300],
    ];
    const out: any[] = [];
    for (const u of urls) { let t = ''; try { t = await (await fetch(u)).text(); } catch { continue; } for (const [name, needle, before, after] of qs) { let i = t.indexOf(needle); let n = 0; while (i >= 0 && n < 2) { out.push({ name, bundle: u.split('/').pop(), ctx: t.slice(Math.max(0, i - before), i + after).replace(/\s+/g, ' ') }); i = t.indexOf(needle, i + needle.length + 2000); n++; } } }
    return out;
  });
  save('code-snippets-more.json', { note: 'Context windows around key strings in first-party minified bundles (indicative only).', items: res });
  for (const r of res) console.log('\n###', r.name, r.bundle, '\n', r.ctx.slice(0, 1900));
  await browser.close();
})();
