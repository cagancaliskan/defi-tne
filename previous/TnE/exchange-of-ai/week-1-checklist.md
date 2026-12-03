# Şimdi ne yapıyoruz — 27 Ağustos → 4 Eylül

**Ç** = Çağan (teknik) · **CF** = kurucu ortak · **İKİ** = ikiniz birlikte

Sprint pazartesi 31 Ağustos'ta başlıyor. Bugün perşembe. Aradaki dört gün roadmap'te yok — o yüzden orada yapılan her şey bedava.

---

## BUGÜN · Perşembe 27 Ağustos

**1 · [İKİ] Hafta 1'i ekrana aç, sekiz CF maddesini tek tek atayın.** `dit-strategy/14-yc-roadmap.md` §2, Week 1. Bu bir toplantı değil, bir atama — her maddenin karşısında bir isim olacak. Sahipsiz kalan madde varsa plan tek kişiye göre yeniden kesilir, ve bunu pazartesi sabahı öğrenmek geç.
`⏱ 30 dk` · **Bitti =** sekiz maddenin sekizinde de bir isim var

**2 · [Ç] Founder log'a bugünü yaz.** `cd ~/Desktop/ate && ./log-today.sh`
`⏱ 30 sn` · **Bitti =** beş satır dolu ya da bilinçli boş

---

## CUMA 28 AĞUSTOS

**3 · [CF] Hedef listesinin ilk 60 ismi.** `dit-strategy/07-go-to-market.md` §5 yaklaşık 25 isim veriyor; aynı kriterle genişlet. Sütunlar: şirket · dört hedef unvan · sıcak yol ve kimin üzerinden · taahhüt kanıtı (on-demand harcama değil) · dalga · durum. **Sıcak yollar her zaman önce işlenir.**
`⏱ 3 sa` · **Bitti =** 60 satır, sıcak yollar işaretli

**4 · [Ç] Repo ayakta.** Tek servis, Postgres, Fly.io ya da küçük bir VM. Kubernetes yok, mikroservis yok, pazartesi ihtiyacın olmayan kuyruk yok. Boş ama canlı.
`⏱ 2 sa` · **Bitti =** deploy edilmiş, health endpoint dönüyor

**5 · [Ç] OpenAI Admin API konnektörü.** Sadece `api.usage.read` ve `api.costs.read` scope'ları. Kendi organizasyonundan veri çekiyor.
`⏱ 4 sa` · **Bitti =** kendi hesabının son 30 günü veritabanında

---

## CUMARTESİ 29 AĞUSTOS

**6 · [CF] Listeyi 120'ye tamamla.**
`⏱ 2 sa` · **Bitti =** 120 satır

**7 · [CF] 30 isimlik desk listesi — ayrı liste, ayrı mantık.** Yakın vadede **süresi dolan** taahhüdü olan şirketler. Süre ne kadar kısaysa konuşma o kadar acil. Bu liste 120'lik listenin alt kümesi değil; kendi boru hattı.
`⏱ 1.5 sa` · **Bitti =** 30 satır, her birinde tahmini bitiş tarihi

**8 · [Ç] Anthropic Admin API konnektörü.** OpenAI ile aynı şekil, artı exclusive-cache muhasebesi tuzağı.
`⏱ 4 sa` · **Bitti =** iki sağlayıcı da aynı tabloya yazıyor

**9 · [CF] Counsel adayları — 3 Türk, 3 ABD.** İsim · firma · mail · kim tanıştırıyor. ABD tarafında tek eleyici soru: *"Ekim'in ilk haftasında beş iş gününde beş sayfalık review dönebilir misiniz?"* Hayır diyen firma yanlış firma, ne kadar iyi olursa olsun.
`⏱ 2 sa` · **Bitti =** altı satır, mailler hazır

---

## PAZAR 30 AĞUSTOS

**10 · [Ç] Taahhüt-şartları giriş formu.** Tutar · para birimi · başlangıç · bitiş · devir muamelesi · true-up hakkı · aşım oranı · model kilidi · minimum çekim · Order Form PDF yükleme · `unverified` bayrağı. **Hiçbir sağlayıcıda taahhüt şartları için API yok** — bu form kalıcı, geçici çözüm değil.
`⏱ 3 sa` · **Bitti =** form kaydediyor, PDF ekleniyor

**11 · [Ç] Ingest idempotency.** Satırlar `(source_id, source_line_id, statement_version)` ile anahtarlanıyor, ham satır asla `UPDATE` edilmiyor. AWS üç gün geriye düzeltme yapıyor, GCP kredileri düzeltiyor — sonradan eklemek her şeyi yeniden yüklemek demek.
`⏱ 2 sa` · **Bitti =** aynı pencereyi üç kez çalıştır, sıfır yeni satır

**12 · [CF] 40 mailin metnini hazırla.** Şablon `14-yc-roadmap.md` §5'te. Konu satırını kendi ağzınla yaz, gövdeyi bozma.
`⏱ 1.5 sa` · **Bitti =** 40 mail taslak klasöründe, kişiselleştirilmiş

**13 · [İKİ] Pazarlama-kısıtları politikasını imzala.** Metin `07-go-to-market.md` §7.3'te. **İyileştirme.** Bir sayfa, iki imza, tarih. Özel mesajlar dahil her kanalda bağlayıcı. **Tek bir mail çıkmadan önce.**
`⏱ 20 dk` · **Bitti =** imzalı PDF, ikinizde de kopya

---

## PAZARTESİ 31 AĞUSTOS · ilk üç saat

Sıra önemli. En uzun teslim süresi olan iki şey ilk çıkıyor.

**14 · [CF] Counsel maillerini gönder — altısını da, sabah.** Türk tarafına: 6493 ve MASAK perimetresi, artı **ABD federal dosyasını hangi tüzel kişilik imzalar.** Bu ikincisi 1. hafta sorusu çünkü 7. hafta teslim tarihi var. ABD tarafına: tanımlı kapsam, sabit ücret, ve o tek eleyici soru.
`⏱ 45 dk`

**15 · [CF] İlk 40 maili gönder.** Gönderilmiş demek gönderilmiş, taslak demek değil.
`⏱ 1 sa`

**16 · [CF] 15 desk maili gönder.** 30 isimlik listeden, süresi en yakın dolanlardan başlayarak.
`⏱ 45 dk`

**17 · [Ç] CI lint kuralı.** Her kullanıcıya görünen yüzeyde string denylist: `lock in` · `appreciate` · `returns` · `yield` · `investment` · `guaranteed savings` · `save 30` · `auditor will require`. Eşleşmede build patlıyor. **İki saat, ve şirketin sahip olacağı en ucuz hukuki artefakt.**
`⏱ 2 sa`

**18 · [Ç] CFTC docket'ını baştan sona oku.** CFTC-2026-1850 (91 FR 54259), 23 sorunun hepsi. Taslak mektup 1(a), 1(c), 1(e), 1(f), 1(g), 2(a), 2(b), 2(d), 2(f), 2(g), 3(c) ve 3(d)'yi cevaplıyor, 4(a)–(b)'ye pozisyon almıyor. **Başka hiçbirini cevaplama.**
`⏱ 2 sa`

---

## Hafta içinde, tarihi yok ama W4'ten sonraya kalamaz

**19 · [Ç] Doğrulama listesi.** `dit-strategy/12-source-provenance-and-open-questions.md` blocklist'i — mektuptaki her olgu birincil kaynağa karşı doğrulanacak. Kaynak tablosu 5. haftada bitiyor, yani doğrulama W1–W4. Açık kalanlar: OpenRouter ve Fireworks kullanım şartları · CSBS money-transmitter haritası · EPİAŞ ve Nord Pool ücret cetvelleri · Silicon Data SDLLMTK metodolojisi.

---

## Cuma 4 Eylül akşamı ayakta olması gerekenler

- [ ] İki konnektör kendi OpenAI ve Anthropic hesabından veri çekiyor
- [ ] Taahhüt-şartları formu çalışıyor
- [ ] CI lint kuralı yeşil
- [ ] 40 mail gitmiş
- [ ] 30 isimlik desk listesi ve 15 desk maili gitmiş
- [ ] İki counsel sözleşmesi imzalı **ya da** iki teklif elde
- [ ] İmzalı pazarlama-kısıtları politikası
- [ ] 120 isimlik liste

**Metrik:** 40 mailden **≥6 cevap**, hafta 2 için **≥3 call**. Desk: **≥1** stranded taahhüt, tarihi belli.

**Başarısızlık sinyali — ve ne anlama geldiğini karıştırma:** 40 mailden **ikiden az** cevap gelirse bu piyasa sinyali değil, **kopya sinyali.** Sonraki 40'ı göndermeden önce konu satırını ve talebi yeniden yaz. Aynı maili asla taze listeye gönderme.

**İkinci sinyal:** hiçbir ABD firması Ekim başı dönüş taahhüt etmiyorsa, 7. haftadaki filing şimdiden riskte. Bu hafta çöz.
