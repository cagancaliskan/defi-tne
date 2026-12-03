# Exchange of AI — proje arşivi

**27 Ağustos 2026** · Platform: **Exchange of AI** · `exchangeof.ai` · Şirket: **T&E (Token and Exchange)**, holding tüzel kişiliği, pazarlanmaz

Toplam **20 markdown dökümanı (~180.000 kelime)**, 149×49 finansal model, 14 SVG + 35 PNG marka dosyası, çalışan landing page prototipi, iki to-do listesi ve üç iş paketi.

---

## ⚠ Landing page yazmadan önce oku — üç madde

**1 · Her rakamın bir doğrulama etiketi var, ve hepsi aynı değil.** Korpus boyunca `[HARD]` (birincil kaynaktan doğrulanmış), `[MED]`, `[SOFT]`, `[EST]` ve `UNVERIFIED` etiketleri kullanılıyor. **`docs/12-source-provenance-and-open-questions.md` bir blocklist içeriyor: dosyalanmadan ya da sunulmadan önce yeniden doğrulanması gereken iddialar.** Kamuya açık bir sayfaya `[SOFT]` bir rakam koymak, savunamayacağın bir iddiayı yayımlamaktır. Sayfaya giren her sayıyı önce doc 12'den geçir.

**2 · Yasak kelime listesi bağlayıcı, ve hukuki.** `docs/07-go-to-market.md` §7.3 ve `docs/17-distribution-and-audience.md` §9 — iki tablo, birleşik 26 yasak string. Sebebi stil değil: *Munchee*'de yapı savunulabilirdi, **metin mahkûm etti.** Sayfadaki her cümle bu listeden geçmeli. `site/landing.html` geçiyor, doğrulandı.

**3 · İşletmediğin hiçbir şeyi iddia etme.** `docs/11-cftc-comment-letter.md` Part 2.3'ün kuralı federal dosya için yazıldı ama siteye de aynen uygulanır: *"we are building", "we have measured"* — evet. *"we operate", "we clear", "we publish an index", "our members"* — **hayır.** Index henüz yok; sayfada da yokmuş gibi görünmeli.

---

## Landing page için hangi dosya

| İhtiyaç | Dosya |
|---|---|
| **Görsel sistem** — renk, tipografi, sayı formatı, yasak estetikler | `docs/18-visual-identity.md` |
| **Marka dosyaları** — SVG, PNG, favicon, kullanım kuralları | `logo/` + `logo/README.md` |
| **Sayfa planı** — hareket kuralı, sekiz blok, token tablosu | `site/PLAN.md` |
| **Çalışan prototip** | `site/landing.html` |
| **Hero'nun kaynağı** — dört boş satır | `docs/14-yc-roadmap.md` §2 W4 |
| **Kopya kaynağı** — keşif scripti, açılış sorusu, itirazlar | `docs/07-go-to-market.md` §2, §7.4 |
| **Yasak kelimeler** | `docs/07-go-to-market.md` §7.3 · `docs/17-distribution-and-audience.md` §9 |
| **Piyasa rakamları** — TAM, SAM, dağılım, %29 israf | `docs/02-market-and-competition.md` |
| **Ürün ne yapıyor** — dört numara, katmanlar | `docs/05-prd.md` §2 · `docs/01-strategy-teardown.md` Part 3 |
| **Doğrulama durumu — her iddia için** | `docs/12-source-provenance-and-open-questions.md` |
| **Rakamlar** | `financial-model.csv` · `docs/06-business-model-and-financials.md` |

---

## Klasörler

### `docs/` — strateji korpusu · 18 döküman · ~180.000 kelime

| # | Dosya | İçerik |
|---|---|---|
| 01 | `strategy-teardown` | **Omurga.** 14 bulgu (L1–L14), FATAL/SEVERE/STRUCTURAL sıralı · hayatta kalan 13 unsur (S1–S13) · dört katman · on kapı skoru · altı gerilim |
| 02 | `market-and-competition` | TAM $85B · ekonomik SAM $5.5–8.1B · hukuki SAM $0.5–1.5B · altı rakip katmanı · 19 satırlık tarihli zaman çizelgesi |
| 03 | `legal-and-regulatory-playbook` | On yasak · TR/US/EU kontrol listeleri · katman bazlı uyum mimarisi · counsel soruları |
| 04 | `market-and-contract-specification` | **dTok** birim tanımı · dört grade (G1–G4) · index veri hiyerarşisi · **beş-print eşiği** · on kapı |
| 05 | `prd` | Konnektörler · normalizasyon · SQL şema · `strand-v1` · `spread-v1` · `lease-v1` · **§2.11 sayı formatı sözleşmesi** |
| 06 | `business-model-and-financials` | Y3 $7.85M · M48 $43.5M run-rate · tepe yakım $307.107 · bilinen model düzeltmeleri A1–A6, B1–B10 |
| 07 | `go-to-market` | Keşif scripti · üç katmanlı ICP · **on itiraz** · **§7.3 yasak kelimeler** · 13 haftalık plan |
| 08 | `trust-fraud-and-risk-playbook` | 29 tehdit vektörü (TS/TD/TB/TP/TC) · fiyat tabanı devre kesici · garanti fonu · 32 satırlık risk kaydı |
| 09 | `operating-plan` | GOV1–GOV4 yönetişim · 19 rollük işe alım sırası · yedi runbook |
| 10 | `yc-application-and-pitch` | YC cevapları · 12 slaytlık deck · 19 yatırımcı sorusu |
| 11 | `cftc-comment-letter` | Tam mektup taslağı · 23 sorudan 12'si · dosyalama mekaniği · **Part 2.3 iddia kuralı** |
| 12 | `source-provenance-and-open-questions` | **Her iddianın doğrulama durumu** · yayın öncesi blocklist |
| 13 | `resolving-the-open-tensions` | Altı gerilim, çözümleriyle |
| 14 | `yc-roadmap` | 31 Ağu → 23 Eki · beş fact · hafta hafta · **W4 site spec'i** · altı paralel iz |
| 15a | `naming` | On tur, ~140 RDAP kontrolü · isim mimarisi kararı |
| 16 | `technical-execution-plan` | 21 günde Register v0 · gün gün · konnektör sırası |
| 17 | `distribution-and-audience` | Altı hedef kitle · dört güvenilirlik artefaktı · **§9 ek yasaklar** |
| 18 | `visual-identity` | **Görsel sistem.** Yasak estetikler · logo kararı · tipografi · renk · sayı kuralları |

### `diger/` — senaryolar
`00-scenarios-overview.md` yedi senaryo · `01-V3-the-flywheel.md` **seçilen strateji**

### `research/` — ham araştırma
`00-digest.md` · `analogues.md` · `fungibility.md` · `regulatory_memo.md`

### `logo/` — marka · 14 SVG, 35 PNG, favicon
`README.md` kullanım kuralları · marka geometrisi 24×24 ızgarada, çubuklar `9 · 16 · 11`, kalınlık `3.4`

### `site/` — landing page
`landing.html` çalışan prototip · `PLAN.md` kararlar · `index.html` holding page · ikonlar

### `hub/` — sunum sayfaları
`index.html` korpusun genel görünümü · `identity.html` görsel kimlik örneği

### Kök — operasyon
`atama.md` kim yapıyor · `todo-C-teknik.md` 41 madde · `todo-CF-ticari.md` 38 madde · `paket-1-insa.md` / `paket-2-sat.md` / `paket-3-hukuk.md` referans paketleri · `week-1-checklist.md` · `founder-log.md` + `log-today.sh` · `logo-brief.md` (kapalı) · `financial-model.csv`

---

## Sayfaya koyabileceğin doğrulanmış rakamlar

Aşağıdakiler `[HARD]` ya da birincil kaynaklı. **Diğer her şey için doc 12'ye bak.**

| Rakam | Ne | Kaynak notu |
|---|---|---|
| **$2.19 – $11.06** | H100 80GB saatlik, sağlayıcılar arası · **5.05× dağılım** | Yayımlanmış fiyatlardan |
| **%29** | Bulut harcamasının israf edilen oranı, beş yılda ilk artış | Flexera 2026 — *ancak provisioning israfını ölçüyor, taahhüt yanmasını değil; farkı belirt* |
| **~%88** | Kurumsal LLM API harcamasının üç sağlayıcıda toplanması | Anthropic ~40 + OpenAI ~27 + Google ~21 · **anlık görüntü, tarihiyle kullan** |
| **1 Şubat 2027** | Azure rezervasyon takas eşiği | Microsoft exchange-and-refund politikası |
| **20 Ekim 2026** | CFTC yorum penceresi kapanışı · docket CFTC-2026-1850 | 91 FR 54259 |
| **5 Ekim 2026** | CME H100/B200 kira index futures NYMEX listesi | **"düzenleyici onaya tabi" ibaresini düşürme** |

**Sayfaya giren her rakamın yanında üç şey olmalı** (doc 18 §Numbers): birimi · zaman damgası ve saat dilimi · **kaç gözlemden türediği.** Üçüncüsü IOSCO Prensip 7 şartı ve neredeyse kimsenin yapmadığı şey.

---

## Uydurulmuş hiçbir şey yok

Korpusun belirtmediği yerler `FLAG` ile işaretli. Bir iddia doc 12'de `UNVERIFIED` ise, sayfada yeri yok.
