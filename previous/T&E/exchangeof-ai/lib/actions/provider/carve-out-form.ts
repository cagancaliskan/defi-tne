/* The zod boundary for `/provider/carve-outs` (19 §3 — the standing carve-out that is the
   Phase A→B exit criterion; 19 §5 — the consent authority signs it).

   Its own module, not `"use server"`, for one reason: a `"use server"` file may export only
   async functions, so `lib/actions/provider/carve-outs.ts` cannot export its schema, and
   `tests/actions/provider/carve-outs.test.ts` had a hand-kept COPY of it with the comment
   "a drift here is caught by the real form failing validation in a live smoke test, not by
   this file". The drift was not a drift: the copy and the original agreed, and both were
   wrong about what a browser posts. A form sends every field it has, so an untouched
   `<select>` with a blank first option posts `''`, a blank text input posts `''` — and
   `z.enum(...).optional()` accepts `undefined`, never `''` — while an UNCHECKED checkbox is
   not posted at all, and `z.unknown()` is not optional in zod v4 (`expected nonoptional,
   received undefined`). So proposing a carve-out with no instrument, no cap and the evidence
   box unticked — the commonest proposal there is, a class-wide one — failed validation with
   four field errors and could not be submitted at all.

   Both files now import these, so there is one shape and the test judges the real one. The
   name is the `*form.ts` this area's form boundary is: it is where the client-generated
   `idempotencyKey` is required (Invariant 23), which is what
   `tests/perimeter/inv-23-idempotency.test.ts` looks for beside a `"use server"` module. */
import { z } from 'zod'

/** A field a form posts as an empty string when it was left blank or never touched. */
export const blankToUndefined = (v: unknown) => (v === '' || v === null || v === undefined ? undefined : v)

/** `'on'` from a ticked checkbox; an unticked one is not posted at all. */
export const checkboxValue = (v: unknown) => v === 'on' || v === 'true' || v === '1' || v === true

const key = z.string().min(8)

export const CARVE_OUT_INSTRUMENTS = ['azure_ptu', 'openai_gc', 'vertex_gsu', 'bedrock_pt', 'anthropic_pt', 'neocloud_top'] as const

export const ProposeCarveOut = z.object({
  idempotencyKey: key,
  class: z.string().min(1).max(100),
  instrument: z.preprocess(blankToUndefined, z.enum(CARVE_OUT_INSTRUMENTS).optional()),
  capPerQuarter: z.preprocess(blankToUndefined, z.string().regex(/^\d+(\.\d{1,6})?$/).optional()),
  /* The two currencies this venue settles and renders (ADR-06; Invariant 7). The field is a
     free-text input on the form, so the case is normalised here rather than refused: an ISO
     currency code is the same code in either locale (CLAUDE.md §10) and `try` is `TRY`. */
  capCurrency: z.preprocess(
    (v) => (typeof v === 'string' ? blankToUndefined(v.trim().toUpperCase()) : blankToUndefined(v)),
    z.enum(['USD', 'TRY']).optional(),
  ),
  evidencePackAsConsentRecord: z.unknown().optional().transform(checkboxValue),
  note: z.preprocess(blankToUndefined, z.string().max(2000).optional()),
})

export const SignCarveOut = z.object({ idempotencyKey: key, proposalId: z.string().uuid() })

export type ProposeCarveOutInput = z.output<typeof ProposeCarveOut>
