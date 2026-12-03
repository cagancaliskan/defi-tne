/* The "Sample" footnote every data tile carries (Round 4 · landing part 1c, lane L-TILES, 16 Oct 2026).

   The hero tiles are drawn from the frozen seed sample (components/landing/hero-tiles/sample-data.ts), not from the
   live record, so each tile that shows a figure, a name or a state says so in one word at the foot, at the caption
   size and in muted ink: no box, no chip, no icon. `data-landing-sample` lets a journey find it. The providers tile
   (part 8; the audiences tile before it) carries none — it shows no data. A server component; the caller passes the
   word (`landing.tiles.sample`).

   `TILE_ROOT` is the one root every tile draws (the L-HERO contract): the cell's whole box, a flex column, the
   cell's own padding, the card's ink. No border, ring or shadow — L-HERO's cell is `rounded-2xl bg-card`, and a
   tile is told from the stage by that fill alone. `@container` lets a tile read its own cell's width, so a wide tile
   stacks by itself when the bento hands it a narrow cell (the phone reflow, SHORTLIST §3). */
export const TILE_ROOT = '@container flex h-full w-full min-w-0 flex-col p-5 text-card-foreground md:p-6'

export type TileLayout = 'wide' | 'square' | 'portrait'
export type TileProps = { locale: 'en' | 'tr'; layout: TileLayout }

export function SampleLabel({ label }: { label: string }) {
  return (
    <p data-landing-sample="" className="m-0 text-caption text-muted-foreground">
      {label}
    </p>
  )
}
