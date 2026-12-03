import { ImageResponse } from 'next/og'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NOTES } from '@/content/notes/registry'
import capture from '@/data/h100-posted-2026-08.json'
import { Capture, summarise } from '@/data/schema'
import { money, stamp } from '@/lib/fmt'

export const dynamic = 'force-static'

/* Link previews, generated at build time.

   The part almost nobody does: where a page carries a figure, the preview carries the
   OBSERVATION DATE AND SAMPLE COUNT along the bottom. So a link pasted into an email
   arrives with its provenance already attached, before anyone clicks.

   That matters more than it looks. The highest-value distribution event in the next two
   months is a link pasted into an email to a regulator's staff, and right now the
   prototype unfurls as a bare grey URL. */

/* TTF, not the woff2 the site serves: satori cannot read woff2. Same subset, emitted by
   scripts/subset-fonts.mjs into a build-only directory outside public/, so the card and
   the page can never be set in different type. */
const font = (f: string) => readFileSync(join(process.cwd(), 'scripts/.og-fonts', f))

const BG = '#0f1519'
const FG = '#e8edf1'
const MUT = '#8fa0ad'
const ACCENT = '#6FB3D6'
const LINE = '#232e36'

type Card = { title: string; kicker: string; footer?: string }

function cards(): Record<string, Card> {
  const c = Capture.parse(capture)
  const s = summarise(c)
  const provenance = `${money(s.low, 2)} – ${money(s.high, 2)} /GPU-hr · n = ${s.n} rated · ${s.panelSize} in panel · ${stamp(c.capturedAt)}`

  const out: Record<string, Card> = {
    index: {
      kicker: 'Committed AI capacity',
      title: 'Four numbers your finance team does not have.',
      footer: provenance,
    },
    method: {
      kicker: 'Method',
      title: 'How a figure on this site is produced.',
      footer: provenance,
    },
    security: {
      kicker: 'Security',
      title: 'Read-only, scoped, revocable in one click.',
      footer: 'No write access · no funds held · no keys held',
    },
    legal: {
      kicker: 'Legal',
      title: 'A project operated from Istanbul by two people.',
      footer: 'No venue · no index · no custody · pre-incorporation',
    },
    notes: {
      kicker: 'Notes',
      title: 'We publish when a measurement changes or a document is filed.',
      footer: 'Not on a schedule',
    },
  }
  for (const n of NOTES) {
    out[`notes-${n.slug}`] = {
      kicker: `Note · ${n.meta.date}`,
      title: n.meta.title,
      footer: n.meta.datasets.length ? provenance : undefined,
    }
  }
  return out
}

/* The .png suffix is part of the route, not a rename step: a static host serves by
   extension, and a link-preview crawler that receives image/octet-stream shows nothing. */
export function generateStaticParams() {
  return Object.keys(cards()).map((slug) => ({ slug: [`${slug}.png`] }))
}

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await ctx.params
  const key = slug.join('-').replace(/\.png$/, '')
  const card = cards()[key] ?? cards().index

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: BG,
          padding: '64px 72px',
          fontFamily: 'Mono',
        }}
      >
        {/* the open mark — three bars, 9 · 16 · 11 at thickness 3.4 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <svg width="46" height="40" viewBox="0 0 16 14">
            <g fill={ACCENT}>
              <rect x="0" y="0" width="9" height="3.4" />
              <rect x="0" y="5.3" width="16" height="3.4" />
              <rect x="0" y="10.6" width="11" height="3.4" />
            </g>
          </svg>
          {/* satori requires an explicit display on any element with more than one child */}
          <div style={{ display: 'flex', fontSize: 30, color: FG, letterSpacing: '-0.01em' }}>
            <span>exchangeof</span>
            <span style={{ color: MUT }}>.ai</span>
          </div>
          <div
            style={{
              marginLeft: 'auto',
              fontSize: 18,
              color: MUT,
              letterSpacing: '0.13em',
              textTransform: 'uppercase',
            }}
          >
            {card.kicker}
          </div>
        </div>

        <div
          style={{
            fontFamily: 'Display', textTransform: 'uppercase',
            fontSize: card.title.length > 60 ? 58 : 70,
            lineHeight: 1.22,
            color: FG,
            maxWidth: 940,
            letterSpacing: '-0.012em',
          }}
        >
          {card.title}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ width: '100%', height: 1, background: LINE }} />
          <div style={{ fontSize: 20, color: MUT, letterSpacing: '0.03em' }}>
            {card.footer ?? 'exchangeof.ai'}
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [
        { name: 'Mono', data: font('plex-mono-400.ttf'), style: 'normal', weight: 400 },
        { name: 'Display', data: font('departure-display.ttf'), style: 'normal', weight: 400 },
      ],
    },
  )
}
