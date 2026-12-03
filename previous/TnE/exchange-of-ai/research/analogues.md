I've completed the research. Here is the report.

---

# Market Analogues for an AI Inference Capacity Exchange
### Ten cases, comparison table, and transferable design lessons

**Caveat up front on one attribution:** the canonical monograph on futures-contract success conditions that you referenced as "Fischer Black" is actually **Deborah G. Black**, *Success and Failure of Futures Contracts: Theory and Empirical Evidence* (NYU Salomon Center, 1986), usually paired with **William Silber (1981/1985)**. Practitioner summaries cite it as "Black (1985)." Fischer Black wrote on futures pricing, not contract-design success. ([Stanford SearchWorks](https://searchworks.stanford.edu/view/10023067), [JPMCC/GCARD case studies](https://www.jpmcc-gcard.com/wp-content/uploads/2016/12/UPDATED-1123-Brief-Case-Studies-on-Futures-Contract-Successes-and-Failures.pdf))

---

## 1. AWS EC2 Reserved Instance Marketplace — the provider-sanctioned market designed *not* to scale

**Contract unit.** Not capacity. What trades is **only the remaining prepaid upfront balance** of a Standard RI. The buyer inherits the seller's instance type, AZ/region, platform and term remainder — and critically, "usage price and other configuration will remain the same." AWS keeps the recurring hourly revenue. ([AWS docs](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ri-market-general.html), [AWS pricing page](https://aws.amazon.com/ec2/pricing/reserved-instances/marketplace/))

**Bootstrapping.** Zero chicken-and-egg problem: AWS already had ~100% of both sides. Supply is enterprises with stranded commitments; demand is anyone wanting a sub-1-year term.

**Clearing/settlement.** AWS is the sole clearer. Matching is not an order book — AWS groups listings by remaining term and hourly price, then **fills lowest-upfront-first**. Settlement is ACH to a **US bank account**, 1–3 days, once daily.

**Take rate.** **12% of total upfront price**, seller-side.

**Counterparty risk.** Eliminated by structure: AWS holds both legs, transfers ownership atomically, and requires the seller's **company legal name to be disclosed to the buyer** plus IRS W-9/W-8 tax registration.

**The caps are the whole story.** Lifetime (not annual) limits of **$50,000 or 5,000 RIs**, non-increasable. **Convertible RIs are ineligible** — only the rigid instrument trades, never the flexible one. **RIs purchased with volume discounts are ineligible** — enterprise discounts must never leak into a public price. 30-day seasoning, 1-month minimum remaining term, no GovCloud, no AWS India sellers, no listing modification (cancel and relist only).

**Why AWS allowed it.** Three reasons, in order of importance: (a) an exit option makes a 1–3 year commitment easier to sell — the secondary market is a *sales tool for the primary*; (b) it pre-empts customer demand for outright cancellation rights; (c) AWS earns 12% on a transaction with zero delivery cost while retaining the recurring usage revenue and gaining a newly committed customer.

**Why AWS banned third-party transfers effective 1 June 2025.** AWS prohibited sharing RIs/SPs "across end customers within a single AWS Organization," and banned vendors housing commitments in vendor-owned accounts that they shuttle in and out of customer Organizations. Stated rationale: "RIs and SPs were designed to provide significant savings for a *single end customer's* long-term steady state AWS usage." Business models killed: MSP/reseller commitment pooling and "savings-as-a-service" vendors (Pump, DoiT, Archera named in coverage). Pre-June-2025 multi-year agreements can run to expiry via attestation. ([Vantage](https://www.vantage.sh/blog/aws-reserved-instances-resellers-updates), [CIO Dive](https://www.ciodive.com/news/aws-cloud-marketplace-discount-credit-transfers/749592/), [Cloud Capital](https://www.cloudcapital.co/learn/aws-bans-sub-account-transfers-what-cfos-need-to-know), [Holori](https://holori.com/aws-policy-update-reserved-instances-and-savings-plans-resellers-impacted/))

**The precedent, stated precisely.** The RI Marketplace **still operates today** with its 12% fee and $50k cap intact. AWS did not ban secondary trading; it banned the *version it did not control*. A provider will bless a secondary market that (i) trades only a financial claim, never the service relationship; (ii) leaves its recurring revenue untouched; (iii) never reveals negotiated discounts; and (iv) is capped so hard no intermediary can build a business on it. **Read the caps to learn whether you are being offered a business or a feature.** $50,000 lifetime is a housekeeping allowance, not a market.

---

## 2. Electricity — Nord Pool, PJM, EPİAŞ: how a non-storable good is made tradeable

**The core trick: time and location become part of the commodity's identity.** An MWh is not a commodity. "1 MW delivered continuously during hour 14:00–15:00 CET in bidding zone NO2" is. Non-storability is not solved — it is *absorbed into the contract definition*, which is why power markets run a **sequence** of markets at different horizons rather than one spot market.

**Bootstrapping (Nord Pool).** Legislative fiat, then incremental geographic coupling. Norway's 1991 Energy Act mandated non-discriminatory third-party network access and unbundled competitive generation/sales from monopoly transmission. TSO Statnett founded **Statnett Marked AS in 1993**. Sweden's deregulation on 1 Jan 1996 turned it into **Nord Pool ASA — the world's first international power exchange**. Finland 1998; Western Denmark Jan 1999; Eastern Denmark Oct 2000. Ownership was the Nordic TSOs jointly — a *collaborative*, competitor-owned venue. Euronext bought 66% in 2019–20 (~€200m); TSO Holding kept 34%. Today: ~90%+ of Nordic consumption, 1,150 TWh traded in 2024, 360+ companies across 20 countries, 300+ daily participants, ~2,000 orders/day. ([Grokipedia: Nord Pool](https://grokipedia.com/page/Nord_Pool), [Nord Pool day-ahead](https://www.nordpoolgroup.com/en/the-power-market/Day-ahead-market/), [MarketsWiki](https://marketswiki.com/wiki/Nord_Pool))

**Mechanism.** Day-ahead (Elspot): capacity published 10:00 CET, gate closure 12:00, results ~12:45, cleared by the pan-European **Euphemia** algorithm as a single uniform-price implicit auction that co-optimises energy and cross-border transmission — you never buy transmission separately. Intraday (Elbas, launched 1999) is continuous to one hour before delivery. Underneath sits **imbalance settlement**: Nord Pool nominates trades into each country's TSO imbalance process, so failure to deliver has an **automatic financial consequence at the imbalance price rather than a lawsuit**. That is the single most transferable feature.

**Clearing.** Nord Pool is CCP by automatic novation, multilateral daily netting, initial collateral sized to maximum expected net MWh position, **€30,000 minimum for all members**, daily variation settlement in traded currency.

**Capacity markets (PJM RPM) — the direct analogue for reserved inference throughput.** A capacity market buys **availability, not output**, solving the "missing money" problem: units that run only during rare stress events cannot recover fixed costs from energy revenue under price caps. Design: **Base Residual Auction three years forward** (matching build lead time), plus incremental auctions at 23/15/4 months. Product = **unforced capacity (UCAP)**, installed capacity derated by historical forced-outage rate, priced in **$/MW-day**. Demand is a **downward-sloping VRR curve** anchored on **Net CONE** (annualised fixed cost of new entry net of expected energy margins) rather than a vertical quantity target — this damps volatility and reduces withholding incentives. **Locational Deliverability Areas** create separate prices where transmission constrains imports. Existing generators face a **must-offer** requirement capped at avoidable cost. Early results: ~14,500 MW attracted or retained by 2008 (4,600 MW deferred retirements, 3,300 MW new build, 1,800 MW demand response); prices $41–$237/MW-day. ([Brattle RPM review](https://www.brattle.com/wp-content/uploads/2017/10/6328_review_of_pjms_reliability_pricing_model_pfeifenberger_et_al_jun_30_2008-2.pdf), [PwC](https://viewpoint.pwc.com/dt/us/en/pwc/accounting_guides/utilities_and_power_/utilities_and_power__US/chapter_4_regional_t_US/43_pjm_capacity_mark_US.html))

The 2026 PJM report is directly relevant to you: the 2027/28 BRA cleared ~134,478 MW UCAP at a **14.4% reserve margin against a 20% target — a ~6,517 MW physical deficit**, with prices hitting administrative caps and a **$333.44/MW-day price collar excluding ~800 MW of cost-based offers**. Cause: data-centre load "forecasted to grow at the fastest rate in almost half a century," connecting faster than generation can be built — what PJM calls a **"reliability externality."** PJM also names a **"credibility trap"**: scarcity prices are necessary signals, political intervention follows, investors discount the signal's durability, capital stays out, shortage persists. Administrative Net CONE was $813/MW-day against real project costs above $2,200/kW; turbine backlogs ~100 GW/yr against ~60 GW/yr production. ([PJM, May 2026](https://www.pjm.com/-/media/DotCom/library/reports-notices/special-reports/2026/20260506-powering-reliability-through-market-design.pdf))

**EPİAŞ (EXIST, Turkey)** shows the state-sponsored sequencing template: established 18 March 2015 under Electricity Market Law 6446, licensed 1 Sept 2015. Balancing mechanism 2006 → hourly day-ahead 2009/2011 → **intraday 1 July 2015** → gas spot Sept 2018 → **power futures 1 June 2021** and **YEK-G renewable guarantees-of-origin 1 June 2021** → gas futures Oct 2021. EXIST performs settlement, collateral, invoicing and provides **counterparty guarantee of transactions**. Physical spot first, financial derivatives six years later — never the reverse. ([EPİAŞ history](https://www.epias.com.tr/en/corporate/history/), [EPİAŞ about](https://www.epias.com.tr/en/corporate/about-us/))

**The honest limiting condition.** Power markets work because of two things you do not have: a **physically monopolistic network operator** that performs delivery and measures imbalance for everyone, and **legal unbundling** compelling incumbents to grant third-party access. Absent a regulator, you must manufacture both privately: an independent measurement/settlement layer, and commercial agreements that substitute for mandated access.

---

## 3. EU ETS — a synthetic commodity created by law

**The unit.** One EUA = the right to emit **1 tonne CO₂-equivalent**. Dematerialised; **title is defined as existence in a Union Registry account**. Each allowance carries a unique identification code by origin and issuance period, but the regulation deliberately makes allowances **fungible so that stolen units cannot be traced by serial number and disrupt the market** — an explicit choice of market integrity over traceability. ([EU ETS Handbook](https://climate.ec.europa.eu/system/files/2017-03/ets_handbook_en.pdf), [Union Registry](https://climate.ec.europa.eu/eu-action/carbon-markets/eu-emissions-trading-system-eu-ets/union-registry_en), [Registry Regulation](https://www.emissions-euets.com/registry-regulation))

**Bootstrapping — four moves, all of which have private-sector analogues.**
1. **Manufacture compulsory demand**: a surrender obligation by 31 March each year plus a **€100/tCO₂ penalty** (inflation-indexed from 2013) that is *cumulative* with still owing the allowances.
2. **Give away the initial stock**: >90% free allocation in Phase I via national allocation plans and grandfathering. This instantly created both natural longs and natural shorts and handed every covered installation a position it had to manage. **Free distribution of the initial inventory is the fastest known way to create two-sided flow.**
3. **Build MRV before the market**: monitoring plans, annual reports, independent verification. Phase I (2005–07) was explicitly "used to test price formation... and to establish the necessary infrastructure for monitoring, reporting and verification."
4. **Let a derivatives venue form on top**: the **European Climate Exchange** captured **over 80% of exchange-traded EU volume**, with 100+ members (Barclays, BP, Goldman, Shell), clearing moving from LCH.Clearnet to ICE Clear Europe after ICE Futures Europe bought ECX in 2008; ICE acquired parent Climate Exchange Plc in April 2010. ([ECX](https://en.wikipedia.org/wiki/European_Climate_Exchange))

**Volumes/prices.** 2005: 362 Mt traded, €7.2bn. Price €19→€30 by April 2006, then **−54% in one week (€29.20→€13.35)** when verified emissions came in below allocation, collapsing to €0.10–1.20 in 2007 because **banking into Phase II was prohibited**. €2.81 record low Jan 2013; ~€57 July 2021; ~€70 in 2023 after the Market Stability Reserve (Decision 2015/1814, tightened 2018). ([EU ETS](https://en.wikipedia.org/wiki/European_Union_Emissions_Trading_System))

**Failure modes to copy defences from.** Over-allocation destroyed the price; no banking made it terminal. Registry thefts and VAT carousel fraud forced: **Trusted Account Lists**, **26-hour minimum transfer delay to non-trusted accounts**, two-factor auth, out-of-band confirmation, four-eyes authorisation, account freezing, and permanent Europol read-only access.

**Transferable lesson.** A synthetic commodity needs (i) an authority that creates compulsory demand, (ii) a verification layer for the underlying, (iii) a registry that *defines* title, (iv) supply that actually binds, (v) intertemporal banking so the unit holds value across periods. For AI tokens there is no regulator — so the compulsory-demand role must be played by anchor buyers contracting into the standard, and the exchange itself must build the MRV.

---

## 4. Telecom minutes — Arbinet: the closest analogue, and it lost

**Design (genuinely excellent).** Members posted anonymous buy/sell orders with price *and quality* parameters. Matching ran **every four hours**, producing individualised routing tables prioritised by quality then price. **Arbinet independently measured route quality for every seller** and updated ratings continuously — this is how it made a non-fungible good tradeable, by converting "quality" from a seller claim into an exchange-measured, contract-relevant attribute. Traffic arriving at the Service Control Point was auto-routed to the matched seller and **cascaded to the next qualifying seller on failure**. ([Arbinet 10-K, FY2006](https://www.sec.gov/Archives/edgar/data/1136655/000119312507055855/d10k.htm))

**Clearing.** Full CCP: single net invoice or payment per member; Arbinet **paid sellers before collecting from buyers**, absorbing the credit risk. ~88% of 2006 trading revenue was credit-covered — third-party credit agreements with GMAC Commercial Finance and Silicon Valley Bank (43%), plus netting, prepayments, cash collateral, and a **"CreditWatch" system re-checking member credit lines every four hours**.

**Take rate.** Multi-layered rather than a single percentage: minimum monthly capacity-based access fees with usage minimums; incremental per-minute/per-megabyte charges above minimums; **a credit-risk-management fee set as a fixed percentage of gross sales, paid by sellers**; membership fees; premium routing services. On AssuredAxcess, Arbinet earned "the spread between this fixed rate and the ask price from the seller" — i.e., it also acted as principal. (Blended take rate not disclosed.)

**Volumes and the tell.** 10.5bn minutes / 360 members (2004) → 11.9bn / 399 (2005) → **12.6bn / 693 (2006)**. Member count grew **+74%** while minutes grew **+6%**. Net income $7.7m (2004), $9.7m (2005), **−$0.4m (2006)**; cumulative deficit ~$90m at YE2006. IPO 16 Dec 2004 at $17.50, closed $29.50 (biggest first-day 2004 gain), ~$7 by 2006. Acquired by Primus in 2010 for **$28m in stock**, Arbinet holders taking 23% of the combined company; CEO cited "pricing pressures and increased competition." ([Dirty Bubble](https://www.dirtybubblemedia.com/p/a-pattern-of-deception-part-1-arbinet), [merger release](https://www.sec.gov/Archives/edgar/data/1136655/000114420410059223/v202001_ex99-1.htm), [Fierce](https://www.fierce-network.com/telecom/primus-acquires-arbinet-for-28-million-stock-sells-european-holdings))

**Why it failed — five mechanisms, all of which threaten an AI-token exchange.**
1. **The exchange taught members to disintermediate it.** Its own risk factors said carriers might conclude the venue would "cannibalize the greater profit-generating potential of their existing business." Discovery on the exchange → bilateral contract off it.
2. **Adverse selection in liquidity.** Tier-1 incumbents stayed out to protect margin, so the exchange became the venue of last resort.
3. **Per-unit fee on a deflating commodity.** Per-minute pricing fell structurally; a per-minute take rate falls with it, against a **"predominantly fixed cost structure."**
4. **Enrollment friction**: "up to 12 months or even longer," against "the strength of pre-existing one-to-one relationships" and "an aversion to new methods for buying and selling."
5. **The grey market undercut the legitimate one.** Grey routes exploit the gap between international settlement rates (**$0.10–$2/minute**) and domestic tariffs, via SIM boxes, leaky PBX, and **re-origination/refiling** that rewrites CLI in SS7 so an international call bills as domestic. ([International routes](https://en.wikipedia.org/wiki/International_telecommunications_routes))

**The grey-route lesson, stated for your case.** Grey token relays are SIM boxes. **A compliant exchange can never win on price against a party not paying the compliance and quality cost.** You must sell something the grey market structurally cannot: enforceable recourse for non-delivery, auditable provenance for enterprise procurement, and legal defensibility.

---

## 5. Bandwidth/transit vs. IPv4 — the sharpest contrast in the set

**Bandwidth spot markets: never formed.** After Enron's collapse the whole category died — RateXchange abandoned bandwidth trading, Williams/Dynegy/El Paso scaled back, Reliant shuttered, Global Crossing (the most aggressive carrier-trader) went bankrupt Feb 2002. Reasons detailed in §10.

**IPv4 transfers: a genuinely successful secondary market in a scarce digital asset.** Why it worked where bandwidth didn't: an IPv4 block is a **registry-defined right**, not a service. Perfectly fungible, zero marginal delivery cost, no ongoing relationship with the issuer, permanent, and **the governing bodies chose to legitimize transfers rather than fight them.**

**Governance (ARIN).** Three transfer types: **8.2** M&A (honoured even if combined holdings exceed policy justification), **8.3** specified-recipient transfers within region, **8.4** inter-RIR. Needs justification: show **50% of requested space used within 24 months** and **50% of prior allocations efficiently used**; or, at 80% utilisation, receive up to your current holdings (max /16) once per six months. Source orgs cannot have received an allocation in the prior 12 months; transferors are barred from the waitlist for **36 months**. Signed RSA required; **transfer completes within two business days** of fees and agreements; Whois updated. ARIN runs a **Qualified Facilitator (broker) programme**, and charges a **flat administrative processing fee — not a percentage**. ([ARIN transfers](https://www.arin.net/resources/registry/transfers/))

**Market data (2024).** 752 transactions, 1.82m addresses, ~$60.6m, weighted average **$33.09/IP (−12.2% YoY)**, median $32, range $26–$50.12. Average deal size fell from 128,856 IPs (2023) to 80,622 (2024). By RIR: RIPE $32.34 (41.2% of volume, 310 deals), ARIN $35.29 (35.1%, 264), APNIC $31.28 (21.4%, 161), LACNIC $29.91 (2.3%, 17). **/24 blocks were 38.3% of deals at $38–50/IP vs /16 at $26–32** — a 40–60% spread because /24 is the minimum globally routable prefix. Price history: $7–12 (2011) → $55+ (2021–22) → ~$33 (2024) after AWS began charging for public IPv4 in early 2024. **Buy-vs-lease breakeven ≈ 56.5 months; leasing yields ~21.2%/yr to holders.** ([IPv4 market report 2024](https://ipv4center.com/blog/ipv4-market-report-2024))

**The governance lesson that matters most to you.** Registry policy liberality determines where liquidity migrates. RIPE — **24-month hold, no needs test** — absorbed **+6.8m addresses in 2025**. LACNIC, which bans leasing and imposes cooling-off, saw its **steepest-ever outflow (−3m)**. AFRINIC, which permits no inter-RIR transfers, is "effectively isolated." ([IPXO](https://www.ipxo.com/blog/rir-ipv4-policies-market-trends/)) Translated: **whichever inference provider makes its commitments transferable will attract the commitment demand.** That is your single strongest pitch to a provider.

---

## 6. Baltic Exchange and Forward Freight Agreements — how to build a credible index

**Bootstrapping.** Institutional trust accumulated over 280 years: a 1744 coffee house → incorporated 1900 → **first daily freight index January 1985 (BFI)** → **BDI from 1 November 1999**. ~650 member companies representing most of world shipping. Acquired by **Singapore Exchange in 2016**; the Baltic is an **FCA-authorised benchmark administrator**. ([Baltic Exchange](https://en.wikipedia.org/wiki/Baltic_Exchange), [BDI](https://en.wikipedia.org/wiki/Baltic_Dry_Index), [Baltic FFA page](https://www.balticexchange.com/en/FFAS.html))

**Index compilation — copy this exactly.** Every working day a panel of **~42 international shipbrokers** submits assessments of current freight cost on defined benchmark routes. BDI covers **20 routes**: Capesize 5, Panamax 5, Supramax 10, weighted **40/30/30** with a 0.1 multiplier. The panel members are brokers — participants in the physical market but **not the counterparties to the derivative**, and the administrator is separate from the traders. **The Baltic monetises data subscriptions and licensing, not transaction flow.** That is why it survived while the exchanges built on it changed hands repeatedly.

**Contract.** FFAs are cash-settled forwards on a route, settled **Asian-style against the arithmetic average of the underlying spot Baltic index over the settlement month** — averaging is the anti-manipulation device. Traded OTC principal-to-principal, voice-brokered, then **given up for clearing** to CME, EEX, ICE or SGX. Clearing "effectively eliminat[es] counterparty risk." 2021 volumes: **dry FFAs 2,524,271 lots (+61% YoY)**; tanker 553,535 lots (−16%). ([FFA](https://en.wikipedia.org/wiki/Forward_freight_agreement))

**The basis-risk lesson.** *(Flagged: I could not verify this in-session and state it as design logic, not sourced fact.)* The earlier exchange-traded **BIFFEX** contract, written on a *composite* index, is widely reported to have died (delisted ~2002) because a composite is a poor hedge for any individual route — while **route-specific FFAs thrived**. This is the same point CFTC Appendix C makes about representativeness. **A single "AI compute index" will fail the way a composite freight index failed.** Decompose to the level at which people actually carry exposure.

---

## 7. Gift card resale — why it failed as a *venture* business

**Structure.** These are **market makers, not exchanges** — they buy inventory and earn a spread. Two regulatory features make it possible: long expiration windows, and real-time balance checking. ([Bits about Money](https://www.bitsaboutmoney.com/archive/gift-card-marketplaces/))

**Raise specifically.** Grew out of CouponTrade (2010), launched 2013 by George Bousis; **$18m from Bessemer (2013)**, **$56m from NEA (2015)**; ~**$1bn valuation (2016, per NYT)**; **12% cut of every sale**; acquired Tastebud Technologies (2015) and **Slide**, a gift-card wallet (June 2016); Jay Klauminzer replaced Bousis as CEO in late 2018. ([Wikipedia](https://en.wikipedia.org/wiki/Raise.com)) *Verification gap: I could not source the 2019 layoffs/restructuring in this session.* What I did verify today: **raise.com still runs a consumer sell-your-gift-card flow** but is positioned primarily as discounted-digital-gift-card-purchase with cashback, and **cardpool.com no longer resolves in DNS** — consistent with the Blackhawk-owned competitor being wound down.

**The five structural killers.**
1. **The spread is capped by a visible substitute.** The buyer's alternative is paying face value, so total available spread equals the discount the merchant already leaves on the table. There is no pricing power above that ceiling, ever.
2. **Supply-constrained, and adversarially selected.** McKenzie: the market is "acutely supply constrained" — "there will always be a buyer for a dollar sold at 95 cents," but issuers actively suppress supply. Legitimate supply comes from teachers with holiday tips, doormen, bodega owners, pawn shops. The most *available* supply is the most likely to be stolen.
3. **Fraud is the core cost, and it is structural, not fixable.** A gift card number is a quasi-bearer credential **the original holder still knows** — post-sale draining plus chargebacks are a per-transaction loss scaling linearly with GMV against a thin margin. "Fraud management is one of the largest technical and operational concerns."
4. **Permanent issuer hostility.** "Your opportunity is my margin!" Breakage and full-price redemption are the issuer's profit; the secondary market attacks both.
5. **Aggregators compressed margin to basis points** by inserting themselves in the purchase funnel.

**Direct mapping.** A "token credit" that is merely a bearer credential on someone else's platform inherits *every one of these*: unverifiable provenance, chargeback exposure, a hostile issuer, and a spread capped by list price. **Do not build the gift-card version of a token exchange.**

---

## 8. Airline miles — the case where no legitimate exchange can ever exist

**Enforcement.** Account shutdown; **confiscation of the entire balance**; **cancellation of issued award tickets, potentially days before travel**; increasingly sophisticated audit teams that "easily detect suspicious redemption patterns." Airlines have also litigated (e.g. American Airlines and The Points Guy suing each other; class actions over AAdvantage account terminations). Selling/buying miles violates programme terms though it is not itself illegal. ([Mileage Spot](https://www.mileagespot.com/blog/airline-mileage-brokers-explained/), [ClassAction.org](https://www.classaction.org/aadvantage-american-airlines-account-lawsuit), [View from the Wing](https://viewfromthewing.com/american-airlines-and-the-points-guy-are-suing-each-other/))

**Why no legitimate exchange has ever emerged — the decisive structural feature.** The issuer holds **unilateral, costless, in-flight revocation at the point of consumption.** A ticket at the gate is a bearer instrument; an award booking is not — it can be voided the day before departure. **A buyer therefore cannot obtain title, only a revocable expectation.** No amount of platform trust can manufacture title the issuer refuses to grant.

Reinforced by three more: miles are a **price-discrimination instrument** (a market price would reveal the true unit cost and collapse the discrimination); **breakage is revenue**; and the real product is the **co-brand card sale to banks**, whose value depends on the currency being captive.

**Mapping to AI tokens — read this twice.** A provider can revoke an API key mid-request. That is the miles situation, not the tickets situation. Your exchange must therefore either (a) obtain contractual, irrevocable transferability from providers, or (b) **make the traded object a cash-settled financial claim that never requires anything to transfer.** Option (b) is the safer default and is exactly what AWS permits (prepaid balance) and what FFAs do (index settlement).

---

## 9. Ticket resale — the canonical grey-to-legitimate transition

**Legal groundwork.** A 1927 Supreme Court decision struck down New York's markup cap. States progressively abandoned anti-scalping laws; NY repealed strict limits in 2007; **48 states permitted resale at any price by 2025**. ([Grokipedia: Ticket resale](https://grokipedia.com/page/Ticket_resale))

**Bootstrapping.** StubHub incorporated March 2000 (Baker/Fluhr, Stanford GSB), $600k seed by August 2000. Supply came from a class with **structurally stranded inventory: season-ticket holders**. First team partnership 2001 (Seattle Mariners). Cash-flow positive 2005 on ~$200m GMV / ~$50m revenue; $400m / $100m by 2006; **sold to eBay 2007 for $310m**; ~$5bn GMV and 30 team partnerships by 2008. ([StubHub](https://en.wikipedia.org/wiki/StubHub))

**Take rate.** **10% buyer + 15% seller ≈ 25% combined** (Viagogo: 15% buyer / 10% seller). Sustained because the platform absorbs settlement risk on a high-value, low-frequency purchase. Gross margins ~80%; operating margins low single digits after tech and litigation.

**Trust, solved unilaterally.** The FanProtect guarantee — delivery by event time, refunds for late/invalid tickets — was the key move. **StubHub underwrote the trust problem itself rather than asking the issuer for permission.** That converted resale from "unregulated street sales" into a professionally managed market. Legislation alone never could.

**Issuer response arc.** Hostile first: Ticketmaster sued in 2007; the Patriots sued in 2006 (and obtained a court order for 13,000 usernames, settled 2009); the Yankees revoked season tickets of StubHub resellers and sued in 2013. Then co-opetition: **MLB made StubHub its official reseller in 2007** (renewed 2012 with a $6 price floor and all-in pricing). Then compete-and-capture: Ticketmaster built **TM+/Ticketmaster Resale**, **Verified Fan**, paperless/non-transferable tickets, and **dynamic pricing to capture the resale premium at the primary** (MLB teams reported revenue up to +6.9%).

**Legislation as a moat.** The **BOTS Act** (signed 14 Dec 2016; introduced Feb 2015 by Tonko and Blackburn) bans automated circumvention of purchase limits; FTC enforcement at ~$16,000 per violation; CBO estimated enforcement under $500k/yr. Catalysed by Ticketmaster's suit over bots taking **~40% of Hamilton tickets**. ([BOTS Act](https://en.wikipedia.org/wiki/Better_Online_Tickets_Sales_Act)) The mechanism is the point: **the primary issuer and the legitimate secondary jointly criminalised the illegitimate secondary** — which raised compliance barriers and locked in the incumbents on both sides.
