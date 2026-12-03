/* The provider portal's quiet pass (Wave 1, W1-L4, 24 Sep 2026): the pages' own source.

   The intros are policed by tests/perimeter/quiet-pass.test.ts (block L4). What this file pins
   is the rest of the lane's provider rows, each a thing a reader used to decode:
     · the instrument is its NAME (`market-common.instrument.*`), never `<code>azure_ptu</code>`;
     · the unit follows its number as plain text, never a `<code>` note under a tile;
     · the consent and execution tiles are fact rows (<KeyValueList>), and the units figure on
       the consent page is quiet — its provenance is in the popover (rule 1);
     · the record says "10th percentile" and "Sample", never `p10` / `n`;
     · the timeline and the ladder chart ask lib/ui/observations.ts before they draw;
     · the carve-out tiles are gone, and their [EST] thresholds with them;
     · the briefing's PDF link is the stock outline button, not a mono uppercase box.

   WAVE 5 (W5-L4, 26 Sep 2026; w5-staff-lists.md §5.9–5.10): the inbox is Requests, a work list
   with no tile, no timeline and no chart (A5 §10.2: 0 boxes and 0 charts on a landing), and the
   consent and execution pages are one request sheet over it (`_sheets/request.tsx`), which keeps
   their rules: words not codes, the units figure quiet, no tile grid. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')
const PAGES = 'app/[locale]/(provider)/provider'
const code = (p: string) =>
  readFileSync(join(ROOT, p), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
const page = (p: string) => code(`${PAGES}/${p}`)
// W6-R: the carve-outs page is Your record's Standing carve-outs fold (`RETIRED`, A6 §3.5).
const ALL = ['page.tsx', 'briefing/page.tsx', '_sheets/request.tsx', 'record/page.tsx']

type Tree = { [k: string]: string | Tree }
const messages = (l: 'en' | 'tr', ns: string) => JSON.parse(readFileSync(join(ROOT, 'messages', l, `${ns}.json`), 'utf8')) as Tree

describe('provider pages: words, not codes', () => {
  it.each(ALL)('%s prints no instrument, unit or region as a <code>', (file) => {
    const s = page(file)
    expect(s).not.toMatch(/<code>\{[^}]*\.(instrument|unit|region)\}<\/code>/)
    expect(s).not.toMatch(/font-mono/)
  })

  it.each(['briefing/page.tsx', 'record/page.tsx'])('%s names an instrument through market-common.instrument', (file) => {
    expect(page(file)).toMatch(/instrument\.\$\{/)
  })

  it('Requests and the request sheet name the instrument and region through lib/ui/labels', () => {
    const rows = code('lib/queries/staff/provider.ts')
    expect(rows).toMatch(/instrumentLabel\(t, r\.instrument\)/)
    expect(rows).toMatch(/regionLabel\(t, r\.region\)/)
    expect(page('_sheets/request.tsx')).toMatch(/instrumentLabel\(root, cr\.instrument\)/)
  })

  it('the record page: the band under the median is words, the refused region is its name', () => {
    const s = page('record/page.tsx')
    expect(s).not.toMatch(/<code>p10<\/code>|<code>p90<\/code>|<code>n<\/code>/)
    expect(s).toContain("t('record.percentile'")
    expect(s).toContain("t('record.sample')")
    expect(s).toMatch(/regionLabel\(root, row\.region\)/)
    for (const l of ['en', 'tr'] as const) {
      const r = (messages(l, 'provider').record as Tree)
      expect(r.percentile).toMatch(/\{p\}/)
      expect(r.sample).toBeTruthy()
      expect(`${r.percentile}${r.sample}`).not.toMatch(/\d/)
    }
  })
})

describe('provider pages: fact rows, not boxes', () => {
  it.each(['record/page.tsx'])('%s: no tile grid, fact rows instead', (file) => {
    const s = page(file)
    expect(s).not.toMatch(/<CellGrid|<StatTile/)
    expect(s).toMatch(/<KeyValueList/)
  })

  it('the request sheet: no tile grid, one quiet units figure, and the delivery date in its next step', () => {
    const s = page('_sheets/request.tsx')
    expect(s).not.toMatch(/<CellGrid|<StatTile/)
    expect(s).not.toMatch(/density="full"/)
    expect(s.match(/<Figure\b/g)?.length).toBe(1)
    expect(s).toMatch(/t\('requests\.sheet\.nextDelivery', \{ date: dateOnly\(window\) \}\)/)
  })

  it('the carve-outs fold (Your record, W6-R): no tiles and no [EST] threshold; one readiness question', () => {
    const s = page('record/page.tsx')
    expect(s).not.toMatch(/<CellGrid|<StatTile|kpiThreshold|thresholdCaveat/)
    expect(s).toContain("t('carveOuts.progress.title')")
    for (const l of ['en', 'tr'] as const) {
      const c = messages(l, 'provider').carveOuts as Tree
      expect(c.kpiThreshold).toBeUndefined()
      expect(c.thresholdCaveat).toBeUndefined()
      expect(String((c.progress as Tree).title)).not.toMatch(/Phase|Faz/)
    }
  })

  it('Requests: a work list — no tile, no grid, no timeline', () => {
    const s = page('page.tsx')
    expect(s).not.toMatch(/<StatTile|<CellGrid|<Timeline|<Panel/)
    expect(s).toMatch(/<WorkList\b/)
  })
})

describe('provider pages: charts earn their place', () => {
  it('the Requests landing draws no chart at all (a landing carries none, A5 §10.2)', () => {
    expect(page('page.tsx')).not.toMatch(/components\/charts|<Timeline|enoughObservations/)
  })

  /* Wave 6 (W6-L4, w6-staff-merges.md §6.18): Your record is four folds, and the offer ladder is a
     list of its rungs — the band chart went (a staff record page carries no chart, plan rule 8). */
  it('Your record draws no chart: the offer ladder is its rungs', () => {
    const s = page('record/page.tsx')
    expect(s).not.toMatch(/components\/charts|<Band\b|chartable\(/)
    expect(s).toMatch(/data-offer-ladder-rung/)
    expect(s).toMatch(/<Fold\b[^>]*name="ladder"/)
  })
})

describe('the briefing', () => {
  it('the PDF link is the stock outline button, not a mono uppercase box', () => {
    const s = page('briefing/page.tsx')
    expect(s).toMatch(/<Button asChild variant="outline" size="sm">/)
    expect(s).not.toMatch(/uppercase|tracking-/)
  })

  it('a withheld curve names the failed half of the rule in words (both locales)', () => {
    expect(page('briefing/page.tsx')).toMatch(/briefing\.reason\.\$\{reason\}/)
    for (const l of ['en', 'tr'] as const) {
      const r = (messages(l, 'provider').briefing as Tree).reason as Tree
      expect(r.fewer_than_min_contributors).toBeTruthy()
      expect(r.contributor_share_exceeded).toBeTruthy()
    }
  })
})
