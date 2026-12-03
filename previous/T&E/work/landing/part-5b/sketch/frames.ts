import { writeFileSync } from 'node:fs'
import sample from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/landing/sample.json'
import { revealProgress } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/landing/chart-geometry'
import { closingField, flyerAt, mixInk, parseRgba } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/landing/mark-geometry'
import { oklchToRgba } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/ui/oklch'
const OUT = process.argv[2]!
const se = (sample as any).series.find((x: any) => x.code === 'TE.openai_gc.us-east.D2.6-12')
const values: number[] = se.history.map((p: any) => Number(p.value))
const T = { bg: oklchToRgba('oklch(0.145 0 0)'), white: oklchToRgba('oklch(0.985 0 0)'), up: oklchToRgba('oklch(0.792 0.209 152)'), down: oklchToRgba('oklch(0.708 0 0)'), flat: oklchToRgba('oklch(0.62 0 0)'), muted: oklchToRgba('oklch(0.708 0 0)') }
const ink = (dir: 'up' | 'down' | 'flat', mix: number) => (mix <= 0 ? T[dir] : mix >= 1 ? T.white : mixInk(parseRgba(T[dir])!, parseRgba(T.white)!, mix))
function frame(name: string, W: number, H: number, p: number, phone = false) {
  const bandH = phone ? Math.max(260, H * 0.4) : Math.max(340, H * 0.5)
  const f = closingField({ values, width: W, height: bandH, scale: 1 })
  const lift = Math.min(1, Math.max(0, (p - 0.3) / 0.4))
  const stop = 30 * (1 - lift)
  const bandTop = phone ? H - bandH : H - bandH
  let rects = ''
  for (const x of f.flyers) {
    const at = flyerAt(x, p, 1, f.geo.dojiHeight)
    if (!at.body) continue
    const c = ink(x.candle.direction, at.mix)
    for (const r of [at.wick, at.body]) if (r) rects += `<rect x="${r.x.toFixed(2)}" y="${r.y.toFixed(2)}" width="${Math.max(1, r.w).toFixed(2)}" height="${Math.max(1, r.h).toFixed(2)}" fill="${c}"/>`
  }
  const right = (W - Math.min(W, 1280)) / 2 + 24
  const colW = phone ? W - 48 : (Math.min(W, 1280) - 48 - 48) / 2
  const fs = phone ? 36 : Math.min(Math.max(36, 8 + 0.04 * W), 72)
  const left0 = right
  const top0 = phone ? 80 : 0.14 * H
  const lines = phone ? ['Transfer the AI', 'commitment you', "won't use."] : ['Transfer the AI', 'commitment you', "won't use."]
  let words = lines.map((t, i) => `<text x="${left0}" y="${top0 + fs * (i + 0.85) * 1.04}" font-family="Helvetica" font-weight="300" font-size="${fs}" fill="${T.white}">${t}</text>`).join('')
  const after = top0 + fs * lines.length * 1.04 + 32
  words += `<rect x="${left0}" y="${after}" width="150" height="44" rx="10" fill="none" stroke="#555"/><text x="${left0 + 18}" y="${after + 27}" font-family="Helvetica" font-size="15" fill="${T.white}">Request access</text>`
  words += `<text x="${left0}" y="${after + 44 + 12 + 28}" font-family="Helvetica" font-size="13" fill="${T.muted}">Not ready for an account? Join the waitlist →</text>`
  const formX = phone ? left0 : W - right - 384
  const formY = phone ? after + 44 + 12 + 44 + 48 : top0 + 8
  words += `<text x="${formX}" y="${formY + 16}" font-family="Helvetica" font-size="14" fill="${T.muted}">Get new published prices by email on Mondays.</text>`
  words += `<text x="${formX}" y="${formY + 50}" font-family="Helvetica" font-size="13" fill="${T.white}">Your email address</text><rect x="${formX}" y="${formY + 60}" width="384" height="40" rx="10" fill="none" stroke="#444"/>`
  words += `<rect x="${formX}" y="${formY + 116}" width="210" height="44" rx="10" fill="none" stroke="#555"/><text x="${formX + 16}" y="${formY + 143}" font-family="Helvetica" font-size="14" fill="${T.white}">Email me the prices weekly</text>`
  words += `<text x="${formX}" y="${formY + 188}" font-family="Helvetica" font-size="13" fill="${T.muted}">One email a week. Stop it any time.</text>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff" stop-opacity="0"/><stop offset="${stop}%" stop-color="#fff" stop-opacity="1"/><stop offset="100%" stop-color="#fff" stop-opacity="1"/></linearGradient>
<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${bandH}"><rect x="0" y="0" width="${W}" height="${bandH}" fill="url(#g)"/></mask></defs>
<rect width="${W}" height="${H}" fill="${T.bg}"/>
<g transform="translate(0 ${bandTop})"><g ${phone ? '' : 'mask="url(#m)"'}>${rects}</g></g>
${words}
</svg>`
  writeFileSync(`${OUT}/${name}.svg`, svg)
}
for (const p of [0, 0.4, 0.55, 0.68, 0.8, 1]) frame(`d1440-p${String(Math.round(p * 100)).padStart(3, '0')}`, 1440, 810, p)
frame('d1920-p000', 1920, 1080, 0)
frame('d1920-p100', 1920, 1080, 1)
frame('d1024-p000', 1024, 768, 0)
frame('phone-390', 390, 1300, 1, true)
