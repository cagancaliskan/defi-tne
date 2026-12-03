/* What the FX feeds can get wrong (Round 4 · Part 3 · Stage A, lane L6). The transport's own failures are the shared
   ones (adapters/errors.ts: `EgressRefusedError`, `VendorHttpError`, `VendorUnreachableError`); this is the one thing
   only these two public XML documents add: a document that arrived and is not the document the parser knows. */

export class FxFeedError extends Error {
  readonly code = 'fx_feed_unreadable'
  constructor(readonly feed: 'tcmb' | 'ecb', why: string) {
    super(`${feed}: ${why}`)
    this.name = 'FxFeedError'
  }
}
