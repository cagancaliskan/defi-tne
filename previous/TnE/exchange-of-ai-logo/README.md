# Exchange of AI — marka dosyaları

**27 Ağustos 2026** · Spec: `dit-strategy/18-visual-identity.md` · İsim mimarisi: `dit-strategy/15a-naming.md`

**Platform:** Exchange of AI · `exchangeof.ai` — piyasanın gördüğü isim.
**Şirket:** T&E (Token and Exchange) — holding tüzel kişiliği, pazarlanmaz.

---

## Dosyalar

### Marka tek başına

| Dosya | Ne | Nerede |
|---|---|---|
| `mark-solid.svg` | Dolu blok, üç oyuk kesilmiş · 24×24 | Favicon · avatar · app icon · kaşe · sosyal profil · küçük ve kare her alan |
| `mark-open.svg` | Aynı çubuklar, blok yok · 16×14 | Marka tek başına dururken, hava varken |

### Platform — exchangeof.ai

| Dosya | Ne | Nerede |
|---|---|---|
| `wordmark.svg` | `exchangeof.ai` tek başına | Metin içinde, dar şeritlerde, altyazıda |
| `lockup-solid.svg` | Dolu marka + wordmark | **Birincil lockup.** Site başlığı, rapor kapağı, deck, letterhead |
| `lockup-open.svg` | Açık marka + wordmark | Geniş hero, poster, kapak |

### Şirket — T&E

| Dosya | Ne | Nerede |
|---|---|---|
| `company-lockup-solid.svg` | Dolu marka + T&E | Sözleşme başlığı, fatura, imza bloğu, CFTC dosyası |
| `company-lockup-open.svg` | Açık marka + T&E | Aynı, hava varken |

**Şirket kilidi pazarlamada kullanılmaz.** Müşteri, gazeteci ve yatırımcı **exchangeof.ai**'ı görür. T&E sadece bir sözleşmede, bir faturada ve federal dosyada görünür — ve orada ilk geçişte **Token and Exchange** açık yazılır.

### Koyu zemin

Her dosyanın `-reversed` sürümü var. Renk `#6FB3D6`.

### Diğer

`favicon.ico` — 16 · 32 · 48 · 64 · 128 · 256 tek dosyada. `png/` — 35 export, 16px'ten 2048px'e.

---

## Geometri — doğrulandı

| | Üst | Orta | Alt | Kalınlık |
|---|---|---|---|---|
| Kilitlenen spec | `0.375` | `0.6667` | `0.4583` | `0.1417` |
| Bu dosyalar | `0.375` | `0.6667` | `0.4583` | `0.1417` |

Lockup boşluğu = marka genişliğinin yarısı. Marka yüksekliği = wordmark **x-height**'ının 1.4 katı — wordmark tamamen küçük harf olduğu için doğru referans cap-height değil, x-height.

---

## Renk

| | Açık zemin | Koyu zemin |
|---|---|---|
| Her şey | `#1B4D6B` | `#6FB3D6` |

Tek renk. Asla gradient, asla iki renkli, asla gölge.

---

## Kullanım

**Clear space:** her yönde çubuk kalınlığının 2 katı. Hiçbir şey bu alana girmez.

**Minimum boyut:** `mark-solid` 16px · `mark-open` 24px genişlik · `lockup-*` 120px genişlik. Altında marka tek başına.

**Sert kural: Solid ile Open asla aynı yüzeyde yan yana görünmez.** Bir sayfada ya biri vardır ya öteki — yoksa iki logolu bir şirket olursun. Referans setteki beş kurumun beşi de tek işaretli.

---

## Kabul testi — beşi de geçmeli

16px'te okunuyor · tek renkte çalışıyor · koyu zeminden ters çalışıyor · nakışta çıkıyor · kaşede çıkıyor. Okunmak için gradient gerekiyorsa geçmemiştir.
