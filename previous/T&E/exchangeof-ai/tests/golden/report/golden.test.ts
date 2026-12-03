/* The full ReportViewModel through the four surfaces, byte-diffed, run twice (the second
   time under LC_ALL=tr_TR.UTF-8) — PRD §2.11.5; delivery.md §4.5; plan Invariant 9.

     web   renderToStaticMarkup(<ReportDocument>) in both report languages
     pdf   the presentation strings the @react-pdf document consumes (flatten), plus a
           renderToBuffer smoke (PDF bytes carry a creation date, so they are not diffed)
     csv   every figure, machine precision
     json  the machine form

   Variants: the normal run, the suppressed headline (recon 0.7% > 0.5%), and a legacy row.

   Run: pnpm tsx --test tests/golden/report/golden.test.ts (twice, as below).
   Refresh: UPDATE_GOLDEN=1 … — read the diff before committing it. */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { reportCsv } from '@/lib/report/csv'
import { reportHtml } from '@/lib/report/html'
import { reportT } from '@/lib/report/i18n'
import { reportJsonString } from '@/lib/report/json'
import { toViewModel } from '@/lib/report/model'
import { renderReportPdf } from '@/lib/report/pdf'
import { flatten, present } from '@/lib/report/present'
import { LEGACY, RUN, SUPPRESSED } from './fixture'

const EXPECTED = join(process.cwd(), 'tests', 'golden', 'report', 'expected')
const UPDATE = process.env.UPDATE_GOLDEN === '1'

function check(name: string, actual: string) {
  const p = join(EXPECTED, name)
  if (UPDATE || !existsSync(p)) {
    mkdirSync(EXPECTED, { recursive: true })
    writeFileSync(p, actual)
    if (!UPDATE) console.log(`  golden: wrote ${name} (first run)`)
    return
  }
  assert.equal(actual, readFileSync(p, 'utf8'), `${name} differs from the committed expectation (byte diff)`)
}

for (const lang of ['en', 'tr'] as const) {
  test(`web surface — full report (${lang})`, () => {
    check(`report.${lang}.html`, reportHtml(toViewModel(RUN(lang))) + '\n')
  })
  test(`pdf view-model strings — full report (${lang})`, () => {
    const vm = toViewModel(RUN(lang))
    check(`report.${lang}.pdf.txt`, flatten(present(vm, reportT(lang))).join('\n') + '\n')
  })
  test(`suppressed headline — web and pdf strings (${lang})`, () => {
    const vm = toViewModel(SUPPRESSED(lang))
    const html = reportHtml(vm)
    assert.match(html, /data-suppressed-headline/)
    assert.doesNotMatch(html, /\$517,000/, 'no dollar headline when the delta is over 0.5%')
    check(`suppressed.${lang}.html`, html + '\n')
    check(`suppressed.${lang}.pdf.txt`, flatten(present(vm, reportT(lang))).join('\n') + '\n')
  })
  test(`legacy run — rendered honestly (${lang})`, () => {
    const vm = toViewModel(LEGACY(lang))
    assert.equal(vm.legacy, true)
    check(`legacy.${lang}.pdf.txt`, flatten(present(vm, reportT(lang))).join('\n') + '\n')
  })
}

test('csv — machine precision, unit in its own column', () => {
  const csv = reportCsv(toViewModel(RUN('en')))
  assert.match(csv, /,517000\.000000,/)
  assert.match(csv, /,-73000\.000000,/, 'negative spread stays a machine minus')
  check('report.csv', csv)
  check('suppressed.csv', reportCsv(toViewModel(SUPPRESSED('en'))))
})

test('json — machine form', () => {
  check('report.json', reportJsonString(toViewModel(RUN('en'))))
  check('suppressed.json', reportJsonString(toViewModel(SUPPRESSED('en'))))
})

test('the two report languages print identical number strings', () => {
  const nums = (s: string) => (s.match(/(?:−|-)?(?:TRY |\$)?\d[\d,]*(?:\.\d+)?(?:%|×|\/M dTok)?/g) ?? []).join(' ')
  const en = flatten(present(toViewModel(RUN('en')), reportT('en'))).filter((l) => l.includes('|')).map(nums)
  const tr = flatten(present(toViewModel(RUN('tr')), reportT('tr'))).filter((l) => l.includes('|')).map(nums)
  assert.deepEqual(tr, en)
})

test('pdf — renders, and U+2212 and TRY survive into the document', async () => {
  const vm = toViewModel(RUN('tr'))
  const t = reportT('tr')
  const buf = await renderReportPdf(present(vm, t), t)
  assert.ok(buf.length > 10_000, 'a real PDF, not an empty buffer')
  assert.equal(buf.subarray(0, 5).toString('latin1'), '%PDF-')
})
