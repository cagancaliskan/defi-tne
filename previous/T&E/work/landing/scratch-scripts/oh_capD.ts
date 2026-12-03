import { launch, load, declineBanner, scrollTo, save, OUT } from './lib';
const pad = (n: number) => String(Math.round(n)).padStart(4, '0');
(async () => {
  const { browser, page } = await launch();
  await load(page); await declineBanner(page); await page.waitForTimeout(2500);

  // ---- A) code snippets: how scroll feeds Rive / ScrollTrigger config ----
  const snippets = await page.evaluate(async () => {
    const urls = [...new Set(performance.getEntriesByType('resource').map((r: any) => r.name).filter((n: string) => /openhome\.com\/_nuxt\/.*\.js/.test(n)))] as string[];
    const out: any[] = [];
    const pats: [string, RegExp][] = [['rive+scroll', /.{0,260}(500-api-scroll|\.riv["'`]).{0,260}/g], ['scrollTrigger', /.{0,200}ScrollTrigger\.create.{0,300}/g], ['stateMachine', /.{0,160}(stateMachines|StateMachineInput|inputs\(|\.value\s*=).{0,200}/g], ['scrub', /.{0,200}scrub.{0,200}/g], ['clipPath', /.{0,200}clipPath.{0,200}/g], ['SplitText/letters', /.{0,200}(class="letter"|className\s*=\s*["']letter|"letter").{0,260}/g], ['pin', /.{0,160}pin(Spacing)?\s*:.{0,200}/g]];
    for (const u of urls) { let t = ''; try { t = await (await fetch(u)).text(); } catch { continue; } if (!/ScrollTrigger|rive|gsap|clipPath/i.test(t)) continue; const hits: any = {}; for (const [k, re] of pats) { const m = [...t.matchAll(re)].slice(0, 4).map(x => x[0].replace(/\s+/g, ' ').slice(0, 520)); if (m.length) hits[k] = m; } if (Object.keys(hits).length) out.push({ bundle: u.split('/').pop(), size: t.length, hits }); }
    return out;
  });
  save('code-snippets.json', { note: 'Regex context windows (<=520 chars each, up to 4 per pattern) around key words in the first-party JS bundles; minified code, indicative only.', snippets });

  // ---- B) SDK heading letter reveal: trigger position + timing ----
  const reveal = await page.evaluate(async () => {
    const h2 = [...document.querySelectorAll('h2')].find(h => /complete sdk/i.test(h.textContent || ''))!;
    const letters = [...h2.querySelectorAll('.letter')] as HTMLElement[];
    const st = (el: HTMLElement) => { const cs = getComputedStyle(el); return { o: +(+cs.opacity).toFixed(3), color: cs.color, ts: cs.textShadow.slice(0, 60), tf: cs.transform }; };
    const top = h2.getBoundingClientRect().top + scrollY;
    // slow scroll to find trigger
    window.scrollTo({ top: Math.max(0, top - 1100), behavior: 'instant' as any }); await new Promise(r => setTimeout(r, 600));
    let trigY: number | null = null; const log: any[] = [];
    for (let y = Math.max(0, top - 1100); y <= top - 100; y += 20) { window.scrollTo({ top: y, behavior: 'instant' as any }); await new Promise(r => setTimeout(r, 70)); const s = st(letters[0]); if (s.o > 0 || s.color !== 'rgba(255, 252, 247, 0)') { trigY = y; break; } }
    const t0 = performance.now(); const series: any[] = [];
    for (let i = 0; i < 50; i++) { series.push({ t: Math.round(performance.now() - t0), first: st(letters[0]), mid: st(letters[Math.floor(letters.length / 2)]), last: st(letters[letters.length - 1]) }); await new Promise(r => setTimeout(r, 40)); }
    return { headingDocTop: top, letterCount: letters.length, triggerScrollY: trigY, headingViewportYAtTrigger: trigY === null ? null : Math.round(top - trigY), initialInlineStyle: letters[0].getAttribute('style'), series: series.filter((_, i) => i % 2 === 0) };
  });
  save('reveal.json', { description: 'SDK heading per-letter reveal: scroll position where letter[0] first starts to change (slow scroll in 20px steps), then first/mid/last letter state sampled every 80ms (t=ms after trigger detection).', ...reveal });
  console.log('reveal trigger', reveal.triggerScrollY, reveal.headingViewportYAtTrigger);

  // ---- C) jump tests on the SDK canvas: is the 500+ formation scroll-bound or time-triggered? ----
  const jumpFrames: any[] = [];
  const jump = async (from: number, to: number, tag: string) => {
    await scrollTo(page, from); await page.waitForTimeout(1500);
    await scrollTo(page, to); const t0 = Date.now();
    for (const w of [0, 80, 160, 300, 500, 800, 1200, 1800]) { const el = Date.now() - t0; if (w > el) await page.waitForTimeout(w - el); const ms = Date.now() - t0; const name = 'sdk-jump-' + tag + '-' + pad(ms) + '.jpg'; await page.screenshot({ path: OUT + '/frames/' + name, type: 'jpeg', quality: 70 }); jumpFrames.push({ file: name, tag, from, to, msAfterJump: ms }); }
  };
  await jump(4700, 5360, 'up');
  await jump(5360, 4700, 'down');
  save('frames/sdk-jump.json', { description: 'Jump from scrollY a to b in one step, then screenshots at increasing delays: if the destination state is already final at ~0-80ms the state is a function of scroll position; if it evolves over ~1s it is a time-based tween (or smoothed).', frames: jumpFrames });
  await browser.close(); console.log('D done');
})().catch(e => { console.error('FAIL', e); process.exit(1); });
