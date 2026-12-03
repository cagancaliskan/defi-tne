# Ç — yapılacaklar · Hafta 1

**28 Ağustos – 4 Eylül 2026** · Sahibi: **Çağan** · 41 madde

Her satır tek bir iş. `⏱` süre, `✓` bittiğini nasıl anlarsın. Referans gerekirse `paket-1-insa.md`.

**Bu haftanın tek cümlesi:** cuma akşamı kendi OpenAI ve Anthropic hesabından gerçek veri, kendi veritabanında duruyor olacak.

---

## CUMA 28 AĞUSTOS · iskelet

- [ ] **Ç-01** · GitHub'da private repo, `uv init`, `uv.lock` commit'lenmiş
      `⏱ 20 dk` · **✓** temiz klonda `uv sync --frozen` hatasız

- [ ] **Ç-02** · Neon'da Postgres 17 projesi. Connection string `.env`'e, `.env` `.gitignore`'da
      `⏱ 15 dk` · **✓** `psql "$DATABASE_URL" -c "select 1"` dönüyor

- [ ] **Ç-03** · Fly.io app, boş servis deploy, `/health` endpoint'i
      `⏱ 45 dk` · **✓** public URL 200 dönüyor

- [ ] **Ç-04** · Migration runner (alembic ya da sıralı SQL + `schema_version` tablosu)
      `⏱ 30 dk` · **✓** boş DB'de `migrate up` çalışıyor, iki kez çalıştırınca patlamıyor

- [ ] **Ç-05** · `001_core.sql` — dört enum, `tenant`, `source`, `commitment`, `audit_event`
      `⏱ 1.5 sa` · **✓** migration geçiyor · şema `paket-1-insa.md` Ç1'de birebir

- [ ] **Ç-06** · `source` tablosuna `read_only_scopes` CHECK constraint'i. `write`, `admin`, `billing.write`, `iam.write`, `*` içeren scope dizisi **reddediliyor**
      `⏱ 20 dk` · **✓** yazma scope'lu insert hata veriyor

- [ ] **Ç-07** · `audit_event` hash zinciri — her satır bir öncekinin hash'ini taşıyor
      `⏱ 1 sa` · **✓** zinciri baştan sona doğrulayan test yeşil, ortadaki satırı elle değiştirince kırmızı

- [ ] **Ç-08** · GitHub Actions: `uv lock --frozen`, tüm action'lar **commit SHA ile pinli**, secret scanning açık
      `⏱ 45 dk` · **✓** CI yeşil

- [ ] **Ç-09** · Secret scanning desenleri: `sk-`, `sk-ant-`, `AIza`, `gsk_`, `AKIA`, `ASIA`, bearer header, connection string — **ve tüm geçmişte tara**
      `⏱ 30 dk` · **✓** sahte anahtar içeren test commit'i CI'ı kırıyor

> **Cuma akşamı:** repo canlı, şema ayakta, CI yeşil. Henüz hiç veri yok — normal.

---

## CUMARTESİ 29 AĞUSTOS · veri modeli ve ilk konnektör

- [ ] **Ç-10** · `002_usage.sql` — `usage_line` ve `price_point`
      `⏱ 1 sa` · **✓** migration geçiyor

- [ ] **Ç-11** · `price_point`'e `EXCLUDE` constraint — aynı model için çakışan tarih aralığı giremiyor
      `⏱ 30 dk` · **✓** çakışan ikinci insert reddediliyor

- [ ] **Ç-12** · `rates/*.yaml` loader
      `⏱ 45 dk` · **✓** dosyadan okuyup `price_point`'e yazıyor

- [ ] **Ç-13** · **Beş sağlayıcıda ~40 modelin güncel yayın fiyatını elle gir.** Sıkıcı ve taşıyıcı — fiyat yüzeyini bu gün öğreniyorsun
      `⏱ 2 sa` · **✓** 40 satır, her birinde giriş/çıkış fiyatı ve geçerlilik tarihi

- [ ] **Ç-14** · `CanonicalRow` tipi tanımlı
      `⏱ 30 dk` · **✓** tip var, alanlar `paket-1-insa.md` Ç2'deki kayıt şekliyle eşleşiyor

- [ ] **Ç-15** · Ingest çekirdeği, doğal anahtar **`(source_id, source_line_id, statement_version)`**. Ham satır **asla `UPDATE` edilmiyor**
      `⏱ 1.5 sa` · **✓** aynı satırı iki kez yükle, tek satır kalıyor

- [ ] **Ç-16** · Doğrulama kontrolleri 1–7
      `⏱ 1 sa` · **✓** yedi test yeşil

- [ ] **Ç-17** · **Anthropic Admin API konnektörü.** Org-scoped Admin key. Bu ilk, çünkü müşteri tarafında hiçbir şey açılması gerekmiyor — anahtar veriliyor, veri geliyor
      `⏱ 3 sa` · **✓** kendi Anthropic organizasyonunun son 30 günü `usage_line`'da

- [ ] **Ç-18** · Anthropic'in **reasoning token'ları çıktıdan ayırmadığını** kodda not düş ve veri kalitesi bayrağı olarak işaretle
      `⏱ 15 dk` · **✓** `data_quality` alanında görünüyor

> **Bu iki gün için bir uyarı:** Admin API'lerin endpoint yolu, sayfalama ve response şeması korpusta **yok**. Scope'lar, grain ve alan adları var. URL'leri sağlayıcı dökümanından kendin okuyacaksın — doc 16 bunu zaten gün 7 tamponuna koymuş.

---

## PAZAR 30 AĞUSTOS · ikinci konnektör ve tuzak

- [ ] **Ç-19** · **OpenAI Admin API konnektörü.** Scope'lar **sadece** `api.usage.read` ve `api.costs.read`. Başka hiçbir scope kabul edilmiyor
      `⏱ 3 sa` · **✓** kendi OpenAI organizasyonunun son 30 günü `usage_line`'da

- [ ] **Ç-20** · **Cache muhasebesi tuzağı — iki fixture testi.** Anthropic cache'i **exclusive** sayıyor, OpenAI **inclusive**. Aynı iş yükü iki sağlayıcıda farklı token sayısı üretiyor. Önce kırmızı yaz, sonra yeşile çevir
      `⏱ 2 sa` · **✓** iki test de isimli, ikisi de yeşil · detay `paket-1-insa.md` Ç2

- [ ] **Ç-21** · OpenAI'ın **cache-write TTL'ini açmadığını** not düş ve bayrakla
      `⏱ 10 dk` · **✓** `data_quality`'de görünüyor

- [ ] **Ç-22** · Scope doğrulaması bağlantı anında: probe endpoint çağır, dönen scope setini doğrula, yazma yetkisi varsa **UI'da reddet** ve hangi dar rolü oluşturacağını söyle
      `⏱ 1 sa` · **✓** yazma yetkili anahtar reddediliyor, mesaj net

- [ ] **Ç-23** · **İstek-yolu çıkarımlı anahtar asla kabul edilmiyor** — prefix'i tanı, reddet, değeri **saklama ve loglama**
      `⏱ 30 dk` · **✓** test geçiyor, log'da anahtar yok

- [ ] **Ç-24** · Chaos testi: bir ayı üç kez, araya kopya ve düzeltme satırları enjekte ederek yükle
      `⏱ 1 sa` · **✓** sıfır yeni satır, sıfır maliyet farkı

---

## PAZARTESİ 31 AĞUSTOS · sprint başlıyor

- [ ] **Ç-25** · **CI lint kuralı — pazartesi sabahı, ilk iş.** Kullanıcıya görünen her yüzeyde string denylist. Eşleşmede build patlıyor
      `⏱ 2 sa` · **✓** yasak string içeren test commit'i CI'ı kırıyor

  **Denylist, A grubu — Howey riski:**
  `lock in` · `appreciate` · `returns` · `yield` · `investment` · `guaranteed savings` · `save 30` · `auditor will require`

  **B grubu — gri pazar dili:** `credits` (T&E'nin dokunduğu bir şey olarak) · `marketplace` · `exchange` (cins isim olarak) · `secondary market` · `second-hand` · `resale` · `surplus` · `excess capacity` · `cheap` · `discount` · `% off` · `wholesale` · `bulk` · `arbitrage` · `spread capture` · `savings` · `unused API credits` · `expiring credits` · `startup credits` · `risk-free` · `instant` · `no KYC` · `anonymous`

  **Tek muafiyet:** `Exchange of AI` (özel isim, büyük harfle) ve `exchangeof.ai` / `exchangeofai.com`. Lint büyük harfli özel ismi geçirir, küçük harfli cins ismi reddeder. Tam liste `paket-1-insa.md` Ç5'te.

- [ ] **Ç-26** · **CFTC docket'ını baştan sona oku** — CFTC-2026-1850, 91 FR 54259, 23 sorunun hepsi
      `⏱ 2 sa` · **✓** okundu

- [ ] **Ç-27** · Cevaplanacak **12 soruyu** işaretle: 1(a) · 1(c) · 1(e) · 1(f) · 1(g) · 2(a) · 2(b) · 2(d) · 2(f) · 2(g) · 3(c) · 3(d). **4(a) ve 4(b)'ye pozisyon alınmıyor. Başka hiçbirini cevaplama**
      `⏱ 30 dk` · **✓** on iki soru işaretli, gerisi kapalı

- [ ] **Ç-28** · Her işaretli sorunun karşısına **9 Ekim'e kadar elde gerçekten olacak veriyi** yaz. Veri yoksa soru listeden düşer
      `⏱ 1 sa` · **✓** on iki satırlık tablo, her birinde veri kaynağı

---

## SALI 1 EYLÜL

- [ ] **Ç-29** · Taahhüt-şartları giriş formu — alanlar: tutar · para birimi · başlangıç · bitiş · devir muamelesi · true-up hakkı · aşım oranı · model kilidi · minimum çekim
      `⏱ 3 sa` · **✓** form kaydediyor

- [ ] **Ç-30** · Order Form PDF yükleme + `unverified` bayrağı
      `⏱ 1 sa` · **✓** PDF ekleniyor, bayrak varsayılan olarak `true`

- [ ] **Ç-31** · **Bunun kalıcı olduğunu kabul et.** Hiçbir sağlayıcıda taahhüt şartları için API yok. Bu form geçici çözüm değil
      `⏱ 0` · **✓** README'ye tek cümle

---

## ÇARŞAMBA 2 EYLÜL

- [ ] **Ç-32** · `dtok-v0` saf fonksiyonu — çarpanlar: `input_uncached` 1.00 · `input_cache_read` 0.10 · `input_cache_write_5m` 1.25 · `input_cache_write_1h` 2.00 · batch 0.50 · uzun bağlam 2×
      `⏱ 2 sa` · **✓** birim testleri yeşil

- [ ] **Ç-33** · `R_out` sabitleri: G1 5.0 · G2 5.0 · G3 4.0 · G4 3.0. **Grade'e sabitlenmiş, modele değil**
      `⏱ 30 dk` · **✓** kodda sabit, testte doğrulanmış

- [ ] **Ç-34** · Model→grade eşlemesi YAML'da, versiyonlu
      `⏱ 1 sa` · **✓** 40 modelin hepsi bir grade'e bağlı

- [ ] **Ç-35** · İki saklanan ölçü: `dtok_consumed` ve ham token sayısı **ayrı ayrı** duruyor
      `⏱ 45 dk` · **✓** iki kolon, biri diğerinden türetilmiyor

---

## PERŞEMBE 3 EYLÜL · inandırıcılığın karar günü

- [ ] **Ç-36** · **Mutabakat koşum takımı.** Aylık maliyet toplamı, sağlayıcının kendi bildirdiği rakamla karşılaştırılıyor
      `⏱ 3 sa` · **✓** iki sağlayıcı için de çalışıyor

- [ ] **Ç-37** · **%0.5 eşiği** ve eşiği aşınca ticket açan gecelik iş
      `⏱ 1 sa` · **✓** kasten bozulmuş veriyle ticket açılıyor

- [ ] **Ç-38** · Farkı ekrana basan blok — sadece "uyuşmadı" değil, **nerede uyuşmadı**
      `⏱ 1 sa` · **✓** çıktıda kalem kalem fark

> **Doc 16'nın bu gün için tek cümlesi:** *"Ürüne kimsenin inanıp inanmayacağına karar veren gün budur."* Mutabakat tutmuyorsa geri kalan her şey süs.

---

## CUMA 4 EYLÜL · kapanış

- [ ] **Ç-39** · Sentetik tenant: üç taahhüt için dokuz aylık sahte fatura geçmişi üret, tüm boru hattını uçtan uca çalıştır
      `⏱ 2 sa` · **✓** fixture commit'lendi — hem demo hem regresyon testi

- [ ] **Ç-40** · Loglarda hiçbir hassas veri olmadığını kanıtla: uygulamayı sahte kimlik bilgisiyle çalıştır, yakalanan logları grep'le
      `⏱ 1 sa` · **✓** CI testi yeşil

- [ ] **Ç-41** · Haftanın kapanış kaydı: neyin çalıştığı, neyin çalışmadığı, hangi varsayımın yanlış çıktığı — founder log'a
      `⏱ 15 dk` · **✓** `./log-today.sh`

---

## Cuma akşamı bu üçü doğru olmalı

1. **İki konnektör** kendi OpenAI ve Anthropic hesabından gerçek veri çekiyor
2. **Mutabakat %0.5 içinde** — ya da farkı tek cümleyle açıklayabiliyorsun
3. **CI lint yeşil** ve yasak string içeren commit'i kırıyor

Üçü de tutuyorsa hafta başarılı. Biri tutmuyorsa hangisi olduğunu bil ve hafta 2'nin ilk işi o olsun.

---

## Bilerek yapılmayacaklar

Kubernetes · mikroservis · pazartesi ihtiyacın olmayan kuyruk · AWS ve GCP konnektörleri (müşteri tarafında konfigürasyon istiyor, ve GCP export açılmadan önceki hiçbir geçmişi vermiyor) · Azure konnektörü (Entra app registration iki haftalık satın alma konuşması, iki saatlik build değil) · frontend cilası · çoklu tenant izolasyonu (RLS şemada var, kullanımı W2)
