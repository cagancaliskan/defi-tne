import { createRequire } from 'module';
import fs from 'fs';
const req = createRequire('/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/package.json');
export const pw = req('@playwright/test');
export const OUT = '/Users/cagancaliskan/Desktop/T&E/work/landing/references/openhome';
export const SP = '/private/tmp/claude-501/-Users-cagancaliskan-Desktop-T-E/08f1ce45-a663-4aab-8f09-e02fc183f735/scratchpad';
export const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
export const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
export const save = (name: string, data: any) => fs.writeFileSync(OUT + '/' + name, typeof data === 'string' ? data : JSON.stringify(data, null, 1));
export async function launch(withCdp = false) {
  const browser = await pw.chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, userAgent: UA, locale: 'en-US' });
  await ctx.addInitScript({ content: fs.readFileSync(SP + '/init.js', 'utf8') });
  const page = await ctx.newPage();
  let net: Record<string, any> = {};
  if (withCdp) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    cdp.on('Network.requestWillBeSent', (e: any) => { net[e.requestId] = { ...(net[e.requestId] || {}), url: e.request.url, type: e.type, t: e.timestamp }; });
    cdp.on('Network.responseReceived', (e: any) => { const n = net[e.requestId] || (net[e.requestId] = { url: e.response.url, type: e.type }); n.mime = e.response.mimeType; n.status = e.response.status; });
    cdp.on('Network.loadingFinished', (e: any) => { if (net[e.requestId]) net[e.requestId].bytes = e.encodedDataLength; });
  }
  return { browser, ctx, page, net };
}
export async function load(page: any) {
  const resp = await page.goto('https://openhome.com', { waitUntil: 'domcontentloaded', timeout: 45000 });
  let idle = true;
  try { await page.waitForLoadState('networkidle', { timeout: 20000 }); } catch { idle = false; await page.waitForTimeout(6000); }
  return { status: resp?.status(), idle, title: await page.title() };
}
export async function declineBanner(page: any): Promise<string> {
  const res = await page.evaluate(() => {
    const t = document.body.innerText.toLowerCase();
    return { cookie: /cookie|consent|gdpr/.test(t), btns: [...document.querySelectorAll('button, a[role=button]')].map(b => (b as HTMLElement).innerText.trim()).filter(Boolean).slice(0, 15) };
  });
  const labels = [/^\s*(decline|reject( all)?|deny|necessary only|only necessary|essential only|refuse|no thanks)\s*$/i, /reject/i, /decline/i, /necessary/i];
  for (const re of labels) {
    const loc = page.getByRole('button', { name: re });
    if (await loc.count()) { try { const tx = await loc.first().innerText(); await loc.first().click({ timeout: 3000 }); await page.waitForTimeout(800); return 'declined via: ' + tx; } catch {} }
  }
  return 'no banner (cookieText=' + res.cookie + ', buttons=' + JSON.stringify(res.btns) + ')';
}
export async function scrollTo(page: any, y: number) { await page.evaluate((y: number) => window.scrollTo({ top: y, behavior: 'instant' as any }), y); }
