import capture from '@/data/h100-posted-2026-08.json'
import { Capture, summarise, perGpuRate, type Row } from '@/data/schema'
import { money, stamp, num } from '@/lib/fmt'

/* THE MARKET TABLE — one artefact where there were two.

   This replaces BOTH components/dispersion-plot.tsx (an ASCII scatter) and
   components/observations-table.tsx (a visually-hidden data table). They were a picture and
   its workings, kept in sync by hand, and they had already disagreed once: eighteen plotted
   points under a caption reading "9 providers". A depth bar whose length IS the rate cannot
   disagree with the rate printed beside it, because it is computed from it.

   The form is Binance's order book: a row per instrument, a bar behind the number, sorted,
   grouped, with the ones that carry no price called out rather than dropped.

   NO INLINE STYLES, WHICH IS WHAT SHAPES THE IMPLEMENTATION. §12's CSP is strict and
   nonce-free, and scripts/strip-runtime.mjs fails the build on any surviving `style=`
   attribute. So neither the bar width nor the ramp colour can be an inline custom property:

     · WIDTH is SVG geometry — a <rect width> inside a preserveAspectRatio="none" viewBox,
       which is an attribute, not a style, and scales to any column width.
     · COLOUR is a bucket class. The rate is quantised into RAMP_STEPS bands and the band
       classes are declared once in globals.css as color-mix() between --color-ok and
       --color-critical. Token-only, so it follows the theme; no hex reaches a component,
       which is CLAUDE.md rule 6.

   WHAT THE COLOUR MEANS, AND WHAT IT DOES NOT. Cagan asked for Binance's green-cheap /
   red-expensive ramp "while explicitly telling what we know". So the ramp ships and the
   disclosure ships with it, in the caption, not in a footnote: this encodes position within
   THIS panel's posted range and nothing else. Hyperstack at the bottom and Azure at the top
   are not the same product — support, SLA, region, network and egress all differ — so green
   does not mean better. Saying so is the difference between a declared encoding and an
   editorial one.

   AMBER IS UNTOUCHED. This ramp lives only here, on posted rates. lib/observation.ts's
   figureTone() still maps sourceKind to colour for every <Figure> on the site, so
   --color-signal still means transacted, still appears exactly once, and cannot leak here
   without editing the contract file. */

const RAMP_STEPS = 12

type Mode = 'compact' | 'full'

export function MarketTable({ mode = 'compact' }: { mode?: Mode }) {
  const c = Capture.parse(capture)
  const s = summarise(c)
  const full = mode === 'full'

  /* Bars are drawn from zero, not from the low end of the panel. A bar that started at
     $3.20 would make Hyperstack a sliver and Azure a full bar and imply a four-fold spread
     is a hundred-fold one. Length is proportional to the rate itself. */
  const axisMax = s.high

  const rated = [...s.rated].sort((a, b) => perGpuRate(a)! - perGpuRate(b)!)
  const marketplace = [...s.marketplace].sort((a, b) => perGpuRate(a)! - perGpuRate(b)!)
  const unrated = s.quoteOnlyRows

  const band = (v: number) => {
    if (s.high === s.low) return 0
    const t = (v - s.low) / (s.high - s.low)
    return Math.min(RAMP_STEPS - 1, Math.max(0, Math.round(t * (RAMP_STEPS - 1))))
  }

  const dataRow = (r: Row, kind: 'rated' | 'excluded') => {
    const v = perGpuRate(r)
    const b = v === null ? null : band(v)
    return (
      <tr key={r.provider} className={kind === 'excluded' ? 'mkt-r mkt-r-out' : 'mkt-r'}>
        <th scope="row" className="mkt-name">
          <span className={b === null ? 'mkt-rail mkt-rail-none' : `mkt-rail ramp-${b}`} aria-hidden="true" />
          <span className="mkt-nm">{r.shortName ?? r.provider}</span>
        </th>
        <td className="mkt-sku">{r.sku}</td>
        {full && <td className="mkt-dim">{r.region}</td>}
        {full && (
          <td className="mkt-dim mkt-num">
            {r.perNode ? <>per node / {num(r.divisor, 0)}</> : <>per GPU</>}
          </td>
        )}
        <td className="mkt-barcell">
          {v === null ? (
            <span className="mkt-nobar">no posted rate</span>
          ) : (
            /* preserveAspectRatio="none" lets a 1000-unit viewBox stretch to whatever the
               column is, so the bar stays exact at every breakpoint without a media query
               and without measuring anything at runtime. */
            <svg className="mkt-bar" viewBox="0 0 1000 10" preserveAspectRatio="none" role="presentation" focusable="false">
              <rect className="mkt-bar-bg" x="0" y="0" width="1000" height="10" />
              <rect className={`mkt-bar-fill ramp-${b}`} x="0" y="0" width={Math.max(6, Math.round((v / axisMax) * 1000))} height="10" />
            </svg>
          )}
        </td>
        <td className={v === null ? 'mkt-rate mkt-rate-none' : `mkt-rate ramp-${b}`}>
          {v === null ? '—' : money(v, 2)}
        </td>
        {full && (
          <td className="mkt-dim">
            <a href={`/evidence/2026-08-27/${r.evidence.split('/').pop()!.replace(/\.png$/, '.jpg')}`} rel="noreferrer">
              evidence&nbsp;↗
            </a>
          </td>
        )}
      </tr>
    )
  }

  const groupRow = (label: string, span: number) => (
    <tr className="mkt-g">
      <th scope="colgroup" colSpan={span}>
        {label}
      </th>
    </tr>
  )

  const cols = full ? 7 : 4

  return (
    <figure className="mkt-fig">
      <div tabIndex={0} role="group" aria-label="Posted rates, scrollable" className="scroll-x">
        <table className={full ? 'mkt mkt-full' : 'mkt'}>
          <caption className="visually-hidden">
            Posted on-demand rates for {s.instrument}, captured {stamp(s.capturedAt)}. Bar
            length is proportional to the rate; colour marks position within the panel range.
          </caption>
          <thead>
            <tr>
              <th scope="col" className="mkt-name">
                Provider
              </th>
              <th scope="col">SKU as printed</th>
              {full && <th scope="col">Region</th>}
              {full && <th scope="col">Basis</th>}
              <th scope="col" className="mkt-barcell">
                Rate against panel high
              </th>
              <th scope="col" className="mkt-rate">
                $ / GPU-hr
              </th>
              {full && <th scope="col">Source</th>}
            </tr>
          </thead>
          <tbody>
            {groupRow('Rated — counted in the range', cols)}
            {rated.map((r) => dataRow(r, 'rated'))}

            {marketplace.length > 0 && (
              <>
                {/* lint-copy-allow: the stratum enum name, rendered as a group label. §8
                    requires the excluded stratum be named rather than quietly dropped —
                    same ground as the plot and the observations table. */}
                {groupRow('Marketplace — excluded from the range by rule', cols)}
                {marketplace.map((r) => dataRow(r, 'excluded'))}
              </>
            )}

            {unrated.length > 0 && (
              <>
                {groupRow('Publishes no rate for this instrument', cols)}
                {unrated.map((r) => dataRow(r, 'excluded'))}
              </>
            )}
          </tbody>
        </table>
      </div>

      <figcaption className="mkt-cap">
        {/* THE DISCLOSURE. Colour on a price table is a claim, so the claim is stated where
            the colour is, at the size the colour is. */}
        <strong className="mkt-cap-k">Colour marks position in this panel&rsquo;s posted range, and nothing else.</strong>{' '}
        These are not like-for-like products: support, service levels, region, network and
        egress all differ between the top of this table and the bottom, and none of that is
        in the rate. Green is not a recommendation. Rows with no bar publish no rate for this
        instrument at all — that is the finding closest to what this project is about, so
        they are listed by name rather than dropped.{' '}
        <a href="/method#falsified">what would falsify this&nbsp;↗</a>
      </figcaption>
    </figure>
  )
}
