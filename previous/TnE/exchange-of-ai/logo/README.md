# Exchange of AI — marka dosyaları

Onaylanan iki hâl. Aynı geometri: biri bloktan oyulmuş, biri serbest çubuklar.

---

## Dosyalar

| Dosya | Ne | Nerede |
|---|---|---|
| `mark-solid.svg` | Dolu blok, üç oyuk kesilmiş · 24×24 | Favicon · avatar · app icon · kaşe · sosyal profil · küçük ve kare her alan |
| `mark-open.svg` | Aynı çubuklar, blok yok · 16×14 | Letterhead · site başlığı · rapor kapağı · wordmark'la lockup · büyük ve havalı yerler |
| `mark-solid-reversed.svg` · `mark-open-reversed.svg` | Koyu zemin sürümleri, `#6FB3D6` | Koyu arka planlar |
| `png/` | 16–2048px hazır export | Vektör kabul etmeyen her yer |
| `favicon.ico` | 16 · 32 · 48 · 64 · 128 · 256 bir arada | Site kökü |

---

## Geometri — 24×24 ızgara

Solid: dolu blok, üç oyuk. Figma'da `Boolean → Subtract`.

| Eleman | x | y | Ölçü |
|---|---|---|---|
| Blok | `0 → 24` | `0 → 24` | 24 × 24, keskin köşe |
| Üst oyuk | `4 → 13` | `5.0 → 8.4` | 9 × 3.4 |
| Orta oyuk | `4 → 20` | `10.3 → 13.7` | 16 × 3.4 · dikeyde tam merkez |
| Alt oyuk | `4 → 15` | `15.6 → 19.0` | 11 × 3.4 |

Open: aynı üç çubuk, blok çıkarılmış, viewBox mürekkebe kırpılmış — `16 × 14`.

**Çubuk boyları `9 · 16 · 11` ve kalınlık `3.4` iki hâlde de aynı.** Birini değiştirirsen diğerini de değiştir; sistem bu eşitliğe dayanıyor.

---

## Renk

| | Açık zemin | Koyu zemin |
|---|---|---|
| Marka | `#1B4D6B` | `#6FB3D6` |

Tek renk. Asla gradient, asla iki renkli, asla gölge.

---

## Kullanım

**Clear space:** her yönde markanın çubuk kalınlığının 2 katı (`6.8` birim). Hiçbir şey bu alana girmez.

**Minimum boyut:** Solid `16px`. Open `24px` genişlik — altında Solid kullan.

**Lockup:** marka yüksekliği = wordmark cap-height × `1.4`. Yatay dizilimde aradaki boşluk = marka genişliğinin yarısı. Dikey dizilimde = marka yüksekliğinin yarısı.

**Sert kural: Solid ve Open asla aynı yüzeyde yan yana görünmez.** Bir sayfada ya biri vardır ya öteki. Aksi hâlde iki logolu bir şirket olursun — `dit-strategy/18-visual-identity.md`'nin referans setindeki beş kurumun beşi de tek işaretli.

---

## Kabul testi — beşi de geçmeli

16px'te okunuyor · tek renkte çalışıyor · koyu zeminden ters çalışıyor · nakışta çıkıyor · kaşede çıkıyor.

Okunmak için gradient gerekiyorsa geçmemiştir.
