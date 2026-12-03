# Transfer walk — 10 Oct 2026

Usability pass, no product code changed. One transfer walked end to end on the running dev server (`:3000`, demo DB `exchangeof_ai_demo`, real date, Playwright headless, 1280×800 light, EN). Every quote below is the exact on-screen text. Scores: 0 obvious · 1 fine · 2 needs thought · 3 stuck / confusing / needs a human.

**What was walked.** Zeynep (Just me) added a new commitment and put it on offer. Helen (Team) put a new offer on Northwind's Azure commitment. Elif (Departments) bought Helen's offer: 50 PTU-month at $100, transfer `1e1d0016…`. The provider consented and recorded delivery. Ops ran the jobs, and the transfer was Paid. The index accepted the pack, and the transfer is **Complete**. Three steps are quoted from an interrupted morning pass on the same code, which had already used them up: the agreement not yet signed, the broker statement before signing, and Publish.

**Verdict.** A Team seller (9 actions), a buyer with everything on file (3 presses) and the provider (2 + 6) are close to "drinking water". Four things are not:
- **New commitment → Sell.** This path is broken for a new commitment. It takes 32 actions and includes a loop.
- **The seller's price.** Nothing tells the seller what the number means. Zeynep's $120 became $270 to buyers.
- **The jobs page.** It reports a failure when the transfer actually moved.
- **The buyer's finished transfer.** Opening it crashes the page.

---

## 1. Seller, Just me — Zeynep (`bosphorus-owner`)

| # | Page · what she reads | Pressed / typed | Actions | Doubt / refusal | Score |
|---|---|---|---|---|---|
| Z1 | Home: "Nothing needs you." · "Some sources could not be read, so this list may be incomplete." (a first-timer reads "Add your first commitment from its Order Form.") | "Your commitments →" | 1 | That line contradicts "The Order Form is optional." | 1 |
| Z2 | Commitments | "Add commitment" | 1 | — | 0 |
| Z3 | New commitment: "Seven basics are enough to start. The Order Form is optional." · "More details · 18 not entered yet" | Name, Provider ▾ "Azure AI Foundry", Kind ▾ "Reserved throughput", Amount 60000 USD, Starts, Ends, "Save commitment" | 9 | The provider is "Azure AI Foundry", but the market calls it "Azure provisioned throughput". No region, no units. | 1 |
| Z4 | Saved: chip "Terms not entered", the line "To sell it, enter its committed rate and say whether it is model-locked.", 15 rows "Not entered yet" and one button "Finish the terms" | "Finish the terms" | 1 | She was promised 7 fields → Sell, and gets a terms wizard instead | 2 |
| Z5 | "Committed rate · 18 terms not entered yet" · hint "The rate on the Order Form. Verified, it becomes an observed bilateral reference." | 150, Unit ▾ "per PTU-month", "Save and next" | 4 | "18 terms" reads like homework, and the hint is jargon | 2 |
| Z6 | Lands on "Minimum draw per period · 17 terms not entered yet" (not the second needed term) | "Go to a term" ▾ → "Model-locked — Not entered yet" (8th of 18, not marked "needed to sell") | 2 | Which of the 18 does she actually need? | 3 |
| Z7 | "Model-locked" Yes/No, no explanation | No, "Save and next" → "Exchangeable · 16 terms not entered yet" | 2 | No "you can sell now". The only back link is "← Home". | 3 |
| Z8 | Home again: "Nothing needs you." (no Sell row) | Your commitments → row → "Sell capacity". Market → "Sell capacity" opens her **old** commitment instead, and "Change →" loops back to the same page | 4 | The new commitment is unreachable from Sell | 3 |
| Z9 | Sell: "Up to 400 PTU-month." · "Settled in" (TRY preselected; **no radio looks selected**) · "Corridor −$138.00 – $0.00 per PTU-month, from the list rate of 27 Aug 2026." · "Buyers see this price. Below zero, you pay the buyer." · "How it is paid · Paid whether used or not" (the commitment says "Not entered yet") · "Transfers are executed now. A later start date is not offered." [Request this start date] | 200 units, "USD, cross-border", $120, "How you got it" ▾ "directly from the provider", No, tick, "Put it on offer" | 8 | $120 is accepted silently though it is above the corridor's $0.00. Buyers then see **"$120.00 · Total per unit $270.00"** against a $150 list rate. The start-date box contradicts itself. | 3 |
| Z10 | Sheet "On offer. Waiting for a buyer." · "Your ask per unit (signed)" field shows `120.0000000000` · "A negative price means you pay the buyer to take the obligation. The desk never shows this to a buyer." | — | 0 | "Never shows this to a buyer" contradicts Z9's "Buyers see this price" | 1 |

**Total: 32 actions (25 presses + 7 typed fields).** 13 of them are the terms detour (Z4–Z8). Her offer never sold. At a $270 total next to $95, no buyer would take it, and nothing tells her why.

## 1b. Seller, Team — Helen (`northwind-trader`)

| # | Page · reads | Pressed / typed | Actions | Doubt | Score |
|---|---|---|---|---|---|
| H1 | Home: "$285,231 of your commitments will likely go unused (early estimate)." "Nothing needs you." | sidebar Market | 1 | The Home page names a loss but offers no Sell row | 1 |
| H2 | Market: the seeded 1,000 @ $95 shows as "Your company's offer". Sell: "Choose a commitment" · "5 commitments can't be sold now" | "Sell capacity", Commitment ▾ "Azure OpenAI PTU reservation — West Europe" | 3 | Two near-identical names ("— second order" / "— West Europe") | 1 |
| H3 | "Up to 684 PTU-month" (units remain, so a new offer is allowed) · "Corridor $11.04 – $150.00" · "You receive about $88.96 per PTU-month" | 50, $100, No, tick, "Put it on offer" → "On offer" | 5 | No settle-in and no "how you got it" fields here, so the form is short and clear | 0 |

**Total: 9 actions (7 presses + 2 typed).**

## 2. Buyer, Departments — Elif (`anadolu-enerji-buyer`)

| # | Page · reads | Pressed | Actions | Doubt | Score |
|---|---|---|---|---|---|
| E1 | Home "Nothing needs you." | sidebar Market | 1 | — | 0 |
| E2 | Market, capacity preselected "Azure provisioned throughput · West Europe". Offers: $100/$100 · $120/**$270** · TRY 5,000/**TRY 11,557.41** · $95/$95 | "Buy" on 50 @ $100 (every offer is "sold whole"; the $95 lot is 1,000 units = $95,000) | 1 | Why does a $120 price cost $270? The rows mix currencies. | 2 |
| E3 | Buy sheet: "Seller · Seller" · Units box `50.000000` (looks editable) · "This offer is sold whole: you buy all of its units." · "The provider must approve this transfer. You pay when it does." · "Total for 50 PTU-month $5,000.00". No card, pledge or agreement asked, because all are on file. | "Buy" | 1 | "Seller: Seller" reads like a bug | 1 |
| E4 | "Waiting for provider" · "Nothing for you to do." · "Waiting for the provider to approve." The consent letter goes out automatically; the desk is not needed. | — | 0 | — | 0 |
| E5 | *Agreement unsigned (morning pass, Helen buying Zeynep's TRY offer):* the Market drops the Total column and says "Totals appear after your company signs the confidentiality agreement. Read and sign →". The sheet says "Total for 100 PTU-month · shown after the agreement". She enters card digits, ticks the pledge and the agreement, and presses **Buy**. That press only signs: "Agreement accepted. Check the total, then press Buy." The total then shows TRY 1,155,740.70, with "Allowed price range −TRY 6,032.81 to TRY 0.00" next to a TRY 5,000 price. | Buy again | 7 | She signs before she sees the price, and the first "Buy" doesn't buy | 2 |

**Total: 3 presses (everything on file); 7 with the agreement unsigned.**

## 3. Provider

| # | Who · reads | Pressed / typed | Actions | Doubt | Score |
|---|---|---|---|---|---|
| P1 | Authority: "2 things need you." → sheet: "Read the letter and the terms, then answer in writing." The letter names the buyer, the seller and "Model lock gpt-5.6-ptu", and says the broker sentence twice | row, "Consent" → "Approved. Azure Provisioning Engineer can record the delivery." | 2 | One press, no confirmation. The unit count "50 [Provenance] PTU-month" carries a provenance popover. | 1 |
| P2 | Engineer: "Approved. Record the delivery." → "Record the delivery before 26 Oct 2026." · "All three, or the transfer cannot be confirmed — tick what you have actually done, and use the failed-execution report for anything you could not." | row, 3 ticks, typed reference, "Record delivery" → "Nothing for you to do." | 6 | The reference field has a placeholder and no label ("Buyer's provider tenant reference"), and the value appears nowhere on the request. Afterwards the chip still says "Consented" while the progress line shows "Delivered". | 2 |

## 4. Desk and jobs

| # | Who · reads | Pressed | Actions | Doubt / error | Score |
|---|---|---|---|---|---|
| D1 | Desk (Nadia), Today: our transfer is not listed. The sheet says "Nothing for the desk to do." **and** "Nothing for you to do."; History has 14 rows named only "Record". | — | 0 | Duplicated sentence; the "Record" rows are meaningless | 1 |
| D2 | Ops admin: Test tools → "Run every job now" → "Confirm it's you to continue." → "Confirm it's you" page → password → Confirm → back → **press again** → after 4 s: "Something went wrong. Try again, or quote the reference below." (ref `c7726a38…`) | 6 | 6 | Only the **last** of 31 jobs failed ("Old records clean-up": `relation "core.lead" does not exist`). The other 30 ran and the transfer is "Paid to seller", but the screen reports failure. | 3 |
| D3 | Desk lead: today the statement was already in force ("Signed by Gökhan Eren on 10 Oct 2026. In force until 8 Jan 2027."). *On a fresh DB (morning pass)*, Today showed "Broker statement · Sign the broker statement. One proof waits for it. [Sign statement]" → "Sign the statement" → and ops had to run **every job a second time** before the proof pack existed. | 2 (+6) | 2 | The proof waits on a human press and then on a second job run | 2 |
| D4 | Desk after the jobs: "Paid to seller · Waiting for the index to accept the proof." (under "Waiting on someone else") | — | 0 | — | 0 |

## 5. Index — `index-admin`

| # | Reads | Pressed | Actions | Doubt | Score |
|---|---|---|---|---|---|
| I1 | Today: "Proof pack · … Every item is on file. [Accept and print]" → sheet "+$100.00/PTU-mo · Settled effective all-in per unit · Accept it to print this transfer into the index." → "Accepted. Recorded at 10 Oct 2026 06:55 UTC. That was the last one." | 2 | 2 | A "+" in front of a price | 1 |
| I2 | Series → "Azure PTU · West Europe · D2 · 6-12 months" → "Record today's calculation" → refused: **"This day is already published. A correction is a revision."** *Morning pass:* "All four thresholds hold: this draft publishes unflagged." → "Publish…" → "Publish unflagged" → state **"Index"**, not "Assessment", because 11 transactions from 22 counterparties pass every threshold | 5 | 5 | The button appears on a day that is already published, so today's $100 print never reaches the published value | 2 |

## 6. End views

| # | Who · reads | Pressed | Score |
|---|---|---|---|
| S1 | Helen: Market › Open no longer shows the sale; History shows "Complete · Ended today". The sheet reads "Complete. The proof is on file." Money: "Paid out · Payout $5,000.00" plus the ledger; signed documents are listed. | Market, History, row (3) | 1 |
| S2 | Elif: History shows "Complete · Ended today". Opening it **crashes the page**: "Something went wrong · The error has been recorded. Retry, or quote the reference below." (`MISSING_MESSAGE: market-common.documentKind.buyer_order`; reproduced in the morning pass too) | 3 | 3 |
| S3 | Prices: "Azure PTU · West Europe … $90.63/PTU-mo · Index" (the morning value; today's print is not in it) | 1 | 1 |
| S4 | Zeynep: both offers are still "On offer" and nothing hints that a $270 total won't sell | — | 2 |

---

## Smallest change per step scored ≥ 2

| Step | Smallest change | Where |
|---|---|---|
| Z4–Z8 | When only the two sell terms are missing and the seat can sell, the one button is **"Sell capacity"**, not "Finish the terms". The Sell screen already asks both terms (`rateField`/`modelField`). | `components/register/commitment-status.ts` `commitmentAction` (`finish` branch) |
| Z8 | The picker treats a sell-terms-only gap as sellable: `rateOnly` → sell terms. Redirect to the single sellable commitment only when nothing is unsellable. "Change →" opens the picker (`?pick=1` skips the redirect). | `app/[locale]/(customer)/market/transfers/new/page.tsx` l. 99–106 |
| Z6–Z7 | If the wizard stays: "Save and next" on a sell term goes to the next missing sell term, then says "You can sell it now. [Sell capacity]". Mark the sell terms in "Go to a term". | commitment edit page; `register.json` `leftMany` |
| Z9 / E2 / S4 | Under "Your price", add: "Buyers also take over your $150.00/PTU-month bill: they pay $270.00 in total. List rate $150.00." Above the corridor ceiling, show the same amber line as for a low price. Ask "How it is paid" instead of stating a value the commitment says is "Not entered yet". | `_screens/sell.tsx`; `market-seller.json` `askHint`, `corridor` |
| Z9 (all radios) | Radix sets `data-state="checked"`, but `radio-group.tsx` styles `data-checked:` (Base UI syntax), so a picked option looks unpicked. Add `@custom-variant data-checked (&[data-state=checked]);` plus `data-unchecked`. The catalog file stays untouched (rule 6), and `checkbox.tsx`/`switch.tsx` are covered too. | `app/globals.css` |
| E5 | The first press reads **"Sign and show the total"**; "Buy" stays on the second. | `market-buyer.json` |
| P2 | Show and prefill the buyer's provider tenant reference on the request; give the field a visible label. | provider request sheet; `provider.json` `buyerProviderRef` |
| D2 | Say "31 jobs ran, 1 failed: Old records clean-up" instead of `admin.json` `genericError`. After "Confirm it's you", return with the run started, or skip step-up on a test-only tool. | `/admin/tools` jobs form |
| D3 | Signing the broker statement runs `evidence_assembly` for the packs waiting on it. | statement sign action |
| I2 | On a published day, show the sentence instead of the "Record today's calculation" button. Decide whether the demo should publish "Assessment". | index series page |
| S2 | Add `documentKind.buyer_order` (missing in EN and TR); fall back to `documentKind.other`. | `messages/{en,tr}/market-common.json`; the sheet's document list |

Copy nits: "Committed rate $150.00 per_ptu_month" (raw unit, `components/register/term-value.tsx:81`) · `120.0000000000` and `50.000000` in inputs · "Seller · Seller" · "Bosphorus Yazılım A.Ş.." (`common.json` `signingAsSolo` adds a period after an org ending in ".") · the desk's double "Nothing … to do." · 14 history rows named "Record" · "+$100.00" on a price · the provider chip says "Consented" after delivery.

## (a) Each user's path, as presses

- **Zeynep:** Your commitments → Add commitment → 7 basics (8 inputs) → Save commitment → Finish the terms → rate + unit ▾ → Save and next → Go to a term ▾ Model-locked → No → Save and next → ← Home → Your commitments → the commitment → Sell capacity → units → USD → price → How you got it ▾ → No → tick → Put it on offer.
- **Helen:** Market → Sell capacity → Commitment ▾ → units → price → No → tick → Put it on offer.
- **Elif:** Market → Buy → Buy. With the agreement unsigned: Market → Buy → last digits → pledge → agreement → Buy (signs only) → Buy.
- **Provider authority:** request → Consent.
- **Provider engineer:** request → 3 ticks → reference → Record delivery.
- **Ops admin:** Test tools → Run every job now → Confirm it's you → password → Confirm → Run every job now. On a fresh DB, the desk lead also presses Sign statement → Sign the statement, and ops runs the jobs again.
- **Desk:** nothing.
- **Index:** Accept and print ×2 → Series → Azure series → Record today's calculation → Publish… → Publish unflagged.
- **End check:** Market → History → row (crashes for the buyer).

## (b) Total actions per user

| User | Actions |
|---|---|
| Zeynep (new commitment → on offer) | **32**; about 19 with the Z4–Z8 fix |
| Helen | 9 |
| Elif | 3 (7 with the agreement unsigned) |
| Provider authority / engineer | 2 / 6 |
| Ops admin | 6 per run; 2 runs on a fresh DB |
| Desk lead | 0 today, 2 on a fresh DB |
| Desk | 0 |
| Index admin | 7 |

One transfer, from Helen's offer to Complete, took 33 human actions across 6 people. On a fresh DB it takes 41, including 2 presses of "Run every job now" that a real clock would not need.

## (c) Top 5 changes, in priority order

1. **Buyer crash.** Add `documentKind.buyer_order` (EN+TR) and a fallback for unknown document kinds (S2). Every buyer who opens a finished transfer currently sees "Something went wrong".
2. **New commitment → Sell in one path.** Commitment button "Sell capacity" when only the sell terms are missing; the picker accepts a sell-terms-only gap; no redirect away from the unsellable list; "Change →" opens the picker (Z4–Z8). Zeynep goes from 32 actions to about 19.
3. **Say what the seller's price means.** Show the buyer's total and the list rate, and warn above the corridor ceiling (Z9).
4. **Visible radio selection everywhere.** One `@custom-variant` line in `globals.css`.
5. **"Run every job now": honest, and one press.** Show a per-job result, return from step-up with the run started, assemble proof packs when the statement is signed (D2, D3), and apply 0914/0915 to the demo DB.

## (d) What blocked the walk

- **Demo DB missing two migrations.** `exchangeof_ai_demo` has 108 of 110 migrations: `0914_core_lead.sql` and `0915_market_want.sql` were never applied.
  - The job `retention` fails: `{"error": "relation \"core.lead\" does not exist"}` (job_run `c7726a38-c229-4f29-940c-db2f281a6c6f`). That is why the jobs page reads "Something went wrong. Try again, or quote the reference below."
  - Every customer Home shows "Some sources could not be read, so this list may be incomplete." because the inbox reads `market.want`.
- **Buyer transfer sheet crash.** `Error: MISSING_MESSAGE: Could not resolve 'market-common.documentKind.buyer_order' in messages for locale 'en'`. It renders the page-level "Something went wrong" (S2).
- **State left by the interrupted morning pass.** All three customer organisations have signed the agreement, the broker statement is in force until 8 Jan 2027, and the Azure series is already published for 10 Oct. E5, D3 and I2 are therefore quoted from that pass on the same code. No other step was blocked: the transfer reached **Complete**.

## (e) Screenshots

This walk: `/private/tmp/claude-501/-Users-cagancaliskan-Desktop-T-E/08f1ce45-a663-4aab-8f09-e02fc183f735/scratchpad/walk2/shots/`. It holds 79 PNGs, each with a `.txt` of the page text, plus `log.txt` of every press. They are numbered by step: 01–14 Zeynep (13z = the radio zoom), 15–17 Helen, 18–21 Elif, 22–26 provider, 27–31 desk/ops/desk lead (30b = the jobs error), 32–35 index (35a = already published), 36–37 end views (36-elif-transfer-sheet-end = the crash).

Morning pass, cited for E5, D3 and I2: `…/scratchpad/walk/shots/`.
- 01-zeynep-home (first-timer)
- 22a–23b (agreement unsigned)
- 41a–43b (statement and second run)
- 48a–51b (Publish → "Index")
- 52/53-elif-transfer-sheet-end (same crash)

---

## Second pass (10 Oct)

The walk was repeated after the five fixes, on the demo DB rebuilt clean on the real date. Setup as before: dev server `:3000`, Playwright headless, 1280×800 @2x, light, EN. The transfer is `a5d6fa17…`: Elif bought Helen's 50 PTU-month at $100. It was consented, delivered, paid, accepted, printed and published ($99.49 "Index" for 10 Oct), and ended **Complete**.

Two things the walk left on the demo DB: Zeynep's second commitment "Azure PTU second order (walk test)" (its sell terms are not entered), and her offer of 200 units at $0.00.

**Verdict.** Four of the five fixes hold. Fix 2 is only half done. The record and the terms flow now work, but the record's "Put it on offer" takes a new commitment to a dead end. That is the only 3 left on the walk.

### The five fixes

1. **Buyer's finished transfer: fixed.** Elif's History row opens: "Complete. The proof is on file." · "Signed documents · Buyer's order →". In the code, an unknown document kind falls back to its own words (`documentKindLabel` → `codeWords`). No unknown kind came up in the walk to exercise it.
2. **New commitment → Sell: partly fixed.**
   - Fixed: the record shows one filled button, "Put it on offer". The link "Finish the terms →" sits under "To sell it, enter its committed rate and say whether it is model-locked. Put it on offer asks for both."
   - Fixed: the terms flow asks the sell terms first ("Committed rate · 2 terms needed to sell" → "Model-locked · the last term needed to sell"). **After the last sell term, "Save" returns to the record**, which says "Not checked yet — it can still be sold."
   - Fixed: the Sell picker lists both new commitments, newest first, and "Change →" opens the picker (`data-sell-screen="pick"`).
   - **Still broken:** a new commitment's "Put it on offer" shows "Before you can sell · Needed: Nothing is left to sell on this commitment." with no fields. Picking it in the picker gives the same result. The promised "asks for both" never happens.
3. **The price: fixed.** Before the press, the screen says: "What the buyer pays $270.00 per PTU-month · List rate $150.00 per PTU-month" · "Buyers also take over your provider bill of $150.00 per PTU-month." · "At this price a buyer pays more than the list rate, so nobody buys. Put it at $0.00 or less." The press is refused: "At this price a buyer pays more than the list rate, so nobody buys. Lower the price." **"Change the price" on a live offer cannot go above the ceiling either.** It refused the same sentence for Zeynep ($120 over a $0.00 ceiling) and for Helen ($160 over $150), and the headline price did not change.
4. **Selection: fixed.** Radios show a solid black ring and dot, checkboxes a black box and tick. The "Tell me when this is offered" switch goes from light grey (off) to near-black (on). One exception: the terms flow's Model-locked "Yes / No" is a toggle group, and a picked "No" shows only a faint grey fill.
5. **Run every job now: fixed.** "Confirm it's you to continue." → confirm → "Confirmed — press Run every job now again." → "All 31 jobs ran." No job failed, so the "30 of 31" sentence was not exercised. One run was enough to reach "Paid to seller · Waiting for the index to accept the proof.", and the desk lead had nothing to sign.

### Steps re-scored (pass 1 → pass 2)

| Step | What the screen says now | Actions | Score |
|---|---|---|---|
| Z1 Home, first time | "One thing needs you. · Billing data · Add your first commitment from its Order Form. [Add a commitment]" | 1 | 1 → 0 |
| Z2–3 New commitment | "Seven basics are enough to start. The Order Form is optional." (provider still "Azure AI Foundry") | 9 | 1 |
| Z4 Saved record | One button, "Put it on offer"; the link "Finish the terms →" | 0 | 2 → 0 |
| Z5 Put it on offer | "Before you can sell · Nothing is left to sell on this commitment." | 1 + 1 back | **3** (new) |
| Z6 Finish the terms | "Committed rate · 2 terms needed to sell"; hint still "Verified, it becomes an observed bilateral reference."; back link "← Home" | 5 | 2/3 → 1 |
| Z7 Model-locked | "Model-locked · the last term needed to sell" → No → Save → back on the record | 2 | 3 → 1 |
| Z8 Home | Before the terms: a "Finish the terms" row, not Sell. After the terms: "Nothing needs you. Open Market" and **no Sell row** | — | 3 → 2 |
| Z9 Sell | "Paid whether used or not — from the commitment kind (reserved throughput)"; then what the buyer pays, the list rate and the warning (above) | 1 + 8 | 3 → 1 |
| Z10 Refused at $120 | The refusal, but the form resets: "TRY, domestic" is picked again, "TRY 120", "What the buyer pays TRY 6,677.41", "How you got it · Choose one"; the tick and Units are empty | 8 to redo | **2** (new) |
| Z11 On offer at $0 | "On offer. Waiting for a buyer."; the price field shows `0.0000000000` | — | 1 |
| H1–H3 Helen | "What the buyer pays $100.00 per PTU-month · List rate $150.00 per PTU-month" · "Prices that can sell: $11.04 to $150.00 per PTU-month." | 9 | 0–1 |
| E2 Market | "$0.00 · Total per unit $150.00" next to "$95.00 · $95.00" | 1 | 2 → 1 |
| E3 Buy | "Seller · Seller", Units `50.000000` → "Nothing for you to do." | 2 | 1 |
| E5 Agreement unsigned (opened as Helen, not pressed) | The first press is still labelled "Buy", and it only signs | — | 2 |
| P1 Authority | "Approved. Azure Provisioning Engineer can record the delivery." | 2 | 1 |
| P2 Engineer | The reference field still has only a placeholder and no prefill; the chip says "Consented" after delivery | 6 | 2 |
| D1 Desk | "Nothing for the desk to do." + "Nothing for you to do." | 0 | 1 |
| D2 Ops | See fix 5 | 6 | 3 → 1 |
| D3 Desk lead | Nothing to sign; one run is enough | 0 | 2 → 0 |
| I1 Index accept | "+$100.00/PTU-mo" → "Accepted. … That was the last one." | 2 | 1 |
| I2 Publish | "All four thresholds hold: this draft publishes unflagged." → "Publish $99.49/PTU-mo for 10 Oct 2026?" → "Publish unflagged" → Index. "Record today's calculation" is still shown after the day is published | 5 | 2 → 1 |
| S1 Helen, end | "Complete. The proof is on file." · "Payout $5,000.00" · 4 signed documents | 3 | 1 |
| S2 Elif, end | Opens; "Buyer's order →" | 3 | 3 → 0 |
| S3 Prices | "Azure PTU · West Europe · D2 · 6-12 months $99.49/PTU-mo Index" | 1 | 1 → 0 |
| S4 Zeynep, end | Her $0.00 offer costs a buyer $150.00, next to a $95.00 offer. The Sell screen had called −$138 to $0 "Prices that can sell" | — | 2 |

### Actions per user (presses + typed fields)

| User | Pass 1 | Pass 2 |
|---|---|---|
| Zeynep (new commitment → on offer) | 32 | 36. Without the $120 detour, 28; about 21 once Z5 is fixed |
| Helen | 9 | 9 |
| Elif | 3 | 3 |
| Provider authority / engineer | 2 / 6 | 2 / 6 |
| Ops admin | 6 (12 on a fresh DB) | 6, one run |
| Desk lead / desk | 0 (2 on a fresh DB) / 0 | 0 / 0 |
| Index admin | 7 | 7 |
| Helen's offer → Complete | 33 (41 on a fresh DB) | 33, on a fresh DB |

### Still scored ≥ 2, with the smallest change

| Step | Score | Smallest change | Where |
|---|---|---|---|
| Z5 | 3 | The cause: with no committed rate, the mock provider's remaining is null (`fallbackRemaining`). The cap is therefore 0, and the ownership row fails with `none` before the rate field is ever drawn. When `rateEntry` is true, skip that failed row and draw the form with the rate and model-lock fields; the units line can say the cap follows from the rate. `sellAction` already saves the rate before `createDraft`, which polls again. | `lib/queries/market-seller/sell.ts` l. 212; `_screens/sell.tsx` |
| Z10 | 2 | A refused press resets the form: React 19 resets a `<form action>` after the action, and `SellChoice` follows the reset with `router.replace(…book=try_domestic)`. Return the posted values in the refused state and use them as defaults; do not navigate on a reset. | `components/market/sell-flow.tsx` (`SellForm`, `SellChoice`) |
| Z8 | 2 | Home uses the record's `commitmentAction`: "Put it on offer" when only the sell terms are missing, and a Sell row for a sellable commitment with nothing on offer. | `lib/queries/work-actions.ts` |
| S4 | 2 | Next to "What the buyer pays", show "Cheapest offer now: $95.00 per unit". Reword "Prices that can sell" as "Prices below the list rate". | `_screens/sell.tsx`; `market-seller.json` `corridor` |
| E5 | 2 | The first press reads "Sign and show the total" (unchanged from pass 1). | `market-buyer.json` |
| P2 | 2 | Give the buyer's tenant reference a visible label and prefill it; the chip reads "Delivered" after the record (unchanged from pass 1). | Provider request sheet |

Copy nits still on screen:
- "Committed rate $150.00 per_ptu_month"
- `0.0000000000` and `50.000000` in inputs
- "Seller · Seller"
- "Bosphorus Yazılım A.Ş.."
- The desk's double "Nothing … to do."
- "+$100.00" in front of a price
- "You receive about $108.00" printed for a price that will be refused
- After a refusal, the warning and the refusal say the same thing twice
- "Transfers are executed now. A later start date is not offered. [Request this start date]"
- The terms flow's back link is "← Home", not the record

### Screenshots

All 65 are 2560×1600 PNGs in `/private/tmp/claude-501/-Users-cagancaliskan-Desktop-T-E/08f1ce45-a663-4aab-8f09-e02fc183f735/scratchpad/round3/stop2/raw/`. Page text is in `txt/`, element zooms in `zoom/`, and every press in `log.txt`. The numbers follow the walk:
- 01–22 Zeynep. 06 is the dead end, 15 the refused-and-reset form, 18 "Change the price" refused, and 19–22 the picker with the second commitment.
- 23–27 Helen; 28–31 Elif; 32–38 provider.
- 39–40 desk; 41–46 ops (45 is the hint, 46 is "All 31 jobs ran."); 47–48 desk lead.
- 49–56 index; 57–62 the end views; 63 Prices; 64–65 Zeynep at the end.

### What blocked

Nothing stopped the transfer. The only block is Z5: "Nothing is left to sell on this commitment." (row code `attestation_failed`, detail `none`). It happens on both new commitments. The walk went around it through "Finish the terms →".

---

## Third pass (10 Oct)

The whole route was walked again after the loop-2 fixes: same dev server, demo DB, real date, 1280×800 @2x, light, EN. The transfer is `a868b4d9…`: Helen's new 50 PTU-month at $100, bought by **Zeynep**. It was consented, delivered, paid and accepted, and ended **Complete**.

**Elif could not buy.** On both Northwind offers she got "Buying this would give you too large a share of this instrument this quarter." (Details: `buyer_concentration · 285 · This refusal is recorded in the audit trail.`). The rule is that no buyer takes more than 20% of an instrument's quarter. Anadolu has crossed it, because the earlier walks and the lanes' tests all bought as Anadolu on this DB. The founder screens therefore show Zeynep as the buyer.

Other people's test data is now on Zeynep's Home: "Azure PTU basics only (lane A 12408)" and three more "basics only" commitments that are on offer.

### The nine changes

1. **Fixed.** A basics-only commitment's "Put it on offer" now draws "Committed rate per PTU-month" and "Is it locked to some models?" under "How many you can offer follows from the committed rate." Before the first press it shows "What the buyer pays $180.00 per PTU-month".
2. **Fixed.** After the refusal, everything she entered was still there: Units 200, "USD, cross-border", $80, "directly from the provider", No and the tick. The rate and the model lock were already saved ("Up to 600 PTU-month").
3. **Fixed for Zeynep.** "Cheapest offer now $100.00 per PTU-month" sits beside "What the buyer pays", and the corridor line reads "Prices where a buyer pays at most the list rate: −$92.00 to $50.00 per PTU-month." Helen sees no cheapest row: Northwind has not signed the confidentiality agreement, so other sellers' totals are hidden from her.
4. **Fixed.** Home shows "Its terms are in and nothing is on offer. Ends in 355 days. [Put it on offer]". A basics-only commitment's Home row still says "Finish the terms", while its record says "Put it on offer".
5. **Partly fixed.**
   - One press holds. Zeynep: "Buy" → "Waiting for provider · Nothing for you to do."
   - Helen's sheet (opened, not pressed) reads "Agree and buy".
   - The refusal is in the buyer's words.
   - But "Agree and buy" commits her without a number: "Total per unit · Shown once you agree below. It is never above the provider's list rate."
6. **Fixed.** Elif's Market lists only Northwind's 50 and 10 at $100. Zeynep's $0 and $45 USD offers are gone from it.
7. **Fixed.** The field now reads "Your delivery reference · The buyer's account or tenant ID in your system, where you provisioned this capacity. The buyer and the desk read it as the proof of delivery."
8. **Fixed.** The series page shows "This day is already published. A correction is a revision." and no button. Today's value is $99.72 from 12 transactions; the published value is still $99.49 from 11.
9. **Fixed.** A picked "No" is a solid dark fill with white text (checked on another commitment's terms flow; not saved).

### Steps re-scored (pass 2 → 3)

| Step | What the screen says | Actions | Score |
|---|---|---|---|
| Z1–3 Add, Save | Record: one button, "Put it on offer" | 11 | 0 |
| Z4 Sell asks the terms | Rate in "$" while the price starts in "TRY"; two Yes/No questions on one screen | 1 | 3 → 1 |
| Z5 Price $80 | Buyer pays $180, cheapest $100, list rate $150, "Put it at $50.00 or less." Until the rate is saved: "T&E fee $—", "You receive about $— per PTU-month" | 10 | 1 |
| Z6 Refused | Every value kept; "Lower the price." | — | 2 → 0 |
| Z7 $45 → On offer | "On offer. Waiting for a buyer." | 2 | 1 |
| Z8 Home | A "Put it on offer" row for a commitment whose terms are in; a basics-only one still says "Finish the terms" | — | 2 → 1 |
| H Helen | "What the buyer pays $100.00 · List rate $150.00" · "Prices where a buyer pays at most the list rate: $11.04 to $150.00" | 9 | 0 |
| E Elif | Refused on both offers; the sheet keeps a live "Buy" and offers no way forward | 3 | **3** (new) |
| Zeynep as buyer | "Buy" → "Waiting for provider" | 3 | 0 |
| Agree and buy (peek) | Buys without a number on screen | — | **2** |
| P1 Authority | "Approved. Azure Provisioning Engineer can record the delivery." | 2 | 1 |
| P2 Engineer | Labelled field and helper; the chip still says "Consented" after delivery | 6 | 2 → 1 |
| D2 Ops | "Confirm it's you to continue." → "Confirmed — press Run every job now again." → "All 31 jobs ran." | 6 | 1 |
| D3 Desk lead | "Waiting on someone else · Northwind Systems Inc → Bosphorus Yazılım A.Ş. … Waiting for the index to accept the proof." | 0 | 0 |
| I1 Accept | "+$100.00/PTU-mo" → "Accepted. Recorded at 10 Oct 2026 10:01 UTC. That was the last one." | 2 | 1 |
| I2 Series | The sentence above | 2 | 1 → 0 |
| S Ends | Helen: "Complete. The proof is on file." with 4 signed documents. Zeynep: "Buyer's order →". Prices: "$99.49/PTU-mo Index" | 3 + 3 + 1 | 0 |

### Actions per user (pass 1 / 2 / 3)

| User | Pass 1 | Pass 2 | Pass 3 |
|---|---|---|---|
| Zeynep, new commitment → on offer | 32 | 36 (28 without the refusal) | **24** (22 without the refusal) |
| Helen | 9 | 9 | 9 |
| Buyer | 3 | 3 | 3 (Elif refused; Zeynep bought) |
| Authority / engineer | 2 / 6 | 2 / 6 | 2 / 6 |
| Ops admin | 6 (12 fresh) | 6 | 6 |
| Desk lead / desk | 0 (2 fresh) / 0 | 0 / 0 | 0 / 0 |
| Index admin | 7 | 7 | 4 (the day was already published) |
| Helen's offer → Complete | 33 (41 fresh) | 33 | 30 |

### Still scored ≥ 2

| Step | Score | Smallest change | Where |
|---|---|---|---|
| Elif blocked | 3 | Run the concentration check when the sheet opens. Say it there in one sentence with when she can buy again, and don't draw "Buy". For the demo, reset Anadolu's quarter, or let the walk's buyer be another company. | `lib/actions/transfers/core/match.ts` l. 513 as a sheet pre-check; buy sheet |
| Agree and buy | 2 | Print the ceiling as a number before the press: "You pay at most $30,000.00 (200 × the $150.00 list rate)." | buy sheet; `market-buyer.json` |
| Home, basics-only | 2 | Use the record's `commitmentAction`: "Put it on offer" here too. The current path costs about 5 extra actions through the terms flow. | `lib/queries/work-actions.ts` |

Copy nits:
- "$—" until the rate is saved
- "Seller · Seller"
- `50.000000`
- "Bosphorus Yazılım A.Ş.."
- "+$100.00"
- The provider chip says "Consented" after delivery
- The desk sheet's double "Nothing … to do."

### Screenshots

34 PNGs at 2560×1600 in `/private/tmp/claude-501/-Users-cagancaliskan-Desktop-T-E/08f1ce45-a663-4aab-8f09-e02fc183f735/scratchpad/round3/stop2/final/`. Page text is in `final-txt/` and the press log in `log3.txt`.
- Zeynep selling: 01 home · 02 new-commitment-filled · 03 commitment-saved · 04 sell-asks-the-terms · 05 sell-price-above-ceiling · 06 refused-values-kept · 07 on-offer · 08 home-after
- Helen selling: 09 sell-filled · 10 on-offer
- Elif: 11 market · 12 buy-sheet · 13 buy-refused · 14 buy-refused-details
- Zeynep buying: 15 buy-sheet · 16 after-buy
- Provider: 17 authority-request · 18 authority-consented · 19 engineer-reference-field · 20 engineer-recorded
- Ops: 21 step-up-asked · 22 confirmed-hint · 23 jobs-ran
- Desk lead: 24 today
- Index: 25 today · 26 pack-sheet · 27 accepted · 28 series-already-published
- End views: 29 helen-finished-transfer · 30 helen-documents-and-money · 31 zeynep-finished-transfer · 32 zeynep-documents-and-money · 33 elif-prices
- Helen's buy sheet (peek): 34 helen-buy-sheet-agree-and-buy

### What blocked

Elif's purchase: "Buying this would give you too large a share of this instrument this quarter." (`buyer_concentration · 285`), on both offers. Nothing else blocked the transfer.
