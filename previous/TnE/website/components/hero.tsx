import capture from '@/data/h100-posted-2026-08.json'
import { Capture, summarise, perGpuRate, type Row } from '@/data/schema'
import { money } from '@/lib/fmt'

/* THE HERO.
 *
 * Cagan, three times: "fucking plain html looking" -> "too texty" -> "still too html, not a
 * sexy b2b and b2c service website". He is right and the cause was mine: I kept optimising
 * against §1.5 and §4 — no gradients, no shadows, five flat tokens — and that specification
 * PRODUCES a well-typeset HTML document. §1.5 and §4 are overridden here. What is kept is
 * the part that is a truth claim rather than a taste one: amber still means transacted, the
 * empty slot stays empty, and no number reaches the DOM outside the capture.
 *
 * Three layers, back to front:
 *   1. a WebGL dot-grid lattice (public/shader.js) — a field of discrete cells, which is
 *      what a GPU-hour is. Absent without JS, WebGL or with reduced-motion.
 *   2. a CSS scrim: a ground gradient that exists whether or not the canvas ever paints,
 *      so the hero is composed in either case rather than merely surviving.
 *   3. the type, and a ticker.
 *
 * THE TICKER is the element that earns this section. An exchange has a tape; this project
 * does not have one yet and says so everywhere — but the posted rates it DID capture are
 * real, dated and filed, and running them across the bottom of the hero is the most honest
 * possible version of the thing a visitor expects to see. It is the dataset, moving. */

export function Hero() {
  const c = Capture.parse(capture)
  const s = summarise(c)
  const rated = [...s.rated].sort((a, b) => perGpuRate(a)! - perGpuRate(b)!)

  return (
    <section className="hero">
      {/* Server-rendered transparent and faded in by shader.js only after its first frame,
          so a failed WebGL context never shows a black rectangle where the ground was. */}
      <canvas className="hero-canvas" data-shader aria-hidden="true" />
      <div className="hero-scrim" aria-hidden="true" />
      <div className="hero-glow" aria-hidden="true" />

      <div className="hero-in">
        <h1 className="hero-h1">
          Four numbers your finance team does not have.
        </h1>

        <p className="hero-lede">
          Companies are committing to AI compute the way they once committed to power and
          shipping — and there is no reference price for any of it. We measure what a company
          actually contracted, when it expires, and how much of it will die unused.
        </p>

        <div className="hero-cta">
          <a className="btn btn-primary" href="#ask">
            Read my AI bill
          </a>
          <a className="btn btn-ghost" href="/method">
            How a figure is produced
          </a>
        </div>
      </div>

      {/* The tape. aria-hidden because the identical observations are already exposed, in a
          checkable table, under the plot in §02 — a screen reader should meet them once, as
          data, not twice, as decoration. */}
      <div className="tick" aria-hidden="true">
        <div className="tick-track">
          {[0, 1].map((k) => (
            <div className="tick-set" key={k}>
              {rated.map((r: Row) => (
                <span className="tick-i" key={r.provider}>
                  <span className="tick-k">{r.shortName ?? r.provider}</span>
                  <span className="tick-v">{money(perGpuRate(r)!, 2)}</span>
                </span>
              ))}
              {s.rows
                .filter((r: Row) => r.quoteOnly)
                .map((r: Row) => (
                  <span className="tick-i tick-none" key={r.provider}>
                    <span className="tick-k">{r.shortName ?? r.provider}</span>
                    <span className="tick-v">no posted rate</span>
                  </span>
                ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
