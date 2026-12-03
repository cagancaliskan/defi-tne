  /* The layouts worked through, from the scene's classes (a static estimate; the hook measures the real boxes): the
     band is the stage's backdrop (part 1g), 62svh from md (never under 380 px), 50svh below (never under 280 px), at the
     stage's foot; the bento is p-4 gap-4 in a grid the screen's height, eight columns (part 8). The index cell is p-6
     from md (p-5 below), its caption above a gap-4.
       · THE CAPTION (part 9, 18 Oct 2026, the landing editorial scale): no longer a fixed 110 px but four lines at the
         scale's steps, so a function of the window (`caption` below): 165 px at 1728, 156 at 1440, 142 at 1000, 133 at 390.
       · From md (part 8b, 18 Oct 2026, the orchestrator's capture): ONE `auto` row, centred in the grid. The index cell
         is five columns wide and its free area a box of the band's aspect as wide as the cell (`md:aspect-(--band-aspect)`),
         so the cell is 48 + caption + 16 + inner / aspect tall, capped at the stage less its gutters (vh − 32,
         `md:max-h-[calc(100svh-2rem)]`), where the area shrinks. The providers tile needs `providersNeed` — at the title
         role under a 24 rem content box (the cell under 432 px), at display from it — and its rows share the rest (part
         8d). The row is the taller of the two (the index cell stretched to it, never past its cap, its area at its foot),
         and the cells' top is 16 + (vh − 32 − row) / 2. The caption's growth grows the row, never the slot.
       · Below md (the mechanism unchanged): the index over the providers tile, the index taking what the providers tile
         (`providers` px, its content: about 240 since part 9) leaves of the screen; the area fills the cell. */
  /** The index caption (app/[locale]/page.tsx `figureCaption`, part 9): the label (1.4 a line), the value (1.1), the day
   *  (1.4) and the last line — two lines of 1.45 in `max-w-sm`: the English line is about 24.6 em, the Turkish 27.6, so
   *  two lines at every window from 16 px (318 px wide at 390) to 19.6 px (384 at 1728) — and three gap-1s. */
  const caption = (vw: number) => 2 * 1.4 * step('label', vw) + 1.1 * step('value', vw) + 2 * 1.45 * step('line', vw) + 3 * 4
  /** The providers tile summed from its classes (part 9; the rows then share the free height, part 8d): from md p-6 48,
   *  the label (1.4 a line), the line mt-2 + two lines of 1.45 in its 30ch (three in a content box under 15 rem — the
   *  768 × 1024 cell, 218 px inside; English "Reserved capacity and minimums at these providers." is about 24 em), the
   *  list's pt-4 16 and six rows of 26 at the title role or 30 at display (from a 24 rem content box), "and others" mt-2
   *  + 1.4 a line; on the phone p-5 40, pt-6 24, three callout rows of 22 in two columns and two gap-1s. */
  function providersNeed(vw: number) {
    const md = vw >= 768
    const col = (vw - 32 - 7 * 16) / 8
    const inner = (md ? 3 * col + 2 * 16 : vw - 32) - (md ? 48 : 40)
    const label = 1.4 * step('label', vw)
    const line = 8 + (inner < 240 ? 3 : 2) * 1.45 * step('line', vw)
    const more = 8 + label
    return md ? 48 + label + line + 16 + 6 * (inner < 384 ? 26 : 30) + more : 40 + label + line + 24 + 3 * 22 + 2 * 4 + more
  }
  function estimate(vw: number, vh: number, providers = providersNeed(vw)) {
    const md = vw >= 768
    const height = md ? Math.max(380, vh * 0.62) : Math.max(280, vh * 0.5)
    const band = { left: 0, top: vh - height, width: vw, height }
    const aspect = band.width / band.height
    const col = (vw - 32 - 7 * 16) / 8
    const pad = md ? 24 : 20
    const cap_ = caption(vw)
    const head = 2 * pad + cap_ + 16
    const width = md ? 5 * col + 4 * 16 : vw - 32
    const inner = width - 2 * pad
    const providersWidth = md ? 3 * col + 2 * 16 : vw - 32
    const providersHeight = providers
    const cap = vh - 32
    /** The index cell's own height from md, uncapped: its padding, caption and gap over an area of the band's aspect. */
    const natural = head + inner / aspect
    const row = md ? Math.max(Math.min(cap, natural), providersHeight) : cap - 16 - providers
    const cellHeight = md ? Math.min(cap, row) : row
    const cell = { left: 16, top: md ? 16 + (cap - row) / 2 : 16, width, height: cellHeight }
    const areaHeight = md ? Math.min(inner / aspect, cellHeight - head) : cellHeight - head
    const area = { left: cell.left + pad, top: cell.top + cellHeight - pad - areaHeight, width: inner, height: areaHeight }
    const slot = fitSlot(area, aspect)
    return { band, cell, area, slot, row, natural, caption: cap_, captionBottom: cell.top + pad + cap_, move: chartMove(band, slot), providersWidth, providersHeight }
  }

  it('the caption, summed at the landing scale (part 9): 165 px at 1728, 156 at 1440, 151 at 1280, 142 at 1000, 137 at 844, 135 at 768, 133 at 390 (110 before)', () => {
    expect(caption(1728)).toBeCloseTo(165.008, 3)
    expect(caption(1440)).toBeCloseTo(155.72, 3)
    expect(caption(1280)).toBeCloseTo(150.56, 3)
    expect(caption(1000)).toBeCloseTo(141.53, 3)
    expect(caption(844)).toBeCloseTo(136.499, 3)
    expect(caption(768)).toBeCloseTo(134.576, 3)
    expect(caption(390)).toBeCloseTo(132.8, 3)
  })

  it('the providers tile, summed at the landing scale (part 9): 327 px at 1000 (title), 358 at 1440 and 362 at 1728 (display), 325 at 844 × 390; about 240 on the phone, its names two a row', () => {
    expect(providersNeed(1000)).toBeCloseTo(327.03, 2)
    expect(providersNeed(1440)).toBeCloseTo(357.96, 2)
    expect(providersNeed(1728)).toBeCloseTo(362.496, 2)
    expect(providersNeed(844)).toBeCloseTo(324.573, 2)
    expect(providersNeed(768), 'the line on three lines in a 218 px box').toBeCloseTo(346.994, 2)
    expect(providersNeed(390)).toBeCloseTo(239.6, 2)
  })

  it('1728 × 975 (the founder\'s window): one band 581 px tall, centred; the 1728 × 604.5 backdrop lands as 1006 × 352 right under the caption', () => {
    const e = estimate(1728, 975)
    expect([e.cell.width, e.area.width]).toEqual([1054, 1006])
    expect(e.cell.height, 'the index cell is its content: 48 + 165 + 16 + 352').toBeCloseTo(580.933, 3)
    expect(e.providersWidth, 'the providers cell 626 wide: the display role').toBe(626)
    expect(e.row).toBeCloseTo(e.cell.height, 6)
    expect(e.cell.top, 'the cells at y 197 …').toBeCloseTo(197.03, 2)
    expect(e.cell.top + e.cell.height, '… 778').toBeCloseTo(777.97, 2)
    expect(e.slot.width).toBeCloseTo(1006, 6)
    expect(e.slot.height, 'the slot as captured before part 9 (1006 × 352): the words grew, the chart did not').toBeCloseTo(351.925, 3)
    expect(e.slot.top).toBeCloseTo(e.captionBottom + 16, 6)
    expect(e.move.ms).toBeCloseTo(0.582, 3)
  })

  it('1440 × 900 (part 8b, part 9): one band 540 px tall, centred; the 1440 × 558 backdrop lands as 826 × 320 right under the caption (scale 0.574)', () => {
    const e = estimate(1440, 900)
    expect(e.band.height).toBeCloseTo(558, 6)
    expect(e.band.top).toBeCloseTo(342, 6)
    expect([e.cell.width, e.area.width]).toEqual([874, 826])
    expect(e.area.height, 'the area: the cell\'s width at the band\'s aspect').toBeCloseTo(320.075, 3)
    expect(e.cell.height, 'the index cell is its content: 48 + 156 + 16 + 320').toBeCloseTo(539.795, 3)
    expect(e.providersWidth, 'the providers cell 518 wide: the display role').toBe(518)
    expect(e.providersHeight).toBeCloseTo(357.96, 2)
    expect(e.row, 'the band is as tall as the index cell').toBeCloseTo(e.cell.height, 6)
    expect(e.cell.width / (e.cell.width + 16 + e.providersWidth), 'the index about 62 % of the row').toBeCloseTo(0.62, 2)
    expect(e.cell.top, 'the cells at y 180 …').toBeCloseTo(180.1, 2)
    expect(e.cell.top + e.cell.height, '… 720').toBeCloseTo(719.9, 2)
    // No dead air: the slot is the whole area, so it starts the gap-4 under the caption (part 8 left 374 px there).
    expect(e.slot.width).toBeCloseTo(826, 6)
    expect(e.slot.height).toBeCloseTo(320.075, 3)
    expect(Math.abs(e.slot.height - e.area.height), 'the slot fills the area').toBeLessThan(0.01)
    expect(e.slot.top, 'the slot\'s top is the caption\'s bottom + 16').toBeCloseTo(e.captionBottom + 16, 6)
    expect(e.slot.left).toBe(40)
    expect(e.slot.top).toBeCloseTo(375.82, 2)
    expect(e.move.ms).toBeCloseTo(0.574, 3)
    // The glide: the chart's top edge ends 34 px under the band's (342; 11 before part 9's caption) and its foot rises
    // 204 px (900 → 696). Part 8 had it settle toward its own foot (`--my` 198); part 1c's rose 160 px.
    expect(e.move.my).toBeCloseTo(33.82, 2)
    expect(e.band.top + e.band.height - (e.slot.top + e.slot.height)).toBeCloseTo(204.1, 1)
  })

  it('1000 × 540 (the founder\'s pane): the band 415 px tall at y 63; the chart lands as 551 × 209, over 180, under the caption', () => {
    const pane = estimate(1000, 540)
    expect(pane.band.height, 'the 380 px floor').toBe(380)
    expect(pane.cell.width).toBe(599)
    expect(pane.caption).toBeCloseTo(141.53, 2)
    expect(pane.cell.height, '48 + 142 + 16 + 209').toBeCloseTo(414.91, 2)
    expect(pane.providersWidth - 48, 'a content box under 24 rem: the names at title size').toBeLessThan(384)
    expect(pane.providersHeight, 'the providers tile fits the band').toBeLessThanOrEqual(pane.row)
    expect(pane.row).toBeCloseTo(pane.cell.height, 6)
    expect(Math.round(pane.slot.width)).toBe(551)
    expect(pane.slot.height, 'the chart lands with room to read it').toBeCloseTo(209.38, 2)
    expect(pane.slot.height).toBeGreaterThanOrEqual(180)
    expect(Math.abs(pane.slot.height - pane.area.height), 'no dead air').toBeLessThan(0.01)
    expect(pane.cell.top, 'the cells at y 63 … (16 + (508 − 415) / 2; 78 before part 9)').toBeCloseTo(62.55, 2)
    expect(pane.cell.top + pane.cell.height, '… 477').toBeCloseTo(477.45, 2)
    expect(pane.slot.top).toBeCloseTo(244.08, 2)
    expect(pane.move.my).toBeCloseTo(84.08, 2)
    expect(pane.move.ms).toBeCloseTo(0.551, 3)
  })

  it('1280 × 700 and 768 × 1024: the band is the index cell, 461 and 534 px tall, centred in the stage', () => {
    const wide = estimate(1280, 700)
    expect([wide.cell.width, wide.band.height]).toEqual([774, 434])
    expect(wide.cell.height).toBeCloseTo(460.72, 2)
    expect(Math.round(wide.slot.width)).toBe(726)
    expect(wide.slot.height).toBeCloseTo(246.16, 2)
    expect(wide.providersWidth, 'a content box from 24 rem (the cell 458, its box 410): the names at display size').toBe(458)
    expect(wide.providersHeight).toBeCloseTo(355.44, 2)
    expect(wide.row).toBeCloseTo(wide.cell.height, 6)
    expect(wide.cell.top).toBeCloseTo(119.64, 2)
    expect(wide.slot.top).toBeCloseTo(310.2, 2)
    expect(wide.move.my).toBeCloseTo(44.2, 2)
    const tablet = estimate(768, 1024)
    expect(tablet.cell.width).toBe(454)
    expect(tablet.band.height).toBeCloseTo(634.88, 2)
    expect(tablet.area.height).toBeCloseTo(335.63, 2)
    expect(tablet.cell.height).toBeCloseTo(534.2, 2)
    expect(tablet.providersWidth, 'the providers cell: 218 px inside, over "Google Vertex AI" at the title role (about 158 with its 20 px mark and gap, 190)').toBe(266)
    expect(tablet.row).toBeCloseTo(tablet.cell.height, 6)
    expect(tablet.cell.top).toBeCloseTo(244.9, 2)
  })

  it('844 × 390, a phone on its side: the index cell meets its cap (358 of a natural 405), the area shrinks to 158 and the slot is height-bound, still over 150 px tall', () => {
    const side = estimate(844, 390)
    expect(side.band.height, 'the 380 px floor').toBe(380)
    expect(side.cell.width).toBe(501.5)
    expect(side.natural, 'the cell\'s own height, over the cap (378 before part 9)').toBeCloseTo(404.68, 2)
    expect(side.cell.height, 'the cap: the stage less its gutters').toBe(358)
    expect(side.area.height).toBeCloseTo(157.5, 2)
    expect(side.slot.height).toBeCloseTo(157.5, 2)
    expect(side.slot.height, 'the chart still readable: over 150 px (184 before part 9)').toBeGreaterThan(150)
    expect(side.slot.width, 'height-bound: narrower than the area').toBeCloseTo(349.82, 2)
    expect(side.slot.width).toBeLessThan(side.area.width)
    expect(side.slot.left, 'at the area\'s left …').toBe(side.area.left)
    expect(side.slot.top + side.slot.height, '… and its foot').toBeCloseTo(side.area.top + side.area.height, 6)
    expect(side.slot.top, 'still the gap-4 under the caption').toBeCloseTo(side.captionBottom + 16, 6)
    expect(side.providersHeight, 'the providers tile fits the cap, about 33 px clear').toBeLessThanOrEqual(358)
    expect(390 - 32 - side.providersHeight).toBeCloseTo(33.43, 2)
    expect(side.row).toBe(358)
    expect(side.cell.top, 'the band fills the stage less its gutters: at y 16').toBe(16)
  })

  it('390 × 844 (below md): the providers tile in two columns (about 240 px since part 9), so the 390 × 422 backdrop still lands as 318 × 344 (scale 0.815)', () => {
    const { band, slot, move, area, cell } = estimate(390, 844)
    expect(band.height).toBeCloseTo(422, 6)
    expect(band.top).toBeCloseTo(422, 6)
    expect([cell.top, cell.width]).toEqual([16, 358])
    expect(cell.height, '812 − 16 − 240').toBeCloseTo(556.4, 2)
    expect(area.width).toBe(318)
    expect(area.height, 'the cell less 40 + 133 + 16').toBeCloseTo(367.6, 2)
    expect(slot.width).toBeCloseTo(318, 6)
    expect(slot.height).toBeCloseTo(344.09, 2)
    expect(slot.height, 'width-limited: the slot fits under the caption').toBeLessThanOrEqual(area.height)
    expect(move.ms).toBeCloseTo(0.815, 3)
    // A list of six names, one a line (a phone under 19.5 rem inside), is about 318 px: the slot would shrink to 268 × 290.
    expect(estimate(390, 844, 317.6).slot.width).toBeCloseTo(267.6, 1)
  })

