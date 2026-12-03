/* lib/queries/charts/pick-series.ts — which published series a "Price chart" link names
   (decisions/charts-audience.md §7.2, A-CA3): the reference's own code first, then the card's
   data class, then the lowest code; the first chartable one wins, and none means no link. */
import { describe, expect, it } from 'vitest'

import { candidatesOf, chartSeriesFor, type PublishedSeriesRow } from '@/lib/queries/charts/pick-series'

const S = (code: string, instrument: string, region: string, dataClass: string): PublishedSeriesRow => ({ code, instrument, region, dataClass })

const PUBLISHED: PublishedSeriesRow[] = [
  S('TE.openai_gc.us-east.D3.0-3', 'openai_gc', 'us-east', 'D3'),
  S('TE.openai_gc.us-east.D2.6-12', 'openai_gc', 'us-east', 'D2'),
  S('TE.openai_gc.us-east.D2.0-3', 'openai_gc', 'us-east', 'D2'),
  S('TE.openai_gc.eu-west.D2.6-12', 'openai_gc', 'eu-west', 'D2'),
  S('TE.azure_ptu.us-east.D2.6-12', 'azure_ptu', 'us-east', 'D2'),
]

describe('candidatesOf — the instrument and region only, best first', () => {
  it('the card’s data class first, then the lowest code; another region or instrument never', () => {
    expect(candidatesOf({ instrument: 'openai_gc', region: 'us-east', dataClass: 'D2' }, PUBLISHED)).toEqual([
      'TE.openai_gc.us-east.D2.0-3',
      'TE.openai_gc.us-east.D2.6-12',
      'TE.openai_gc.us-east.D3.0-3',
    ])
  })

  it('the reference’s own code comes before everything else', () => {
    expect(candidatesOf({ instrument: 'openai_gc', region: 'us-east', dataClass: 'D2', referenceCode: 'TE.openai_gc.us-east.D3.0-3' }, PUBLISHED)[0]).toBe('TE.openai_gc.us-east.D3.0-3')
  })

  it('with no data class: the lowest code', () => {
    expect(candidatesOf({ instrument: 'openai_gc', region: 'us-east' }, PUBLISHED)[0]).toBe('TE.openai_gc.us-east.D2.0-3')
  })

  it('nothing published for the instrument and region: nothing', () => {
    expect(candidatesOf({ instrument: 'anthropic_ptu', region: 'us-east', dataClass: 'D2' }, PUBLISHED)).toEqual([])
  })
})

describe('chartSeriesFor — the first chartable candidate, or no link', () => {
  const card = { instrument: 'openai_gc', region: 'us-east', dataClass: 'D2', referenceCode: 'TE.openai_gc.us-east.D2.6-12' }

  it('names the published reference when it can be charted', () => {
    expect(chartSeriesFor(card, PUBLISHED, new Set(['TE.openai_gc.us-east.D2.6-12', 'TE.openai_gc.us-east.D2.0-3']))).toBe('TE.openai_gc.us-east.D2.6-12')
  })

  it('falls through to the next candidate when the reference is too thin to chart', () => {
    expect(chartSeriesFor(card, PUBLISHED, new Set(['TE.openai_gc.us-east.D3.0-3']))).toBe('TE.openai_gc.us-east.D3.0-3')
  })

  it('null when none is chartable — and a chartable series of another region is never named', () => {
    expect(chartSeriesFor(card, PUBLISHED, new Set())).toBeNull()
    expect(chartSeriesFor(card, PUBLISHED, new Set(['TE.openai_gc.eu-west.D2.6-12', 'TE.azure_ptu.us-east.D2.6-12']))).toBeNull()
  })
})
