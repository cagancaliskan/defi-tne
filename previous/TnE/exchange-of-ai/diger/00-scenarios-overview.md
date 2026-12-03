# Scenario Set — seven ways to build this

**Purpose:** before committing to a single plan, lay out the genuinely distinct businesses that the same research supports. These are not cosmetic variations. Each has a different customer, a different first revenue date, a different regulatory surface, and a different ceiling.

**The shared inputs behind all seven** (from `../research/00-digest.md`):
- Credit resale is contractually void at every provider; the grey market's supply is fraud.
- 29% of cloud spend is wasted (Flexera 2026); enterprise GPU utilisation observed as low as 5%.
- No AI vendor discloses whether unused committed capacity rolls over or is forfeited.
- The same H100 traded between **$2.19 and $11.06** in August 2026. Two published indices disagree on the same GPU on the same day.
- **45.83%** of audited resold inference endpoints failed model-identity verification.
- CFTC opened Docket CFTC-2026-1850 on 19 Aug 2026; comments close 20 Oct. CME lists compute futures on NYMEX 5 Oct (pending review).
- Touchmark (YC S26, 2 people, SF, touchmark.ai) launched a forward market for inference capacity on 14 Aug 2026, ECP-restricted, with ex-CFTC counsel.

---

## S1 · THE INDEX  *(the current plan)*

**One paragraph:** Measure what enterprises have committed to AI providers, recover the value they're about to strand, and — from the data that accumulates — publish the reference price for compute. Four layers: measure → recover → clear → price — **a loop, not a queue** (`01-V3-the-flywheel.md` §2 supersedes the strict sequencing: desk outreach starts in week 1, not after Layer 0). The endgame is that other people's contracts say "priced against our index," the way every crude cargo settles against Platts.

| | |
|---|---|
| **First customer** | FinOps / platform lead at an enterprise with AI commitments |
| **First revenue** | Month 3–4 (measurement SaaS) |
| **Regulatory surface** | Low at first; Rule 180.1 anti-manipulation once anyone settles against the index |
| **Ceiling** | Very high — benchmark businesses are 60%+ margin and near-impossible to displace |
| **Kills it** | The standard is never adopted; you end up a FinOps company with a desk |

---

## S2 · THE MARKETPLACE  *(the original instinct, legalised)*

**One paragraph:** Build the actual venue — a place where AI capacity is bought, sold and resold — but only with provider consent, only from attested-legitimate supply, and with the venue guaranteeing delivery. You are not reselling credits; you are operating the market that providers eventually route their own secondary supply through, the way AWS operates the Reserved Instance Marketplace.

| | |
|---|---|
| **First customer** | Providers first (BD), then buyers |
| **First revenue** | Month 12–18. Nothing before provider consent |
| **Regulatory surface** | High — CEA §2(c)(2)(D), money transmission, provider ToS |
| **Ceiling** | High, but capped: AWS deliberately throttled its own market to $50k lifetime per seller |
| **Kills it** | No provider says yes. Touchmark gets there first. Head-on competition in SF with ex-CFTC counsel |

---

## S3 · THE MEASUREMENT COMPANY  *(stop at Layer 0)*

**One paragraph:** Pure software. Never touch a transaction. Be the system of record for AI commitment spend — what you've committed, what you'll consume, what you'll strand, whether your rate is above market, and which contracts are leases under IFRS 16. Sell to FinOps, CFO and procurement. This is the boring version and it is by far the most likely to work.

| | |
|---|---|
| **First customer** | Same as S1 |
| **First revenue** | Month 2–3. Fastest of all seven |
| **Regulatory surface** | Essentially zero |
| **Ceiling** | $30–60M revenue. A good acquisition, not a category |
| **Kills it** | Finout/Vantage/CloudZero ship the same module; you're a feature, not a company |

---

## S4 · THE VERIFIER  *(proof-of-model as a product)*

**One paragraph:** 45.83% of resold inference endpoints serve a different model than advertised. Build the attestation layer: continuously fingerprint endpoints, prove which model actually answered, measure delivered throughput and quality, and publish it. Sell to enterprise buyers who need to trust their gateway, to providers who want to prove they aren't the cheats, and eventually to any venue that needs delivery verification — including Touchmark and CME.

| | |
|---|---|
| **First customer** | Enterprise AI platform teams; then providers |
| **First revenue** | Month 4–6 |
| **Regulatory surface** | Zero |
| **Ceiling** | Medium-high. Picks-and-shovels for the whole category, multiple buyers |
| **Kills it** | Vectoral already does the adversarial version and sells it to providers |

---

## S5 · THE RESELLER  *(the channel business)*

**One paragraph:** Become an authorised reseller — the Azure CSP indirect path needs only **$1,000 of trailing 12-month CSP revenue**, the cheapest legitimate licence to resell AI capacity that exists. Sell AI capacity with margin, differentiated by the measurement tooling nobody else gives away. Fully legal, immediate revenue, real relationships with providers from day one.

| | |
|---|---|
| **First customer** | Turkish/regional enterprises buying Azure OpenAI today |
| **First revenue** | **Month 1–2. Fastest cash of all seven** |
| **Regulatory surface** | Low; it is the sanctioned path |
| **Ceiling** | Low-medium. Channel margins are thin and you're a reseller, not infrastructure |
| **Kills it** | Nothing kills it — it just may never become big. Risk is it eats all your time |

---

## S6 · THE EMERGING-MARKET DISTRIBUTOR

**One paragraph:** Western AI pricing is 5–10× more expensive in real terms for a Turkish developer, 10–20× for an Indian or Nigerian one — and providers already conceded the principle by shipping cheap regional *consumer* tiers while never extending it to the API layer. Buy capacity legitimately in bulk, sell it locally: local currency, local billing, local invoicing, local support, local compliance. A distribution business, not an exchange.

| | |
|---|---|
| **First customer** | Turkish and MENA startups and SMEs |
| **First revenue** | Month 2–4 |
| **Regulatory surface** | Medium — TRY denomination rules, VAT, provider ToS on regional resale |
| **Ceiling** | Medium. Turkey's entire 2026 LLM API spend is ~$32–80M, so it only works if you go multi-country fast |
| **Kills it** | Providers ship their own regional API pricing and the arbitrage vanishes overnight |

---

## S7 · THE DESK  *(pure brokerage, no product)*

**One paragraph:** Two people, a phone, and a spreadsheet. Find companies with stranded AI commitments, find companies that need capacity, negotiate the transfer bilaterally with the provider in the room, take a success fee. No product, no venue, no code. This is how Arbinet started (Amerex), how SF Compute started, and how almost every market business in history actually began.

| | |
|---|---|
| **First customer** | Anyone with a stranded commitment |
| **First revenue** | **Month 1. Could literally be next week** |
| **Regulatory surface** | Low — it's advisory/brokerage |
| **Ceiling** | Low as a standalone. High as a *route* — it produces the relationships and data that S1 and S2 need |
| **Kills it** | It doesn't scale and it's not venture-fundable on its own |

---

# The honest comparison

| | Time to €1 | Ceiling | Reg. risk | YC-fundable? | Needs provider yes? |
|---|---|---|---|---|---|
| **S1 Index** | 3–4 mo | Very high | Med | **Yes** | No (financial settlement) |
| **S2 Marketplace** | 12–18 mo | High, capped | **High** | Yes | **Yes** |
| **S3 Measurement** | 2–3 mo | Medium | None | Weak | No |
| **S4 Verifier** | 4–6 mo | Med-high | None | Yes | No |
| **S5 Reseller** | **1–2 mo** | Low-med | Low | **No** | No (sanctioned) |
| **S6 EM Distributor** | 2–4 mo | Medium | Med | Maybe | No |
| **S7 Desk** | **1 mo** | Low alone | Low | **No** | No |

## Three combinations worth considering

- **S7 → S1.** Start as a desk next week, use it to learn the contracts and build provider relationships, graduate to the index. This is the historically normal path and the current plan already contains it as Layer 1.
- **S3 + S4.** Measurement plus verification, no transaction ever. Two products, one dataset, zero regulatory surface, and both are picks-and-shovels that Touchmark and CME would *buy from you*.
- **S5 → S6.** Reseller licence funds the emerging-market distribution business. Cash from month one, and every customer is a future index contributor.

## The question to answer before planning any of them

**Which constraint is actually binding for you — time to revenue, or size of outcome?** S5 and S7 pay in weeks and cap out. S1 and S2 take a year and can become infrastructure. S3 and S4 sit in between and carry almost no risk.
