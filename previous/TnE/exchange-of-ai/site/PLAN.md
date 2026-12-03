# exchangeof.ai — landing page planı

**27 Ağustos 2026** · Prototip: `landing.html` (çalışıyor, tek dosya) · Kaynak: `dit-strategy/18-visual-identity.md`, `14-yc-roadmap.md` W4, `07-go-to-market.md` §7.3

---

## 0 · Çözülmesi gereken çelişki

Doc 18: *"Hareket: neredeyse hiç. Bir benchmark animasyon yapmaz. Scroll-tetiklemeli açılmalar ve ambiyans hareketi pazarlama gibi okunur, ki kaçınılan register tam olarak odur."*

Sen animasyon istiyorsun. İkisi de haklı, ve çözüm yasak koymak değil, **kuralı daha sert yazmak:**

> **Sayfa yalnızca hareketin bilgi taşıdığı yerde hareket eder.**

Bloomberg terminali sürekli hareket eder ve kimse ona dekoratif demez — çünkü hareket eden her piksel, değişen bir sayıdır. Kuralın iki tarafı:

| İzinli — hareket **veridir** | Yasak — hareket **süstür** |
|---|---|
| Ölçüm sürüyor: imleç bir alanı dolduramayıp geçiyor | Scroll'da fade-in |
| Veri çiziliyor: dağılım noktaları teker teker düşüyor | Parallax |
| Zaman geçiyor: geri sayım, zaman damgası | Ambiyans döngüleri, nefes alan gradient |
| Durum değişiyor: rakam güncelleniyor | Hover'da büyüyen kartlar |
| Sayfa yükleniyor: iskelet gerçek yükleme süresini gösteriyor | Sırf giriş için yazılmış giriş animasyonu |

**Ve tek istisna yok:** `prefers-reduced-motion: reduce` her şeyi kapatıyor ve **son kareyi** gösteriyor. Animasyon bilgi taşıyorsa, animasyonsuz da taşınmalı.

ASCII bu markaya tesadüfen oturmuyor: monospace, terminal mirası, ve doc 18'in kehribarı zaten *"eski bir terminal ekranının rengi, ve bu piyasanın diline ait."*

---

## 1 · Sayfa mimarisi — sekiz blok

| # | Blok | İş | Hareket |
|---|---|---|---|
| 0 | **Nav** | Logo + tema anahtarı. Menü yok, "Book a demo" yok | yok |
| 1 | **Hero — dört boş satır** | Ziyaretçi doldurmayı deniyor ve yapamıyor | **imleç sırayla dener, pes eder** |
| 2 | **Dağılım** | Aynı donanım, iki fiyat. 5.05× | **ASCII scatter çiziliyor** |
| 3 | **Neden boş kalıyor** | Üç olgu, kart yok, ikon yok | yok |
| 4 | **Ne yapıyoruz** | Bir cümle + üç adım | yok |
| 5 | **Rakam** | Boş yuva — dolduğunda burada | doldukça |
| 6 | **Talep** | "Read my AI bill" · tek alan | yok |
| 7 | **Footer** | İstanbul · tüzel kişilik · mail | yok |

**Neden bu sıra:** ziyaretçi önce **başarısız oluyor** (hero), sonra **neden başarısız olduğunu** öğreniyor (dağılım + üç olgu), sonra **kimin çözdüğünü** (yöntem), sonra **kanıtı** (rakam), sonra **çıkışı** (talep). İddia ile başlayan sayfa unutulur; teşhisle başlayan sayfa unutulmaz.

---

## 2 · Hero — sayfanın tamamı burada

Doc 14 W4 hero'yu zaten yazmış: dört boş satır. Prototipte olan şey şu — **bir imleç her satırda sırayla yanıp sönüyor, dolduramıyor, bir sonrakine geçiyor.** Dördü bittiğinde altında tek cümle beliriyor:

> **Almost nobody can fill this in.** It is not a competence problem — the data is not published anywhere.

Zamanlama **kademeli, yumuşatılmamış** — `steps(1,end)`, teleprinter gibi. Easing eğrisi "tasarlanmış" hissi verir; mekanik sayaç vermez.

**Bir kez çalışıyor, döngüye girmiyor.** Sonsuz döngü dikkat çeker, ve dikkat çekmek bu markanın işi değil.

**H1:** *"Four numbers your finance team does not have."*
Newsreader, 19ch genişlik sınırı, `text-wrap:balance`.

---

## 3 · Dağılım grafiği — logonun animasyonlu hâli

ASCII scatter, `viewport`'a girince karakter karakter çiziliyor, 90ms aralıklarla. 18 nokta, $2.19'dan $11.06'ya yayılmış. Bittiğinde sağ altta kehribar renkte **5.05× dispersion** beliriyor.

Bu, markanın kendisi: dağınık gözlemler. Ve altındaki cümle işi tamamlıyor — *"Nobody publishes this one."*

**Kehribar kuralı burada test ediliyor:** `--signal` sayfada **yalnızca iki yerde** var — dağılım oranı ve rakam yuvası. İkisi de canlı ölçüm. Üçüncü bir yerde görünürse anlamını kaybeder.

**Ve her rakamın yanında üç şey var** (doc 18 §Numbers): birim (`$/GPU-hr`), zaman damgası UTC olarak, ve **kaç kaynaktan türediği** (9 sağlayıcı). Üçüncüsü IOSCO şartı ve elindeki en güçlü güven sinyali — neredeyse kimse yapmıyor.

---

## 4 · Rakam yuvası — ve neden şu an boş

Bölüm 5'te kesik çizgili bir çerçeve var, içinde `$ —` ve *"measured across 0 companies · not yet published"*.

**Bunu doldurmuyoruz, çünkü doldurulmuş bir rakam yalan olur.** Ve bu boşluk bir eksiklik değil, sayfanın en dürüst yeri: index yayımlamadığınızı görsel olarak söylüyor. Doc 11 Part 2.3'ün kuralı — *"işletmediğiniz bir şeyi işlettiğinizi iddia etmeyin"* — burada tasarıma dönüşmüş.

Rakam geldiğinde JS'in sonundaki iki değişkeni doldur, bitti:

```js
var MEASURED = 4200000;   // ölçülen toplam
var COMPANIES = 6;        // kaç şirket
```

---

## 5 · Tema — üç durum, iki buton

`data-theme` yok = sistem tercihi. `light` / `dark` = açık seçim, `localStorage`'da.

**Anahtar monospace `[LIGHT|DARK]`** — terminal ayarı gibi, yuvarlak toggle değil. Seçili olan `--accent` zemin üstünde ters yazı.

**Logoyu anahtar olarak kullanma cazibesine kapılma.** Solid/Open aynı yüzeyde yan yana görünemez — `logo/README.md`'nin sert kuralı. Toggle onları yan yana koyar.

**Token tablosu — açık taban, koyu override:**

| Token | Açık | Koyu | Yalnızca |
|---|---|---|---|
| `--accent` | `#1B4D6B` | `#6FB3D6` | Yapı: başlık, çizgi, bağlantı |
| `--signal` | `#8A5A00` | `#E3A93C` | **Canlı rakam. Başka hiçbir şey** |
| `--critical` | `#9E1B2A` | `#E8737F` | Hata, teslim başarısızlığı |
| `--ok` | `#1F5F44` | `#6BC49B` | Doğrulanmış, teslim edilmiş |
| `--ghost` | `#c3cbd2` | `#39454e` | Boş alan, doldurulmamış |

Nötrler **soğuk, asla saf gri.** `#808080` düşünülmemiş okunur.

---

## 6 · Tipografi

| Rol | Yüz | Nerede |
|---|---|---|
| Display | **Newsreader** 400 | H1, lede, "Read my AI bill" |
| Gövde | **IBM Plex Sans** 400/500 | Paragraf, adım açıklamaları |
| Veri | **IBM Plex Mono** 400/500 | Her rakam, her etiket, form satırları, nav |

`font-variant-numeric: tabular-nums` **body'de global.** Bir fiyat tablosunda orantılı rakam, piyasa katılımcısına amatör görünmenin en hızlı yolu.

Bölüm başlıkları H2 değil — monospace, `.13em` letter-spacing, büyük harf, susturulmuş renk. Başlık gibi değil, **etiket** gibi duruyorlar. Kurumsal doküman dili.

---

## 7 · Yapmayacakların — ve her biri bir sebeple

**Doc 18'in üç yasak estetiği:**
Mor-maviye gradient, parlayan küre, sinir ağı motifi, Inter, hero'da uçuşan 3D şekil → 2026'nın binlerce şirketinden biri olursun ve fiyat referansı iddiası ilk saniyede ölür.
Neon-üstü-siyah, mum grafikleri, agresif hareket → **burada özellikle tehlikeli**, çünkü tüm konumlanma tam olarak o görünüme sahip gri pazardan ayrışmak üzerine.
Yuvarlak kartlar, pastel illüstrasyon, üç sütunlu özellik ızgarası, yumuşak gradient CTA → zararsız ve tamamen unutulur.

**Ve bu sayfaya özel olanlar:**
Müşteri logosu şeridi (yok) · testimonial (yok) · "Trusted by" (yok) · fiyatlandırma sayfası (ürün ölçüm, fiyat konuşmada) · canlı chat · cookie banner (analytics yok, banner da yok) · **sahte sayaç** (rakam yuvası boş kalacak, uydurulmuş bir sayı ile dolmayacak) · yüzde tasarruf ifadesi (**asla, hiçbir yerde**).

---

## 8 · Performans ve erişilebilirlik

**Bütçe:** tek HTML dosyası, ≤20 KB. Framework yok, build adımı yok, JS bağımlılığı yok. Tek dış istek Google Fonts — o da `preconnect` ile.

**Yerel font tercih edilirse:** Newsreader ve Plex'i `woff2` olarak indir, `font-display:swap` ile self-host et. Dış istek sıfıra iner, sayfa tek dosya olur.

**Erişilebilirlik:**
`prefers-reduced-motion` her animasyonu kapatıyor ve son kareyi gösteriyor · her interaktif elemanda `:focus-visible` · tema anahtarı `role="group"` ve `aria-pressed` · dağılım grafiğinde `aria-label` · renk hiçbir yerde tek başına anlam taşımıyor · kontrast oranları iki temada da AA.

---

## 9 · Yayına almadan önce

- [ ] **Kopya lint'ten geçti** — 26 yasak string, `exchange` cins isim olarak sıfır. *Prototip geçiyor, doğrulandı.*
- [ ] **Pazarlama-kısıtları politikası imzalı** (CF-14). Bu sayfa kamuya açık metin; politika imzalanmadan yayına giremez
- [ ] `hello@exchangeof.ai` kutusu çalışıyor
- [ ] Favicon, apple-touch-icon, `icon-512.png` kökte
- [ ] OG görseli — `lockup-solid` beyaz zeminde, 1200×630
- [ ] İki temada da 320px genişlikte kontrol
- [ ] `prefers-reduced-motion` açıkken kontrol
- [ ] Lighthouse ≥95, dört kalemde de

---

## 10 · Bir uyarı, ve son kez

`14-yc-roadmap.md` bu sayfayı **W4'e** koyuyor, W1'e değil — ve doc 18'in build order'ı sekiz hafta içinde tasarım sistemi işini yasaklıyor. Sebebi sende değil, takvimde: **CSS'e harcanan bir hafta, teknik kurucunun bir batch döngüsünü kaybetmesinin belgelenmiş yoludur.**

Bu prototip o riski çözüyor — sayfa zaten yazılmış durumda. **W4'te yapılacak iş tasarlamak değil, rakamı yerine koymak.** Aradaki üç hafta boyunca bu dosyaya dokunma; hero'nun gücü senin o dört satırı gerçekten doldurabiliyor olmandan gelecek.
