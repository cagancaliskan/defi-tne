# S8 · THE NETWORK — açık-ağırlık P2P çıkarım pazarı, onaya sunulan plan

**Sürüm:** 0.1 (onay taslağı)
**Hazırlandı:** 4 Eylül 2026
**Durum:** **PLAN — build yok.** Bu döküman onaylanmadan tek satır kod yazılmayacak (§13'teki kararlar kapanmadan başlanamaz).
**Yoldaşları:** `00-scenarios-overview.md` (S1–S7; bu döküman S8'i ekler) · `../docs/03-legal-and-regulatory-playbook.md` (on yasak) · `../docs/08-trust-fraud-and-risk-playbook.md` (tehdit etiketleri TS/TD/TB/TP/TC) · `../research/fungibility.md` Part B (doğrulama primitifleri) · `../research/00-digest.md` §A–§C (sağlayıcı şartları, yaptırım, gri piyasa)

**Kaynak disiplini:** Korpusla aynı etiketler — `[HARD]` birincil kaynaktan doğrulanmış · `[MED]` ikincil kaynak · `[SOFT]` yorum · `[EST]` tahmin · `[VERIFY]` build'den önce doğrulanacak · `FLAG` korpusun söylemediği, kararı senin olan yer. **Uydurulmuş rakam yok; emin olmadığım her sayı etiketli.** Bu döküman 4 Eylül 2026'da, korpusun 27 Ağustos tarihli haliyle tutarlı yazıldı; ikisi çelişirse korpus kazanır ve çelişki §12'ye loglanır.

---

## 0. Tek paragraf

**Ne:** Kendi GPU'sunda açık-ağırlık model (DeepSeek, Qwen, GLM, Kimi, gpt-oss, Gemma sınıfı) çalıştıran operatörlerden, doğrulanmış çıkarım kapasitesini token başına satın alıp; alıcıya bizim ürettiğimiz API key ile, OpenAI-uyumlu tek endpoint üzerinden, TL faturalı ve model-kimliği kanıtlı olarak satan bir ağ. **Alıcı deneyimi, 4 Eylül'de tarif ettiğin deneyimin aynısı** (bizim key, token başı ödeme, "normal AI gibi kullan"). **Değişen tek şey arz:** başkasının aboneliği değil, operatörün *sahip olduğu* donanım ve *lisansı izin veren* ağırlıklar. Bu yüzden S2'nin "sağlayıcı evet demeden sıfır gelir" bağımlılığı burada yok — ihlal edilecek bir sağlayıcı sözleşmesi yok.

**Neden bu, S2'den farklı olarak kurulabilir:** Kapalı modelde doğrulama istatistiksel bir tahmin problemidir ve TEE bile "hangi ağırlık" sorusunu markaya bağlayamaz (`fungibility.md` B4, "critical limitation"). Açık ağırlıkta model kimliği = ağırlık dosyalarının hash'i. Referans ağırlıklar bizde, referans çıktı bizde, TEE attestation'ı hash'e bağlanabilir. **Korpusun "yapısal olarak kapalı modelde mümkün değil" dediği şey, açık ağırlıkta bir mühendislik işidir.** S4 (Verifier) burada ayrı bir ürün değil, ağın çekirdeği.

**Ne değil:** Abonelik/hesap/credit aracılığı değil (korpus §A–§C, doc 03 kural 2, 8, 9 aynen geçerli). Kripto/token değil (kural 5, 6). Forward/futures değil — Türk tüzel kişisinden vadeli ürün yok (doc 03 §4 SPK). Kapalı model servis etmiyor, hiçbir koşulda.

**Dürüst sınır, baştan:** Kapalı frontier modellerin (Claude/GPT/Gemini) liste fiyatının altına inen "ucuz AI" **değil.** Sattığımız şey: aynı açık-ağırlık modelin merkezi sağlayıcılara **eşit veya daha ucuz**, artı TL fatura, artı kanıtlı model kimliği, artı istenirse Türkiye'de kalan veri. Alıcının "Claude yerine" alacağı şey değil; "DeepInfra/Together/OpenRouter yerine" alacağı şey.

---

## 1. Bu neden S1–S7'ye eklenmeye değer

| | S2 Marketplace | **S8 Network** | S4 Verifier |
|---|---|---|---|
| Arz | Sağlayıcı taahhütleri (izin gerekir) | **Operatörün kendi GPU'su + açık ağırlık** | — (ürün değil, hizmet) |
| Sağlayıcı "evet"i gerekir mi | **Evet** | **Hayır** | Hayır |
| Model kimliği kanıtı | İstatistiksel, TEE markaya bağlanamaz | **Hash + TEE + istatistiksel** | İstatistiksel |
| İlk gelir | 12–18 ay | **8–12 hafta** `[EST]` | 4–6 ay |
| Reg. yüzeyi | Yüksek (CEA, MTL, ToS) | **Orta** (KVKK, KDV/stopaj, 6563, lisanslar) | Sıfır |
| S1'e katkısı | Print üretir (izin sonrası) | **Gün 1'den işlem-çıpalı fiyat serisi** (IOSCO P7) | Doğrulama katmanı |
| Öldüren şey | Sağlayıcı hayır der | Arz kalitesi + merkezi fiyat rekabeti | Vectoral |

**Korpusla ilişkisi:** S8, S2'nin izin bağımlılığını arz tarafını değiştirerek çözer; S4'ü içine gömer; S1'e ilk gerçek işlem verisini verir. **S1'in yerine geçmez.** S1 kapalı-sağlayıcı taahhütlerini ölçer; S8 açık-ağırlık spot çıkarımı satar. İki ayrı piyasa.

**Karar 0 — sıralama (en önemli karar, teknik değil).** Doc 16, Ç'nin 21 gününü Register v0'a ayırıyor; `paket-1-insa.md` bugün (4 Eylül) Hafta 1'in son günü. S8 tam zamanlı ikinci bir build. Doc 05'in uyarısı aynen geçerli: *"the single most likely way this fails is that Layer 2 is more fun than Layer 0."* **S8, Layer 0'dan daha eğlenceli olan şeydir.** Üç seçenek var; §13'te işaretlenecek:
- **(a)** Register v0'ı 21 günde bitir, S8'e W4'te başla (roadmap'teki YC W4 site haftasıyla çakışır — `FLAG`).
- **(b)** Register v0'ı dondur, S8'e pazartesi başla (S1'in üç scan'ı ve YC başvurusundaki çekirdek varlık gecikir).
- **(c)** S8'i yalnızca CF'nin tedarik/hukuk hazırlığıyla (§9 Faz 0) 4 hafta ilerlet, Ç kod yazmadan; W5'te veriyle karar ver. **Tavsiyem (c).** Faz 0'ın çıktısı — imzalı 5 operatör niyet mektubu, PSP onayı, SMMM/counsel cevapları — kod olmadan da S8'in yaşayıp yaşamayacağını söyler.

---

## 2. Hukuki mimari — hangi rolde, hangi para akışıyla

### 2.1 Rol: **principal** (ana yüklenici), aracı değil — ve korpustan loglanmış sapma

Korpus, S1/S2 için "sadece satıcının acentesi ol, asla dealer olma" der (doc 03 §4 e-para çatalı; doc 07 §7.3 *"solicit, route, never make"*). Sebepleri: (i) çok-satıcılı ön ödemeli bakiye = e-para (6493) riski, (ii) Howey "efforts of others", (iii) endeks/venue çıkar çatışması. **S8'de üçü de farklı düşer:**

| Korpus kuralı | S1/S2'de neden | S8'de durum | Karar |
|---|---|---|---|
| Acente ol, principal olma | Çok-satıcılı bakiye e-para olur; RFQ'da dealer olmak Howey'i zedeler | Ön ödemeli bakiye **yalnızca bizim hizmetimize** karşı kullanılır → kapalı devre, doc 03'ün kendi ifadesiyle *"credits redeemable only against T&E's own service are closed-loop and outside the regime."* Howey: alıcı token *tüketir*, kimse kâr beklemez | **Principal.** Operatörden hizmet satın al, alıcıya hizmet sat. Tek statü — doc 03'ün "lisans için acente, vergi için principal olmaz" uyarısı gereği karışık model yok |
| Broker never dealer (doc 07 §7.3) | Endeks yayıncısı dayanak varlıkta dealer olamaz | S8 dealer'dır | **Loglanmış sapma:** S8 ayrı marka ve (ilk kurumsal turda) ayrı tüzel kişi; S1 endeksi kapalı-sağlayıcı taahhütlerini ölçer, S8 açık-ağırlık spot'u satar; S8'in işlem verisi S1'e **çıkar çatışması beyanıyla** girer (IOSCO Prensip 3 — yönetici çıkar çatışmaları; doc 08 §6 lock-down'lar) |
| Never hold credits on ledger (kural 1) | Monex: T&E'nin kontrolünde, satıcının teslim edeceği emtia kredisi | Ön ödeme, kaldıraçsız, finansmansız, **iade edilebilir, devredilemez, süresiz** bakiye; anında tüketim | Kural korunur: **işletmelere postpaid varsayılan**, bireylere düşük tavanlı prepaid; bakiye asla devredilemez, asla takas edilmez |
| Never take custody of funds (kural 3) | MSB / 6493 | Kendi hizmet bedelimizi tahsil etmek para transferi değil; operatöre ödeme = tedarikçi ödemesi | Kural korunur. Escrow yok, cüzdanlar arası transfer yok, "başkası adına" hiçbir tahsilat yok |

**Neden acente/pazaryeri modeli seçilmedi (kayıt için):** iyzico Pazaryeri bireysel / şahıs / Ltd-A.Ş. alt üye işyeri ve hak ediş dağıtımını destekliyor `[HARD, docs.iyzico.com]`; teknik olarak yapılabilirdi. Ama (i) her operatörün alıcıya fatura kesmesi gerekir — bireysel GPU sahibi kesemez; (ii) alıcı tek fatura ister; (iii) her istek farklı node'a gittiğinde "hangi satıcıdan ne aldın" alıcı için anlamsız; (iv) principal modelde teslimat garantisini biz veririz — StubHub FanProtect dersi: **güven sorununu kendin üstlen** (`analogues.md`). Toptan kanalda (§7.2) zaten principal olmak zorundayız. Tek statü ilkesi → principal.

### 2.2 Para akışı

```
Alıcı ──(TL, kart/havale; iyzico veya PayTR)──▶ T&E-Network opco  ──(e-fatura, KDV %20)
                                                     │
                                                     ├─ Operatör ödemeleri: haftalık/aylık, TL, banka havalesi
                                                     │    (operatör e-arşiv fatura keser; rolling reserve ≤14 gün)
                                                     └─ Toptan kanal (OpenRouter vb.): USD, aylık fatura, hizmet ihracı
```

- **Tahsilat:** lisanslı PSP; kart saklama + periyodik tahsilat (ilk işlemde 3DS). Postpaid eşiği: ₺500 veya 7 gün, hangisi önce `[EST — PSP ile netleşir]`. Başarısız tahsilatta anında askıya alma.
- **Ön ödeme (bireysel):** kapalı devre, iade edilebilir, süresiz, devredilemez. Aylık tavan `FLAG` (öneri ₺5.000).
- **Operatör ödemesi:** biz alırız, biz öderiz; iyzico'nun hak ediş dağıtımı kullanılmaz (principal). Rolling reserve ≤14 gün — kural 4'ün 28 gün sınırının içinde.
- **TR↔TR = TL.** Operatör (TR) ↔ biz (TR) TL; alıcı (TR) ↔ biz TL. Yabancı alıcı/kanal USD serbest (Karar 32 m.4/g — doc 03 §4).

### 2.3 Vergi — SMMM/counsel'a gidecek liste (`paket-3-hukuk.md`'ye ek)

| Konu | Ön okuma | Soru |
|---|---|---|
| KDV | Satışta %20; operatörden alışta indirilecek KDV; toptan ihracat **hizmet ihracı istisnası** (KDVK 11/1-a, yararlanma yurt dışında) | İstisna şartları OpenRouter benzeri alıcı için sağlanıyor mu? |
| **9284 sayılı CK — %1 e-ticaret stopajı** | 1 Ocak 2025'ten itibaren *aracı hizmet sağlayıcıların* 6563 kapsamındaki ödemelerde %1 tevkifatı; mal/hizmet ayrımı yok, eşik yok `[MED, KPMG bülteni — VERIFY Resmî Gazete metni]` | **Principal olarak hizmet satın alan bir şirket "aracı hizmet sağlayıcı" sayılır mı?** Sayılırsa operatör ödemelerinden %1 kesip muhtasarla beyan. Sayılmazsa GVK 94 kapsamında başka bir tevkifat doğar mı? |
| Operatörün statüsü | Sürekli GPU hizmeti = ticari kazanç; "vergiden muaf esnaf" hizmet için geçerli değil `[MED]` | Bireysel operatör hangi eşikte mükellef olmak zorunda? Pilotta bireysel kabul edilebilir mi, edilirse gider pusulası + tevkifat mı? |
| **Genç girişimci istisnası** | 2026: 400.000 TL/yıl, 3 yıl, 29 yaş altı, ilk kez mükellefiyet; Bağ-Kur prim desteği 2026'da kaldırılmış `[MED — SMMM kaynakları, VERIFY]` | Öğrenci operatörler için şahıs şirketi + bu istisna standart yol olabilir mi? Onboarding'de "SMMM ile 1 saat" paketi mantıklı mı? |
| KVK 30 | Yabancı operatöre ödeme = yurt dışına hizmet bedeli; ticari kazanç %0, gayrimaddi hak %20 (doc 03 §4) | Sözleşme "hizmet" karakterini taşıyor mu? Yazılı görüş |
| DST 7194 | Eşiklerin çok altında | Yok |

### 2.4 KVKK — ağın en sert kısıtı, ürün kararı olarak

**Gerçek:** Standart (TEE'siz) bir node'da prompt, operatörün RAM'inde düz metindir. Operatör = **veri işleyen**; biz = veri sorumlusu (kendi müşteri verimiz için) ve alıcının veri işleyeni. Bunu gizlemek yerine **ürünün gizlilik katmanı** yaparız:

| Katman | Teknik | Hukuki paket | Kime |
|---|---|---|---|
| **Standard** | vLLM log kapalı, disk yazımı yok (ajan zorlar; **host güvenilmez** — sözleşme + tespit) | Operatör DPA (veri işleyen sözleşmesi), gizlilik taahhüdü, canary-prompt sızıntı tespiti (§5.4) | Geliştirici, kişisel veri taşımayan iş yükleri |
| **TR-only** | Yalnızca Türkiye'deki node'lara yönlendirme (`X-Route-Region: tr`) | Yurt dışı aktarım yok; KVKK m.9 mekanizması gerekmez | Kişisel veri işleyen TR müşterileri |
| **Confidential** | H100/H200/B200 CC-mode + Intel TDX/AMD SEV-SNP; attestation ağırlık hash'ine bağlı; imzalı yanıt (`fungibility.md` B4, Phala modeli) | Kriptografik kanıt; DPA + attestation raporu | Banka, sağlık, hukuk |

- **Yurt dışı node'lar** (Standard katmanda EU/US operatörler): alıcı verisi yurt dışına çıkar → KVKK m.9 (7499 sonrası: yeterlilik kararı / **standart sözleşme, Kurul'a 5 iş günü bildirim** / bağlayıcı şirket kuralları) `[HARD — Kanun 7499, 2024; VERIFY güncel usul]`. **Faz 1'de yalnızca TR node'ları** — sorunu tamamen kaldırır; yabancı arz Faz 2'de standart sözleşmeyle.
- **Sıfır saklama varsayılan:** platform prompt/yanıt içeriğini **kaydetmez**; yalnızca meta veri (token sayıları, süreler, durum). Bu, digest §C'deki "prompt hasadı yapan relay" sınıfından kategorik ayrım ve alıcıya söylenecek ilk cümle. Opt-in debug saklama 24 saat, alıcının açık talebiyle.
- VERBİS kaydı, aydınlatma metinleri, operatör ve alıcı DPA şablonları Faz 0 çıktısı (CF).

### 2.5 Lisans matrisi — her model onboarding'inde geçilecek kapı

2026 lisans manzarası artık "Apache mi değil mi"den ibaret değil; **birkaç büyük model lisansı özellikle MaaS işletmelerini kısıtlıyor.** Tek ikincil kaynaktan `[MED, wavect.io, 2 Eyl 2026]`: DeepSeek V4 (MIT), Qwen 3.8-27B (Apache 2.0), Qwen 3.8-Max ("Qwen3.8-Max License", büyük MaaS için koşullu), Kimi K3 ("Kimi K3 License", büyük MaaS için koşullu), GLM 5.3 (kendi lisansı), Llama 4 (Community License — **AB yerleşik kişi/şirketlere multimodal hak verilmiyor**). gpt-oss Apache 2.0 (Ağu 2025), Gemma "Gemma Terms" (ticari serbest, yasaklı kullanım politikası), Mistral **model bazında** — Small serisi Apache 2.0, bazı modeller Mistral Research License (**ticari yasak**) — üçü de `[MED, bellekten — bugün birincil metin çekilmedi, VERIFY]`.

**Kural:** Her model için `license_id`, lisans metni SHA'sı, MaaS/MAU koşulları, atıf zorunluluğu, coğrafi kısıt alanları `model` tablosunda tutulur; **koşulu okunmamış model katalogda yer almaz.** MaaS eşiği olan lisanslarda eşiğe uzaklık aylık raporlanır. Llama 4 multimodal AB operatörlerine dağıtılmaz. **Hepsi build'den önce birincil lisans metninden `[VERIFY]`.**

### 2.6 Pazarlama kısıtları — doc 07 §7.3'e S8 eki

Korpusun listesi aynen geçerli (tasarruf yüzdesi yok, "getiri/yield" yok, rakip adı yok). S8'e özgü eklemeler:

| Asla | Yerine |
|---|---|
| "Pasif gelir", "GPU'n sana para kazandırsın", "yatırım" | "GPU'nu kirala; **teslim ettiğin** token başına ödeme al" (hizmet geliri; Howey + 6362 *yatırım sözleşmesi* limbi) |
| "Claude/GPT'den %X ucuz" | Yalnızca **aynı açık-ağırlık modelin** yayımlanmış sağlayıcı fiyatıyla, tarihli ve yapılandırması pinlenmiş karşılaştırma |
| "Claude Code'u bizimle daha ucuza kullan" veya herhangi bir kapalı ürün adı | Yok. Anthropic-uyumlu **tel formatı** sunulur, ürün adı anılmaz (§6.3) |
| "Merkeziyetsiz", "DePIN", "token" | "Dağıtık operatör ağı"; kripto çağrışımı 7518 için bile tehlikeli |
| "Garantili kullanılabilirlik" (ölçmeden) | SLO'yu ölç, kredilendir, yayımla (§3.4) |

## 3. Ürün — birim, katalog, katmanlar, fiyat

### 3.1 Birim: pinlenmiş yapılandırma, mutable alias yok

`fungibility.md` A1–A12'nin dersi: "1M token of model X" en az 13 bağımsız eksende değişir ve 44× fiyat aralığı üretir. S8'in birimi bu eksenlerin **hepsini pinler**:

> **Bir katalog kalemi = `<aile>-<sürüm>-<parametre>@<quant>-<engine>` + bağlam katmanı + gizlilik katmanı + bölge.**
> Örnek: `qwen3.8-27b-instruct@fp8-vllm0.11` · ctx ≤128k · Standard · TR

- **Alias yok** ya da alias yalnızca *açıkça dokümante edilmiş* çözünürlükle (`latest` → hangi SHA, hangi tarihte). LessWrong bulgusu (`fungibility.md` A2): pinlenmemiş yönlendirme aynı modelin farklı quant'larını servis eder, benchmark 16,6 puan oynar. **Pinleme, ürünün kendisi.**
- Ağırlık SHA'sı (HF revision), quant yöntemi, engine sürümü ve örnekleme varsayılanları her katalog kaleminin **model kartında** yayımlanır; yanıt başlığında `X-Model-Digest` döner.
- Sayaç: engine'in bildirdiği kullanım **ve** referans tokenizer ile yeniden sayım — doc 04 §2.1'deki "reference-tokenizer delta" aynen: tek yönlü sürekli sapma = ikame/sayaç sinyali.

### 3.2 Katalog politikası

- **Faz 1: 4 model, 3 sınıf.** Küçük (7–9B, tek tüketici GPU), orta (27–32B; kodlama ağırlıklı, tek 24 GB kartta INT4/FP8), büyük (100B+ MoE; çoklu GPU sunucu; **operatör arzı varsa**). Dördüncü: embedding modeli (ucuz, talep geniş, doğrulaması trivial).
- Seçim kriteri sırayla: lisans (§2.5) → Türkiye'deki talep (kodlama ajanları, TR dil kalitesi) → arzın fiilen çalıştırabildiği → merkezi sağlayıcı fiyatıyla rekabet edilebilirlik.
- **Deprecation politikası:** ≥60 gün önceden duyuru (Anthropic'in kamu modeli asgarisiyle aynı, `fungibility.md` H); SKU'lar 3–6 ayda döner, katalog her çeyrek gözden geçirilir.

### 3.3 Katmanlar (gizlilik × bölge) — §2.4'ün ürün yüzü

| Katman | Fiyat çarpanı `[EST]` | Arz |
|---|---|---|
| Standard | 1,0× | Herhangi doğrulanmış node |
| TR-only | 1,1–1,2× | Yalnızca TR node'ları |
| Confidential | 1,5–2,0× | CC-mode H100/H200/B200 (`fungibility.md` B4: 70B'de ek yük ≈ %0, küçük modelde TTFT +%18–19) |

### 3.4 SLO ve otomatik kredi — Nord Pool dengesizlik uzlaşması

Teslimat hatasının **mahkeme değil, otomatik finansal sonucu** olur (`analogues.md`, en aktarılabilir tek özellik):

| Ölçüt | Hedef `[EST, Faz 1]` | İhlalde |
|---|---|---|
| Kullanılabilirlik (başarılı/toplam, kullanıcı hatası hariç) | ≥ %99,0 aylık | İhlal payı oranında kredi |
| TTFT p95 (Standard, orta sınıf, ≤4k prompt) | ≤ 2,0 s | İstek ücretsiz |
| İlk token öncesi hata | otomatik ikinci node'a **cascade** | Görünmez |
| Akış ortasında kesilme | hata + istek ücretsiz | — |
| Model kimliği doğrulama başarısızlığı (node bazında) | 0 tolerans | Node drenajı + o dönemin operatör ödemesinde kesinti (§4.4) |

Operatör tarafında ayna hükümler: kullanılabilirlik ve doğrulama skoru payout'u belirler. Alıcıya verilen kredi, kusurlu operatörün payout'undan kesilir; kalan fark **garanti fonundan** (GMV'nin %2–3'ü, doc 08 §4) karşılanır.

### 3.5 Fiyat mekaniği

- **Alıcı fiyatı = operatör oranı ÷ (1 − take); take, alıcının ödediği tutarın payıdır** (take %30 → operatöre GMV'nin %70'i). Faz 1'de operatör oranı ve alıcı fiyatı platform tarafından **yayımlanmış rate card** ile belirlenir (Salad/Kuzco tipi ağ modeli), pazar-emri yok. Sebep: alıcı hangi node'a gittiğini umursamaz; fiyat keşfi Faz 3'te operatör *ask*'leriyle (Arbinet: kalite-sonra-fiyat eşleşmesi) açılır.
- **Take:** açılışta %25–35 `[EST]` — PSP (~%2–3 + KDV), garanti fonu (%2–3), doğrulama maliyeti (referans node'lar), marj. Hedef ölçekte %15–20: korpus L bölümü, *"delivered inference capacity is a StubHub asset, not a CME asset → 5–15%"*; StubHub fiilen %18,5–20,4.
- **Fiyat çıpası:** her katalog kalemi için aynı pinlenmiş yapılandırmanın en ucuz **yayımlanmış** merkezi fiyatı haftalık çekilir ve model kartında tarihiyle gösterilir. Alıcı fiyatımız bunun **≤1,0×** olmalı; değilse o kalem katalogdan çıkar ya da TR-only/Confidential primi açıkça gerekçelendirilir. Bu, doc 05 §2.11 kuralı 5'in S8 hali: **her fiyatın yanında ne zaman, hangi kaynaktan, kaç gözlem.**
- **Sayı biçimi:** `fmt-v0` sözleşmesi aynen (birim, zaman damgası, örneklem; `en-US` zorunlu; NUMERIC(20,6)). S8'in fiyat tablosu korpusun ilk halka açık fiyat tablosu olacak; §2.11'in "*identity is how you set a price table*" cümlesi burada geçerli.

---

## 4. Arz — operatörler

### 4.1 Operatör sınıfları ve dürüst beklenti

| Sınıf | Donanım | Çalıştırabildiği | Aylık brüt operatör geliri `[EST, tam yükte ×%30–50 kullanım]` | Kim |
|---|---|---|---|---|
| **S** | 1× tüketici GPU (RTX 4090/5090, 24–32 GB) | 7–32B, INT4/FP8 | ~$70–290 | Öğrenci, oyuncu, eski madenci |
| **M** | 2–8× tüketici veya 1–2× L40S/A6000/A100 | 70–120B FP8, 27–32B yüksek eşzamanlılık | ~$300–1.500 | Küçük stüdyo, üniversite lab'ı, hosting firması, **internet kafe gündüz boşluğu** `[SOFT — test edilecek hipotez]` |
| **L** | 8× H100/H200/B200 node | 235B–1T MoE (DeepSeek V4, Kimi K3, Qwen-Max sınıfı) | ~$3.000–15.000 | Neocloud artığı, kurumsal on-prem boş kapasite (Cast.AI: kullanım %5'e kadar düşük — dip gözlemi, filo ortalaması değil), araştırma merkezleri |

**Dürüst okuma:** S sınıfı ağın uzun kuyruğu ve marka hikâyesi; **gelirin taşıyıcısı M ve L.** Alıcıların istediği "frontier'a yakın" modeller (100B+ MoE) tek tüketici kartında çalışmaz. S8'in arz stratejisi "oyuncuların 4090'ları" değil, **"boş duran çoklu-GPU sunucular + uzun kuyruk"**. Bu, Airbnb'den çok SF Compute'a benzer ve öyle anlatılmalı.

S sınıfı ekonomi, kayıt için `[EST]`: 4090 + 27–32B INT4, vLLM sürekli batching, agregat ~600–1.200 tok/s → tam yükte ~2–4M tok/saat; %30–50 kullanımda ~1–2M tok/saat; operatör oranı $0,10–0,20/M çıktı → **$0,10–0,40/saat.** Elektrik ~0,4 kWh/saat × konut tarifesi `[VERIFY ₺/kWh]` → maliyet operatör gelirinin ~%10–30'u. Karşılaştırma: Vast.ai/Salad 4090 kazançları ~$0,10–0,40/saat `[MED, 2025 gözlemleri]`. **Oyuncuya "ayda $100–200 cep harçlığı" satılabilir; "iş" satılamaz. Böyle söylenir.**

### 4.2 Onboarding — anonim arz yok (doc 08 §2 kuralı aynen)

1. **Kimlik:** TCKN/VKN + IBAN adı eşleşmesi (PSP KYC'si) + telefon; şirketlerde imza sirküleri. Yabancı operatör: pasaport + yaptırım taraması. Faz 1'de yalnızca TR.
2. **Vergi statüsü:** şahıs şirketi / Ltd / A.Ş. / üniversite döner sermaye. Bireysel-mükellefsiz kabul **yalnızca** SMMM cevabı (§2.3) izin verirse ve aylık tavanla.
3. **Donanım plausibility:** ajan `nvidia-smi` envanteri, VRAM, sürücü, bant genişliği testi; beyan edilen sınıfla fiziksel tutarlılık (24 GB kartta 70B FP16 iddiası = ret).
4. **Kabul testi:** model manifestini çek, altın prompt setini çalıştır, referansla logprob/KBF uyumu (§5), 30 dakika yük testi; geçenler **karantina haftası**: yalnızca shadow trafik + %100 probe, gerçek trafik yok.
5. **Sözleşme:** Node Operatör Sözleşmesi — hizmet (gayrimaddi hak değil, KVK 30 için), DPA, gizlilik, log yasağı, otomatik kesinti hükümleri, fesih, rolling reserve.

### 4.3 Soğuk başlangıç — EU ETS ve PJM dersleri

- **Çapa operatörler:** Faz 0'da 3–5 M/L operatörle niyet mektubu. İlk 8 hafta **kullanılabilirlik ücreti** (PJM: çıktıya değil hazır bulunmaya öde) `[EST: sınıf başına aylık sabit + token oranı]`. Platformun kendi kiraladığı GPU **yok** — tek statü, tek rol; çapa operatör bağımsız kalır.
- **İlk stoku hediye et (EU ETS):** ilk 50 alıcıya, doğrulanmış node'lardan, aylık ücretsiz kota `FLAG` (öneri 5M token). Amaç iki yönlü akış; pazarlama değil.
- **Nereden operatör:** 114 teknopark, 1.700+ Ar-Ge merkezi (doc 07 §4) — ama S8 için hedef *lab yöneticisi ve sistem yöneticisi*, CFO değil; oyun stüdyolarının render/eğitim kümeleri (doc 07 dalga 1 listesi çift amaçlı); eski kripto madencileri; internet kafe zincirleri (hipotez); üniversite HPC merkezleri (döner sermaye sözleşmesi, `[VERIFY]` mevzuat).

### 4.4 Operatör ödeme ve yaptırım merdiveni (doc 08 §3.4 ile hizalı)

| Kademe | Tetik | Sonuç |
|---|---|---|
| 0 | Normal | Haftalık hakediş; rolling reserve ≤14 gün |
| 1 | SLO altı (kullanılabilirlik <%99, TTFT ihlali) | Yönlendirme ağırlığı düşer; kredi kesintisi |
| 2 | Tek doğrulama başarısızlığı (p<0,05, iki yöntem uyumlu) | Anında drenaj; karantina; o epoch hakedişi bekletilir; itiraz 72 saat |
| 3 | İkinci başarısızlık / canary sızıntısı / log kanıtı | Fesih; reserve garanti fonuna; KYC kaydı kara liste |

"Kaç probe'dan sonra birinin işini bitirebilirsin" sorusu doc 08 §3.3'te cevaplı; S8'de eşik daha rahat çünkü referans elimizde: **iki yöntemin uyumu (logprob KL + KBF) ve tek epoch'ta ≥3 bağımsız probe.**

---

## 5. Doğrulama ve güven — ağın çekirdeği

### 5.1 Neden burada kazanılır

`research/fungibility.md` B1–B5'in tamamı kapalı model için yazıldı ve sonuç: istatistiksel gözetim + TEE premium + zkML adli örnekleme. Açık ağırlıkta üç şey değişir:
1. **Referans bizde.** Aynı ağırlık + aynı quant + aynı engine'i kendi referans node'umuzda çalıştırırız; "doğru cevap" tahmin değil, ölçüm.
2. **Logprob'lar açık.** vLLM `logprobs` döner; ikame ya da farklı quant, top-k dağılımında **tek adımda** görünür. Metin sınıflandırma (~%50, işe yaramaz — B2) ve "kimsin?" prompt'una gerek yok.
3. **TEE hash'e bağlanır.** B4'ün "kritik sınırı" kapalı modele özgüydü; açık ağırlıkta HF revision SHA = kimlik.

### 5.2 Katmanlı rejim

| Katman | Yöntem | Maliyet | Yakaladığı |
|---|---|---|---|
| **V0 · Hijyen** | Ajan ağırlık SHA'sını ve engine sürümünü raporlar | 0 | Dürüst hataları (yanlış revision). **Güvenlik değil** — host güvenilmez, rapor sahte olabilir |
| **V1 · Logprob parmak izi** | Sabit probe seti; referans top-k logprob'larla KL/JS mesafesi; donanım sınıfı başına kalibre eşik (bf16 greedy'de donanım kaynaklı sapma gerçek — arXiv:2506.09501 — **tek-adım logprob'da çok daha dar**, kalibrasyon Faz 1 işi) | Referans node saati | Tam ikame, quant düşürme, farklı engine, sistem-prompt enjeksiyonu |
| **V2 · KBF** | Bilgi-sınırı probe'ları (`fungibility.md` B1: 16 modeli denetlemek $0,39; 155 ikamenin tamamı p<0,05, sıfır yanlış pozitif; %5–10 kısmi yönlendirmeyi yakalar) | ~sıfır | Kısmi/karışık yönlendirme — bir operatörün deneyeceği asıl hile |
| **V3 · Gölge trafik** | Gerçek isteklerin %1–2'si ikinci node'a/referansa kopyalanır; ilk N token logprob uyumu. Probe'lar gerçek trafik dağılımından çekilir, ayırt edilemez (rank-based uniformity test mantığı) | %1–2 ek çıkarım | Probe'u tanıyıp dürüst davranan node |
| **V4 · Fiziksel plausibility** | Ölçülen tok/s ve bellek izi vs. beyan edilen donanım/model | 0 | "4090'da 70B FP16" yalanı, aşırı-abone node |
| **V5 · TEE** (Confidential) | CC-mode attestation + ağırlık digest + imzalı yanıt | Donanım şartı | Kriptografik kanıt; KVKK için gerçek gizlilik |
| **V6 · Adli** | Şüpheli epoch için zkML/replay örneklemi | Nadir | İtiraz süreci |

**Kural:** V1 + V2 her node için **günlük**, V3 sürekli, V4 her heartbeat. Karar için iki yöntem uyumu. Yanlış pozitif maliyeti (dürüst operatörü kesmek) yanlış negatiften pahalı — eşikler dürüst node popülasyonunda kalibre edilir, karantina haftası bu kalibrasyonun veri kaynağı.

### 5.3 Yayımlanan güven artefaktı

Her katalog kalemi için halka açık **"proof-of-model" sayfası**: son 30 günün doğrulama geçiş oranı, probe sayısı, node sayısı, ortalama TTFT/throughput — zaman damgası ve örneklem sayısıyla (§2.11 kural 4–5). Bu, S4'ün ürünü ve S8'in pazarlaması aynı anda; ayrıca doc 17'nin "güvenilirlik artefaktı" tanımına girer. **Yayımlanmadan önce doc 12 blocklist mantığıyla gözden geçirilir.**

### 5.4 Gizlilik ihlali tespiti — canary

Standard katmanda operatörün prompt'u loglamadığını teknik olarak *kanıtlayamayız*; **yakalayabiliriz.** Haftalık, her node'a, gerçek trafik görünümlü prompt'lar içinde tekil canary'ler (benzersiz e-posta, URL, sahte API anahtarı). Canary dış dünyada görünürse (istek, giriş denemesi, arama) → kademe 3, kanıt zinciri hazır. Ucuz, caydırıcı, ve alıcıya anlatılabilir.

### 5.5 Tehdit haritası — doc 08 etiketleriyle, S8'e özgü olanlar

| Etiket | Tehdit | Kontrol |
|---|---|---|
| TD1 | Model ikamesi (CISPA: %45,83) | V1–V3; **ağın var olma sebebi** |
| TD-S8a | Quant düşürme (FP8 yerine INT4 servis) | V1 (dağılım farkı), V4 (bellek izi) |
| TD-S8b | Aşırı abonelik / kuyruklama | V4, TTFT SLO, 429 erken döndürme kuralı |
| TS-S8a | Sybil operatör (aynı donanımı çok kimlikle) | GPU UUID + KYC + IBAN eşleşmesi |
| TS-S8b | Kendi kendine trafik (operatörün kendi alıcı hesabıyla hacim şişirme) | Payout–alıcı grafiği, doc 08 §6 wash-trade tespiti (S1 için zaten yazılacak) |
| TP1 | Tedarik zinciri (TeamPCP → LiteLLM) | Ajan ve imajlar imzalı (cosign), CI SHA-pinli, SBOM, otomatik güncelleme imza doğrulamalı |
| TB-S8a | Denial-of-wallet / kötüye kullanım / yasadışı içerik | Key başına bütçe, anomali, AUP, hafif moderasyon sınıflandırıcısı, KYC eşiği |
| TB-S8b | Deneme suistimali (Stripe: AI kayıtlarının 1/6'sı sahte) | Kart + telefon olmadan ücretsiz kota yok |
| TC-S8a | Prompt hasadı (digest §C ikinci iş modeli) | Sıfır saklama, canary, DPA, TEE katmanı |

## 6. Teknik mimari

### 6.1 Bileşenler

```
                 ┌──────────────────────────────────────────────────────────────┐
  Alıcı SDK ──▶  │ GATEWAY (EU/TR edge)                                          │
  (OpenAI-uyumlu)│  auth · key bütçe · rate limit · sayaç · SSE akış · cascade    │
                 └──────────────┬───────────────────────────────┬───────────────┘
                                │ yönlendirme kararı            │ meta veri (içerik yok)
                 ┌──────────────▼───────────────┐   ┌───────────▼───────────────┐
                 │ ROUTER                        │   │ LEDGER / BILLING           │
                 │ havuz · skor · bölge · katman │   │ NUMERIC(20,6) · rate card  │
                 │ prefix-cache affinity         │   │ hakediş · fatura · PSP     │
                 └──────────────┬───────────────┘   └───────────────────────────┘
                                │ WSS (outbound, mTLS token)
      ┌─────────────────────────┼──────────────────────────┐
┌─────▼─────┐             ┌─────▼─────┐              ┌─────▼─────┐
│ NODE AGENT │ vLLM       │ NODE AGENT │ vLLM         │ REFERANS  │  ← bizim, doğrulama için
│ (operatör) │ (pinli)    │ (operatör) │ (pinli)      │ NODE      │
└────────────┘            └────────────┘              └───────────┘
                                ▲ probe / gölge trafik
                 ┌──────────────┴───────────────┐
                 │ VERIFIER                      │
                 │ V1 logprob · V2 KBF · V3 gölge│
                 │ V4 plausibility · skor · kademe│
                 └──────────────────────────────┘
```

**Kritik tasarım kararları:**
- **Node'lar yalnızca dışa bağlanır.** Operatör port açmaz, NAT/ev interneti sorun değil; WSS/gRPC kalıcı bağlantı, platform-verilmiş token, mTLS. Gateway node'a istek iter, node akışı geri iter.
- **Gateway içerik saklamaz.** Akış geçerken yalnızca sayaç ve zamanlama; log tablosunda prompt/yanıt alanı **yoktur** (şema düzeyinde imkânsız — doc 16'nın "tenant_id sütunu" mantığı: sonradan eklemek kolay, sonradan çıkarmak imkânsız).
- **Prefix-cache affinity:** aynı sistem-prompt/prefix'li istekler aynı node'a (ilk N token hash'i) — KV cache isabeti maliyeti düşürür; ajan iş yüklerinde ana kazanç.
- **Cascade:** ilk token gelmeden hata → ikinci node; sonra → hata + kredi. Arbinet'in "auto-cascade to next qualifying seller"ı.
- **Referans node'lar bizim tek altyapı harcamamız** (doğrulama için, satış için değil — tek statü korunur). Faz 1: 1× 24 GB + 1× 80 GB kiralık `[EST: $1–3/saat, aylık ~$1.500–2.500]`.

### 6.2 Yığın — korpusun tercihleriyle uyumlu, tek istisna

Doc 16 / paket-1: Python + `uv`, Typer, Fly.io + Neon Postgres, GitHub Actions SHA-pinli, hash zincirli `audit_event`. S8 aynı zemini kullanır:

| Parça | Seçim | Not |
|---|---|---|
| Kontrol düzlemi, verifier, billing | **Python** (FastAPI, `uv`) | Register ile ortak kütüphane: `fmt-v0`, `audit_event`, KYB tabloları |
| Gateway veri düzlemi | **Python/FastAPI + httpx akış (Faz 1)** → Go (Faz 3, >200 RPS'te) | MVP'de tek dil; erken optimizasyon yok. Sapma tetiği: p99 gateway ek yükü >50 ms |
| Node agent | **Docker Compose**: pinli vLLM imajı + Python sidecar | Operatör için tek komut; Linux + NVIDIA Container Toolkit şartı. Windows/WSL2 Faz 2 |
| Veritabanı | Postgres (Neon) — Faz 1'de istek meta verisi için ay bölümlü tablo; ClickHouse Faz 3 | Tek DB, doc 16 ilkesi |
| Kuyruk/durum | Redis (rate limit, havuz durumu) | |
| Ağırlık dağıtımı | Cloudflare R2 ayna (egress ücretsiz `[HARD]`) + SHA-256 manifest; HF revision SHA kaynak | 30–300 GB/model; operatör indirme maliyeti bize değil |
| Barındırma | Fly.io (fra) veya Hetzner (fsn/nbg); İstanbul↔Frankfurt ~40 ms `[MED]` | TR-only katman node tarafında sağlanır, gateway EU'da olabilir — KVKK açısından gateway içerik saklamadığı için aktarım yorumu `[VERIFY counsel]` |
| Gözlemlenebilirlik | OpenTelemetry → Grafana Cloud | |
| Ödeme | iyzico veya PayTR (kart saklama + periyodik), e-fatura entegratörü | Faz 0'da başvuru |
| Güvenlik | cosign imzalı imajlar, SBOM, secret tarama (AI-key desenleri, paket-1 Gün 1 ile aynı), argon2 hash'li API key'ler, KMS | TeamPCP sonrası asgari |

### 6.3 API yüzeyi

- **OpenAI-uyumlu:** `POST /v1/chat/completions` (stream), `/v1/completions`, `/v1/embeddings`, `GET /v1/models`. Tool-calling ve JSON mode desteklenen modellerde. `logprobs` alıcıya da açık (şeffaflık; kendi doğrulamasını yapabilir).
- **Anthropic Messages-uyumlu tel formatı** (Faz 2): yalnızca katalogdaki açık-ağırlık modeller için; hiçbir kapalı ürün adı anılmaz (§2.6). Sebep: birçok ajan/SDK bu formatı konuşur.
- **İstek başlıkları:** `X-Route-Region: tr|eu|any` · `X-Privacy-Tier: standard|confidential`. **Yanıt başlıkları:** `X-Model-Digest`, `X-Node-Class`, `X-Verify-Status` (son 24 saat node skoru), `X-Request-Id`.
- **Yönetim API'si:** key oluşturma (bir kez gösterilir), key başına aylık bütçe ve model kapsamı, kullanım/dışa aktarma (CSV/JSON, `fmt-v0` makine yüzeyi), fatura.
- Alıcıya açık **durum sayfası** ve §5.3 proof-of-model sayfası.

### 6.4 Veri modeli (çekirdek; DDL Faz 1 gün 1)

`account` · `org` · `api_key` (hash, kapsam, bütçe, durum) · `model` (id, aile, sürüm, param, quant, `weights_sha`, `engine_version`, `license_id`, lisans koşulları, durum, `deprecation_date`) · `license` · `operator` (KYC durumu, vergi statüsü, IBAN doğrulama, sınıf) · `node` (operator, GPU envanteri, GPU UUID'ler, bölge, katman, attestation modu, itibar) · `node_model` (kapasite slotu, ölçülen tok/s) · `request_meta` (ts, key, model, node, token in/out/cache, TTFT, süre, durum, cascade sayısı, verify bayrağı — **içerik yok**) · `rate_card` / `operator_rate` (geçerlilik aralığı, `EXCLUDE` kısıtı — paket-1 `price_point` deseni) · `ledger_entry` (alıcı borç/alacak, operatör tahakkuk; NUMERIC(20,6); yalnız ekleme) · `probe_result` (node, model, yöntem, skor, p, ts) · `sla_credit` · `payout` (dönem, tutar, reserve, stopaj alanı) · `invoice` · `audit_event` (hash zinciri, Register ile aynı modül).

### 6.5 Node agent davranışı

1. `docker compose up` + tek seferlik cihaz kodu → kayıt.
2. Envanter + bant genişliği testi → sınıf ataması.
3. Manifest çek (model, R2 URL, SHA, vLLM argümanları, örnekleme varsayılanları) → indir → doğrula → başlat.
4. Kabul testi (§4.2/4) → karantina → aktif.
5. Heartbeat 10 s (GPU yük, bellek, kuyruk, sıcaklık); yük altında **erken 429** (OpenRouter'ın sağlayıcı kuralıyla aynı — kuyruklama yerine reddet).
6. vLLM log/istek kaydı kapalı; sidecar diske içerik yazmaz; güncellemeler imza doğrulamalı.
7. Operatör paneli: kazanç, kullanım, doğrulama skoru, model atamaları — hepsi `fmt-v0`.

---

## 7. Talep ve dağıtım

### 7.1 Doğrudan: Türkiye geliştirici ve KOBİ — PLG, ve bu bir sapma

Doc 07 §4 Register için *"PLG does not work here"* der ve haklıdır: alıcı geliştirici değil. **S8'in alıcısı geliştiricidir; PLG S8'in ana motorudur.** Loglanmış sapma, gerekçesiyle: self-serve key, dakikalar içinde ilk istek, TL kart, dokümantasyon. Tetik: ilk 20 ödeyen alıcının ≥15'i self-serve gelmezse PLG varsayımı yanlıştır ve founder-led'e dönülür.

Kanal: Türkiye'deki ajan/kodlama araçları kullanıcıları (digest K: 1,13M repo LLM SDK import ediyor; TR geliştirici için $20 abonelik gelirin %1–2'si), ajanslar, funded AI-native'ler (doc 07 dalga 1 ile aynı isimler, farklı kişi — CTO değil, lead dev). Doc 17 §9'un yasakları büyük ölçüde korunur: paid ads yok, Product Hunt yok, savings yüzdesi yok, rakip adı yok. **Farklı olanlar:** dokümantasyon sitesi, durum sayfası, GitHub'da ajan (açık kaynak — güven artefaktı), proof-of-model sayfası. Discord yine yok; GitHub Discussions yeter.

### 7.2 Toptan: OpenRouter ve benzeri ağ geçitlerine **sağlayıcı** olmak

OpenRouter'ın sağlayıcı programı halka açık `[HARD, openrouter.ai/docs/guides/community/for-providers]`: models endpoint'i, USD fiyat beyanı, kapasite alanları, ZDR beyanı, otomatik top-up/fatura ile **onlar bize öder**, uptime ≥%95 normal yönlendirme (100 istek sonrası ölçülür), yük altında erken 429, Auto Exacto tool-calling kalitesine göre trafik. Stripe'ın OpenRouter'ı satın alması (digest D) ödeme tarafını güçlendirir; Mart 2026 "reseller purge" **kapalı modellerin alt-satışını** hedefledi — açık-ağırlık *yukarı-akış sağlayıcısı* olmak bunun tam tersi ve istenen taraf. Aynı mantık Vercel AI Gateway / Cloudflare AI Gateway / LiteLLM kullanıcıları için.

Neden önemli: Türkiye'nin 2026 LLM API harcaması ~$32–80M `[EST, digest K]` — S8 yalnızca TR talebiyle küçük kalır. Toptan kanal, ağın doğrulanmış kapasitesini 8–10M geliştiriciye açar; **ürün sadece TR'ye değil, dünyaya satılır; TL faturalama TR için premium, toptan için sıfır sürtünme.** Hedef Faz 2 (ay 3–4); listelenme süresi ve ticari şartlar `[VERIFY]`.

### 7.3 Kurumsal (Faz 3): TR-only + Confidential

Doc 07 dalga 3'ün bankaları/telkoları için S8'in tek anlamlı teklifi Confidential katman + TR-only yönlendirme + DPA paketi. Bu ancak L-sınıfı CC-mode operatör arzı varsa satılır; Faz 1–2'de vaat edilmez.

---

## 8. Ekonomi — birim düzeyinde, hepsi `[EST]`

**Varsayımlar (hepsi build'de gerçek veriyle değiştirilir):** orta sınıf model (27–32B), operatör oranı $0,08/M giriş · $0,25/M çıktı; take %30; PSP %2,5; garanti fonu %2,5; referans node'lar $2.000/ay; giriş:çıktı 3:1.

| Aylık GMV | Operatörlere | Take (%30) | PSP + fon | Referans + altyapı | Katkı |
|---|---|---|---|---|---|
| $5.000 | $3.500 | $1.500 | $250 | $2.300 | **−$1.050** |
| $20.000 | $14.000 | $6.000 | $1.000 | $2.600 | **+$2.400** |
| $100.000 | $70.000 | $30.000 | $5.000 | $4.000 | **+$21.000** |

Başabaş ~$9k GMV/ay `[EST]`. $20k GMV, $0,30/M karma fiyatla ≈ 67 milyar token/ay; 3:1 karışımla ~17 milyar **çıktı** token'ı ≈ sürekli ~23M çıktı tok/saat (bağlayıcı kısıt decode'dur, prefill ~10× hızlı) — **M sınıfı 10–20 node'un ~%40 kullanımı** `[EST]`. Bu, Faz 2 sonu için gerçekçi ama kolay değil; SOM için doc 06'ya bakılmaz, S8'in kendi modeli Faz 0'da CF tarafından `financial-model.csv`'ye ayrı sekme olarak kurulur (`FLAG`).

**Fiyat rekabeti gerçeği:** Merkezi açık-ağırlık sağlayıcıları (DeepInfra, Together, Fireworks, Novita, Nebius) aynı modelleri $0,05–0,30/M giriş, $0,20–0,90/M çıktı aralığında satıyor `[SOFT — build'de canlı çekilecek]` ve fiyatı aşağı çekme kapasiteleri bizden büyük. S8'in dayanıklı avantajı fiyat **değil**: TL fatura, pinlenmiş yapılandırma + kanıt, TR-only veri, ve operatörün **batık maliyetli** donanımı (marjinal maliyet ≈ elektrik). Fiyatta eşitlik yeter; farkı güven satar. **"Daha ucuz" iddiası yalnızca tarihli, aynı-konfigürasyon karşılaştırmayla** (§2.6).

## 9. Fazlar, kapılar, öldürme kriterleri

Takvim, Karar 0'da **(c)** seçilirse geçerli; (a)/(b) seçilirse Faz 1 başlangıcı kayar, içerik değişmez. Haftalar `14-yc-roadmap.md` takvimiyle (W1 = 31 Ağu).

### Faz 0 · W2–W5 · **kod yok** · sahibi CF (Ç yalnızca teknik görüşmelerde)

| # | İş | Bitti tanımı |
|---|---|---|
| F0.1 | §2.3 + §12 soruları SMMM ve counsel'a; **principal model, operatör vergi statüsü, 9284 stopaj, KVKK DPA** yazılı cevap | Dört cevap yazılı; "bilmiyorum" da cevaptır |
| F0.2 | PSP başvurusu (iyzico/PayTR): kart saklama + periyodik tahsilat; e-fatura entegratörü | Test hesabı açık |
| F0.3 | **5 çapa operatör niyet mektubu** (≥3 M/L sınıfı, hepsi TR) — donanım envanteri ve saat bazlı boşluk beyanıyla | 5 imza; toplam ≥4 GPU-sınıfı-L eşdeğeri |
| F0.4 | 20 pilot alıcı görüşmesi (doc 07 dalga 1 kişilerinin lead dev'leri); üç soru: hangi açık model, aylık token, bugün kime ödüyorsun | 20 cevap tablo halinde |
| F0.5 | Lisans matrisi v0 (§2.5) — 8 aday modelin birincil lisans metni okunmuş | Tablo, SHA'lı |
| F0.6 | Merkezi fiyat çıpası tablosu (§3.5) — 4 model × 5 sağlayıcı, tarihli | Tablo |
| F0.7 | S8 finansal sekmesi (`financial-model.csv`) | Başabaş GMV'si hesaplı |
| F0.8 | Marka/isim kararı: S8 ayrı marka mı (`FLAG` — doc 15a isim mimarisi kararına dokunur) | Karar |

**Kapı K0 (W5 sonu):** F0.1'de principal model ve operatör statüsü için "yapılamaz" yoksa **ve** F0.3'te ≥3 M/L operatör **ve** F0.4'te ≥8 alıcı "bugün ödüyorum, geçerim" diyorsa → Faz 1. Aksi halde S8 durur, döküman arşive; kaybedilen: CF'nin 4 haftası, Ç'nin ~10 saati.

### Faz 1 · 8 hafta · kapalı ağ · sahibi Ç

| Hafta | Ç (build) | CF (paralel) |
|---|---|---|
| 1 | Repo, `uv`, Fly/Neon, migrasyon, `audit_event` (Register'dan kopya), çekirdek DDL (§6.4), `fmt-v0` paylaşımı; CI SHA-pinli, secret tarama, cosign | Operatör sözleşmesi + DPA imzaya; e-fatura kurulumu |
| 2 | Gateway v0: auth, key, `/v1/chat/completions` akış proxy'si **tek sabit node'a**; sayaç + reference tokenizer recount | Çapa operatörlerde Docker/NVIDIA toolkit hazırlığı |
| 3 | Node agent v0 (compose + sidecar, outbound WSS, manifest, SHA doğrulama); referans node kiralama; R2 ayna | İlk 2 operatör canlı |
| 4 | Router v0: havuz, sağlık, en-az-yük + itibar; cascade; erken 429 | 5 operatör canlı; 10 pilot alıcı davetiyesi |
| 5 | **Verifier v0: V1 logprob + V4 plausibility**; eşik kalibrasyonu dürüst node'larda; karantina akışı | Alıcı DPA, AUP, aydınlatma metinleri yayın |
| 6 | Ledger + rate card + hakediş hesabı; PSP entegrasyonu (kart saklama, eşikli tahsilat); e-fatura | Operatör ödemesi kuru koşusu |
| 7 | V2 KBF + V3 gölge trafik; canary; operatör paneli v0; alıcı paneli v0 (key, kullanım, fatura) | 20 pilot alıcı canlı, ücretsiz kota |
| 8 | Proof-of-model sayfası, durum sayfası, dokümantasyon; **kırmızı takım**: bir çapa operatörle anlaşmalı ikame/quant düşürme/log denemesi | İlk gerçek tahsilat |

**Kapı K1 (Faz 1 sonu) — dördü birden:**
- **Doğrulama:** kırmızı takım denemelerinin %100'ü yakalandı; dürüst node'larda yanlış pozitif <%0,5.
- **Teslimat:** 30 günde kullanılabilirlik ≥%99,0; orta sınıf TTFT p95 ≤2,0 s.
- **Ekonomi:** 4 kalemin ≥3'ünde alıcı fiyatı ≤ en ucuz merkezi yayımlanmış fiyat, pozitif katkı marjıyla (PSP + fon sonrası).
- **Talep:** ≥20 ödeyen alıcı **veya** ≥$3k GMV/ay.

**Öldürme:** doğrulama kapısı geçilemiyorsa **ürün yoktur** — kapanır (CISPA'nın %45,83'üne bir üye daha eklemek için kurulmadı). Talep kapısı geçilemiyorsa Faz 2'ye toptan-öncelikli girilir; o da W+8'de tutmazsa kapanır.

### Faz 2 · ay 3–4 · açık onboarding + toptan

Açık operatör kaydı (KYC/vergi akışıyla); Windows/WSL2 ajan; Anthropic-uyumlu tel formatı; prefix-cache affinity; batch/async (%50 indirim, gece boşluğunu satar); TR-only katman resmî; **OpenRouter sağlayıcı başvurusu** (§7.2); postpaid işletme hesapları; garanti fonu resmî; ilk Confidential node varsa V5.

### Faz 3 · ay 5–8

Operatör ask'leriyle fiyat keşfi (Arbinet eşleşmesi); yabancı operatörler (KVKK standart sözleşme); Go veri düzlemi tetiği; kurumsal (SSO, denetim kaydı, DPA paketi); **S1'e işlem-çıpalı açık-ağırlık fiyat serisi** — çıkar çatışması beyanıyla ve doc 04'ün beş-print eşiğiyle.

---

## 10. Risk kaydı (S8'e özgü; doc 08 §10 formatı)

| # | Risk | Olasılık | Etki | Kontrol / erken sinyal |
|---|---|---|---|---|
| R1 | **Arz kalitesi:** M/L operatör bulunamaz, ağ 4090'lardan ibaret kalır → alıcının istediği modeller yok | O | Y | K0'da ≥3 M/L şartı; erken sinyal: F0.3'te L-sınıfı sıfır |
| R2 | **Merkezi fiyat baskısı:** DeepInfra/Together aynı modeli daha ucuza indirir | Y | O | Fiyatta eşitlik hedefi, güven/TL/residency farkı; haftalık çıpa tablosu; kalem bazında katalogdan çıkarma |
| R3 | **Doğrulama yarışı:** operatörler V1–V3'ü atlatmayı öğrenir | O | Y | Probe'lar gerçek trafik dağılımından; yöntem çeşitliliği; V5'e geçiş yolu; kırmızı takım her çeyrek |
| R4 | **Hukuk:** operatör vergi statüsü bireysel arzı imkânsız kılar | O | O | S sınıfı zaten gelir taşımıyor; şahıs şirketi + genç girişimci yolu; K0'da netleşir |
| R5 | **KVKK olayı:** bir operatör prompt sızdırır | D | Y | Sıfır saklama, canary, DPA, TR-only/Confidential katmanlar, olay planı (doc 09 runbook'larına ek) |
| R6 | **Talep küçük:** TR API harcaması $32–80M | Y | O | Toptan kanal Faz 2; çok-ülke alıcı Faz 3 |
| R7 | **Kurucu dikkat:** S8, Register v0'ı yer | **Y** | **Y** | Karar 0; Faz 0 kodsuz; haftalık 5 satır tabloya S8 için **tek** satır eklenir (doc 14 §1 kutsallığı korunur) |
| R8 | **Lisans:** MaaS eşiği olan model büyüyünce koşula takılır | D | O | §2.5 matris, eşiğe uzaklık raporu, alternatif model hazır |
| R9 | **Tedarik zinciri:** ajan/imaj ele geçirilir (TeamPCP) | D | Y | cosign, SBOM, SHA-pin, imza doğrulamalı güncelleme |
| R10 | **Marka çatışması:** S8'in dealer kimliği S1'in endeks tarafsızlığını zedeler | O | O | Ayrı marka; ilk turda ayrı tüzel kişi; çıkar çatışması politikası yazılı |
| R11 | **Ödeme kuruluşu** modeli "AI resale" sanıp reddeder | O | O | F0.2'de açık anlatım: açık-ağırlık, kendi hizmetimiz, sağlayıcı ToS'u yok |
| R12 | **Elektrik/donanım:** operatör maliyeti oranı geçer (tarife artışı) | O | D | Operatör oranı çeyreklik gözden geçirme; operatör panelinde kâr/zarar görünür |

---

## 11. Bilerek yapılmayanlar

- Kapalı model, abonelik, hesap, credit, API key aracılığı — **hiçbir biçimde, hiçbir fazda.** (Digest §A–§C; doc 03 kural 2/8/9; bu dökümanın var olma sebebi.)
- Kripto ödeme, token, zincir, "DePIN" dili (kural 5/6; 7518).
- Forward/futures/kapasite vadeli sözleşmesi Türk tüzel kişisinden (SPK; Touchmark alanı değil).
- Platformun kendi GPU'sunu satması (tek statü; referans node'lar yalnız doğrulama için).
- Operatörden teminat/stake almak (kural 4 ruhuna aykırı; rolling reserve yeter).
- Alıcı bakiyesinin devri, takası, "cüzdanlar arası" hareketi.
- Prompt/yanıt saklama (opt-in 24 saat hariç).
- Optimistic/fraud-proof doğrulamayla uzlaşma (`fungibility.md` B5: bf16 nondeterminizm bunu kırar).
- Faz 1'de yabancı operatör, Windows ajan, Anthropic tel formatı, Confidential katman, operatör ask'leri.
- İsimle rakip anmak; savings yüzdesi; "pasif gelir."

---

## 12. Korpustan loglanmış sapmalar (doc 16 §11 formatı)

| # | Korpus | S8 | Gerekçe | Sapmayı bitiren tetik |
|---|---|---|---|---|
| D1 | Broker never dealer (doc 07 §7.3) | S8 principal | Alıcı tek fatura/tek fiyat ister; garanti biz veririz; toptan kanal zaten principal | S8 ayrı tüzel kişiye taşındığında S1 tarafında kural aynen kalır |
| D2 | Acente-tek-taraf (doc 03 §4 e-para çatalı) | Kapalı devre kendi hizmeti | Doc 03'ün kendi istisnası | Çok-satıcılı devredilebilir bakiye açılırsa **acil** geri dönüş |
| D3 | PLG yok (doc 07 §4) | PLG ana motor | Alıcı geliştirici | İlk 20'nin <15'i self-serve gelirse |
| D4 | Doc 17 §9: GitHub/dokümantasyon/durum sayfası yasak değil ama "tek sayfa, sistem fontu" | Docs sitesi + proof-of-model + status | Geliştirici ürünü | — (kalıcı) |
| D5 | Referans node harcaması (doc 16 "altyapı harcaması yok") | Aylık ~$2k | Doğrulama fiziksel olarak referans ister | Operatörlerden biri güvenilir referans olursa (asla tam olarak) |
| D6 | Doc 14 §1 beş satırlık tablo | +1 satır (S8 GMV/doğrulama geçiş oranı) | Tek satır, iki sayı | Karar 0 (c) → K0 geçilmezse satır silinir |

---

## 13. Onay için kararlar — işaretlemeden build yok

| # | Karar | Seçenekler | Tavsiyem |
|---|---|---|---|
| **K-0** | Sıralama (§1) | (a) Register bitir, W4'te S8 · (b) Register dondur · (c) Faz 0 kodsuz, W5'te karar | **(c)** |
| K-1 | Rol | Principal · Acente/pazaryeri | **Principal** (§2.1) |
| K-2 | Faz 1 coğrafyası | Yalnız TR operatör · TR+EU | **Yalnız TR** (KVKK m.9'u tamamen kaldırır) |
| K-3 | Bireysel operatör | Pilotta kabul (tavanla) · Yalnız mükellef | **SMMM cevabına bağlı; varsayılan yalnız mükellef** |
| K-4 | Bireysel alıcı ön ödeme tavanı | ₺2.500 · ₺5.000 · ₺10.000 | ₺5.000 `FLAG` |
| K-5 | Take (açılış) | %25 · %30 · %35 | %30, K1'de gözden geçir |
| K-6 | Marka | Exchange of AI altında ürün · ayrı marka | **Ayrı marka**, isim doc 15a sürecinden |
| K-7 | Faz 1 katalog | 4 model (§3.2) — hangileri | F0.4 + F0.5 sonrası, senin onayınla |
| K-8 | Ücretsiz açılış kotası | 0 · 2M · 5M token/alıcı | 5M, 50 alıcı, 60 gün |
| K-9 | Referans node bütçesi | $1k · $2k · $3k/ay | $2k |
| K-10 | Toptan kanal önceliği | Faz 2 · Faz 3 | **Faz 2** |

---

## 14. Kaynaklar

**Korpus:** `research/00-digest.md` §A–§D, §H, §K, §L · `research/fungibility.md` A1–A12, B1–B5 · `research/analogues.md` (Arbinet, Nord Pool, EU ETS, StubHub, PJM) · `docs/03` §2, §4 · `docs/04` §2 · `docs/05` §2.11 · `docs/07` §4, §7.3 · `docs/08` §1–§4, §7 · `docs/16` §1, §11 · `docs/17` §9 · `diger/00-scenarios-overview.md` · `paket-1-insa.md`.

**Bugün doğrulananlar (4 Eyl 2026):**
- Anthropic Consumer Terms (yürürlük 8 Eki 2025) §2, §3, §12 — hesap paylaşımı, yeniden satış, otomatik erişim, fesih. https://www.anthropic.com/legal/consumer-terms
- OpenAI Terms of Use (yürürlük 1 Oca 2026) — hesap paylaşımı, satış/dağıtım, fesih. https://openai.com/policies/row-terms-of-use/
- TechCrunch, 28 Tem 2025 — haftalık limitlerin gerekçesi olarak hesap paylaşımı ve yeniden satış. https://techcrunch.com/2025/07/28/anthropic-unveils-new-rate-limits-to-curb-claude-code-power-users/
- iyzico Pazaryeri — alt üye tipleri (bireysel/şahıs/Ltd-A.Ş.), komisyon ve hak ediş dağıtımı. https://docs.iyzico.com/urunler/pazaryeri
- KPMG Vergi — 9284 sayılı CK, %1 e-ticaret stopajı, 1 Oca 2025. https://kpmgvergi.com/yayinlar/mali-bultenler/vergi/9284-sayili-cumhurbaskani-karari-ile-elektronik-ticarette-uygulanacak-stopaj-orani-1-olarak-belirlendi/2892
- OpenRouter — sağlayıcı entegrasyon şartları. https://openrouter.ai/docs/guides/community/for-providers
- Genç girişimci 2026 (SMMM kaynağı, `[MED]`). https://www.aydinserhat.com.tr/news/genc-girisimci-destegi-2026-400000-tl-vergi-istisnasi
- Açık-ağırlık lisans manzarası, 2 Eyl 2026 (`[MED]`, birincil lisans metinleriyle doğrulanacak). https://wavect.io/blog/open-weight-llm-comparison-2026/
- Dağıtık çıkarım ağları manzarası, 8 Tem 2026 (`[MED]`). https://joseluischavezcalva.substack.com/p/decentralised-ai-inference-networks

**Avukat/SMMM değilim.** §2.3, §2.4, §2.5 ve §12'deki her hukuki/vergisel ifade, Faz 0'da yazılı profesyonel görüşle değiştirilene kadar ön okumadır.
