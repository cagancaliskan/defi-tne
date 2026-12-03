/* The fmt-v0 golden file through four surfaces. PRD §2.11.5; plan Invariant 9.

   "A single golden-file fixture — one figure set covering money, rates, percentages,
   counts, zeroes, nulls and unmeasured fields — diffed byte-for-byte against a committed
   expectation, run twice per CI job under en_US.UTF-8 and tr_TR.UTF-8."

   Surfaces: web (renderToStaticMarkup of <Figure> and <FigureCell>), the PDF view-model
   (strings only — what @react-pdf receives), CSV (machine precision), JSON (machine form).
   Run: pnpm test:golden (both locales). Refresh: UPDATE_GOLDEN=1 pnpm test:golden — and
   read the diff before committing it. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Decimal } from '@/domain/decimal'
import { CSV_COLUMNS, count, date, display, machine, money, num, parseZ, pct, stamp, toCsvRow, value } from '@/lib/fmt/fmt-v0'
import { Figure } from '@/components/figure/figure'
import { FigureCell } from '@/components/figure/figure-cell'
import { FIXTURE } from './fixture'

const EXPECTED = join(process.cwd(), 'tests', 'golden', 'expected')
const UPDATE = process.env.UPDATE_GOLDEN === '1'

function check(name: string, actual: string) {
  const p = join(EXPECTED, name)
  if (UPDATE || !existsSync(p)) {
    mkdirSync(EXPECTED, { recursive: true })
    writeFileSync(p, actual)
    if (!UPDATE) console.log(`  golden: wrote ${name} (first run)`)
    return
  }
  const expected = readFileSync(p, 'utf8')
  assert.equal(actual, expected, `${name} differs from the committed expectation (byte diff). Read the diff; if it is intended, UPDATE_GOLDEN=1.`)
}

test('web surface — <Figure> and <FigureCell> markup is byte-stable', () => {
  const html = FIXTURE.map(({ slot, o }) => {
    const fig = renderToStaticMarkup(createElement(Figure, { o, where: `golden:${slot}`, methodHref: '/en/method' }))
    const cell = renderToStaticMarkup(createElement(FigureCell, { o, column: { unit: o.unit, decimals: o.decimals }, where: `golden:cell:${slot}` }))
    return `<!-- ${slot} -->\n${fig}\n${cell}\n`
  }).join('')
  check('web.html', html)
})

/* Plan "Before P0 starts" #3 / ADR-0003 footer: the three open founder inputs are
   "rendered in-app as [FOUNDER INPUT] badges" — and since 24 Sep 2026 (founder decision F4,
   the ADR-0003 amendment) as the words "Not final" on a screen; the bracketed badge is the
   printed form (`density="full"`, with the report's own label). Before this test the flag was declared in
   content/facts.ts, dropped by factFigure(), absent from AppObservation and never read by
   either figure surface — so no user ever saw a badge. Byte-diffing web.html would catch a
   regression, but only after someone refreshed the golden; this asserts the requirement
   itself, in both surfaces, and it fails the moment the badge stops rendering. */
test('an open founder input renders a visible mark in both figure surfaces: "Not final" on a screen, the [FOUNDER INPUT] badge on paper', () => {
  const entry = FIXTURE.find((f) => f.slot === 'founder_input')
  assert.ok(entry, 'the golden fixture must carry an open-founder-input figure')
  const { o } = entry
  assert.equal(o.founderInput, true)

  const fig = renderToStaticMarkup(createElement(Figure, { o, where: 'golden:founder', methodHref: '/en/method' }))
  assert.match(fig, />Not final</, '<Figure> must render the words')
  assert.match(fig, /data-founder-input="true"/, '<Figure> must render the mark element')
  assert.ok(!/\[Not final\]/.test(fig), 'no bracketed badge on a screen')

  const cell = renderToStaticMarkup(createElement(FigureCell, { o, column: { unit: o.unit, decimals: o.decimals }, where: 'golden:cell:founder' }))
  assert.match(cell, />Not final</, '<FigureCell> must render the words, not only a title attribute')
  assert.match(cell, /data-founder-input="true"/, '<FigureCell> must render the mark element')

  // Printed, the badge keeps its brackets and the report's own label (report.json).
  const printed = renderToStaticMarkup(createElement(Figure, { o, where: 'golden:founder:full', methodHref: '/en/method', density: 'full', labels: { founderInput: 'FOUNDER INPUT' } }))
  assert.match(printed, /\[FOUNDER INPUT\]/)

  // The words are translatable, and they are never amber: ADR-07 reserves --signal for
  // transacted figures, and an unclosed input is not a transaction.
  const tr = renderToStaticMarkup(createElement(Figure, { o, where: 'golden:founder:tr', methodHref: '/tr/method', labels: { founderInput: 'Kesin değil' } }))
  assert.match(tr, />Kesin değil</)
  assert.ok(!/--color-signal/.test(fig), 'the founder-input mark must not use the transacted colour')

  // A figure without the flag carries no mark at all.
  const plain = renderToStaticMarkup(createElement(Figure, { o: { ...o, founderInput: undefined }, where: 'golden:founder:off', methodHref: '/en/method' }))
  assert.ok(!/data-founder-input/.test(plain), 'the mark appears only when founderInput is set')
})

test('pdf view-model — strings only', () => {
  const vm = FIXTURE.map(({ slot, o }) => ({ slot, headline: display(o), stamp: stamp(o.observedAt), date: date(o.observedAt), quality: o.quality, sourceKind: o.sourceKind }))
  for (const row of vm) for (const v of Object.values(row)) assert.equal(typeof v, 'string', `pdf view-model ${row.slot} carries a non-string`)
  check('pdf.json', JSON.stringify(vm, null, 2) + '\n')
})

test('csv — machine precision, never rounded', () => {
  const lines = [['slot', ...CSV_COLUMNS].join(','), ...FIXTURE.map(({ slot, o }) => [slot, ...toCsvRow(o)].join(','))]
  const csv = lines.join('\n') + '\n'
  assert.match(csv, /\b1250000\.000000\b/, 'stored precision survives into CSV')
  check('figures.csv', csv)
})

test('json — machine form', () => {
  const json = JSON.stringify(FIXTURE.map(({ slot, o }) => ({ slot, ...machine(o) })), null, 2) + '\n'
  check('figures.json', json)
})

test('the ambient locale cannot reach a formatted figure', () => {
  // fmt-v0 never touches Intl; this proves the harness really changed the ambient locale
  // on the second run, so byte identity across both runs means something.
  const ours = money('2190.5', 'USD', 2)
  assert.equal(ours, '$2,190.50')
  assert.equal(money('1250000', 'TRY', 2), 'TRY 1,250,000.00')
  assert.equal(money(new Decimal('-4.5'), 'USD', 2), '−$4.50')
  assert.equal(money('-4.5', 'TRY', 2), '−TRY 4.50')
  assert.equal(num('2.185', 2), '2.18', 'ROUND_HALF_EVEN')
  assert.equal(num('2.195', 2), '2.20', 'ROUND_HALF_EVEN')
  assert.equal(num('-0.001', 2), '0.00', 'a value that rounds to zero carries no sign')
  assert.equal(pct('29'), '29.0%')
  assert.equal(count(11), '11')
  assert.equal(value(null, 2), '$—')
  assert.equal(value(null, 2, 'money', 'TRY'), 'TRY —')
  assert.equal(value('unmeasurable', 2), 'n/a')
  assert.equal(value(null, 2, 'plain'), '—')
  assert.equal(date('2026-08-27T21:00Z'), '27 Aug 2026')
  assert.equal(stamp('2026-02-01T09:05Z'), '1 Feb 2026 09:05 UTC')
  if (process.env.LC_ALL?.startsWith('tr')) {
    // Node may or may not honour LC_ALL for Intl (ICU build dependent). The contract is
    // byte identity of OUR output, asserted above; this only records what the ambient did.
    // eslint-disable-next-line no-restricted-syntax -- the harness probe: proves the ambient locale really changed
    const ambient = new Intl.NumberFormat().format(2190.5) // lint-fmt-allow-file: golden harness probe
    console.log(`  golden: ambient Intl under LC_ALL=${process.env.LC_ALL} formats 2190.5 as ${ambient}`)
  }
})

test('display() throws when a figure cannot prove itself', () => {
  const base = FIXTURE[0].o
  assert.throws(() => display({ ...base, observedAt: '2026-08-27 21:00' }), /ISO 8601/)
  assert.throws(() => display({ ...base, published: true, n: undefined }), /published price must carry n/)
  assert.throws(() => display({ ...base, sourceKind: 'transacted', n: undefined }), /transacted/)
  assert.throws(() => display({ ...base, unit: 'TRY', currency: 'USD' }), /contradicts/)
  assert.throws(() => parseZ('2026-08-27T21:00+03:00'), /ISO 8601/)
  assert.doesNotThrow(() => parseZ('2026-08-27T21:00Z'))
})
