import { it } from 'vitest'
import { markLayout } from '@/lib/landing/mark-geometry'

it('arith', () => {
  const rows: string[] = []
  for (const [w, h] of [[1000, 540], [1280, 700], [1440, 900], [1440, 810], [768, 540], [1000, 480], [1024, 600]] as const) {
    const band = w >= 768 ? Math.max(260, 0.5 * h) : Math.max(240, 0.46 * h)
    const m = markLayout(w, band, 1)
    const pt = Math.max(32, 0.07 * h)
    const fs = Math.min(Math.min(Math.max(36, 8 + 0.04 * w), 72), (w - 32) / (17 * 0.5))
    const fsEn = Math.min(Math.min(Math.max(36, 8 + 0.04 * w), 72), (w - 32) / (10 * 0.5))
    for (const lines of [2, 3, 4]) {
      const h2 = lines * fsEn * 1.04
      const wordsEnd = pt + h2 + 32 + 44 + 16 + 44
      const pad = band - 64
      const stageH = Math.max(h, wordsEnd + pad)
      const markTop = stageH - band + m.top // m.top is within band from the band's top (band height = canvas)
      rows.push(`${w}x${h} band=${band.toFixed(1)} fsEN=${fsEn.toFixed(1)} fsTR=${fs.toFixed(1)} lines=${lines} wordsEnd=${wordsEnd.toFixed(1)} stage=${stageH.toFixed(1)} markTop=${markTop.toFixed(1)} markH=${(m.bars[2]!.y + m.bars[2]!.h - m.bars[0]!.y)} markW=${m.bars[1]!.w} air=${(markTop - wordsEnd).toFixed(1)} fadeBottom=${(stageH - band + 0.3 * band).toFixed(1)}`)
    }
  }
  require('fs').writeFileSync('/private/tmp/claude-501/-Users-cagancaliskan-Desktop-T-E/08f1ce45-a663-4aab-8f09-e02fc183f735/scratchpad/arith.out', rows.join(String.fromCharCode(10)))
})
