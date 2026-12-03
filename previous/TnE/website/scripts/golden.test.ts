/* The fmt-v0 golden file. PRD §2.11.5 and launch criterion 13.

   "A single golden-file fixture — one figure set covering money, rates, percentages,
   counts, zeroes, nulls and unmeasured fields — diffed byte-for-byte against a committed
   expectation, run twice per CI job under en_US.UTF-8 and tr_TR.UTF-8."

   Why twice: the build machine is Turkish and the buyer is not. Turkish locale renders
   2.190,50 where a US CFO expects 2,190.50, and any call that reaches for the ambient
   locale produces a correct-looking number that reads as wrong — or as a hundredfold
   error. "$2,19 in a price table costs more credibility than a missing feature."

   Run: pnpm test:golden   (runs both locales) */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { money, num, pct, date, stamp, value, parseZ, rfc822 } from '../lib/fmt'

const GOLDEN = [
  ['money 2dp', money(2.19, 2), '$2.19'],
  ['money 2dp, ragged input', money(11.06, 2), '$11.06'],
  ['money thousands', money(1175111, 0), '$1,175,111'],
  ['money 6dp storage precision', money(2.19, 6), '$2.190000'],
  ['money negative uses U+2212, never parentheses', money(-4.5, 2), '−$4.50'],
  ['money zero is a measured zero', money(0, 2), '$0.00'],
  ['rate', num(12.29, 2), '12.29'],
  ['count', num(11, 0), '11'],
  ['percent default 1dp', pct(29), '29.0%'],
  ['percent 0dp', pct(100, 0), '100%'],
  ['date is unambiguous across US and EU', date('2026-08-27T21:00Z'), '27 Aug 2026'],
  ['stamp carries the timezone', stamp('2026-08-27T21:00Z'), '27 Aug 2026 21:00 UTC'],
  ['stamp pads', stamp('2026-02-01T09:05Z'), '1 Feb 2026 09:05 UTC'],
  // rule 7 — zero, null and unmeasured are visually distinct
  ['value: measured zero', value(0, 2), '$0.00'],
  ['value: not yet measured', value(null, 2), '$—'],
  ['value: unmeasurable', value('unmeasurable', 2), 'n/a'],
  ['value: plain null', value(null, 2, 'plain'), '—'],
] as const

test('fmt-v0 golden file', () => {
  for (const [name, actual, expected] of GOLDEN) {
    assert.equal(actual, expected, `${name}: got ${JSON.stringify(actual)}`)
  }
})

test('the ambient locale cannot reach a formatted figure', () => {
  // Proves the guard is real: under LC_ALL=tr_TR the DEFAULT formatter changes, and ours
  // does not. If this assertion ever stops being meaningful it is because the harness
  // stopped setting the locale, not because the risk went away.
  const ambient = new Intl.NumberFormat().format(2190.5)
  const ours = money(2190.5, 2)
  assert.equal(ours, '$2,190.50', 'fmt-v0 must be locale-independent')
  if (process.env.LC_ALL?.startsWith('tr')) {
    assert.equal(ambient, '2.190,5', `expected Turkish ambient formatting, got ${ambient}`)
    assert.notEqual(ambient, '2,190.5')
  }
})

test('observedAt must be ISO 8601 ending in Z', () => {
  assert.throws(() => parseZ('2026-08-27 21:00'), /ISO 8601/)
  assert.throws(() => parseZ('2026-08-27T21:00+03:00'), /ISO 8601/)
  assert.doesNotThrow(() => parseZ('2026-08-27T21:00Z'))
})

test('rfc822 computes the weekday without a clock', () => {
  // Checked against known weekdays. Zeller is deterministic, so these are permanent.
  assert.equal(rfc822('2026-08-28'), 'Fri, 28 Aug 2026 00:00:00 GMT')
  assert.equal(rfc822('2026-01-01'), 'Thu, 01 Jan 2026 00:00:00 GMT')
  assert.equal(rfc822('2024-02-29'), 'Thu, 29 Feb 2024 00:00:00 GMT')
  assert.equal(rfc822('2000-03-01'), 'Wed, 01 Mar 2000 00:00:00 GMT')
  assert.throws(() => rfc822('2026-08-28T00:00Z'), /YYYY-MM-DD/)
})
