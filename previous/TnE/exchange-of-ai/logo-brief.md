# Exchange of AI — Logo Brief & Prompt Set

> **KAPANDI — 27 Ağustos 2026.** Kimlik onaylandı. Nihai dosyalar `logo/` klasöründe, kullanım kuralları `logo/README.md`'de, kararın kaydı `dit-strategy/18-visual-identity.md` §Logo'da. **Aşağıdakiler nasıl varıldığının kaydı; hiçbiri artık geçerli talimat değil.** Özellikle: wordmark Newsreader'da dizilmedi, `exchangeof.ai` olarak kuruldu; ve dört sembol yönünden D (dağınık gözlemler tek referansa çözülüyor) kazandı.

---

**27 Ağustos 2026** · Kaynak: `dit-strategy/18-visual-identity.md` · İsim mimarisi: `dit-strategy/15a-naming.md` Decision

**Platform adı:** Exchange of AI — wordmark bu.
**Şirket adı:** T&E (Token and Exchange) — bunun logosu **yok**, sözleşme metni.

Brief tek cümle: **olduğundan daha eski ve daha köklü görün.** Referans set: Platts · Baltic Exchange · ICE Benchmark Administration · LBMA · LME. Bir benchmark yöneticisi asla eğlenceli görünmez.

---

## 0 · Hangi işi hangi araçla

| Parça | Araç | Neden |
|---|---|---|
| **Wordmark** | Figma / Illustrator, elle dizilecek | Görsel modeller harf formu çizemez. Üretilen her wordmark bozuk gelir — prompt sorunu değil, modelin sınırı |
| **Sembol** | ChatGPT image → **sonra vektörde yeniden çiz** | Model yön bulmak için iyi, üretim için değil. Çıktı raster, asimetrik ve 16px'te dağılır |
| **Lockup** | Elle birleştir | İki bileşen hazırsa birleştirme bir hizalama işi, üretim işi değil |
| **İkincil marka** | Sembolden türet | Aynı geometri, daha az detay |

**Prompt'lar İngilizce.** Görsel modeller İngilizce'de belirgin şekilde daha isabetli — Türkçe prompt kalite kaybettirir. Rehber Türkçe, prompt İngilizce.

---

## 1 · Wordmark — üretme, diz

**Yazı tipi:** **Newsreader** (Google Fonts, ücretsiz). Alternatif: Spectral. İkisi de ciddi metin serifi — otorite, kostüm değil.

**Ağırlık:** Regular (400) veya Medium (500). **Bold değil.** Kurumlar bağırmaz; LBMA da LME de bağırmıyor.

**Kasa:** Title case — `Exchange of AI`. Tümü büyük harf (`EXCHANGE OF AI`) daha kurumsal duruyor ama üç kelimede fazla ağır, ve "AI"yı çözmüyor.

**Üç detay, farkı yaratan yer burası:**

1. **"AI" optik olarak küçültülmeli.** İki büyük harf, sonda, "E"nin cap-height'ıyla aynı boyda dizilirse blok gibi durur ve kelimeyi sona doğru ağırlaştırır. `AI`'yı cap-height'ın **%92–94**'üne indir. Ölçülünce küçük, bakılınca eşit — doğru olan bu.
2. **"of" küçük ve sakin.** Küçük harf, roman (italik değil), gövde boyutunun **%88–90**'ı. İstersen bir ağırlık aşağı. Bağlaç, taşıyıcı değil.
3. **Tracking:** büyük boyutlarda **+0.015em**, 24px altında **0**. Serif bir yüz büyüdükçe sıkışır; küçüldükçe açılmaya değil, kapanmaya ihtiyaç duyar.

**Renk:** tek renk. `--accent` `#1B4D6B` açık zeminde, `#6FB3D6` koyu zeminde. Wordmark asla iki renkli olmaz.

**Bitirme:** harfleri outline'a çevir (`Cmd+Shift+O`), sonra `E`–`x` ve `f`–`A` arasındaki kernini elle kontrol et. Newsreader'ın `f` + boşluk + büyük harf kombinasyonu daima biraz geniş gelir.

---

## 2 · Sembol — dört yön, dört prompt

Doc 18 sembolü **opsiyonel ve ikincil** tutuyor: Platts'ın sembolü yok, MSCI wordmark, Bloomberg wordmark. Yine de bir marka istiyorsan, aşağıdaki dördü çalışmaya değer. Her prompt'u **4–6 kez** çalıştır — model her seferinde kayar, seçim yapacak malzeme lazım.

### Yön A — Ordnance Survey bench mark *(doc 18'in önerdiği)*

İngiliz binalarına kazınan gerçek nirengi işareti: yatay bir çubuk, altında yukarı bakan geniş ok. Anlamı tam olarak *"bu noktanın yüksekliği kesin olarak biliniyor."* Benchmark şirketi için benchmark işareti — ve yüzyıllık bir hikâyesi var.

```
A minimalist flat vector logo mark. NO TEXT, NO LETTERS, NO WORDS, NO NUMBERS anywhere in the image.

Subject: a surveyor's benchmark symbol. One horizontal bar. Directly beneath it, a broad arrow — three straight strokes forming an upward-pointing chevron with a short vertical stem descending from its apex — whose point touches the underside of the bar.

Construction: strict geometric grid. The horizontal bar is 5 units wide, 1 unit tall. The arrow is 3 units wide, 3 units tall. Every stroke is the same weight, 1 unit. Perfectly symmetrical about the vertical axis. Sharp corners, no rounding, no tapering, no calligraphic modulation.

Style: engraved institutional insignia, like a surveying mark cut into stone. Flat, one solid colour — deep slate blue #1B4D6B — on a plain white background.

Composition: mark centered, occupying about 55% of the frame, generous even white margin on all sides. Square 1:1.

Do NOT include: any text or lettering, a scale or balance, an upward chart line, a growth arrow, chain links, gears, circuit-board traces, neural network nodes, hexagons, a globe, a shield, gradients, glow, shadow, bevel, 3D, texture, neon, dark background.
```

### Yön B — Datum / gauge mark

Daha da indirgenmiş: referans seviyesinin kendisi. Bir yatay çizgi ve altından ona dayanan dolu bir üçgen. 16px'te hiç dağılmaz — dört yön içinde en dayanıklısı.

```
A minimalist flat vector logo mark. NO TEXT, NO LETTERS, NO WORDS, NO NUMBERS anywhere in the image.

Subject: a gauge datum mark. One long horizontal rule. Beneath its exact centre, a solid filled triangle pointing upward, its apex touching the underside of the rule — the classic fulcrum-and-datum reference symbol.

Construction: the horizontal rule is 6 units wide and 0.6 units tall. The triangle is 2.4 units wide at its base and 2.2 units tall, isosceles, solid filled, sharp apex, sharp base corners. Perfectly symmetrical about the vertical axis. No gap between apex and rule.

Style: precision-instrument marking. Flat, one solid colour — deep slate blue #1B4D6B — on a plain white background.

Composition: mark centered, occupying about 55% of the frame, generous even white margin on all sides. Square 1:1.

Do NOT include: any text or lettering, a scale or balance, an upward chart line, a growth arrow, chain links, gears, circuit traces, neural nodes, hexagons, a globe, a shield, gradients, glow, shadow, bevel, 3D, texture, neon, dark background.
```

### Yön C — Assay punch / struck seal

LBMA ve ayar evlerinin dili: metale vurulan doğrulama damgası. "Kontrol edildi, tescillendi, vuruldu" taşıyor. Daire kullanma — daire jenerik.

```
A minimalist flat vector logo mark. NO TEXT, NO LETTERS, NO WORDS, NO NUMBERS anywhere in the image.

Subject: an assay office punch mark — an official verification stamp struck into metal. A closed geometric outline shaped like an elongated hexagonal cartouche (flat top, flat bottom, angled left and right ends), containing one decisive horizontal bar across its exact centre, spanning about two thirds of the interior width.

Construction: the cartouche outline is 1 unit thick, 6 units wide, 3.4 units tall. The interior bar is 1 unit thick, 4 units long, centred both horizontally and vertically. Perfectly symmetrical about both axes. Sharp corners, no rounding.

Style: struck hallmark, official and severe. Flat, one solid colour — deep slate blue #1B4D6B — on a plain white background.

Composition: mark centered, occupying about 60% of the frame, generous even white margin on all sides. Square 1:1.

Do NOT include: any text or lettering, a circle or roundel, a scale or balance, a chart line, chain links, gears, circuit traces, neural nodes, a globe, a shield, gradients, glow, shadow, bevel, 3D, texture, neon, dark background.
```

### Yön D — Dağınık işlemler tek referansa çözülüyor *(işi en doğrudan çizen)*

Bu dördü içinde şirketin ne yaptığını harfiyen anlatan tek yön: solda farklı yüksekliklerde üç kısa çizgi (dağınık fiyatlar), sağda tek sürekli çizgi (referans). *Çok sayıda print → bir sayı.* Doc 04'ün beş-print eşiği bu resmin ta kendisi.

```
A minimalist flat vector logo mark. NO TEXT, NO LETTERS, NO WORDS, NO NUMBERS anywhere in the image.

Subject: an abstract mark showing scattered observations resolving into a single reference level. On the left half, three short horizontal dashes of equal length, stacked at three different vertical heights — one high, one low, one in between, none aligned. On the right half, those three heights converge into ONE continuous horizontal line that runs to the right edge of the mark, sitting at the middle height.

Construction: every stroke is the same weight, 1 unit. The three dashes are each 1.5 units long. The vertical spread between highest and lowest dash is 3 units. The single continuous line is 4 units long. The convergence is implied by position only — draw NO connecting diagonals, NO curves, NO tapering. Flat horizontal strokes only.

Style: schematic, diagrammatic, engineering-drawing restraint. Flat, one solid colour — deep slate blue #1B4D6B — on a plain white background.

Composition: mark centered, occupying about 65% of the frame, generous even white margin on all sides. Square 1:1.

Do NOT include: any text or lettering, an upward trend line, a growth arrow, a candlestick chart, bar chart columns, connecting diagonal lines, curves, dots or nodes, a scale or balance, gears, circuit traces, a globe, gradients, glow, shadow, bevel, 3D, neon, dark background.
```

### Varyasyon prompt'u

Bir yönü beğendiysen aynı sohbette:

```
Same mark, same construction, same single flat colour. Produce 6 variations that differ ONLY in stroke weight and proportion: two lighter (0.7 unit strokes), two as drawn (1 unit), two heavier (1.4 unit). Keep every other property identical. Still NO text.
```

### Kesin ret listesi *(doc 18)*

Terazi · yukarı giden grafik çizgisi · zincir halkası · dişli · stilize "AI" · beyin · nöron ağı · devre kartı izi · altıgen · küre · kalkan · mor-maviye gradient · neon · parlayan küre.

---

## 3 · Lockup — elle birleştir

Sembol vektörde yeniden çizildikten ve wordmark dizildikten sonra:

**Yatay (birincil).** Sembol solda, wordmark sağda. **Aradaki boşluk = sembolün genişliğinin yarısı.** Optik hizalama: wordmark'ın x-height merkezi sembolün optik merkeziyle hizalanır — bounding box merkeziyle değil. Sembolün yüksekliği wordmark'ın **cap-height'ının 1.4 katı**.

**Dikey (kare yerleşimler için).** Sembol üstte, wordmark altta, ortalanmış. Boşluk = sembol yüksekliğinin yarısı. `Exchange of AI` uzun bir wordmark, o yüzden kare alanlarda yatay lockup ezilir — dikey burada zorunlu, tercih değil.

**Clear space.** Her yönde `E` harfinin cap-height'ı kadar. Hiçbir şey bu alana girmez.

**Minimum boyutlar.** Yatay lockup: 120px genişlik. Dikey: 88px. Bunların altında sadece sembol kullanılır.

---

## 4 · İkincil marka

İki seçenek, ikisini de dene:

- **Sembol tek başına** — favicon, avatar, app icon, kaşe. Doc 18'in tercihi ve en temizi.
- **`EoA` monogram** — Newsreader'da, `o` küçük harf, üç harf birbirine kilitli. Riski: monogram *marka* okunur, kurum okunmaz — ve sözleşmede anılan şey kurumdur. Sembol çalışıyorsa monograma gerek yok.

---

## 5 · Kabul testi — beşi de geçmeli

Doc 18'in mekanik şartları. Bir tanesinde kalırsa mark geçmemiştir:

1. **16px'te okunuyor mu?** Ekran görüntüsünü al, 16px'e küçült, karşıdan bak. Detay birleşiyorsa öl.
2. **Tek renkte çalışıyor mu?** %100 siyaha çevir. Anlam kayboluyorsa öl.
3. **Koyu zeminden ters çalışıyor mu?** Beyaza çevir, `#111` zemine koy.
4. **Nakışta çıkar mı?** 1 birimden ince strok, iğnenin altında kaybolur.
5. **Kaşede çıkar mı?** Kapalı ince alanlar mürekkeple dolar.

**Ve tek cümlelik kural:** okunmak için gradient gerekiyorsa geçmemiştir.

---

## 6 · Ne zaman yapılacak

Doc 18'in build order'ı wordmark'ı **23 Ekim sonrasına** koyuyor ve sekiz hafta içinde tasarım sistemine saat harcanmasını yasaklıyor. Bu hafta sonu (28–30 Ağustos) sprint dışı — orada çizmek plana hiçbir şeye mal olmuyor. **Pazartesi 31 Ağustos'tan sonra bu dosya rafa kalkar.** W3'te gereken şey logo değil, letterhead: doc 17'nin tabiriyle *"otuz dakikalık kurulum, üç günlük brand işi değil."*

---
---

# Round 2 — 27 Ağustos, üretilen üç çıktının teşhisi

## Ne yanlış gitti

| Çıktı | Sorun | Kimin hatası |
|---|---|---|
| **D — dağınık çizgiler → tek çizgi** | Bu bir marka değil, **diyagram**. Göz dört ayrı nesne görüyor, tek siluet görmüyor. Ortada büyük bir boşluk var ve negatif alan hiçbir iş yapmıyor. 16px'te üç noktaya ve bir tireye düşüyor | **Benim.** Prompt işi *anlatmaya* çalıştı; logolar anlatmaz |
| **C — altıgen kartuş** | Üçü içinde en "logo" olanı: kapalı siluet, figür-zemin çalışıyor. Ama içteki çubuk **eksi işareti** ya da redaksiyon bandı okunuyor, ve uzatılmış altıgen rozet lojistik/endüstri dilinde fazlasıyla yaygın | Oran ve iç eleman |
| **B — çubuk + üçgen** | En temiz form, ama **terazi dayanağı** okunuyor — doc 18'in açık ret listesinde: *"terazi ikonları, herkes yapıyor, fazla düz"* | **Benim.** Kendi ret listeme kendi prompt'umla düştüm |

**Üçünün ortak kusuru ve ikisi de bende:** hepsi **yatay** (5–6 birim eninde, 1–3 boyunda) — favicon ve avatar kare alan ister. Ve hepsi **havada duran ince çizgi**; kütlesi yok. Palantir ayarında bir marka kapalıdır ve ağırlığı vardır.

## Palantir gerçeği

Palantir'ın kimliği **wordmark** — semibold sans, harfler arası dar, tek renk. Yanında kullandığı sembol var: **bir daire ve altında küçük bir işaretçi**, palantír taşına gönderme ([1000logos](https://1000logos.net/palantir-logo/)). Ama sembol ikincil; markayı taşıyan şey nameplate.

**Ve asıl ders bu:** o daire, veri analitiğini *açıklamıyor*. Hiçbir şeyi diyagram etmiyor. Kompakt, kapalı, kütleli bir form — anlamı taşıyan şey ismin kendisi.

> **Kural: logo ne yaptığını anlatmaz.** D yönü tam olarak bunu denediği için grafik gibi duruyor, marka gibi durmuyor. Doc 18 zaten söylüyordu — *wordmark birincil, sembol opsiyonel ve ikincil.*

---

## Üç düzeltilmiş yön — kare zarf, dolu kütle, kesilmiş negatif alan

Üçü de **24×24 ızgarada, 2–4 dikdörtgenle** kuruluyor. Bu kadar indirgenmiş bir formu üretmek çizmekten zor: model sana titrek geometri verir, Figma sana piksel-mükemmel verir. **Prompt'ları duygu aramak için kullan, sonra ızgaradan kendin çiz — her biri 20 dakika.**

### A′ — Nirengi işareti, bloktan kesilmiş *(hikâyeyi taşıyan)*

Doc 18'in Ordnance Survey fikri, ama çizgi olarak değil — **taşa kazınmış hâliyle**, yani dolu bloktan oyulmuş negatif alan. Figür-zemin tersine döndüğü an "havada duran çizgi" sorunu kayboluyor.

```
24×24 ızgara · dolu blok, keskin köşe, tek renk #1B4D6B
Boşluk 1 (çubuk):  x 4→20,  y 7→10.5      (16 × 3.5)
Boşluk 2 (ok):     ikizkenar üçgen, tepe (12, 10.5) çubuğun altına değer,
                   taban (7, 18) → (17, 18)   (10 geniş × 7.5 yüksek)
İki boşluk birbirine değer ve tek bir bağlantılı void oluşturur.
```

### B′ — E-datum monogramı *(en sahiplenilebilir)*

Dikey omurga + **eşit olmayan** üç yatay kol. Aynı anda hem `E` hem fiyat seviyeleri okunuyor. Metafor ödünç almıyor — kendi baş harfin, ve düzensiz kol boyları onu düz bir E olmaktan çıkarıyor.

```
24×24 ızgara · tek renk
Omurga:    x 3→7,   y 2→22
Üst kol:   x 7→21,  y 2→6      (14 uzun)
Orta kol:  x 7→16,  y 10→14    (9  uzun — en kısa)
Alt kol:   x 7→19,  y 18→22    (12 uzun)
Kol boyları kasıtlı olarak eşit değil. Eşitlersen sıradan bir E olur.
```

### C′ — Blok ve tek yarık *(en güvenlisi, Palantir hissine en yakını)*

Mümkün olan en indirgenmiş hâl. Vurulmuş bir blok, tek bir datum yarığı. 8px'te bile ayakta.

```
24×24 ızgara · dolu blok, tek renk
Yarık: x 4→20, y 13→17   (16 × 4, merkezin biraz altında — 0.62 konumu)
Başka hiçbir şey yok.
```

### Hangisi

**C′ en güvenli** — hiçbir testte düşmez, hiçbir yanlış metafora oturmaz, ve wordmark'ın önüne geçmez. **A′ en çok hikâye taşır** ve doc 18'in argümanını korur. **B′ en ownable** çünkü ödünç bir sembol değil, senin harfin. Üçünü de çiz, 16px'e küçült, bir gün bekle, sonra bak.

## Round 2 prompt kalıbı

Üretimle keşif yapacaksan, üç kusuru da kapatan iskelet:

```
A minimalist flat vector logo mark. NO TEXT, NO LETTERS, NO WORDS, NO NUMBERS.

Subject: [BURAYA YÖN]

Critical constraints: the mark is a SINGLE SOLID SHAPE with cut-out negative
space, not an arrangement of separate floating lines. It sits in a SQUARE
envelope, roughly as tall as it is wide. It has visual MASS — solid filled
areas, not thin strokes in empty space. Sharp corners, no rounding.

Style: engraved institutional insignia, struck into stone or metal. Flat,
one solid colour #1B4D6B, plain white background.

Composition: centered, filling about 75% of the frame. Square 1:1.

Do NOT include: text, letters, numerals, a balance or scales or seesaw,
a bar resting on a triangular fulcrum, an upward chart line, a growth arrow,
separate floating dashes, chain links, gears, circuit traces, neural nodes,
a globe, a shield, a circle or roundel, gradients, glow, shadow, bevel, 3D,
texture, neon, dark background.
```

**Not:** ret listesine *"a bar resting on a triangular fulcrum"* ve *"separate floating dashes"* eklendi — bu iki tur çıktının düştüğü tuzaklar tam olarak bunlardı.
