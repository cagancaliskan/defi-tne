/* The desk's label shapes. Types only, no imports — a client form and a server page both
   need them, and neither should pull the other's runtime in to get a type.

   `DeskFieldLabels` exists because the desk's CRUD forms were forty-five bare boxes with a
   hardcoded English placeholder and no accessible name: a Turkish broker on
   /desk/reference/price-points read `provider`, `model`, `class`, `region`, `unit`, `rate`
   in English on a page whose heading and button were Turkish, and a screen reader announced
   several of them as "edit text, blank". One record of translated names, passed down once
   per page, gives every control a name in the reader's language. */

export type DeskFieldLabels = {
  provider: string
  instrument: string
  instrumentOptional: string
  personName: string
  role: string
  email: string
  channelIndependent: string
  channelNotVerified: string
  channelQuestion: string
  relationshipStrength: string
  ceilingUsd: string
  rung: string
  outcome: string
  reason: string
  carveOut: string
  priceMode: string
  triggerFacts: string
  model: string
  class: string
  region: string
  unit: string
  rate: string
  currency: string
  rateBasis: string
  base: string
  quote: string
  rateDate: string
  source: string
  dataClass: string
  cohort: string
  asOf: string
  treatedRate: string
  controlRate: string
  nTreated: string
  nControl: string
  evidence: string
  note: string
  effectiveFrom: string
}

/** `market.price_mode` / `market.rate_basis` — code → translated gloss. The posted value is
 *  always the code (CLAUDE.md rule 10); only the option text is translated. */
export const PRICE_MODES = ['desk', 'rfq', 'posted'] as const
export type PriceMode = (typeof PRICE_MODES)[number]
export const RATE_BASES = ['list', 'committed', 'promotional', 'derived'] as const
export type RateBasis = (typeof RATE_BASES)[number]

export type DeskEnumGlosses = {
  priceMode: Readonly<Record<PriceMode, string>>
  rateBasis: Readonly<Record<RateBasis, string>>
}
