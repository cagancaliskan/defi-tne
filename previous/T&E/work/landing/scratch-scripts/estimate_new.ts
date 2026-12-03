  /* The layouts worked through, from the scene's classes (a static estimate; the hook measures the real boxes): the
     band is the stage's backdrop (part 1g), 62svh from md (never under 380 px), 50svh below (never under 280 px), at the
     stage's foot; the bento is p-4 gap-4 in a grid the screen's height, eight columns (part 8). The index cell is p-6
     from md (p-5 below), its caption (four lines) about 110 px above a gap-4.
       · From md (part 8b, 18 Oct 2026, the orchestrator's capture): ONE `auto` row, centred in the grid. The index cell
         is five columns wide and its free area a box of the band's aspect as wide as the cell (`md:aspect-(--band-aspect)`),
         so the cell is 48 + 110 + 16 + inner / aspect tall, capped at the stage less its gutters (vh − 32,
         `md:max-h-[calc(100svh-2rem)]`), where the area shrinks. The providers tile is about 342 px at the title role (a
         cell under 24 rem) or 366 at display. The row is the taller of the two (the index cell stretched to it, never
         past its cap, its area at its foot), and the cells' top is 16 + (vh − 32 − row) / 2.
       · Below md (the mechanism unchanged): the index over the providers tile, the index taking what the providers tile
         (`providers` px, its content: about 238 since part 8b's two columns) leaves of the screen; the area fills the
         cell. */
  /** The providers tile from md, summed from its type roles: p-6 (24 + 24), the label 18, the line mt-2 + two body lines
   *  48, the list pt-6 + six title lines and five gap-1s 200, "and others" mt-2 + 20 — about 342 px (EN; the TR line also
   *  takes two lines in a 305 px column). From 384 px of cell width (`@sm`) the names are display lines (30): 366. */
  const PROVIDERS_TITLE = 48 + 18 + 48 + 24 + 6 * 26 + 5 * 4 + 28
  const PROVIDERS_DISPLAY = 48 + 18 + 48 + 24 + 6 * 30 + 5 * 4 + 28
  /** The phone's providers tile (part 8b): p-5 40, the label 18, the line 48, pt-6 24, three headline rows of 24 and two
   *  gap-1s, "and others" 28. */
  const PROVIDERS_PHONE = 40 + 18 + 48 + 24 + 3 * 24 + 2 * 4 + 28
  function estimate(vw: number, vh: number, providers = PROVIDERS_PHONE) {
    const md = vw >= 768
    const height = md ? Math.max(380, vh * 0.62) : Math.max(280, vh * 0.5)
    const band = { left: 0, top: vh - height, width: vw, height }
    const aspect = band.width / band.height
    const col = (vw - 32 - 7 * 16) / 8
    const pad = md ? 24 : 20
    const caption = 110
    const head = 2 * pad + caption + 16
    const width = md ? 5 * col + 4 * 16 : vw - 32
    const inner = width - 2 * pad
    const providersWidth = md ? 3 * col + 2 * 16 : vw - 32
    const providersHeight = md ? (providersWidth < 384 ? PROVIDERS_TITLE : PROVIDERS_DISPLAY) : providers
    const cap = vh - 32
    /** The index cell's own height from md, uncapped: its padding, caption and gap over an area of the band's aspect. */
    const natural = head + inner / aspect
    const row = md ? Math.max(Math.min(cap, natural), providersHeight) : cap - 16 - providers
    const cellHeight = md ? Math.min(cap, row) : row
    const cell = { left: 16, top: md ? 16 + (cap - row) / 2 : 16, width, height: cellHeight }
    const areaHeight = md ? Math.min(inner / aspect, cellHeight - head) : cellHeight - head
    const area = { left: cell.left + pad, top: cell.top + cellHeight - pad - areaHeight, width: inner, height: areaHeight }
    const slot = fitSlot(area, aspect)
    return { band, cell, area, slot, row, natural, captionBottom: cell.top + pad + caption, move: chartMove(band, slot), providersWidth, providersHeight }
  }

  it('the providers tile, summed: 342 px at the title role and 366 at display from md; 238 on the phone, its names two a row', () => {
    expect([PROVIDERS_TITLE, PROVIDERS_DISPLAY, PROVIDERS_PHONE]).toEqual([342, 366, 238])
  })

  it('1440 × 900 (part 8b): one band 494 px tall, centred; the 1440 × 558 backdrop lands as 826 × 320 right under the caption (scale 0.574)', () => {
    const e = estimate(1440, 900)
    expect(e.band.height).toBeCloseTo(558, 6)
    expect(e.band.top).toBeCloseTo(342, 6)
    expect([e.cell.width, e.area.width]).toEqual([874, 826])
    expect(e.area.height, 'the area: the cell\'s width at the band\'s aspect').toBeCloseTo(320.07, 2)
    expect(e.cell.height, 'the index cell is its content: 48 + 110 + 16 + 320').toBeCloseTo(494.07, 2)
    expect(e.providersWidth, 'the providers cell 518 wide: the display role').toBe(518)
    expect(e.providersHeight).toBe(366)
    expect(e.row, 'the band is as tall as the index cell').toBeCloseTo(e.cell.height, 6)
    expect(e.cell.width / (e.cell.width + 16 + e.providersWidth), 'the index about 62 % of the row').toBeCloseTo(0.62, 2)
    expect(e.cell.top, 'the cells at y 203 …').toBeCloseTo(202.97, 2)
    expect(e.cell.top + e.cell.height, '… 697').toBeCloseTo(697.03, 2)
    // No dead air: the slot is the whole area, so it starts the gap-4 under the caption (part 8 left 374 px there).
    expect(e.slot.width).toBeCloseTo(826, 6)
    expect(e.slot.height).toBeCloseTo(320.07, 2)
    expect(Math.abs(e.slot.height - e.area.height), 'the slot fills the area').toBeLessThan(0.01)
    expect(e.slot.top, 'the slot\'s top is the caption\'s bottom + 16').toBeCloseTo(e.captionBottom + 16, 6)
    expect(e.slot.left).toBe(40)
    expect(e.slot.top).toBeCloseTo(352.97, 2)
    expect(e.move.ms).toBeCloseTo(0.574, 3)
    // The glide (pending the founder's look): the chart's top edge holds, 11 px under the band's (342), and its foot
    // rises 227 px (900 → 673). Part 8 had it settle toward its own foot (`--my` 198); part 1c's rose 160 px.
    expect(e.move.my).toBeCloseTo(10.97, 1)
    expect(e.band.top + e.band.height - (e.slot.top + e.slot.height)).toBeCloseTo(226.97, 1)
  })

  it('1000 × 540 (the founder\'s pane): the band 383 px tall at y 78; the chart lands as 551 × 209, over 180, under the caption', () => {
    const pane = estimate(1000, 540)
    expect(pane.band.height, 'the 380 px floor').toBe(380)
    expect(pane.cell.width).toBe(599)
    expect(pane.cell.height).toBeCloseTo(383.38, 2)
    expect(pane.providersWidth, 'under 24 rem: the names at title size').toBeLessThan(384)
    expect(pane.providersHeight, 'the providers tile fits the band').toBeLessThanOrEqual(pane.row)
    expect(pane.row).toBeCloseTo(pane.cell.height, 6)
    expect(Math.round(pane.slot.width)).toBe(551)
    expect(pane.slot.height, 'the chart lands with room to read it').toBeCloseTo(209.38, 2)
    expect(pane.slot.height).toBeGreaterThanOrEqual(180)
    expect(Math.abs(pane.slot.height - pane.area.height), 'no dead air').toBeLessThan(0.01)
    expect(pane.cell.top, 'the cells at y 78 …').toBeCloseTo(78.31, 2)
    expect(pane.cell.top + pane.cell.height, '… 462').toBeCloseTo(461.69, 2)
    expect(pane.slot.top).toBeCloseTo(228.31, 2)
    expect(pane.move.my).toBeCloseTo(68.31, 2)
    expect(pane.move.ms).toBeCloseTo(0.551, 3)
  })

  it('1280 × 700 and 768 × 1024: the band is the index cell, 420 and 510 px tall, centred in the stage', () => {
    const wide = estimate(1280, 700)
    expect([wide.cell.width, wide.band.height]).toEqual([774, 434])
    expect(wide.cell.height).toBeCloseTo(420.16, 2)
    expect(Math.round(wide.slot.width)).toBe(726)
    expect(wide.slot.height).toBeCloseTo(246.16, 2)
    expect(wide.providersWidth, 'from 24 rem: the names at display size').toBe(458)
    expect(wide.providersHeight).toBe(366)
    expect(wide.row).toBeCloseTo(wide.cell.height, 6)
    expect(wide.cell.top).toBeCloseTo(139.92, 2)
    expect(wide.slot.top).toBeCloseTo(289.92, 2)
    expect(wide.move.my).toBeCloseTo(23.92, 2)
    const tablet = estimate(768, 1024)
    expect(tablet.cell.width).toBe(454)
    expect(tablet.band.height).toBeCloseTo(634.88, 2)
    expect(tablet.area.height).toBeCloseTo(335.63, 2)
    expect(tablet.cell.height).toBeCloseTo(509.63, 2)
    expect(tablet.providersWidth, 'the providers cell: 218 px inside, over "Google Vertex AI" at the title role (about 157)').toBe(266)
    expect(tablet.row).toBeCloseTo(tablet.cell.height, 6)
    expect(tablet.cell.top).toBeCloseTo(257.19, 2)
  })

  it('844 × 390, a phone on its side: the index cell meets its cap (358 of a natural 378), the area shrinks to 184 and the slot is height-bound', () => {
    const side = estimate(844, 390)
    expect(side.band.height, 'the 380 px floor').toBe(380)
    expect(side.cell.width).toBe(501.5)
    expect(side.natural, 'the cell\'s own height, over the cap').toBeCloseTo(378.18, 2)
    expect(side.cell.height, 'the cap: the stage less its gutters').toBe(358)
    expect(side.area.height).toBe(184)
    expect(side.slot.height).toBeCloseTo(184, 6)
    expect(side.slot.width, 'height-bound: narrower than the area').toBeCloseTo(408.67, 2)
    expect(side.slot.width).toBeLessThan(side.area.width)
    expect([side.slot.left, side.slot.top + side.slot.height], 'at the area\'s bottom-left').toEqual([side.area.left, side.area.top + side.area.height])
    expect(side.slot.top, 'still the gap-4 under the caption').toBeCloseTo(side.captionBottom + 16, 6)
    expect(side.providersHeight, 'the providers tile fits the cap').toBeLessThanOrEqual(358)
    expect(side.row).toBe(358)
    expect(side.cell.top, 'the band fills the stage less its gutters: at y 16').toBe(16)
  })

  it('390 × 844 (below md, unchanged): the providers tile in two columns (about 238 px), so the 390 × 422 backdrop lands as 318 × 344 (scale 0.815)', () => {
    const { band, slot, move, area, cell } = estimate(390, 844)
    expect(band.height).toBeCloseTo(422, 6)
    expect(band.top).toBeCloseTo(422, 6)
    expect([cell.top, cell.width, cell.height]).toEqual([16, 358, 558])
    expect([area.width, area.height]).toEqual([318, 392])
    expect(slot.width).toBeCloseTo(318, 6)
    expect(slot.height).toBeCloseTo(344.09, 2)
    expect(slot.height, 'width-limited: the slot fits under the caption').toBeLessThanOrEqual(area.height)
    expect(move.ms).toBeCloseTo(0.815, 3)
    // A list of six names, one a line, would be about 334 px: the slot would shrink to 274 × 296.
    expect(estimate(390, 844, 334).slot.width).toBeCloseTo(273.6, 1)
  })

  it('the floors: a short screen keeps a 380 px band from md and a 280 px one below it', () => {
    expect(estimate(1440, 560).band.height).toBe(380)
    expect(estimate(390, 520).band.height).toBe(280)
  })

  it('from md the band is centred: the same air above and below it, both tiles inside it, in every window worked through', () => {
    for (const [vw, vh] of [[1440, 900], [1440, 810], [1280, 700], [1000, 540], [768, 1024], [844, 390]] as const) {
      const e = estimate(vw, vh)
      const above = e.cell.top
      const below = vh - (e.cell.top + e.row)
      expect(Math.abs(above - below), `${vw} × ${vh}: centred`).toBeLessThan(1e-9)
      expect(above, `${vw} × ${vh}: inside the gutter`).toBeGreaterThanOrEqual(16)
      expect(e.row, `${vw} × ${vh}: the band fits the stage less its gutters`).toBeLessThanOrEqual(vh - 32)
      expect(e.providersHeight, `${vw} × ${vh}: the providers tile inside the band`).toBeLessThanOrEqual(e.row)
      expect(e.slot.top, `${vw} × ${vh}: the slot the gap-4 under the caption`).toBeCloseTo(e.captionBottom + 16, 6)
    }
  })

  it('the hook writes the band\'s aspect (`--band-aspect`, four places) after the band is checked and before the area is measured; the scene reads it, the stylesheet does not', () => {
    // The pure parts take no element, so the write is read from the source: its place in measure() is what matters.
    const src = readFileSync(join(ROOT, 'components', 'landing', 'use-scroll-progress.ts'), 'utf8')
    const measure = /const measure = \(\) => \{([\s\S]*?)\n {4}\}\n/.exec(src)?.[1] ?? ''
    const write = measure.indexOf("root.style.setProperty('--band-aspect', String(Math.round((b.width / b.height) * 10000) / 10000))")
    expect(write, 'the hook writes the number').toBeGreaterThan(-1)
    expect(write, 'after the band is read and checked').toBeGreaterThan(measure.indexOf('if (b.width <= 0 || b.height <= 0) return'))
    expect(write, 'before the area is measured: its height comes from it').toBeLessThan(measure.indexOf('room.getBoundingClientRect()'))
    expect(count(src, /--band-aspect'/), 'one written number').toBe(1)
    const scene = readFileSync(join(ROOT, 'components', 'landing', 'hero-scene.tsx'), 'utf8')
    expect(scene).toContain('md:aspect-(--band-aspect)')
    expect(CSS, 'app/globals.css reads nothing new').not.toMatch(/--band-aspect/)
  })
