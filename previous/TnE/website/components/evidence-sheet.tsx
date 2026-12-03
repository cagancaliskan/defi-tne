import capture from '@/data/h100-posted-2026-08.json'
import { Capture, type Row } from '@/data/schema'
import { stamp } from '@/lib/fmt'

/* THE CONTACT SHEET.

   Fifteen artefacts were filed the night this panel was captured, they have shipped in
   public/evidence since the first build, and until now the only way to see one was to notice
   the word "evidence" in a table cell and click it. The most credible thing on the site was
   invisible.

   Shown, it does something no paragraph about method can: a wall of full-page captures is
   immediately legible as work that was actually done. This is the cheapest large visual on
   the site and the only one made of real photographic content — because it is not
   illustration, it is the filing.

   FULL-PAGE, DELIBERATELY. The captures run to 60,000 pixels tall in Oracle's case, and the
   thumbnails keep the top of each page at a fixed crop, so the sheet reads as a strip of film
   rather than as a grid of cards. Each links to the artefact at full size.

   Azure is a text cell, not an image, and that is the point of including it here: its rate
   came from Microsoft's public Retail Prices API, so the filed evidence is the JSON response
   itself. A screenshot of a JSON endpoint would be a weaker artefact pretending to be a
   stronger one. */

const THUMB = '/evidence/2026-08-27/thumb'
const FULL = '/evidence/2026-08-27'

const fileOf = (r: Row) => r.evidence.split('/').pop()!
const isImage = (r: Row) => !fileOf(r).endsWith('.json')

export function EvidenceSheet() {
  const c = Capture.parse(capture)

  return (
    <figure className="ev">
      <ul className="ev-grid">
        {c.rows.map((r: Row) => {
          const file = fileOf(r).replace(/\.png$/, '.jpg')
          const name = r.shortName ?? r.provider
          return (
            <li key={r.provider} className="ev-item">
              <a className="ev-a" href={`${FULL}/${file}`} rel="noreferrer">
                {isImage(r) ? (
                  /* eslint-disable-next-line @next/next/no-img-element --
                     next/image is not available to this build in any useful form: the
                     runtime is stripped after export, so its lazy loader and srcset
                     switching would never run, and `unoptimized` next/image is a plain
                     <img> with extra markup. These are fixed-size thumbnails generated
                     ahead of time with width and height set, which is what next/image
                     would have been asked to produce. */
                  <img
                    className="ev-img"
                    src={`${THUMB}/${file}`}
                    /* Width and height on every image. The sheet is thirteen pictures below
                       the fold and CLS 0.000 is a gate, not an aspiration. */
                    width={480}
                    height={600}
                    loading="lazy"
                    decoding="async"
                    alt={`Filed capture of the ${r.provider} pricing page, ${stamp(c.capturedAt)}`}
                  />
                ) : (
                  <span className="ev-json" aria-hidden="true">
                    <span className="ev-json-t">{'{ }'}</span>
                  </span>
                )}
                <span className="ev-k">{name}</span>
                <span className="ev-t">{isImage(r) ? 'page capture' : 'API response'}</span>
              </a>
            </li>
          )
        })}
      </ul>
      <figcaption className="ev-cap">
        Every row of the panel above files its source. These are the artefacts as captured on{' '}
        <time dateTime="2026-08-27">27 August 2026</time>, unedited and uncropped except for
        this sheet&rsquo;s thumbnails — each one opens at full length. A rate you cannot check
        against the page it was read from is an assertion.
      </figcaption>
    </figure>
  )
}
