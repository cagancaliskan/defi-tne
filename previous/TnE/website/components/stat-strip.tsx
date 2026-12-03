import capture from '@/data/h100-posted-2026-08.json'
import { Capture, summarise } from '@/data/schema'
import { money, stamp, num } from '@/lib/fmt'

/* THE STAT STRIP — Binance's 24h High / Low / Volume bar, which is the most recognisable
   module on their market page and the fastest way to say "this is an instrument, and these
   are its current readings".

   It maps onto our capture without inventing a single figure: every value here comes out of
   summarise() in data/schema.ts, the same function the table reads, so the strip and the
   table cannot disagree. SPREAD is the one derived value and it is the ratio the whole
   thesis rests on — identical hardware, and the top of the panel is nearly four times the
   bottom.

   It also gives the hero's deleted pill somewhere honest to put its timestamp: next to the
   data it describes, rather than floating above a headline as decoration. */
export function StatStrip() {
  const c = Capture.parse(capture)
  const s = summarise(c)

  const items: { k: string; v: string; tone?: 'lo' | 'hi' | 'out' }[] = [
    { k: 'Panel low', v: money(s.low, 2), tone: 'lo' },
    { k: 'Panel high', v: money(s.high, 2), tone: 'hi' },
    { k: 'Spread', v: `${num(s.high / s.low, 2)}×` },
    { k: 'Rated', v: `n = ${num(s.n, 0)}` },
    { k: 'In panel', v: num(s.panelSize, 0) },
    { k: 'No posted rate', v: num(s.quoteOnly, 0), tone: 'out' },
    { k: 'Captured', v: stamp(s.capturedAt) },
  ]

  return (
    <dl className="strip">
      {items.map((i) => (
        <div className="strip-i" key={i.k}>
          <dt className="strip-k">{i.k}</dt>
          <dd className={i.tone ? `strip-v strip-v-${i.tone}` : 'strip-v'}>{i.v}</dd>
        </div>
      ))}
    </dl>
  )
}
