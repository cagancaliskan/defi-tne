# ADR-0015 · Posted offers by default

Status: accepted — founder, 9 Oct 2026 ("make it real": drop the paperwork; a transfer should feel like a bank app),
built in Round 3 · Stage 5 (lane A). Overrides corpus 20 §4's mode-graduation thresholds. Related: ADR-0003 (money,
time, lifecycle), ADR-04 (the buyer pays at consent), decisions/buyer-confirm.md (founder decision 4, 25 Sep 2026),
SECURITY-R1 SEC-026/SEC-041, SECURITY-R2 SEC2-005.

## Context

Corpus 20 §4 graduates an instrument from **desk** (Mode 1: the desk finds the buyer, sets the price inside the
corridor and makes the match by hand) to **RFQ** (Mode 2) and then to **posted** (Mode 3: the seller posts an ask, a
buyer lifts it) only when the market has proved itself — ≥10 attested listings and ≥5 active buyers for RFQ, more for
posted (`market.mode_evaluation`). Every seeded instrument therefore started at `desk`, and every transfer waited on a
person at T&E: matching by hand, writing the letter, asking the buyer to confirm the desk's price, and, after
delivery, collecting two signatures on the settled price.

The founder, 9 Oct 2026: drop all of it. "Every paperwork must be turned into digital via our platform … mostly
full-autonomous." Desk matching by hand → posted offers, and the buyer presses Buy.

## Decision

1. **Posted is the default mode.** `azure_ptu`, `vertex_gsu`, `neocloud_top` and `anthropic_pt` are seeded `posted`
   (`db/seed/reference.ts`). The 20 §4 thresholds no longer gate the mode; `market.mode_evaluation` stays a record of
   what the market looks like, and recommends nothing that is applied automatically.
2. **Two exceptions.**
   - `openai_gc` stays **rfq**. Ask for prices and a posted ask cannot share one instrument rule: `createMatch`
     binds an accepted quote to an `rfq` listing on the same rule (SEC-027/SEC-067).
   - `bedrock_pt` stays **desk**, and that is not a market: AWS refused transfer of provisioned throughput in writing
     (19 §2, `refused_in_writing`). Desk mode is what such an instrument carries so that nothing is posted or quoted
     on it.
3. **What desk mode is still for.** A deal the desk brokers itself: an instrument in desk mode (an admin's choice
   through the SEC-041 path), or a listing listed under desk mode before a change. Desk deals keep everything they
   had — the desk's match, the seller's signed floor (SEC2-004), the buyer's optional confirmation of price and units
   (founder decision 4), the desk's letter, and the two-party settled-price signatures and the desk lead's press on
   the proof pack.
4. **A mode change never moves a deal in flight.** It closes the old `market.instrument_rule` row and opens a successor
   (SEC-041); a listing keeps `price_mode_at_listing`, and a slice keeps its match's `price_mode`.
5. **Buy is one act, and it is the confirmation.** `liftPostedOffer` (`lib/actions/transfers/core/match.ts`), behind
   the buyer's doors:
   - `createMatch` in Mode 3 at the ask the buyer saw (SEC-026), with every ADR-04 and SECURITY check, in one
     transaction that also writes the **buyer's order** — a hashed canonical document (`core.document` kind
     `buyer_order`, filed under the buyer, key `slice/<sliceId>/buyer-order/<sha256>`) naming the seller's signed
     offer by its sha256 and the ask it carries, the price per unit, units, total, currency, the buyer organisation
     and person, and the instant (`lib/actions/transfers/core/documents.ts`);
   - after the commit, a one-party Esign envelope over the order, clicked by the person who bought — as the offer is;
   - after the commit, the **letter**: `sendConsentRequest` with the **buyer** as the named sender (0604 needs a named
     person, so no background job sends it), to the provider's single active verified consent authority —
     instrument-specific first, then provider-wide. Nobody on the register, or two people to choose between, leaves
     the slice at `matched` for the desk (`no_person` / `letter`); a send that fails never fails the buy, and is
     logged and audited.
   No confirmation window opens on a posted lift (`buyerConfirmationApplies` is true for `desk` only), no reminder is
   sent, and the buyer pays when the provider consents (ADR-04), as before.
6. **The standing carve-out is read, not relied on.** A carve-out the provider signed for the class (19 §3, 0800/0803)
   is named on the letter — "a standing carve-out for this class is on file" — and the letter still asks for consent
   to this transfer. Relying on it as consent is a later decision.

## Consequences

- After delivery the proof pack of a posted trade checks documents instead of collecting signatures (lane C,
  SEC2-005 for posted trades): the signed offer's `ask` equals the trade price, and the buyer's order names the same
  price and units. Desk deals are unchanged.
- An ask the seller updates after signing its offer (`lib/actions/market-seller/listing.ts`) is screened but not
  re-signed; the buyer's order records the ask the signed offer carries next to the price that traded, so a
  mismatch is visible to the proof pack rather than hidden.
- A database seeded before this decision keeps its old modes (`ON CONFLICT DO NOTHING`); `pnpm db:reset` reseeds
  them, or an admin changes them through the SEC-041 path.
- Constraints that stay: consent → delivery → settlement order; the buyer's money is collected at consent (ADR-04);
  payout within 28 days; T&E never holds money; TRY between two Turkish parties.
