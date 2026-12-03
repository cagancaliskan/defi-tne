import { matrixGrid, fitLockup, LOCKUP_X_HEIGHT, walkHeights } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/landing/closing-matrix'
const cases: [number, number][] = [[1920, 1080], [1440, 900], [1280, 800], [1000, 540], [768, 1024], [390, 844], [1440, 810]]
for (const [w, vh] of cases) {
  const band = w >= 768 ? Math.max(340, vh * 0.56) : Math.max(300, vh * 0.52)
  const g = matrixGrid(w, band)
  const f = fitLockup(g.cols, g.rows)
  console.log(`${w}x${vh} band ${band.toFixed(1)} step ${g.step.toFixed(3)} cell ${g.cell.toFixed(2)}/${g.gap.toFixed(2)} ${g.cols}x${g.rows}=${g.cols * g.rows} xh ${(LOCKUP_X_HEIGHT * f.scale).toFixed(2)} box y ${f.y.toFixed(2)} h ${f.height.toFixed(2)}`)
}
const rows = 58, cols = 170
const hs = walkHeights(rows, cols * 2)
for (const part of [hs.slice(0, cols), hs.slice(cols)]) {
  const lines: string[] = []
  for (let r = 0; r < rows; r++) {
    let s = ''
    for (let c = 0; c < cols; c++) {
      const p = part[c]!
      s += rows - r <= p.height ? (p.up ? '#' : (rows - r === p.height ? '^' : '.')) : ' '
    }
    lines.push(s)
  }
  console.log(lines.join('\n'))
  console.log('min', Math.min(...part.map((p) => p.height)), 'max', Math.max(...part.map((p) => p.height)), 'up', part.filter((p) => p.up).length)
}
