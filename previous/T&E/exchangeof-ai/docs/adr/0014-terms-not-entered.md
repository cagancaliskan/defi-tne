# ADR-0014 · Terms not entered

Status: accepted — founder F5 (the radical-simplification plan, approved 24 Sep 2026), built in Wave 3 and SECURITY-R2
(26 Sep 2026). Written at the batch-1 closing gate (B1-R). Design: `w3-register.md` W3-D1–D4; BUILD-SPEC-W3-7 V5, V6;
SECURITY-R2 SEC2-007 (TCD-2), B1-S N-1. Related: ADR-0003 #9 (two-person checks), ADR-0013 (who verifies for a
one-person account).

## Context

A commitment used to be saved in one long form, every term at once, with the schema's defaults standing in for anything
the reader skipped: NOT NULL booleans default to `false`, and `rollover` defaults to `'unknown'`, which already means "the
Order Form does not say". A `false` nobody chose looks exactly like a `false` somebody read off the Order Form. The
second person then verified what the form showed them, and the terms check verified terms the checker was never shown
(SEC2-007: `instrument`, `region`, `data_class`, `promotional`, `portable`, `scope_changeable`).

F5: a commitment is entered from its Order Form in two steps — the basics first, then every other term one at a time —
and "Not entered yet" is a state of its own, never confused with "the Order Form doesn't say". Verification, the
accounting check and selling wait until every term is entered or marked.

## Decision

1. **One list of verifiable terms, in one place.** `VERIFIABLE_TERMS` (`domain/register/terms.ts`, pure): every term the
   second person reads, in three groups — *The money*, *The exits*, *Where and how it can be used* — twenty-two rows.
   Verify mode draws every row, cited (`data-verify-row`, one each), and the act comes after the last one; the
   compliance terms sheet draws the same list (N-9). Two lists are forbidden.
2. **"Not entered yet" is stored.** `register.commitment.terms_pending text[]` (0206) lists the terms not entered yet.
   `PENDING_TERMS` is derived: `VERIFIABLE_TERMS` minus the basics entered at the first save (`amount`, `starts_on`,
   `ends_on`) and `instrument` (which follows the provider, read-only) — eighteen keys, and the database CHECK equals the
   list key for key (`tests/db/commitment-terms-pending.test.ts`). A first save writes every key; each one-term save
   removes its own; `pnpm te commitment load` enters the whole record and writes none. Existing rows keep `'{}'`.
3. **"The Order Form doesn't say" stays what it was:** a clause marked unknown (`clause_refs[field].unknown`), or
   `rollover = 'unknown'`. A pending term renders "Not entered yet" whatever its column holds.
4. **Three layers lock, as for every other lock in this product.**
   - The database refuses `data_quality = 'verified'` while any term is pending, for every verifier — a colleague's
     session and compliance's terms check alike (`register.assert_terms_complete()`), and a terms check is not asked.
   - The actions refuse `terms_not_entered`: `verifyCommitmentAction`, `requestTermsCheckAction`, `confirmTermsAction`,
     `reviewLeaseAction`, and the sell rules (`commitmentRefusal`).
   - The lease engine writes no assessment for a pending commitment; the forecast still runs.
5. **The screen says it once, and offers one way on.** The record reads "{n} terms are not entered yet." with **Finish the
   terms**, which opens the edit flow on the first pending term, one term per screen (`?term=<key>`). Home carries a
   `terms` row for the seat that enters terms. The Sell checklist's "verified" row reads "Its terms are not all entered
   yet." with "Finish the terms" — never a verification that would be refused.
6. **Who may verify is a server fact** (V6): `canVerify`, `mayAskUs` and `askRefusal` come from SECURITY-R2's
   `verifierStanding`, never recomputed from `can()` plus "authored no term". A seat whose authority is unconfirmed is
   not a colleague verifier (`verifier_unconfirmed`, SEC2-006); asking us needs T1 (`tier_required`, SEC2-023).

## Consequences

- A commitment loaded by `pnpm te` and every seeded commitment start complete; a commitment typed into the app starts with
  eighteen terms pending and cannot be verified, checked, reviewed or listed until they are entered or marked.
- The order-form upload is an authenticated route handler, never a Server Action (V4, SEC2-021): the file is stored
  before the commitment that cites it, and the basics save takes its stored id.
- Adding a verifiable term is one row in `VERIFIABLE_TERMS`, a migration that widens the CHECK, and a label key in both
  locales — `tests/unit/domain/register/terms.test.ts` fails until all three agree.

## Amendment · 9 Oct 2026 — selling no longer waits for the second-person check

Status: accepted — founder, 9 Oct 2026 ("every paperwork step goes"; "mostly full-autonomous"). Plan Part 3a/3b, Round 3 ·
Stage 4. Supersedes the parts of Decision 4 and 5 and the first Consequence that made **selling** wait for every term and for
verification. Verification itself, the accounting review and the terms check are unchanged.

1. **Two terms are what a transfer reads.** `SELL_TERMS = ['committed_rate', 'model_locked']` (`domain/register/terms.ts`):
   the committed rate (the corridor's committed side, the seller's fee base, the all-in price) and the model lock (what the
   buyer gets). Region and data class come from the instrument rule; how it is paid from the commitment's kind
   (`sellStructureOf`). `commitmentRefusal` answers `terms_not_entered` only for these two. The other sixteen are optional
   details: still stored as "Not entered yet", still required by 0206 before a commitment is **verified**, never before it
   is sold.
2. **No citation, no required Order Form.** The commitment form is the seven basics, an optional Order Form upload, and a
   closed **More details** fold listing every other term with its state (no citation fields; on an existing commitment each
   term opens its one-term screen). `basicsProblem` lost the quote gate; the full-record path (`pnpm te commitment load`,
   `termsProblem`) keeps it. A save that posts no citation keeps the one on file.
3. **The guard.** Migration 0402 takes the source-document and verified clauses out of `market.guard_listing`'s
   `g_attested` (the fresh provider poll stays) and adds the `g_listed` hold `provenance_review_pending`: an offer whose
   source declaration routes to compliance waits until the decision is `cleared`. Mirrored in `domain/lifecycle/guards.ts`
   and `lib/actions/lifecycle/guards.ts`.
4. **An automatic check replaced the second person.** For an UNVERIFIED commitment, the committed rate must sit inside
   [`commitment.rate_sanity_floor`, `commitment.rate_sanity_ceiling`] × the instrument's list rate in the same currency
   (`committedRateCheck`; both bounds founder-input [EST] facts, 0.2 and 1.5, until a corpus line sets them). Outside it the
   refusal is `committed_rate_out_of_range`, and the remedy is **Ask us to check** (the existing terms check). A verified
   commitment skips the check. `unverified_commitment` and `commitment_unevidenced` are no longer sell refusals
   (`unverified_commitment` stays as the rejection reason compliance writes on a refused declaration).
5. **The index is still protected.** Only a verified commitment becomes a rate reference (`register.observe_commitment`,
   unchanged, pinned by `tests/db/guard-0402.test.ts`). Every offer records what stood behind it —
   `market.listing.commitment_check` `'verified' | 'auto'`, derived by the database at insert and frozen after — and the
   index intake holds an `'auto'` trade's price out of the series until the commitment is verified (Stage 4 lane C, 1004).
6. **The record says it plainly.** The chip reads Terms not entered (a sell term only) › On offer › Not checked yet ›
   Checked; the one action is Finish the terms › Sell capacity › Verify › Edit terms; an unchecked commitment reads "Not
   checked yet — it can still be sold." and a checked one "Checked by {name} on {date}."
