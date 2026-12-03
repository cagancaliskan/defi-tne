/* domain/audit — RFC 8785 JCS canonicalization + the per-tenant hash chain (ADR-05,
   integrity.md §4.1, 05 §2.9). Pure, no I/O; P1's DB trigger enforces linkage on write,
   this module is what a writer computes with and what a verifier (job `audit_verify`,
   the customer-visible chain badge) recomputes with. */
export { canonicalJson, type Json } from './canonical'
export {
  anchorDigest,
  canonicalHeads,
  formatAnchorHeads,
  parseAnchorHeads,
  chainHash,
  genesisHash,
  verifyChain,
  type AnchoredHead,
  type AuditRow,
  type AuditRowFields,
  type ChainBreak,
  type ChainBreakReason,
  type ChainExpectations,
  type VerifyChainResult,
} from './chain'
export {
  AUDIT_ACTIONS,
  AUDIT_ACTIONS_AREA,
  AUDIT_ACTIONS_FIXED,
  isAuditAction,
  LISTING_TRANSITION_ACTIONS,
  listingTransitionAction,
  SLICE_TRANSITION_ACTIONS,
  sliceTransitionAction,
  type AreaAuditAction,
  type AuditAction,
  type FixedAuditAction,
  type ListingTransitionAction,
  type SliceTransitionAction,
} from './actions'

export const VERSION = 'audit-v0'
