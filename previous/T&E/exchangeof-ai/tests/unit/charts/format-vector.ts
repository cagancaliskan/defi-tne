/* The lib/fmt/plot.ts vector, shared by tests/unit/charts/format.test.ts (in process) and by the
   same test's child runs under en_US.UTF-8 and tr_TR.UTF-8 (`tsx tests/unit/charts/format-vector.ts`
   prints it as JSON). One list, so the three runs cannot drift apart. Not a *.test.ts file. */
import { daysFromCivil } from '@/domain/clock/civil'
import { TICK_MARK, isoOfTime, plotCount, plotDate, plotLabel, plotNum, plotPct, plotTick, plotY } from '@/lib/fmt/plot'

export function formatVector(): [string, string][] {
  const day = '2026-09-02'
  return [
    ['label $/PTU-mo', plotLabel(118.4, '$/PTU-mo', 2)],
    ['label negative', plotLabel(-4.8, '$/PTU-mo', 2)],
    ['label USD grouped', plotLabel(1250000.5, 'USD', 2)],
    ['label TRY rate', plotLabel(71.234, 'TRY/M dTok', 2)],
    ['label half-even', plotLabel(2.185, '$/M dTok', 2)],
    ['label %', plotLabel(29, '%', 1)],
    ['label ×', plotLabel(1.2, '×', 2)],
    ['label dTPM', plotLabel(1200, 'dTPM', 0)],
    ['label per unit', plotLabel(12.29, 'per_unit', 4)],
    ['label count', plotLabel(1234.4, 'count', 2)],
    ['label negative zero', plotLabel(-0.001, 'USD', 2)],
    ['label NaN', plotLabel(Number.NaN, 'USD', 2)],
    ['num RSI', plotNum(61.44, 1)],
    ['num indexed', plotNum(104.25, 1)],
    ['num negative', plotNum(-1234.5678, 2)],
    ['num Infinity', plotNum(Number.POSITIVE_INFINITY, 1)],
    ['pct up', plotPct(4.2)],
    ['pct down', plotPct(-3.14)],
    ['pct zero', plotPct(0)],
    ['pct rounds to zero', plotPct(-0.04)],
    ['pct large', plotPct(12345.67)],
    ['count', plotCount(1234)],
    ['count between', plotCount(3.7)],
    ['count half-even', plotCount(2.5)],
    ['date', plotDate(day)],
    ['tick Year', plotTick(day, TICK_MARK.Year)],
    ['tick Month', plotTick(day, TICK_MARK.Month)],
    ['tick DayOfMonth', plotTick(day, TICK_MARK.DayOfMonth)],
    ['tick Time', plotTick(day, TICK_MARK.Time)],
    ['tick TimeWithSeconds', plotTick(day, TICK_MARK.TimeWithSeconds)],
    ['tick unknown', plotTick(day, 99)],
    ['time string', isoOfTime(day)],
    ['time business day', isoOfTime({ year: 2026, month: 9, day: 2 })],
    ['time seconds', isoOfTime(daysFromCivil(2026, 9, 2) * 86_400 + 3_600)],
    ['y', String(plotY('118.40'))],
  ]
}

if (process.argv[1]?.endsWith('format-vector.ts')) {
  // The one place a test proves the ambient locale really switched: a Turkish run groups with '.'.
  // eslint-disable-next-line no-restricted-syntax
  const probe = (1234.5).toLocaleString()
  process.stdout.write(JSON.stringify({ probe, vector: formatVector() }))
}
