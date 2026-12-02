# D5.1 / D5.2 — Ölü kod ve erişilebilirlik ölçümü

**Tarih:** 2 Aralık 2026 · **Yöntem:** ölçüm, tahmin yok · **Hiçbir dosya silinmedi/taşınmadı.**

İnceleme raporunun son sürümü (`tao-github-repository-review(7).zip`) iki şeyi değiştirdi:
`pg_cron` iddiasını geri aldı ve `kahvehaneZonePulse.ts` için **"silme"** talimatını geri
çekti. Ayrıca yeni bir talimat ekledi:

> *"D5.2'deki erişilebilirlik analizini YENİDEN çalıştır ve sonucu raporla; bu kez
> 'sil' demeden ÖNCE sonucu bana göster."*

Bu belge o ölçümün sonucudur. **Karar sende; ben hiçbir şey silmedim.**

---

## 1. Ölü kod taraması

**Araç:** `scripts/audit_dead_code.mjs` (bağımlılık yok, salt okur)
**Yöntem:** `src/frontend` altındaki 113 dosyanın import grafiği çıkarıldı, gerçek giriş
noktasından (`index.html` → `/src/frontend/main.tsx`) erişilebilirlik işaretlendi.

| Ölçüm | Sonuç |
|---|---|
| Taranan dosya | 113 |
| Erişilebilir dosya | **112** |
| Erişilemeyen dosya | **1** → `src/frontend/vite-env.d.ts` (38 B) |
| Hiç kullanılmayan export | 162 (çoğu tip/arayüz adı) |

**Yorum:** `vite-env.d.ts` ölü kod **değil** — ortam tipleri için bildirim dosyasıdır,
import edilmesi gerekmez. Yani **gerçek ölü dosya: 0**.

**`kahvehaneZonePulse.ts` ölçümü** (raporun geri çektiği madde): dosya
`components/YeraltiKahvehaneMap.tsx` tarafından import ediliyor (o da `App.tsx` içinde
lazy olarak render ediliyor) → **erişilebilir**. Silinseydi build kırılırdı.

**162 kullanılmayan export** için de "sil" demiyorum: çoğu `Props`/`Tone`/sabit gibi
tipler; TS derlemesinde `d.ts` üretimi olmadığı için bundle'a girmiyorlar (ölçüm: bütçe
değişmedi). Temizlik istersen ayrı bir turda tek tek elden geçirilir.

---

## 2. Erişilebilirlik (a11y) denetimi

**Araç:** axe-core **4.14.1** (gerçek Chromium'da, `dist/` üretimi üzerinde)
**Kural setleri:** WCAG 2.1 A/AA **+** axe best-practice · **Durumlar:** onay ekranı ve
sonrası × mobil (390×844) + masaüstü (1440×900) = 4 tarama
**Betik:** `scripts/a11y_audit.py` (+ `scripts/axe_scan.js`) → `docs/qa/a11y_report.json`

### Sonuç

| Kural | Standart | Etki | Düğüm | Ne diyor |
|---|---|---|---|---|
| `landmark-one-main` | best-practice | moderate | 4 (her taramada 1) | Sayfada tek bir `<main>` bölgesi yok |
| `region` | best-practice | moderate | 30 | Bazı içerikler landmark (`header`/`nav`/`main`) dışında |

**WCAG 2.1 A/AA ihlali: 0.** Yani: kontrast, form etiketleri, görsel `alt` metinleri,
buton erişilebilir adları, ARIA kullanımı, klavye tuzağı — ölçülen tüm A/AA kuralları
**geçiyor**. Kalan iki madde semantik/landmark düzeyinde.

Örnek hedefler (ilk üç): `.border-amber-500\/35`, `.space-y-1\.5`,
`.h-14 > img[alt="Tefeci Reis"]`.

### Kapsam sınırı (dürüst not)

Yukarıdaki tablo **ilk turun** kapsamıdır: yalnız onay + karşılama ekranı. O tarihte
5 odanın hepsine girip taramıyordum (odaya giriş oturum/onay gerektiriyordu). §3'te
tarama oda oda gezecek şekilde genişletildi; **güncel sayılar §3 ve §4'te**.

---

## 3. Onaydan sonra uygulananlar (2 Aralık 2026)

Onay üzerine tarama **5 odayı da gezecek** şekilde genişletildi (görsel QA koşucusuyla
aynı gezinme yolu: karşılama + onay + 5 oda × mobil/masaüstü = **14 tarama**) ve gerçek
ihlaller ortaya çıktı. Hepsi görsel etkisi olmayan düzeltmelerle kapatıldı (iki onay
turunda), ardından her turda tarama yeniden koşuldu:

| # | Kural | Düğüm (başlangıç → son) | Yapılan |
|---|---|---|---|
| 1 | `landmark-one-main` | 4 → **0** | Giriş ekranı `<main aria-label="Giriş ekranı">` içine alındı (oyun kabuğunda `<main>`+`<header>`+`<nav>` zaten vardı) |
| 2 | `button-name` (critical) | 1 → **0** | Mobilde yazısı `hidden sm:inline` ile gizlenen butona `aria-label="Veri Envanteri"` |
| 3 | `aria-prohibited-attr` | 10 → **0** | Borç baskı çubuğu `role="progressbar"` + `aria-valuemin/max/now` |
| 4 | `scrollable-region-focusable` | 3 → **0** | 5 yatay kaydırma bölgesine `tabIndex={0}` + `role="group"` + etiket |
| 5 | `image-redundant-alt` | 8 → **0** | 4 kolon avatarı dekoratif (`alt=""`, `aria-hidden`) |
| 6 | `label-content-name-mismatch` | 34 → 14 → **0** | 1. tur: oda sekmelerinin `aria-label`'ı görünen metinle başlıyor (`"Piyasa — Yeraltı Borsa Masası (Kısayol: 1)"`). 2. tur: `TraderRoster` "Dosya" (10 düğüm) ve `CandleReplay` "1M" (4 düğüm) butonları — `aria-label` artık görünen metinle başlıyor (`"Dosya — <rumuz> tam istihbarat dosyasını aç"`, `"1M — 1 mum geri/ileri sar"`) |
| 7 | `region` | 15 → 14 → **0** | 2. tur: `SimulationDisclaimerBanner` kökü `role="note"` → `<aside aria-label="Simülasyon ve risk uyarısı">`; toast yığını `<div>` → `<aside aria-label="Canlı bildirimler">`. `GameTooltip` baloncuğu `aria-hidden="true"` (hover'a özel baloncuk; bilgi tetikleyicinin erişilebilir adında zaten var) |

**Toplam: 7 kuraldan 7'si kapandı** — yani `color-contrast` dışındaki tüm bulgular
sıfır. Bütçe: **71.029 B / 72.000 B** (işaretleme maliyeti ~59 B, sınır içinde).
Test: 227 passed, 2 skipped. Görsel değişiklik yok (yalnız nitelik/markup), QA kapısı yeşil.

Doğrulama (son tur): `node scripts/check_bundle_budget.mjs` → PASS · `python scripts/a11y_audit.py`
→ tek kalan kural `color-contrast` · `pytest -q` → 227 passed, 2 skipped · canlı Vercel
mobil giriş: 0 konsol hatası, `main/header/nav` = 1/1/1.

## 4. Kalan ihlaller — karar sende

| Kural | Standart | Düğüm | Neden bekliyor |
|---|---|---|---|
| `color-contrast` | **WCAG serious** | 76 | Renk değişikliği = **görünüm değişikliği**; onaya dahil edilmedi, palet bilinçli olarak dokunulmadı. Örnek: `#71717b` metin `#09090b` üzerinde **4.12:1** (gereken 4.50, 10 px bold). Dağılım: market 20+24, replay 6+9, traders 6+5, debts 3+2, fitil 1+0 (mobil/masaüstü). Çözüm `text-zinc-500` → `text-zinc-400` gibi sınıf kaydırması; neo-noir paleti etkiler. |

Not: `color-contrast` düğüm sayısı **70–79 arasında salınıyor** çünkü piyasa satırları
canlı veriyle sürekli yenileniyor; sabit bir hedef sayı değil, tek kural olarak ele alınmalı.

**Önerim:** `color-contrast` için ayrı bir tur — sınıf kaydırması + öncesi/sonrası ekran
görüntüsü karşılaştırması. Tek açık karar bu.

---

## 5. Aynı turda eklenen araçlar

| Dosya | Ne yapar |
|---|---|
| `scripts/audit_dead_code.mjs` | Import grafiğinden ölü dosya + kullanılmayan export raporu (salt okur) |
| `scripts/axe_scan.js` | axe taramasının tarayıcı köprüsü (iki kural seti, tekilleştirme) |
| `scripts/a11y_audit.py` | `dist/`'i yerel sunucuda açar, 2 görünüm × 2 durum tarar, JSON yazar |
| `devDependencies: axe-core` | Yalnız denetim için; üretim paketine girmiyor (bütçe aynı kaldı: 70.97 kB) |
