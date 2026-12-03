import { launch, gotoAndSettle } from './common';
(async () => {
  const { browser, page } = await launch();
  try {
    await gotoAndSettle(page); await page.waitForTimeout(2500);
    const code = (y: number) => `(() => { window.lenis ? window.lenis.scrollTo(${y},{immediate:true,force:true}) : window.scrollTo(0,${y}); return 1; })()`;
    const dump = `(() => {
      const root = document.querySelector('main > div > section');
      const out = [];
      const walk = (e, d) => { if (d > 6) return; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); const st = (e.getAttribute('style')||'').replace(/\\s+/g,' ').slice(0,110); const c=(e.getAttribute('class')||'').replace(/data-v-\\w+/g,'').trim().split(/\\s+/).slice(0,4).join('.'); out.push('  '.repeat(d) + e.tagName.toLowerCase() + (e.id?'#'+e.id:'') + (c?'.'+c.slice(0,70):'') + ' [' + cs.position + ' ' + Math.round(r.left) + ',' + Math.round(r.top+scrollY) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + (cs.opacity!=='1'?' op='+(+cs.opacity).toFixed(2):'') + (cs.transform!=='none'?' tf':'') + '] ' + (st?'style="'+st+'"':'') + (e.children.length===0 ? ' "'+((e.innerText||'').trim().slice(0,24))+'"' : '')); Array.from(e.children).slice(0, 8).forEach(k => walk(k, d+1)); };
      walk(root, 0); return out.join('\\n');
    })()`;
    console.log('--- scroll 0'); console.log(await page.evaluate(dump) as string);
  } finally { await browser.close(); }
})();
