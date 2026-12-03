import capture from '@/data/h100-posted-2026-08.json'
import { Capture, summarise, type Row } from '@/data/schema'
import { stamp } from '@/lib/fmt'

/* WHAT EACH SELLER DISCLOSES ABOUT THE THING IT IS PRICING.

   The dispersion plot answers "how far apart are the rates". It cannot answer the question
   a buyer asks second, which is "are these fourteen sellers even pricing the same object,
   and do they say so?" That question has no numbers in it, so it was carried by three
   paragraphs of prose. It is a matrix.

   Every cell is a predicate over the filed capture — nothing here is typed. The columns are
   chosen because they vary and because each one is a failure mode the capture's own
   `falsifiedBy` clause already names:

     POSTS A RATE     · falsifier (3) — a provider marked as publishing nothing that does
     NAMES THE BOARD  · falsifier (4) — SKU substitution, the one that moves the low end
     STATES A REGION  · falsifier (7) — a US rate compared against a European one
     PRICES PER GPU   · falsifier (2) — a node-priced row divided by the wrong divisor

   So the matrix is not a feature grid. It is the falsifiability clause, drawn, with one
   row per seller and each claim checkable against the evidence filed beside it. The reader
   who wants to attack this dataset is being handed the map of where to attack it, which is
   IOSCO Principle 9 behaviour and is the entire reason to publish a method at all. */

/* Board naming. HGX and SXM both denote the mezzanine module; a bare "H100" or a cloud
   instance name does not, and cannot be checked against the PCIe variant that sits on the
   same page at a lower rate. Deliberately literal: this is a test of what the seller PRINTS,
   not of what we believe it ships. */
const namesBoard = (r: Row) => /\b(SXM|HGX)/i.test(r.sku)
const statesRegion = (r: Row) => r.region !== 'not shown'

const COLUMNS: { key: string; head: string; of: (r: Row) => boolean }[] = [
  { key: 'rate', head: 'Posts a rate', of: (r) => r.listed !== null },
  { key: 'board', head: 'Names the board', of: namesBoard },
  { key: 'region', head: 'States a region', of: statesRegion },
  { key: 'pergpu', head: 'Prices per GPU', of: (r) => !r.perNode },
]

const STRATA: { key: Row['stratum']; label: string }[] = [
  { key: 'hyperscaler', label: 'Hyperscaler' },
  { key: 'neocloud', label: 'Neocloud' },
  { key: 'marketplace', label: 'Marketplace — excluded from the range by rule' },
]

export function PanelMatrix() {
  const c = Capture.parse(capture)
  const s = summarise(c)

  return (
    <figure className="m-0">
      <div tabIndex={0} role="group" aria-label="Disclosure matrix, scrollable" className="scroll-x">
        <table className="pm">
          <caption className="visually-hidden">
            What each provider in the panel discloses about the instrument it prices, from the
            capture of {stamp(c.capturedAt)}.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="pm-rail">
                Provider
              </th>
              {COLUMNS.map((col) => (
                <th key={col.key} scope="col" className="pm-head">
                  <span className="pm-head-t">{col.head}</span>
                </th>
              ))}
            </tr>
          </thead>
          {STRATA.map((st) => {
            const rows = s.rows.filter((r: Row) => r.stratum === st.key)
            if (rows.length === 0) return null
            return (
              <tbody key={st.key}>
                <tr className="pm-group">
                  <th scope="colgroup" colSpan={COLUMNS.length + 1}>
                    {st.label}
                  </th>
                </tr>
                {rows.map((r: Row) => (
                  <tr key={r.provider}>
                    <th scope="row" className="pm-rail">
                      {r.shortName ?? r.provider}
                    </th>
                    {COLUMNS.map((col) => {
                      const on = col.of(r)
                      return (
                        <td key={col.key} className="pm-cell">
                          {/* The glyph is decoration over a word. A screen reader gets
                              "yes" / "no"; a sighted reader gets a field of marks whose
                              density IS the finding. Both read the same table. */}
                          <span className="visually-hidden">{on ? 'yes' : 'no'}</span>
                          {/* Green for printed, red for absent. This is the half of the
                              colour brief that needs no disclaimer: unlike the rate ramp,
                              "the seller published this or did not" is a true binary with
                              no editorial content, and it is the finding closest to the
                              thesis. */}
                          <span aria-hidden="true" className={on ? 'pm-on' : 'pm-off'} />
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            )
          })}
        </table>
      </div>

      <figcaption className="pm-cap">
        Each mark is a predicate over the filed capture, not an opinion: a seller either
        printed the thing or did not. A hollow mark under{' '}
        <span className="pm-cap-k">names the board</span> is where this panel is weakest —
        a board named only by its family cannot be told apart from the cheaper PCIe part
        listed beside it on the same page.{' '}
        <a href="/method#falsified">what would falsify this&nbsp;↗</a>
      </figcaption>
    </figure>
  )
}
