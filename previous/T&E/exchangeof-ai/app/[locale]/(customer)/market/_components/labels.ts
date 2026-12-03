/* Server-side label builders for the seller pages: the table strings, the refusal banner's
   sentences, and the enum glosses. An enum code is never translated (CLAUDE.md rule 10);
   the gloss beside it is, and it comes from `states.*` (P0) or `market-common.*` (C). */
import { getTranslations } from 'next-intl/server'

import type { TableLabels } from '@/components/app/data-table'
import type { FigureKindWords, FigureLabelsWithKinds } from '@/components/figure/labels'
import { MARKET_SELLER_REFUSALS } from '@/lib/actions/market-seller/refusals'
import { documentKindLabel } from '@/lib/ui/labels'
import type { BannerLabels } from '@/components/market/listing-wizard'

export async function tableLabels(): Promise<TableLabels> {
  const c = await getTranslations('common')
  return {
    empty: c('table.empty'),
    previous: c('table.previous'),
    next: c('table.next'),
    sortAscending: c('table.sortAscending'),
    sortDescending: c('table.sortDescending'),
    scrollRegion: c('table.scrollRegion'),
    sortNone: c('table.sortNone'),
    qualityLegend: c('figure.qualityLegend'),
    page: c.raw('table.page') as string,
    rowsShown: c.raw('table.rowsShown') as string,
    /* The column-provenance popover's name and its precision line (DataTable throws for a
       provenance column without them). Passed always: a table with no such column ignores
       them, and the workspace's board and blotter tables get them without asking. `.raw`
       for the second — its `{value}` is filled by DataTable. */
    columnProvenance: c('table.columnProvenance'),
    columnPrecision: c.raw('table.columnPrecision') as string,
  }
}

/* `sourceKinds`: the source kind as a word in the page locale, for the one `density="full"`
   figure the market draws (the Sell screen's total); without it the row falls back to English. */
export async function figureLabels(): Promise<Partial<FigureLabelsWithKinds>> {
  const c = await getTranslations('common')
  return {
    n: c.raw('figure.n') as string,
    pairs: c.raw('figure.pairs') as string,
    complete: c.raw('figure.complete') as string,
    method: c('figure.method'),
    draft: c('figure.draft'),
    suppressed: c('figure.suppressed'),
    founderInput: c('figure.founderInput'),
    usdRef: c.raw('figure.usdRef') as string,
    provenance: c('figure.provenance'),
    sourceKinds: c.raw('figure.sourceKind') as FigureKindWords,
  }
}

const OK_CODES = [
  'commitment_ok', 'slice_created', 'declared', 'manual_review', 'attested_strong', 'attested_weak', 'probe_receipt_recorded',
  'corridor_open', 'screen_green', 'distress_signed', 'precheck_passed', 'listed', 'immediate', 'withdrawn_free',
  'withdrawn_with_costs', 'ask_updated', 'quote_submitted', 'quote_revised', 'envelope_sent', 'envelope_signed',
  'envelope_countersigned', 'invalid', 'ok', 'action_failed', 'not_signed_in', 'no_active_tenant', 'missing_idempotency_key',
] as const

export async function bannerLabels(): Promise<BannerLabels> {
  const t = await getTranslations('market-seller')
  const c = await getTranslations('common')
  const messages: Record<string, string> = {}
  for (const code of Object.keys(MARKET_SELLER_REFUSALS)) messages[code] = t(`refusals.${code}`)
  for (const code of OK_CODES) messages[code] = t(`codes.${code}`)
  return {
    messages,
    fallback: t('codes.fallback'),
    refusal: { label: c('refusal.label'), rule: c('refusal.rule'), audited: c('refusal.audited') },
    confirmRequired: t('wizard.confirmRequired'),
  }
}

export type Glosses = Awaited<ReturnType<typeof glosses>>

export async function glosses() {
  const s = await getTranslations('states')
  const m = await getTranslations('market-common')
  const o = await getTranslations('onboarding')
  const root = await getTranslations()
  const safe = (fn: (k: string) => string, prefix: string) => (code: string | null | undefined) => (code ? fn(`${prefix}.${code}`) : '—')
  return {
    /** A KYB tier's NAME (onboarding.kyb.tiers.<t>.name — "Seller" for T2); the code travels in
     *  the chip's title. An unknown tier shows its code rather than a guess. */
    tier: (code: string | null | undefined) => (code ? (o.has(`kyb.tiers.${code.toLowerCase()}.name`) ? o(`kyb.tiers.${code.toLowerCase()}.name`) : code) : '—'),
    listing: safe((k) => s(k), 'listing'),
    slice: safe((k) => s(k), 'slice'),
    band: safe((k) => s(k), 'screenBand'),
    corridor: safe((k) => s(k), 'corridor'),
    priceMode: safe((k) => m(k), 'priceMode'),
    consent: safe((k) => m(k), 'consentStatus'),
    strength: safe((k) => m(k), 'attestationStrength'),
    structure: safe((k) => m(k), 'economicStructure'),
    instrument: safe((k) => m(k), 'instrument'),
    book: safe((k) => m(k), 'book'),
    comparator: safe((k) => m(k), 'comparatorKind'),
    quote: safe((k) => m(k), 'quoteState'),
    rfq: safe((k) => m(k), 'rfqState'),
    exitMoney: safe((k) => m(k), 'exitMoney'),
    envelope: safe((k) => m(k), 'envelopeState'),
    /** A document's kind (`market-common.documentKind.*`); a kind with no gloss yet reads as
     *  its words, never a throw — `core.document.kind` is free text (lib/ui/labels.ts). */
    document: (code: string | null | undefined) => (code ? documentKindLabel(root, code) : '—'),
    /* An exit's reason (`market.slice.exit_reason` / `market.listing.exit_reason`). A slice's defaults
       to its exit STATE (db/migrations/0602: `refused`, `failed_execution`, `refunded`, …) and the
       lifecycle writes its own (`funding_lapsed`, `withdrawn_after_match`); a code with no
       `exitReason` word falls back to the slice state's word, then to the em dash — never a throw.
       It threw (Round 4 · Part 2 · FIX, workspace.spec.ts:309): `MISSING_MESSAGE:
       market-common.exitReason.refused` took down the transfer sheet of a slice the provider
       refused, so the row of "Your transfers" that opened it opened nothing. */
    reason: (code: string | null | undefined) =>
      code ? (m.has(`exitReason.${code}`) ? m(`exitReason.${code}`) : s.has(`slice.${code}`) ? s(`slice.${code}`) : '—') : '—',
  }
}

/* The state → group tables live in one place (founder, 23 Sep 2026, option a; ADR-0010 §7);
   re-exported here so the market pages keep importing them from their own labels module. */
export { listingTone, sliceTone, bandTone, rfqTone, quoteTone } from '@/components/figure/state-groups'
