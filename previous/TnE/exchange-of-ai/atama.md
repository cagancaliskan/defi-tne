# Hafta 1 — atama sayfası

**27 Ağustos 2026 · 30 dakika · masada ikiniz**

**Üç seviye var, karıştırma:**

| Dosya | Ne işe yarar |
|---|---|
| **`atama.md`** (bu sayfa) | **Kim** yapıyor. Bugün 30 dakikada doldurulacak |
| **`todo-C-teknik.md`** · **`todo-CF-ticari.md`** | **Sırayla ne yapılacak.** 41 + 38 madde, her biri tek iş, süresi ve "bitti" tanımıyla. **Günlük olarak bunlar açık kalacak** |
| **`paket-1-insa.md`** · **`paket-2-sat.md`** · **`paket-3-hukuk.md`** | **Referans.** Şema, mail metni, counsel soruları. Bir maddede takılınca açılır, baştan sona okunmaz |

**Bu sayfa kimin yaptığını söyler. Detay üç iş paketinde:**

| Dosya | Kim | Ne var içinde |
|---|---|---|
| `paket-1-insa.md` | Ç | Şema DDL'i, API scope'ları, endpoint'ler, cache-muhasebesi tuzağı, dTok çarpanları, idempotency anahtarı, lint denylist'i, CFTC soru listesi |
| `paket-2-sat.md` | CF | Hedef kriterleri, isimli Türk hedef listesi, **mailin tam metni**, keşif scripti, desk listesi mantığı, altı Layer 1 oyunu, itiraz cevapları |
| `paket-3-hukuk.md` | CF | Türk ve ABD counsel'a sorulacak soruların tamamı, pazarlama politikasının tam metni, standart paketin içeriği, imza-atacak-tüzel-kişilik sorusu, on yasak |

Üçü de korpustan birebir çıkarıldı; kaynak dökümanı açmanız gerekmiyor.

---

Kural: her satırın karşısına bir isim yazılacak. **"İkimiz" bir isim değil.** Bir işin iki sahibi varsa sahibi yoktur.

Son sütun, konuşmayı kibarlıktan çıkaran şey. Bir madde sahipsiz kalıyorsa o satırdaki sonucu kabul ediyorsunuz demektir — ve bunu şimdi bilerek kabul etmek, pazartesi farkında olmadan kabul etmekten iyidir.

---

## Ç — inşa · 6 madde

| # | İş | Süre | Sahibi | Sahipsizse ne kırılır |
|---|---|---|---|---|
| Ç1 | Repo, tek servis, Postgres, tek tenant, Fly.io | 2 sa | | Diğer beş maddenin hiçbiri başlayamaz |
| Ç2 | **OpenAI + Anthropic Admin API konnektörleri** | 8 sa | | Ürün yok. W2'de partner anahtarı gelse bile bağlanacak bir şey yok |
| Ç3 | Taahhüt-şartları giriş formu | 3 sa | | Hiçbir sağlayıcıda bunun için API yok. Bu form olmadan ölçülecek taahhüt yok |
| Ç4 | Ingest idempotency | 2 sa | | Sonradan eklemek her şeyi yeniden yüklemek demek. AWS üç gün geriye düzeltiyor |
| Ç5 | CI'da pazarlama-kısıtları lint kuralı | 2 sa | | Yazılan her string sonradan yeniden gözden geçirilecek. İki saatlik iş, aylık borç |
| Ç6 | CFTC docket'ını baştan sona oku (23 soru) | 2 sa | | 5. haftada mektup yazılamaz. 7. haftada dosya yok |

---

## CF — sat, hukuk, marka · 8 madde

| # | İş | Süre | Sahibi | Sahipsizse ne kırılır |
|---|---|---|---|---|
| CF1 | **120 isimlik hedef listesi**, sıcak yollar işaretli | 5 sa | | Gönderilecek mail yok. Boru hattı yok. 8. haftada partner yok |
| CF2 | **40 mail gönder** — gönderilmiş, taslak değil | 1 sa | | Fact 1 (üç design partner) ölür. Sekiz haftada tek konuşma zinciri kurulamaz |
| CF3 | **İki counsel tut** — TR (6493/MASAK) + ABD (mektup review) | 3 sa | | **En pahalı kırılma.** 7. haftada teslim tarihi olan bir işin 1. hafta bağımlılığı. Ekim'de avukat üretilemez |
| CF4 | Pazarlama-kısıtları politikasını yaz ve imzala | 20 dk | | İlk mail çıktığı anda Howey delili üretmeye başlarsınız. Kendi ağzınızdan |
| CF5 | Standart paket: NDA · kimlik bilgisi talebi · DPA · alt-işleyen listesi | 3 sa | | İlk ciddi şirket "DPA'nızı gönderin" dediğinde iki hafta kaybedersiniz |
| CF6 | **Federal dosyayı hangi tüzel kişilik imzalar** — pazartesi TR counsel'a | 15 dk | | 7. haftada imzalayacak kimse olmadığı anlaşılır. Geri dönüşü yok |
| CF7 | **Desk'i aç** — 30 isimlik ayrı liste, 15 mail | 3 sa | | **Fact 5 (bir kapalı işlem) ölür.** Sekiz hafta bir print için zaten sınırda; geciken her hafta sondan çıkıyor |
| CF8 | Kapanan en küçük işi al · hours-to-close ve cost-to-onboard'ı ölç | sürekli | | *"Bu danışmanlık değil mi?"* sorusuna cevabınız olmaz. Bu iki sayı sonradan doldurulamaz |

---

## Eğer CF bu sekizini alamıyorsa

Dürüst olalım: **tek kişi bu ondördü yapamaz.** Yapmaya çalışmak, ondördünü de yarım bırakmaktır. Tek kişilik kesim şöyle görünür — ve bu bir başarısızlık değil, bir tercih:

**Kalanlar, bu sırayla:**
1. **CF3 + CF6 — counsel.** En uzun teslim süresi, en ucuz başlangıç, ve 7. haftada sabit bir tarih var. Pazartesi sabahı altı mail.
2. **CF7 — desk mailleri.** 30 isim, 15 mail. Bir print yazılım gerektirmiyor ve sekiz hafta zaten sınırda.
3. **Ç1 + Ç2 — repo ve iki konnektör.** Ürünün var olduğunu gösteren tek şey.
4. **CF4 — politika.** Yirmi dakika, ve ilk mailden önce imzalanmak zorunda.

**Ertelenen:**
- CF1 120 → **40 isim.** Dalga 1 ve sıcak yollar. Gerisi W2.
- CF5 standart paket → **W2.** İlk ciddi konuşmadan önce yetişir.
- Ç3 taahhüt formu → **W2.** Partner anahtarı W2'de geliyor zaten.
- Ç6 CFTC okuma → **hafta sonu.** Mektubun kendisi W5, okuma W1'de bitmek zorunda değil.

**Kabul ettiğin sonuç, açıkça:** Fact 2 (N≥6 ölçüm, "şu sayı") sekiz haftada çok zor. Fact 1 üç partner yerine **bir ya da iki** partnerle sonuçlanır. Beş fact yerine **üç buçuk fact**'le YC'ye gidersiniz — ki bu, beşini de yarım yapmaktan iyidir.

**Ama şu ikisi tek kişilik kesimde de düşemez:** counsel ve desk. İkisi de takvimde sabit tarihe bağlı, ikisi de sonradan hızlandırılamaz.

---

## Otuz dakikayı nasıl geçireceksiniz

1. Bu sayfayı açın. Ç sütununu hızlı geçin — zaten belli. `5 dk`
2. CF'nin sekiz maddesini **tek tek** okuyun. Her birinde durup "bunu kim yapıyor" deyin ve ismi yazın. `15 dk`
3. Sahipsiz kalan varsa, yukarıdaki tek kişilik kesime bakın ve **hangi sonucu kabul ettiğinizi yüksek sesle söyleyin.** `10 dk`

Sonunda bu dosyada boş hücre kalmamalı. Kalırsa, karar verilmemiş demektir — ve pazartesi sabahı karar vermek için kötü bir zaman.
