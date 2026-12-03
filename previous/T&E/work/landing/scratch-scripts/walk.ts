import { seeded } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/landing/closing-matrix'
function walk(rows: number, n: number, MOMENTUM: number, KICK: number, REACH: number, PULL: number, seed = 0x5f17) {
  const random = seeded(seed)
  const lo = 2, hi = rows - 2, mid = (lo + hi) / 2, reach = rows * REACH
  let price = mid, v = 0
  const out: { h: number; up: boolean }[] = []
  for (let i = 0; i < n; i++) {
    const before = price
    const kick = (random() + random() - 1) * KICK
    const over = Math.abs(price - mid) - reach
    const pull = over > 0 ? -Math.sign(price - mid) * PULL * (over / reach + 1) : 0
    v = Math.max(-1, Math.min(1, v * MOMENTUM + kick + pull))
    price = Math.max(lo, Math.min(hi, price + v))
    if (price === lo || price === hi) v = 0
    out.push({ h: Math.round(price), up: price > before })
  }
  return out
}
const rows = 58, cols = 170
const [M, K, R, P] = (process.env.W ?? "").split(" ").map(Number)
const hs = walk(rows, 3000, M!, K!, R!, P!)
const windows = [] as string[]
for (let s = 0; s + cols <= hs.length; s += 300) { const w = hs.slice(s, s + cols); windows.push(`${Math.min(...w.map(p => p.h))}-${Math.max(...w.map(p => p.h))}`) }
let flips = 0; for (let i = 1; i < hs.length; i++) if (hs[i]!.up !== hs[i-1]!.up) flips++
console.log('ranges', windows.join(' '), 'overall', Math.min(...hs.map(p=>p.h)), Math.max(...hs.map(p=>p.h)), 'up%', (hs.filter(p=>p.up).length/hs.length*100).toFixed(0), 'flips/170', (flips/hs.length*170).toFixed(0))
const part = hs.slice(600, 600 + cols)
const lines: string[] = []
for (let r = 0; r < rows; r++) { let s = ''; for (let c = 0; c < cols; c++) { const p = part[c]!; s += rows - r <= p.h ? (p.up ? '#' : (rows - r === p.h ? '^' : '.')) : ' ' } lines.push(s) }
console.log(lines.slice(8, 50).join('\n'))
