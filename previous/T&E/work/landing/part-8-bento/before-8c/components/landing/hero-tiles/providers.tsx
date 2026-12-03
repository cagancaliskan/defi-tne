/* Hero tile · what changes hands, as names in type (Round 4 · landing part 8, lane L8-BENTO, 18 Oct 2026).

   The founder, 18 Oct 2026, shown the screen after the hero (five tiles): "what's this screen for, maybe we can change
   it because we already explain all those on our landing page later on". Asked what it should become, he chose "index +
   what changes hands", and added: "we target from all providers like openai, anthropic, elevenlabs and etc. all". So
   the bento is two cells: the index (the chart's caption over its slot, hero-scene.tsx) and this tile.

   ONE FACT: the commitments that change hands sit at these providers. The label (`landing.tiles.providers.title`, "What
   changes hands"), one line on what moves (`.line`, "Reserved capacity and minimums at these providers."), the six names
   in the founder's order (`.names.<key>`: the same strings in both locales) and "and others" (`.more`).

   THE CLAIMS RULE (the master brief §0.2; ADR-0015). A name here says where the holders' commitments sit. It never
   claims a partnership, an integration or a market at that provider: Anthropic is stage 0, and AWS refused the transfer
   of Bedrock's provisioned throughput in writing (ADR-0015: `bedrock_pt` stays desk). Hence "reserved capacity and
   minimums at these providers", never "bought here". So the names are type and nothing else: NO LOGO, no link, no
   colour, no identity dot. Nothing on the tile is data, so there is no "Sample", no `[data-landing-data]` and no digit.

   LAYOUT. `square` (the cell from `md`, three of eight columns): the label and the line at the top, the names one a
   line at the cell's foot (`mt-auto`, level with the chart that lands at the foot of the index cell), at `text-title`
   and at `text-display` once its content box is 24 rem wide (`@sm` on TILE_ROOT's `@container` reads the content box
   inside p-6: the cell at 432 px, a window of about 1211 px; the audiences tile's idiom). Since part 8b (18 Oct 2026)
   the band is as tall as the index cell's content, so the cell is about 494 px at 1440 × 900 for this tile's 366, not
   a screen tall. `portrait` (the phone's cell, under the index; part 8b): the names in TWO COLUMNS, in order, at the
   headline role and never broken inside a name (`grid grid-cols-2 gap-x-4 gap-y-1`, `whitespace-nowrap`): OpenAI ·
   Anthropic / Microsoft Azure · Amazon Bedrock / Google Vertex AI · ElevenLabs. At 390 wide a column is
   (318 − 16) / 2 = 151 px and "Amazon Bedrock" about 136 px at 17 px. The tile is about 238 px tall (p-5 40, the
   label 18, mt-2 and two body lines 48, pt-6 24, three rows of 24 and two gaps of 4, mt-2 and "and others" 28), so
   the index cell keeps the room the chart lands in (318 × 344 at 390 × 844, as in part 1g). Part 8's names flowed in
   rows at the title role, two or three a row as their widths fell; part 8b sets them two a row, in the founder's order.

   CATALOG SEARCH (18 Oct 2026, `mcp__plugin_21st_21st__search`): "text-only list of company names typographic, no
   logos, in a card" and "supported providers list wordmarks text bento tile". #12815 Pixel Logo Grid, #21466 Logo
   Cloud with CTA Card and #21465 Logo Cloud draw logos, which the claims rule forbids; #35508 Giant Wordmark Footer is
   one brand's footer; #8320, #27082, #18898, #622, #38308, #26901, #6541 and #26904 are whole bento grids with their
   own cells, icons, metric tiles and borders, where the scene owns the grid; #9658 Analytics Bento is a chart card and
   #10457 Bento Card a tabbed card. None draws six names in type inside a given cell, so the tile is hand-written from
   house type roles, as the audiences tile was (retired in part 8). Part 8b (18 Oct 2026) searched again for the
   phone's two columns ("two column list of company names text only no logos inside a card"): #21466, #12815, #7496
   and #29329 draw logos; #5737, #7303, #1775, #28132, #4759 and #1108 are whole cards with their own borders, images,
   prices or motion. Still hand-written. */
import { getTranslations } from 'next-intl/server'

import { cn } from '@/lib/utils'

import { TILE_ROOT, type TileProps } from './sample-label'

/** The providers the tile names, in the founder's order: the keys of `landing.tiles.providers.names`. */
export const PROVIDERS = ['openai', 'anthropic', 'azure', 'bedrock', 'vertex', 'elevenlabs'] as const

export async function ProvidersTile({ locale, layout }: TileProps) {
  const l = await getTranslations({ locale, namespace: 'landing' })
  const phone = layout === 'portrait'

  return (
    <div data-landing-tile="providers" data-layout={layout} className={TILE_ROOT}>
      <p className="m-0 text-footnote text-muted-foreground">{l('tiles.providers.title')}</p>
      <p className="m-0 mt-2 max-w-[30ch] text-body text-muted-foreground">{l('tiles.providers.line')}</p>
      <ul className={cn('m-0 mt-auto list-none p-0 pt-6', phone ? 'grid grid-cols-2 gap-x-4 gap-y-1' : 'flex flex-col gap-1')}>
        {PROVIDERS.map((key) => (
          <li key={key} data-landing-provider={key} className={phone ? 'text-headline font-medium whitespace-nowrap' : 'text-title font-medium @sm:text-display'}>
            {l(`tiles.providers.names.${key}`)}
          </li>
        ))}
      </ul>
      <p className="m-0 mt-2 text-body text-muted-foreground">{l('tiles.providers.more')}</p>
    </div>
  )
}
