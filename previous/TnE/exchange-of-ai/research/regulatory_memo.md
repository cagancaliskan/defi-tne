I have enough to write the memo. Here it is.

---

# REGULATORY EXPOSURE MEMO — AI COMPUTE CREDIT MARKETPLACE
**Subject:** dit.ai — spot marketplace (and possible forwards) in prepaid AI compute credits
**Structure assumed:** Turkish opco first → Delaware holdco → global customers
**Date of research:** 26 August 2026
**Status:** Research memo, not legal advice. Several conclusions rest on unsettled or actively-moving law. Flagged throughout.

---

## 0. THE FIVE THINGS THAT ACTUALLY MATTER

Before the question-by-question detail, these dominate everything else:

1. **The regulatory question is not "are compute credits a security/commodity." It is "who holds the money, and for how long."** Across all three jurisdictions, the licensing triggers that bite a startup at your stage are payments/money-transmission triggers, not securities triggers. Get the fund flow right and 80% of the exposure disappears.

2. **Do not tokenise.** Both Turkish Law 7518 and EU MiCA define their perimeter by *distributed ledger technology or similar technology*. A plain database credit is outside both regimes. Putting the same credit on a chain pulls you inside a licensing regime with criminal penalties in Turkey (3–5 years' imprisonment). The economics of tokenisation do not come close to justifying this.

3. **The CFTC opened a formal proceeding on exactly your asset class one week ago.** Release 9286-26 (19 Aug 2026), published at 91 FR 54259 (21 Aug 2026), Docket CFTC-2026-1850, RIN 3038-AF77. **Comments close 20 October 2026.** CME/NYMEX lists Silicon Data H100 and B200 Rental Index futures on 5 October 2026. This is a live rulemaking window on your market — a strategic opportunity, and a warning that the "nobody regulates compute" era ends within ~12 months.

4. **Turkey's FX rules are a product constraint, not just a compliance item.** Turkish-resident-to-Turkish-resident service contracts must be denominated in TRY. A single USD-denominated global orderbook cannot lawfully clear a TR↔TR trade without fitting an exception.

5. **Delaware incorporation creates a specific escheatment tail-risk** on unredeemed credits that Turkish incorporation does not. Under the *Texas v. New Jersey* priority rules, unclaimed property with no recorded owner address escheats to the **state of incorporation** — Delaware, the most aggressive unclaimed-property state in the US. This is a direct, quantifiable cost of the holdco move that is usually missed.

---

# PART I — TURKEY

## Q1. SPK — when does a marketplace become a regulated capital-markets venue?

### The definitional perimeter

Law 6362, Art. 3/1(ş) defines **"sermaye piyasası aracı"** as:

> "Menkul kıymetler ve türev araçlar ile yatırım sözleşmeleri de dâhil olmak üzere Kurulca bu kapsamda olduğu belirlenen diğer sermaye piyasası araçlarını"

Three limbs: **securities**, **derivatives**, **investment contracts**, plus anything else the SPK designates.
Source: [Law 6362 consolidated text (MKK)](https://www.mkk.com.tr/sites/default/files/2021-12/gu%CC%88ncel%20SPKn.pdf) · [mevzuat.gov.tr](https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=6362&MevzuatTur=1&MevzuatTertip=5)

**Spot prepaid compute credits: almost certainly NOT a sermaye piyasası aracı.**
- Not a *menkul kıymet* — Art. 3/1(o) is an enumerated list (shares, share-like instruments, debt instruments, securitised assets). A prepaid service entitlement fits none.
- Not a *türev araç* — a spot credit has no derivative payoff.
- **The live risk is "yatırım sözleşmesi" (investment contract).** This is Turkey's under-litigated Howey-analogue, in the statute since 2012. I found **no SPK precedent applying it to prepaid service credits**, which cuts both ways: no adverse authority, but also no safe harbour. **The trigger is marketing.** Sell "buy compute at today's price and consume it" → commercial contract. Sell "compute prices are rising, buy now and resell at a profit" → you have manufactured the investment-contract argument yourself. This is a marketing-copy control, and it is cheap.

**Forwards/futures on compute credits: very likely YES, a türev araç.**
SPK Communiqué III-37.1 Art. 3(ö) defines derivatives by reference to underlyings including:

> "...bir kıymetli maden veya kıymetli taş fiyatına... **bir mal fiyatına**... istatistiklere... **enerji fiyatları ve iklim değişkenleri gibi ölçüm değerleri**..."

Source: [Communiqué III-37.1](https://www.vergiburosu.com/sermaye-piyasasi-kurulu/yatirim-hizmetleri-ve-faaliyetleri-ile-yan-hizmetlere-iliskin-esaslar-hakkinda-teblig-iii-37-1)

The "bir mal fiyatına" and "energy prices and climate variables"-style *measurement values* language is deliberately open-textured. **A cash-settled contract referencing a GPU-hour price index falls squarely inside it.** Do not offer forwards or futures from a Turkish entity.

### The venue question

Two separate authorisation triggers:

**(a) Operating a multilateral trading system is an investment service.** III-37.1 Art. 4(g) lists *"Çok taraflı alım satım sistemlerinin... işletilmesi."* Law 6362 Art. 39: *"Yatırım hizmetlerinin ve faaliyetlerinin düzenli uğraşı, ticari veya mesleki faaliyet olarak icra edilebilmesi için Kuruldan izin alınması zorunludur."* **Critically, this trigger only bites if what you are matching is a *sermaye piyasası aracı*.** Matching orders in non-financial goods is not an investment service. This is why the Q1 definitional answer is load-bearing.

**(b) Establishing an exchange requires state-level permission.** Regulation on Establishment, Operation and Supervision of Exchanges and Market Operators, Art. 5: *"Borsaların ve piyasa işleticilerinin kuruluşuna Kurulun uygun görüşü üzerine Bakanlar Kurulu tarafından izin verilir"* (now the Presidency post-2018). Art. 11 requires a separate operating licence within one year.
Source: [Borsalar ve Piyasa İşleticileri Yönetmeliği](https://www.alomaliye.com/2013/07/19/borsalar-ve-piyasa-isleticilerinin-kurulus-faaliyet-calisma-ve-denetim-esaslari-hakkinda-yonetmelik/)

**Penalties for unauthorised activity:** Law 6362 Art. 109 — imprisonment 2–5 years plus judicial fine of 5,000–10,000 days. Art. 99 gives the SPK power to halt activity, void transactions and claw back assets. Source: [SPK — İzinsiz Sermaye Piyasası Faaliyetleri](https://spk.gov.tr/yatirimcilar/izinsiz-sermaye-piyasasi-faaliyetleri)

> **Uncertainty flag:** I could not retrieve the verbatim text of Arts. 65–67 (several sources were robots-blocked or truncated); I reconstructed the permission architecture from the implementing Regulation, which cites Arts. 65 and 67–73 as its legal basis. Have Turkish counsel confirm the exact Art. 67 scope of *"teşkilatlanmış diğer pazar yerleri"* — that is the provision most likely to be stretched to cover a novel organised marketplace.

**Bottom line Q1:** A spot marketplace in non-tokenised, consumption-marketed compute credits sits outside SPK's perimeter on the better view. Adding forwards/futures, or marketing credits as an appreciating investment, moves you inside it. The gap between those two states is entirely within your control.

---

## Q2. MASAK — AML/KYC

**Legal basis:** Law 5549 ([text](https://www.mevzuat.gov.tr/MevzuatMetin/1.5.5549.pdf)) + the Tedbirler Yönetmeliği. Obliged-party status ("yükümlü") is set by Art. 4 of the Regulation, expandable by Presidential Decision.

**The key 2024 development — and it points directly at you:**

Presidential Decision No. 9305, **25 December 2024**, Official Gazette No. 32763, added **medium, large and very-large-scale e-commerce intermediary service providers (marketplaces)** to the obliged-party list, limited to transactions conducted through marketplace merchants:

> "orta, büyük veya çok büyük ölçekli elektronik ticaret aracı hizmet sağlayıcıları (pazaryerleri) MASAK... mevzuatı çerçevesinde 'yükümlü' sayılanlar kapsamına dâhil edilmiştir"

Compliance-officer appointment deadline was 25 March 2025 (three months). The officer cannot be a qualified shareholder or manager.
Source: [GSG Hukuk bulletin](https://www.gsghukuk.com/tr/bultenler-yayinlar/duyurular/masak-mevzuatinda-elektronik-ticaret-hizmet-aracilari-ve-kripto-varlik-hizmet-saglayicilari-hakkinda-yapilan-degisiklikler.html)

**What triggers registration for you — three independent routes:**

| Route | Trigger | Your status |
|---|---|---|
| ETAHS scale | Reach "orta ölçekli" (net transaction volume > TRY 10bn) | Not near-term |
| Payment services | Become a licensed PSP/EMI | Only if you licence |
| Crypto asset service provider | Tokenise | Avoid entirely |

**Practical answer:** at seed/Series A volumes, dit.ai is **not** a MASAK obliged party by any of these routes. But (i) your *banking partners* are obliged parties and will push their KYC onto you contractually, (ii) the moment you cross into payments or crypto you become one directly, and (iii) the ETAHS route means growth alone eventually triggers it. **Build KYC/sanctions screening now anyway** — you cannot retrofit it onto a live seller base, and export-control screening on compute buyers is a separate and arguably larger problem (see "What needs a real lawyer").

---

## Q3. Payment services and e-money — THE CENTRAL QUESTION

### First correction: it is not BDDK

Supervision of payment institutions and e-money institutions transferred from **BDDK to the Central Bank (TCMB)** under Law No. 7192 (November 2019). Do not file with, or design around, BDDK.
Source: [Library of Congress — Turkey: New Law Transfers Oversight of Payment System Providers to Central Bank](https://www.loc.gov/item/global-legal-monitor/2019-12-09/turkey-new-law-transfers-oversight-of-payment-system-providers-to-central-bank/)

### Does holding seller funds constitute a payment service?

**Default answer: yes.** The TCMB's own guidance is blunt:

> "Bankamız ve yukarıda sayılan ödeme hizmeti sağlayıcıları dışındaki kişilerin ödeme hizmeti sunması yasaktır."

Source: [TCMB — Ödemeler Alanında Sunulan İş Modellerine İlişkin Rehber](https://tcmb.gov.tr/wps/wcm/connect/5b814310-a57b-4e64-82fe-76e520d0e0b1/%C3%96demeler+Alan%C4%B1nda+Sunulan+%C4%B0%C5%9F+Modellerine+%C4%B0li%C5%9Fkin+Rehber.pdf?MOD=AJPERES)

Payment services are listed at Art. 4(1)(a)–(ğ) of the Payment Services Regulation ([TCMB text](https://www.tcmb.gov.tr/wps/wcm/connect/25571f4f-72ac-4f4b-ab59-2d683fcbc271/%C3%96deme+Hizmetleri+ve+Elektronik+Para+%C4%B0hrac%C4%B1+ile+%C3%96deme+Hizmeti+Sa%C4%9Flay%C4%B1c%C4%B1lar%C4%B1+Hakk%C4%B1nda+Y%C3%B6netmelik.pdf?MOD=AJPERES)) and include fund transfers and money remittance. Collecting from buyers and settling to sellers is textbook.

### The "ticari temsilci" exemption

Law 6493 Art. 12(2) excludes:

> "Ödeme işleminin, gönderen ya da alıcı namına mal veya hizmet pazarlığına ya da alım satımına yetkili olan **ticari temsilci** aracılığıyla yapılması"

**Where a marketplace falls.** The TCMB guidance draws the line as principal-vs-independent-intermediary:

- **Inside** if you are genuinely appointed as *ticari temsilci* of the seller, acting in the seller's name and account, with authority to negotiate or conclude the sale.
- **Outside** if you operate as an independent intermediary matching two counterparties.

**Three reasons to be pessimistic about relying on this in Turkey:**

1. ***"Ticari temsilci" is a defined Turkish Commercial Code / TBK concept**, not a generic contractual "agent." It implies a commercial representative with a scope of authority that is registrable. Papering a US-style "agent of payee" clause into Turkish seller terms does **not** automatically make you a *ticari temsilci*.
2. **Acting for both sides.** The statute reads "gönderen **ya da** alıcı" — sender *or* recipient. A two-sided marketplace that is agent for buyer *and* seller is the classic disqualifying fact pattern (and is expressly disqualifying under the PSD2 analogue). If you use this exemption, be agent for **sellers only**.
3. **The TCMB guidance contains a directly adverse principle for escrow:** *"Kuruluşun, mal veya hizmet tutarını tahsil edilmediği sürece alıcıya ödeme yapamayacağı veya yapılacak ödemeler için garanti veremeyeceği."* Escrow and settlement guarantees are exactly what a trading venue wants to offer, and exactly what draws regulatory attention.

There is also a **notification practice to TCMB** for parties relying on the commercial-agent and limited-network exemptions. I was unable to retrieve the precise notification article, threshold and deadline (source blocked). **Verify with Turkish counsel — do not assume the exemption is self-executing and silent.**

### Is a compute credit "electronic money"?

**This is the single most important design test in the memo.** Regulation Art. 3(1)(i):

> "Elektronik para: ...elektronik olarak saklanan, Kanunda tanımlanan ödeme işlemlerini gerçekleştirmek için kullanılan ve **elektronik para ihraç eden kuruluş dışındaki gerçek ve tüzel kişiler tarafından da ödeme aracı olarak kabul edilen** parasal değeri"

The operative clause: accepted as a means of payment **by persons other than the issuer**.

| Design | E-money? |
|---|---|
| Credits redeemable **only against dit.ai's own service** | **No** — closed loop, outside the regime |
| Credits redeemable **across many independent third-party GPU sellers** | **Very likely yes** — you have issued a general-purpose payment instrument |

A marketplace whose whole value proposition is "one credit, many providers" is walking straight into the e-money definition. **Mitigation:** make the credit an *entitlement to a specific seller's capacity* (a transferable service contract), not a general-purpose scrip spendable anywhere on the platform. The unit of account can still be standardised (H100-hour) without the credit being fungible currency across sellers. **This distinction is worth designing around from day one; it is nearly impossible to unwind later.**

Related: limited-network exemption at Regulation Art. 5(7) — prepaid instruments usable *"sadece belirli bir mağaza veya mağaza ağından yapılacak alışverişlerde."* Narrow; a growing multi-seller marketplace will outgrow it.

### Capital requirements (effective 30 June 2025)

| Institution | Minimum equity |
|---|---|
| Payment institution — bill-payment intermediation only | **TRY 15,000,000** |
| Payment institution — other | **TRY 30,000,000** |
| **Electronic money institution** | **TRY 80,000,000** |

CBRT Communiqué published 30 January 2025. Source: [Paksoy](https://paksoy.av.tr/en/2025/02/minimum-equity-amounts-for-payment-services-and-electronic-money-institutions-have-been-reassessed/) · [Turkish Law Blog](https://turkishlawblog.com/insights/detail/minimum-equity-requirements-for-payment-and-electronic-money-institutions-increased)

These are **minimum equity, not paid-in capital you can spend** — they must be maintained. These figures are revised periodically; confirm current amounts.

**Recommended Turkish structure:** do not touch the money. Use a licensed Turkish PSP/EMI as the collecting party, with dit.ai contracted as a technical/marketplace service provider earning a commission invoiced separately. This is the same conclusion as the US analysis and it generalises.

---

## Q4. E-commerce law 6563 and the 2022 amendments (Law 7416)

**Applicable? Yes.** Law 6563 covers *"mal veya hizmet"* — services and digital goods are in scope. Operating a platform where third parties contract makes you an **elektronik ticaret aracı hizmet sağlayıcı (ETAHS)**.

**ETBİS registration** is required of ETAHS and ETHS generally — this is **not** volume-tiered and applies to you now.

**Tiered obligations** (Regulation published 29 Dec 2022, OG 32058; in force 1 Jan 2023, phased to 1 Jan 2024):

| Tier | Threshold | Principal obligations |
|---|---|---|
| **Orta ölçekli** | Net transaction volume > **TRY 10bn** | Baseline 6563 duties: disclosure, order handling, unfair-practice prohibitions, IP takedown procedure, internal complaints system |
| **Büyük ölçekli** | > **TRY 30bn** AND > **100,000** transactions (ex-cancellations/returns) | + data-use restrictions (seller data usable only for intermediation), **payment to sellers within 5 business days**, mandated brokerage-agreement content |
| **Çok büyük ölçekli** | > **TRY 60bn** AND > **100,000** transactions | + advertising budget caps (2% of first TRY 30bn, 0.3% above), discount budget caps, prohibition on operating financial services alongside the marketplace, prohibition on accepting affiliated e-money, logistics restrictions |

Sources: [mbkaya.com — ETK 6563](https://mbkaya.com/yeni-etk-elektronik-ticaret-kanunu-6563/) · [CBC Law](https://www.cbclaw.com.tr/en/etahs-eths-hakkinda-yonetmelik-yayimlandi) · [Law 6563 text](https://mevzuat.gov.tr/MevzuatMetin/1.5.6563.pdf)

**E-commerce licence:** required for large/very-large ETAHS (>TRY 10bn + 100k transactions per the licensing provision), applied for each March via ETBİS, decided within 15 days. Fee is progressive on excess volume — starting at 0.3% of the excess over TRY 10bn and escalating steeply in higher bands.

> **Uncertainty flag:** my sources disagree slightly on whether the *orta ölçekli* tier carries a transaction-count condition, and on the exact licence-threshold interaction. These thresholds are also subject to annual revaluation. Get current figures from counsel.

**Practical:** TRY 10bn is roughly USD 250m+ of GMV. Irrelevant to you for years. **What is relevant now:** ETBİS registration, the baseline intermediary duties, and — note this — the *çok büyük* tier's prohibition on operating financial services alongside the marketplace. That is a structural landmine for any long-term plan to bolt payments or credit onto the venue in Turkey.

---

## Q5. Tax and FX

### VAT (KDV) — standard rate 20%

**The principal/agent distinction drives everything**, and it is the same fork as the payments analysis:
- **Principal** (you buy credits and resell): you are making a supply. KDV on the **full consideration** for Turkish customers.
- **Agent/intermediary**: KDV on your **commission only**.

Aligning your tax position with your payments position (agent on both) is the coherent structure. Taking principal risk for margin while claiming agency for payments licensing is the worst of both worlds and will not survive scrutiny.

**Cross-border mechanics:**
- Foreign supplier → Turkish **VAT-registered business**: reverse charge, *sorumlu sıfatıyla* 2 No.lu KDV beyannamesi. Basis: VAT Law 3065 Arts. 1/2, 6/b, 9/1. Rate 20%. Cash-flow neutral (declared and deducted same period).
- Foreign supplier → Turkish **non-VAT-registered individual**: the non-resident must register under the special electronic-services VAT regime (3 No.lu KDV).
- **Export of services** (service rendered to and used by a customer abroad) can be VAT-exempt — this matters enormously if the Turkish entity serves global customers. Confirm the *hizmet ihracı* conditions are met (3065 Arts. 11/1-a, 12/2).

Source: [Vergi Merkezi — Yurt Dışından Hizmet Alımı: KDV ve Stopaj](https://vergimerkezi.com.tr/yurt-disindan-hizmet-alimi-kdv-stopaj-guncel/)

### Digital Services Tax (Law 7194)

| Period | Rate |
|---|---|
| 2020 – 2025 | 7.5% |
| **From 1 Jan 2026** | **5%** |
| From 1 Jan 2027 | 2.5% |

Reduced by Presidential Decree No. 10767, published 25 December 2025.
Source: [VATabout](https://vatabout.com/turkey-lowers-digital-services-tax-2026) · [vatcalc](https://www.vatcalc.com/turkey/turkey-7-5-digital-services-tax/)

**Scope explicitly includes platform-based intermediation services** — i.e. a marketplace. But liability requires exceeding **both** cumulative thresholds:
- Turkish revenue > **TRY 20 million**, AND
- Worldwide revenue > **EUR 750 million**

**You will not hit EUR 750m. DST is a non-issue** until you are a very large company. Note it applies regardless of the provider's residence, so it does not go away by moving to Delaware.

### Withholding on cross-border payments (KVK Art. 30)

| Payment type | Rate | Note |
|---|---|---|
| Pure commercial income (SaaS subscription, cloud hosting, compute purchase) | **0%** | If no Turkish permanent establishment |
| Royalty / *gayrimaddi hak* (software licence with modification or source rights) | **20%** | |
| Professional services (*serbest meslek*) | **20%** | 183-day rule; treaty relief available |
| **Digital advertising** | **15%** | Presidential Decision 476; applies regardless of residence certificate; treaties do **not** eliminate it |

Treaty relief requires a *mukimlik belgesi* (certificate of residence).

> **This is your highest-probability Turkish tax exposure.** Payments to foreign GPU providers characterised as *purchases of compute service* attract 0%. Recharacterised as a *right to use* / licence, they attract 20% — on gross, non-recoverable. Get the supplier contracts drafted to support the service characterisation, and get a written tax opinion. On thin marketplace margins, a 20% gross withholding is fatal.

### FX restrictions on TRY invoicing

**Basis:** Decree No. 32 Art. 4(g) + Communiqué 2008-32/34 Art. 8. Contracts **between Turkish residents** for sale of goods, services, employment, lease and work must be denominated and paid in **TRY**.

**Exceptions relevant to you:**
- Contracts where a counterparty is **non-resident**
- Export, transit trade, and **foreign-currency-earning services and activities**
- **Software produced abroad**, and hardware/software licensing and service contracts
- Cross-border electronic communications services
- (Since 6 March 2025, non-vehicle movable sales contracts may be in FX)

**Sanction:** administrative fine TRY 3,000–25,000, revalued annually (+43.93% for 2025), doubled for repeat violations.
Source: [Erdem & Erdem](https://www.erdem-erdem.av.tr/bilgi-bankasi/guncel-duzenlemeler-isiginda-dovizle-veya-dovize-endeksli-sozlesme-yapma-yasagi)

**Product consequence:** a USD-denominated global orderbook cannot lawfully clear a Turkish-resident-seller → Turkish-resident-buyer trade unless an exception applies. Options: (a) segregate a TRY book for domestic trades, (b) route TR↔TR flow through a non-resident entity so the counterparty is non-resident, (c) structure the trade to fit the foreign-currency-earning-services exception. **This is a genuine architectural constraint and an argument for the Delaware holdco being the contracting party earlier rather than later.**

---

## Q6. Crypto asset law 2024–2026 — does it sweep in compute credits?

**No — provided you do not use a blockchain.**

Law No. 7518 (2 July 2024) inserted into Law 6362 the definition:

> "**dağıtık defter teknolojisi veya benzer bir teknoloji** kullanılarak elektronik olarak oluşturulup saklanabilen, dijital ağlar üzerinden dağıtımı yapılan ve değer veya hak ifade edebilen gayri maddi varlıklar"

Sources: [fgtastan.com](https://fgtastan.com/wiki/kripto-varlik-kanunu/) · [Mondaq analysis](https://www.mondaq.com/turkey/fin-tech/1492978/crypto-assets-are-being-regulated-law-numbered-7518-on-amending-the-capital-markets-law-is-published) · [SPK announcement, 2 July 2024](https://spk.gov.tr/duyurular/basin-duyurulari/2024/kripto-varlik-hizmet-saglayicilara-iliskin-duyuru_02072024)

**The DLT element is a definitional gate, not a description.** A PostgreSQL row recording "Customer X holds 400 H100-hours" is not a crypto asset. The same entitlement issued as an ERC-20 is.

**What changes if you tokenise:**
- SPK authorisation required for trading, initial sale/distribution, exchange, transfer, custody, and private-key management (new Art. 35/B)
- Criminal penalty for unauthorised operation: **3–5 years' imprisonment plus judicial fine of 5,000–10,000 days** (Art. 110/A)
- Immediate MASAK obliged-party status
- Secondary regulations: Communiqués **III-35/B.1** and **III-35/B.2**, published 13 March 2025

**A tokenised compute credit would also likely be a *crypto asset*, and separately might be argued to be a *yatırım sözleşmesi*** — the statute contemplates crypto assets that carry capital-markets-instrument rights being regulated on the securities track (Art. 35/B-5). Double exposure.

**Recommendation: unambiguous. No tokens while any operating entity is Turkish.** If tokenisation is strategically essential later, do it from a jurisdiction chosen for that purpose, after the Turkish opco is a pure service/dev subsidiary.

---

# PART II — UNITED STATES

## Q7. CFTC — when does a non-financial commodity become a regulated derivative?

### The live proceeding — read this first

**CFTC Release 9286-26, 19 August 2026: "Request for Comment on the Listing of Compute Derivatives Contracts."**
- Federal Register: **91 FR 54259**, published 21 August 2026
- Docket **CFTC-2026-1850**, RIN **3038-AF77**
- **Comments due 20 October 2026**
- 23 lettered questions across four sections: cash markets (7), market oversight/manipulation (9), customer protection (5), perpetual futures (2)

Sources: [CFTC 9286-26](https://www.cftc.gov/PressRoom/PressReleases/9286-26) · [Federal Register 2026-17163](https://www.federalregister.gov/documents/2026/08/21/2026-17163/request-for-comment-on-the-listing-of-compute-derivatives-contracts)

Chairman **Michael S. Selig**: *"America cannot win the AI race without a robust derivatives market for compute... we will do the same for the commodity that will power the intelligence economy."*

**The CFTC's own characterisation of your market is directly quotable and directly relevant:**

> "Compute markets are fragmented and price formation primarily occurs in **opaque bilateral transactions**."

> "compute may not yet exhibit certain of the characteristics of commodities that typically underlie a commodity derivatives market, including **fungibility, standardization, and sufficient liquidity**."

> "certain published compute price series are constructed from posted rates that **compute capacity providers themselves administer**, with remainder of transactions executed on venues that a small number of participants operate or dominate."

> "The majority of compute derivatives initially would be **cash-settled** because of potential infrastructure-related challenges associated with delivering the underlying commodity."

**Strategic read:** the CFTC has publicly identified the *absence of a transparent, standardised spot market* as the central obstacle to compute derivatives. That is precisely the gap dit.ai proposes to fill. **A well-drafted comment letter by 20 October 2026, describing your venue's price-formation methodology and standardisation approach, is arguably the highest-leverage regulatory action available to you** — it is free, it is public, it positions you as infrastructure rather than as a target, and it may shape the eventual index/reference-price standards you would otherwise have to retrofit to.

### Market context
- **CME Group + Silicon Data**: H100 Rental Index Futures and B200 Rental Index Futures, launching **5 October 2026**, listed on and subject to the rules of **NYMEX**, pending regulatory review. ([CME press release](https://www.cmegroup.com/media-room/press-releases/2026/8/11/cme_group_and_silicondatatolaunchcomputefuturesonoctober5tounloc.html))
- **ICE + Ornn**: GPU compute futures, later in 2026 ([ICE](https://ir.theice.com/press/news-details/2026/ICE-and-Ornn-to-Launch-GPU-Compute-Futures-Contracts/default.aspx))

### The spot/derivative line

**Compute is now a "commodity" under CEA §1a(9).** The statutory definition sweeps in "all services, rights, and interests... in which contracts for future delivery are presently or in the future dealt in." Once CME lists H100 futures on 5 October 2026, that condition is satisfied by its own terms. This is not a discretionary designation.

**But being a commodity does not make a spot market regulated.** The CFTC does not register or licence plain spot markets in physical commodities. There is no DCM/SEF/FCM requirement for a cash market. Confirmed in the CFTC's own crypto spot-trading work: spot trading "is not regulated by the CFTC" for non-leveraged tangible commodity transactions. ([Willkie](https://complianceconcourse.willkie.com/articles/cftcs-spot-trading-crypto-initiative-and-request-for-comment/))

**What the CFTC *does* have over spot markets: anti-fraud and anti-manipulation.** CEA §6(c)(1) and Rule **180.1** (adopted 14 July 2011, 76 FR 41398) reach manipulative or deceptive devices "in connection with" any contract of sale of any commodity in interstate commerce. ([CFTC final rule](https://www.cftc.gov/LawRegulation/FederalRegister/FinalRules/2011-17549.html) · [Federal Register](https://www.federalregister.gov/documents/2011/07/14/2011-17549/prohibition-on-the-employment-or-attempted-employment-of-manipulative-and-deceptive-devices-and))

**This is the actual near-term CFTC exposure for a spot compute venue: not licensing, but 180.1 liability.** Once CME futures settle against an index, and if your venue's prints feed or influence that index, wash trading, spoofing, or self-dealing on your book becomes federal market manipulation. **Build trade surveillance before you need it.**

### The trap: CEA §2(c)(2)(D) retail commodity transactions

**This is where a compute marketplace can accidentally become an unregistered futures exchange.** If you offer transactions in a commodity to non-**eligible contract participants** (retail) **on a leveraged, margined, or financed basis**, the transaction is treated *as if* it were a futures contract and must be executed on a DCM (CEA §4(a)). Escape hatch: **"actual delivery" within 28 days** — §2(c)(2)(D)(ii)(III)(aa).

**Current state of "actual delivery" — genuinely unsettled:**
- **10 December 2025: the CFTC withdrew its 2020 interpretive guidance** on actual delivery for digital assets, with **nothing replacing it**. The Commission called it "likely outdated" and potentially conflicting with pending legislation. ([Benesch](https://www.beneschlaw.com/insight/regulatory-reset-cftc-pulls-back-on-guidance-for-actual-delivery-of-digital-assets/) · original guidance: [CFTC 8139-20](https://www.cftc.gov/PressRoom/PressReleases/8139-20), [85 FR, 24 June 2020](https://www.federalregister.gov/documents/2020/06/24/2020-11827/retail-commodity-transactions-involving-certain-digital-assets))
- **The governing authority is now case law**: *CFTC v. Monex Credit Co.*, **931 F.3d 966 (9th Cir. 2019)** — actual delivery requires "at least some meaningful degree of possession or control by the customer," not book-entry arrangements where the seller retains exclusive authority. ([DLA Piper](https://www.dlapiper.com/en-us/insights/publications/2023/02/understanding-monex-actual-delivery-in-metals-commodities))

**Why this matters acutely for compute credits.** *Monex* is a bad fact pattern for you: credits sitting in dit.ai's ledger, with dit.ai retaining control over redemption, look a great deal like metal sitting in a Monex-controlled depository.

**Design rules that keep you clear of §2(c)(2)(D):**
1. **No leverage. No margin. No financing. No BNPL. No "trade now, pay later."** Fully prefunded, both sides.
2. On purchase, the buyer should acquire **immediate, unilateral, exercisable control** over the underlying capacity — ideally provisioned/entitled at the seller, not merely a claim against dit.ai.
3. Avoid any lien, holdback, or clawback extending past 28 days.
4. If you must serve non-ECPs, treat the above as hard product constraints, not preferences.

### How the analogous markets handle it

| Market | Spot | Derivatives |
|---|---|---|
| **Voluntary carbon credits** | Registries (Verra, Gold Standard) are unregulated ledgers; CFTC reaches them only via §6(c)(1)/180.1 | CFTC final guidance on **listing VCC derivative contracts on DCMs**, [89 FR, 15 Oct 2024](https://www.federalregister.gov/documents/2024/10/15/2024-23105/commission-guidance-regarding-the-listing-of-voluntary-carbon-credit-derivative-contracts) — quality, additionality, permanence, delivery standards. It regulates *listings*, not registries. ([Baker Botts](https://www.bakerbotts.com/thought-leadership/publications/2024/september/cftc-approves-guidance-on-voluntary-carbon-credit-derivative-listings) · [CRS R48095](https://www.congress.gov/crs-product/R48095)) |
| **RINs** | EPA-administered under the RFS; spot RIN trading not CFTC-registered. CFTC–EPA **MOU (March 2016)** on information sharing; CFTC treats RINs as commodities for anti-fraud purposes ([EPA](https://www.epa.gov/renewable-fuel-standard/renewable-identification-numbers-rins-under-renewable-fuel-standard-program) · [CRS TE10026](https://www.congress.gov/crs-product/TE10026)) | Derivatives on DCMs |
| **Electricity capacity** | FERC-jurisdictional via RTO/ISO tariffs | CFTC granted exemptive relief for certain RTO/ISO transactions under CEA §4(c)(6) *(2013 Final Order — **I did not verify this citation in this research pass; treat as directionally correct only**)* |

**The pattern is consistent and it is your template: the ledger/registry function is unregulated; the derivative overlay is regulated; the money movement is done by licensed parties.** Verra does not hold anyone's cash. That is not an accident.

**Direct CFTC guidance on compute or data-centre capacity:** none, other than the 19 August 2026 RFC. There is no rule, no interpretation, no enforcement precedent. You are early — which is both the opportunity and the risk.

---

## Q8. Would a forward on compute capacity be an excluded forward contract?

### The statutory exclusions
- **CEA §1a(27)** excludes from "future delivery": *"any sale of any cash commodity for deferred shipment or delivery"*
- **CEA §1a(47)(B)(ii)** excludes from "swap": *"any sale of a nonfinancial commodity or security for deferred shipment or delivery, so long as the transaction is intended to be physically settled"*

### Conditions that must hold

**The Brent Interpretation**, *Statutory Interpretation Concerning Forward Transactions*, **55 FR 39188 (25 September 1990)**:
1. Binding agreement on both parties
2. One party obligated to make delivery, the other to take delivery
3. Evidence of commercial use in commerce
4. Parties with the **capacity to perform** and who **routinely make actual delivery**

**Embedded Volumetric Optionality**, **80 FR 28239 (18 May 2015)** — seven-part test, all elements required, including: optionality does not undermine the forward nature; **predominant feature is actual delivery**; optionality cannot be severed and separately marketed; **both** parties intend delivery if exercised; **both parties are commercial parties**; the optionality primarily addresses physical or regulatory factors affecting supply/demand.
Source: [Federal Register 2015-11946](https://www.federalregister.gov/documents/2015/05/18/2015-11946/forward-contracts-with-embedded-volumetric-optionality)

### Applied to compute

**Points in favour of forward treatment:**
- Reserved capacity contracts between an AI lab and a GPU cloud are self-evidently commercial, with both parties in the business
- Delivery of compute is physically meaningful — capacity is provisioned and consumed
- Compute is a "nonfinancial commodity" on any natural reading

**Points against — and they are serious:**
1. **Intent to physically settle is a factual test measured by conduct, not by contract language.** If your users routinely close out, net, or resell rather than consume, the exclusion erodes for everyone on the venue — including the parties who *did* intend delivery.
2. **The CFTC has already said physical delivery of compute is problematic**: *"infrastructure-related challenges associated with delivering the underlying commodity."* A regulator that doubts delivery is feasible is a regulator predisposed to see cash settlement.
3. **"Commercial parties" both sides.** Admit a speculator, a retail buyer, or a pure financial intermediary and the EVO test fails and the Brent factors weaken.
4. **Perishability.** Compute is non-storable — an hour of H100 time unconsumed on Tuesday is gone. One expert quoted in the CFTC coverage argues compute *"fails every measure of being a commodity"* for this reason. Non-storability makes "deferred shipment or delivery" conceptually awkward in a way it is not for oil or grain. **This is an unresolved question with no authority either way.**

**Honest assessment:** A **bilateral, commercially-negotiated, physically-settled reserved-capacity contract between two operating businesses that both intend consumption** has a strong claim to the forward exclusion. **A standardised, exchange-traded, freely-transferable, cash-settleable compute contract on a public orderbook does not** — that is a futures contract in substance, and standardisation plus transferability plus a public price are precisely the features courts and the CFTC use to distinguish futures from forwards.

**The commercial tension is unavoidable and you should name it internally:** everything that makes your venue liquid and valuable (standardisation, fungibility, easy transfer, price transparency, netting) is the same thing that dissolves the forward exclusion. **You cannot have a liquid forward market and stay outside the CEA.** The realistic paths are (a) spot only, or (b) partner with or become a DCM. Pretending there is a third path is the most likely way this company acquires an enforcement problem.

---

## Q9. SEC — could a tradeable credit be a security under Howey?

### The framework
*SEC v. W.J. Howey Co.*, 328 U.S. 293 (1946): investment of money, in a common enterprise, with a reasonable expectation of profits, derived from the entrepreneurial or managerial efforts of others.

### Current SEC posture (2026)

The SEC issued a **Commission-level interpretation on 17 March 2026** creating five categories, of which **three are outside the definition of a security**: digital commodities, digital collectibles (absent fractionalisation), and digital tools. The other two: stablecoins and digital securities.

Critically, the framework holds that **a non-security asset can be *subject to* an investment contract without the asset itself becoming a security** — and the contract can be separated once "the issuer's representations and promises have been fulfilled or abandoned."

Sources: [WilmerHale](https://www.wilmerhale.com/en/insights/client-alerts/20260324-the-secs-new-framework-for-crypto-assets-under-howey) · [Orrick](https://www.orrick.com/en/Insights/2026/04/SEC-Issues-Interpretive-Guidance-on-Crypto-Asset-Classification) · [Davis Polk via CLS Blue Sky](https://clsbluesky.law.columbia.edu/2026/04/06/davis-polk-discusses-secs-application-of-securities-laws-to-crypto/). A **joint SEC/CFTC interpretation** on crypto asset classification also issued ([Jenner & Block](https://www.jenner.com/en/news-insights/client-alerts/sec-and-cftc-issue-landmark-joint-interpretation-on-crypto-asset-classification)).

Note: this framework is expressed in *crypto* terms. A non-tokenised database credit is not obviously within its four corners at all — which is a further argument for staying off-chain.

### The best precedent, and why it cuts against you

**TurnKey Jet, Inc.**, SEC Division of Corporation Finance no-action letter, **3 April 2019** — tokenised prepaid air charter credits. This is the closest analogue in existence to a prepaid compute credit. The SEC's no-action position was expressly conditioned on:

1. Tokens **immediately usable** for their intended functionality at the time of sale
2. TKJ will **restrict transfers to TKJ wallets only**, not to external wallets
3. TKJ will sell at a **fixed price of USD 1 per token throughout the life of the program**
4. Each token represents an obligation to supply services at USD 1 per token
5. Any repurchase by TKJ **only at a discount** to face value
6. Marketing **emphasises functionality, not potential increase in market value**

Source: [Katten Corporate & Financial Weekly Digest](https://www.corporatefinancialweeklydigest.com/2019/04/articles/digital-assets-and-virtual-currencies/sec-issues-turnkey-jet-inc-no-action-letter/) · [National Law Review](https://natlawreview.com/article/sec-issues-turnkey-jet-inc-no-action-letter)

**Read conditions 2, 3 and 5 carefully. They are the opposite of a marketplace.** The SEC's comfort rested on tokens being **non-transferable** and **fixed in price**. dit.ai's entire product is free transferability at a floating market price. **You are outside the TurnKey Jet safe harbour by design.** Anyone who cites TurnKey Jet to you as comfort has not read the conditions.

### Where the line actually is for you

The good news is that the strongest Howey prong is also your strongest defence:

- **"Efforts of others"** — if credit prices move on GPU supply, model-release cycles and datacentre buildout, and dit.ai does nothing entrepreneurial to make them appreciate, the fourth prong is genuinely weak. A neutral matching venue that takes a commission is not managing an enterprise whose efforts drive returns. **This is your best argument and you should protect it** by staying out of price-making, market-making, buybacks, yield, and "we'll grow the value of your credits" messaging.
- **"Expectation of profits"** — **this is where you can lose, and it is entirely self-inflicted.** *SEC v. Munchee Inc.* (Order, Dec. 2017) is the cautionary case: an otherwise-utility token became a security substantially because of how it was *marketed*. Every "compute prices only go up," "lock in today's price," "your credits appreciate," or "traders on dit.ai returned X%" in a deck, blog post, or tweet is Howey evidence created by your own marketing team.
- **Gift cards and prepaid credits are not securities** — there is no authority to the contrary, because they are consumptive, non-appreciating, and issued by the redeeming merchant. dit.ai differs on all three axes once a secondary market exists.

**Realistic risk assessment:** **Low-to-moderate, and almost entirely a function of marketing discipline rather than structure.** A pure consumption-oriented spot venue is not a securities offering. A venue that pitches compute as an appreciating asset class with a resale market is inviting the argument. **Write the marketing constraints into a policy document now, and make it binding on growth and sales.** That single artefact is worth more than any structural change on this question.

> **Separate flag, and it is not a small one:** a *fund* or *index product* that pools capital to buy compute credits **is** a security, and probably an investment company under the 1940 Act. If anyone on the team is thinking about a "compute index fund," that is a completely different regulatory project.

---

## Q10. FinCEN and state money transmission — and the practical answer

### Federal (FinCEN)

Money transmitter definition: **31 CFR 1010.100(ff)(5)(i)(A)**. The **payment processor exemption** is at **1010.100(ff)(5)(ii)(B)** and requires **all four**:
1. The entity facilitates the purchase of goods or services
2. It **operates through a clearance and settlement system that admits only BSA-regulated financial institutions**
3. It provides the service pursuant to a **formal agreement**
4. The agreement is with the **seller or creditor** who provides the goods or services

Sources: [FIN-2013-R002 (13 Nov 2013)](https://www.fincen.gov/system/files/administrative_ruling/FIN-2013-R002.pdf) · [FinCEN — Definition of Money Transmitter (Merchant Payment Processor)](https://www.fincen.gov/resources/statutes-regulations/administrative-rulings/definition-money-transmitter-merchant-payment) · [FinCEN 2019 CVC Guidance FIN-2019-G001](https://www.fincen.gov/system/files/2019-05/FinCEN%20Guidance%20CVC%20FINAL%20508.pdf)

**Condition 2 is the one that breaks.** ACH and card networks qualify. **Stablecoin or crypto payouts to sellers do not** — that alone forfeits the exemption and makes you a federal MSB with registration, AML program, SAR and recordkeeping obligations. If there is any product plan to pay sellers in USDC, it needs to be costed as "we are becoming a registered MSB," not treated as a payments detail.

**There is no federal "agent of the payee" exemption.** That is purely state law — a distinction frequently confused.

### State money transmission

**The agent-of-payee exemption**, where it exists, requires (California Financial Code §2010(l) formulation):

> "the recipient of the money is an agent of the payee pursuant to a **preexisting written contract** providing that **delivery of the money to the agent satisfies the payor's obligation to the payee** for the goods or services provided."

The DFPI has confirmed this works through **chained agency**: where a merchant appoints Processor 1 as agent by qualifying written contract, and Processor 1 appoints Processor 2 under general agency law, funds received are deemed received by the payee at that moment.
Source: [DFPI Agent of Payee opinion letter, 16 Oct 2023](https://dfpi.ca.gov/rules-enforcement/laws-and-regulations/opinion-letters-by-law-subject/agent-of-payee-10-16-23/)

**Coverage:** roughly **22 states** have the exemption; about **3 more** apply it case-by-case; the rest do not. ([Modern Treasury](https://www.moderntreasury.com/learn/what-is-an-agent-of-the-payee-exemption) · state-by-state: [CSBS Agent of the Payee Exemption Map](https://www.csbs.org/agent-payee-exemption-map) — the map is an interactive embed I could not scrape; **pull the current state list from CSBS directly**.)

**The MTMA (Money Transmission Modernization Act)** model law includes an agent-of-payee exemption and has been adopted in many states since 2023 (Texas among them), which is gradually broadening coverage. ([Orrick InfoBytes](https://infobytes.orrick.com/2023-06-09/texas-enacts-money-services-modernization-act/) · [Global Fintech blog](https://www.fintechanddigitalassets.com/2023/08/money-transmission-modernization-act-adopted-in-several-states/))

**Strict states.** **New York** is the principal problem: NYDFS money transmitter licensing with no clean statutory agent-of-payee exemption, and a regulator disinclined to read one in. ([NYDFS money transmitters](https://www.dfs.ny.gov/apps_and_licensing/money_transmitters)) Connecticut, Florida and a handful of others are also conservative. **A 50-state MTL programme is realistically USD 1–3m and 18–36 months** — it is a Series B decision, not a seed decision.

### The practical answer: yes, marketplaces use Stripe Connect

**Confirmed.** **Stripe Payments Company holds money transmission licences in all 50 US states plus DC, Guam, Puerto Rico and the US Virgin Islands** (NMLS #1280479). New York's disclosure reads: *"Stripe Payments Company is licensed and regulated as a money transmitter by the New York State Department of Financial Services."*
Source: [Stripe Payments Company Licenses](https://stripe.com/legal/spc/licenses)

**This is the standard structure and it is the correct one for you:**
1. **Stripe Connect** (or Adyen for Platforms, or Tipalti/Trolley/Payoneer for payouts) is the licensed party moving money. dit.ai never takes custody.
2. **Layer agent-of-payee contract language** into seller terms anyway — belt and braces, and it is free.
3. **Never hold funds in a dit.ai-controlled account.** The moment a balance sits in your name and you decide when it moves, you are transmitting money regardless of what the contract says.
4. **Escrow is the danger zone.** "Hold buyer funds until the compute is delivered" is exactly what a trading venue wants and exactly what creates money-transmission exposure. If you need escrow economics, use a licensed escrow/PSP partner to provide it. Do not build it.
5. Revisit only if you outgrow platform economics (typically >USD 500m GMV) or need a product Stripe cannot support.

**One caveat worth stating plainly:** Stripe Connect's standard terms are built for goods and services marketplaces. A venue with an orderbook, resale of previously-purchased credits, and price discovery may sit awkwardly against their acceptable-use policy and their own risk appetite. **Have this conversation with Stripe's risk team early, under NDA, before you build on the assumption they will support it.** A platform that de-risks you at month 18 is worse than one that says no at month 2.

---

## Q11. Gift cards, stored value, escheatment

### Federal — CARD Act / Regulation E, 12 CFR 1005.20

Covers **"gift certificate," "store gift card," "general-use prepaid card"** — instruments issued **to a consumer** on a prepaid basis, primarily for **personal, family, or household purposes**.

**Exclusions in §1005.20(b)** include: solely for telephone services; reloadable and not marketed as a gift; loyalty/award/promotional; **not marketed to the general public**; paper-only; event admission only.

**Substantive rules:** funds valid for **at least 5 years** from issuance or last load (§1005.20(e)); dormancy/inactivity fees only after 12 months of inactivity and no more than one per calendar month (§1005.20(d)); all fees and expiry disclosed **before purchase**.
Source: [CFPB §1005.20](https://www.consumerfinance.gov/rules-policy/regulations/1005/20/) · [Official interpretations](https://www.consumerfinance.gov/rules-policy/regulations/1005/Interp-20) · [eCFR Part 1005](https://www.ecfr.gov/current/title-12/chapter-X/part-1005)

**Application to dit.ai:** **B2B compute credits sold to companies are outside Reg E** — no consumer, no personal/family/household purpose. **But** if you sell to individual developers and indie builders, you drift toward the consumer perimeter. Practical mitigation: adopt the 5-year-minimum and no-fee posture voluntarily. It costs nothing, moots the argument, and — see below — simultaneously qualifies you for the 37-state escheatment exemption. **This is the rare compliance measure with strictly positive expected value.**

### State gift card laws
Fifteen jurisdictions require cash redemption below thresholds of USD 1–10. Various states (NY, RI, DE, MD) have added fraud-notice, packaging and training requirements 2023–2025.
Source: [Alston & Bird, Law360 Jan 2025](https://www.alston.com/en/insights/publications/2025/01/changes-in-gift-card-laws-may-affect-cos-in-2025)

### Escheatment — the Delaware problem

**Baseline priority rules** (*Texas v. New Jersey*, 379 U.S. 674 (1965)):
1. **First priority:** the state of the **owner's last known address** in the holder's records
2. **Second priority:** the **state of the holder's incorporation**, where no address is recorded

**This is the specific cost of the Delaware holdco.** Unredeemed credits with no recorded owner address escheat to **Delaware** — the most aggressive unclaimed-property jurisdiction in the US, with a well-developed audit industry and long look-back periods.

**Current landscape:**
- **37 states exempt** gift cards that **do not expire and carry no fees**
- **Delaware, DC, Georgia, New Jersey and New York escheat** gift cards; **Georgia and New York require remittance at full face value** with no retention
- Only **Florida and Michigan** retain de minimis exemptions (Idaho eliminated its USD 50 exemption via H.B. 471)

Sources: [Alston & Bird](https://www.alston.com/en/insights/publications/2025/01/changes-in-gift-card-laws-may-affect-cos-in-2025) · [NAUPA — Gift Certificates](https://unclaimed.org/property-type-gift-certificates/) · [Baker Tilly — 6 keys to gift card escheatment](https://www.bakertilly.com/insights/6-keys-to-understanding-gift-card-escheatment)

**The B2B exemption is a partial shield:**

| Type | States |
|---|---|
| **Broad** (credit balances *and* uncashed checks) | Illinois, Kansas, Maryland, Ohio, Virginia |
| **Limited** (credit balances only) | Indiana, Iowa, Massachusetts, Michigan, North Carolina, Wisconsin |
| **Deferral only** (while relationship active) | Arizona, Tennessee, Missouri |

Source: [Baker Tilly — B2B exemption](https://www.bakertilly.com/insights/unclaimed-property-unraveling-the-business-to-business-exemption)

**Note the exemption lists do not clearly extend to gift cards/stored value** — they are framed around AR credit balances. Whether a prepaid compute credit is a "credit balance in the ordinary course of business" or a "stored value card" is **genuinely unresolved and materially outcome-determinative.** Substance governs, not labelling — but the substance here is honestly ambiguous.

**Recommended mitigations, in order of value:**
1. **No expiration, no dormancy or service fees.** Qualifies for the 37-state exemption and moots Reg E.
2. **Capture and retain seller/buyer address data.** Pushes property into first-priority (owner's state, often exempt) and away from second-priority Delaware.
3. **Draft credits as a contractual entitlement to services, not stored monetary value** — same drafting that helps on the Turkish e-money question. One document, three benefits.
4. **B2B-only sales** where commercially viable.
5. **Model the liability.** If credits have a meaningful breakage rate, run the numbers on a Delaware escheat scenario before the reincorporation, not after. **This is the one item on the entire list that should influence the holdco decision itself.**

---

# PART III — EU (secondary)

## Q12. MiCA — does a compute credit count?

**Article 3(1)(5):** *"crypto-asset" means a digital representation of a value or of a right that is able to be transferred and stored electronically **using distributed ledger technology or similar technology**.*

**Not tokenised → entirely outside MiCA.** Same gate as Turkey. This is the single cleanest answer in the memo.

**If tokenised**, a compute credit is a **utility token** — Art. 3(1)(9): *"a type of crypto-asset that is only intended to provide access to a good or a service supplied by its issuer."* Falls in the "other crypto-assets" category (not ART, not EMT).

**Article 2(4) exclusions:** MiFID II financial instruments, deposits, funds, securitisation positions, insurance/pension products, unique and non-fungible crypto-assets, CBDCs.

**Article 4(3) white paper exemptions:** free offers; DLT-maintenance rewards; **utility tokens giving access to a good or service that exists or is in operation**; fewer than **150 persons per Member State**; offers not exceeding **EUR 1,000,000 over 12 months**.

Sources: [MiCA, Regulation (EU) 2023/1114 (EUR-Lex)](https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A32023R1114) · [Norton Rose Fulbright practical guide](https://www.nortonrosefulbright.com/en/knowledge/publications/2cec201e/regulating-crypto-assets-in-europe-practical-guide-to-mica)

> **Critical distinction that is regularly misunderstood: the Art. 4(3) exemptions relieve you of the *white paper / offer* obligations. They do NOT relieve you of **CASP authorisation** for *operating a trading platform for crypto-assets* (Arts. 59–60).** A tokenised compute exchange in the EU needs a CASP licence even if every offer is exempt. Anyone who tells you "we're under EUR 1m so MiCA doesn't apply" is conflating two separate regimes.

**Dates:** ART/EMT provisions applied 30 June 2024; full MiCA from 30 December 2024.

## Q13. MiFID II — commodity derivatives and the emission-allowance precedent

**Annex I of Directive 2014/65/EU:**
- **Section C(4)** — derivatives on emission allowances (futures, forwards, options, swaps; cash or physical)
- **Sections C(5)–(7)** — commodity derivatives, including C(7) physically-settled commodity derivatives not for commercial purposes having the characteristics of other derivative financial instruments
- **Section C(10)** — the catch-all: derivatives relating to *"any other assets, rights, obligations, indices and measures not otherwise mentioned in this Section, which have the characteristics of other derivative financial instruments"*, read with Art. 8 of Delegated Regulation (EU) 2017/565
- **Section C(11)** — **emission allowances themselves (spot) are financial instruments**, since 3 January 2018
- **C(6)** carries the REMIT carve-out for physically-settled wholesale energy products traded on OTFs

Source: [Emissions-EUETS — MiFID II/MiFIR and the carbon market](https://www.emissions-euets.com/mifid2-mifir) · [FIA Special Report — Commodity Derivatives Under MiFID II](https://www.fia.org/fia/articles/special-report-commodity-derivatives-under-mifid-ii)

**Ancillary activity exemption:** Art. 2(1)(j), revised by **Directive (EU) 2021/338**. ([Emissions-EUETS](https://www.emissions-euets.com/mifidii-exemptions/mifid-ii-ancillary-activity-exemption))

**The emission-allowance precedent is the important one, and it is a warning.** The EU concluded that a compliance instrument which is not intrinsically a financial product should nonetheless be regulated **at the spot level** once it became financialised — traded by non-compliance participants, subject to manipulation, and connected to a large derivatives market. **EUAs went from unregulated spot to MiFID financial instrument.**

That is a plausible trajectory for compute credits in the EU: a **C(10)** derivative characterisation for compute-index contracts is readily available on the "any other assets, rights, obligations, indices and measures" language, and a future MiFID amendment could pull spot compute credits in via a C(11)-style provision. **This is a 3–7 year tail risk, not a today problem — but it should inform whether you build EU market infrastructure that assumes permanent non-regulation.**

## Q14. EMD2 and PSD2 — the limited network exception

**E-money definition (EMD2 Art. 2(2))**: electronically stored monetary value, issued on receipt of funds, **accepted by a natural or legal person other than the e-money issuer**. **Identical test to Turkey**, with identical design consequence: closed-loop credits redeemable only against dit.ai are not e-money; general-purpose credits spendable across many independent sellers are.

**PSD2 Art. 3(k) limited network exclusion**, as interpreted by **EBA/GL/2022/02** (24 February 2022) — three limbs:
1. **Limited network of service providers** under direct commercial agreement with the issuer
2. **Very limited range** of goods or services, with a functional connection between them
3. Specific social or tax purpose in a single Member State

Requirements for a "limited network": direct contractual agreements with each acceptor; a maximum provider threshold; a **common brand**; technical and contractual restrictions preventing use outside scope.

**Notification (PSD2 Art. 37(2)):** required where total payment transactions over the preceding 12 months exceed **EUR 1 million**, in each Member State where users are located and the threshold is exceeded.

**EBA on marketplaces — directly on point, and double-edged:**

> "online marketplaces could potentially benefit from the LNE, provided that they meet the requirements of Article 3(k)"

but such platforms "tend to continuously grow their acceptance network," and competent authorities must apply the exclusion "in a restrictive way that does not allow for the possibility for a specific-purpose payment instrument to develop into a **general-purpose instrument**."

**EMD2 Art. 1(4)** confirms EMD2 does not apply to monetary value stored on instruments excluded under PSD2 Art. 3(k) — so the LNE carries across both regimes.

Source: [EBA/GL/2022/02](https://www.bde.es/f/webbde/INF/MenuHorizontal/Normativa/guias/EBA-GL-2022-02-EN.pdf) · [EBA press release](https://eba.europa.eu/publications-and-media/press-releases/eba-publishes-final-guidelines-limited-network-exclusion)

**Also note PSD2 Art. 3(b)** — the **commercial agent exclusion**, the EU sibling of Turkey's *ticari temsilci*. As amended by PSD2, it applies where the agent acts on behalf of **only the payer or only the payee**. Acting for both sides — the natural marketplace position — falls outside. **This is the same trap in three jurisdictions.** Design once, for all of them: **be the seller's agent only.**

**PSD3/PSR is in the legislative pipeline and will tighten the commercial-agent and LNE exclusions.** Do not build an EU strategy that depends on their current width.

---

# PART IV — HOW ANALOGOUS MARKETPLACES STAY OUT OF THE PERIMETER

### AWS EC2 Reserved Instance Marketplace — the closest structural analogue

Source: [AWS RI Marketplace](https://aws.amazon.com/ec2/pricing/reserved-instances/marketplace/) · [AWS docs](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ri-market-concepts-buying.html)

| Feature | Regulatory function it serves |
|---|---|
| AWS acts as **intermediary/agent**, not counterparty | Agent-of-payee posture |
| **"You must have a US bank account to sell"** | Eliminates cross-border MSB and sanctions complexity entirely |
| Seller registration + **tax interview** (W-9/W-8) | 1099-K reporting, KYC |
| **12%** of upfront price | Commission, not spread — reinforces agency |
| ACH disbursement after AWS receives buyer payment | No escrow, no float, no prefunding |
| **Lifetime cap: USD 50,000 or 5,000 instances** | Keeps sellers below "in the business" thresholds; suppresses speculation |
| **Only the upfront price is variable** — instance type, AZ, platform, usage price all fixed | Deliberate **anti-fungibility**. Each listing is a specific assignable contract, not a standardised unit |
| RIs must be active ≥30 days with ≥1 month remaining | Prevents pure flipping |

**This is the most instructive design in the memo, and the lesson is uncomfortable.** AWS deliberately built a marketplace that is **illiquid, non-fungible, volume-capped and price-constrained**. Those are not product failures — they are the reasons it has never attracted a regulator. **Every feature you would add to make dit.ai a better exchange is a feature AWS consciously omitted.** The USD 50,000 lifetime cap in particular is a striking choice: it makes speculation structurally impossible.

**You should decide explicitly and early which you are building:** an *assignment venue* for existing commitments (AWS model — safe, illiquid, defensible) or a *liquid exchange* in fungible compute units (valuable, and eventually regulated). **Trying to be both while claiming to be the first is the failure mode.**

### Gift card exchanges (CardCash, Raise)
- **CardCash operates substantially as a principal** — it buys cards outright at a discount and resells them. **Buying and reselling your own inventory is not money transmission**, because no third party's funds are being transmitted. It converts a licensing problem into a balance-sheet and fraud problem.
- **Raise** ran a consignment/marketplace model, which requires the agent-of-payee and licensed-processor apparatus.
- **The trade-off is clean:** principal model = no MTL, but you carry inventory risk, fraud risk (stolen cards) and working capital. Marketplace model = capital-light, but licensing exposure.
- Both operate in a sector where the underlying instrument is **explicitly stored value**, and both manage escheatment actively.
> **Uncertainty flag:** I could not verify either company's specific licence holdings; the structural characterisation above is from [AllThingsD's overview](https://allthingsd.com/20131230/what-you-need-to-know-about-online-gift-card-exchanges/) and general industry practice. Verify before relying.

### StubHub / ticket resale
Ticket marketplaces holding buyer funds pending event delivery have historically needed either MTLs or licensed payment partners; regulatory/licensing risk appears as a risk factor in [StubHub's S-1/A](https://www.sec.gov/Archives/edgar/data/1337634/000119312525197614/d225849ds1a.htm). Tickets are also the clearest case of a **freely transferable, floating-price, non-financial entitlement with a deep secondary market that nobody argues is a security** — a genuinely helpful precedent for Q9. **The reason is instructive: nobody markets concert tickets as an investment.**
> **Uncertainty flag:** I did not extract the specific risk-factor language. Worth doing — it is a free roadmap of how a public company in an adjacent position describes exactly your risks.

### Carbon credit registries (Verra, Gold Standard)
**The cleanest de-risking architecture available, and the one I would copy.**
- The **registry is a ledger only** — it records issuance, ownership and retirement. It does not settle cash.
- **Trades settle bilaterally, or through brokers and exchanges** that are separately licensed.
- Result: registries are outside money transmission (no funds), outside the CEA (no derivatives), and outside securities law (no investment contract).
- The regulation that arrived landed on the **derivative overlay** (CFTC VCC guidance, Oct 2024) and on **listing venues** — not on the registries.

Sources: [Verra VCS](https://verra.org/programs/verified-carbon-standard/) · [CFTC VCC guidance](https://www.federalregister.gov/documents/2024/10/15/2024-23105/commission-guidance-regarding-the-listing-of-voluntary-carbon-credit-derivative-contracts)

**The generalisable pattern across all four:**

> **Separate the ledger from the money.** Own the record of who holds what compute. Let a licensed party move every dollar. Take commission, never spread on float. Be the seller's agent, never both sides'. Do not offer leverage, escrow-as-a-feature, or a price you make yourself.

---

# PART V — WHAT NEEDS A REAL LAWYER

**Ranked by expected cost of getting it wrong.**

1. **Turkish payments opinion (TCMB).** Whether your specific fund flow is a payment service, whether the *ticari temsilci* exemption is genuinely available to a two-sided marketplace under Turkish agency law, and **what notification to TCMB is required and when** (I could not retrieve the notification article). **Turkish payments counsel. Do this first — it constrains product.**
2. **Turkish withholding characterisation** on payments to foreign GPU providers. 0% vs 20% on gross. **Turkish tax counsel + written opinion.** Potentially existential for unit economics.
3. **US money transmission opinion**, state by state, on your exact flow — with a specific answer for **New York**. **US payments counsel.** Get it before you scale, not after.
4. **Delaware escheatment modelling** on unredeemed credits, **before the reincorporation.** Unclaimed property specialist. This is the item that could change the holdco decision.
5. **Whether your credit is e-money** under Turkish Law 6493 Art. 3(1)(i) and EMD2 Art. 2(2) — turns on the "accepted by persons other than the issuer" test. **This is a product-design question disguised as a legal one, and it is the hardest to reverse.** Resolve before you write the ledger schema.
6. **Turkish SPK opinion on forwards** if you ever offer them — Communiqué III-37.1 Art. 3(ö) "bir mal fiyatına" almost certainly captures a compute-price derivative.
7. **Export controls and sanctions on compute buyers.** *Not asked, and arguably your largest single legal risk.* US export controls on advanced computing capacity (EAR, the AI diffusion / advanced-computing rules) reach **remote access to controlled compute by restricted parties**. A marketplace that lets an anonymous buyer acquire H100-hours is an obvious diversion channel. **Export controls counsel — this deserves its own workstream, and I would rank it above most of the above on downside severity.**
8. **CFTC comment letter** by **20 October 2026** — this is strategy, not compliance, but derivatives counsel should draft it.
9. Marketing-language policy binding on all customer-facing copy (Howey / *yatırım sözleşmesi*). **Cheap, and you can start today without counsel.**

---

# HONEST STATEMENT OF UNCERTAINTY

**Where the law genuinely does not have an answer:**
- **Whether compute is a "commodity" in the economic sense.** The CFTC itself says it "may not yet exhibit... fungibility, standardization, and sufficient liquidity." Non-storability is a real conceptual problem for the forward-contract analysis, and there is **no authority either way.**
- **"Actual delivery" for an intangible service entitlement.** The CFTC's guidance was withdrawn on 10 December 2025 with no replacement. *Monex* is the only authority and it was about physical metal.
- **Whether a prepaid compute credit is "stored value" or a "credit balance"** for unclaimed-property purposes. Materially outcome-determinative; genuinely unresolved.
- **Whether Turkey's *yatırım sözleşmesi* limb reaches consumptive credits with a secondary market.** No SPK precedent found.

**Where my research was incomplete:**
- Verbatim text of Law 6362 Arts. 65–67 and 99 (sources robots-blocked/truncated); permission architecture reconstructed from the implementing Regulation.
- The TCMB notification article, threshold and deadline for the *ticari temsilci* / limited-network exemptions.
- The CSBS state-by-state agent-of-payee list (interactive embed, not scrapeable).
- CardCash/Raise and StubHub licensing specifics.
- The CFTC RTO/ISO 4(c)(6) exemption citation — **cited from memory, flagged, not verified.**
- Turkish ETAHS tier thresholds: sources conflict on whether *orta ölçekli* carries a transaction-count test, and all figures are subject to annual revaluation.

**Where I am confident:**
- Both Turkey and the EU gate their crypto regimes on DLT. Don't tokenise. This is the highest-confidence conclusion in the memo.
- The e-money test in both Turkey and the EU is "accepted by persons other than the issuer." This is a design decision available to you today.
- Stripe Payments Company is licensed in all 50 states + DC/GU/PR/VI, and using it is the correct answer to Q10.
- The CFTC opened a compute-derivatives proceeding on 19 August 2026 with comments due 20 October 2026.
- The TurnKey Jet conditions are the opposite of a tradeable marketplace, and anyone citing it as comfort has misread it.

---

**Suggested immediate sequence (next 60 days):**
1. Decide the **fund-flow architecture** (Stripe Connect, agent-of-seller only, no escrow, no float). Blocks everything else.
2. Decide **closed-loop vs multi-seller-fungible credit** — the e-money fork. Blocks the ledger schema.
3. Adopt the **no-expiry, no-fee** credit policy. Free; solves Reg E and 37 states of escheatment.
4. Write the **marketing-language policy**. Free; largest single Howey mitigation.
5. **File a CFTC comment letter by 20 October 2026.** Free; strategically valuable; a closing window.
6. Then engage Turkish payments counsel and US payments counsel in parallel.
agentId: a35002992a813e4fa (use SendMessage with to: 'a35002992a813e4fa', summary: '<5-10 word recap>' to continue this agent)
<usage>subagent_tokens: 183394
tool_uses: 105
duration_ms: 1069145</usage>
