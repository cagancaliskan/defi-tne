/* The zod boundary for every seller-side Server Action (COMMON.md §9).

   Every mutating schema carries the client-generated `idempotencyKey` (Invariant 23).
   Money arrives as a DECIMAL STRING — signed where the corpus signs it (a transfer price,
   an ask, a quote: 20 §5 "the sign") — and is never parsed into a JavaScript number. */
import { z } from 'zod'

const key = z.string().min(8).max(200)
const uuid = z.string().uuid()
/** A signed decimal with up to 10 places (numeric(20,10)). */
const signedDecimal = z.string().trim().regex(/^[+−-]?\d{1,10}(\.\d{1,10})?$/, 'decimal').transform((v) => v.replace('−', '-').replace(/^\+/, ''))
/** A positive decimal with up to 6 places (numeric(20,6)). */
const units = z.string().trim().regex(/^\d{1,14}(\.\d{1,6})?$/, 'units')
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date')
const yesNo = z.enum(['yes', 'no'])

const blank = z.literal('').transform(() => undefined)

/* SELL IN ONE SCREEN (Round 3 · Stage 4, plan 3b; founder, 9 Oct 2026): `sellAction` posts the
   whole offer at once — the commitment and the units (or the draft it resumes), the book for a TR
   seller, the price, the committed rate and the model lock when the commitment has neither yet
   (the two terms a sale reads), ONE question about
   where the capacity came from, the probe receipt where it helps, and the one tick that signs the
   declaration and the offer together.

   "Anything unusual about where this capacity came from?" has no default: `unusual` is required
   whenever no declaration is on file. "Yes" names what is unusual — each chip is one column of
   the declaration (`UNUSUAL_CHIPS`) — and/or a note of at most 500 characters; a "Yes" with
   neither is not an answer. `lowPrice` is the inline low-price statement's own marker: it is
   posted only by the screen that showed the statement, so a price that turns amber on this very
   press is never signed for unseen. Nothing here reads `economicStructure` (SEC-024). */
export const UNUSUAL_CHIPS = ['promotional', 'granted', 'thirdParty', 'creditBroker', 'dispute', 'notPermitted', 'pledged'] as const
export type UnusualChip = (typeof UNUSUAL_CHIPS)[number]

const on = z.literal('on').optional()
/** A committed rate as the term flow takes it: positive, up to 10 places. */
const rate = z.string().trim().regex(/^\d{1,10}(\.\d{1,10})?$/, 'decimal')

export const SellSchema = z
  .object({
    idempotencyKey: key,
    listingId: uuid.optional().or(blank),
    commitmentId: uuid.optional().or(blank),
    units: units.optional().or(blank),
    book: z.enum(['try_domestic', 'usd_cross_border']).optional().or(blank),
    price: signedDecimal.optional().or(blank),
    committedRate: rate.optional().or(blank),
    /* The other sell term (domain/register/terms.ts SELL_TERMS), asked only while it is not
       entered: is the commitment locked to some models, and which. Saved on the commitment
       first, through the term flow's own `saveTermIn`, like the committed rate. */
    modelLocked: yesNo.optional().or(blank),
    lockedModels: z.string().trim().max(2000).optional().transform((v) => (v && v !== '' ? v : undefined)),
    unusual: yesNo.optional().or(blank),
    promotional: on,
    granted: on,
    thirdParty: on,
    creditBroker: on,
    dispute: on,
    notPermitted: on,
    pledged: on,
    note: z.string().trim().max(500).optional().transform((v) => (v && v !== '' ? v : undefined)),
    channel: z.enum(['direct_provider', 'provider_reseller', 'csp_partner', 'cloud_catalogue', 'other']).optional().or(blank),
    receipt: z.string().max(20_000).optional().transform((v) => (v && v.trim() !== '' ? v : undefined)),
    lowPrice: on,
    confirm: z.literal('on'),
    /* The language the screen showed the tick in (a hidden field, as every signing form carries):
       the signature records the tick's words in that language (wizard.ts `sellConsentOf`). */
    locale: z.enum(['en', 'tr']).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.unusual === 'yes' && !v.note && !UNUSUAL_CHIPS.some((c) => v[c] === 'on')) {
      ctx.addIssue({ code: 'custom', path: ['unusual'], message: 'say what is unusual' })
    }
    if (v.listingId) return
    if (!v.commitmentId) ctx.addIssue({ code: 'custom', path: ['commitmentId'], message: 'required' })
    if (!v.units) ctx.addIssue({ code: 'custom', path: ['units'], message: 'units' })
    if (!v.unusual) ctx.addIssue({ code: 'custom', path: ['unusual'], message: 'required' })
    if (!v.price) ctx.addIssue({ code: 'custom', path: ['price'], message: 'decimal' })
  })

export const DeliveryStartSchema = z.object({ idempotencyKey: key, listingId: uuid.optional().or(z.literal('').transform(() => undefined)), requestedOn: isoDate })

export const WithdrawSchema = z.object({ idempotencyKey: key, listingId: uuid, confirmCosts: z.literal('on').optional() })

export const AskSchema = z.object({ idempotencyKey: key, listingId: uuid, ask: signedDecimal })

export const QuoteSchema = z.object({ idempotencyKey: key, rfqId: uuid, pricePerUnit: signedDecimal, units, confirm: z.literal('on') })

export const CountersignSchema = z.object({ idempotencyKey: key, envelopeId: uuid })
