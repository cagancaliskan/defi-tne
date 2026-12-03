import { chromium, Browser, BrowserContext, Page } from '@playwright/test';
import * as fs from 'fs';
export const OUT = '/Users/cagancaliskan/Desktop/T&E/work/landing/references/linearity';
export const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const HOOKS = `
(function(){
  if (window.__hooks) return;
  var H = window.__hooks = { io: [], ioCount: 0, listeners: {}, raf: 0, resizeObs: 0, mutObs: 0, scrollTo: 0, matchMedia: [] };
  function desc(el){ try { if(!el || !el.tagName) return String(el); var c = (el.getAttribute && el.getAttribute('class')||'').slice(0,60); return el.tagName.toLowerCase() + (el.id?'#'+el.id:'') + (c?'.'+c.trim().split(/\\s+/).slice(0,3).join('.'):''); } catch(e){ return '?'; } }
  var IO = window.IntersectionObserver;
  if (IO) {
    window.IntersectionObserver = function(cb, opts){
      var inst = new IO(cb, opts); H.ioCount++;
      var o = { opts: opts ? { root: !!opts.root, rootMargin: opts.rootMargin, threshold: opts.threshold } : null, targets: [] };
      H.io.push(o);
      var orig = inst.observe.bind(inst);
      inst.observe = function(t){ if (o.targets.length < 40) o.targets.push(desc(t)); return orig(t); };
      return inst;
    };
    window.IntersectionObserver.prototype = IO.prototype;
  }
  var add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function(t, f, o){
    if (t==='scroll'||t==='wheel'||t==='touchmove'||t==='pointermove'||t==='mousemove'||t==='resize') { var k = t + ':' + (this===window?'window':this===document?'document':desc(this)); H.listeners[k] = (H.listeners[k]||0)+1; }
    return add.call(this, t, f, o);
  };
  var raf = window.requestAnimationFrame; window.requestAnimationFrame = function(f){ H.raf++; return raf.call(window, f); };
  var RO = window.ResizeObserver; if (RO) { window.ResizeObserver = function(cb){ H.resizeObs++; return new RO(cb); }; window.ResizeObserver.prototype = RO.prototype; }
  var gc = HTMLCanvasElement.prototype.getContext;
  H.canvasCtx = [];
  HTMLCanvasElement.prototype.getContext = function(t){ try { H.canvasCtx.push({ type: t, w: this.width, h: this.height, el: desc(this) }); } catch(e){} return gc.apply(this, arguments); };
})();
`;

export const jsBodies: Record<string,string> = {};
export type Net = { url: string; type: string; status: number; bytes: number; ct: string };
export async function launch() {
  const browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, userAgent: UA, locale: 'en-US' });
  await context.addInitScript('window.__name = window.__name || function(f){return f;};');
  await context.addInitScript(HOOKS);
  const page = await context.newPage();
  const net: Net[] = [];
  page.on('response', async (r) => {
    try {
      const req = r.request();
      let bytes = 0;
      const h = r.headers();
      bytes = parseInt(h['content-length'] || '0', 10) || 0;
      if (!bytes) { try { const b = await r.body(); bytes = b.length; } catch {} }
      net.push({ url: r.url(), type: req.resourceType(), status: r.status(), bytes, ct: h['content-type'] || '' });
      if (req.resourceType()==='script' && /linearity\.io/.test(r.url())) { try { const t = await r.text(); jsBodies[r.url()] = t; } catch {} }
    } catch {}
  });
  return { browser, context, page, net };
}
export async function gotoAndSettle(page: Page) {
  const resp = await page.goto('https://www.linearity.io', { waitUntil: 'domcontentloaded', timeout: 45000 });
  let idle = true;
  try { await page.waitForLoadState('networkidle', { timeout: 20000 }); } catch { idle = false; await page.waitForTimeout(6000); }
  return { status: resp?.status(), idle };
}
export async function declineCookies(page: Page): Promise<string> {
  const sels = [
    'button:has-text("Reject all")', 'button:has-text("Reject All")', 'button:has-text("Decline")', 'button:has-text("Necessary only")',
    'button:has-text("Only necessary")', 'button:has-text("Essential only")', 'button:has-text("Deny")', 'button:has-text("Reject")',
    '#onetrust-reject-all-handler', '#CybotCookiebotDialogBodyButtonDecline', 'button:has-text("Refuse")', 'a:has-text("Reject all")',
  ];
  for (const s of sels) {
    const el = page.locator(s).first();
    if (await el.count().catch(() => 0)) {
      try { if (await el.isVisible()) { await el.click({ timeout: 3000 }); await page.waitForTimeout(1200); return 'clicked: ' + s; } } catch {}
    }
  }
  return 'no-banner-detected';
}
export function w(name: string, data: any) { fs.writeFileSync(`${OUT}/${name}`, typeof data === 'string' ? data : JSON.stringify(data, null, 2)); }
