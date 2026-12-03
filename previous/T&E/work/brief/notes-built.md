# Notes: what is BUILT (as of 13 Oct 2026), the founder's build decisions, the live public copy, and the honest status

Slice owner: "built / decisions / public copy / honest status". Written 13 Oct 2026 from the app's own project files, the
two approved build plans, the ADRs, the connect list, the debt register, the founder-stop messages of Round 4 and the
build-state memory notes. Business-level only; implementation detail is left out unless a reader needs the fact.

Source abbreviations used inline:
- **CLAUDE-app** = `exchangeof-ai/CLAUDE.md` (project overview and hard rules)
- **Plan-v4.1** = `~/.claude/plans/build-the-whole-system-silly-seahorse.md` (customer-workspace plan, 22–24 Sep 2026)
- **Plan-R3R4** = `~/.claude/plans/now-we-must-turn-abundant-lollipop.md` (Round 3 "make it real", 9 Oct; Round 4, 11 Oct)
- **Landing-EN / Landing-TR** = `messages/en/landing.json`, `messages/tr/landing.json` (live landing copy)
- **Walkthrough** = `docs/walkthrough.md`; **Demo-accounts** = `docs/demo-accounts.md`
- **Connect-list** = `docs/connect-list.md`; **Debt** = `docs/debt-register.md`
- **ADR-00xx** = `docs/adr/00xx-*.md`
- **STOP1 / STOP2 / STOP3** = `work/round4/STOP{1,2,3}-MESSAGE.md`
- **Mem-state / Mem-kinds / Mem-connect / Mem-apple / Mem-simple / Mem-overhaul** = the project memory notes
  (`exchangeof-ai-build-state`, `-account-kinds`, `-connect-list`, `ui-apple-register`, `ui-radical-simplicity`,
  `exchangeof-ai-ui-overhaul`)

Provenance rule for this file: figures are copied with their exact value and unit. Tags: where a source tags a figure
[EST] / [HARD] etc. it is copied; build/test/count figures produced by the build itself are tagged "untagged (build
measurement)". No figure is rounded or combined.

---

## 1. One-paragraph summary of where the product stands

Exchange of AI (the platform of the company T&E, "Token and Exchange") is a working, bilingual (English and Turkish) web
application that lets an organisation or a person **transfer an AI commitment they will not use** (for example reserved
cloud AI capacity) to a buyer, **with the AI provider's written consent**, and that publishes **prices built from completed
transfers** as an index. As of 13 Oct 2026 the whole product is built and demonstrable end to end on a local machine with
a demo data set, but **nothing is live**: no deployment, no domain, no company incorporated, no real payments, identity
checks, e-mail or provider connections. Every outside service is a mock; two services are "live-ready" (exchange rates
and the first-party e-signature) and wait only for a switch (Connect-list, "State at stop 3"). The last build round
(Round 4) cleared all tracked debt (0 open rows) and built every "seam" the real platform needs, without any vendor key;
connecting real vendors needs accounts, keys, companies and counsel that only the founder can supply (items F1–F31).

---

## 2. What the product is, in the build's own words

- App description: "The Exchange of AI application: register, desk, assignment market, index administration,
  compliance, provider portal … EN + TR, every integration behind an adapter and mocked by default" (CLAUDE-app, opening).
- The market built is the **assignment market** (a commitment is assigned/transferred, with the provider's consent). The
  standardised "2·2 venue" (order book, prober fleet, imbalance, guarantee fund, grade surveillance) is **not built by
  design** (ADR-0002 "2·2 venue" row; Debt #9 struck 12 Oct 2026: "the product is the assignment market").
- Public landing lede (verbatim): "Transfer the AI commitment you won't use. Your provider signs off." (Landing-EN `lede`)
- Public positioning line (verbatim): "We are never a party to a transfer, and never hold keys or money." (Landing-EN `never`)
- Audience line (verbatim): "For finance and platform teams, people and small companies, and AI providers." (Landing-EN `tagline`)

### 2.1 The parts of the product (business view)

| Area | What a user does there | Who uses it | Source |
|---|---|---|---|
| Home | One list of what needs you (setup rows, actions, transfer states); for the owner, "the one number, projected stranded value with its band and the earliest lock date" | every customer | Walkthrough step 1; Plan-v4.1 §10 |
| Commitments (the Register) | Record an AI commitment: "seven plain fields, an Order Form is optional"; other terms in a closed "More details" fold; optional colleague check | Team / Departments customers (Personal and Just me see commitments as Home rows) | Walkthrough step 1; ADR-0014 amendment |
| Market | See offers per instrument, **Sell** (one screen) and **Buy** (one sheet), follow capacities ("Tell me when this is offered" / "requested"), see your transfers and money | sellers, buyers, traders | ADR-0016 §7, §10; Walkthrough steps 5, 7 |
| Prices | List of published price series, each opening its chart; "a chart in two clicks from the menu" | every customer, every role and experience; public list signed out | ADR-0016 §4; Walkthrough step 3 |
| Spend (and Reports from its header) | Track AI spend; generate reports (a signed report link with a PDF, "ten blocks") | customers | ADR-0016 §3; Walkthrough step 2 |
| Settings | Company/your details, People (and departments), Connections (billing sources, Slack), Payments, Agreements, Security (passkeys, two-step) | customers | Plan-R3R4 Part 2 table; Walkthrough steps 4, 21 |
| Provider portal ("Requests") | The AI provider approves a transfer **in writing** (Consent / Refuse in writing) and its engineer records the delivery | AI providers | Walkthrough steps 8–9 |
| Desk | T&E staff: "Today lists only exceptions"; Enquiries from the contact form; the standing "broker, never principal" statement | T&E staff | Walkthrough steps 6, 12, 15 |
| Compliance | "To do": waitlist approvals, four-eyes payout-destination changes, source-declaration reviews, KYB | T&E compliance | Walkthrough step 13 |
| Index administration | Accept and print a completed transfer's proof pack into the index; publish today's value as "Index" or flagged "Assessment"; governance with an independent oversight chair | separate index team | Walkthrough steps 16–17 |
| Regulator view | "Read-only: the market five, the weekly four, slices by state, the series — no form anywhere." | a regulator | Walkthrough step 18 |
| Admin | Create organisations, add instrument rules, run jobs, health | T&E operations | Walkthrough step 19 |
| Public pages | Landing, Prices, a series page, method page, `/contact` (Contact us / Join the waitlist / For AI providers), weekly prices e-mail sign-up, four legal pages (privacy, terms, cookies, KVKK) with counsel sections pending | anyone | ADR-0016 §9; ADR-0017 §3 decision 13 |

### 2.2 The four customer "experiences" (founder decision, 9 Oct 2026)

Derived automatically, never asked at sign-up (ADR-0016 §3; CLAUDE-app checklist):

| Experience | Who | Menu (≤ 5 entries) | Source |
|---|---|---|---|
| Personal | one person for themselves | Home · Market · Prices · Spend | ADR-0016 §3; Plan-R3R4 Part 2 table |
| Just me | a company of one person | Home · Market · Prices · Spend (+ People = invite only) | same |
| Team | a company of several people | Home · Commitments · Market · Prices · Spend; invite presets Owner · Trader · Viewer + "More roles…" | same |
| Departments | a company that groups people in departments | as Team + department chips/filters on Commitments, Spend, Reports | same; ADR-0017 D21 |

- Founder quote that drove this (25 Sep 2026): "we will also have personal users, or companies with a few people so that
  there is no officer; we must be able to provide a simple experience without forcing those detailed steps to them."
  (Mem-kinds)
- A department is "a label and a filter, never a permission" (ADR-0016 §6; ADR-0017 D21). Department-scoped permissions
  are deliberately not built.

### 2.3 Roles as customers see them

On-screen names: **Owner, Admin, Seller, Buyer, Trader** (new; sells and buys), **Finance, FinOps, Engineer, Viewer**.
"No 'officer' anywhere" (Plan-R3R4 founder decisions 9 Oct; ADR-0016 §5). Provider roles: consent authority (account
owner), provider engineer, provider viewer. T&E staff: desk, desk lead, compliance, head of compliance, ops admin, CEO,
CTO, finance officer. Index: index admin, analyst, oversight member, independent oversight member. Regulator: reader
(ADR-0003 #9; Walkthrough §1).

### 2.4 Instruments in the build (demo reference data)

| Instrument code | Meaning (as the build names it) | Mode after 9 Oct 2026 | Source |
|---|---|---|---|
| `azure_ptu` | Azure OpenAI PTU reservation | posted (buyer presses Buy) | ADR-0015 §1; Walkthrough step 5 |
| `vertex_gsu` | Google Vertex capacity | posted | ADR-0015 §1 |
| `neocloud_top` | a neocloud instrument | posted | ADR-0015 §1 |
| `anthropic_pt` | Anthropic capacity | posted | ADR-0015 §1 |
| `openai_gc` | OpenAI | stays "Ask for prices" (request for quotes) | ADR-0015 §2 |
| `bedrock_pt` | AWS Bedrock provisioned throughput | stays desk; "AWS refused transfer of provisioned throughput in writing (19 §2, `refused_in_writing`)" — not a market | ADR-0015 §2 |

Demo series: Series A `TE.azure_ptu.westeurope.D2.6-12` (Azure PTU · West Europe · D2 · 6–12 months); Series B OpenAI GC ·
US-East; Series C Nebius (flagged) (ADR-0003 #20; Walkthrough §2). These are demo data, not market data.

---

## 3. How a transfer works in the build (step by step, after the 9 Oct 2026 "no paperwork" decisions)

Public version (Landing-EN `how`, verbatim titles and lines):
1. "Offer it" — "Pick the commitment and set your price."
2. "Someone buys it" — "The buyer presses Buy and answers one sheet."
3. "The provider says yes in writing" — "We send the letter; they sign."
4. "Delivered, then paid" — "The provider moves it; the seller is paid."

Built version (Walkthrough steps 1–16; ADR-0015; ADR-0016 §7):
1. **Commitment entered**: seven basics, the Order Form optional; only two terms gate a sale — the committed rate and the
   model lock (ADR-0014 amendment §1). An unchecked commitment "can still be sold" (ADR-0014 amendment §6).
2. **Sell, one screen** ("Put it on offer"): commitment, units, price "with the live range as you type", one question
   "Anything unusual about where this capacity came from?" (No/Yes), one tick "I confirm and sign". A future delivery date
   is refused; a price far below the market is refused (red) or asks for a one-sentence statement (amber) (Walkthrough
   step 5).
3. **Automatic checks in the background** replace the old second-person check: a fresh provider poll and a committed-rate
   sanity check against the list rate (ADR-0014 amendment §4). An unusual answer opens a compliance review; a weak
   ownership check parks the offer for the desk instead of refusing it (ADR-0016 §7).
4. **Buy, one sheet** ("Before you buy"): asks only what is missing — card, own-use pledge, confidentiality agreement — then
   one button **Buy**. Sheet sentence: "The provider must approve this transfer. You pay when it does." (Walkthrough step 7)
5. **Consent letter goes out by itself** to the provider's consent authority, with the buyer as named sender (ADR-0015 §5).
6. **Provider consents** in its portal; funds are collected at that moment (Walkthrough step 8; ADR-0003 #4).
7. **Provider engineer records delivery** (cannot precede consent, cannot be future-dated) (Walkthrough step 9).
8. **Settlement job pays out**; an `evidence_assembly` job seals the **proof pack** "with no human press" (Walkthrough step 10).
9. **Customer sees "Paid", then "Complete"** — "nothing to press and no 'Sign the settled price'"; the fee is its own
   invoice (Walkthrough step 11).
10. **Index team accepts and prints** the transfer into the index; a trade from an unchecked commitment is "held out of the
    series … until the commitment is checked" (Walkthrough step 16).

What stays by law or by rule (ADR-0016 §7, ADR-0015 consequences): "consent, then delivery, then settlement; no
future-dated delivery; payout within 28 days; TRY between two Turkish parties; T&E never holds money or keys; the
video-check consent tick; the one-sentence low-price statement."

Measured simplification (Mem-state, Round 3): "seller path 32 → 24 presses; Buy 1 press" — untagged (build measurement,
walk loops 1–3, `docs/design/2026-10-transfer-walk.md`).

Desk deals still exist for desk-mode instruments: the desk's match, the seller's signed floor, the buyer's optional
confirmation, the desk's letter and two-party settled-price signatures (ADR-0015 §3).

---

## 4. The founder's product decisions during the build (chronological)

### 4.1 Early build (14–26 Sep 2026)

| Date | Decision (verbatim where quoted) | Source |
|---|---|---|
| 14 Sep | TypeScript end to end instead of the corpus's Python server; "everything mocked" for live connectors | ADR-0002 |
| 18 Sep | Verdict on the gate-green build: it "looks like plain HTML" and should read like Binance/TradingView. Four decisions: dark by default (signed-in); colour keeps meaning provenance (amber = transacted); foundations first then all 131 pages; one shadow token | Mem-overhaul; ADR-0004 |
| 19 Sep | Theme is shadcn's stock neutral, "not ours"; components from 21st.dev installed unmodified | ADR-0006 |
| 19 Sep | Provenance is "required data, not required ink" — condition: "nothing may be dropped" | ADR-0005 |
| 22 Sep | Customers first; one workspace with progressive disclosure, "No Lite/Pro mode"; delete what the workspace absorbs (every retired URL redirects); add directional colour (up green, down red; flat grey — "choose for me") | Plan-v4.1 §0.1; ADR-0008 |
| 22 Sep | Brief: "simplify our system so much that it will be easy for users to do listings, viewing the markets and etc. Like TradingView and Binance." | Plan-v4.1 §0 |
| 23 Sep | "too monochrome … use colour theory more"; resizable panels only "as an option a user selects"; money values on the activity chart; "No AI slop" | Plan-v4.1 §9; ADR-0010 |
| 24 Sep | Provider identity colours accepted ("looks great"); no coloured container edges; no underlines anywhere ("You are banned to use them in any place of design from now on.") | ADR-0010; CLAUDE-app rule 6 |
| 24 Sep | Radical simplification F1–F6 all YES: "we should not show every single info on a single screen which is making users to get exhausted by just looking"; "even a dumbass must be able to use it"; grey provenance dots "looking bad and useless" | Plan-v4.1 §10; Mem-simple; ADR-0005 amendment |
| 24 Sep | F1 owner authority grants ("Can sign for the company", "Can buy for the company"); F4 founder-input figures render "Not final" on screen; F5 commitment terms "Not entered yet" | ADR-0003 amendments; ADR-0014 |
| 25 Sep | Personal accounts and one-person companies get a simple path; "Dont do a demo switch. It will look bad." (removed) | Mem-kinds; ADR-0013; ADR-0003 amendment |
| 25 Sep | Who sees a chart: every verified customer (KYB T1+), any seat; value-differencing risk accepted | ADR-0011 |
| 25 Sep | Staff least privilege: "they should see less of each other's data. No unnecessary data should be shown." | ADR-0012 |
| 25 Sep | Names by purpose: "Friday sheet" called a terrible name → "Weekly review" | Mem-simple |
| 25 Sep | Buyer's optional confirmation of a desk-set price (desk deals only) | ADR-0003 amendment |

### 4.2 Round 3 — "make it real" (9–10 Oct 2026)

Founder brief (Plan-R3R4 Context): turn the demo into a real working product; charts unreachable; "Too complex; a transfer
feels like paperwork. Make it fully digital and as easy as a bank app / Binance"; one demo user per type; waitlist and
contact.

Founder decisions, 9 Oct (Plan-R3R4 "Founder decisions"; ADR-0016):
- Keep the MOCK services for now; real vendors later.
- Run on the **real date**; demo clock opt-in.
- **One demo organisation per account type.**
- **Both wishlists:** public no-account waitlist + contact form; signed-in "capacities I want".
- **Drop all four paperwork steps** — "Every paperwork must be turned into digital via our platform… mostly
  full-autonomous." (second-person check → automatic; Order Form optional; desk matching → posted offers; settled-price
  signatures → automatic proof pack).
- **Four experiences:** Personal · Just me · Team · Departments.
- Demo index keeps seeded history (re-dated).
- Role names on screen: Owner, Admin, Seller, Buyer, Trader (new), Finance, FinOps, Engineer, Viewer.
- 10 Oct additions: AI providers join through the contact form; the transfer is "walked as a user, and iterated" until
  "like drinking water"; a landing page planned "like a professional software development and marketing agency" (Plan-R3R4
  "Added 10 Oct"; ADR-0016).
- Design-review defaults taken (founder could reverse): trade prices from auto-checked commitments stay OUT of the index
  until terms are confirmed; OpenAI/Anthropic listings with no probe receipt held for a desk ownership check instead of
  refused; the proof pack cites a 90-day standing "broker not principal" statement by the desk lead (Plan-R3R4).

Round 3 closed 10 Oct 2026 (Plan-R3R4): "everything above built; gate green (budgets journey in its report mode)";
landing live (meaning: built and served by the app, not deployed publicly — see §9).

### 4.3 Round 4 — "no debt left behind, then the real platform" (11–13 Oct 2026)

Founder directions, 11 Oct (Plan-R3R4 "Round 4"; ADR-0017):
1. "Make the page budgets pass for real, in the most professional, Apple-like register." (Mem-apple: "most professional,
   Apple style … do whatever is gonna be more professional looking.")
2. The phone sign-up fits one screen, no scrolling.
3. "Whatever reads more professional: do it."
4–5. Standing authority for pending decisions.
6. "No debt left behind. Then implement the real platform" — the real platform is the LAST step.
7. Build what is left from the previous plan.

Founder answers, 11 Oct (Plan-R3R4; Mem-state):
- Hosting = **Vercel + Neon Postgres** (founder creates the accounts; agents never create accounts).
- Demo index stays **"Index"**.
- **Weekly prices e-mail built now**, real delivery later; keep a **CONNECT LIST**. Founder quote (Mem-connect): "build it
  now, but leave the real connection to later. When these services are really up you must remind yourself to connect the
  frontend to these backends."
- **Entities: "globally; be prepared for everything"** (TR→US, US→TR, TR→TR, US→US); "nothing incorporated yet, so every real
  adapter is built against sandboxes and switched live later".
- **Payment model = marketplace split, T&E instructs** — "processor safeguards funds; collect on consent, hold, release ≤ 28
  days, refund; fee invoiced apart, never netted".
- **Identity vendor = Sumsub** (KYC + KYB + liveness + screening, hosted pages only, webhooks).
- **Signatures = first-party simple e-signature now**, qualified only where counsel requires.
- Q1 personal legal texts: provisional on mocks; Q2 authority granted after T1 holds trading until review; Q3 the three
  "C3" words replaced in customer copy; Q4 a passkey with user verification counts as two-step on its own (ADR-0017 §2).

Orchestrator decisions taken under the founder's standing authority (reversible; ADR-0017 D1–D22, STOP1, STOP2, STOP3):
phone bottom bar only on menu-owned pages; light grey "where you are" fill; one-screen phone sign-up; quieter landing
(hero CTA radius, step chips → words); fewer painted chips; series page prints "Index"/"Assessment" as words; Market
fewer controls; passkey button "Use a passkey"; Compliance › Members sealed search; staff e-mail barrier; lost-phone
recovery with video check and 72-hour hold; "Last week" beside every desk figure; departments stay labels; "Publish today's
value" is one press; a covering standing carve-out stands as consent.

---

## 5. Live public copy (verbatim, EN and TR) — the landing page as built

Source: Landing-EN and Landing-TR (keys in brackets). This is the copy the app serves today at its landing page.

### 5.1 Hero and positioning

| Key | English (verbatim) | Turkish (verbatim) |
|---|---|---|
| title | Exchange of AI | Exchange of AI |
| tagline | For finance and platform teams, people and small companies, and AI providers. | "Finans ve platform ekipleri, kişiler ve küçük şirketler ile yapay zekâ sağlayıcıları için." |
| lede | Transfer the AI commitment you won't use. Your provider signs off. | "Kullanmayacağınız yapay zekâ taahhüdünü devredin. Sağlayıcınız onaylar." |
| never | We are never a party to a transfer, and never hold keys or money. | "Bir devrin asla tarafı olmayız; anahtar ya da para tutmayız." |
| requestAccess | Request access | "Erişim talep et" |
| notReady / joinWaitlist | Not ready for an account? / Join the waitlist | "Hesap açmaya hazır değil misiniz?" / "Bekleme listesine katılın" |

### 5.2 Published prices band

bandLabel "Today's published values" / "Bugün yayımlanan değerler"; published "Published <date>" / "<date> tarihinde
yayımlandı"; publishedEmpty "No series has a published day yet." / "Henüz hiçbir serinin yayımlanmış bir günü yok.";
seeAllPrices "See all prices" / "Tüm fiyatlar"; howBuilt "How prices are built" / "Fiyatlar nasıl oluşur"; columns Series ·
Value · As of · Status / "Seri · Değer · Fiyat günü · Durum".

### 5.3 How a transfer works ("How a transfer works" / "Bir devir nasıl işler")

| Step | English | Turkish |
|---|---|---|
| offer | Offer it — Pick the commitment and set your price. | "Teklif edin — Taahhüdü seçin ve fiyatınızı belirleyin." |
| buy | Someone buys it — The buyer presses Buy and answers one sheet. | "Biri satın alır — Alıcı Satın al'a basar ve tek bir sayfayı yanıtlar." |
| consent | The provider says yes in writing — We send the letter; they sign. | "Sağlayıcı yazılı olarak onaylar — Mektubu biz göndeririz; sağlayıcı imzalar." |
| delivered | Delivered, then paid — The provider moves it; the seller is paid. | "Teslim edilir, sonra ödenir — Sağlayıcı aktarır; satıcıya ödeme yapılır." |

### 5.4 Who it is for ("Who it is for" / "Kimler için")

| Segment | English | Turkish |
|---|---|---|
| people | People and one-person companies — Sign-up asks whether it is a company or just you. — Join as yourself | "Kişiler ve tek kişilik şirketler — Kayıt sırasında şirket mi, yalnızca siz mi olduğunuz sorulur. — Kendi adınıza katılın" |
| teams | Finance and platform teams — Transfer a commitment you won't use, or buy capacity sooner. — How a transfer works | "Finans ve platform ekipleri — Kullanmayacağınız taahhüdü devredin ya da kapasiteye daha erken ulaşın. — Bir devir nasıl işler" |
| providers | AI providers — Nothing moves without your written consent. — Enrol as a provider | "Yapay zekâ sağlayıcıları — Yazılı onayınız olmadan hiçbir şey hareket etmez. — Sağlayıcı olarak kaydolun" |

### 5.5 What we never do ("What we never do" / "Asla yapmadıklarımız")

- "We never hold your money." / "Paranızı asla tutmayız."
- "We never ask for or keep your keys or credits." / "Anahtarlarınızı ya da kredilerinizi asla istemeyiz ve saklamayız."
- "Nothing moves without the provider's written consent." / "Sağlayıcının yazılı onayı olmadan hiçbir şey hareket etmez."
- "We never name a price for you." / "Sizin yerinize asla fiyat belirlemeyiz."
- link "Fees" / "Ücretler"

### 5.6 Questions (the landing FAQ)

| Q (EN) | A (EN) | Q / A (TR) |
|---|---|---|
| Is it allowed by my provider? | Only with their written consent. We send them the letter, and nothing moves until they sign. | "Sağlayıcım buna izin veriyor mu?" / "Yalnızca yazılı onayıyla. Mektubu biz göndeririz; imzalayana kadar hiçbir şey hareket etmez." |
| Who holds the money? | A licensed payment provider holds it. The seller is paid after delivery. We never hold it. | "Parayı kim tutar?" / "Lisanslı bir ödeme kuruluşu tutar. Satıcıya teslimattan sonra ödenir. Parayı asla biz tutmayız." |
| What does it cost? | The seller pays a share when a transfer completes. Nothing is charged before that. | "Ücreti ne kadar?" / "Satıcı, devir tamamlanınca bir pay öder. Öncesinde hiçbir ücret alınmaz." |
| Can a person join? | Yes. When you sign up, choose "Just me" instead of a company. | "Bir kişi katılabilir mi?" / "Evet. Kaydolurken şirket yerine "Yalnızca ben" seçeneğini seçin." |
| Where do prices come from? | From completed transfers, entered in the index. The method page shows how each price is built. | "Fiyatlar nereden gelir?" / "Tamamlanan devirlerden; her biri endekse işlenir. Yöntem sayfası her fiyatın nasıl oluştuğunu gösterir." |

### 5.7 Closing section

- Title: "Bring the commitment you won't use." / "Kullanmayacağınız taahhüdü getirin."
- Prices e-mail: "Get new published prices by email on Mondays." / "Yeni yayımlanan fiyatları pazartesi günleri
  e-postayla alın."; button "Email me the prices weekly" / "Fiyatları bana haftalık e-postayla gönderin"; note "One email a
  week. Stop it any time." / "Haftada bir e-posta. İstediğiniz zaman durdurun."; confirmation "Check your inbox" — "If the
  address is valid, a link is on its way. Press it to confirm."

### 5.8 Other built copy worth reusing (verbatim)

- Desk/broker statement: "T&E acted as broker, never as principal", signed by the desk lead, valid 90 days (Walkthrough
  step 12).
- Buy sheet: "The provider must approve this transfer. You pay when it does." (Walkthrough step 7)
- Seller question: "Anything unusual about where this capacity came from?" (Walkthrough step 5; ADR-0016 §7)
- Sell button: "Put it on offer"; sale state words: "On offer", "Buyer found", "Paid", "Complete" (Walkthrough).
- Follow switches: "Tell me when this is offered" / "Tell me when this is requested" (ADR-0016 §10).
- Unchecked commitment: "Not checked yet — it can still be sold."; checked: "Checked by {name} on {date}." (ADR-0014 amendment §6)
- Index honesty line when few trades: "Below threshold: this draft publishes as a flagged assessment" / button "Publish as
  assessment (flagged)" (Walkthrough step 16).
- Series provenance line: "Based on N transactions from N counterparties" (Walkthrough step 3; ADR-0011 quotes "Based on {n}
  transactions from {m} counterparties").
- Activity chart gap: "The current week's count appears once the week has closed." (ADR-0011)
- Report block 6 label: "List-price comparison, not a market index" (Debt #21).
- Carve-out notice to a provider: "Consent to this transfer is recorded under the standing carve-out you signed on {date}.
  No answer is needed. If this transfer is outside it, tell T&E." (Plan-R3R4 Part 2 designs)
- Empty inbox: "Nothing needs you." / "Sizi bekleyen bir şey yok." (Plan-v4.1 §1.4)
- Sign-up free-mail note: "No company domain, so we check the registry." / "Şirket alan adı yok; sicili kontrol ederiz."
  (Plan-R3R4 Part 1 D3)
- Passkey button: "Use a passkey" / "Geçiş anahtarı kullan" (STOP2 #1)

---

## 6. Business-relevant rules and figures carried in the build

All figures copied exactly; "untagged" where the source gives no provenance tag.

### 6.1 Fees and money

| Figure | Value | Tag | Source |
|---|---|---|---|
| Fee rates (open founder input) | "10/8/8+2" | [EST], `founderInput: true` | ADR-0003 "Open founder inputs" (`content/facts.ts` `fee.*`) |
| Launch fee waiver | "The first-three fee waiver" (`fee.waiver.launch_first_three`) | founder input, open | ADR-0003 |
| On-screen rendering of founder-input figures | words "Not final" (founder decision F4, 24 Sep 2026) | — | ADR-0003 amendment |
| Who pays (public copy) | "The seller pays a share when a transfer completes. Nothing is charged before that." | — | Landing-EN `questions.cost` |
| Fee invoicing | "fee invoiced apart, never netted" | founder answer 11 Oct | Plan-R3R4 Round 4 |
| Tax on the fee (pending founder) | "the fee is the NET and KDV is added on top (a TR party pays fee × 1.20)" | untagged; orchestrator decision pending | ADR-0017 §3 decision 12 (a) |
| Stripe invoice payment term (draft) | 30 days (`STRIPE_DAYS_UNTIL_DUE`) | untagged; pending F9 | ADR-0017 §3 decision 12 (c); Connect-list row 21 |
| Payout deadline | "payout within 28 days" / "release ≤ 28 days" | rule | ADR-0016 §7; Plan-R3R4 |
| Day-28 refund clock | day 21 Sev-3 + desk row; day 26 Sev-2; day 28 not released → automatic refund unless a halt (then Sev-1 + two-person "refund now") | untagged; F7 default | ADR-0017 §3 decision 5 |
| First-payout hold | 24 hours on a newly added payout account | rule (corpus 08 §6) | Debt #86; ADR-0016 consequences |
| Buyer pays when | at provider consent ("You pay when it does.") | rule ADR-04 | ADR-0003 #4; Walkthrough |
| Currencies | USD rendered "$1,250,000.00"; TRY rendered "TRY 1,250,000.00"; TRY only between two Turkish parties | rule | CLAUDE-app rule 3; ADR-0016 §7 |
| Committed-rate sanity bounds | floor 0.2, ceiling 1.5 × list rate | [EST], founder-input | ADR-0014 amendment §4 |
| Withdrawn-after-match buyer cost | a fee-schedule row | [EST] | ADR-0003 #18 |

Other revenue lines referenced but **not yet billed**: index history licences (machine-readable history API, redistribution)
and Register tier billing — "tables + gates only, no payment" (Debt #7; ADR-0011). Desk-deal fee invoices exist in the
model (ADR-0017 §3 decision 12).

### 6.2 Price screening, index and governance

| Rule | Value | Tag | Source |
|---|---|---|---|
| Price floor (list-rate comparator) | "60%-below floor (`ratio < 0.40 ⇒ red`)"; second red limb "P < 0.45 × seller's own attested rate" | untagged (corpus 08 §2.4) | ADR-0003 #2 |
| Bands once an index exists | "green ≥0.65 · amber 0.45–0.65 held with distress attestation, 4-business-hour review, 20% cap · red <0.45" | untagged (corpus 08 §2.4) | ADR-0003 #2 |
| Empty allowed price range | refuses; no desk waiver | decision | Debt #16; ADR-0017 D9 |
| Market-activity disclosure (k-rule) | money value shown only where a week has "≥ 5 distinct sellers AND no seller exceeds 30% of that value" | untagged (house k, 0020) | Plan-v4.1 §9.3 |
| Proposed oversight control O-1 | "publish a new value only when at least three new prints entered the window, or hold the value" — still OPEN | — | ADR-0011 |
| Oversight committee composition | "majority independent of venue and panel, ≥1 `no_venue_volume_interest`, providers < 50%" | rule (GOV2) | ADR-0003 #16 |
| Index entity requirement | registration number, incorporation date, independent chair required before the first unflagged point | rule (GOV1) | ADR-0003 #16 |
| Staff trading prohibition | every T&E staff / index member needs a trading-prohibition record "≤365 days old" | rule | ADR-0003 #9 |
| Staff/index separation | a user may not be in both T&E staff and the index administrator | rule | ADR-0003 #9; CLAUDE-app rule 13 |
| Index demo naming | "Index" kept on seeded history; "Assessment" only when too few trades | founder 11 Oct | Debt #85 |
| Chart audience | every verified customer (KYB T1+) | founder 25 Sep | ADR-0011 |
| Quote validity (RFQ) | 48 hours from reveal | rule (corpus 20 §4) | ADR-0003 #12 |
| Transaction-monitoring threshold TM5 | "70 % of a seller's 30-day volume" | untagged; cited to corpus panel/product.md:138 | Plan-R3R4 Part 2; Debt #18 |

### 6.3 Time limits and other operational facts

| Fact | Value | Source |
|---|---|---|
| Authority review after T1 | two business days; trading waits | ADR-0017 §2 Q2 |
| Lost-phone recovery | video check + 72-hour hold; one open, three a month | ADR-0017 D16 |
| Broker statement validity | 90 days | ADR-0016 §7 |
| Buyer confirmation (desk deals) lapse | two business days | ADR-0003 amendment |
| Amber low-price review | 4 business hours (compliance) | ADR-0003 #2; Plan-R3R4 Part 3b |
| Lead (contact/waitlist) retention | 12 months | ADR-0016 §9 |
| Signed source declaration retention | 8 years | Plan-R3R4 Part 3b |
| Weekly prices e-mail | Mondays 07:00 UTC; double opt-in; one-click unsubscribe | Plan-R3R4 Part 2 designs |
| Report link validity (demo) | 13 days | Walkthrough §2 |
| Pending passkeys per person | at most ten (design bound, "not a corpus figure") | ADR-0017 D11 |

---

## 7. Regulation, trust and guardrails as built

### 7.1 Trust principles enforced in the product

- "T&E never holds credits, keys, funds or a provider account." A pasted inference key is refused and discarded (CLAUDE-app
  rule 14; Walkthrough step 4: an `sk-ant-api03-…` key is "refused `request_path_key`; only the prefix is kept").
- Provider consent in writing before anything moves; consent → delivery → settlement order enforced (ADR-0016 §7).
- Funds held by a licensed payment processor, "marketplace split, T&E instructs" (Plan-R3R4 Round 4 answers).
- Every figure carries provenance (quality, source kind, counts, timestamp, method link) reachable on hover/tap; "Amber"
  colour means a transacted price "and nothing else — a truth claim, not a style choice" (CLAUDE-app rules 1, 7; ADR-0005).
- No third party reaches the user's browser: no analytics, no CDN, no CAPTCHA, no embedded vendor page (CLAUDE-app rule 8).
- No customer-facing answer reveals that another company or person is a customer ("no existence oracle") (ADR-0013 J31).
- Explicit consent tick before every video (biometric) check — "the one KVKK/GDPR step that cannot be simplified away"
  (ADR-0013 J32).
- Staff least privilege: the desk never reads sanctions results, screening or case files; officers see counts, not names
  (ADR-0012; CLAUDE-app checklist).
- Index barrier: index data readable only by the index administrator and the regulator (CLAUDE-app rule 13).
- Regulator gets a read-only view of everything relevant ("no form anywhere") (Walkthrough step 18).
- Audit chain: hash-linked audit log; archive planned on S3 Object Lock (compliance mode) (ADR-0003 #5; ADR-0017 decision 9).
- Two-person (four-eyes) checks on money-sensitive changes (payout destination, refunds under a halt) (Walkthrough step 13;
  ADR-0017 decision 5).
- KYB tiers T1/T2/T3; founder default F6: "T1 clears automatically on GREEN with no hit or PEP; T2, T3, RED and hits go to
  the compliance queue" (ADR-0017 decision 6).
- Data residency plan: EU Frankfurt for hosting, database and storage (F1) (ADR-0017 decision 13).

### 7.2 Regulatory/legal items named in the build (none yet resolved by counsel)

From F31 and the connect list: İYS (Turkish commercial-message register), VERBIS + KVKK cross-border standard contracts,
privacy/terms/KVKK/cookie texts, which document kinds need qualified e-signature or written form, Decree 32, KDV and export
exemption; Law 6493 (counsel to confirm "instructing is enough" for the iyzico marketplace); MASAK lists 6415 and 7262
(sanctions coverage); GİB e-Fatura registration; KVKK 72-hour incident notice in the runbook (ADR-0017 §3 F-table,
decision 13; Connect-list rows 8, 16, 18, 22, 38).

### 7.3 Copy guardrails (for any deck or one-pager)

- **Forbidden-string groups** enforced in both languages: "Howey, accounting-compulsion, price-led, credit-transfer,
  grey-market register, dealer language, competitor naming, retired positioning, house style, placeholders" (ADR-0003 #19).
- **Operating-status claims (group G)** — "we operate / we clear / we publish an index / our members / benchmark" — are
  allowed only in the index and desk areas of the app (ADR-0003 #19). For external material this means: do not say "we
  operate an exchange", "we clear", "our members", or call anything a "benchmark"; say "we are building".
- "exchange" as a common noun is allowed only in the vendor phrase "Azure reservation exchange" (ADR-0003 #19).
- Turkish denylist seed (founder [EST], pending counsel): "getiri · yatırım · garantili tasarruf · ikinci el · indirim ·
  tasarruf edin" (ADR-0003 #19). Debt #10: counsel still supplies the full TR list (Counsel stage).
- **Replaced words (founder Q3, 11 Oct)**: "corridor" → "allowed price range"; "desk-brokered" → "arranged by the T&E desk";
  "mirror intermediation" → "own-use pledge" (ADR-0017 §2 Q3).
- **No role jargon**: never "officer"; Seller / Buyer / Trader (ADR-0016 §5). Personal accounts never read "company" or
  "organisation" (ADR-0013).
- **Names by purpose, not jargon** ("Weekly review", not "Friday sheet") (Mem-simple).
- "reference" never "last price" (Plan-v4.1 §5); the report says "List-price comparison, not a market index" (Debt #21).
- **Never invent a figure**: "If data is missing, render the em dash and leave it." (CLAUDE-app rule 2). Founder-input figures
  say "Not final" (ADR-0003 amendment).
- Visual rules a deck should respect for brand consistency: no coloured container edges, no underlines as design, no AI-slop
  fingerprints, calm "Apple-style" typography (CLAUDE-app rule 6; Mem-apple). Amber only for transacted prices; green/red
  only for direction (ADR-0008).

---

## 8. Demo set (what can be shown live today)

"Eight organisations, 20 people. Every account uses the same password" (Demo-accounts). All names, companies and e-mail
domains are **fictitious demo data** (`.example` domains). The demo uses real provider brand names as labels (e.g. an org
called "Microsoft Azure (provider portal)") — this is demo seed only and implies **no partnership**.

| Demo organisation | Shows | People |
|---|---|---|
| Northwind Systems Inc | Team (English) | Owner, Trader, Viewer |
| Anadolu Enerji A.Ş. | Departments, Turkish, pays in lira (Üretim, Ticaret) | Owner, Admin, Seller, Buyer, Finance |
| Bosphorus Yazılım A.Ş. | Just me (Turkish) | Owner |
| Nilay Aksoy | Personal (Turkish) | Owner |
| Microsoft Azure (provider portal) | AI provider portal | consent authority, engineer |
| Token and Exchange | T&E staff | desk, desk lead, compliance, ops admin, CEO |
| Exchange of AI Index Administration | index team | index admin, independent chair |
| Regulator (read-only) | regulator | reader |

- "A demo in ten steps — One trade, start to finish." (Demo-accounts): Just-me owner adds a commitment and puts it on offer →
  Departments buyer presses Buy → provider approves in writing → provider engineer records delivery → ops runs the jobs
  ("Nothing runs the scheduled jobs on its own here") → seller sees Paid, then Complete → index admin accepts, prints and
  publishes → personal account sees the point on the chart → departments → trader sells and buys from one seat.
- The 20-minute walkthrough (Walkthrough) has 21 steps across every seat, including the signed report link + PDF, the
  refused pasted key, contact/waitlist, enquiries, governance, regulator, bootstrap and the Turkish TRY transfer.
- Seed facts (Walkthrough §2, untagged demo data): Series A "10 prints, 10 published days"; Northwind's Azure offer
  "listed, posted at ask 95.0000000000"; sell example "units (10), the price (96)".
- The walkthrough document's credentials table lists 28 seats (the 20 demo people plus 8 "coverage" seats added only by the
  test "gate" scenario) (Walkthrough §1).
- One applicant waits to join: "Rosalind Beck (Cartwright Analytics Ltd)" (Demo-accounts) — fictitious.
- Known "not enough data" states in the demo, by design: market activity (fewer than five sellers), the provider briefing
  and the digest decile (fewer than five organisations) (ADR-0016 consequences).
- Desktop deliverables already produced: Stop2-Screens.zip (33), Landing-Screens.zip (21), Demo-Accounts.pdf,
  Exchange-of-AI-User-Guide.pdf (edition 2), Exchange-of-AI-R4-Part1-BeforeAfter.zip (Mem-state; STOP1).

---

## 9. HONEST STATUS — what is real, what is mock, what waits (13 Oct 2026)

### 9.1 Real (built and working on the build machine)

- The complete application: customer areas (Home, Commitments, Market, Prices, Spend/Reports, Settings), provider portal,
  desk, compliance, index administration with governance, regulator view, admin, public landing/prices/contact/legal pages,
  in **English and Turkish** with identical number strings (CLAUDE-app; ADR-0016; ADR-0017).
- Accounts, sign-up (one screen on a phone), two-step, **passkeys**, lost-phone recovery (on the mock video check) (ADR-0017 §2).
- The whole transfer lifecycle on mocks: sell, buy, consent letter, consent, delivery, settlement, proof pack, index print
  and publish (Walkthrough).
- Runs on the **real date** (demo clock is opt-in) (ADR-0016 §1).
- **Two live-ready services** (built and proven without a key, waiting only for the switch): **FX of record** from the
  Turkish central bank (TCMB) daily XML with an ECB cross-check (public feeds, no account), and **first-party simple
  e-signature** (database-only, no vendor) (Connect-list, State at stop 3; rows 11, 23).
- **Two sandbox-proven rows**: passkeys on each domain (row 44) and the Turkish-locale database CI job (row 49) (Connect-list).

Build-quality figures (untagged; build measurements):

| Measure | Value | Source |
|---|---|---|
| Debt register | rows 1–92: **0 open**; 78 struck with a dated citation, 10 at Vendor stage, 1 at Counsel stage (#10) | STOP2 "The register at the end" |
| Connect list | 49 rows: **2 live-ready, 2 sandbox-proven, 45 mock, 0 live** | Connect-list "State at stop 3"; ADR-0017 §3 |
| Strict page budgets (Round 4 Part 2 close) | "69 pages · 80 sheets · 366 measurements · 0 failing" in both locales | Mem-state 12 Oct 15:15 |
| Journey tests (slot 8, full run after last code lane) | "EN journeys + a11y: 657 passed, 50 skipped by design; TR set …: 222 passed" | STOP2 "Proof" |
| Round 3 gate | "e2e 1094+513 passed, a11y, golden, db, perimeter … lint, types" — green | Mem-state Round 3 |
| After-sweep screenshots (Part 1) | "123 rows · 984 shots · 0 findings" | STOP1 |
| Page census / ceiling | census 55 pages, ceiling 51 (founder's line F3 for four legal pages) | ADR-0017 §3 decision 13 |
| Database migrations a deploy needs | "157 files in all" | ADR-0017 "What a deploy of this round needs" |
| Scheduled jobs | 41 crons on Vercel (34 at end of Part 2) | ADR-0017 same section |
| Customer routes after the v4.1 workspace plan | "53 customer routes → 25 pages + 4 CSV handlers" (plan target, 22 Sep) | Plan-v4.1 §1 |

### 9.2 Sandbox / mock (looks real in the demo, is not real)

- **Payments** (USD via Stripe Connect; TRY via iyzico marketplace): money path, intents, refunds, reconciliation built on a
  **mock processor**; "no processor is real before stage F, so no real money moves" (ADR-0017 consequence 5; Connect-list
  rows 17–20).
- **Identity / KYC / KYB / liveness / sanctions** (Sumsub): built over complete request shapes, every call stubbed until
  stage E (Connect-list rows 12–15).
- **E-mail, Slack, pager** (Postmark, PagerDuty): queue and dispatcher built, calls stubbed until stage D (rows 6–10). The
  weekly prices e-mail is built but cannot be delivered (row 34).
- **Provider connectors** (Anthropic, OpenAI admin APIs; Azure, AWS, GCP keyless grants) and attestation: built, replayed
  from **synthetic** fixtures, every call stubbed until stage H (rows 25–33).
- **Invoicing** (Stripe Invoicing; Paraşüt e-Fatura/e-Arşiv for Turkey): built on synthetic fixtures, stubbed until stage G
  (rows 21–22).
- **Storage, secrets, audit archive** (AWS S3, KMS, Object Lock): built, stubbed until stage C (rows 3–5).
- **Hosting/database** (Vercel, Neon): deploy workflow written, never run (rows 1–2). Domain proof: real adapter not built
  (row 37 stays mock).
- Every "signature" in Rounds 1–3 was "a tick that writes a hashed document and an audit row, not a legal e-signature"
  (Debt #13); the first-party simple e-signature is now live-ready, qualified e-signature only if counsel requires (row 24).
- **Demo data is fictitious**: companies, people, prices, prints and series are seed data (Demo-accounts; Walkthrough).
- **Personal legal texts are provisional**: signable only on the mock bundle; "a production build refuses
  `personal_texts_pending` until counsel approves them" (ADR-0017 §2 Q1).

### 9.3 Not yet run / not yet done (stated by the build itself)

- "**Not yet run, and so not claimed.** The end-of-round gate (stage I): the full e2e in EN and TR, the accessibility run,
  the database suite, the golden run … and `next build`." (ADR-0017 "What a deploy of this round needs")
- The demo database is behind the code (needs a rebuild at the gate) (Mem-state; STOP2 "Where things stand").
- STOP3 founder message is a **draft** ("grows per batch; final after batch 6 + the gate") (STOP3 title).
- Performance at scale is an open problem: at 1M usage rows in one tenant the worst page read (Sources) had "p95 20.93 s;
  Reports 13.87 s; Prices 10.47 s; threshold 1.5 s" — verdict PARTITION, fix pending the founder's line; the 50M-row run
  waits for a Neon branch (Debt #6; Connect-list row 41). Untagged (build measurement).
- The code is "uncommitted (not a git repo)" (Mem-state, resume notes) — an engineering-process risk worth knowing.
- Turkish native review of the round's copy (205 keys at the time of writing) is with the founder (ADR-0017 §2).
- User guide edition 3 is still to do (STOP2).

### 9.4 What waits on the founder: F1–F31 (verbatim list, ADR-0017 §3; Plan-R3R4)

**Decisions:** F1 region EU Frankfurt · F2 domain + subdomains (`app`, `staging`, `status`, `files`) · F3 line for the four
legal pages (given 11 Oct) · F4 TR payee in the USD book · F5 Anthropic/OpenAI admin keys under the GET-only allowlist or
CSV-only · F6 T1 auto-clear on GREEN · F7 automatic refund at day 28 · F8 who carries a negative Express balance /
post-release disputes · F9 accountant + e-invoice integrator (default Paraşüt) · F10 TCMB rate side and day.

**Accounts:** F11 GitHub Environments · F12 Vercel Pro team, two projects · F13 two Neon projects + API key · F14 DNS · F15
Sentry · F16 Better Stack · F17 AWS · F18 Postmark + sender DNS · F19 PagerDuty · F20 Slack test webhook · F21 Sumsub sandbox
(+ level setup call + sanctions coverage letter) · F22 Stripe test mode with Connect profile + iyzico sandbox (+ three
written questions to iyzico) · F23 Paraşüt test company · F24 T&E's own provider accounts.

**Go-live:** F25 **the US and TR companies with bank accounts** · F26 Stripe live · F27 iyzico live marketplace contract
(counsel: instructing is enough under Law 6493) · F28 Sumsub production + DPA · F29 Postmark production · F30 Paraşüt live +
GİB e-Fatura registration · F31 counsel (İYS, VERBIS + KVKK cross-border standard contracts, privacy/terms/KVKK/cookie
texts, which document kinds need qualified e-signature or written form, Decree 32, KDV + export exemption).

"Nothing in stage B starts without" F2, the domain (ADR-0017 F-table). Rule: "I never create accounts"; keys go only into
Vercel/GitHub Environments or the local `.env` (Plan-R3R4).

### 9.5 The path to live (stages, ADR-0017 §3; Connect-list "Stages")

A (seams, no key) **done** → B platform (F11–F16) → C AWS (F17) → D mail, pager, Slack (F18–F20) → E identity on Sumsub
(F21) → F payments on Stripe and iyzico (F22) → G invoicing (F23) → H connectors and attestation (F24) → I end-of-round gate
→ J go-live one row at a time (F25–F31). "Stages B to H are independent once A is done."

Example live proofs the build defines (Plan-R3R4 Part 3): "Stripe collect $1 own card → own connected account → release →
refund, recon clean; Sumsub own KYC GREEN; Postmark reset mail with DKIM pass; Paraşüt e-Arşiv to T&E itself with an ETTN;
Anthropic ingest within 0.5 % of the console."

### 9.6 Risks the build itself lists ("to answer, not assume", ADR-0017 §3)

"Stripe and Turkish payees (F4) · iyzico 3-DS and off-session · card limits against B2B tickets (row 20) · admin keys against
Invariant 16 (F5) · Express liability (F8) · Sumsub MERSIS coverage (the F21 letter) · Vercel's response-size limit on
downloads · cron count per plan · Postmark's unsigned webhooks · no sandbox for provisioned-throughput attestation (pilot
fixtures) · KVKK cross-border for every processor (F31)." Also: "Stripe cannot take direct charges on a Turkish connected
account (to verify)" (decision 5); value differencing of published index values accepted by the founder, with O-1 open
(ADR-0011); the 1M-row performance result (Debt #6).

---

## 10. How the product is being built (team/process facts visible in the sources)

- The founder directs; the code is written by AI coding agents in "lanes", routed by level: "Sonnet for easy … Opus when
  Sonnet cannot … Fable only when Opus cannot" (founder rule, 9 Oct 2026; ADR-0016 §13; CLAUDE-app "Working with agents").
- Founder "stops" after each phase with screenshots and decision lists (STOP1–3); decisions taken while the founder is
  away are recorded as reversible "pending the founder's line".
- Build machine: 8 GB RAM, which limits parallel work (Mem-state 11 Oct).
- Stack facts a business reader might need: web app (Next.js/React, TypeScript), PostgreSQL, hosted plan Vercel + Neon in
  EU Frankfurt (ADR-0001; ADR-0017).
- No team members beyond the founder are named in my sources; all names in the app are demo personas.

---

## 11. Conflicts and supersessions found

1. **Colour: provenance-only vs directional.** 18 Sep founder decision "colour keeps meaning provenance … directional
   green/red declined" was **superseded 22 Sep 2026** by ADR-0008 (up green, down red, flat grey) (Mem-overhaul; ADR-0008).
2. **Theme:** ADR-0004's palette (18 Sep) superseded by ADR-0006 stock theme (19 Sep), which ADR-0010 (24 Sep) in turn
   widened (provider identity hues, one accent, state chips).
3. **Mode graduation:** corpus 20 §4 (desk → RFQ → posted only after ≥10 attested listings and ≥5 active buyers) is
   **overridden** by ADR-0015 (9 Oct 2026): posted is the default.
4. **Second-person commitment check:** ADR-0014 (24–26 Sep) made selling wait for every term and verification;
   **superseded for selling** by the ADR-0014 amendment (9 Oct 2026): only two terms gate a sale; verification still needed
   for the index.
5. **Roles:** "signing officer / buyer officer" (ADR-0003 #9, 14 Sep) → on screen "Seller / Buyer" + new "Trader"
   (9 Oct 2026, ADR-0016 §5). Owner-grant amendment (24 Sep) corrected 26 Sep (only owners appoint money authority).
6. **Demo switch:** ADR-0003 #11 had a dev-only demo seat switch; **removed 25 Sep 2026** by founder ("It will look bad.").
7. **Demo clock:** pinned 14 Sep 2026 epoch (Rounds 1–2) → real date default from 9 Oct 2026 (ADR-0016 §1). The walkthrough
   document still prints "Business clock: 2026-09-14T09:00:00Z (the demo clock)" — it was generated under the demo clock.
8. **Demo size:** 30 orgs / 65 users → 8 orgs / 20 people (9 Oct 2026; Plan-R3R4 Part 4b).
9. **Demo index label:** Round 3 plan said "a demo trade publishes as 'Assessment'" (Plan-R3R4 founder decisions 9 Oct);
   **superseded 11 Oct 2026**: "keep 'Index'" (Debt #85; Mem-state).
10. **Index publish action wording:** Walkthrough step 16 describes "Compute window → Publish unflagged / Publish as
    assessment (flagged)"; Demo-accounts step 7 says "Record today's calculation, then Publish… › Publish unflagged";
    ADR-0017 D13 (12 Oct, later) makes it one press "Publish today's value". Latest = ADR-0017.
11. **Hard rule 8 ("zero third-party network requests … every integration mocked")** replaced **13 Oct 2026** by ADR-0017 §3
    (no third party reaches the browser; vendors reached server-side through adapters).
12. **Standing carve-out as consent:** Round 3 "read, not relied on" (ADR-0015 §6; ADR-0016 out of scope) → **built** in
    Round 4 Part 2 (ADR-0017 D12): a covering carve-out stands as consent.
13. **Personal accounts selling/buying:** blocked (Debt #82, D11) → allowed on mocks with provisional texts (founder Q1, 11 Oct).
14. **Charts audience:** corpus 05 §5 (history is a licensed feed) **amended for the screen** by ADR-0011 (25 Sep): on-screen
    history for every verified customer; machine-readable history remains licensed.
15. **Landing copy vs reality (not a contradiction, but a caution):** the landing FAQ says "A licensed payment provider holds
    it" in the present tense, while no payment processor is connected (Connect-list rows 17–18 mock). A deck must frame this
    as the design ("will be held by"), not as an operating fact.
16. **Stop-3 message vs ADR:** STOP3 is a draft that says the SEAMS lane is "running"; ADR-0017 §3 (later, "FINAL for stage A,
    13 Oct 2026") records it done. Latest = ADR-0017 and Connect-list.
17. **Page ceiling** rose 43 → 45 (Round 3) → 47 (Part 2) → 51 (Part 3) by founder lines (Plan-R3R4; ADR-0017).

---

## 12. Open questions a deck needs that these sources do NOT answer

1. **Final fee rates.** Only "10/8/8+2" [EST, founder input, "Not final"] exists; which party pays which share, and the
   launch "first-three" waiver terms, are not settled (ADR-0003). Whether KDV is added on top is pending (ADR-0017 decision 12).
2. **Legal entities:** "nothing incorporated yet"; the US and TR companies (F25) do not exist; no entity names, jurisdictions
   or dates.
3. **Domain:** F2 not given (the brand domain exchangeof.ai is not confirmed as acquired in my sources).
4. **Launch date / go-live timeline:** no dates for stages B–J.
5. **Pilot customers or providers:** none named; strong attestation needs "a pilot customer's fixtures" (ADR-0017 F24).
   Whether any AI provider has agreed to consent to transfers is not stated.
6. **Counsel:** no counsel engaged or named; all legal texts pending (F31; Debt #10).
7. **Team** beyond the founder: not in these sources.
8. **Traction:** no real users, waitlist counts, enquiries or revenue in these sources (the landing beacon counts views only;
   return-visit metric not built — Debt #87).
9. **Funding / the raise:** nothing in these sources.
10. **Market size, competitors:** not in this slice's sources.
11. **Performance at scale:** the fix for the 1M-row result is pending the founder's line (Debt #6).
12. **Provider stance:** AWS Bedrock provisioned throughput is "refused in writing" (ADR-0015); stances of Azure, Google,
    Anthropic, OpenAI and neoclouds are not stated here.
13. **Oversight control O-1** (publish only with ≥3 new prints) is still open (ADR-0011).
14. **F4/F8 answers:** whether a Turkish payee can be paid in USD, and who carries disputes/negative balances.
